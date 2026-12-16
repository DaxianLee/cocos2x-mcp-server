/**
 * Knowledge Handler — cocos_knowledge (Cocos Creator 2.x)
 * Provides component properties, UI design rules, and tool usage guides.
 *
 * Component data is curated for 2.x (no 3D-only components, no UITransform).
 * Tool help is derived from the same handlers that execute the actions.
 */

import { ToolResponse, ToolDefinition } from '../../../types';
import { validateArgs, ActionDef } from '../utils/param-validator';
export interface ToolHandler {
    readonly actions: Record<string, ActionDef>;
    getToolDefinition(): ToolDefinition;
    execute(args: any): Promise<ToolResponse>;
}

const ACTION_PARAMS: Record<string, ActionDef> = {
    component_properties: { optional: ['query'] },
    ui_design_rules: {},
    layout_patterns: { optional: ['query'] },
    widget_strategy: {},
    node_structure: { optional: ['query'] },
    best_practices: { optional: ['query'] },
    tool_guide: { optional: ['query'] },
};

// ─────────────────── Component Properties (2.x) ───────────────────

const COMPONENT_PROPERTIES: Record<string, any> = {
'cc.Sprite': {
    description: 'Sprite component — renders images/textures',
    properties: {
        spriteFrame: { type: 'cc.SpriteFrame', description: 'The sprite frame to render.', default: null },
        type: { type: 'Enum', description: 'Render type: 0=SIMPLE, 1=SLICED, 2=TILED, 3=FILLED.', default: 0 },
        fillType: { type: 'Enum', description: 'Fill type for FILLED mode: 0=HORIZONTAL, 1=VERTICAL, 2=RADIAL.', default: 0 },
        fillCenter: { type: 'cc.Vec2', description: 'Fill center for radial fill.', default: { x: 0, y: 0 } },
        fillStart: { type: 'Float', description: 'Fill start (0-1).', default: 0 },
        fillRange: { type: 'Float', description: 'Fill range (0-1).', default: 0 },
        trim: { type: 'Boolean', description: 'Whether to render trimmed transparent area.', default: true },
        sizeMode: { type: 'Enum', description: 'Size mode: 0=CUSTOM, 1=TRIMMED, 2=RAW.', default: 1 },
        atlas: { type: 'cc.SpriteAtlas', description: 'Atlas containing the sprite.', default: null },
    },
},
'cc.Label': {
    description: 'Label component — renders text',
    properties: {
        string: { type: 'String', description: 'Text content.', default: '' },
        horizontalAlign: { type: 'Enum', description: '0=LEFT, 1=CENTER, 2=RIGHT.', default: 1 },
        verticalAlign: { type: 'Enum', description: '0=TOP, 1=CENTER, 2=BOTTOM.', default: 1 },
        fontSize: { type: 'Float', description: 'Font size in pixels.', default: 40 },
        lineHeight: { type: 'Float', description: 'Line height in pixels.', default: 40 },
        overflow: { type: 'Enum', description: '0=NONE, 1=CLAMP, 2=SHRINK, 3=RESIZE_HEIGHT.', default: 0 },
        enableWrapText: { type: 'Boolean', description: 'Auto-wrap when text exceeds width.', default: true },
        useSystemFont: { type: 'Boolean', description: 'Use system font.', default: true },
        fontFamily: { type: 'String', description: 'System font family name.', default: 'Arial' },
        font: { type: 'cc.Font', description: 'Custom font (BMFont/TTF).', default: null },
        cacheMode: { type: 'Enum', description: '0=NONE, 1=BITMAP, 2=CHAR.', default: 0 },
    },
},
'cc.Button': {
    description: 'Button component — click interaction',
    properties: {
        interactable: { type: 'Boolean', description: 'Whether the button is interactive.', default: true },
        transition: { type: 'Enum', description: '0=NONE, 1=COLOR, 2=SPRITE, 3=SCALE.', default: 0 },
        normalColor: { type: 'cc.Color', description: 'Normal state color.', default: { r: 255, g: 255, b: 255, a: 255 } },
        pressedColor: { type: 'cc.Color', description: 'Pressed state color.', default: { r: 211, g: 211, b: 211, a: 255 } },
        hoverColor: { type: 'cc.Color', description: 'Hover state color.', default: { r: 255, g: 255, b: 255, a: 255 } },
        disabledColor: { type: 'cc.Color', description: 'Disabled state color.', default: { r: 124, g: 124, b: 124, a: 200 } },
        duration: { type: 'Float', description: 'Transition duration in seconds.', default: 0.1 },
        zoomScale: { type: 'Float', description: 'Scale multiplier for SCALE transition.', default: 1.2 },
        normalSprite: { type: 'cc.SpriteFrame', description: 'Normal state sprite.', default: null },
        pressedSprite: { type: 'cc.SpriteFrame', description: 'Pressed state sprite.', default: null },
        hoverSprite: { type: 'cc.SpriteFrame', description: 'Hover state sprite.', default: null },
        disabledSprite: { type: 'cc.SpriteFrame', description: 'Disabled state sprite.', default: null },
        target: { type: 'cc.Node', description: 'Transition target node.', default: null },
        clickEvents: { type: 'cc.Component.EventHandler[]', description: 'Click event handlers.', default: [] },
    },
},
'cc.Canvas': {
    description: 'Canvas component — root container for UI, adapts to screen',
    properties: {
        designResolution: { type: 'cc.Size', description: 'Design resolution.', default: { width: 960, height: 640 } },
        fitHeight: { type: 'Boolean', description: 'Fit height to screen.', default: true },
        fitWidth: { type: 'Boolean', description: 'Fit width to screen.', default: false },
    },
},
'cc.Camera': {
    description: 'Camera component — renders the scene',
    properties: {
        backgroundColor: { type: 'cc.Color', description: 'Background clear color.', default: { r: 0, g: 0, b: 0, a: 255 } },
        depth: { type: 'Float', description: 'Render order depth.', default: -1 },
        cullingMask: { type: 'Float', description: 'Layer mask for rendering.' },
        zoomRatio: { type: 'Float', description: 'Camera zoom ratio.', default: 1 },
        targets: { type: 'cc.Node[]', description: 'Target nodes for the camera.', default: [] },
    },
},
'cc.Widget': {
    description: 'Widget component — alignment and anchoring',
    properties: {
        isAlignTop: { type: 'Boolean', description: 'Align to top.', default: false },
        isAlignBottom: { type: 'Boolean', description: 'Align to bottom.', default: false },
        isAlignLeft: { type: 'Boolean', description: 'Align to left.', default: false },
        isAlignRight: { type: 'Boolean', description: 'Align to right.', default: false },
        isAlignVerticalCenter: { type: 'Boolean', description: 'Align vertically to center.', default: false },
        isAlignHorizontalCenter: { type: 'Boolean', description: 'Align horizontally to center.', default: false },
        top: { type: 'Float', description: 'Top margin.', default: 0 },
        bottom: { type: 'Float', description: 'Bottom margin.', default: 0 },
        left: { type: 'Float', description: 'Left margin.', default: 0 },
        right: { type: 'Float', description: 'Right margin.', default: 0 },
        alignMode: { type: 'Enum', description: '0=ONCE, 1=ON_WINDOW_RESIZE, 2=ALWAYS.', default: 1 },
    },
},
'cc.Layout': {
    description: 'Layout component — auto-arranges children',
    properties: {
        type: { type: 'Enum', description: '0=NONE, 1=HORIZONTAL, 2=VERTICAL, 3=GRID.', default: 0 },
        resizeMode: { type: 'Enum', description: '0=NONE, 1=CONTAINER, 2=CHILDREN.', default: 0 },
        cellSize: { type: 'cc.Size', description: 'Grid cell size.', default: { width: 40, height: 40 } },
        startAxis: { type: 'Enum', description: '0=HORIZONTAL, 1=VERTICAL.', default: 0 },
        paddingLeft: { type: 'Float', description: 'Left padding.', default: 0 },
        paddingRight: { type: 'Float', description: 'Right padding.', default: 0 },
        paddingTop: { type: 'Float', description: 'Top padding.', default: 0 },
        paddingBottom: { type: 'Float', description: 'Bottom padding.', default: 0 },
        spacingX: { type: 'Float', description: 'Horizontal spacing.', default: 0 },
        spacingY: { type: 'Float', description: 'Vertical spacing.', default: 0 },
    },
},
'cc.ScrollView': {
    description: 'ScrollView component — scrollable container',
    properties: {
        content: { type: 'cc.Node', description: 'Scrollable content node.', default: null },
        horizontal: { type: 'Boolean', description: 'Enable horizontal scroll.', default: true },
        vertical: { type: 'Boolean', description: 'Enable vertical scroll.', default: true },
        inertia: { type: 'Boolean', description: 'Enable inertia scrolling.', default: true },
        brake: { type: 'Float', description: 'Deceleration rate (0-1).', default: 0.5 },
        elastic: { type: 'Boolean', description: 'Bounce back on boundary.', default: true },
        bounceDuration: { type: 'Float', description: 'Bounce duration.', default: 1 },
        horizontalScrollBar: { type: 'cc.Scrollbar', description: 'Horizontal scrollbar.', default: null },
        verticalScrollBar: { type: 'cc.Scrollbar', description: 'Vertical scrollbar.', default: null },
    },
},
'cc.EditBox': {
    description: 'EditBox component — text input field',
    properties: {
        string: { type: 'String', description: 'Input text.', default: '' },
        placeholder: { type: 'String', description: 'Placeholder text.', default: 'Enter text here...' },
        maxLength: { type: 'Float', description: 'Max character count (-1=unlimited).', default: 20 },
        inputMode: { type: 'Enum', description: '0=ANY, 1=EMAIL, 2=NUMERIC, 3=PHONE, 4=URL, 5=DECIMAL, 6=SINGLE_LINE.', default: 0 },
        inputFlag: { type: 'Enum', description: '0=PASSWORD, 1=SENSITIVE, 2=INITIAL_CAPS_WORD, 3=INITIAL_CAPS_SENTENCE, 4=INITIAL_CAPS_ALL_CHARS, 5=DEFAULT.', default: 5 },
        returnType: { type: 'Enum', description: 'Return key type.', default: 0 },
        fontSize: { type: 'Float', description: 'Input text font size.', default: 20 },
        fontColor: { type: 'cc.Color', description: 'Input text color.', default: { r: 255, g: 255, b: 255, a: 255 } },
    },
},
'cc.Toggle': {
    description: 'Toggle component — checkbox/radio button',
    properties: {
        isChecked: { type: 'Boolean', description: 'Whether checked.', default: true },
        toggleGroup: { type: 'cc.ToggleGroup', description: 'Toggle group for radio behavior.', default: null },
        checkMark: { type: 'cc.Sprite', description: 'Check mark sprite.', default: null },
        checkEvents: { type: 'cc.Component.EventHandler[]', description: 'Toggle event handlers.', default: [] },
    },
},
'cc.ProgressBar': {
    description: 'ProgressBar component — progress indicator',
    properties: {
        barSprite: { type: 'cc.Sprite', description: 'Progress bar sprite.', default: null },
        mode: { type: 'Enum', description: '0=HORIZONTAL, 1=VERTICAL.', default: 0 },
        totalLength: { type: 'Float', description: 'Total bar length.', default: 1 },
        progress: { type: 'Float', description: 'Current progress (0-1).', default: 0.1 },
        reverse: { type: 'Boolean', description: 'Reverse direction.', default: false },
    },
},
'cc.Slider': {
    description: 'Slider component — draggable value selector',
    properties: {
        handle: { type: 'cc.Button', description: 'Handle button.', default: null },
        direction: { type: 'Enum', description: '0=HORIZONTAL, 1=VERTICAL.', default: 0 },
        progress: { type: 'Float', description: 'Current value (0-1).', default: 0.1 },
        slideEvents: { type: 'cc.Component.EventHandler[]', description: 'Slide event handlers.', default: [] },
    },
},
'cc.PageView': {
    description: 'PageView component — swipeable page container',
    properties: {
        sizeMode: { type: 'Enum', description: '0=UNIFIED, 1=FREE.', default: 0 },
        direction: { type: 'Enum', description: '0=HORIZONTAL, 1=VERTICAL.', default: 0 },
        scrollThreshold: { type: 'Float', description: 'Threshold to trigger page turn.', default: 0.5 },
        indicator: { type: 'cc.PageViewIndicator', description: 'Page indicator.', default: null },
    },
},
'cc.Mask': {
    description: 'Mask component — clips child rendering',
    properties: {
        type: { type: 'Enum', description: '0=RECT, 1=ELLIPSE, 2=IMAGE_STENCIL.', default: 0 },
        inverted: { type: 'Boolean', description: 'Invert the mask.', default: false },
        alphaThreshold: { type: 'Float', description: 'Alpha threshold for IMAGE_STENCIL.', default: 0.1 },
        spriteFrame: { type: 'cc.SpriteFrame', description: 'Image stencil sprite.', default: null },
    },
},
'cc.RichText': {
    description: 'RichText component — text with HTML-like markup',
    properties: {
        string: { type: 'String', description: 'Rich text content with HTML tags.', default: '<color=#00ff00>Rich</color><color=#0fffff>Text</color>' },
        horizontalAlign: { type: 'Enum', description: '0=LEFT, 1=CENTER, 2=RIGHT.', default: 0 },
        fontSize: { type: 'Float', description: 'Font size.', default: 40 },
        maxWidth: { type: 'Float', description: 'Max width (0=unlimited).', default: 0 },
        lineHeight: { type: 'Float', description: 'Line height.', default: 40 },
        font: { type: 'cc.Font', description: 'Custom font.', default: null },
        imageAtlas: { type: 'cc.SpriteAtlas', description: 'Atlas for img tags.', default: null },
    },
},
'cc.Animation': {
    description: 'Animation component — plays animation clips',
    properties: {
        defaultClip: { type: 'cc.AnimationClip', description: 'Default animation clip.', default: null },
        currentClip: { type: 'cc.AnimationClip', description: 'Current playing clip.' },
        playOnLoad: { type: 'Boolean', description: 'Auto-play on load.', default: false },
    },
},
'cc.AudioSource': {
    description: 'AudioSource component — plays audio clips (2.x: cc.AudioSource)',
    properties: {
        clip: { type: 'cc.AudioClip', description: 'Audio clip to play.', default: null },
        volume: { type: 'Float', description: 'Volume (0-1).', default: 1 },
        loop: { type: 'Boolean', description: 'Loop playback.', default: false },
        playOnLoad: { type: 'Boolean', description: 'Auto-play on load.', default: false },
    },
},
'cc.ParticleSystem': {
    description: 'ParticleSystem component — 2D particle effects',
    properties: {
        file: { type: 'cc.ParticleAsset', description: 'Particle plist file.', default: null },
        custom: { type: 'Boolean', description: 'Use custom properties.', default: false },
        totalParticles: { type: 'Float', description: 'Max particle count.', default: 150 },
        playOnLoad: { type: 'Boolean', description: 'Auto-play on load.', default: true },
        autoRemoveOnFinish: { type: 'Boolean', description: 'Auto-remove node when finished.', default: false },
    },
},
'cc.RigidBody': {
    description: 'RigidBody2D component — 2D physics body',
    properties: {
        type: { type: 'Enum', description: '0=Static, 1=Kinematic, 2=Dynamic, 3=Animated.', default: 2 },
        allowSleep: { type: 'Boolean', description: 'Allow sleeping.', default: true },
        gravityScale: { type: 'Float', description: 'Gravity scale.', default: 1 },
        linearDamping: { type: 'Float', description: 'Linear damping.', default: 0 },
        angularDamping: { type: 'Float', description: 'Angular damping.', default: 0 },
        fixedRotation: { type: 'Boolean', description: 'Prevent rotation.', default: false },
    },
},
'cc.BoxCollider': {
    description: 'BoxCollider component — 2D box collider',
    properties: {
        offset: { type: 'cc.Vec2', description: 'Position offset.', default: { x: 0, y: 0 } },
        size: { type: 'cc.Size', description: 'Box size.', default: { width: 100, height: 100 } },
    },
},
'cc.CircleCollider': {
    description: 'CircleCollider component — 2D circle collider',
    properties: {
        offset: { type: 'cc.Vec2', description: 'Position offset.', default: { x: 0, y: 0 } },
        radius: { type: 'Float', description: 'Circle radius.', default: 50 },
    },
},
'cc.TiledMap': {
    description: 'TiledMap component — renders TMX tile maps',
    properties: {
        tmxAsset: { type: 'cc.TiledMapAsset', description: 'TMX asset.', default: null },
    },
},
'cc.MotionStreak': {
    description: 'MotionStreak component — trailing effect',
    properties: {
        fadeTime: { type: 'Float', description: 'Fade time.', default: 1 },
        minSeg: { type: 'Float', description: 'Min segment size.', default: 1 },
        stroke: { type: 'Float', description: 'Stroke width.', default: 64 },
        texture: { type: 'cc.Texture2D', description: 'Streak texture.', default: null },
        fastMode: { type: 'Boolean', description: 'Fast mode.', default: false },
    },
},
'sp.Skeleton': {
    description: 'Spine Skeleton component — Spine animation',
    properties: {
        skeletonData: { type: 'sp.SkeletonData', description: 'Spine skeleton data.', default: null },
        defaultSkin: { type: 'String', description: 'Default skin name.', default: 'default' },
        defaultAnimation: { type: 'String', description: 'Default animation name.', default: '' },
        animation: { type: 'String', description: 'Current animation name.' },
        loop: { type: 'Boolean', description: 'Loop animation.', default: true },
        premultipliedAlpha: { type: 'Boolean', description: 'Premultiplied alpha.', default: true },
        timeScale: { type: 'Float', description: 'Animation speed scale.', default: 1 },
    },
},
};

