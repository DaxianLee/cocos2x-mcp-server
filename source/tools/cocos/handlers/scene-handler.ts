/**
 * Scene Handler — cocos_scene (Cocos Creator 2.x)
 * Actions: get_info, hierarchy, list, open, save, create, is_ready
 */

import { assetUrl } from '../utils/project-files';
import { ToolResponse, ToolDefinition } from '../../../types';
import { SceneBridge } from '../../../scene-bridge/bridge';
import { validateArgs, ActionDef, guideHint } from '../utils/param-validator';
import { saveBeforeSwitch, waitForSceneSwitch, resolveAssetUuid } from '../utils/scene-state';

declare const Editor: any;

const ACTION_PARAMS: Record<string, ActionDef> = {
    get_info: {},
    hierarchy: { optional: ['includeComponents'] },
    list: {},
    open: { required: ['scenePath'] },
    save: {},
    create: { required: ['name'], optional: ['path'] },
    is_ready: {},
};

export class SceneHandler {
    readonly actions = ACTION_PARAMS;

    getToolDefinition(): ToolDefinition {
        return {
            name: 'scene',
            description: 'Scene management — open/save/create scenes, get hierarchy, check readiness.\nActions: get_info, hierarchy, list, open, save, create, is_ready.\nExample: {action:"hierarchy"} or {action:"create", name:"GamePlay"}',
            inputSchema: {
                type: 'object',
                properties: {
                    action: {
                        type: 'string',
                        enum: ['get_info', 'hierarchy', 'list', 'open', 'save', 'create', 'is_ready'],
                        description: 'Scene action to perform'
                    },
                    scenePath: {
                        type: 'string',
                        description: 'Scene path for open, e.g. "db://assets/Scene/Game.fire"'
                    },
                    name: {
                        type: 'string',
                        description: 'Scene name for create, e.g. "GamePlay"'
                    },
                    path: {
                        type: 'string',
                        description: 'Folder path for create (default: "db://assets/Scene/")'
                    },
                    includeComponents: {
                        type: 'boolean',
                        description: 'Include component details in hierarchy output',
                        default: false
                    }
                },
                required: ['action']
            }
        };
    }

    async execute(args: any): Promise<ToolResponse> {
        const validationError = validateArgs(args, 'scene', ACTION_PARAMS);
        if (validationError) return validationError;

        const { action } = args;

        try {
            switch (action) {
                case 'get_info':
                    return await SceneBridge.call('get_scene_info', {});

                case 'hierarchy':
                    return await SceneBridge.call('get_hierarchy', {
                        includeComponents: args.includeComponents || false
                    });

                case 'is_ready':
                    return await SceneBridge.call('is_ready', {});

                case 'list':
                    return await this.listScenes();

                case 'open':
                    return await this.openScene(args.scenePath);

                case 'save':
                    return await this.saveScene();

                case 'create':
                    return await this.createScene(args.name, args.path);

                default:
                    return { success: false, error: `Unknown scene action: ${action}`, instruction: guideHint('scene') };
            }
        } catch (err: any) {
            return { success: false, error: `Scene action "${action}" failed: ${err.message}` };
        }
    }

    /**
     * List all .fire scene files via Editor.assetdb
     */
    private listScenes(): Promise<ToolResponse> {
        return new Promise((resolve) => {
            try {
                Editor.assetdb.queryAssets(
                    'db://assets/**/*.fire',
                    null,
                    (err: any, results: any[]) => {
                        if (err) {
                            resolve({ success: false, error: `Failed to list scenes: ${err.message || err}` });
                            return;
                        }
                        const scenes = (results || []).filter((item:any)=>/\.fire$/i.test(item.url)).map((item: any) => ({
                            name: item.url.split('/').pop()?.replace('.fire', '') || item.url,
                            uuid: item.uuid,
                            path: item.url,
                        }));
                        resolve({
                            success: true,
                            data: { scenes, count: scenes.length },
                            message: `Found ${scenes.length} scene(s).`
                        });
                    }
                );
            } catch (err: any) {
                resolve({ success: false, error: `Failed to list scenes: ${err.message}` });
            }
        });
    }

