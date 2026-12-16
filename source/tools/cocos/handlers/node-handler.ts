/**
 * Node Handler — cocos_node (Cocos Creator 2.x)
 * Actions: find, info, list, tree, create, delete, modify, move, duplicate
 * All operations delegate to SceneBridge.
 */

import { ToolResponse, ToolDefinition } from '../../../types';
import { SceneBridge } from '../../../scene-bridge/bridge';
import { validateArgs, ActionDef, guideHint } from '../utils/param-validator';

const ACTION_PARAMS: Record<string, ActionDef> = {
    find: { required: ['node'] },
    info: { required: ['node'] },
    list: {},
    tree: { optional: ['node', 'maxDepth'] },
    create: { optional: ['name', 'parent', 'components', 'position', 'size', 'active', 'opacity'] },
    delete: { required: ['node'] },
    modify: { required: ['node'], optional: ['name', 'active', 'position', 'rotation', 'scale', 'size', 'anchor', 'opacity', 'color'] },
    move: { required: ['node'], optional: ['targetParent', 'siblingIndex'] },
    duplicate: { required: ['node'] },
};

export class NodeHandler {
    readonly actions = ACTION_PARAMS;

    getToolDefinition(): ToolDefinition {
        return {
            name: 'node',
            description: 'Node CRUD — create/find/modify/delete nodes, list all nodes, set transform.\nActions: find, info, list, tree, create, delete, modify, move, duplicate.\nUse "info" (NOT get_info). Node param accepts UUID, path, or name.\nExample: {action:"list"} or {action:"info", node:"Canvas/Player"}',
            inputSchema: {
                type: 'object',
                properties: {
                    action: {
                        type: 'string',
                        enum: ['find', 'info', 'list', 'tree', 'create', 'delete', 'modify', 'move', 'duplicate'],
                        description: 'Node action to perform'
                    },
                    node: {
                        type: 'string',
                        description: 'Node identifier: UUID, path (e.g. "Canvas/Panel"), or name'
                    },
                    name: {
                        type: 'string',
                        description: 'Node name for create or rename'
                    },
                    parent: {
                        type: 'string',
                        description: 'Parent node for create: UUID, path, or name. Default: scene root'
                    },
                    components: {
                        type: 'array',
                        items: { type: 'string' },
                        description: 'Components to add on create, e.g. ["cc.Sprite", "cc.Button"]'
                    },
                    active: {
                        type: 'boolean',
                        description: 'Set node active state'
                    },
                    position: {
                        type: 'object',
                        properties: { x: { type: 'number' }, y: { type: 'number' } },
                        description: 'Position: {x, y}'
                    },
                    rotation: {
                        type: 'number',
                        description: 'Rotation in degrees (2D)'
                    },
                    scale: {
                        type: 'object',
                        properties: { x: { type: 'number' }, y: { type: 'number' } },
                        description: 'Scale: {x, y}'
                    },
                    size: {
                        type: 'object',
                        properties: { width: { type: 'number' }, height: { type: 'number' } },
                        description: 'Content size: {width, height}'
                    },
                    anchor: {
                        type: 'object',
                        properties: { x: { type: 'number' }, y: { type: 'number' } },
                        description: 'Anchor point: {x, y} where 0-1'
                    },
                    opacity: {
                        type: 'number',
                        description: 'Opacity: 0-255'
                    },
                    color: {
                        type: 'object',
                        properties: { r: { type: 'number' }, g: { type: 'number' }, b: { type: 'number' } },
                        description: 'Color: {r, g, b} where 0-255'
                    },
                    targetParent: {
                        type: 'string',
                        description: 'New parent for move action: UUID, path, or name'
                    },
                    siblingIndex: {
                        type: 'number',
                        description: 'Sibling index after move'
                    },
                    maxDepth: {
                        type: 'number',
                        description: 'Max depth for tree action',
                        default: 10
                    }
                },
                required: ['action']
            }
        };
    }

    async execute(args: any): Promise<ToolResponse> {
        // Auto-correct common parameter aliases
        if (args.nodePath && !args.node) args.node = args.nodePath;
        if (args.name && !args.node && ['find', 'info', 'delete', 'duplicate', 'modify'].includes(args.action)) {
            args.node = args.name;
        }

        const validationError = validateArgs(args, 'node', ACTION_PARAMS);
        if (validationError) return validationError;

        const { action } = args;

        try {
            switch (action) {
                case 'find':
                    return await SceneBridge.call('node_find', { node: args.node });

                case 'info':
                    return await SceneBridge.call('node_info', { node: args.node });

                case 'list':
                    return await SceneBridge.call('node_list', {});

                case 'tree':
                    return await SceneBridge.call('node_tree', {
                        node: args.node,
                        maxDepth: args.maxDepth || 10
                    });

                case 'create':
                    return await SceneBridge.call('node_create', {
                        name: args.name || 'New Node',
                        parent: args.parent,
                        width: args.width,
                        height: args.height,
                        size: args.size,
                        position: args.position,
                        active: args.active,
                        opacity: args.opacity,
                        components: args.components
                    });

                case 'delete':
                    return await SceneBridge.call('node_delete', { node: args.node });

                case 'modify':
                    return await SceneBridge.call('node_modify', {
                        node: args.node,
                        name: args.name,
                        active: args.active,
                        position: args.position,
                        rotation: args.rotation,
                        scale: args.scale,
                        size: args.size,
                        anchor: args.anchor,
                        opacity: args.opacity,
                        color: args.color
                    });

                case 'move':
                    return await SceneBridge.call('node_move', {
                        node: args.node,
                        targetParent: args.targetParent,
                        siblingIndex: args.siblingIndex
                    });

                case 'duplicate':
                    return await SceneBridge.call('node_duplicate', { node: args.node });

                default:
                    return { success: false, error: `Unknown node action: ${action}`, instruction: guideHint('node') };
            }
        } catch (err: any) {
            return { success: false, error: `Node action "${action}" failed: ${err.message}` };
        }
    }
}