// ─────────────────── Knowledge Content ───────────────────

const UI_DESIGN_RULES = `# Cocos Creator 2.x UI Design Rules

## Coordinate System
- Canvas children use CENTER-ORIGIN: (0,0) = screen center
- Visible range: x in [-width/2, width/2], y in [-height/2, height/2]
- Default anchor: (0.5, 0.5) for most UI nodes

## Node Properties (2.x)
- Size: node.width, node.height (NOT UITransform — that's 3.x only)
- Anchor: node.anchorX, node.anchorY
- Position: node.x, node.y (relative to parent anchor)
- Opacity: node.opacity (0-255)
- Color: node.color (cc.Color)

## Scene File Format
- 2.x uses .fire extension (NOT .scene)
- Scene hierarchy: Scene > Canvas > UI nodes

## Widget for Alignment
- Use cc.Widget for aligning nodes to parent edges/center
- alignMode: 0=ONCE, 1=ON_WINDOW_RESIZE, 2=ALWAYS

## Button Best Practices
- transition=3 (SCALE) is easiest, no extra sprites needed
- zoomScale=1.2 is the default comfortable press effect
- Always set clickEvents for interactivity
`;

const LAYOUT_PATTERNS = `# Layout Patterns in Cocos Creator 2.x

## Horizontal List
- Parent: cc.Layout(type=1), resizeMode=1 (CONTAINER)
- Children: Fixed-size items, spacingX for gaps

## Vertical List
- Parent: cc.Layout(type=2), resizeMode=1 (CONTAINER)
- Children: Fixed-size items, spacingY for gaps

## Grid Layout
- Parent: cc.Layout(type=3), cellSize, startAxis
- startAxis=0 (HORIZONTAL): fill left-to-right, then top-to-bottom

## ScrollView + Layout
- ScrollView.content -> Layout node
- Layout.resizeMode=1 so content grows with items
- ScrollView auto-scrolls to show all content
`;

