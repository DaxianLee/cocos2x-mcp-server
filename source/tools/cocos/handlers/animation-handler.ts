/**
 * Animation Handler — cocos_animation (Cocos Creator 2.x)
 * Animation editing: clip management, keyframe via file writing, presets, batch operations.
 *
 * 2.x differences from 3.x:
 * - No animation-operation IPC — use SceneBridge + scene-script for runtime queries
 * - No animation edit mode — use direct .anim file writing (batch_file)
 * - AnimationClip uses curveData format, not _tracks
 * - Properties: opacity (not cc.UIOpacity.opacity), x/y (not position[0]/[1])
 * - WrapMode: cc.WrapMode.Normal=1, Loop=2, PingPong=36
 */

import { getProjectPath } from '../../../settings';
import { existsSync } from 'fs';
import { join } from 'path';
import { projectFile, assetUrl, replaceAssetJson } from '../utils/project-files';
import { ToolResponse, ToolDefinition } from '../../../types';
import { SceneBridge } from '../../../scene-bridge/bridge';
import { validateArgs, ActionDef, guideHint } from '../utils/param-validator';
import { PRESETS, listPresets, buildPresetData } from './animation-presets';
import { handleBatchViaFile } from './animation-file-writer';

declare const Editor: any;

const ACTION_PARAMS: Record<string, ActionDef> = {
    // Query operations (via SceneBridge)
    query_clips: { required: ['node'] },
    query_clip_info: { required: ['node', 'clipName'] },
    query_state: { required: ['node'] },

    // Playback control (via SceneBridge)
    play: { required: ['node'], optional: ['clipName'] },
    pause: { required: ['node'] },
    resume: { required: ['node'] },
    stop: { required: ['node'] },

    // Clip properties
    change_sample: { required: ['clipUuid', 'sample'] },
    change_speed: { required: ['clipUuid', 'speed'] },
    change_wrap_mode: {
        required: ['clipUuid', 'wrapMode'],
        enums: { wrapMode: ['0', '1', '2', '22', '36'] }
    },

    // Create new clip file
    create_clip: { required: ['url'], optional: ['clipName'] },

    // Batch via file: write .anim file directly (primary method for 2.x)
    batch_file: { required: ['clipUuid', 'data'], optional: ['nodePath'] },

    // Preset: one-call common animations
    preset_list: {},
    preset: {
        required: ['clipUuid', 'preset'],
        optional: ['nodePath', 'node', 'duration', 'direction', 'distance',
                   'count', 'intensity', 'startValue', 'endValue',
                   'images', 'sample', 'wrapMode']
    },
};

export class AnimationHandler {
    readonly actions = ACTION_PARAMS;

    getToolDefinition(): ToolDefinition {
        return {
            name: 'animation',
            description: 'Animation editing (2.x) — clips, presets, batch file writing.\n'
                + 'Primary method: batch_file (writes .anim directly, no edit mode needed).\n'
                + 'Use preset for common animations (fade, bounce, shake, slide, etc.).\n'
                + 'Actions: query_clips, query_clip_info, query_state, play, pause, resume, stop, '
                + 'change_sample, change_speed, change_wrap_mode, create_clip, batch_file, preset_list, preset.\n'
                + 'Example: {action:"preset", clipUuid:"...", preset:"sprite_fade_in"}\n'
                + 'Example: {action:"batch_file", clipUuid:"...", data:{tracks:[{propKey:"opacity",keyframes:[{frame:0,value:0},{frame:30,value:255}]}]}}',
            inputSchema: {
                type: 'object',
                properties: {
                    action: {
                        type: 'string',
                        enum: Object.keys(ACTION_PARAMS),
                        description: 'Animation action to perform'
                    },
                    node: { type: 'string', description: 'Node name, path, or UUID (for query/playback)' },
                    clipUuid: { type: 'string', description: 'AnimationClip UUID' },
                    clipName: { type: 'string', description: 'Clip name for query or playback' },
                    nodePath: { type: 'string', description: 'Node path in clip data, "" for root' },
                    data: { type: 'object', properties: { tracks: { type: 'array', items: { type: 'object' }, description: 'Track definitions' }, events: { type: 'array', items: { type: 'object' }, description: 'Event definitions' }, sample: { type: 'number', description: 'Sample rate' }, wrapMode: { type: 'number', description: 'Wrap mode' } }, description: 'Batch data: {tracks:[{propKey,keyframes}], events:[{frame,func,params}], sample, wrapMode}' },
                    sample: { type: 'number', description: 'Sample rate (frames per second)' },
                    speed: { type: 'number', description: 'Playback speed' },
                    wrapMode: { type: 'number', description: 'Wrap mode: 0=Default, 1=Normal, 2=Loop, 36=PingPong' },
                    preset: { type: 'string', description: 'Preset name, e.g. "sprite_fade_in", "effect_bounce"' },
                    url: { type: 'string', description: 'db:// path for create_clip' },
                    duration: { type: 'number', description: 'Duration in frames, default 30' },
                    direction: { type: 'string', description: 'Direction: left, right, top, bottom' },
                    distance: { type: 'number', description: 'Distance for slide/float' },
                    count: { type: 'number', description: 'Repeat count for blink/shake' },
                    intensity: { type: 'number', description: 'Intensity for shake' },
                    startValue: { type: 'array', items: { type: 'number' }, description: 'Start value for transform presets, e.g. [0, 0, 0]' },
                    endValue: { type: 'array', items: { type: 'number' }, description: 'End value for transform presets, e.g. [100, 100, 0]' },
                    images: { type: 'array', items: { type: 'string' }, description: 'Image paths for sprite_sequence' },
                },
                required: ['action']
            }
        };
    }

