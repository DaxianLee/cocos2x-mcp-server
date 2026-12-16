/**
 * Prefab Handler — cocos_prefab (Cocos Creator 2.x)
 * Actions: create, list, info, validate, instantiate, unlink, apply, revert,
 *          delete, edit_enter, edit_save, edit_exit, edit_test
 * - create → SceneBridge serializes node, then written via fs + assetdb.refresh
 * - list, delete, info, validate → main process Editor.assetdb API
 * - instantiate, unlink → SceneBridge.call()
 * - apply/revert → editor IPC scene:apply-prefab / scene:revert-prefab
 * - edit_enter/edit_save/edit_exit → native prefab edit mode via
 *   scene:enter-prefab-edit-mode + scene:stash-and-save, with a
 *   serialize-and-saveExists fallback for the save step
 */

import { projectFile, assetUrl } from '../utils/project-files';
import { getProjectPath } from '../../../settings';
import { ToolResponse, ToolDefinition } from '../../../types';
import { dlog } from '../../../utils/debug-log';
import { SceneBridge } from '../../../scene-bridge/bridge';
import { validateArgs, ActionDef, guideHint } from '../utils/param-validator';
import { saveBeforeSwitch, waitForSceneSwitch, resolveAssetUuid } from '../utils/scene-state';
import { queryEditorMode, waitForEditorMode } from '../utils/editor-mode';

declare const Editor: any;

const ACTION_PARAMS: Record<string, ActionDef> = {
    create: { required: ['node', 'prefabPath'] },
    list: { optional: ['folder'] },
    info: { required: ['prefabPath'] },
    validate: { required: ['prefabPath'] },
    instantiate: { required: ['prefabPath'], optional: ['parent', 'position'] },
    unlink: { required: ['node'] },
    apply: { required: ['node'] },
    revert: { required: ['node'] },
    delete: { required: ['prefabPath'] },
    edit_enter: { required: ['prefabPath'] },
    edit_save: { optional: ['prefabPath'] },
    edit_exit: { optional: ['prefabPath'] },
    edit_test: { required: ['prefabPath'], optional: ['parent', 'position'] },
};

/** Active prefab edit session — lives as long as the editor process. */
interface PrefabEditSession {
    prefabPath: string;
    prefabUuid: string;
    savedSceneUuid: string;
    savedSceneUrl: string;
}

export class PrefabHandler {
    private editSession: PrefabEditSession | null = null;

    readonly actions = ACTION_PARAMS;

    getToolDefinition(): ToolDefinition {
        return {
            name: 'prefab',
            description: 'Prefab management — create/list/delete/instantiate prefabs, edit prefab content, apply/revert instance changes.\nEdit workflow: edit_enter → (modify via cocos_node/cocos_component) → edit_save → edit_exit.\nActions: create, list, info, validate, instantiate, unlink, apply, revert, delete, edit_enter, edit_save, edit_exit, edit_test.\nExample: {action:"edit_enter", prefabPath:"db://assets/prefabs/Enemy.prefab"}',
            inputSchema: {
                type: 'object',
                properties: {
                    action: {
                        type: 'string',
                        enum: ['create', 'list', 'info', 'validate', 'instantiate', 'unlink', 'apply', 'revert', 'delete',
                            'edit_enter', 'edit_save', 'edit_exit', 'edit_test'],
                        description: 'Prefab action to perform'
                    },
                    prefabPath: {
                        type: 'string',
                        description: 'Prefab path, e.g. "db://assets/prefabs/Button.prefab"'
                    },
                    folder: {
                        type: 'string',
                        description: 'Folder to filter for list, e.g. "db://assets/prefabs"'
                    },
                    parent: {
                        type: 'string',
                        description: 'Parent node for instantiate/edit_test: UUID, path, or name'
                    },
                    node: {
                        type: 'string',
                        description: 'Target node for unlink/apply/revert: UUID, path, or name'
                    },
                    position: {
                        type: 'object',
                        properties: { x: { type: 'number' }, y: { type: 'number' } },
                        description: 'Initial position for instantiate/edit_test: {x, y}'
                    }
                },
                required: ['action']
            }
        };
    }

