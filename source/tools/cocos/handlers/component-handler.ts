/**
 * Component Handler — cocos_component (Cocos Creator 2.x)
 * Actions: add, remove, list, info, set_property, click_event
 * All operations delegate to SceneBridge.
 */

import { ToolResponse, ToolDefinition } from '../../../types';
import { SceneBridge } from '../../../scene-bridge/bridge';
import { validateArgs, ActionDef, guideHint } from '../utils/param-validator';

const ACTION_PARAMS: Record<string, ActionDef> = {
    add: { required: ['node', 'componentType'] },
    remove: { required: ['node', 'componentType'] },
    list: { required: ['node'] },
    info: { required: ['node', 'componentType'] },
    set_property: { required: ['node', 'componentType'], optional: ['property', 'value', 'properties'] },
    click_event: {
        required: ['node'],
        optional: ['operation', 'targetNode', 'target', 'componentName', 'component', 'handlerName', 'handler', 'customEventData', 'eventIndex'],
        enums: { operation: ['add', 'modify', 'remove', 'clear'] }
    },
    batch_click_event: {
        required: ['events'],
    },
};

export class ComponentHandler {
    readonly actions = ACTION_PARAMS;

    getToolDefinition(): ToolDefinition {
        return {
            name: 'component',
            description: 'Component management — add/remove/configure components on nodes.\nActions: add, remove, list, info, set_property, click_event, batch_click_event.\nUse "info" to view component properties (NOT get_properties).\nbatch_click_event: bind click events on multiple buttons in one call.\nExample: {action:"info", node:"Canvas/Btn", componentType:"cc.Button"}',
            inputSchema: {
                type: 'object',
                properties: {
                    action: {
                        type: 'string',
                        enum: ['add', 'remove', 'list', 'info', 'set_property', 'click_event', 'batch_click_event'],
                        description: 'Component action to perform'
                    },
                    node: {
                        type: 'string',
                        description: 'Node: UUID, path, or name. e.g. "Canvas/Button"'
                    },
                    componentType: {
                        type: 'string',
                        description: 'Component type, e.g. "cc.Sprite", "cc.Label", or custom script name'
                    },
                    property: {
                        type: 'string',
                        description: 'Property name for set_property, e.g. "string", "fontSize"'
                    },
                    value: {
                        type: ['string', 'number', 'boolean', 'object', 'array', 'null'], items: {},
                        description: 'Component value, asset UUID or node reference'
                    },
                    properties: {
                        type: 'object',
                        properties: {},
                        additionalProperties: true,
                        description: 'Batch set properties: {"propName": value, ...}'
                    },
                    // click_event params
                    operation: {
                        type: 'string',
                        enum: ['add', 'modify', 'remove', 'clear'],
                        description: 'Click event operation: add, modify, remove, clear'
                    },
                    targetNode: {
                        type: 'string',
                        description: 'Target node with callback handler, e.g. "Canvas/Controller"'
                    },
                    componentName: {
                        type: 'string',
                        description: 'Component or script name on target node'
                    },
                    handlerName: {
                        type: 'string',
                        description: 'Callback method name, e.g. "onStartClick"'
                    },
                    customEventData: {
                        type: 'string',
                        description: 'Custom data passed to handler at runtime'
                    },
                    eventIndex: {
                        type: 'number',
                        description: 'Event index for modify/remove operation'
                    },
                    events: {
                        type: 'array',
                        items: {
                            type: 'object',
                            properties: {
                                node: { type: 'string', description: 'Button node: UUID, path, or name' },
                                target: { type: 'string', description: 'Target node with callback handler' },
                                componentName: { type: 'string', description: 'Component or script name on target node' },
                                handler: { type: 'string', description: 'Callback method name' },
                                customEventData: { type: 'string', description: 'Custom data passed to handler' }
                            },
                            required: ['node', 'target', 'componentName', 'handler']
                        },
                        description: 'Array of click event bindings for batch_click_event'
                    }
                },
                required: ['action']
            }
        };
    }

    async execute(args: any): Promise<ToolResponse> {
        // Auto-correct common parameter aliases
        if (args.component && !args.componentType) args.componentType = args.component;
        if (args.componentName && !args.componentType && args.action !== 'click_event') args.componentType = args.componentName;
        if (args.nodePath && !args.node) args.node = args.nodePath;
        if (args.target && !args.targetNode) args.targetNode = args.target;
        if (args.handler && !args.handlerName) args.handlerName = args.handler;

        const validationError = validateArgs(args, 'component', ACTION_PARAMS);
        if (validationError) return validationError;

        const { action } = args;

        try {
            switch (action) {
                case 'add':
                    return await SceneBridge.call('component_add', {
                        node: args.node,
                        componentType: args.componentType
                    });

                case 'remove':
                    return await SceneBridge.call('component_remove', {
                        node: args.node,
                        componentType: args.componentType
                    });

                case 'list':
                    return await SceneBridge.call('component_list', {
                        node: args.node
                    });

                case 'info':
                    return await SceneBridge.call('component_info', {
                        node: args.node,
                        componentType: args.componentType
                    });

                case 'set_property':
                    return await SceneBridge.call('component_set_property', {
                        node: args.node,
                        componentType: args.componentType,
                        property: args.property,
                        value: args.value,
                        properties: args.properties
                    });

                case 'click_event':
                    return await SceneBridge.call('component_click_event', {
                        node: args.node,
                        targetNode: args.targetNode || args.target,
                        componentName: args.componentName || args.component,
                        handlerName: args.handlerName || args.handler,
                        customEventData: args.customEventData,
                        operation: args.operation || 'add',
                        eventIndex: args.eventIndex
                    });

                case 'batch_click_event':
                    return await SceneBridge.call('component_batch_click_event', {
                        events: args.events
                    }, 30000);

                default:
                    return { success: false, error: `Unknown component action: ${action}`, instruction: guideHint('component') };
            }
        } catch (err: any) {
            return { success: false, error: `Component action "${action}" failed: ${err.message}` };
        }
    }
}