    async execute(args: any): Promise<ToolResponse> {
        this.autoFixArgs(args);

        const validationError = validateArgs(args, 'animation', ACTION_PARAMS);
        if (validationError) return validationError;

        const { action } = args;

        try {
            if (action === 'create_clip') {
                const file = projectFile(join(getProjectPath(), assetUrl(args.url).slice(5)), '.anim');
                if (existsSync(file)) return {success:false, error:'Animation clip already exists'};
            }
            switch (action) {
                // Queries via SceneBridge
                case 'query_clips':
                    return await SceneBridge.call('animation_query_clips', { node: args.node });
                case 'query_clip_info':
                    return await SceneBridge.call('animation_query_clip_info', { node: args.node, clipName: args.clipName });
                case 'query_state':
                    return await SceneBridge.call('animation_query_state', { node: args.node });

                // Playback via SceneBridge
                case 'play':
                    return await SceneBridge.call('animation_play', { node: args.node, clipName: args.clipName });
                case 'pause':
                    return await SceneBridge.call('animation_pause', { node: args.node });
                case 'resume':
                    return await SceneBridge.call('animation_resume', { node: args.node });
                case 'stop':
                    return await SceneBridge.call('animation_stop', { node: args.node });

                // Clip properties (modify .anim file)
                case 'change_sample':
                    return await this.modifyClipProperty(args.clipUuid, 'sample', Number(args.sample));
                case 'change_speed':
                    return await this.modifyClipProperty(args.clipUuid, 'speed', Number(args.speed));
                case 'change_wrap_mode':
                    return await this.modifyClipProperty(args.clipUuid, 'wrapMode', Number(args.wrapMode));

                // Create new clip
                case 'create_clip':
                    return await this.createClip(args.url, args.clipName);

                // Batch via file (primary write method)
                case 'batch_file':
                    return await handleBatchViaFile(args, args.data);

                // Presets
                case 'preset_list':
                    return listPresets();
                case 'preset':
                    return await this.handlePreset(args);

                default:
                    return { success: false, error: `Unknown animation action: ${action}`, instruction: guideHint('animation') };
            }
        } catch (err: any) {
            return { success: false, error: `Animation ${action} failed: ${err.message}` };
        }
    }

    private autoFixArgs(args: any): void {
        // URL auto-fix
        if (args.url) {
            if (!args.url.startsWith('db://')) args.url = 'db://' + args.url;
            if (!args.url.endsWith('.anim')) args.url += '.anim';
        }

        // wrapMode string-to-number
        if (args.wrapMode !== undefined && typeof args.wrapMode === 'string') {
            const wrapModeMap: Record<string, number> = {
                'default': 0, 'normal': 1, 'loop': 2, 'ping-pong': 36, 'pingpong': 36,
                'reverse': 22
            };
            const lower = args.wrapMode.toLowerCase();
            if (wrapModeMap[lower] !== undefined) args.wrapMode = wrapModeMap[lower];
        }

        // Backward compat
        if (args.customData && !args.data) args.data = args.customData;
    }

    // --- Modify clip property by reading/writing .anim file ---

