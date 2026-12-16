/**
 * Scene State Utilities (2.x) — shared by scene-handler and prefab-handler.
 *
 * Covers the three primitives every editor-state switch needs:
 *  - saveBeforeSwitch: save existing scenes without erasing undo state
 *  - waitForSceneSwitch: poll until the scene process finished switching
 *  - resolveAssetUuid:   db:// URL → uuid with sync/async assetdb fallbacks
 */

import { SceneBridge } from '../../../scene-bridge/bridge';

declare const Editor: any;

// Creator's preview service receives its design dimensions after the scene script becomes reachable.
let previewAfter = 0;
export async function waitForPreviewScene(): Promise<void> {
    const delay = previewAfter - Date.now();
    if (delay > 0) await new Promise(resolve => setTimeout(resolve, Math.min(1500, delay)));
    const result = await SceneBridge.call('is_ready', {}, 2500);
    if (!result?.data?.ready) throw new Error('Open a scene before starting preview');
}


/** Request a save for persisted scenes. Let Creator handle unsaved changes and undo. */
export async function saveBeforeSwitch(): Promise<void> {
    const result = await SceneBridge.call('is_scene_persisted', {}, 3000);
    if (result?.data?.persisted && typeof Editor.Ipc?.sendToPanel === 'function') {
        Editor.Ipc.sendToPanel('scene', 'scene:stash-and-save');
    }
}

/**
 * Poll the scene process until the active scene has switched to the target
 * (or away from the previous one) and is queryable again. During a scene
 * switch the scene-script process is torn down and re-injected, so
 * callSceneScript calls fail transiently — those are swallowed and treated
 * as "still switching". Returns true once ready, false on timeout.
 */
export async function waitForSceneSwitch(oldUuid: string, targetUuid: string, timeoutMs = 8000): Promise<boolean> {
    const start = Date.now();
    while (Date.now() - start < timeoutMs) {
        await new Promise(r => setTimeout(r, 200));
        try {
            const info = await SceneBridge.call('get_scene_info', {}, 2000);
            const cur = info?.data?.uuid;
            if (cur && (targetUuid ? cur === targetUuid : cur !== oldUuid)) {
                previewAfter = Date.now() + 1500;
                // Let the scene finish populating its node tree before returning.
                await new Promise(r => setTimeout(r, 200));
                return true;
            }
        } catch (_) {
            // Scene process is mid-reload — keep waiting.
        }
    }
    return false;
}

/**
 * Resolve a db:// asset URL to its uuid. 2.x urlToUuid is synchronous;
 * queryInfoByUrl is the callback-based fallback. Returns '' when not found.
 */
export async function resolveAssetUuid(url: string): Promise<string> {
    let uuid = '';
    if (typeof Editor.assetdb.urlToUuid === 'function') {
        try { uuid = Editor.assetdb.urlToUuid(url) || ''; } catch (_) { /* not synchronous */ }
    }
    if (!uuid && typeof Editor.assetdb.queryInfoByUrl === 'function') {
        uuid = await new Promise<string>((res) => {
            Editor.assetdb.queryInfoByUrl(url, (err: any, info: any) =>
                res((!err && info && info.uuid) ? info.uuid : ''));
        });
    }
    return uuid;
}
