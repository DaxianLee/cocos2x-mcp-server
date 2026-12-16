/**
 * Animation Presets — preset builders for cocos_animation (Cocos Creator 2.x)
 * Adapted from 3.x: uses 2.x property names (opacity instead of cc.UIOpacity.opacity,
 * position as {x,y} not [x,y,z], scale as {x,y} not [x,y,z]).
 */

import { ToolResponse } from '../../../types';

// --- Preset Definitions ---

export const PRESETS: Record<string, {
    name: string; description: string; category: string;
    params: Record<string, string>;
}> = {
    // Sprite
    sprite_sequence: { name: 'sprite_sequence', category: 'sprite', description: 'Create sprite sequence animation from image list', params: { 'images': 'Image path array (db://...)', 'sample': 'Frame rate (default: 12)', 'wrapMode': 'Wrap mode (default: 2=loop)' } },
    sprite_fade_in: { name: 'sprite_fade_in', category: 'sprite', description: 'Fade in: opacity 0->255', params: { 'duration': 'Duration in frames (default: 30)' } },
    sprite_fade_out: { name: 'sprite_fade_out', category: 'sprite', description: 'Fade out: opacity 255->0', params: { 'duration': 'Duration in frames (default: 30)' } },
    // Transform
    transform_move: { name: 'transform_move', category: 'transform', description: 'Move from startValue to endValue', params: { 'startValue': '{x,y} start position', 'endValue': '{x,y} end position', 'duration': 'Duration in frames (default: 30)' } },
    transform_scale: { name: 'transform_scale', category: 'transform', description: 'Scale from startValue to endValue', params: { 'startValue': '{x,y} start scale (default: {x:0,y:0})', 'endValue': '{x,y} end scale (default: {x:1,y:1})', 'duration': 'Duration in frames (default: 30)' } },
    transform_rotate: { name: 'transform_rotate', category: 'transform', description: 'Rotate animation', params: { 'startValue': 'Start rotation degrees (default: 0)', 'endValue': 'End rotation degrees (default: 360)', 'duration': 'Duration in frames (default: 30)', 'wrapMode': 'Wrap mode (default: 2=loop)' } },
    // Effect
    effect_blink: { name: 'effect_blink', category: 'effect', description: 'Opacity blink effect', params: { 'duration': 'Duration in frames (default: 30)', 'count': 'Blink count (default: 3)' } },
    effect_bounce: { name: 'effect_bounce', category: 'effect', description: 'Bounce scale: 0->1.2->1', params: { 'duration': 'Duration in frames (default: 30)' } },
    effect_shake: { name: 'effect_shake', category: 'effect', description: 'Position shake effect', params: { 'duration': 'Duration in frames (default: 20)', 'intensity': 'Shake intensity in pixels (default: 10)', 'count': 'Shake count (default: 5)' } },
    effect_float: { name: 'effect_float', category: 'effect', description: 'Gentle up-down floating', params: { 'duration': 'Duration in frames (default: 60)', 'distance': 'Float distance (default: 20)', 'wrapMode': 'Wrap mode (default: 2=loop)' } },
    // Combo
    combo_enter: { name: 'combo_enter', category: 'combo', description: 'Enter: slide in + fade in', params: { 'direction': 'left/right/top/bottom (default: left)', 'distance': 'Slide distance (default: 500)', 'duration': 'Duration in frames (default: 30)' } },
    combo_exit: { name: 'combo_exit', category: 'combo', description: 'Exit: slide out + fade out', params: { 'direction': 'left/right/top/bottom (default: right)', 'distance': 'Slide distance (default: 500)', 'duration': 'Duration in frames (default: 30)' } },
    combo_popup: { name: 'combo_popup', category: 'combo', description: 'Popup: scale bounce + fade in', params: { 'duration': 'Duration in frames (default: 20)' } },
};

// --- Public API ---

export function listPresets(): ToolResponse {
    const grouped: Record<string, any[]> = {};
    for (const preset of Object.values(PRESETS)) {
        if (!grouped[preset.category]) grouped[preset.category] = [];
        grouped[preset.category].push({ name: preset.name, description: preset.description, params: preset.params });
    }
    return { success: true, data: grouped, message: 'Available animation presets by category.' };
}