const WIDGET_STRATEGY = `# Widget Strategy in Cocos Creator 2.x

## Full-Screen Stretch
isAlignTop=true, isAlignBottom=true, isAlignLeft=true, isAlignRight=true
top=0, bottom=0, left=0, right=0

## Center Horizontally
isAlignHorizontalCenter=true

## Center Vertically
isAlignVerticalCenter=true

## Bottom Bar
isAlignBottom=true, isAlignLeft=true, isAlignRight=true
bottom=0, left=0, right=0

## Top Bar
isAlignTop=true, isAlignLeft=true, isAlignRight=true
top=0, left=0, right=0
`;

const NODE_STRUCTURE = `# Common Node Structures in Cocos Creator 2.x

## Button with Label
Button (cc.Button, cc.Sprite)
  └── Label (cc.Label)

## Dialog/Popup
Dialog (cc.Widget full-screen dim overlay)
  └── Panel (cc.Sprite background)
      ├── Title (cc.Label)
      ├── Content (cc.Label or cc.RichText)
      └── ButtonBar (cc.Layout horizontal)
          ├── CancelBtn (cc.Button)
          └── ConfirmBtn (cc.Button)

## ScrollView List
ScrollView (cc.ScrollView)
  ├── view (Mask)
  │   └── content (cc.Layout vertical)
  │       ├── Item1
  │       ├── Item2
  │       └── ...
  └── scrollBar

## Tab System
TabContainer
  ├── TabBar (cc.Layout horizontal)
  │   ├── Tab1 (cc.Toggle)
  │   └── Tab2 (cc.Toggle)
  └── ContentPages
      ├── Page1
      └── Page2
`;