    async execute(args: any): Promise<ToolResponse> {
        const validationError = validateArgs(args, 'prefab', ACTION_PARAMS);
        if (validationError) return validationError;

        const { action } = args;

        try {
            switch (action) {
                case 'create':
                    return await this.createPrefab(args.node, args.prefabPath);

                case 'list':
                    return await this.listPrefabs(args.folder);

                case 'info':
                    return await this.getPrefabInfo(args.prefabPath);

                case 'validate':
                    return await this.validatePrefab(args.prefabPath);

                case 'delete':
                    return await this.deletePrefab(this.normalizePrefabUrl(args.prefabPath));

                case 'instantiate':
                    return await this.instantiatePrefab(args);

                case 'unlink':
                    return await SceneBridge.call('prefab_unlink', {
                        node: args.node
                    });

                case 'apply':
                    return await this.applyPrefab(args.node);

                case 'revert':
                    return await this.revertPrefab(args.node);

                case 'edit_enter':
                    return await this.editEnter(args.prefabPath);

                case 'edit_save':
                    return await this.editSave(args.prefabPath);

                case 'edit_exit':
                    return await this.editExit();

                case 'edit_test':
                    return await this.editTest(args);

                default:
                    return { success: false, error: `Unknown prefab action: ${action}`, instruction: guideHint('prefab') };
            }
        } catch (err: any) {
            return { success: false, error: `Prefab action "${action}" failed: ${err.message}` };
        }
    }

    // ────────────────────── Prefab edit mode ──────────────────────

    /**
     * Enter the editor's native prefab edit mode (same as double-clicking a
     * .prefab asset): save the current scene for later restore, then send
     * scene:enter-prefab-edit-mode and wait until the scene process reports
     * prefab-edit mode.
     */
    private async editEnter(prefabPath: string): Promise<ToolResponse> {
        const url = this.normalizePrefabUrl(prefabPath);
        const uuid = await resolveAssetUuid(url);
        if (!uuid) {
            return { success: false, error: `Prefab not found: "${url}". Use {action:"list"} to see available prefabs.` };
        }

        // Refuse to stack edit sessions
        const modeBefore = await queryEditorMode();
        if (modeBefore.mode === 'prefab-edit') {
            const editingUrl = modeBefore.editingUrl || this.editSession?.prefabPath || '';
            if (editingUrl === url || this.editSession?.prefabUuid === uuid) {
                return {
                    success: true,
                    data: { prefabPath: url, prefabUuid: uuid, status: 'editing', prefabRoot: modeBefore.prefabRoot },
                    message: `Already editing ${url}. Modify nodes, then edit_save and edit_exit.`
                };
            }
            return {
                success: false,
                error: `Editor is already in prefab edit mode${editingUrl ? ` for "${editingUrl}"` : ''}. Call edit_save then edit_exit before editing another prefab.`
            };
        }

        // Remember the current scene so edit_exit can restore it — only if it
        // maps to a real .fire asset (unsaved scenes cannot be restored).
        let savedSceneUuid = '';
        let savedSceneUrl = '';
        try {
            const cur = await SceneBridge.call('get_scene_info', {}, 3000);
            savedSceneUuid = cur?.data?.uuid || '';
        } catch (_) { /* no active scene */ }
        if (savedSceneUuid) {
            savedSceneUrl = this.uuidToUrl(savedSceneUuid);
            if (!savedSceneUrl) savedSceneUuid = '';
        }

        // Persist only an already saved scene, keeping the editor undo stack.
        await saveBeforeSwitch();

        // The scene panel owns this handler (confirmed on CC 2.4.x); it calls
        // cc.assetManager.loadAny(uuid) then pushes the prefab onto the edit stack.
        Editor.Ipc.sendToPanel('scene', 'scene:enter-prefab-edit-mode', uuid);

        const modeInfo = await waitForEditorMode('prefab-edit', 8000);
        if (modeInfo.mode !== 'prefab-edit') {
            return {
                success: false,
                error: `Sent scene:enter-prefab-edit-mode for ${url}, but the editor did not switch to prefab edit mode within 8s.`,
                instruction: 'Fallback workflow: {action:"instantiate"} the prefab into the current scene, modify the instance, then {action:"apply"} to write changes back to the asset.'
            };
        }

        this.editSession = { prefabPath: url, prefabUuid: uuid, savedSceneUuid, savedSceneUrl };

        return {
            success: true,
            data: {
                status: 'editing',
                prefabPath: url,
                prefabUuid: uuid,
                prefabRoot: modeInfo.prefabRoot,
                savedScene: savedSceneUrl || null,
                nodeAddressing: modeInfo.prefabRoot
                    ? `Prefab root node is "${modeInfo.prefabRoot.name}" (uuid ${modeInfo.prefabRoot.uuid}). Address nodes by name or uuid; full paths start at "${modeInfo.prefabRoot.path}".`
                    : 'Use cocos_scene {action:"hierarchy"} to inspect the prefab content.',
            },
            message: `Entered prefab edit mode for ${url}.`,
            warning: 'IMPORTANT: after modifying, call {action:"edit_save"} and then {action:"edit_exit"} to return to the scene.'
        };
    }

