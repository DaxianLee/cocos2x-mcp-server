/**
 * Font/Label Handler — cocos_label (Cocos Creator 2.x)
 * Manage cc.Label, cc.RichText, cc.EditBox text/font properties.
 *
 * 2.x: All operations via SceneBridge + scene-script since Label
 * components run in the scene process.
 */

import { ToolResponse, ToolDefinition } from '../../../types';
import { SceneBridge } from '../../../scene-bridge/bridge';
import { validateArgs, ActionDef, guideHint } from '../utils/param-validator';

const ACTION_PARAMS: Record<string, ActionDef> = {
    info: { required: ['node'] },
    list: {},
    set_text: { required: ['node', 'text'] },
    set_font: { required: ['node'], optional: ['font', 'useSystemFont', 'fontFamily'] },
    set_style: { required: ['node'], optional: [
        'fontSize', 'lineHeight', 'horizontalAlign', 'verticalAlign',
        'overflow', 'enableWrapText', 'isBold', 'isItalic', 'isUnderline',
        'cacheMode', 'color',
    ]},
    set_outline: { required: ['node'], optional: ['enabled', 'color', 'width'] },
    set_shadow: { required: ['node'], optional: ['enabled', 'color', 'offset', 'blur'] },
    batch_set_font: { required: [], optional: ['font', 'useSystemFont', 'fontFamily', 'filter'] },
    batch_set_style: { required: [], optional: ['fontSize', 'isBold', 'color', 'filter'] },
};

export class FontHandler {
    readonly actions = ACTION_PARAMS;

    getToolDefinition(): ToolDefinition {
        return {
            name: 'label',
            description: 'Label & Text (2.x) — manage cc.Label, cc.RichText, cc.EditBox.\n'
                + 'Actions: info, list, set_text, set_font, set_style, set_outline, set_shadow, batch_set_font, batch_set_style.\n'
                + 'Example: {action:"set_text", node:"Title", text:"Hello"}\n'
                + '{action:"set_style", node:"Title", fontSize:32, isBold:true, color:{r:255,g:0,b:0}}\n'
                + '{action:"batch_set_font", useSystemFont:true, fontFamily:"Arial"}',
            inputSchema: {
                type: 'object',
                properties: {
                    action: {
                        type: 'string',
                        enum: Object.keys(ACTION_PARAMS),
                        description: 'Font/Label operation'
                    },
                    node: { type: 'string', description: 'Node path, UUID, or name with cc.Label' },
                    text: { type: 'string', description: 'Text content (set_text)' },
                    font: { type: 'string', description: 'Font asset path (db://...) or UUID' },
                    useSystemFont: { type: 'boolean', description: 'Use system font' },
                    fontFamily: { type: 'string', description: 'System font family name' },
                    fontSize: { type: 'number', description: 'Font size in pixels' },
                    lineHeight: { type: 'number', description: 'Line height in pixels' },
                    horizontalAlign: { type: 'string', description: 'Horizontal alignment: LEFT, CENTER, RIGHT' },
                    verticalAlign: { type: 'string', description: 'Vertical alignment: TOP, CENTER, BOTTOM' },
                    overflow: { type: 'string', description: 'Overflow: NONE, CLAMP, SHRINK, RESIZE_HEIGHT' },
                    enableWrapText: { type: 'boolean', description: 'Enable text wrapping' },
                    isBold: { type: 'boolean', description: 'Bold text' },
                    isItalic: { type: 'boolean', description: 'Italic text' },
                    isUnderline: { type: 'boolean', description: 'Underline text' },
                    cacheMode: { type: 'string', description: 'Cache mode: NONE, BITMAP, CHAR' },
                    color: { type: 'object', properties: { r: { type: 'number' }, g: { type: 'number' }, b: { type: 'number' }, a: { type: 'number' } }, description: 'Text/outline/shadow color {r,g,b} or {r,g,b,a}' },
                    enabled: { type: 'boolean', description: 'Enable/disable outline or shadow' },
                    width: { type: 'number', description: 'Outline width' },
                    offset: { type: 'object', properties: { x: { type: 'number' }, y: { type: 'number' } }, description: 'Shadow offset {x, y}' },
                    blur: { type: 'number', description: 'Shadow blur radius' },
                    filter: { type: 'string', description: 'Batch filter: node name pattern' },
                },
                required: ['action']
            }
        };
    }

    async execute(args: any): Promise<ToolResponse> {
        if (args.nodePath && !args.node) args.node = args.nodePath;
        if (args.string && !args.text) args.text = args.string;
        if (args.content && !args.text) args.text = args.content;

        const validationError = validateArgs(args, 'label', ACTION_PARAMS);
        if (validationError) return validationError;

        try {
            switch (args.action) {
                case 'info':
                    return await SceneBridge.call('label_info', { node: args.node });
                case 'list':
                    return await SceneBridge.call('label_list', {});
                case 'set_text':
                    return await SceneBridge.call('label_set_text', { node: args.node, text: args.text });
                case 'set_font':
                    return await SceneBridge.call('label_set_font', {
                        node: args.node,
                        font: args.font,
                        useSystemFont: args.useSystemFont,
                        fontFamily: args.fontFamily,
                    });
                case 'set_style':
                    return await SceneBridge.call('label_set_style', {
                        node: args.node,
                        fontSize: args.fontSize,
                        lineHeight: args.lineHeight,
                        horizontalAlign: args.horizontalAlign,
                        verticalAlign: args.verticalAlign,
                        overflow: args.overflow,
                        enableWrapText: args.enableWrapText,
                        isBold: args.isBold,
                        isItalic: args.isItalic,
                        isUnderline: args.isUnderline,
                        cacheMode: args.cacheMode,
                        color: args.color,
                    });
                case 'set_outline':
                    return await SceneBridge.call('label_set_outline', {
                        node: args.node,
                        enabled: args.enabled,
                        color: args.color,
                        width: args.width,
                    });
                case 'set_shadow':
                    return await SceneBridge.call('label_set_shadow', {
                        node: args.node,
                        enabled: args.enabled,
                        color: args.color,
                        offset: args.offset,
                        blur: args.blur,
                    });
                case 'batch_set_font':
                    return await SceneBridge.call('label_batch_set_font', {
                        font: args.font,
                        useSystemFont: args.useSystemFont,
                        fontFamily: args.fontFamily,
                        filter: args.filter,
                    });
                case 'batch_set_style':
                    return await SceneBridge.call('label_batch_set_style', {
                        fontSize: args.fontSize,
                        isBold: args.isBold,
                        color: args.color,
                        filter: args.filter,
                    });
                default:
                    return { success: false, error: `Unknown label action: ${args.action}`, instruction: guideHint('label') };
            }
        } catch (err: any) {
            return { success: false, error: `Label action "${args.action}" failed: ${err.message}` };
        }
    }
}
