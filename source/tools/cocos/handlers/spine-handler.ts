/**
 * Spine Handler — cocos_spine (Cocos Creator 2.x)
 * Manage sp.Skeleton components: query info, list animations/skins,
 * set animation/skin, change properties.
 *
 * 2.x: All operations via SceneBridge + scene-script since sp.Skeleton
 * runs in the scene process.
 */

import { ToolResponse, ToolDefinition } from '../../../types';
import { SceneBridge } from '../../../scene-bridge/bridge';
import { validateArgs, ActionDef, guideHint } from '../utils/param-validator';

const ACTION_PARAMS: Record<string, ActionDef> = {
    info: { required: ['node'] },
    list_animations: { required: ['node'] },
    list_skins: { required: ['node'] },
    set_animation: { required: ['node', 'animation'] },
    set_skin: { required: ['node', 'skin'] },
    set_property: { required: ['node', 'property', 'value'] },
};

export class SpineHandler {
    readonly actions = ACTION_PARAMS;

    getToolDefinition(): ToolDefinition {
        return {
            name: 'spine',
            description: 'Spine (sp.Skeleton) — query animations/skins, set animation/skin, change properties.\n'
                + 'Actions: info, list_animations, list_skins, set_animation, set_skin, set_property.\n'
                + 'Note: "node" is the node path, UUID, or name with sp.Skeleton component.\n'
                + 'Properties for set_property: loop, timeScale, premultipliedAlpha, defaultCacheMode, useTint, debugSlots, debugBones.\n'
                + 'Example: {action:"list_animations", node:"spineNode"} or {action:"set_animation", node:"spineNode", animation:"idle"}',
            inputSchema: {
                type: 'object',
                properties: {
                    action: {
                        type: 'string',
                        enum: Object.keys(ACTION_PARAMS),
                        description: 'Spine operation to perform'
                    },
                    node: { type: 'string', description: 'Node path, UUID, or name with sp.Skeleton component' },
                    animation: { type: 'string', description: 'Animation name (set_animation)' },
                    skin: { type: 'string', description: 'Skin name (set_skin)' },
                    property: {
                        type: 'string',
                        enum: ['loop', 'timeScale', 'premultipliedAlpha', 'defaultCacheMode', 'useTint', 'debugSlots', 'debugBones'],
                        description: 'Property name (set_property)'
                    },
                    value: { type: ['string', 'number', 'boolean'], description: 'Property value (set_property)' },
                },
                required: ['action']
            }
        };
    }

    async execute(args: any): Promise<ToolResponse> {
        if (args.nodePath && !args.node) args.node = args.nodePath;
        if (args.animationName && !args.animation) args.animation = args.animationName;
        if (args.skinName && !args.skin) args.skin = args.skinName;

        const validationError = validateArgs(args, 'spine', ACTION_PARAMS);
        if (validationError) return validationError;

        try {
            switch (args.action) {
                case 'info':
                    return await SceneBridge.call('spine_info', { node: args.node });
                case 'list_animations':
                    return await SceneBridge.call('spine_list_animations', { node: args.node });
                case 'list_skins':
                    return await SceneBridge.call('spine_list_skins', { node: args.node });
                case 'set_animation':
                    return await SceneBridge.call('spine_set_animation', { node: args.node, animation: args.animation });
                case 'set_skin':
                    return await SceneBridge.call('spine_set_skin', { node: args.node, skin: args.skin });
                case 'set_property':
                    return await SceneBridge.call('spine_set_property', { node: args.node, property: args.property, value: args.value });
                default:
                    return { success: false, error: `Unknown spine action: ${args.action}`, instruction: guideHint('spine') };
            }
        } catch (err: any) {
            return { success: false, error: `Spine action "${args.action}" failed: ${err.message}` };
        }
    }
}
