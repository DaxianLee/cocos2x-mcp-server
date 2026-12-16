/**
 * Validate Handler — cocos_validate (Cocos Creator 2.x)
 * Validation tools: layout checks, reference verification, hierarchy analysis.
 * All via SceneBridge since scene data is in scene process.
 */

import { ToolResponse, ToolDefinition } from '../../../types';
import { SceneBridge } from '../../../scene-bridge/bridge';
import { validateArgs, ActionDef, guideHint } from '../utils/param-validator';

const ACTION_PARAMS: Record<string, ActionDef> = {
    layout: { optional: ['rootNode'] },
    references: { optional: ['rootNode'] },
    hierarchy: { optional: ['rootNode'] }
};

export class ValidateHandler {
    readonly actions = ACTION_PARAMS;

    getToolDefinition(): ToolDefinition {
        return {
            name: 'validate',
            description: 'Validation tools (2.x) — layout overlap/offscreen, reference consistency, hierarchy depth.\n'
                + 'Actions: layout (size/font/touch issues), references (missing scripts), hierarchy (depth/naming).\n'
                + 'Example: {action:"layout"} or {action:"references"}',
            inputSchema: {
                type: 'object',
                properties: {
                    action: {
                        type: 'string',
                        enum: ['layout', 'references', 'hierarchy'],
                        description: 'Validation type'
                    },
                    rootNode: { type: 'string', description: 'Root node to validate. Default: entire scene' }
                },
                required: ['action']
            }
        };
    }

    async execute(args: any): Promise<ToolResponse> {
        const validationError = validateArgs(args, 'validate', ACTION_PARAMS);
        if (validationError) return validationError;

        try {
            switch (args.action) {
                case 'layout':
                    return await SceneBridge.call('validate_layout', { rootNode: args.rootNode }, 30000);
                case 'references':
                    return await SceneBridge.call('validate_references', { rootNode: args.rootNode }, 30000);
                case 'hierarchy':
                    return await SceneBridge.call('validate_hierarchy', { rootNode: args.rootNode }, 30000);
                default:
                    return { success: false, error: `Unknown validation action: ${args.action}`, instruction: guideHint('validate') };
            }
        } catch (err: any) {
            return { success: false, error: `Validation "${args.action}" failed: ${err.message}` };
        }
    }
}