    /**
     * Open a scene by path — resolve UUID via assetdb, then send IPC.
     * In 2.x, use Editor.assetdb.urlToUuid() (not queryUuidByUrl which is 3.x).
     */
    private async openScene(scenePath: string): Promise<ToolResponse> {
        try {
            if (!assetUrl(scenePath).endsWith('.fire')) throw new Error('Expected a .fire scene');
            const uuid = await resolveAssetUuid(scenePath);
            if (!uuid) {
                return { success: false, error: `Scene not found: "${scenePath}". Make sure the path is correct (e.g. "db://assets/Scene/Game.fire").` };
            }

            // Record the current scene id, trigger the (async) open, then wait
            // until the scene process has actually switched. Without this an
            // immediate hierarchy query returns the PREVIOUS scene, because
            // scene:open-by-uuid only *starts* loading the new scene.
            let oldUuid = '';
            try {
                const cur = await SceneBridge.call('get_scene_info', {}, 2000);
                oldUuid = cur?.data?.uuid || '';
            } catch (_) { /* no current scene */ }

            if (oldUuid !== uuid) {
                await saveBeforeSwitch();
                Editor.Ipc.sendToMain('scene:open-by-uuid', uuid);
            }
            const ready = await waitForSceneSwitch(oldUuid, uuid);
            return {
                success: ready,
                error: ready ? undefined : 'Scene switch timed out',
                data: { uuid, path: scenePath, ready },
                message: ready
                    ? `Opened scene: ${scenePath}`
                    : `Open triggered for ${scenePath}, but the readiness wait timed out; the scene may still be loading.`
            };
        } catch (err: any) {
            return { success: false, error: `Failed to open scene: ${err.message}` };
        }
    }

    /**
     * Save the current scene.
     *
     * In Cocos Creator 2.x, scene save is handled by the scene panel (renderer process),
     * so we must use sendToPanel('scene', ...) instead of sendToMain(...).
     * sendToMain only reaches main-process IPC handlers, which do not include save.
     */
    private saveScene(): Promise<ToolResponse> {
        return new Promise((resolve) => {
            try {
                // Primary: send to scene panel which handles stash-and-save in 2.x
                if (Editor.Ipc && typeof Editor.Ipc.sendToPanel === 'function') {
                    Editor.Ipc.sendToPanel('scene', 'scene:stash-and-save');
                } else if (Editor.Ipc && typeof Editor.Ipc.sendToAll === 'function') {
                    // Fallback: broadcast to all processes
                    Editor.Ipc.sendToAll('scene:stash-and-save');
                } else {
                    resolve({ success: false, error: 'Editor.Ipc not available — cannot save scene.' });
                    return;
                }
                resolve({
                    success: true,
                    message: 'Scene save requested.'
                });
            } catch (err: any) {
                resolve({ success: false, error: `Failed to save scene: ${err.message}` });
            }
        });
    }

