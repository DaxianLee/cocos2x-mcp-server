/**
 * Editor Mode Detection Utility (2.x)
 * Detects whether the editor is in scene mode or prefab-edit mode via the
 * scene-script `prefab_mode_info` probe, which combines multiple signals:
 * the _Scene editing URL (ends with .prefab), the hidden background node
 * ("should_hide_in_hierarchy"), and the scene tree shape.
 */

import { SceneBridge } from '../../../scene-bridge/bridge';

export type EditorMode = 'scene' | 'prefab-edit' | 'unknown';

export interface PrefabEditRoot {
    uuid: string;
    name: string;
    path: string;
    childCount: number;
    /** uuid of the prefab asset the root is linked to ('' if unlinked) */
    prefabAssetUuid: string;
}

export interface EditorModeInfo {
    mode: EditorMode;
    /** URL of the asset being edited, when the scene process exposes it */
    editingUrl: string;
    /** Prefab root node (only meaningful in prefab-edit mode) */
    prefabRoot: PrefabEditRoot | null;
}

/**
 * Query the current editor mode from the scene process.
 */
export async function queryEditorMode(): Promise<EditorModeInfo> {
    try {
        const result = await SceneBridge.call('prefab_mode_info', {}, 5000);
        if (!result?.success || !result.data) {
            return { mode: 'unknown', editingUrl: '', prefabRoot: null };
        }
        const data = result.data;
        return {
            mode: data.inPrefabMode ? 'prefab-edit' : 'scene',
            editingUrl: data.editingUrl || '',
            prefabRoot: data.root || null,
        };
    } catch (err: any) {
        console.error('[editor-mode] Failed to query editor mode:', err);
        return { mode: 'unknown', editingUrl: '', prefabRoot: null };
    }
}

/**
 * Poll until the editor reaches the wanted mode (or timeout). Transient
 * bridge failures during the mode switch are treated as "still switching".
 * Returns the final mode info; caller checks `.mode`.
 */
export async function waitForEditorMode(wanted: EditorMode, timeoutMs = 8000): Promise<EditorModeInfo> {
    const start = Date.now();
    let last: EditorModeInfo = { mode: 'unknown', editingUrl: '', prefabRoot: null };
    while (Date.now() - start < timeoutMs) {
        await new Promise(r => setTimeout(r, 250));
        last = await queryEditorMode();
        if (last.mode === wanted) {
            // Let the scene process settle before callers query further.
            await new Promise(r => setTimeout(r, 200));
            return last;
        }
    }
    return last;
}