const BEST_PRACTICES = `# Best Practices for Cocos Creator 2.x

## Performance
- Use cc.Sprite.sizeMode=0 (CUSTOM) when setting size manually
- Batch sprites with same atlas for fewer draw calls
- Use Label.cacheMode=1 (BITMAP) for static text
- Minimize node count — flatten hierarchy where possible

## Asset Management
- Use db:// paths for all asset references
- Image assets: SpriteFrame UUID = imageUUID + '@f9941'
- Prefabs: load via cc.loader.loadRes or cc.assetManager.resources.load

## Scene Organization
- Keep Canvas at scene root
- Group related UI in empty node containers
- Use meaningful node names for script findability

## Common Mistakes
- Don't use UITransform (that's 3.x only, 2.x uses node.width/height directly)
- Don't use .scene extension (2.x uses .fire)
- Don't use Editor.Message (2.x uses Editor.Ipc / Editor.assetdb)
`;

// ─────────────────── Tool Guide ───────────────────

export class KnowledgeHandler {
    constructor(private readonly handlers: Record<string, ToolHandler>) {}
    readonly actions = ACTION_PARAMS;

    getToolDefinition(): ToolDefinition {
        return {
            name: 'knowledge',
            description: 'Knowledge base — component properties, UI design rules, layout patterns, widget strategy.\nTopics: component_properties, ui_design_rules, layout_patterns, widget_strategy, node_structure, best_practices, tool_guide.\nExample: {action:"component_properties", query:"cc.Sprite"} or {action:"tool_guide", query:"node"}',
            inputSchema: {
                type: 'object',
                properties: {
                    action: {
                        type: 'string',
                        enum: Object.keys(ACTION_PARAMS),
                        description: 'Knowledge topic to query'
                    },
                    query: {
                        type: 'string',
                        description: 'Search query — component name for component_properties, tool name for tool_guide'
                    },
                },
                required: ['action']
            }
        };
    }

