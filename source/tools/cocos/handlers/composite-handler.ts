/**
 * Composite Handler — cocos_composite (Cocos Creator 2.x)
 * High-level operations: create complete Button/Label/Image, setup Widget, batch.
 *
 * 2.x differences from 3.x:
 * - No UITransform — node has width/height/anchorX/anchorY directly
 * - No UIOpacity — node has opacity directly
 * - No snapshot/snapshot-abort
 * - All scene operations via SceneBridge + scene-script
 */

import * as fs from 'fs';
import { ToolResponse, ToolDefinition } from '../../../types';
import { SceneBridge } from '../../../scene-bridge/bridge';
import { validateArgs, ActionDef, guideHint } from '../utils/param-validator';

declare const Editor: any;

/** 图集类容器：它们的子 SpriteFrame 只存在于 .meta 的 subMetas 里，没有独立文件。 */
const ATLAS_CONTAINER = /^(db:\/\/.+?\.(?:plist|atlas|labelatlas|fnt))\/(.+)$/i;

/**
 * 把图集子路径（.../Plist20607A.plist/white）解析成那一帧自己的 uuid。
 *
 * 不能用 urlToUuid：对这种子路径它给回的是图集容器的 uuid，而容器是 SpriteAtlas
 * 不是 SpriteFrame。把它赋到 sprite.spriteFrame 上既不报错也不生效，节点就是全黑 ——
 * 正是「接口返回成功但画面没东西」的来源。子帧的 uuid 只在容器 .meta 的 subMetas 里。
 */
function resolveAtlasSubFrameUuid(dbUrl: string): string | null {
    const m = dbUrl.match(ATLAS_CONTAINER);
    if (!m) return null;
    const containerUrl = m[1];
    const frameName = m[2];

    let metaPath: string | null = null;
    try {
        if (typeof Editor.assetdb.urlToFspath === 'function') {
            const fspath = Editor.assetdb.urlToFspath(containerUrl);
            if (fspath) metaPath = fspath + '.meta';
        }
    } catch (_) { /* fall through */ }
    if (!metaPath || !fs.existsSync(metaPath)) return null;

    try {
        const meta = JSON.parse(fs.readFileSync(metaPath, 'utf-8'));
        const subs = meta && meta.subMetas;
        if (!subs || typeof subs !== 'object') return null;

        // subMetas 的键就是帧名。带扩展名的写法（white.png）也认一下，
        // 图集里的帧名有时带扩展名有时不带，取决于打图集的工具。
        const candidates = [frameName, frameName.replace(/\.[^/.]+$/, '')];
        for (const key of candidates) {
            const sub = subs[key];
            if (sub && sub.uuid && (!sub.importer || sub.importer === 'sprite-frame')) {
                return sub.uuid;
            }
        }
    } catch (_) { /* fall through */ }
    return null;
}

/**
 * Resolve a sprite name (e.g. "btn-normal") to its sprite-frame UUID via Editor.assetdb.
 * Also accepts UUIDs directly (passes through) and db:// URLs.
 * Returns null if resolution fails.
 */