export function buildPresetData(presetName: string, args: any): any {
    const duration = args.duration ?? 30;

    switch (presetName) {
        case 'sprite_sequence': return buildSpriteSequence(args);
        case 'sprite_fade_in': return buildFade(duration, 0, 255);
        case 'sprite_fade_out': return buildFade(duration, 255, 0);
        case 'transform_move': return buildMove(duration, args.startValue || { x: 0, y: 0 }, args.endValue || { x: 0, y: 0 });
        case 'transform_scale': return buildScale(duration, args.startValue || { x: 0, y: 0 }, args.endValue || { x: 1, y: 1 });
        case 'transform_rotate': {
            const data = buildRotate(args.duration ?? 30, args.startValue ?? 0, args.endValue ?? 360);
            data.wrapMode = args.wrapMode ?? 2;
            return data;
        }
        case 'effect_blink': return buildBlink(duration, args.count ?? 3);
        case 'effect_bounce': return buildBounce(duration);
        case 'effect_shake': return buildShake(args.duration ?? 20, args.intensity ?? 10, args.count ?? 5);
        case 'effect_float': {
            const data = buildFloat(args.duration ?? 60, args.distance ?? 20);
            data.wrapMode = args.wrapMode ?? 2;
            return data;
        }
        case 'combo_enter': return buildComboEnter(args);
        case 'combo_exit': return buildComboExit(args);
        case 'combo_popup': return buildComboPopup(duration);
        default:
            throw new Error(`No builder for preset "${presetName}"`);
    }
}

// --- Preset Builders (2.x format) ---
// 2.x AnimationClip curveData format:
// { props: { opacity: [...] }, paths: { child: { props: {...} } } }

function buildSpriteSequence(args: any): any {
    const images: string[] = args.images;
    if (!images || !Array.isArray(images) || images.length === 0) {
        throw new Error('sprite_sequence requires "images" parameter: array of image paths.');
    }
    // In 2.x, sprite frame animation uses spriteFrame property on cc.Sprite
    // The keyframe values should be { __uuid__: "xxx" } for sprite frames
    // But since we can't resolve UUIDs synchronously in presets, we store paths
    // and let the handler resolve them
    const keyframes: any[] = [];
    for (let i = 0; i < images.length; i++) {
        keyframes.push({ frame: i, value: images[i] });
    }
    return {
        tracks: [{ propKey: 'spriteFrame', keyframes }],
        sample: args.sample ?? 12,
        wrapMode: args.wrapMode ?? 2,
    };
}

function buildFade(duration: number, startOpacity: number, endOpacity: number): any {
    return {
        tracks: [{
            propKey: 'opacity',
            keyframes: [
                { frame: 0, value: startOpacity },
                { frame: duration, value: endOpacity },
            ],
        }],
    };
}

function buildMove(duration: number, startValue: any, endValue: any): any {
    return {
        tracks: [{
            propKey: 'position',
            keyframes: [
                { frame: 0, value: { x: startValue.x || 0, y: startValue.y || 0 } },
                { frame: duration, value: { x: endValue.x || 0, y: endValue.y || 0 } },
            ],
        }],
    };
}

function buildScale(duration: number, startValue: any, endValue: any): any {
    return {
        tracks: [{
            propKey: 'scale',
            keyframes: [
                { frame: 0, value: { x: startValue.x ?? 0, y: startValue.y ?? 0 } },
                { frame: duration, value: { x: endValue.x ?? 1, y: endValue.y ?? 1 } },
            ],
        }],
    };
}

function buildRotate(duration: number, startValue: number, endValue: number): any {
    return {
        tracks: [{
            propKey: 'rotation',
            keyframes: [
                { frame: 0, value: startValue },
                { frame: duration, value: endValue },
            ],
        }],
    };
}