    async execute(args: any): Promise<ToolResponse> {
        // Support both action and topic fields
        if (!args.action && args.topic) args.action = args.topic;

        const validationError = validateArgs(args, 'knowledge', ACTION_PARAMS);
        if (validationError) return validationError;

        const { action, query } = args;

        switch (action) {
            case 'component_properties':
                return this.componentProperties(query);
            case 'ui_design_rules':
                return { success: true, data: { content: UI_DESIGN_RULES } };
            case 'layout_patterns':
                return { success: true, data: { content: LAYOUT_PATTERNS } };
            case 'widget_strategy':
                return { success: true, data: { content: WIDGET_STRATEGY } };
            case 'node_structure':
                return { success: true, data: { content: NODE_STRUCTURE } };
            case 'best_practices':
                return { success: true, data: { content: BEST_PRACTICES } };
            case 'tool_guide':
                return this.toolGuide(query);
            default:
                return { success: false, error: `Unknown knowledge topic: ${action}` };
        }
    }

    private componentProperties(query?: string): ToolResponse {
        if (!query) {
            // Return list of all known components
            const components = Object.keys(COMPONENT_PROPERTIES);
            return {
                success: true,
                data: { components, count: components.length },
                message: `${components.length} component(s) in knowledge base. Query a specific one for details.`
            };
        }

        // Normalize: add cc. prefix if not present
        let key = query;
        if (!key.startsWith('cc.') && !key.startsWith('sp.') && !key.startsWith('dragonBones.')) {
            key = `cc.${key}`;
        }

        const props = COMPONENT_PROPERTIES[key];
        if (props) {
            return { success: true, data: { component: key, ...props } };
        }

        // Fuzzy search
        const lower = query.toLowerCase();
        const matches = Object.entries(COMPONENT_PROPERTIES)
            .filter(([k]) => k.toLowerCase().includes(lower))
            .map(([k, v]) => ({ component: k, description: (v as any).description }));

        if (matches.length > 0) {
            return {
                success: true,
                data: { matches },
                message: `No exact match for "${query}". Found ${matches.length} similar component(s).`
            };
        }

        return { success: false, error: `Component "${query}" not found in knowledge base.` };
    }

