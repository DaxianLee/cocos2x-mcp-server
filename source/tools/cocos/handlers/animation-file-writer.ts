/**
 * Animation File Writer — direct .anim file writing for cocos_animation (Cocos Creator 2.x)
 *
 * Creator reads root properties from curveData.props / curveData.comps.
 * Only descendant tracks belong under curveData.paths[childPath].
 */

import * as fs from 'fs';
import * as path from 'path';
import { assetUrl, projectFile, replaceAssetJson } from '../utils/project-files';
import { ToolResponse } from '../../../types';

declare const Editor: any;

// Serialized sprite tracks refer to the SpriteFrame subasset, never the texture path.
function spriteFrameValue(value: any) {
    if (value === null) return null;
    const ref = typeof value === 'string' ? value : value?.__uuid__;
    if (typeof ref !== 'string' || !ref) throw new Error('Expected a SpriteFrame UUID or image URL');
    const db = Editor.assetdb;
    const info = ref.startsWith('db://') ? db.assetInfo(assetUrl(ref)) : db.assetInfoByUuid(ref);
    if (info?.type === 'sprite-frame' && info.uuid) return { __uuid__: info.uuid };
    if (info?.type === 'texture') {
        const frames = (db.subAssetInfosByUuid(info.uuid) || []).filter((item: any) => item.type === 'sprite-frame');
        if (frames.length === 1 && frames[0].uuid) return { __uuid__: frames[0].uuid };
    }
    throw new Error('Image must resolve to one SpriteFrame. Check its import type or specify the frame UUID.');
}

/**
 * Resolve a clip UUID to a filesystem path, ensuring it points to a .anim file.
 * In Cocos Creator 2.x, urlToFspath() may return the parent directory instead
 * of the actual .anim file. This function detects and corrects that case.
 */
function ensureFilePath(fspath: string, url?: string): string {
    // Never infer a clip from directory order. A directory alone cannot
    // identify a UUID, even if only one clip happens to be present.
    if (fs.statSync(fspath).isDirectory()) {
        const file = url && url.split('/').pop();
        if (!file || !file.endsWith('.anim')) throw new Error('Cannot identify the animation clip');
        return path.join(fspath, file);
    }
    return fspath;
}

/**
 * Write animation data directly to .anim file (2.x format).
 * Bypasses the need for animation edit mode entirely.
 */