    private async modifyClipProperty(clipUuid: string, property: string, value: any): Promise<ToolResponse> {
        const filePath = await this.resolveClipPath(clipUuid);
        if (!filePath) return { success: false, error: `Cannot resolve file path for clip ${clipUuid}` };

        try {
            const fs = require('fs');
            const content = fs.readFileSync(projectFile(filePath, '.anim'), 'utf-8');
            const clipData = JSON.parse(content);
            if (clipData?.__type__ !== 'cc.AnimationClip' || !Number.isFinite(value) ||
                (property === 'sample' && value <= 0)) return {success:false, error:'Invalid clip or property value'};
            clipData[property] = value;
            replaceAssetJson(filePath, '.anim', clipData);

            // Refresh in editor
            this.refreshClipAsset(clipUuid);

            return {
                success: true,
                data: { property, value },
                message: `Animation clip ${property} set to ${value}.`
            };
        } catch (e: any) {
            return { success: false, error: `Failed to modify clip property: ${e.message}` };
        }
    }

    private resolveClipPath(clipUuid: string): Promise<string | null> {
        const fs = require('fs');
        const pathMod = require('path');
        return new Promise((resolve) => {
            // Try sync API: uuidToUrl + urlToFspath
            if (typeof Editor.assetdb.uuidToUrl === 'function' &&
                typeof Editor.assetdb.urlToFspath === 'function') {
                try {
                    const url = Editor.assetdb.uuidToUrl(clipUuid);
                    if (url) {
                        let fspath = Editor.assetdb.urlToFspath(url);
                        if (fspath) {
                            // Fix: urlToFspath may return directory instead of file
                            try {
                                if (fs.statSync(fspath).isDirectory()) {
                                    const filename = url.split('/').pop();
                                    if (filename) {
                                        const corrected = pathMod.join(fspath, filename);
                                        if (fs.existsSync(corrected)) fspath = corrected;
                                    }
                                }
                            } catch (_) {}
                            resolve(fspath); return;
                        }
                    }
                } catch (_) { /* fall through */ }
            }
            // Fallback: callback-based queryPathByUuid
            if (typeof Editor.assetdb.queryPathByUuid === 'function') {
                Editor.assetdb.queryPathByUuid(clipUuid, (err: any, resolvedPath: string) => {
                    resolve(err || !resolvedPath ? null : resolvedPath);
                });
                return;
            }
            resolve(null);
        });
    }

    private refreshClipAsset(clipUuid: string): void {
        try {
            // Try sync API first
            if (typeof Editor.assetdb.uuidToUrl === 'function') {
                const url = Editor.assetdb.uuidToUrl(clipUuid);
                if (url) { Editor.assetdb.refresh(url); return; }
            }
            // Fallback: callback-based
            if (typeof Editor.assetdb.queryUrlByUuid === 'function') {
                Editor.assetdb.queryUrlByUuid(clipUuid, (err: any, url: string) => {
                    if (!err && url) Editor.assetdb.refresh(url);
                });
            }
        } catch (_) { /* non-fatal */ }
    }

    // --- Create New Clip (2.x format) ---

    private async createClip(url: string, clipName?: string): Promise<ToolResponse> {
        if (!url.startsWith('db://')) url = 'db://' + url;
        if (!url.endsWith('.anim')) url += '.anim';

        if (!clipName) {
            const fileName = url.split('/').pop() || 'animation.anim';
            clipName = fileName.replace(/\.anim$/, '');
        }

        // Build minimal valid 2.x AnimationClip content
        const clipContent = JSON.stringify({
            __type__: 'cc.AnimationClip',
            _name: clipName,
            _objFlags: 0,
            _duration: 1,
            sample: 30,
            speed: 1,
            wrapMode: 1,
            curveData: {},
            events: [],
        }, null, 2);

        return new Promise((resolve) => {
            Editor.assetdb.create(url, clipContent, (err: any, results: any) => {
                if (err) {
                    resolve({ success: false, error: `Failed to create animation clip: ${err.message || err}` });
                    return;
                }
                const result = Array.isArray(results) ? results[0] : results;
                const uuid = result?.uuid || '';
                resolve({
                    success: true,
                    data: { uuid, url, clipName },
                    message: `Animation clip "${clipName}" created at ${url}. UUID: ${uuid}. Use batch_file or preset to add tracks.`,
                });
            });
        });
    }

    // --- Preset ---

    private async handlePreset(args: any): Promise<ToolResponse> {
        const presetName = args.preset;
        if (!PRESETS[presetName]) {
            return { success: false, error: `Unknown preset: "${presetName}". Use action "preset_list" to see available presets.` };
        }

        let batchData: any;
        try {
            batchData = buildPresetData(presetName, args);
        } catch (err: any) {
            return { success: false, error: `Preset "${presetName}" build failed: ${err.message}` };
        }

        return await handleBatchViaFile({ ...args, data: batchData }, batchData);
    }
}