    private toolGuide(query = ''): ToolResponse {
        const [name, action] = query.trim().replace(/^cocos_/, '').split('.');
        if (!name) {
            const data: any = {};
            for (const [key, handler] of Object.entries(this.handlers)) {
                const def = handler.getToolDefinition();
                data[key] = {desc:def.description.split('\n')[0], actions:def.inputSchema.properties.action.enum};
            }
            return {success:true, data, message:'Query a tool or action, e.g. node or node.modify.'};
        }
        const handler = this.handlers[name];
        if (!handler) return {success:false, error:'Available tools: ' + Object.keys(this.handlers).join(', ')};
        const {description, inputSchema} = handler.getToolDefinition();
        const actions: string[] = inputSchema.properties.action.enum;
        if (!action) return {success:true, data:{desc:description, actions:handler.actions}};
        if (!actions.includes(action)) return {success:false, error:'Available actions: ' + actions.join(', ')};
        const {required = [], optional = [], enums = {}} = handler.actions[action];
        const params: any = {};
        for (const key of [...required, ...optional]) {
            const prop = inputSchema.properties[key] || {};
            params[key] = {...prop, req:required.includes(key), desc:prop.description || key, enum:enums[key] || prop.enum};
        }
        return {success:true, data:{tool:'cocos_' + name, action, desc:description, params, required, optional}};
    }
}
