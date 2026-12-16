/**
 * Cocos Creator 2.x engine API type declarations (scene script context)
 * These are global objects available in the scene script process
 */

declare namespace cc {
    class Node {
        uuid: string;
        name: string;
        active: boolean;
        x: number;
        y: number;
        width: number;
        height: number;
        scaleX: number;
        scaleY: number;
        rotation: number;
        angle: number;
        opacity: number;
        color: Color;
        anchorX: number;
        anchorY: number;
        parent: Node | null;
        children: Node[];
        childrenCount: number;
        _prefab: any;

        constructor(name?: string);
        setPosition(x: number, y: number): void;
        getPosition(): Vec2;
        setScale(scaleX: number, scaleY?: number): void;
        setContentSize(width: number, height: number): void;
        setSiblingIndex(index: number): void;
        addChild(child: Node, localZOrder?: number): void;
        removeChild(child: Node): void;
        removeFromParent(): void;
        destroy(): boolean;
        addComponent(typeOrClassName: string | Function): any;
        getComponent(typeOrClassName: string | Function): any;
        getComponents(typeOrClassName: string | Function): any[];
        removeComponent(component: any): void;
    }

    class Component {
        uuid: string;
        name: string;
        enabled: boolean;
        node: Node;
        constructor();
    }

    class Vec2 {
        x: number;
        y: number;
        constructor(x?: number, y?: number);
    }

    class Vec3 {
        x: number;
        y: number;
        z: number;
        constructor(x?: number, y?: number, z?: number);
    }

    class Size {
        width: number;
        height: number;
        constructor(width?: number, height?: number);
    }

    class Rect {
        x: number;
        y: number;
        width: number;
        height: number;
        constructor(x?: number, y?: number, width?: number, height?: number);
    }

    class Color {
        r: number;
        g: number;
        b: number;
        a: number;
        constructor(r?: number, g?: number, b?: number, a?: number);
    }

    namespace director {
        function getScene(): Node | null;
    }

    namespace engine {
        function getInstanceById(uuid: string): any;
    }

    function find(path: string, referenceNode?: Node): Node | null;
    function instantiate(original: any): Node;

    /** 2.4+ asset manager */
    namespace assetManager {
        function loadAny(request: any, callback: (err: any, asset: any) => void): void;
    }

    /** Pre-2.4 loader */
    namespace loader {
        function load(request: any, callback: (err: any, asset: any) => void): void;
    }

    namespace resources {
        function load(path: string, callback: (err: any, asset: any) => void): void;
        function load(path: string, type: any, callback: (err: any, asset: any) => void): void;
    }

    namespace Class {
        function attr(constructor: Function): any;
    }

    /** cc.js utilities */
    namespace js {
        function getClassName(obj: any): string;
        function getClassByName(name: string): any;
    }

    /** Button component */
    class Button extends Component {
        clickEvents: any[];
        interactable: boolean;
        transition: number;
        normalSprite: SpriteFrame | null;
        pressedSprite: SpriteFrame | null;
    }

    /** Toggle component */
    class Toggle extends Component {
        isChecked: boolean;
        checkMark: Sprite | null;
        toggleGroup: any;
    }

    /** Slider component */
    class Slider extends Component {
        handle: Button | null;
        progress: number;
        direction: number;
        slideEvents: any[];
    }

    /** ProgressBar component */
    class ProgressBar extends Component {
        barSprite: Sprite | null;
        progress: number;
        mode: number;
        totalLength: number;
    }

    /** Prefab asset */
    class Prefab {
        data: Node;
        name: string;
    }

    /** Component.EventHandler for button events etc. */
    namespace Component {
        class EventHandler {
            target: Node | null;
            component: string;
            handler: string;
            customEventData: string;
        }
    }

    /** cc.assetManager.resources (2.4+) */
    namespace assetManager {
        namespace resources {
            function load(path: string, type: any, callback: (err: any, asset: any) => void): void;
            function load(path: string, callback: (err: any, asset: any) => void): void;
        }
    }

    /** Pre-2.4 loader */
    namespace loader {
        function loadRes(path: string, type: any, callback: (err: any, asset: any) => void): void;
        function loadRes(path: string, callback: (err: any, asset: any) => void): void;
    }

    /** Animation component */
    class Animation extends Component {
        defaultClip: any;
        getClips(): any[];
        play(name?: string, startTime?: number): any;
        stop(name?: string): void;
        pause(name?: string): void;
        resume(name?: string): void;
        getAnimationState(name: string): any;
        addClip(clip: any, newName?: string): any;
        removeClip(clip: any, force?: boolean): void;
    }

    /** AnimationClip asset */
    class AnimationClip {
        name: string;
        duration: number;
        sample: number;
        speed: number;
        wrapMode: number;
        curveData: any;
        events: any[];
        static createWithSpriteFrames(spriteFrames: any[], sample: number): AnimationClip;
    }

    /** Label component */
    class Label extends Component {
        static HorizontalAlign: any;
        static VerticalAlign: any;
        static Overflow: any;
        string: string;
        fontSize: number;
        lineHeight: number;
        overflow: number;
        font: any;
        horizontalAlign: number;
        verticalAlign: number;
        enableWrapText: boolean;
        useSystemFont: boolean;
        fontFamily: string;
        cacheMode: number;
    }

    /** RichText component */
    class RichText extends Component {
        string: string;
        fontSize: number;
        maxWidth: number;
        lineHeight: number;
        font: any;
    }

