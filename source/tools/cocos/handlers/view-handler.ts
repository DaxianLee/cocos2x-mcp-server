// Resolve viewport operations in the Creator 2.x scene process.
import { ToolResponse, ToolDefinition } from '../../../types';
import { validateArgs, ActionDef } from '../utils/param-validator';
import { SceneBridge } from '../../../scene-bridge/bridge';

const ACTION_PARAMS: Record<string, ActionDef> = {
    gizmo_tool: { required: ['tool'], enums: { tool: ['position', 'rotation', 'scale', 'rect', 'move', 'rotate', 'translate', 'resize'] } },
    gizmo_tool_query: {},
    camera_focus: { optional: ['nodes'] },
    camera_reset: {},
    status: {},
};

// Gizmo tool name aliases
const GIZMO_ALIASES: Record<string, string> = {
    move: 'position',
    translate: 'position',
    rotate: 'rotation',
    resize: 'rect',
};

export class ViewHandler {
    readonly actions = ACTION_PARAMS;

    getToolDefinition(): ToolDefinition {
        return {
            name: 'view',
            description: 'Viewport control — gizmo tools, camera focus.\nActions: gizmo_tool, gizmo_tool_query, camera_focus, camera_reset, status.\nExample: {action:"camera_focus", nodes:["Player"]} or {action:"gizmo_tool", tool:"position"}',
            inputSchema: {
                type: 'object',
                properties: {
                    action: {
                        type: 'string',
                        enum: Object.keys(ACTION_PARAMS),
                        description: 'View action to perform'
                    },
                    tool: { type: 'string', description: 'Gizmo tool: position, rotation, scale, rect' },
                    nodes: { type: 'array', items: { type: 'string' }, description: 'Node UUIDs/names for camera_focus' },
                },
                required: ['action']
            }
        };
    }

    async execute(args: any): Promise<ToolResponse> {
        const validationError = validateArgs(args, 'view', ACTION_PARAMS);
        if (validationError) return validationError;

        const { action, nodes } = args;
        if (nodes !== undefined && (!Array.isArray(nodes) || nodes.some((n: unknown) => typeof n !== 'string' || !n))) {
            return { success: false, error: 'Expected a list of node names or UUIDs' };
        }
        const tool = GIZMO_ALIASES[args.tool] || args.tool;
        try {
            return await SceneBridge.call('view_control', { action, nodes, tool });
        } catch (err: any) {
            return { success: false, error: `View action "${action}" failed: ${err.message}` };
        }
    }
}