    /**
     * Save the prefab being edited. Primary path is the editor's own save
     * pipeline (scene:stash-and-save / scene:save-scene), verified by watching
     * the .prefab file mtime. Falls back to serializing the prefab root in the
     * scene process and writing via assetdb.saveExists.
     */
    private async editSave(prefabPath?: string): Promise<ToolResponse> {
        const modeInfo = await queryEditorMode();
        if (modeInfo.mode === 'scene') {
            this.editSession = null;
            return {
                success: false,
                error: 'Not in prefab edit mode — nothing to save. Use {action:"edit_enter"} first, or {action:"apply"} to push a scene instance\'s changes to its prefab.'
            };
        }

        // Resolve which prefab we are saving: explicit arg > session > editor state
        let url = prefabPath ? this.normalizePrefabUrl(prefabPath) : (this.editSession?.prefabPath || '');
        if (!url && /\.prefab$/i.test(modeInfo.editingUrl)) url = modeInfo.editingUrl;
        if (!url) {
            return { success: false, error: 'Cannot determine which prefab is being edited. Pass prefabPath explicitly.' };
        }

        // Refuse to save under a different asset than the one being edited —
        // the fallback path would overwrite that other prefab with this content.
        const actualUrl = /\.prefab$/i.test(modeInfo.editingUrl) ? modeInfo.editingUrl : (this.editSession?.prefabPath || '');
        if (actualUrl && url !== actualUrl) {
            return {
                success: false,
                error: `Currently editing "${actualUrl}" but edit_save was called with "${url}". Omit prefabPath or pass the matching one.`
            };
        }

        const fsPath = this.urlToFsPath(url);
        const fs = require('fs');
        let mtimeBefore = 0;
        try { mtimeBefore = fs.statSync(fsPath).mtimeMs; } catch (_) { /* missing file — treat as 0 */ }

        // Native save, then a second variant if the file did not change
        Editor.Ipc.sendToPanel('scene', 'scene:stash-and-save');
        let verified = await this.waitForFileChange(fsPath, mtimeBefore, 2500);
        if (!verified) {
            Editor.Ipc.sendToPanel('scene', 'scene:save-scene');
            verified = await this.waitForFileChange(fsPath, mtimeBefore, 2000);
        }

        let fallbackUsed = false;
        if (!verified && modeInfo.mode === 'prefab-edit') {
            // Fallback: serialize the live prefab root (fileIds preserved) and
            // overwrite the asset in place. Only safe when we are POSITIVE the
            // editor is in prefab edit mode — never from 'unknown' state.
            const result: any = await SceneBridge.call('prefab_edit_serialize', {
                root: modeInfo.prefabRoot?.uuid || ''
            }, 8000);
            if (!result?.success || !result.data?.serialized) {
                return {
                    success: false,
                    error: `Native save did not update ${url}, and fallback serialization failed: ${result?.error || 'no data'}`
                };
            }
            const json = this.normalizePrefabJson(result.data.serialized);
            const saved = await new Promise<{ ok: boolean; err?: string }>((res) => {
                try {
                    Editor.assetdb.saveExists(url, json, (err: any) => {
                        err ? res({ ok: false, err: err.message || String(err) }) : res({ ok: true });
                    });
                } catch (e: any) {
                    res({ ok: false, err: e.message });
                }
            });
            if (!saved.ok) {
                return { success: false, error: `Failed to save prefab: ${saved.err}` };
            }
            fallbackUsed = true;
            verified = true;
        }

        return {
            success: true,
            data: { status: 'saved', prefabPath: url, verified, fallbackUsed },
            message: verified
                ? `Prefab saved: ${url}${fallbackUsed ? ' (via serialize fallback)' : ''}`
                : `Save requested for ${url}, but the file change could not be confirmed. If no modification was made since the last save this is expected.`,
            warning: 'Call {action:"edit_exit"} to return to the scene.'
        };
    }

