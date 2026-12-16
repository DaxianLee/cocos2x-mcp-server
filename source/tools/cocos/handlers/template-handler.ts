/**
 * Template Handler — cocos_template (Cocos Creator 2.x)
 * Pre-built UI structure templates that delegate to BuilderHandler for creation.
 *
 * 2.x: No UITransform — sizes/anchors set on nodes directly.
 * No cc.UIOpacity — opacity on node directly.
 */

import { ToolResponse, ToolDefinition } from '../../../types';
import { validateArgs, ActionDef, guideHint } from '../utils/param-validator';
import { BuilderHandler, NodeDef } from './builder-handler';

const ACTION_PARAMS: Record<string, ActionDef> = {
    list: {},
    apply: { required: ['template'], optional: ['parent', 'name'], enums: { template: ['dialog', 'scroll_list', 'nav_bar', 'settings_page'] } }
};

interface TemplateDefinition {
    name: string;
    description: string;
    tree: NodeDef;
}

const TEMPLATES: Record<string, TemplateDefinition> = {
    dialog: {
        name: 'Dialog',
        description: 'Modal dialog with background overlay, panel, title, content, and buttons',
        tree: {
            name: 'DialogRoot',
            size: { width: 960, height: 640 },
            children: [
                {
                    name: 'Background',
                    size: { width: 960, height: 640 },
                    opacity: 150,
                    components: ['cc.Sprite'],
                    color: { r: 0, g: 0, b: 0 },
                },
                {
                    name: 'Panel',
                    size: { width: 500, height: 360 },
                    components: ['cc.Sprite'],
                    children: [
                        {
                            name: 'Title',
                            position: { y: 130 },
                            size: { width: 400, height: 50 },
                            components: ['cc.Label'],
                            props: {
                                'cc.Label': { string: 'Dialog Title', fontSize: 32, horizontalAlign: 1, overflow: 1 }
                            }
                        },
                        {
                            name: 'Content',
                            position: { y: 20 },
                            size: { width: 420, height: 150 },
                            components: ['cc.Label'],
                            props: {
                                'cc.Label': { string: 'Content text here', fontSize: 24, horizontalAlign: 1, verticalAlign: 1, overflow: 2 }
                            }
                        },
                        {
                            name: 'ButtonGroup',
                            position: { y: -130 },
                            size: { width: 360, height: 60 },
                            components: ['cc.Layout'],
                            props: {
                                'cc.Layout': { type: 1, spacingX: 20, resizeMode: 0 }
                            },
                            children: [
                                {
                                    name: 'CancelBtn',
                                    size: { width: 160, height: 50 },
                                    components: ['cc.Sprite', 'cc.Button'],
                                    children: [{
                                        name: 'Label',
                                        size: { width: 160, height: 50 },
                                        components: ['cc.Label'],
                                        props: { 'cc.Label': { string: 'Cancel', fontSize: 24, horizontalAlign: 1, verticalAlign: 1, overflow: 1 } }
                                    }]
                                },
                                {
                                    name: 'ConfirmBtn',
                                    size: { width: 160, height: 50 },
                                    components: ['cc.Sprite', 'cc.Button'],
                                    children: [{
                                        name: 'Label',
                                        size: { width: 160, height: 50 },
                                        components: ['cc.Label'],
                                        props: { 'cc.Label': { string: 'Confirm', fontSize: 24, horizontalAlign: 1, verticalAlign: 1, overflow: 1 } }
                                    }]
                                }
                            ]
                        }
                    ]
                }
            ]
        }
    },

    scroll_list: {
        name: 'ScrollList',
        description: 'Scrollable vertical list with content container and mask',
        tree: {
            name: 'ScrollView',
            size: { width: 400, height: 500 },
            components: ['cc.ScrollView'],
            props: {
                'cc.ScrollView': { horizontal: false, vertical: true }
            },
            children: [
                {
                    name: 'view',
                    size: { width: 400, height: 500 },
                    components: ['cc.Mask'],
                    children: [
                        {
                            name: 'content',
                            size: { width: 400, height: 500 },
                            anchor: { x: 0.5, y: 1 },
                            position: { y: 250 },
                            components: ['cc.Layout'],
                            props: {
                                'cc.Layout': { type: 2, spacingY: 5, resizeMode: 1, paddingTop: 5, paddingBottom: 5 }
                            }
                        }
                    ]
                }
            ]
        }
    },

    nav_bar: {
        name: 'NavBar',
        description: 'Navigation bar with back button and centered title',
        tree: {
            name: 'NavBar',
            size: { width: 960, height: 80 },
            components: ['cc.Sprite', 'cc.Widget'],
            props: {
                'cc.Widget': { isAlignTop: true, isAlignLeft: true, isAlignRight: true, top: 0, left: 0, right: 0 }
            },
            children: [
                {
                    name: 'BackBtn',
                    position: { x: -420 },
                    size: { width: 60, height: 50 },
                    components: ['cc.Sprite', 'cc.Button'],
                    children: [{
                        name: 'Label',
                        size: { width: 60, height: 50 },
                        components: ['cc.Label'],
                        props: { 'cc.Label': { string: '<', fontSize: 28, horizontalAlign: 1, verticalAlign: 1, overflow: 1 } }
                    }]
                },
                {
                    name: 'Title',
                    size: { width: 400, height: 50 },
                    components: ['cc.Label'],
                    props: { 'cc.Label': { string: 'Page Title', fontSize: 32, horizontalAlign: 1, verticalAlign: 1, overflow: 1 } }
                }
            ]
        }
    },

    settings_page: {
        name: 'SettingsPage',
        description: 'Settings page with header and vertically stacked option rows',
        tree: {
            name: 'SettingsPage',
            size: { width: 600, height: 700 },
            children: [
                {
                    name: 'Header',
                    position: { y: 300 },
                    size: { width: 500, height: 60 },
                    components: ['cc.Label'],
                    props: { 'cc.Label': { string: 'Settings', fontSize: 36, horizontalAlign: 1, verticalAlign: 1, overflow: 1 } }
                },
                {
                    name: 'Options',
                    position: { y: 50 },
                    size: { width: 500, height: 400 },
                    components: ['cc.Layout'],
                    props: { 'cc.Layout': { type: 2, spacingY: 10, resizeMode: 1, paddingTop: 10, paddingBottom: 10 } },
                    children: [
                        { name: 'Option1', size: { width: 500, height: 60 }, components: ['cc.Sprite'], children: [{ name: 'Label', size: { width: 460, height: 50 }, components: ['cc.Label'], props: { 'cc.Label': { string: 'Option 1', fontSize: 24, horizontalAlign: 0, verticalAlign: 1, overflow: 1 } } }] },
                        { name: 'Option2', size: { width: 500, height: 60 }, components: ['cc.Sprite'], children: [{ name: 'Label', size: { width: 460, height: 50 }, components: ['cc.Label'], props: { 'cc.Label': { string: 'Option 2', fontSize: 24, horizontalAlign: 0, verticalAlign: 1, overflow: 1 } } }] },
                        { name: 'Option3', size: { width: 500, height: 60 }, components: ['cc.Sprite'], children: [{ name: 'Label', size: { width: 460, height: 50 }, components: ['cc.Label'], props: { 'cc.Label': { string: 'Option 3', fontSize: 24, horizontalAlign: 0, verticalAlign: 1, overflow: 1 } } }] },
                    ]
                }
            ]
        }
    }
};

