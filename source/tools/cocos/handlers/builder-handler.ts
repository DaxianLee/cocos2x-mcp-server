/**
 * Builder Handler — cocos_builder (Cocos Creator 2.x)
 * One-call scene builder: pass a JSON node tree to recursively create
 * complete hierarchies with components and properties.
 *
 * 2.x: All creation done via SceneBridge + scene-script.
 * No UITransform — uses node.width/height/anchorX/anchorY directly.
 */

import { ToolResponse, ToolDefinition } from '../../../types';
import { SceneBridge } from '../../../scene-bridge/bridge';
import { validateArgs, ActionDef, guideHint } from '../utils/param-validator';

export interface NodeDef {
    name: string;
    type?: 'label' | 'button' | 'sprite' | 'toggle' | 'slider' | 'progressbar' | 'editbox';
    text?: string;
    fontSize?: number;
    position?: { x?: number; y?: number };
    size?: { width?: number; height?: number };
    color?: string | { r: number; g: number; b: number; a?: number };
    anchor?: { x?: number; y?: number };
    scale?: number | { x?: number; y?: number };
    rotation?: number;
    opacity?: number;
    active?: boolean;
    components?: string[];
    props?: Record<string, Record<string, any>>;
    children?: NodeDef[];
}

const MAX_NODES = 200;
const MAX_DEPTH = 15;

const ACTION_PARAMS: Record<string, ActionDef> = {
    build: { required: ['tree'], optional: ['parent', 'clean'] }
};

export class BuilderHandler {
    readonly actions = ACTION_PARAMS;

    getToolDefinition(): ToolDefinition {
        return {
            name: 'builder',
            description: 'Build node tree from JSON (2.x) — create complete hierarchies with components in one call.\n'
                + 'Use this for complex multi-level UI structures.\n'
                + 'Action: build.\n'
                + 'Type shortcuts: type:"label" (auto-adds cc.Label, use text/fontSize), type:"sprite" (auto-adds cc.Sprite), type:"button" (auto-adds cc.Sprite+cc.Button+child Label, use text/fontSize), type:"toggle" (cc.Sprite+cc.Toggle+Checkmark child), type:"slider" (cc.Sprite+cc.Slider+Handle child), type:"progressbar" (cc.Sprite+cc.ProgressBar+BarFill child), type:"editbox" (cc.Sprite+cc.EditBox).\n'
                + 'Example: {action:"build", parent:"Canvas", tree:{name:"Panel", size:{width:400,height:300}, components:["cc.Sprite"], children:[{name:"Title", type:"label", text:"Hello", fontSize:32}]}}',
            inputSchema: {
                type: 'object',
                properties: {
                    action: {
                        type: 'string',
                        enum: ['build'],
                        description: 'Builder action: build'
                    },
                    parent: { type: 'string', description: 'Parent node, e.g. "Canvas". Default: Canvas' },
                    tree: { type: 'object', properties: { name: { type: 'string', description: 'Root node name' }, type: { type: 'string', description: 'Node type shortcut: label, sprite, button, toggle, slider, progressbar, editbox' }, size: { type: 'object', properties: { width: { type: 'number' }, height: { type: 'number' } }, description: 'Node size' }, children: { type: 'array', items: { type: 'object' }, description: 'Child node definitions' } }, description: 'Node tree JSON definition' },
                    clean: { type: 'boolean', description: 'Remove parent children before building' }
                },
                required: ['action']
            }
        };
    }