function buildBlink(duration: number, count: number): any {
    const keyframes: any[] = [];
    const interval = Math.floor(duration / (count * 2));
    for (let i = 0; i < count; i++) {
        keyframes.push({ frame: i * 2 * interval, value: 255 });
        keyframes.push({ frame: (i * 2 + 1) * interval, value: 0 });
    }
    keyframes.push({ frame: duration, value: 255 });
    return { tracks: [{ propKey: 'opacity', keyframes }] };
}

function buildBounce(duration: number): any {
    const mid = Math.floor(duration * 0.6);
    return {
        tracks: [
            {
                propKey: 'scaleX',
                keyframes: [
                    { frame: 0, value: 0 },
                    { frame: mid, value: 1.2 },
                    { frame: duration, value: 1 },
                ],
            },
            {
                propKey: 'scaleY',
                keyframes: [
                    { frame: 0, value: 0 },
                    { frame: mid, value: 1.2 },
                    { frame: duration, value: 1 },
                ],
            },
        ],
    };
}

function buildShake(duration: number, intensity: number, count: number): any {
    const keyframes: any[] = [{ frame: 0, value: 0 }];
    const interval = Math.max(1, Math.floor(duration / (count * 2)));
    for (let i = 0; i < count; i++) {
        const offset = (i % 2 === 0 ? 1 : -1) * intensity;
        keyframes.push({ frame: (i * 2 + 1) * interval, value: offset });
        keyframes.push({ frame: (i * 2 + 2) * interval, value: -offset });
    }
    keyframes.push({ frame: duration, value: 0 });
    return { tracks: [{ propKey: 'x', keyframes }] };
}

function buildFloat(duration: number, distance: number): any {
    const half = Math.floor(duration / 2);
    return {
        tracks: [{
            propKey: 'y',
            keyframes: [
                { frame: 0, value: 0 },
                { frame: half, value: distance },
                { frame: duration, value: 0 },
            ],
        }],
    };
}

function buildComboEnter(args: any): any {
    const duration = args.duration ?? 30;
    const distance = args.distance ?? 500;
    const direction = args.direction || 'left';
    const offset = directionToOffset(direction, distance);
    return {
        tracks: [
            { propKey: 'x', keyframes: [{ frame: 0, value: offset.x }, { frame: duration, value: 0 }] },
            { propKey: 'y', keyframes: [{ frame: 0, value: offset.y }, { frame: duration, value: 0 }] },
            { propKey: 'opacity', keyframes: [{ frame: 0, value: 0 }, { frame: duration, value: 255 }] },
        ],
    };
}

function buildComboExit(args: any): any {
    const duration = args.duration ?? 30;
    const distance = args.distance ?? 500;
    const direction = args.direction || 'right';
    const offset = directionToOffset(direction, distance);
    return {
        tracks: [
            { propKey: 'x', keyframes: [{ frame: 0, value: 0 }, { frame: duration, value: offset.x }] },
            { propKey: 'y', keyframes: [{ frame: 0, value: 0 }, { frame: duration, value: offset.y }] },
            { propKey: 'opacity', keyframes: [{ frame: 0, value: 255 }, { frame: duration, value: 0 }] },
        ],
    };
}

function buildComboPopup(duration: number): any {
    const mid = Math.floor(duration * 0.6);
    return {
        tracks: [
            { propKey: 'scaleX', keyframes: [{ frame: 0, value: 0 }, { frame: mid, value: 1.1 }, { frame: duration, value: 1 }] },
            { propKey: 'scaleY', keyframes: [{ frame: 0, value: 0 }, { frame: mid, value: 1.1 }, { frame: duration, value: 1 }] },
            { propKey: 'opacity', keyframes: [{ frame: 0, value: 0 }, { frame: Math.floor(duration * 0.3), value: 255 }] },
        ],
    };
}

function directionToOffset(direction: string, distance: number): { x: number; y: number } {
    switch (direction.toLowerCase()) {
        case 'left': return { x: -distance, y: 0 };
        case 'right': return { x: distance, y: 0 };
        case 'top': case 'up': return { x: 0, y: distance };
        case 'bottom': case 'down': return { x: 0, y: -distance };
        default: return { x: -distance, y: 0 };
    }
}