export async function handleBatchViaFile(args: any, data: any): Promise<ToolResponse> {
    if (typeof data === 'string') {
        try { data = JSON.parse(data); }
        catch { return { success:false, error:'Invalid animation JSON' }; }
    }
    if (!data || (!Array.isArray(data.tracks) && !Array.isArray(data.events)) ||
        (data.tracks != null && !Array.isArray(data.tracks)) || (data.events != null && !Array.isArray(data.events))) {
        return { success:false, error:'Expected animation tracks or events' };
    }
    const clipUuid = args.clipUuid;

    // 1. Resolve clip UUID to file path via Editor.assetdb
    //    In Cocos Creator 2.x, prefer synchronous APIs: uuidToUrl → urlToFspath
    //    Fall back to callback-based queryPathByUuid if sync APIs are unavailable
    let filePath: string;
    try {
        filePath = await new Promise<string>((resolve, reject) => {
            // Try sync approach: uuidToUrl + urlToFspath
            if (typeof Editor.assetdb.uuidToUrl === 'function' &&
                typeof Editor.assetdb.urlToFspath === 'function') {
                try {
                    const url = Editor.assetdb.uuidToUrl(clipUuid);
                    if (url) {
                        const fspath = Editor.assetdb.urlToFspath(url);
                        if (fspath) {
                            // Fix: urlToFspath may return a directory instead of the file.
                            // Verify and correct the path using the URL as a hint.
                            resolve(ensureFilePath(fspath, url));
                            return;
                        }
                    }
                } catch (_) { /* fall through to callback API */ }
            }
            // Fallback: callback-based queryPathByUuid
            if (typeof Editor.assetdb.queryPathByUuid === 'function') {
                Editor.assetdb.queryPathByUuid(clipUuid, (err: any, resolvedPath: string) => {
                    if (err || !resolvedPath) {
                        reject(new Error(`Cannot resolve file path for clip UUID: ${clipUuid}`));
                    } else {
                        try { resolve(ensureFilePath(resolvedPath)); }
                        catch (error) { reject(error); }
                    }
                });
                return;
            }
            reject(new Error(`Cannot resolve file path for clip UUID: ${clipUuid} — no compatible assetdb API found`));
        });
    } catch (e: any) {
        return { success: false, error: e.message };
    }


    // 2. Read existing .anim file to preserve name/meta
    let existingData: any = null;
    let clipName = 'animation';
    try {
        filePath = projectFile(filePath, '.anim');
        const content = fs.readFileSync(filePath, 'utf-8');
        existingData = JSON.parse(content);
        if (existingData?.__type__ !== 'cc.AnimationClip') throw new Error('Not a Creator animation clip');
        if (existingData._name) {
            clipName = existingData._name;
        }
    } catch (_e: any) {
        return { success:false, error:'Cannot read a valid animation clip for this UUID' };
    }

    // 3. Build the 2.x .anim JSON content
    const sample = data.sample ?? (existingData?.sample) ?? 30;
    const speed = data.speed ?? (existingData?.speed) ?? 1;
    if (!Number.isFinite(sample) || sample <= 0 || !Number.isFinite(speed)) {
        return {success:false, error:'Invalid animation sample rate or speed'};
    }
    let wrapMode = data.wrapMode ?? (existingData?.wrapMode) ?? 1;

    if (typeof wrapMode === 'string') {
        const wrapModeMap: Record<string, number> = {
            'default': 0, 'normal': 1, 'loop': 2, 'ping-pong': 36, 'pingpong': 36,
            'reverse': 22, 'loop-reverse': 5, 'loopreverse': 5
        };
        wrapMode = wrapModeMap[wrapMode.toLowerCase()] ?? 1;
    }

    // Build curveData in 2.x format
    const paths: Record<string, any> = Object.create(null);

    if (data.tracks && Array.isArray(data.tracks)) {
        for (const track of data.tracks) {
            const propKey = track.propKey || track.path || track.prop;
            if (typeof propKey !== 'string' || !propKey || !Array.isArray(track.keyframes) ||
                track.keyframes.some((kf: any) => !Number.isFinite(Number(kf.frame)))) {
                return {success:false, error:'Invalid animation track or keyframe'};
            }

            const trackNodePath = track.nodePath ?? args.nodePath ?? '';
            if (typeof trackNodePath !== 'string') return {success:false, error:'Expected a relative node path'};
            const keyframes = track.keyframes || [];

            if (!paths[trackNodePath]) {
                paths[trackNodePath] = { props: Object.create(null), comps: Object.create(null) };
            }

            // Determine if this is a component property or node property
            const isCompProp = propKey.includes('.');
            const isSpriteFrame = propKey === 'spriteFrame' || propKey === 'cc.Sprite.spriteFrame';

            if (isSpriteFrame) {
                if (!paths[trackNodePath].comps['cc.Sprite']) {
                    paths[trackNodePath].comps['cc.Sprite'] = {};
                }
                paths[trackNodePath].comps['cc.Sprite']['spriteFrame'] = keyframes.map((kf: any) => ({
                    frame: Number(kf.frame) / sample,
                    value: spriteFrameValue(kf.value),
                }));
            } else if (isCompProp) {
                const parts = propKey.split('.');
                const compName = parts.slice(0, -1).join('.');
                const prop = parts[parts.length - 1];
                if (!paths[trackNodePath].comps[compName]) {
                    paths[trackNodePath].comps[compName] = Object.create(null);
                }
                paths[trackNodePath].comps[compName][prop] = keyframes.map((kf: any) => ({
                    frame: Number(kf.frame) / sample,
                    value: kf.value,
                }));
            } else {
                // Node property (position, opacity, scaleX, scaleY, rotation, x, y, etc.)
                paths[trackNodePath].props[propKey] = keyframes.map((kf: any) => ({
                    frame: Number(kf.frame) / sample,
                    value: kf.value,
                }));
            }
        }
    }

    // Clean up empty comps/props
    for (const pathKey of Object.keys(paths)) {
        if (Object.keys(paths[pathKey].comps).length === 0) delete paths[pathKey].comps;
        if (Object.keys(paths[pathKey].props).length === 0) delete paths[pathKey].props;
    }

    const curveData = paths[''] || {};
    delete paths[''];
    if (Object.keys(paths).length) curveData.paths = paths;

    // Updating events alone must keep the existing tracks and vice versa.
    const keepTracks = !Array.isArray(data.tracks);
    const events: any[] = data.events == null && Array.isArray(existingData.events) ? existingData.events : [];
    if (data.events && Array.isArray(data.events)) {
        for (const evt of data.events) {
            if (!Number.isFinite(Number(evt.frame))) return {success:false, error:'Invalid animation event frame'};
            events.push({
                frame: Number(evt.frame) / sample,
                func: evt.func || evt.funcName || '',
                params: evt.params || [],
            });
        }
    }

    // Calculate duration
    let maxTime = keepTracks ? Number(existingData._duration) || 0 : 0;
    if (data.tracks && Array.isArray(data.tracks)) {
        for (const track of data.tracks) {
            if (track.keyframes) {
                for (const kf of track.keyframes) {
                    const time = Number(kf.frame) / sample;
                    if (time > maxTime) maxTime = time;
                }
            }
        }
    }
    for (const evt of events) {
        if (evt.frame > maxTime) maxTime = evt.frame;
    }
    if (maxTime === 0) maxTime = 1;

    const animClip: any = {
        ...existingData,
        __type__: 'cc.AnimationClip',
        _name: clipName,
        _objFlags: 0,
        _duration: maxTime,
        sample,
        speed,
        wrapMode,
        curveData: keepTracks ? existingData.curveData || {} : curveData,
        events,
    };

    // 4. Write file
    try {
        replaceAssetJson(filePath, '.anim', animClip);
    } catch (e: any) {
        return { success: false, error: `Failed to write .anim file: ${e.message}` };
    }

    // 5. Refresh asset in Creator 2.x
    try {
        let dbUrl: string | null = null;
        // Try sync API first
        if (typeof Editor.assetdb.uuidToUrl === 'function') {
            try { dbUrl = Editor.assetdb.uuidToUrl(clipUuid); } catch (_) {}
        }
        // Fallback to callback API
        if (!dbUrl && typeof Editor.assetdb.queryUrlByUuid === 'function') {
            dbUrl = await new Promise<string>((resolve, reject) => {
                Editor.assetdb.queryUrlByUuid(clipUuid, (err: any, url: string) => {
                    if (err) reject(err);
                    else resolve(url);
                });
            });
        }
        if (dbUrl) {
            Editor.assetdb.refresh(dbUrl);
        }
    } catch (_e: any) {
        // Refresh failure is non-fatal
    }

    const trackCount = data.tracks ? data.tracks.length : 0;
    return {
        success: true,
        data: { filePath, method: 'file-write', tracksCount: trackCount, eventsCount: events.length, duration: maxTime },
        message: `Animation written directly to file (${trackCount} tracks, ${events.length} events, ${maxTime.toFixed(2)}s). File: ${filePath}. Note: If animation doesn't update in scene, reselect the node or reopen the scene.`,
    };
}