    async execute(args: any): Promise<ToolResponse> {
        // Normalize: accept "properties" as alias for "props"
        if (args.tree) this.normalizeTreeDef(args.tree);

        const validationError = validateArgs(args, 'builder', ACTION_PARAMS);
        if (validationError) return validationError;

        const tree: NodeDef = args.tree;
        if (!tree || typeof tree !== 'object' || !tree.name) {
            return {
                success: false,
                error: 'Invalid tree: must be an object with at least a "name" field.',
                instruction: guideHint('builder', 'build')
            };
        }

        const totalNodes = this.countNodes(tree);
        if (totalNodes > MAX_NODES) {
            return { success: false, error: `Tree has ${totalNodes} nodes, exceeds maximum of ${MAX_NODES}.` };
        }

        const maxDepth = this.measureDepth(tree);
        if (maxDepth > MAX_DEPTH) {
            return { success: false, error: `Tree depth is ${maxDepth}, exceeds maximum of ${MAX_DEPTH}.` };
        }

        try {
            // Delegate entire build to scene-script which has direct access to cc.*
            const result = await SceneBridge.call('builder_build', {
                parent: args.parent || 'Canvas',
                tree,
                clean: args.clean || false,
            }, 60000); // 60s timeout for large trees

            return result;
        } catch (err: any) {
            return { success: false, error: `Build failed: ${err.message}`, instruction: guideHint('builder', 'build') };
        }
    }