function resolveSpriteUuid(nameOrUuid: string | undefined): Promise<string | null> {
    if (!nameOrUuid) return Promise.resolve(null);
    // Already a UUID (contains hyphens or is 32+ hex chars)
    if (/^[0-9a-f]{8}-/.test(nameOrUuid)) return Promise.resolve(nameOrUuid);

    return new Promise((resolve) => {
        try {
            // Try db:// URL → UUID
            if (nameOrUuid.startsWith('db://')) {
                // 图集子路径优先：urlToUuid 对这类路径返回的是容器(SpriteAtlas)的 uuid，
                // 拿去当 SpriteFrame 用会静默失效。
                const subUuid = resolveAtlasSubFrameUuid(nameOrUuid);
                if (subUuid) { resolve(subUuid); return; }

                if (typeof Editor.assetdb.urlToUuid === 'function') {
                    try {
                        const info = Editor.assetdb.assetInfo?.(nameOrUuid);
                        if (info?.type === 'texture') {
                            const frames = Editor.assetdb.subAssetInfosByUuid(info.uuid) || [];
                            return resolve(frames.find((item:any)=>item.type==='sprite-frame')?.uuid || null);
                        }
                        const uuid = Editor.assetdb.urlToUuid(nameOrUuid);
                        if (uuid) { resolve(uuid); return; }
                    } catch (_) {}
                }
                resolve(null);
                return;
            }
            // Search by name — find the sprite-frame (not texture)
            const searchName = nameOrUuid.replace(/\.png$/, '');
            Editor.assetdb.queryAssets(
                `db://assets/**/*${searchName}*`,
                'sprite-frame',
                (err: any, results: any[]) => {
                    if (err || !results || results.length === 0) {
                        // Fallback: try broader search
                        Editor.assetdb.queryAssets(
                            `db://assets/**/*${searchName}*`,
                            null,
                            (err2: any, results2: any[]) => {
                                if (err2 || !results2) { resolve(null); return; }
                                // Find sprite-frame type
                                const sf = results2.find((r: any) => r.type === 'sprite-frame');
                                resolve(sf ? sf.uuid : null);
                            }
                        );
                        return;
                    }
                    // Prefer exact name match
                    const exact = results.find((r: any) => {
                        const assetName = r.url.split('/').pop()?.replace('.png/', '').split('/').pop() || '';
                        return assetName === searchName;
                    });
                    resolve(exact ? exact.uuid : results[0].uuid);
                }
            );
        } catch (_) {
            resolve(null);
        }
    });
}

async function setSprite(args: any) {
    const result = await SceneBridge.call('component_set_property', args, 5000);
    if (!result?.success) throw new Error(result?.error || 'Sprite binding failed');
}

const ACTION_PARAMS: Record<string, ActionDef> = {
    create_button: { optional: ['parent', 'name', 'text', 'fontSize', 'size', 'position', 'color', 'normalSprite', 'pressedSprite', 'transition'] },
    create_label: { optional: ['parent', 'name', 'text', 'fontSize', 'size', 'position'] },
    create_image: { optional: ['parent', 'name', 'size', 'position', 'spriteFrame', 'texture'] },
    setup_widget: {
        required: ['node', 'align'],
        optional: ['margin'],
        enums: { align: ['full', 'top', 'bottom', 'left', 'right', 'center', 'top-left', 'top-right', 'bottom-left', 'bottom-right', 'stretch-horizontal', 'stretch-vertical'] }
    },
    batch: { optional: ['parent', 'count', 'namePrefix'] },
    batch_create_button: { required: ['parent', 'items'] },
    batch_create_label: { required: ['parent', 'items'] },
    batch_create_image: { required: ['parent', 'items'] },
    create_toggle: { optional: ['parent','name','size','position','isChecked','bgSprite','checkSprite'] },
    create_slider: { optional: ['parent','name','size','position','progress','direction','trackSprite','handleSprite'] },
    create_progressbar: { optional: ['parent','name','size','position','progress','mode','bgSprite','fillSprite'] },
    create_editbox: { optional: ['parent','name','size','position','placeholder','text','maxLength','inputMode','bgSprite'] },
    create_scrollview: { optional: ['parent','name','size','position','horizontal','vertical'] },
    create_pageview: { optional: ['parent','name','size','position'] },
    create_richtext: { optional: ['parent','name','text','fontSize','maxWidth','position'] },
    create_layout: { optional: ['parent','name','size','position','layoutType','spacingX','spacingY','resizeMode'] },
    create_mask: { optional: ['parent','name','size','position','maskType'] },
    create_graphics: { optional: ['parent','name','size','position'] },
    create_spine: { optional: ['parent','name','size','position','skeletonData','premultipliedAlpha'] },
    create_togglecontainer: { optional: ['parent','name','size','position','count','allowSwitchOff','bgSprite','checkSprite'] },
    batch_create_toggle: { required: ['parent','items'] },
    batch_create_slider: { required: ['parent','items'] },
    batch_create_progressbar: { required: ['parent','items'] },
    batch_create_editbox: { required: ['parent','items'] },
};