    /**
     * Exit prefab edit mode by re-opening the scene that was active before
     * edit_enter (or the first scene in the project as a fallback).
     */
    private async editExit(): Promise<ToolResponse> {
        const modeInfo = await queryEditorMode();
        if (modeInfo.mode === 'scene') {
            this.editSession = null;
            return { success: true, data: { status: 'scene' }, message: 'Already in scene mode.' };
        }

        // Pick the scene to restore
        let targetUuid = this.editSession?.savedSceneUuid || '';
        let targetUrl = this.editSession?.savedSceneUrl || '';
        if (!targetUuid) {
            const first = await this.findFirstScene();
            if (first) { targetUuid = first.uuid; targetUrl = first.url; }
        }
        if (!targetUuid) {
            return {
                success: false,
                error: 'No scene found to return to. Create or open a scene with cocos_scene {action:"create"} / {action:"open"}.'
            };
        }

        // Creator owns the unsaved-changes prompt on leaving prefab mode.

        let oldUuid = '';
        try {
            const cur = await SceneBridge.call('get_scene_info', {}, 2000);
            oldUuid = cur?.data?.uuid || '';
        } catch (_) { /* mid-switch */ }

        Editor.Ipc.sendToMain('scene:open-by-uuid', targetUuid);
        await waitForSceneSwitch(oldUuid, targetUuid);

        const after = await queryEditorMode();
        const verified = after.mode === 'scene';
        this.editSession = null;

        return {
            success: true,
            data: { status: verified ? 'scene' : 'unknown', restoredScene: targetUrl || targetUuid, verified },
            message: verified
                ? `Exited prefab edit mode, back to scene ${targetUrl || targetUuid}.`
                : `Exit requested (opening ${targetUrl || targetUuid}), but scene mode could not be confirmed yet.`
        };
    }

    /**
     * Test a prefab by instantiating it into the current scene. Refuses to run
     * inside prefab edit mode (save + exit first) to avoid nesting a prefab
     * into its own edit scene.
     */
    private async editTest(args: any): Promise<ToolResponse> {
        const modeInfo = await queryEditorMode();
        if (modeInfo.mode === 'prefab-edit') {
            return {
                success: false,
                error: 'Editor is in prefab edit mode. Call {action:"edit_save"} then {action:"edit_exit"} first, then edit_test instantiates the saved prefab into the scene.'
            };
        }

        const result = await this.instantiatePrefab(args);
        if (result.success && result.data) {
            (result.data as any).temporary = true;
            result.message = `${result.message || 'Prefab instantiated for testing.'} This is a TEST instance — remove it with cocos_node {action:"delete"} when done.`;
        }
        return result;
    }

    // ────────────────────── Instance apply / revert ──────────────────────

    /**
     * Apply a prefab instance's scene changes back to its prefab asset
     * (editor-native scene:apply-prefab, verified via asset file mtime).
     */
    private async applyPrefab(nodeRef: string): Promise<ToolResponse> {
        const info: any = await SceneBridge.call('prefab_instance_info', { node: nodeRef });
        if (!info?.success) return info;
        if (!info.data?.isPrefabInstance) {
            return {
                success: false,
                error: `Node "${nodeRef}" is not a prefab instance — nothing to apply. Use {action:"create"} to turn a plain node into a prefab.`
            };
        }

        const rootUuid = info.data.rootUuid;
        const assetUuid = info.data.prefabAssetUuid || '';
        const url = assetUuid ? this.uuidToUrl(assetUuid) : '';
        const fsPath = url ? this.urlToFsPath(url) : '';

        const fs = require('fs');
        let mtimeBefore = 0;
        if (fsPath) {
            try { mtimeBefore = fs.statSync(fsPath).mtimeMs; } catch (_) { /* ignore */ }
        }

        Editor.Ipc.sendToPanel('scene', 'scene:apply-prefab', rootUuid);

        const verified = fsPath ? await this.waitForFileChange(fsPath, mtimeBefore, 5000) : false;
        return {
            success: true,
            data: { node: { uuid: rootUuid, name: info.data.rootName }, prefabPath: url || null, verified },
            message: verified
                ? `Applied instance "${info.data.rootName}" back to ${url}.`
                : `Apply requested for "${info.data.rootName}"${url ? ` → ${url}` : ''}, but the asset file change could not be confirmed (no pending changes?).`
        };
    }