    private normalizeTreeDef(node: any): void {
        if (!node || typeof node !== 'object') return;
        if (node.properties && !node.props) {
            node.props = node.properties;
            delete node.properties;
        }

        // Expand type shortcuts into components + props
        if (node.type) {
            if (!node.components) node.components = [];
            if (!node.props) node.props = {};

            switch (node.type) {
                case 'label': {
                    // Add cc.Label component if not already present
                    if (!node.components.includes('cc.Label')) {
                        node.components.push('cc.Label');
                    }
                    // Build cc.Label props from shorthand fields
                    const labelProps: Record<string, any> = node.props['cc.Label'] || {};
                    if (node.text !== undefined && labelProps.string === undefined) {
                        labelProps.string = node.text;
                    }
                    if (node.fontSize !== undefined && labelProps.fontSize === undefined) {
                        labelProps.fontSize = node.fontSize;
                    }
                    if (Object.keys(labelProps).length > 0) {
                        node.props['cc.Label'] = labelProps;
                    }
                    // Clean up shorthand fields
                    delete node.text;
                    delete node.fontSize;
                    break;
                }
                case 'sprite': {
                    if (!node.components.includes('cc.Sprite')) {
                        node.components.push('cc.Sprite');
                    }
                    break;
                }
                case 'button': {
                    // Button needs cc.Sprite (for visual) + cc.Button (for interaction)
                    if (!node.components.includes('cc.Sprite')) {
                        node.components.push('cc.Sprite');
                    }
                    if (!node.components.includes('cc.Button')) {
                        node.components.push('cc.Button');
                    }
                    // Set default sprite props if not specified
                    if (!node.props['cc.Sprite']) {
                        node.props['cc.Sprite'] = { spriteFrame: 'button', sizeMode: 0 };
                    }
                    // If text is specified, create a Label child node
                    if (node.text !== undefined) {
                        if (!node.children) node.children = [];
                        // Check if a Label child already exists
                        const hasLabelChild = node.children.some((c: any) => c.name === 'Label');
                        if (!hasLabelChild) {
                            node.children.push({
                                name: 'Label',
                                components: ['cc.Label'],
                                props: {
                                    'cc.Label': {
                                        string: node.text,
                                        fontSize: node.fontSize || 28,
                                        horizontalAlign: 1,
                                        verticalAlign: 1
                                    }
                                }
                            });
                        }
                        delete node.text;
                        delete node.fontSize;
                    }
                    break;
                }
                case 'toggle': {
                    // Toggle needs cc.Sprite (background) + cc.Toggle
                    if (!node.components.includes('cc.Sprite')) {
                        node.components.push('cc.Sprite');
                    }
                    if (!node.components.includes('cc.Toggle')) {
                        node.components.push('cc.Toggle');
                    }
                    // Set default sprite props if not specified
                    if (!node.props['cc.Sprite']) {
                        node.props['cc.Sprite'] = { sizeMode: 0 };
                    } else if (node.props['cc.Sprite'].sizeMode === undefined) {
                        node.props['cc.Sprite'].sizeMode = 0;
                    }
                    // Create Checkmark child with cc.Sprite
                    if (!node.children) node.children = [];
                    const hasCheckmark = node.children.some((c: any) => c.name === 'Checkmark');
                    if (!hasCheckmark) {
                        node.children.push({
                            name: 'Checkmark',
                            components: ['cc.Sprite'],
                            props: {
                                'cc.Sprite': { sizeMode: 0 }
                            }
                        });
                    }
                    break;
                }
                case 'slider': {
                    // Slider needs cc.Sprite (track) + cc.Slider
                    if (!node.components.includes('cc.Sprite')) {
                        node.components.push('cc.Sprite');
                    }
                    if (!node.components.includes('cc.Slider')) {
                        node.components.push('cc.Slider');
                    }
                    if (!node.props['cc.Sprite']) {
                        node.props['cc.Sprite'] = { sizeMode: 0 };
                    } else if (node.props['cc.Sprite'].sizeMode === undefined) {
                        node.props['cc.Sprite'].sizeMode = 0;
                    }
                    // Create Handle child with cc.Sprite + cc.Button
                    if (!node.children) node.children = [];
                    const hasHandle = node.children.some((c: any) => c.name === 'Handle');
                    if (!hasHandle) {
                        node.children.push({
                            name: 'Handle',
                            components: ['cc.Sprite', 'cc.Button'],
                            props: {
                                'cc.Sprite': { sizeMode: 0 }
                            }
                        });
                    }
                    break;
                }
                case 'progressbar': {
                    // ProgressBar needs cc.Sprite (background) + cc.ProgressBar
                    if (!node.components.includes('cc.Sprite')) {
                        node.components.push('cc.Sprite');
                    }
                    if (!node.components.includes('cc.ProgressBar')) {
                        node.components.push('cc.ProgressBar');
                    }
                    if (!node.props['cc.Sprite']) {
                        node.props['cc.Sprite'] = { sizeMode: 0 };
                    } else if (node.props['cc.Sprite'].sizeMode === undefined) {
                        node.props['cc.Sprite'].sizeMode = 0;
                    }
                    // Create BarFill child with cc.Sprite
                    if (!node.children) node.children = [];
                    const hasBarFill = node.children.some((c: any) => c.name === 'BarFill');
                    if (!hasBarFill) {
                        node.children.push({
                            name: 'BarFill',
                            components: ['cc.Sprite'],
                            props: {
                                'cc.Sprite': { sizeMode: 0 }
                            }
                        });
                    }
                    break;
                }
                case 'editbox': {
                    // EditBox needs cc.Sprite (background) + cc.EditBox
                    if (!node.components.includes('cc.Sprite')) {
                        node.components.push('cc.Sprite');
                    }
                    if (!node.components.includes('cc.EditBox')) {
                        node.components.push('cc.EditBox');
                    }
                    if (!node.props['cc.Sprite']) {
                        node.props['cc.Sprite'] = { sizeMode: 0 };
                    } else if (node.props['cc.Sprite'].sizeMode === undefined) {
                        node.props['cc.Sprite'].sizeMode = 0;
                    }
                    break;
                }
            }
            delete node.type;
        }

        if (node.children && Array.isArray(node.children)) {
            for (const child of node.children) {
                this.normalizeTreeDef(child);
            }
        }
    }

    private countNodes(def: NodeDef): number {
        let count = 1;
        if (def.children) {
            for (const child of def.children) count += this.countNodes(child);
        }
        return count;
    }

    private measureDepth(def: NodeDef, current: number = 0): number {
        let max = current;
        if (def.children) {
            for (const child of def.children) {
                max = Math.max(max, this.measureDepth(child, current + 1));
            }
        }
        return max;
    }
}