export class CompositeHandler {
    readonly actions = ACTION_PARAMS;

    getToolDefinition(): ToolDefinition {
        return {
            name: 'composite',
            description: 'One-call UI creation (2.x) — create Button/Label/Image/Toggle/Slider/ProgressBar/EditBox/ScrollView/PageView/RichText/Layout/Mask/Graphics/Spine, Widget, batch.\n'
                + 'Actions: create_button, create_label, create_image, create_toggle, create_slider, create_progressbar, create_editbox, create_scrollview, create_pageview, create_richtext, create_layout, create_mask, create_graphics, create_spine, setup_widget, batch, batch_create_button, batch_create_label, batch_create_image, batch_create_toggle, batch_create_slider, batch_create_progressbar, batch_create_editbox.\n'
                + 'Example: {action:"create_button", parent:"Canvas", name:"StartBtn", text:"Start", fontSize:28}\n'
                + 'Batch: {action:"batch_create_button", parent:"Canvas/Panel", items:[{name:"Btn1",text:"OK"},{name:"Btn2",text:"Cancel"}]}',
            inputSchema: {
                type: 'object',
                properties: {
                    action: {
                        type: 'string',
                        enum: Object.keys(ACTION_PARAMS),
                        description: 'Composite action to perform'
                    },
                    parent: { type: 'string', description: 'Parent node, e.g. "Canvas" or UUID' },
                    name: { type: 'string', description: 'Node name' },
                    node: { type: 'string', description: 'Target node for setup_widget' },
                    text: { type: 'string', description: 'Label text content' },
                    fontSize: { type: 'number', description: 'Font size, default 28' },
                    size: { type: 'object', properties: { width: { type: 'number' }, height: { type: 'number' } }, description: 'Size: {width, height}' },
                    position: { type: 'object', properties: { x: { type: 'number' }, y: { type: 'number' } }, description: 'Position: {x, y}' },
                    color: { type: 'string', description: 'Color: "#FF0000" hex string' },
                    spriteFrame: { type: 'string', description: 'Sprite frame UUID for image' },
                    normalSprite: { type: 'string', description: 'Normal sprite name/UUID/path for button background' },
                    pressedSprite: { type: 'string', description: 'Pressed sprite name/UUID/path for button pressed state' },
                    transition: { type: 'string', enum: ['NONE', 'COLOR', 'SPRITE', 'SCALE'], description: 'Button transition type (default SCALE)' },
                    align: {
                        type: 'string',
                        enum: ['full', 'top', 'bottom', 'left', 'right', 'center', 'top-left', 'top-right', 'bottom-left', 'bottom-right', 'stretch-horizontal', 'stretch-vertical'],
                        description: 'Widget alignment preset'
                    },
                    margin: { type: 'object', properties: { top: { type: 'number' }, bottom: { type: 'number' }, left: { type: 'number' }, right: { type: 'number' } }, description: 'Widget margins: {top, bottom, left, right}' },
                    count: { type: 'number', description: 'Number of items to create in batch' },
                    namePrefix: { type: 'string', description: 'Name prefix for batch items' },
                    items: {
                        type: 'array',
                        items: {
                            type: 'object',
                            properties: {
                                name: { type: 'string', description: 'Item name' },
                                text: { type: 'string', description: 'Display text' },
                                fontSize: { type: 'number', description: 'Font size' },
                                size: { type: 'object', properties: { width: { type: 'number' }, height: { type: 'number' } }, description: '{width, height}' },
                                spriteFrame: { type: 'string', description: 'Sprite frame path' },
                                color: { type: 'string', description: 'Color hex string' },
                                position: { type: 'object', properties: { x: { type: 'number' }, y: { type: 'number' } }, description: '{x, y}' },
                                clickEvent: { type: 'object', properties: { target: { type: 'string' }, component: { type: 'string' }, handler: { type: 'string' }, customEventData: { type: 'string' } }, description: 'Click event binding' }
                            }
                        },
                        description: 'Array of item definitions for batch_create_*. E.g. [{name:"Btn1",text:"OK",size:{width:200,height:60}}]'
                    },
                    isChecked: { type: 'boolean', description: 'Toggle initial checked state (default false)' },
                    progress: { type: 'number', description: 'Progress value 0~1 for Slider/ProgressBar (default 0)' },
                    direction: { type: 'string', enum: ['HORIZONTAL', 'VERTICAL'], description: 'Direction for Slider (default HORIZONTAL)' },
                    mode: { type: 'string', enum: ['HORIZONTAL', 'VERTICAL'], description: 'ProgressBar mode (default HORIZONTAL)' },
                    placeholder: { type: 'string', description: 'EditBox placeholder text' },
                    maxLength: { type: 'number', description: 'EditBox max character length (default 20)' },
                    inputMode: { type: 'string', enum: ['ANY', 'EMAIL', 'NUMERIC', 'PHONE', 'URL', 'DECIMAL', 'SINGLE_LINE'], description: 'EditBox input mode (default ANY)' },
                    bgSprite: { type: 'string', description: 'Background sprite name/UUID/path' },
                    checkSprite: { type: 'string', description: 'Toggle checkmark sprite name/UUID/path' },
                    trackSprite: { type: 'string', description: 'Slider track sprite name/UUID/path' },
                    handleSprite: { type: 'string', description: 'Slider handle sprite name/UUID/path' },
                    fillSprite: { type: 'string', description: 'ProgressBar fill sprite name/UUID/path' },
                    horizontal: { type: 'boolean', description: 'ScrollView horizontal scroll (default true)' },
                    vertical: { type: 'boolean', description: 'ScrollView vertical scroll (default true)' },
                    maxWidth: { type: 'number', description: 'RichText max width (default 300)' },
                    layoutType: { type: 'number', description: 'Layout type: 0=NONE, 1=HORIZONTAL, 2=VERTICAL, 3=GRID (default 1)' },
                    spacingX: { type: 'number', description: 'Layout horizontal spacing (default 10)' },
                    spacingY: { type: 'number', description: 'Layout vertical spacing (default 10)' },
                    resizeMode: { type: 'number', description: 'Layout resize mode: 0=NONE, 1=CONTAINER, 2=CHILDREN (default 1)' },
                    maskType: { type: 'number', description: 'Mask type: 0=RECT, 1=ELLIPSE, 2=IMAGE_STENCIL (default 0)' },
                    skeletonData: { type: 'string', description: 'Spine skeleton data UUID' },
                    premultipliedAlpha: { type: 'boolean', description: 'Spine premultiplied alpha (default false)' }
                },
                required: ['action']
            }
        };
    }