    /**
     * Create a new scene via Editor.assetdb.create().
     * Uses a minimal 2.x .fire scene structure with Canvas node.
     */
    private async createScene(name: string, folder?: string): Promise<ToolResponse> {
        if (typeof name !== 'string' || !name.trim() || /[\\/]/.test(name)) throw new Error('Invalid scene name');
        const targetFolder = folder || 'db://assets/Scene';
        const sceneUrl = assetUrl(`${targetFolder.replace(/\/$/, '')}/${name}.fire`);

        if (await resolveAssetUuid(sceneUrl)) throw new Error('Scene already exists');
        await saveBeforeSwitch();
        // Minimal 2.x .fire scene: SceneAsset → Scene → Canvas node with cc.Canvas component
        const minimalScene = JSON.stringify([
            {
                "__type__": "cc.SceneAsset",
                "_name": "",
                "_objFlags": 0,
                "_native": "",
                "scene": { "__id__": 1 }
            },
            {
                "__type__": "cc.Scene",
                "_objFlags": 0,
                "_parent": null,
                "_children": [{ "__id__": 2 }],
                "_active": true,
                "_components": [],
                "_prefab": null,
                "_opacity": 255,
                "_color": { "__type__": "cc.Color", "r": 255, "g": 255, "b": 255, "a": 255 },
                "_contentSize": { "__type__": "cc.Size", "width": 0, "height": 0 },
                "_anchorPoint": { "__type__": "cc.Vec2", "x": 0, "y": 0 },
                "_trs": { "__type__": "TypedArray", "ctor": "Float64Array", "array": [0, 0, 0, 0, 0, 0, 1, 1, 1, 1] },
                "_eulerAngles": { "__type__": "cc.Vec3", "x": 0, "y": 0, "z": 0 },
                "_skewX": 0,
                "_skewY": 0,
                "_is3DNode": false,
                "_groupIndex": 0,
                "groupIndex": 0,
                "autoReleaseAssets": false,
                "_id": ""
            },
            {
                "__type__": "cc.Node",
                "_name": "Canvas",
                "_objFlags": 0,
                "_parent": { "__id__": 1 },
                "_children": [],
                "_active": true,
                "_components": [{ "__id__": 3 }, { "__id__": 4 }],
                "_prefab": null,
                "_opacity": 255,
                "_color": { "__type__": "cc.Color", "r": 255, "g": 255, "b": 255, "a": 255 },
                "_contentSize": { "__type__": "cc.Size", "width": 960, "height": 640 },
                "_anchorPoint": { "__type__": "cc.Vec2", "x": 0.5, "y": 0.5 },
                "_trs": { "__type__": "TypedArray", "ctor": "Float64Array", "array": [480, 320, 0, 0, 0, 0, 1, 1, 1, 1] },
                "_eulerAngles": { "__type__": "cc.Vec3", "x": 0, "y": 0, "z": 0 },
                "_skewX": 0,
                "_skewY": 0,
                "_is3DNode": false,
                "_groupIndex": 0,
                "groupIndex": 0,
                "_id": ""
            },
            {
                "__type__": "cc.Canvas",
                "_name": "",
                "_objFlags": 0,
                "node": { "__id__": 2 },
                "_enabled": true,
                "_designResolution": { "__type__": "cc.Size", "width": 960, "height": 640 },
                "_fitWidth": false,
                "_fitHeight": true
            },
            {
                "__type__": "cc.Widget",
                "_name": "",
                "_objFlags": 0,
                "node": { "__id__": 2 },
                "_enabled": true,
                "alignMode": 1,
                "_target": null,
                "_alignFlags": 45,
                "_left": 0,
                "_right": 0,
                "_top": 0,
                "_bottom": 0,
                "_isAbsLeft": true,
                "_isAbsRight": true,
                "_isAbsTop": true,
                "_isAbsBottom": true
            }
        ], null, 2);

        return new Promise((resolve) => {
            try {
                Editor.assetdb.create(sceneUrl, minimalScene, async (err: any, results: any[]) => {
                    if (err) {
                        resolve({ success: false, error: `Failed to create scene: ${err.message || err}` });
                        return;
                    }
                    const info = results && results[0];
                    const uuid = info?.uuid || null;

                    try {
                        if (!uuid) throw new Error('Scene created without a UUID');
                        Editor.Ipc.sendToMain('scene:open-by-uuid', uuid);
                        const ready = await waitForSceneSwitch('', uuid);
                        resolve({success:ready, data:{name,path:sceneUrl,uuid,ready},
                            error:ready ? undefined : 'Scene was created but did not open in time'});
                    } catch (e:any) { resolve({success:false,error:e.message}); }
                });
            } catch (err: any) {
                resolve({ success: false, error: `Failed to create scene: ${err.message}` });
            }
        });
    }
}