    /** EditBox component */
    class EditBox extends Component {
        string: string;
        placeholder: string;
        maxLength: number;
        fontSize: number;
        inputMode: number;
        inputFlag: number;
        returnType: number;
    }

    /** LabelOutline component */
    class LabelOutline extends Component {
        color: Color;
        width: number;
    }

    /** LabelShadow component */
    class LabelShadow extends Component {
        color: Color;
        offset: Vec2;
        blur: number;
    }

    /** Sprite component */
    class Sprite extends Component {
        static Type: any;
        static SizeMode: any;
        spriteFrame: any;
        type: number;
        sizeMode: number;
        fillType: number;
        fillCenter: Vec2;
        fillStart: number;
        fillRange: number;
        trim: boolean;
    }

    /** Widget component */
    class Widget extends Component {
        isAlignTop: boolean;
        isAlignBottom: boolean;
        isAlignLeft: boolean;
        isAlignRight: boolean;
        isAlignVerticalCenter: boolean;
        isAlignHorizontalCenter: boolean;
        top: number;
        bottom: number;
        left: number;
        right: number;
        alignMode: number;
    }

    /** Layout component */
    class Layout extends Component {
        type: number;
        resizeMode: number;
        paddingLeft: number;
        paddingRight: number;
        paddingTop: number;
        paddingBottom: number;
        spacingX: number;
        spacingY: number;
    }

    /** ScrollView component */
    class ScrollView extends Component {
        content: Node;
        horizontal: boolean;
        vertical: boolean;
        inertia: boolean;
        brake: number;
        elastic: boolean;
        bounceDuration: number;
    }

    /** PageView component */
    class PageView extends Component {
        content: Node;
        direction: number;
        scrollThreshold: number;
        pageTurningEventTiming: number;
        indicator: any;
        pageTurningSpeed: number;
    }

    /** ToggleContainer component */
    class ToggleContainer extends Component {
        allowSwitchOff: boolean;
    }

    /** Scrollbar component */
    class Scrollbar extends Component {
        handle: Sprite;
        direction: number;
        enableAutoHide: boolean;
        autoHideTime: number;
    }

    /** Mask component */
    class Mask extends Component {
        type: number;
        inverted: boolean;
        alphaThreshold: number;
        spriteFrame: SpriteFrame | null;
    }

    /** Graphics component */
    class Graphics extends Component {
        lineWidth: number;
        lineJoin: number;
        lineCap: number;
        strokeColor: Color;
        fillColor: Color;
        miterLimit: number;
        moveTo(x: number, y: number): void;
        lineTo(x: number, y: number): void;
        bezierCurveTo(c1x: number, c1y: number, c2x: number, c2y: number, x: number, y: number): void;
        quadraticCurveTo(cx: number, cy: number, x: number, y: number): void;
        arc(cx: number, cy: number, r: number, startAngle: number, endAngle: number, counterclockwise?: boolean): void;
        ellipse(cx: number, cy: number, rx: number, ry: number): void;
        circle(cx: number, cy: number, r: number): void;
        rect(x: number, y: number, w: number, h: number): void;
        roundRect(x: number, y: number, w: number, h: number, r: number): void;
        fillRect(x: number, y: number, w: number, h: number): void;
        clear(): void;
        close(): void;
        stroke(): void;
        fill(): void;
    }

    /** SpriteFrame asset */
    class SpriteFrame {
        name: string;
        getTexture(): any;
    }

    /** Font asset */
    class Font {
        name: string;
    }

    /** SpriteAtlas asset */
    class SpriteAtlas {
        name: string;
        getSpriteFrame(key: string): SpriteFrame | null;
        getSpriteFrames(): SpriteFrame[];
    }

    /** WrapMode enum */
    const WrapMode: any;

    // ── Rendering / capture APIs (off-screen content screenshot) ──────────

    /** Canvas component — the root UI canvas. */
    class Canvas extends Component {
        static instance: Canvas | null;
        designResolution: Size;
        fitWidth: boolean;
        fitHeight: boolean;
    }

    /** Camera component (2.x). */
    class Camera extends Component {
        static cameras: Camera[];
        static ClearFlags: any;
        cullingMask: number;
        clearFlags: number;
        backgroundColor: Color;
        targetTexture: any;
        orthoSize: number;
        alignWithScreen: boolean;
        ortho: boolean;
        zoomRatio: number;
        render(root?: Node): void;
    }

    /** RenderTexture asset — off-screen render target. */
    class RenderTexture {
        constructor();
        width: number;
        height: number;
        initWithSize(width: number, height: number, depthStencilFormat?: number): void;
        init(opts?: any): void;
        readPixels(data?: Uint8Array, x?: number, y?: number, width?: number, height?: number): Uint8Array;
        destroy(): boolean;
    }

    /** Texture2D — exposes pixel/depth format enums. */
    class Texture2D {
        static PixelFormat: any;
        static DepthStencilFormat: any;
        loaded: boolean;
    }

    /** Engine view — design/frame resolution. */
    namespace view {
        function getDesignResolutionSize(): Size;
        function getFrameSize(): Size;
        function getVisibleSize(): Size;
    }

    /** Engine-wide constants. */
    const macro: any;

    /** Current window size. */
    const winSize: Size;

    namespace director {
        function tick(dt: number): void;
        function getWinSize(): Size;
    }

    namespace engine {
        function repaintInEditMode(): void;
    }
}