    /**
     * Revert a prefab instance to its asset state (scene:revert-prefab).
     */
    private async revertPrefab(nodeRef: string): Promise<ToolResponse> {
        const info: any = await SceneBridge.call('prefab_instance_info', { node: nodeRef });
        if (!info?.success) return info;
        if (!info.data?.isPrefabInstance) {
            return { success: false, error: `Node "${nodeRef}" is not a prefab instance — nothing to revert.` };
        }

        const rootUuid = info.data.rootUuid;
        Editor.Ipc.sendToPanel('scene', 'scene:revert-prefab', rootUuid);
        await new Promise(r => setTimeout(r, 500));

        return {
            success: true,
            data: { node: { uuid: rootUuid, name: info.data.rootName } },
            message: `Revert requested for instance "${info.data.rootName}". Verify with cocos_node {action:"info"}.`
        };
    }

    // ────────────────────── Asset queries ──────────────────────

    /**
     * Prefab asset metadata: uuid, paths, node/component counts, dependencies.
     */
    private async getPrefabInfo(prefabPath: string): Promise<ToolResponse> {
        const url = this.normalizePrefabUrl(prefabPath);
        const uuid = await resolveAssetUuid(url);
        if (!uuid) {
            return { success: false, error: `Prefab not found: "${url}". Use {action:"list"} to see available prefabs.` };
        }

        const fsPath = this.urlToFsPath(url);
        const fs = require('fs');
        let raw = '';
        try {
            raw = fs.readFileSync(fsPath, 'utf8');
        } catch (err: any) {
            return { success: false, error: `Cannot read prefab file: ${err.message}` };
        }

        let nodeCount = 0, componentCount = 0;
        const depUuids = new Set<string>();
        try {
            const arr = JSON.parse(raw);
            if (Array.isArray(arr)) {
                for (const obj of arr) {
                    const t = obj?.__type__;
                    if (t === 'cc.Node') nodeCount++;
                    else if (typeof t === 'string' && t !== 'cc.Prefab' && t !== 'cc.PrefabInfo' && obj?.node) componentCount++;
                }
            }
            // Collect external dependency uuids (skip self-references)
            const uuidRefs = raw.match(/"__uuid__":\s*"([^"]+)"/g) || [];
            for (const ref of uuidRefs) {
                const m = ref.match(/"__uuid__":\s*"([^"]+)"/);
                if (m && m[1] !== uuid) depUuids.add(m[1]);
            }
        } catch (_) { /* counts stay 0 for unparseable files */ }

        const dependencies = Array.from(depUuids).slice(0, 30).map(depUuid => ({
            uuid: depUuid,
            url: this.uuidToUrl(depUuid) || null
        }));

        return {
            success: true,
            data: {
                uuid,
                path: url,
                fsPath,
                fileSize: raw.length,
                nodeCount,
                componentCount,
                dependencyCount: depUuids.size,
                dependencies
            },
            message: `Prefab ${url}: ${nodeCount} node(s), ${componentCount} component(s), ${depUuids.size} dependenc(ies).`
        };
    }

    /**
     * Validate prefab file integrity — parse the JSON and check the structural
     * invariants the 2.x editor requires to load it without crashing.
     */
    private async validatePrefab(prefabPath: string): Promise<ToolResponse> {
        const url = this.normalizePrefabUrl(prefabPath);
        const uuid = await resolveAssetUuid(url);
        if (!uuid) {
            return { success: false, error: `Prefab not found: "${url}".` };
        }

        const fs = require('fs');
        let raw = '';
        try {
            raw = fs.readFileSync(this.urlToFsPath(url), 'utf8');
        } catch (err: any) {
            return { success: false, error: `Cannot read prefab file: ${err.message}` };
        }

        const warnings: string[] = [];
        let arr: any;
        try {
            arr = JSON.parse(raw);
        } catch (e: any) {
            return { success: true, data: { valid: false, warnings: [`Invalid JSON: ${e.message}`] } };
        }

        if (!Array.isArray(arr) || arr.length === 0) {
            return { success: true, data: { valid: false, warnings: ['Prefab file is not a non-empty serialized array.'] } };
        }

        const errors: string[] = [];

        const prefabObj = arr.find((o: any) => o?.__type__ === 'cc.Prefab');
        if (!prefabObj) errors.push('No cc.Prefab object found in file.');
        else if (!prefabObj.data || typeof prefabObj.data.__id__ !== 'number') errors.push('cc.Prefab has no data root reference.');

        // A prefab must never embed a scene. Editor.serialize follows `_parent`,
        // so serializing a node that is still attached to the scene graph pulls
        // cc.Scene and every sibling subtree into the file.
        const sceneIdx = arr.findIndex((o: any) => o?.__type__ === 'cc.Scene');
        if (sceneIdx !== -1) {
            errors.push(`File contains a cc.Scene at index ${sceneIdx} — the whole scene was serialized into the prefab. Re-create it with {action:"create"}.`);
        }

        // The prefab root must be parentless.
        const rootId = prefabObj?.data?.__id__;
        if (typeof rootId === 'number' && arr[rootId]?._parent) {
            errors.push('Prefab root still has a _parent — the source node was not detached from the scene graph.');
        }

        // Every cc.Node in the file must be reachable from the root through
        // `_children`; anything else is leaked scene content.
        if (typeof rootId === 'number' && arr[rootId]) {
            const reachable = new Set<number>();
            const walk = (idx: number) => {
                if (reachable.has(idx)) return;
                reachable.add(idx);
                for (const ch of (arr[idx]?._children || [])) {
                    if (typeof ch?.__id__ === 'number') walk(ch.__id__);
                }
            };
            walk(rootId);
            const orphans: number[] = [];
            for (let i = 0; i < arr.length; i++) {
                if (arr[i]?.__type__ === 'cc.Node' && !reachable.has(i)) orphans.push(i);
            }
            if (orphans.length > 0) {
                errors.push(`${orphans.length} cc.Node object(s) are not reachable from the prefab root (e.g. index ${orphans.slice(0, 5).join(', ')}) — leaked scene content.`);
            }
        }

        let nullAssetInfos = 0, missingFileIds = 0;
        for (const obj of arr) {
            if (obj?.__type__ === 'cc.PrefabInfo') {
                if (obj.asset === null || obj.asset === undefined) nullAssetInfos++;
                if (!obj.fileId) missingFileIds++;
            }
        }
        if (nullAssetInfos > 0) {
            errors.push(`${nullAssetInfos} cc.PrefabInfo object(s) have a null asset — the 2.x editor crashes loading such prefabs ("Cannot read property 'asset' of null"). Re-save the prefab to repair.`);
        }
        // The root legitimately carries an empty fileId, so only flag the rest.
        if (missingFileIds > 1) {
            warnings.push(`${missingFileIds - 1} non-root cc.PrefabInfo object(s) missing fileId — instance overrides in scenes may not resolve.`);
        }

        const valid = errors.length === 0;
        const issues = errors.concat(warnings);
        return {
            success: true,
            data: { valid, uuid, path: url, errors, warnings, issues },
            message: valid
                ? `Prefab ${url} looks valid.${warnings.length ? ` Warnings: ${warnings.join(' | ')}` : ''}`
                : `Prefab ${url} is INVALID: ${errors.join(' | ')}`
        };
    }

    // ────────────────────── Create / list / delete / instantiate ──────────────────────

    /**
     * Instantiate a prefab into the current scene (db:// URL resolved to uuid
     * in the main process where Editor.assetdb is available).
     */
    private async instantiatePrefab(args: any): Promise<ToolResponse> {
        let resolvedPath = args.prefabPath;
        if (resolvedPath && resolvedPath.startsWith('db://')) {
            try {
                const uuid = Editor.assetdb.urlToUuid(resolvedPath);
                if (uuid) resolvedPath = uuid;
            } catch (e) { /* fallback to original path */ }
        }
        return await SceneBridge.call('prefab_instantiate', {
            prefabPath: resolvedPath,
            parent: args.parent,
            position: args.position
        });
    }

    /**
     * Create a prefab from a scene node.
     * 1. Scene-bridge serializes the node to prefab JSON
     * 2. Write to disk via fs, then Editor.assetdb.refresh to import
     */
    private async createPrefab(nodeRef: string, prefabPath: string): Promise<ToolResponse> {
        // Step 1: Get serialized prefab data from scene script
        const result: any = await SceneBridge.call('prefab_create', { node: nodeRef });
        if (!result || !result.success) {
            return { success: false, error: result?.error || `Failed to serialize node: ${nodeRef}` };
        }

        const serializedData = result.data?.serialized;
        if (!serializedData) {
            return { success: false, error: 'No serialized data returned from scene script' };
        }

        const url = this.normalizePrefabUrl(prefabPath);

        // Step 2: Convert db:// URL to absolute filesystem path
        let fsPath: string;
        try {
            fsPath = this.urlToFsPath(url);
        } catch (err: any) {
            return { success: false, error: `Failed to resolve path: ${err.message}` };
        }

        // Step 3: Ensure parent directory exists and write file
        try {
            const fs = require('fs');
            const path = require('path');
            const dir = path.dirname(fsPath);
            if (!fs.existsSync(dir)) {
                fs.mkdirSync(dir, { recursive: true });
            }
            fs.writeFileSync(fsPath, this.normalizePrefabJson(serializedData), {encoding:'utf8',flag:'wx'});
            dlog(`[MCP] Prefab written to: ${fsPath}`);
        } catch (err: any) {
            return { success: false, error: `Failed to write prefab file: ${err.message}` };
        }

        // Step 4: Tell editor to import the new file
        return new Promise<ToolResponse>((resolve) => {
            try {
                Editor.assetdb.refresh(url.replace(/\/[^/]+\.prefab$/, ''), (err: any) => {
                    if (err) {
                        // Non-fatal: file exists, just editor needs to pick it up
                        console.warn(`[MCP] assetdb.refresh warning: ${err.message || err}`);
                    }
                    resolve({
                        success: true,
                        data: { prefabPath: url, fsPath },
                        message: `Prefab created: ${url} from node "${nodeRef}"`
                    });
                });
            } catch (err: any) {
                // File was written, just refresh failed
                resolve({
                    success: true,
                    data: { prefabPath: url, fsPath, refreshFailed: true },
                    message: `Prefab file written: ${url} (editor refresh may be needed)`
                });
            }
        });
    }

    /**
     * List all .prefab files via Editor.assetdb
     */
    private listPrefabs(folder?: string): Promise<ToolResponse> {
        return new Promise((resolve) => {
            try {
                const pattern = folder
                    ? `${folder.replace(/\/$/, '')}/**/*.prefab`
                    : 'db://assets/**/*.prefab';

                Editor.assetdb.queryAssets(
                    pattern,
                    null,
                    (err: any, results: any[]) => {
                        if (err) {
                            resolve({ success: false, error: `Failed to list prefabs: ${err.message || err}` });
                            return;
                        }
                        const prefabs = (results || []).filter((item:any)=>/\.prefab$/i.test(item.url)).map((item: any) => ({
                            name: item.url.split('/').pop()?.replace('.prefab', '') || item.url,
                            uuid: item.uuid,
                            path: item.url,
                            folder: item.url.substring(0, item.url.lastIndexOf('/'))
                        }));
                        resolve({
                            success: true,
                            data: { prefabs, count: prefabs.length },
                            message: `Found ${prefabs.length} prefab(s).`
                        });
                    }
                );
            } catch (err: any) {
                resolve({ success: false, error: `Failed to list prefabs: ${err.message}` });
            }
        });
    }

    /**
     * Delete a prefab file via Editor.assetdb
     */
    private deletePrefab(prefabPath: string): Promise<ToolResponse> {
        return new Promise((resolve) => {
            try {
                const file = this.urlToFsPath(prefabPath);
                if (!require('fs').existsSync(file)) return resolve({success:false,error:'Prefab does not exist'});
                Editor.assetdb.delete([prefabPath], async (err: any) => {
                    if (err) {
                        resolve({ success: false, error: `Failed to delete prefab: ${err.message || err}` });
                        return;
                    }
                    const fs = require('fs');
                    for (let i=0; i<50 && fs.existsSync(file); i++) await new Promise(r=>setTimeout(r,50));
                    if (fs.existsSync(file)) return resolve({success:false,error:'Prefab deletion not confirmed'});
                    resolve({
                        success: true,
                        data: { path: prefabPath },
                        message: `Prefab deleted: ${prefabPath}`
                    });
                });
            } catch (err: any) {
                resolve({ success: false, error: `Failed to delete prefab: ${err.message}` });
            }
        });
    }

    // ────────────────────── Helpers ──────────────────────

    /** Ensure a db:// URL ending in .prefab */
    private normalizePrefabUrl(prefabPath: string): string {
        let url = prefabPath;
        if (!url.endsWith('.prefab')) url += '.prefab';
        if (!url.startsWith('db://')) url = `db://assets/${url}`;
        return assetUrl(url);
    }

    /** Convert db:// URL to absolute filesystem path */
    private urlToFsPath(url: string): string {
        assetUrl(url);
        if (typeof Editor.assetdb.urlToFspath === 'function') {
            return projectFile(Editor.assetdb.urlToFspath(url), '.prefab');
        }
        // Fallback: manual conversion
        const projectPath = getProjectPath();
        const relativePath = url.replace('db://assets/', 'assets/');
        return projectFile(require('path').join(projectPath, relativePath), '.prefab');
    }

    /** Synchronous uuid → db:// URL lookup ('' when unavailable) */
    private uuidToUrl(uuid: string): string {
        try {
            if (typeof Editor.assetdb.uuidToUrl === 'function') {
                return Editor.assetdb.uuidToUrl(uuid) || '';
            }
        } catch (_) { /* ignore */ }
        return '';
    }

    /** Poll a file's mtime until it changes (returns false on timeout). */
    private async waitForFileChange(fsPath: string, mtimeBefore: number, timeoutMs: number): Promise<boolean> {
        const fs = require('fs');
        const start = Date.now();
        while (Date.now() - start < timeoutMs) {
            await new Promise(r => setTimeout(r, 250));
            try {
                if (fs.statSync(fsPath).mtimeMs > mtimeBefore) return true;
            } catch (_) { /* file mid-write or missing — keep polling */ }
        }
        return false;
    }

    /** Find the first .fire scene in the project (edit_exit fallback). */
    private findFirstScene(): Promise<{ uuid: string; url: string } | null> {
        return new Promise((resolve) => {
            try {
                Editor.assetdb.queryAssets('db://assets/**/*.fire', null, (err: any, results: any[]) => {
                    if (err || !results || results.length === 0) { resolve(null); return; }
                    resolve({ uuid: results[0].uuid, url: results[0].url });
                });
            } catch (_) {
                resolve(null);
            }
        });
    }

    /**
     * Repair a serialized .prefab so the editor can load it without crashing.
     *
     * In CC 2.x the serializer can emit cc.PrefabInfo objects whose `asset` is
     * null (the prefab gets treated as an external ref instead of the in-file
     * cc.Prefab). Loading such a file throws "Cannot read property 'asset' of
     * null". The fix is to point every null PrefabInfo.asset at the in-file
     * cc.Prefab object (normally __id__ 0).
     *
     * Defensive: any parse failure or unexpected shape returns the input
     * unchanged, so a malformed assumption can never corrupt the output.
     */
    private normalizePrefabJson(raw: string): string {
        let arr: any;
        try { arr = JSON.parse(raw); } catch { return raw; }
        if (!Array.isArray(arr) || arr.length === 0) return raw;

        const prefabIdx = arr.findIndex(
            (o: any) => o && typeof o.__type__ === 'string' && o.__type__.indexOf('cc.Prefab') !== -1
        );
        if (prefabIdx === -1) return raw; // not a recognizable prefab layout

        let changed = false;
        for (const obj of arr) {
            if (obj && obj.__type__ === 'cc.PrefabInfo' && (obj.asset === null || obj.asset === undefined)) {
                obj.asset = { __id__: prefabIdx };
                changed = true;
            }
        }
        return changed ? JSON.stringify(arr) : raw;
    }
}