    async execute(args: any): Promise<ToolResponse> {
        const validationError = validateArgs(args, 'composite', ACTION_PARAMS);
        if (validationError) return validationError;

        const { action } = args;

        try {
            switch (action) {
                case 'create_button': {
                    // Resolve sprite names to UUIDs in main process (where Editor.assetdb is available)
                    const normalUuid = await resolveSpriteUuid(args.normalSprite);
                    const pressedUuid = await resolveSpriteUuid(args.pressedSprite);

                    const btnResult = await SceneBridge.call('composite_create_button', {
                        parent: args.parent || 'Canvas',
                        name: args.name || 'Button',
                        text: args.text || 'Button',
                        fontSize: args.fontSize || 28,
                        size: args.size || { width: 200, height: 60 },
                        position: args.position,
                        color: args.color,
                        transition: args.transition,
                    }, 15000);

                    // After node created, set spriteFrame via component_set_property (reliable path)
                    const btnPath = btnResult?.data?.button?.path || `${args.parent || 'Canvas'}/${args.name || 'Button'}`;
                    const warnings: string[] = [];
                    if (normalUuid) {
                        try {
                            await setSprite({
                                node: btnPath, componentType: 'cc.Sprite',
                                property: 'spriteFrame', value: normalUuid
                            });
                        } catch (e: any) { warnings.push(`normalSprite: ${e.message}`); }
                    } else if (args.normalSprite) {
                        warnings.push(`normalSprite "${args.normalSprite}" not found`);
                    }
                    if (pressedUuid) {
                        try {
                            await setSprite({
                                node: btnPath, componentType: 'cc.Button',
                                property: 'pressedSprite', value: pressedUuid
                            });
                        } catch (_) { /* optional */ }
                    }

                    if (btnResult && warnings.length > 0) {
                        btnResult.message = (btnResult.message || '') + ' (warnings: ' + warnings.join('; ') + ')';
                    }
                    return btnResult;
                }

                case 'create_label':
                    return await SceneBridge.call('composite_create_label', {
                        parent: args.parent || 'Canvas',
                        name: args.name || 'Label',
                        text: args.text || 'Label',
                        fontSize: args.fontSize || 24,
                        size: args.size,
                        position: args.position,
                    });

                case 'create_image': {
                    // Support both 'texture' and 'spriteFrame' parameter names
                    const textureName = args.texture || args.spriteFrame;
                    const imgUuid = await resolveSpriteUuid(textureName);

                    const imgResult = await SceneBridge.call('composite_create_image', {
                        parent: args.parent || 'Canvas',
                        name: args.name || 'Image',
                        size: args.size || { width: 100, height: 100 },
                        position: args.position,
                    });

                    // 贴图设置是 create_image 的主要目的，不能失败了还报 success ——
                    // 之前失败被静默吞掉，调用方拿到 success 却得到一个全黑的空节点，
                    // 只能靠肉眼发现。这里把结果如实带回。
                    if (imgResult?.success && textureName) {
                        if (!imgUuid) {
                            return {
                                ...imgResult,
                                warning: `Node created, but the sprite frame could not be resolved from "${textureName}" — `
                                    + `the node has no image. For an atlas frame pass the sub-path `
                                    + `(e.g. "db://assets/ui/pack.plist/white"); otherwise look the UUID up with `
                                    + `cocos_asset(action:"query_uuid") and pass that.`,
                            };
                        }
                        const imgPath = imgResult.data.uuid;
                        try {
                            await setSprite({
                                node: imgPath, componentType: 'cc.Sprite',
                                property: 'spriteFrame', value: imgUuid
                            });
                        } catch (e: any) {
                            return {
                                ...imgResult,
                                warning: `Node created, but setting spriteFrame failed: ${e?.message || e}. The node has no image.`,
                            };
                        }
                    }
                    return imgResult;
                }

                case 'setup_widget':
                    return await SceneBridge.call('composite_setup_widget', {
                        node: args.node,
                        align: args.align,
                        margin: args.margin,
                    });

                case 'batch':
                    return await SceneBridge.call('composite_batch_create', {
                        parent: args.parent || 'Canvas',
                        count: args.count || 1,
                        namePrefix: args.namePrefix || 'Item',
                    });

                case 'batch_create_button':
                    return await SceneBridge.call('composite_batch_create_button', {
                        parent: args.parent || 'Canvas',
                        items: args.items || [],
                    }, 30000);

                case 'batch_create_label':
                    return await SceneBridge.call('composite_batch_create_label', {
                        parent: args.parent || 'Canvas',
                        items: args.items || [],
                    }, 30000);

                case 'batch_create_image': {
                    if (!Array.isArray(args.items) || !args.items.length || args.items.length > 50) {
                        throw new Error('Provide between 1 and 50 images');
                    }
                    const items = await Promise.all(args.items.map(async (item: any) => {
                        const value = item.spriteFrame || item.texture;
                        return { ...item, spriteFrame: value ? await resolveSpriteUuid(value) || value : undefined };
                    }));
                    return await SceneBridge.call('composite_batch_create_image', { parent: args.parent || 'Canvas', items }, 30000);
                }

                case 'create_toggle': {
                    const toggleBgUuid = await resolveSpriteUuid(args.bgSprite);
                    const toggleCheckUuid = await resolveSpriteUuid(args.checkSprite);

                    const toggleResult = await SceneBridge.call('composite_create_toggle', {
                        parent: args.parent || 'Canvas',
                        name: args.name || 'Toggle',
                        size: args.size || { width: 40, height: 40 },
                        position: args.position,
                        isChecked: args.isChecked ?? false,
                    }, 15000);

                    const togglePath = toggleResult?.data?.toggle?.path || `${args.parent || 'Canvas'}/${args.name || 'Toggle'}`;
                    const toggleWarnings: string[] = [];
                    if (toggleBgUuid) {
                        try {
                            await setSprite({
                                node: togglePath, componentType: 'cc.Sprite',
                                property: 'spriteFrame', value: toggleBgUuid
                            });
                        } catch (e: any) { toggleWarnings.push(`bgSprite: ${e.message}`); }
                    } else if (args.bgSprite) {
                        toggleWarnings.push(`bgSprite "${args.bgSprite}" not found`);
                    }
                    if (toggleCheckUuid) {
                        try {
                            await setSprite({
                                node: `${togglePath}/checkmark`, componentType: 'cc.Sprite',
                                property: 'spriteFrame', value: toggleCheckUuid
                            });
                        } catch (_) { /* optional */ }
                    }
                    if (toggleResult && toggleWarnings.length > 0) {
                        toggleResult.message = (toggleResult.message || '') + ' (warnings: ' + toggleWarnings.join('; ') + ')';
                    }
                    return toggleResult;
                }

                case 'create_slider': {
                    const sliderTrackUuid = await resolveSpriteUuid(args.trackSprite);
                    const sliderHandleUuid = await resolveSpriteUuid(args.handleSprite);

                    const sliderResult = await SceneBridge.call('composite_create_slider', {
                        parent: args.parent || 'Canvas',
                        name: args.name || 'Slider',
                        size: args.size || { width: 200, height: 30 },
                        position: args.position,
                        progress: args.progress ?? 0,
                        direction: args.direction || 'HORIZONTAL',
                    }, 15000);

                    const sliderPath = sliderResult?.data?.slider?.path || `${args.parent || 'Canvas'}/${args.name || 'Slider'}`;
                    const sliderWarnings: string[] = [];
                    if (sliderTrackUuid) {
                        try {
                            await setSprite({
                                node: sliderPath, componentType: 'cc.Sprite',
                                property: 'spriteFrame', value: sliderTrackUuid
                            });
                        } catch (e: any) { sliderWarnings.push(`trackSprite: ${e.message}`); }
                    } else if (args.trackSprite) {
                        sliderWarnings.push(`trackSprite "${args.trackSprite}" not found`);
                    }
                    if (sliderHandleUuid) {
                        try {
                            await setSprite({
                                node: `${sliderPath}/Handle`, componentType: 'cc.Sprite',
                                property: 'spriteFrame', value: sliderHandleUuid
                            });
                        } catch (_) { /* optional */ }
                    }
                    if (sliderResult && sliderWarnings.length > 0) {
                        sliderResult.message = (sliderResult.message || '') + ' (warnings: ' + sliderWarnings.join('; ') + ')';
                    }
                    return sliderResult;
                }

                case 'create_progressbar': {
                    const pbarBgUuid = await resolveSpriteUuid(args.bgSprite);
                    const pbarFillUuid = await resolveSpriteUuid(args.fillSprite);

                    const pbarResult = await SceneBridge.call('composite_create_progressbar', {
                        parent: args.parent || 'Canvas',
                        name: args.name || 'ProgressBar',
                        size: args.size || { width: 200, height: 30 },
                        position: args.position,
                        progress: args.progress ?? 0,
                        mode: args.mode || 'HORIZONTAL',
                    }, 15000);

                    const pbarPath = pbarResult?.data?.progressbar?.path || `${args.parent || 'Canvas'}/${args.name || 'ProgressBar'}`;
                    const pbarWarnings: string[] = [];
                    if (pbarBgUuid) {
                        try {
                            await setSprite({
                                node: pbarPath, componentType: 'cc.Sprite',
                                property: 'spriteFrame', value: pbarBgUuid
                            });
                        } catch (e: any) { pbarWarnings.push(`bgSprite: ${e.message}`); }
                    } else if (args.bgSprite) {
                        pbarWarnings.push(`bgSprite "${args.bgSprite}" not found`);
                    }
                    if (pbarFillUuid) {
                        try {
                            await setSprite({
                                node: `${pbarPath}/Bar`, componentType: 'cc.Sprite',
                                property: 'spriteFrame', value: pbarFillUuid
                            });
                        } catch (_) { /* optional */ }
                    }
                    if (pbarResult && pbarWarnings.length > 0) {
                        pbarResult.message = (pbarResult.message || '') + ' (warnings: ' + pbarWarnings.join('; ') + ')';
                    }
                    return pbarResult;
                }

                case 'create_editbox': {
                    const editBgUuid = await resolveSpriteUuid(args.bgSprite);

                    const editResult = await SceneBridge.call('composite_create_editbox', {
                        parent: args.parent || 'Canvas',
                        name: args.name || 'EditBox',
                        size: args.size || { width: 200, height: 40 },
                        position: args.position,
                        placeholder: args.placeholder || '',
                        text: args.text || '',
                        maxLength: args.maxLength ?? 20,
                        inputMode: args.inputMode || 'ANY',
                    }, 15000);

                    const editPath = editResult?.data?.editbox?.path || `${args.parent || 'Canvas'}/${args.name || 'EditBox'}`;
                    const editWarnings: string[] = [];
                    if (editBgUuid) {
                        try {
                            await setSprite({
                                node: editPath, componentType: 'cc.Sprite',
                                property: 'spriteFrame', value: editBgUuid
                            });
                        } catch (e: any) { editWarnings.push(`bgSprite: ${e.message}`); }
                    } else if (args.bgSprite) {
                        editWarnings.push(`bgSprite "${args.bgSprite}" not found`);
                    }
                    if (editResult && editWarnings.length > 0) {
                        editResult.message = (editResult.message || '') + ' (warnings: ' + editWarnings.join('; ') + ')';
                    }

                    // Fix EditBox internal label sizes via node_modify (reliable persistence path)
                    const editSize = args.size || { width: 200, height: 40 };
                    const labelW = (editSize.width || 200) - 10;
                    const labelH = (editSize.height || 40) - 10;
                    for (const childName of ['PLACEHOLDER_LABEL', 'TEXT_LABEL']) {
                        try {
                            await SceneBridge.call('node_modify', {
                                node: `${editPath}/${childName}`,
                                size: { width: labelW, height: labelH }
                            });
                        } catch (_) { /* child may not exist */ }
                    }

                    return editResult;
                }

                case 'create_scrollview':
                    return await SceneBridge.call('composite_create_scrollview', {
                        parent: args.parent || 'Canvas',
                        name: args.name || 'ScrollView',
                        size: args.size || { width: 300, height: 200 },
                        position: args.position,
                        horizontal: args.horizontal,
                        vertical: args.vertical,
                    }, 15000);

                case 'create_pageview':
                    return await SceneBridge.call('composite_create_pageview', {
                        parent: args.parent || 'Canvas',
                        name: args.name || 'PageView',
                        size: args.size || { width: 300, height: 200 },
                        position: args.position,
                    }, 15000);

                case 'create_richtext':
                    return await SceneBridge.call('composite_create_richtext', {
                        parent: args.parent || 'Canvas',
                        name: args.name || 'RichText',
                        text: args.text,
                        fontSize: args.fontSize,
                        maxWidth: args.maxWidth,
                        position: args.position,
                    }, 15000);

                case 'create_layout':
                    return await SceneBridge.call('composite_create_layout', {
                        parent: args.parent || 'Canvas',
                        name: args.name || 'Layout',
                        size: args.size || { width: 300, height: 60 },
                        position: args.position,
                        layoutType: args.layoutType,
                        spacingX: args.spacingX,
                        spacingY: args.spacingY,
                        resizeMode: args.resizeMode,
                    }, 15000);

                case 'create_mask':
                    return await SceneBridge.call('composite_create_mask', {
                        parent: args.parent || 'Canvas',
                        name: args.name || 'Mask',
                        size: args.size || { width: 100, height: 100 },
                        position: args.position,
                        maskType: args.maskType,
                    }, 15000);

                case 'create_graphics':
                    return await SceneBridge.call('composite_create_graphics', {
                        parent: args.parent || 'Canvas',
                        name: args.name || 'Graphics',
                        size: args.size || { width: 200, height: 200 },
                        position: args.position,
                    }, 15000);

                case 'create_spine': {
                    const spineResult = await SceneBridge.call('composite_create_spine', {
                        parent: args.parent || 'Canvas',
                        name: args.name || 'Spine',
                        size: args.size,
                        position: args.position,
                        skeletonData: args.skeletonData,
                        premultipliedAlpha: args.premultipliedAlpha,
                    }, 15000);
                    return spineResult;
                }

                case 'create_togglecontainer': {
                    const tcResult = await SceneBridge.call('composite_create_togglecontainer', {
                        parent: args.parent || 'Canvas',
                        name: args.name || 'ToggleContainer',
                        size: args.size || { width: 300, height: 40 },
                        position: args.position,
                        count: args.count || 3,
                        allowSwitchOff: args.allowSwitchOff,
                    }, 15000);

                    // Set sprites for toggles
                    const tcPath = tcResult?.data?.togglecontainer?.path || `${args.parent || 'Canvas'}/${args.name || 'ToggleContainer'}`;
                    const bgUuid = await resolveSpriteUuid(args.bgSprite);
                    const chkUuid = await resolveSpriteUuid(args.checkSprite);
                    const cnt = args.count || 3;
                    for (let i = 1; i <= cnt; i++) {
                        if (bgUuid) {
                            try { await setSprite({ node: `${tcPath}/toggle_${i}`, componentType: 'cc.Sprite', property: 'spriteFrame', value: bgUuid }); } catch (_) {}
                        }
                        if (chkUuid) {
                            try { await setSprite({ node: `${tcPath}/toggle_${i}/checkmark`, componentType: 'cc.Sprite', property: 'spriteFrame', value: chkUuid }); } catch (_) {}
                        }
                    }
                    return tcResult;
                }

                case 'batch_create_toggle':
                    return await SceneBridge.call('composite_batch_create_toggle', {
                        parent: args.parent || 'Canvas',
                        items: args.items || [],
                    }, 30000);

                case 'batch_create_slider':
                    return await SceneBridge.call('composite_batch_create_slider', {
                        parent: args.parent || 'Canvas',
                        items: args.items || [],
                    }, 30000);

                case 'batch_create_progressbar':
                    return await SceneBridge.call('composite_batch_create_progressbar', {
                        parent: args.parent || 'Canvas',
                        items: args.items || [],
                    }, 30000);

                case 'batch_create_editbox':
                    return await SceneBridge.call('composite_batch_create_editbox', {
                        parent: args.parent || 'Canvas',
                        items: args.items || [],
                    }, 30000);

                default:
                    return { success: false, error: `Unknown composite action: ${action}`, instruction: guideHint('composite') };
            }
        } catch (err: any) {
            return { success: false, error: `Composite operation failed: ${err.message}` };
        }
    }
}