function deepClone<T>(obj: T): T {
    return JSON.parse(JSON.stringify(obj));
}

export class TemplateHandler {
    private builder = new BuilderHandler();

    readonly actions = ACTION_PARAMS;

    getToolDefinition(): ToolDefinition {
        return {
            name: 'template',
            description: 'UI templates (2.x) — apply pre-built structures (dialog, scroll_list, nav_bar, settings_page).\n'
                + 'Actions: list, apply.\n'
                + 'Example: {action:"list"} or {action:"apply", template:"dialog", parent:"Canvas"}',
            inputSchema: {
                type: 'object',
                properties: {
                    action: {
                        type: 'string',
                        enum: ['list', 'apply'],
                        description: 'Template action: list or apply'
                    },
                    template: {
                        type: 'string',
                        enum: ['dialog', 'scroll_list', 'nav_bar', 'settings_page'],
                        description: 'Template name'
                    },
                    parent: { type: 'string', description: 'Parent node. Default: Canvas' },
                    name: { type: 'string', description: 'Root node name override' }
                },
                required: ['action']
            }
        };
    }

    async execute(args: any): Promise<ToolResponse> {
        const validationError = validateArgs(args, 'template', ACTION_PARAMS);
        if (validationError) return validationError;

        switch (args.action) {
            case 'list':
                return this.listTemplates();
            case 'apply':
                return await this.applyTemplate(args);
            default:
                return { success: false, error: `Unknown template action: ${args.action}`, instruction: guideHint('template') };
        }
    }

    private listTemplates(): ToolResponse {
        const templates = Object.entries(TEMPLATES).map(([key, def]) => ({
            id: key, name: def.name, description: def.description
        }));
        return { success: true, data: { templates }, message: `Available templates: ${templates.map(t => t.id).join(', ')}` };
    }

    private async applyTemplate(args: any): Promise<ToolResponse> {
        const templateDef = TEMPLATES[args.template];
        if (!templateDef) {
            return { success: false, error: `Template "${args.template}" not found. Available: ${Object.keys(TEMPLATES).join(', ')}` };
        }

        const tree = deepClone(templateDef.tree);
        if (args.name) tree.name = args.name;

        return this.builder.execute({
            action: 'build',
            parent: args.parent || 'Canvas',
            tree
        });
    }
}
