/**
 * scene-script.ts — Runs inside the Cocos Creator 2.x scene process.
 *
 * Every exported function receives (event, argsJson) and MUST call
 * event.reply(err, resultJson).  The cc.* namespace is available directly.
 *
 * This file is compiled to JS and referenced via package.json "scene-script".
 */

// Cocos Creator 2.x scene process global
declare var _Scene: any;

// ───────────────────────── Helpers ─────────────────────────

/**
 * Call BEFORE modifying a node to record its original state for undo/serialization.
 * In CC 2.x, Undo.recordNode snapshots the current state; subsequent changes
 * are then detectable by the serializer when saving the scene.
 */
function _recordNodeBeforeChange(node: any): void {
    try {
        if (typeof _Scene !== 'undefined' && _Scene) {
            if (_Scene.Undo && typeof _Scene.Undo.recordNode === 'function') {
                _Scene.Undo.recordNode(node);
            }
        }
    } catch (_) {}
}

/**
 * Call AFTER modifying a node to mark it dirty so CC 2.x serialization picks up
 * the in-memory changes when the scene is saved to .fire.
 */
function _markNodeDirty(node: any): void {
    try {
        if (typeof _Scene !== 'undefined' && _Scene) {
            if ('dirty' in _Scene) {
                _Scene.dirty = true;
            }
            // Record node AFTER change — captures the modified state for serialization
            if (_Scene.Undo && typeof _Scene.Undo.recordNode === 'function') {
                _Scene.Undo.recordNode(node);
            }
            if (_Scene.NodeUtils && typeof _Scene.NodeUtils.setDirty === 'function') {
                _Scene.NodeUtils.setDirty(node);
            }
        }
        // cc.engine.repaintInEditMode — forces a repaint in the scene view
        if (cc.engine && typeof (cc.engine as any).repaintInEditMode === 'function') {
            (cc.engine as any).repaintInEditMode();
        }
    } catch (_) {
        // Best-effort; never let dirty-marking crash the operation
    }
}

/** Build a slash-separated path string from a node up to (but not including) the scene root. */
function _getNodePath(node: any): string {
    const parts: string[] = [];
    let cur = node;
    while (cur && cur.parent) {
        parts.unshift(cur.name);
        cur = cur.parent;
    }
    return parts.join('/');
}

/** Resolve a node by UUID, path (contains '/'), or name (DFS). */
function resolveNode(identifier: string): any {
    if (!identifier) return null;

    // UUID lookup FIRST. Cocos 2.x compressed UUIDs can contain '/', so we must not
    // assume a '/' means "path" — that mis-resolved valid uuids (e.g. "abc/def") to a
    // failed cc.find. getInstanceById returns null for non-id strings (paths/names),
    // so trying it first is safe and fixes uuid-with-slash lookups.
    const byUuid = cc.engine.getInstanceById(identifier);
    if (byUuid) return byUuid;

    // Path-based lookup (contains '/')
    if (identifier.indexOf('/') !== -1) {
        const byPath = cc.find(identifier);
        if (byPath) return byPath;
    }

    // Name-based DFS
    const scene = cc.director.getScene();
    if (!scene) return null;

    const stack: any[] = [...scene.children];
    while (stack.length) {
        const node = stack.pop();
        if (node.name === identifier) return node;
        for (let i = node.childrenCount - 1; i >= 0; i--) {
            stack.push(node.children[i]);
        }
    }
    return null;
}

/** Build an absolute path string from a node to the scene root. */
function getNodePath(node: any): string {
    const parts: string[] = [];
    let cur = node;
    while (cur && cur.parent) {
        parts.unshift(cur.name);
        cur = cur.parent;
    }
    return parts.join('/');
}

/** Serialisable snapshot of a single node. */
function buildNodeInfo(node: any): any {
    const comps = node._components || [];
    return {
        uuid: node.uuid,
        name: node.name,
        path: getNodePath(node),
        active: node.active,
        position: { x: node.x, y: node.y },
        rotation: -node.angle,
        scale: { x: node.scaleX, y: node.scaleY },
        size: {
            width: node.width,
            height: node.height,
        },
        anchor: { x: node.anchorX, y: node.anchorY },
        opacity: node.opacity,
        color: node.color ? { r: node.color.r, g: node.color.g, b: node.color.b } : null,
        parent: node.parent ? node.parent.uuid : null,
        children: node.children.map((c: any) => c.uuid),
        components: comps.map((c: any) => ({
            type: cc.js.getClassName(c),
            uuid: c.uuid,
            enabled: c.enabled,
        })),
    };
}

/** Recursively build a lightweight hierarchy tree. */
function buildHierarchy(node: any, maxDepth: number, currentDepth = 0, includeComponents = false): any {
    const info: any = {
        uuid: node.uuid,
        name: node.name,
        path: getNodePath(node),
        active: node.active,
        childCount: node.childrenCount,
    };
    if (includeComponents) {
        info.components = (node._components || []).filter(Boolean).map((c: any) => ({
            type: cc.js.getClassName(c), uuid: c.uuid, enabled: c.enabled
        }));
    }
    if (currentDepth < maxDepth) {
        info.children = node.children.map((c: any) =>
            buildHierarchy(c, maxDepth, currentDepth + 1, includeComponents)
        );
    }
    return info;
}

/** Wrap handler body so exceptions always produce an event.reply. */
function wrapHandler(fn: (args: any) => any) {
    return function (event: any, argsJson: string) {
        try {
            const args = argsJson ? JSON.parse(argsJson) : {};
            const result = fn(args);
            event.reply(null, JSON.stringify(result));
        } catch (err: any) {
            event.reply(null, JSON.stringify({ success: false, error: err.message || String(err) }));
        }
    };
}

/** Wrapper for handlers that return a Promise (e.g. asset loading). */
function wrapAsyncHandler(fn: (args: any) => Promise<any>) {
    return function (event: any, argsJson: string) {
        try {
            const args = argsJson ? JSON.parse(argsJson) : {};
            fn(args).then((result) => {
                event.reply(null, JSON.stringify(result));
            }).catch((err: any) => {
                event.reply(null, JSON.stringify({ success: false, error: err.message || String(err) }));
            });
        } catch (err: any) {
            event.reply(null, JSON.stringify({ success: false, error: err.message || String(err) }));
        }
    };
}

// ────────────────────── Scene operations ──────────────────────

function _getSceneInfo() {
    const scene = cc.director.getScene();
    if (!scene) return { success: false, error: 'No active scene' };
    return {
        success: true,
        data: {
            name: scene.name,
            uuid: scene.uuid,
            childCount: scene.childrenCount,
        },
    };
}

function _getHierarchy(args: any) {
    const scene = cc.director.getScene();
    if (!scene) return { success: false, error: 'No active scene' };
    const maxDepth = args.maxDepth != null ? args.maxDepth : 10;
    const tree = scene.children.map((c: any) => buildHierarchy(c, maxDepth, 0, args.includeComponents === true));
    return { success: true, data: tree };
}

function _isSceneReady() {
    const scene = cc.director.getScene();
    return { success: true, data: { ready: !!scene } };
}

// ────────────────────── Node operations ──────────────────────

function _findNode(args: any) {
    const id = args.node || args.identifier;
    const node = resolveNode(id);
    if (!node) return { success: false, error: `Node not found: ${id}` };
    return { success: true, data: buildNodeInfo(node) };
}

function _listNodes() {
    const scene = cc.director.getScene();
    if (!scene) return { success: false, error: 'No active scene' };
    const list: any[] = [];
    const stack: any[] = [...scene.children];
    while (stack.length) {
        const node = stack.pop();
        list.push({ uuid: node.uuid, name: node.name, path: getNodePath(node) });
        for (let i = node.childrenCount - 1; i >= 0; i--) {
            stack.push(node.children[i]);
        }
    }
    return { success: true, data: list };
}

function _getNodeInfo(args: any) {
    const id = args.node || args.identifier;
    const node = resolveNode(id);
    if (!node) return { success: false, error: `Node not found: ${id}` };
    return { success: true, data: buildNodeInfo(node) };
}

function _getNodeTree(args: any) {
    const id = args.node || args.identifier;
    const node = resolveNode(id);
    if (!node) return { success: false, error: `Node not found: ${id}` };
    const maxDepth = args.maxDepth != null ? args.maxDepth : 5;
    return { success: true, data: buildHierarchy(node, maxDepth) };
}

function _createNode(args: any) {
    const scene = cc.director.getScene();
    if (!scene) return { success: false, error: 'No active scene' };

    const parent = args.parent ? resolveNode(args.parent) : scene;
    if (!parent) return { success: false, error: `Parent not found: ${args.parent}` };
    const name = args.name || 'New Node';
    const node = new cc.Node(name);

    _recordNodeBeforeChange(parent);
    parent.addChild(node);

    // Set size (CC 2.x: node.width/height directly)
    if (args.width !== undefined) node.width = args.width;
    if (args.height !== undefined) node.height = args.height;
    if (args.size) {
        if (args.size.width !== undefined) node.width = args.size.width;
        if (args.size.height !== undefined) node.height = args.size.height;
    }

    if (args.position) {
        node.x = args.position.x || 0;
        node.y = args.position.y || 0;
    }

    if (args.active === false) node.active = false;
    if (args.opacity !== undefined) node.opacity = args.opacity;

    // Add components if specified
    if (args.components && Array.isArray(args.components)) {
        for (const compType of args.components) {
            try { node.addComponent(compType); } catch (_) {}
        }
    }

    _markNodeDirty(node);
    _markNodeDirty(parent);

    return { success: true, data: { uuid: node.uuid, name: node.name, path: getNodePath(node) } };
}

function _deleteNode(args: any) {
    const id = args.node || args.identifier;
    const node = resolveNode(id);
    if (!node) return { success: false, error: `Node not found: ${id}` };
    const info = { uuid: node.uuid, name: node.name };
    node.destroy();
    return { success: true, data: info };
}

function _modifyNode(args: any) {
    const id = args.node || args.identifier;
    const node = resolveNode(id);
    if (!node) return { success: false, error: `Node not found: ${id}` };

    _recordNodeBeforeChange(node);

    if (args.name != null) node.name = args.name;
    if (args.active != null) node.active = args.active;
    if (args.position) {
        if (args.position.x != null) node.x = args.position.x;
        if (args.position.y != null) node.y = args.position.y;
    }
    if (args.rotation != null) node.angle = -args.rotation;
    if (args.scale) {
        if (args.scale.x != null) node.scaleX = args.scale.x;
        if (args.scale.y != null) node.scaleY = args.scale.y;
    }
    if (args.size) {
        if (args.size.width != null) node.width = args.size.width;
        if (args.size.height != null) node.height = args.size.height;
    }
    if (args.width != null) node.width = args.width;
    if (args.height != null) node.height = args.height;
    if (args.anchor) {
        if (args.anchor.x != null) node.anchorX = args.anchor.x;
        if (args.anchor.y != null) node.anchorY = args.anchor.y;
    }
    if (args.opacity != null) node.opacity = args.opacity;
    if (args.color) {
        node.color = new cc.Color(
            args.color.r ?? 255,
            args.color.g ?? 255,
            args.color.b ?? 255
        );
    }

    _markNodeDirty(node);

    return { success: true, data: buildNodeInfo(node) };
}

function _moveNode(args: any) {
    const id = args.node || args.identifier;
    const node = resolveNode(id);
    if (!node) return { success: false, error: `Node not found: ${id}` };

    if (args.targetParent || args.parent) {
        const parentId = args.targetParent || args.parent;
        const newParent = resolveNode(parentId);
        if (!newParent) return { success: false, error: `Parent not found: ${parentId}` };
        node.removeFromParent(false);
        newParent.addChild(node);
    }

    if (args.siblingIndex != null) {
        node.setSiblingIndex(args.siblingIndex);
    }

    return { success: true, data: buildNodeInfo(node) };
}

function _duplicateNode(args: any) {
    const id = args.node || args.identifier;
    const node = resolveNode(id);
    if (!node) return { success: false, error: `Node not found: ${id}` };

    const clone = cc.instantiate(node);
    if (node.parent) {
        node.parent.addChild(clone);
    }
    return { success: true, data: { uuid: clone.uuid, name: clone.name, path: getNodePath(clone) } };
}

// ────────────────────── Component operations ──────────────────────

function _listComponents(args: any) {
    const id = args.node || args.identifier;
    const node = resolveNode(id);
    if (!node) return { success: false, error: `Node not found: ${id}` };

    const comps = node.getComponents(cc.Component);
    const list = comps.map((c: any) => ({
        type: cc.js.getClassName(c),
        uuid: c.uuid,
        enabled: c.enabled,
    }));
    return { success: true, data: list };
}

function _getComponentInfo(args: any) {
    const id = args.node || args.identifier;
    const node = resolveNode(id);
    if (!node) return { success: false, error: `Node not found: ${id}` };

    if (!args.componentType) return {success:false,error:'Specify componentType, or use component.list'};
    const comp = _findComponent(node, args.componentType);
    if (!comp) return { success: false, error: `Component "${args.componentType}" not found on node` };

    const props: any = {};
    const attrs = (cc.Class as any).Attr.getClassAttrs(comp.constructor);
    for (const key in attrs) {
        // CC 2.x Attr keys use the '$_$' delimiter, e.g. "spriteFrame$_$type",
        // "spriteFrame$_$default". (Earlier code assumed '|', which left the
        // suffix attached so props came back as "name$_$type: null" with no
        // real value.) Extract the bare property name, tolerating either form.
        const propName = key.split('$_$')[0].split('|')[0];
        if (propName.startsWith('_') || propName === 'node' || propName === 'uuid') continue;
        if (props[propName] !== undefined) continue;
        try {
            const val = comp[propName];
            if (typeof val === 'function') continue;
            props[propName] = _serializeValue(val);
        } catch (_) {
            // skip unreadable properties
        }
    }

    return {
        success: true,
        data: {
            type: cc.js.getClassName(comp),
            uuid: comp.uuid,
            enabled: comp.enabled,
            properties: props,
        },
    };
}

function _addComponent(args: any) {
    const id = args.node || args.identifier;
    const node = resolveNode(id);
    if (!node) return { success: false, error: `Node not found: ${id}` };

    const typeName: string = args.componentType || '';

    // 2.x: detect render component conflict before adding
    const RENDER_COMPONENTS = ['cc.Sprite', 'cc.Label', 'cc.RichText', 'cc.EditBox',
        'cc.Graphics', 'cc.Mask', 'cc.ParticleSystem', 'cc.TiledMap',
        'cc.Spine', 'sp.Skeleton', 'cc.MotionStreak', 'dragonBones.ArmatureDisplay'];
    const isRender = RENDER_COMPONENTS.some(rc => typeName === rc || typeName === rc.replace('cc.', ''));
    if (isRender) {
        const existing = node.getComponents(cc.Component);
        for (const c of existing) {
            const cn = cc.js.getClassName(c);
            if (RENDER_COMPONENTS.some(rc => cn === rc || cn === rc.replace('cc.', ''))) {
                return {
                    success: false,
                    error: `Cannot add "${typeName}" — node already has render component "${cn}". In Cocos 2.x, only one render component (Sprite/Label/RichText/etc.) is allowed per node. Create a child node for the second component.`
                };
            }
        }
    }

    _recordNodeBeforeChange(node);

    let addError = '';
    const comp = _safeAddComponent(node, typeName, (err: string) => { addError = err; });
    if (!comp) return { success: false, error: addError || `Failed to add component "${typeName}"` };

    // Set sensible defaults for cc.Label: center alignment
    if (comp instanceof cc.Label) {
        comp.horizontalAlign = cc.Label.HorizontalAlign.CENTER;
        comp.verticalAlign = cc.Label.VerticalAlign.CENTER;
    }

    // Set sensible defaults for cc.Sprite: CUSTOM sizeMode + default spriteFrame
    if (comp instanceof cc.Sprite) {
        comp.sizeMode = cc.Sprite.SizeMode.CUSTOM;
        _trySetDefaultSpriteFrame(comp);
    }

    _markNodeDirty(node);

    return {
        success: true,
        data: { type: cc.js.getClassName(comp), uuid: comp.uuid },
    };
}

function _removeComponent(args: any) {
    const id = args.node || args.identifier;
    const node = resolveNode(id);
    if (!node) return { success: false, error: `Node not found: ${id}` };

    if (!args.componentType) return {success:false,error:'Specify componentType, or use component.list'};
    const comp = _findComponent(node, args.componentType);
    if (!comp) return { success: false, error: `Component "${args.componentType}" not found on node` };

    node.removeComponent(comp);
    return { success: true, data: { removed: args.componentType } };
}

/**
 * Properties that require loading an asset before assignment.
 * Maps property name → cc asset type constructor.
 */
const ASSET_PROPERTIES: Record<string, any> = {
    spriteFrame: 'cc.SpriteFrame',
    normalSprite: 'cc.SpriteFrame',
    pressedSprite: 'cc.SpriteFrame',
    hoverSprite: 'cc.SpriteFrame',
    disabledSprite: 'cc.SpriteFrame',
    // Toggle sprite properties
    bgSprite: 'cc.SpriteFrame',
    checkSprite: 'cc.SpriteFrame',
    // Slider sprite properties
    trackSprite: 'cc.SpriteFrame',
    handleSprite: 'cc.SpriteFrame',
    // ProgressBar sprite properties
    fillSprite: 'cc.SpriteFrame',
    // Font
    font: 'cc.Font',
    spriteAtlas: 'cc.SpriteAtlas',
    skeletonData: 'sp.SkeletonData',
    // Audio
    clip: 'cc.AudioClip',
    audioClip: 'cc.AudioClip',
};

/**
 * Convert a db:// path or resources-relative path to the cc.resources load path.
 * e.g. "db://assets/resources/textures/ui/btn-normal.png" → "textures/ui/btn-normal"
 * e.g. "textures/ui/btn-normal" → "textures/ui/btn-normal"
 */
function _toResourcesPath(value: string): string {
    let p = value;
    // Strip db://assets/resources/ prefix
    const prefix = 'db://assets/resources/';
    if (p.startsWith(prefix)) {
        p = p.substring(prefix.length);
    }
    // Also handle assets/resources/ without db://
    const prefix2 = 'assets/resources/';
    if (p.startsWith(prefix2)) {
        p = p.substring(prefix2.length);
    }
    // Strip file extension (.png, .jpg, .mp3, etc.)
    p = p.replace(/\.[^/.]+$/, '');
    return p;
}

/**
 * Load a resource asset from the resources bundle and return it as a Promise.
 */
function _loadResource(resPath: string, assetType: any): Promise<any> {
    return new Promise((resolve, reject) => {
        const loadCallback = (err: any, asset: any) => {
            if (err) {
                reject(new Error(`Failed to load resource "${resPath}": ${err.message || err}`));
                return;
            }
            resolve(asset);
        };

        if (cc.assetManager && cc.assetManager.resources) {
            if (assetType) {
                cc.assetManager.resources.load(resPath, assetType, loadCallback);
            } else {
                cc.assetManager.resources.load(resPath, loadCallback);
            }
        } else if (cc.loader) {
            if (assetType) {
                cc.loader.loadRes(resPath, assetType, loadCallback);
            } else {
                cc.loader.loadRes(resPath, loadCallback);
            }
        } else {
            reject(new Error('No asset loading API available'));
        }
    });
}

/**
 * Load any asset by UUID (works for assets outside the resources bundle).
 * Tries multiple loading strategies for CC 2.x scene process compatibility:
 * 1. Check if already cached in assetManager
 * 2. cc.assetManager.loadAny (CC 2.4+)
 * 3. cc.AssetLibrary.loadAsset (CC 2.x scene process — most reliable)
 * 4. cc.loader.load with uuid (older CC 2.x)
 */
function _loadAssetByUuid(uuid: string): Promise<any> {
    return new Promise((resolve, reject) => {
        // Strategy 0: Check if already cached
        if (cc.assetManager && (cc.assetManager as any)._assets) {
            const cached = (cc.assetManager as any)._assets.get(uuid);
            if (cached) {
                resolve(cached);
                return;
            }
        }

        // Strategy 1: cc.assetManager.loadAny (CC 2.4+)
        if (cc.assetManager && cc.assetManager.loadAny) {
            cc.assetManager.loadAny({ uuid }, (err: any, asset: any) => {
                if (!err && asset) {
                    resolve(asset);
                    return;
                }
                // Strategy 1 failed, try next
                _loadAssetByUuidFallback(uuid, resolve, reject);
            });
            return;
        }

        // Skip directly to fallbacks
        _loadAssetByUuidFallback(uuid, resolve, reject);
    });
}

/**
 * Fallback UUID loading strategies when cc.assetManager.loadAny is unavailable or fails.
 */
function _loadAssetByUuidFallback(uuid: string, resolve: (v: any) => void, reject: (e: any) => void): void {
    // Strategy 2: cc.AssetLibrary.loadAsset — available in CC 2.x scene process
    const AssetLibrary = (cc as any).AssetLibrary || (cc as any).assetLibrary;
    if (AssetLibrary && typeof AssetLibrary.loadAsset === 'function') {
        AssetLibrary.loadAsset(uuid, (err: any, asset: any) => {
            if (!err && asset) {
                resolve(asset);
                return;
            }
            // Strategy 2 failed, try next
            _loadAssetByUuidLastResort(uuid, resolve, reject);
        });
        return;
    }

    _loadAssetByUuidLastResort(uuid, resolve, reject);
}

/**
 * Last-resort UUID loading: cc.loader.load
 */
function _loadAssetByUuidLastResort(uuid: string, resolve: (v: any) => void, reject: (e: any) => void): void {
    // Strategy 3: cc.loader.load with uuid object
    if (cc.loader && (cc.loader as any).load) {
        (cc.loader as any).load({ uuid, type: 'uuid' }, (err: any, asset: any) => {
            if (!err && asset) {
                resolve(asset);
                return;
            }
            reject(new Error(
                `Failed to load asset by UUID "${uuid}" — all strategies exhausted. ` +
                `Last error: ${err ? (err.message || err) : 'unknown'}`
            ));
        });
        return;
    }

    reject(new Error('No asset loading API available for UUID-based loading'));
}

/**
 * Check if a string looks like a UUID.
 * CC 2.x UUIDs can be:
 * - Standard: "xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx" (36 chars with dashes)
 * - Compressed: base62-encoded shorter strings (20+ alphanumeric chars)
 * - With sub-asset suffix: "uuid@6c48a"
 */
function _isUuid(value: string): boolean {
    if (value.startsWith('db://') || value.startsWith('assets/')) return false;
    // Standard UUID with dashes
    if (/^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-/.test(value)) return true;
    // Compressed CC UUID: alphanumeric, 20+ chars, may contain @suffix for sub-assets
    if (/^[0-9a-zA-Z+/]{20,}(@[0-9a-fA-F]+)?$/.test(value)) return true;
    // Hex-only UUID without dashes (32+ chars)
    if (/^[0-9a-fA-F]{32,}$/.test(value)) return true;
    return false;
}

/**
 * Resolve the cc type constructor from a string name.
 */
/**
 * Set a built-in default spriteFrame on a cc.Sprite if none is assigned.
 * Tries synchronous cache lookup first, then async load as fallback.
 */
function _trySetDefaultSpriteFrame(sprite: any): void {
    if (sprite.spriteFrame) return; // already set
    try {
        // Try synchronous cache lookup first (Cocos 2.x built-in white sprite)
        const mgr = cc.assetManager as any;
        if (mgr?.builtins) {
            const sf = mgr.builtins.getBuiltin?.('spriteFrame', 'default_sprite_splash');
            if (sf) { sprite.spriteFrame = sf; return; }
        }
        // Fallback: try loading by known built-in UUID
        const builtinUuid = 'f9941c7c-cf1b-4a5b-98d0-4f76f8568681';
        if (mgr?.loadAny) {
            mgr.loadAny({ uuid: builtinUuid }, (err: any, asset: any) => {
                if (!err && asset && !sprite.spriteFrame) sprite.spriteFrame = asset;
            });
        }
    } catch (_) { /* non-critical: sprite will just be invisible */ }
}

function _resolveAssetType(typeName: string): any {
    switch (typeName) {
        case 'cc.SpriteFrame': return cc.SpriteFrame;
        case 'cc.Font': return cc.Font;
        case 'cc.SpriteAtlas': return cc.SpriteAtlas;
        case 'cc.AudioClip': return (cc as any).AudioClip || null;
        case 'sp.SkeletonData': return (globalThis as any).sp?.SkeletonData || null;
        default: return null;
    }
}

/**
 * Check if a property value needs asset loading.
 * Returns true for:
 * 1. Known asset property names (spriteFrame, clip, font, etc.)
 * 2. Current property value is a cc.Asset instance
 * 3. Value is a UUID string (always attempt asset loading for UUIDs)
 * 4. Value is a db:// path
 */
function _isAssetPath(propName: string, value: any, currentValue?: any, comp?: any): boolean {
    if (typeof value !== 'string') return false;
    if (propName in ASSET_PROPERTIES) return true;
    if ((cc as any).Asset && currentValue instanceof (cc as any).Asset) return true;
    if (_isUuid(value)) return true;
    if (value.startsWith('db://')) return true;
    // Check type metadata for custom-named asset properties (e.g. btnSfxClip: cc.AudioClip)
    if (comp) {
        const typeInfo = _getPropertyTypeInfo(comp, propName);
        if (typeInfo?.type && _isAssetType(typeInfo.type)) return true;
    }
    return false;
}

/**
 * Resolve the asset type for a property, checking both hardcoded list and class metadata.
 */
function _resolveAssetTypeForProperty(comp: any, propName: string): any {
    const knownTypeName = ASSET_PROPERTIES[propName];
    if (knownTypeName) return _resolveAssetType(knownTypeName);
    // Fallback: check class metadata
    const typeInfo = _getPropertyTypeInfo(comp, propName);
    if (typeInfo?.type && _isAssetType(typeInfo.type)) return typeInfo.type;
    return null;
}

/**
 * Load an asset for a property value. Supports:
 * 1. UUID string → load by UUID (works for any asset, not just resources)
 * 2. db://assets/resources/... path → load via resources bundle
 * 3. resources-relative path → try resources bundle, fall back to UUID resolution
 * 4. db://assets/... (non-resources) path → error with helpful message
 *
 * NOTE: The composite-handler resolves sprite names to UUIDs before calling
 * scene-script, so most sprite properties arrive as UUIDs (case 1).
 */
async function _loadAssetProperty(value: string, assetType: any): Promise<any> {
    // Case 1: UUID — load directly by UUID (most common path for sprite properties)
    if (_isUuid(value)) {
        return await _loadAssetByUuid(value);
    }

    // Case 2: Explicit resources path
    if (value.startsWith('db://assets/resources/') || value.startsWith('assets/resources/')) {
        const resPath = _toResourcesPath(value);
        return await _loadResource(resPath, assetType);
    }

    // Case 3: Non-db:// path (bare name or relative path) — try resources first, then UUID query
    if (!value.startsWith('db://')) {
        const resPath = _toResourcesPath(value);
        try {
            return await _loadResource(resPath, assetType);
        } catch (resErr: any) {
            // Resources load failed — try to resolve via Editor.assetdb query if available
            // This handles assets in textures/, audio/, spine/ etc.
            try {
                const uuid = await _queryAssetUuidByName(value, assetType);
                if (uuid) {
                    return await _loadAssetByUuid(uuid);
                }
            } catch (_) {
                // UUID query not available or failed, fall through
            }
            throw new Error(
                `Failed to load asset "${value}" — not found in resources/ folder and ` +
                `UUID resolution unavailable in scene process. The composite-handler should ` +
                `resolve sprite names to UUIDs before passing to scene-script. ` +
                `Original error: ${resErr.message}`
            );
        }
    }

    // Case 4: db:// path outside resources — resolve to a UUID via the editor's
    // asset database (available in the scene process) and load by UUID. For a
    // SpriteFrame the image's sub-asset URL is tried first so a plain image path
    // resolves to the SpriteFrame rather than the raw Texture2D.
    if (value.startsWith('db://')) {
        const uuid = await _queryUuidForDbUrl(value, assetType);
        if (uuid) {
            return await _loadAssetByUuid(uuid);
        }
        throw new Error(
            `Cannot load asset "${value}" — could not resolve it to a UUID via the ` +
            `asset database. Pass the asset UUID directly, or for a SpriteFrame use ` +
            `the sub-asset UUID from the .meta subMetas.`
        );
    }

    throw new Error(`Cannot load asset "${value}" — unrecognized asset reference format.`);
}

/**
 * Resolve a db:// URL (possibly a sub-asset such as a SpriteFrame) to a UUID
 * from within the scene process via Editor.assetdb. For SpriteFrame targets the
 * image's "/spriteFrame" sub-asset URL is tried first so a plain image path
 * resolves to the SpriteFrame instead of the underlying Texture2D.
 */
function _queryUuidForDbUrl(value: string, assetType: any): Promise<string | null> {
    return new Promise((resolve) => {
        const Editor = (globalThis as any).Editor;
        if (!Editor || !Editor.assetdb || typeof Editor.assetdb.queryUuidByUrl !== 'function') {
            resolve(null);
            return;
        }
        const candidates: string[] = [];
        if (assetType === cc.SpriteFrame && /\.(png|jpg|jpeg|webp|bmp)$/i.test(value)) {
            candidates.push(value + '/spriteFrame');                      // db://assets/x.png/spriteFrame
            candidates.push(value.replace(/\.[^/.]+$/, '/spriteFrame'));  // db://assets/x/spriteFrame
        }
        candidates.push(value);
        let i = 0;
        const tryNext = () => {
            if (i >= candidates.length) { resolve(null); return; }
            const url = candidates[i++];
            Editor.assetdb.queryUuidByUrl(url, (err: any, uuid: string) => {
                if (!err && uuid) resolve(uuid);
                else tryNext();
            });
        };
        tryNext();
    });
}

/**
 * Attempt to query an asset UUID by name from within the scene process.
 * Uses Editor.assetdb if available (CC 2.x editor extension context).
 * Returns null if resolution is not possible from scene process.
 */
function _queryAssetUuidByName(name: string, assetType: any): Promise<string | null> {
    return new Promise((resolve) => {
        // In CC 2.x scene process, Editor may be available
        const Editor = (globalThis as any).Editor;
        if (!Editor || !Editor.assetdb) {
            resolve(null);
            return;
        }

        // Try common paths where textures/sprites live
        const extensions = ['.png', '.jpg', '.jpeg', '.webp'];
        const prefixes = ['db://assets/textures/', 'db://assets/images/', 'db://assets/sprites/', 'db://assets/'];

        let attempts = 0;
        const totalAttempts = prefixes.length * extensions.length;
        let resolved = false;

        for (const prefix of prefixes) {
            for (const ext of extensions) {
                const dbUrl = `${prefix}${name}${ext}`;
                Editor.assetdb.queryUuidByUrl(dbUrl, (err: any, uuid: string) => {
                    attempts++;
                    if (!resolved && !err && uuid) {
                        resolved = true;
                        // For SpriteFrame, we need the sub-asset UUID
                        if (assetType === cc.SpriteFrame) {
                            const sfUrl = dbUrl.replace(/\.[^/.]+$/, '/spriteFrame');
                            Editor.assetdb.queryUuidByUrl(sfUrl, (sfErr: any, sfUuid: string) => {
                                resolve(sfUuid || uuid);
                            });
                        } else {
                            resolve(uuid);
                        }
                    } else if (attempts >= totalAttempts && !resolved) {
                        resolve(null);
                    }
                });
            }
        }
    });
}

async function _setComponentProperty(args: any) {
    const id = args.node || args.identifier;
    const node = resolveNode(id);
    if (!node) return { success: false, error: `Node not found: ${id}` };

    if (!args.componentType) return {success:false,error:'Specify componentType, or use component.list'};
    const comp = _findComponent(node, args.componentType);
    if (!comp) return { success: false, error: `Component "${args.componentType}" not found on node` };

    const fields = args.properties ? Object.keys(args.properties) : [args.property];
    if (!fields.length || fields.some(name => typeof name !== 'string' || !name || name.startsWith('__') ||
        ['prototype', 'constructor', 'node'].includes(name) || !(name in comp) || typeof comp[name] === 'function')) {
        return { success: false, error: 'Choose an existing editable component property.' };
    }

    // Batch set multiple properties
    if (args.properties && typeof args.properties === 'object') {
        _recordNodeBeforeChange(node);
        const results: any = {};
        for (const [propName, val] of Object.entries(args.properties)) {
            // 1. Check asset properties (hardcoded names + type metadata)
            if (_isAssetPath(propName, val, comp[propName], comp)) {
                const assetType = _resolveAssetTypeForProperty(comp, propName);
                try {
                    const asset = await _loadAssetProperty(val as string, assetType);
                    if (assetType && !(asset instanceof assetType)) throw new Error('Unexpected asset type');
                    comp[propName] = asset;
                    results[propName] = val;
                } catch (e: any) {
                    results[propName] = { error: e.message };
                }
                continue;
            }
            // 2. Try type-metadata-based resolution (handles custom node refs, assets, arrays)
            try {
                const resolved = await _resolvePropertyByType(comp, propName, val);
                if (resolved.handled) {
                    if (resolved.error) {
                        results[propName] = { error: resolved.error };
                    } else {
                        comp[propName] = resolved.value;
                        results[propName] = _serializeValue(comp[propName]);
                    }
                    continue;
                }
            } catch (e: any) {
                results[propName] = { error: e.message };
                continue;
            }
            // 3. Fallback to basic deserialization
            comp[propName] = _deserializeValue(val, comp[propName]);
            results[propName] = _serializeValue(comp[propName]);
        }
        _markNodeDirty(node);
        const errors = Object.keys(results).filter(key => results[key]?.error);
        if (errors.length) return { success: false, error: 'Failed to set: ' + errors.join(', '), data: { properties: results } };
        return { success: true, data: { properties: results } };
    }

    // Single property set
    const propName = args.property;
    const value = args.value;
    if (!propName) return { success: false, error: 'Either "property" or "properties" is required.' };

    // Record node state BEFORE change for serialization tracking
    _recordNodeBeforeChange(node);

    // Handle asset properties that need loading (hardcoded names + type metadata)
    if (_isAssetPath(propName, value, comp[propName], comp)) {
        const assetType = _resolveAssetTypeForProperty(comp, propName);
        const asset = await _loadAssetProperty(value, assetType);
        // 类型不符就报错，别硬赋上去。引擎对这种赋值不抛异常也不生效（例如把
        // SpriteAtlas 赋给 sprite.spriteFrame），结果是节点全黑而接口显示成功 ——
        // 最典型的来源就是传图集路径时解析到了容器而不是其中某一帧。
        if (assetType && asset && !(asset instanceof assetType)) {
            const got = (asset.constructor && asset.constructor.name) || typeof asset;
            const want = assetType.name || String(assetType);
            return {
                success: false,
                error: `Property "${propName}" expects ${want} but "${value}" resolved to ${got}. `
                    + (got === 'SpriteAtlas'
                        ? `That is the atlas itself, not a frame inside it — pass the frame sub-path (e.g. "db://assets/ui/pack.plist/white").`
                        : `Pass an asset of the right type, or look up its UUID with cocos_asset(action:"query_uuid").`),
            };
        }
        comp[propName] = asset;
        _markNodeDirty(node);
        return { success: true, data: { property: propName, value, loaded: true } };
    }

    // Handle node-reference properties (content, handle, barSprite, checkMark, etc.)
    // If the current property value is a cc.Node or cc.Component, resolve value as node path/UUID
    const NODE_REF_PROPS: Record<string, string> = {
        'content': 'node',        // ScrollView.content, PageView.content → cc.Node
        'handle': 'button',       // Slider.handle → cc.Button on handle node
        'barSprite': 'sprite',    // ProgressBar.barSprite → cc.Sprite on fill node
        'checkMark': 'sprite',    // Toggle.checkMark → cc.Sprite on checkmark node
    };
    if (propName in NODE_REF_PROPS && typeof value === 'string') {
        const refNode = resolveNode(value);
        if (!refNode) return { success: false, error: `Node reference not found for "${propName}": ${value}` };

        const refType = NODE_REF_PROPS[propName];
        if (refType === 'node') {
            comp[propName] = refNode;
        } else if (refType === 'sprite') {
            const refComp = refNode.getComponent(cc.Sprite);
            if (!refComp) return { success: false, error: `cc.Sprite not found on node "${value}" for property "${propName}"` };
            comp[propName] = refComp;
        } else if (refType === 'button') {
            // Slider.handle expects a cc.Button component
            let refComp = refNode.getComponent(cc.Button);
            if (!refComp) {
                // Auto-add cc.Button if missing (common for slider handle)
                refComp = refNode.addComponent(cc.Button);
            }
            comp[propName] = refComp;
        }
        _markNodeDirty(node);
        return { success: true, data: { property: propName, value: refNode.name, bound: true } };
    }

    // Try type-metadata-based resolution for custom script properties (node refs, assets, arrays)
    try {
        const resolved = await _resolvePropertyByType(comp, propName, value);
        if (resolved.handled) {
            if (resolved.error) {
                return { success: false, error: resolved.error };
            }
            comp[propName] = resolved.value;
            _markNodeDirty(node);
            return { success: true, data: { property: propName, value: _serializeValue(comp[propName]), resolved: true } };
        }
    } catch (e: any) {
        return { success: false, error: `Failed to resolve property "${propName}": ${e.message}` };
    }

    comp[propName] = _deserializeValue(value, comp[propName]);
    _markNodeDirty(node);

    return { success: true, data: { property: propName, value: _serializeValue(comp[propName]) } };
}

/**
 * Set the component field on a cc.Component.EventHandler properly.
 *
 * In CC 2.x, EventHandler.component has a setter that tries to resolve _componentId
 * internally. If resolution fails (common for user scripts at edit time), it may
 * clear _componentName, causing the serialized "component" field to be empty.
 *
 * Fix: bypass the setter entirely using Object.defineProperty to force the value,
 * then restore the normal getter/setter afterwards for runtime compatibility.
 */
/**
 * Compress a full 36-char Cocos asset UUID into the 22-char base64 "cid" form
 * that CC 2.x stores in serialized fields like EventHandler._componentId.
 * This is the inverse of the engine's decodeUuid(). Non-UUID strings (e.g. the
 * builtin cid "cc.Button") and already-compressed ids are returned unchanged.
 */
const _BASE64_KEYS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
function _compressUuid(uuid: string): string {
    if (!uuid || typeof uuid !== 'string') return uuid;
    // Split off any sub-asset suffix ("uuid@fileId")
    const parts = uuid.split('@');
    let hex = parts[0];
    if (hex.length !== 36) return uuid; // not a full UUID — leave as-is
    hex = hex.replace(/-/g, '');        // 32 hex chars
    if (hex.length !== 32) return uuid;
    let base64 = hex.slice(0, 2);       // first 2 hex chars preserved verbatim
    for (let i = 2; i < 32; i += 3) {
        const h1 = parseInt(hex[i], 16);
        const h2 = parseInt(hex[i + 1], 16);
        const h3 = parseInt(hex[i + 2], 16);
        base64 += _BASE64_KEYS[(h1 << 2) | (h2 >> 2)];
        base64 += _BASE64_KEYS[((h2 & 3) << 4) | h3];
    }
    parts[0] = base64;
    return parts.join('@');
}

function _setEventHandlerComponent(handler: any, compName: string, targetNode: any): { debug: any } {
    const debug: any = { compName, strategies: [] };
    if (!compName) return { debug };

    // Strategy 1: Find the component on target node and get its _componentId
    // This is the MOST IMPORTANT step — CC 2.x serializes _componentId, and at
    // deserialization time populates _componentName from it.
    if (targetNode) {
        const comp = _findComponent(targetNode, compName);
        debug.compFound = !!comp;
        if (comp) {
            // Try multiple ways to get the class ID
            const ctor = comp.constructor;
            debug.ctorName = ctor?.name;

            // Method A: cc.js._getClassId
            let classId: string = '';
            try { classId = (cc.js as any)._getClassId(ctor); } catch (_) {}
            debug.classIdA = classId;

            // Method B: cc.js.getClassId
            if (!classId) {
                try { classId = (cc.js as any).getClassId(ctor); } catch (_) {}
                debug.classIdB = classId;
            }

            // Method C: ctor.__cid__
            if (!classId && ctor) {
                classId = ctor.__cid__ || ctor.prototype?.__cid__ || '';
                debug.classIdC = classId;
            }

            // Method D: Check comp.__classname__
            if (!classId) {
                const className = (cc.js as any).getClassName(ctor);
                debug.className = className;
            }

            // Method E (fallback ONLY): derive the cid from the user-script UUID.
            // This MUST be compressed — writing a raw 36-char UUID into
            // _componentId leaves the class unresolvable at runtime. Previously
            // this ran unconditionally and overwrote the correct cid from
            // Method A with a full UUID (the batch_click_event bug), and also
            // did a bare `return` that broke single click_event's destructuring.
            if (!classId) {
                const scriptUuid = comp.__scriptUuid
                    || (comp.constructor && comp.constructor.__scriptUuid);
                if (scriptUuid) {
                    classId = _compressUuid(scriptUuid);
                    debug.classIdE = classId;
                }
            }

            // Safety net: if any strategy produced an uncompressed full UUID,
            // compress it into the cid form Cocos expects.
            if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-/.test(classId)) {
                classId = _compressUuid(classId);
            }

            if (classId) {
                handler._componentId = classId;
                debug.strategies.push('_componentId set: ' + classId);
                return { debug };
            }
        }
    }

    // Strategy 4: Fallback to legacy component field
    handler.component = compName;
    debug.afterSet = handler.component;
    debug.afterSetName = handler._componentName;

    return { debug };
}

function _setupClickEvent(args: any) {
    const id = args.node || args.identifier;
    const node = resolveNode(id);
    if (!node) return { success: false, error: `Node not found: ${id}` };

    let btn = node.getComponent(cc.Button);
    if (!btn) {
        btn = node.addComponent(cc.Button);
    }

    const operation = args.operation || 'add';

    // Accept both naming conventions: handler passes targetNode/componentName/handlerName
    const targetNodeId = args.targetNode || args.target;
    const compName = args.componentName || args.component || '';
    const handlerMethod = args.handlerName || args.handler || '';

    switch (operation) {
        case 'add': {
            const handler = new cc.Component.EventHandler();
            const targetNode = targetNodeId ? resolveNode(targetNodeId) : node;
            handler.target = targetNode;
            const { debug } = _setEventHandlerComponent(handler, compName, targetNode);
            handler.handler = handlerMethod;
            handler.customEventData = args.customEventData || '';
            btn.clickEvents.push(handler);
            return { success: true, data: { clickEventCount: btn.clickEvents.length, _debug: debug } };
        }
        case 'modify': {
            const idx = args.eventIndex ?? 0;
            if (idx < 0 || idx >= btn.clickEvents.length) {
                return { success: false, error: `Event index ${idx} out of range (0-${btn.clickEvents.length - 1})` };
            }
            const ev = btn.clickEvents[idx];
            if (targetNodeId) ev.target = resolveNode(targetNodeId);
            if (compName) {
                const evTarget = ev.target || (targetNodeId ? resolveNode(targetNodeId) : node);
                _setEventHandlerComponent(ev, compName, evTarget);
            }
            if (handlerMethod) ev.handler = handlerMethod;
            if (args.customEventData != null) ev.customEventData = args.customEventData;
            return { success: true, data: { modified: idx, clickEventCount: btn.clickEvents.length } };
        }
        case 'remove': {
            const idx = args.eventIndex ?? 0;
            if (idx < 0 || idx >= btn.clickEvents.length) {
                return { success: false, error: `Event index ${idx} out of range (0-${btn.clickEvents.length - 1})` };
            }
            btn.clickEvents.splice(idx, 1);
            return { success: true, data: { removed: idx, clickEventCount: btn.clickEvents.length } };
        }
        case 'clear':
            btn.clickEvents = [];
            return { success: true, data: { clickEventCount: 0 } };
        default:
            return { success: false, error: `Unknown click event operation: ${operation}` };
    }
}

function _batchClickEvent(args: any) {
    const events = args.events;
    if (!Array.isArray(events) || events.length === 0) {
        return { success: false, error: 'batch_click_event requires "events" array.' };
    }

    const results: any[] = [];
    for (const evt of events) {
        const nodeId = evt.node;
        const node = resolveNode(nodeId);
        if (!node) {
            results.push({ node: nodeId, success: false, error: `Node not found: ${nodeId}` });
            continue;
        }

        let btn = node.getComponent(cc.Button);
        if (!btn) {
            btn = node.addComponent(cc.Button);
        }

        const targetNodeId = evt.targetNode || evt.target;
        const handler = new cc.Component.EventHandler();
        handler.target = targetNodeId ? resolveNode(targetNodeId) : node;
        const batchCompName = evt.componentName || evt.component || '';
        const batchTarget = targetNodeId ? resolveNode(targetNodeId) : node;
        _setEventHandlerComponent(handler, batchCompName, batchTarget);
        handler.handler = evt.handlerName || evt.handler || '';
        handler.customEventData = evt.customEventData || '';
        btn.clickEvents.push(handler);
        results.push({ node: nodeId, success: true, clickEventCount: btn.clickEvents.length });
    }

    const successCount = results.filter(r => r.success).length;
    return {
        success: successCount > 0,
        data: { results, total: events.length, succeeded: successCount, failed: events.length - successCount }
    };
}

// ────────────────────── Prefab operations ──────────────────────

/**
 * Give every node in a prefab tree a real cc._PrefabInfo.
 * The root keeps an empty fileId (the engine documents fileId as "not
 * available in the root node"); descendants reuse their own node id, which is
 * already unique within the tree.
 */
function _assignPrefabInfo(node: any, root: any, prefab: any) {
    const PrefabInfo = (cc as any)._PrefabInfo;
    const info: any = PrefabInfo ? new PrefabInfo() : {};
    info.root = root;
    info.asset = prefab;
    info.fileId = (node === root) ? '' : (node._id || node.uuid || '');
    info.sync = false;
    node._prefab = info;

    const children = node._children || [];
    for (let i = 0; i < children.length; i++) {
        _assignPrefabInfo(children[i], root, prefab);
    }
}

/**
 * Structural check on serialized prefab output. Editor.serialize walks
 * `_parent` upward, so a node that is still attached to the scene graph drags
 * the whole scene (cc.Scene + every sibling subtree) into the file. Returns a
 * reason string when the output is unusable, '' when it is clean.
 */
function _detectSceneLeak(serialized: string): string {
    let arr: any;
    try { arr = JSON.parse(serialized); } catch (_) { return ''; }
    if (!Array.isArray(arr)) return '';

    for (let i = 0; i < arr.length; i++) {
        if (arr[i] && arr[i].__type__ === 'cc.Scene') {
            return `serialized data contains a cc.Scene at index ${i} — the node was not detached from the scene graph`;
        }
    }

    const prefabObj = arr.find((o: any) => o && o.__type__ === 'cc.Prefab');
    const rootId = prefabObj && prefabObj.data && prefabObj.data.__id__;
    if (typeof rootId === 'number' && arr[rootId] && arr[rootId]._parent) {
        return 'prefab root still has a _parent — the node was not detached from the scene graph';
    }
    return '';
}

/**
 * Serialize a scene node as a prefab (JSON string).
 *
 * The node must be serialized DETACHED from the scene: Editor.serialize
 * follows `_parent`, so passing the live scene node writes the entire scene
 * into the .prefab. cc.instantiate routes through Node._instantiate, which
 * clears `_parent` on the clone; we re-assert it as a guard and verify the
 * serialized output before handing it back.
 */
function _createPrefab(args: any) {
    const id = args.node || args.identifier;
    const node = resolveNode(id);
    if (!node) return { success: false, error: `Node not found: ${id}` };

    const _Editor = (globalThis as any).Editor;
    if (!_Editor || typeof _Editor.serialize !== 'function') {
        return { success: false, error: 'No serialization API available (Editor.serialize not found)' };
    }

    try {
        const prefab = new cc.Prefab();
        const cloned: any = cc.instantiate(node);
        cloned._parent = null;
        prefab.data = cloned;

        _assignPrefabInfo(cloned, cloned, prefab);

        const serialized = _Editor.serialize(prefab);

        const leak = _detectSceneLeak(serialized);
        if (leak) {
            return { success: false, error: `Refusing to write prefab: ${leak}.` };
        }

        return {
            success: true,
            data: {
                uuid: node.uuid,
                name: node.name,
                serialized: serialized
            }
        };
    } catch (err: any) {
        return { success: false, error: `Failed to serialize node as prefab: ${err.message}` };
    }
}

function _instantiatePrefab(args: any) {
    const scene = cc.director.getScene();
    if (!scene) return { success: false, error: 'No active scene' };

    // Return a pending result — actual loading is async.
    // We use a sync wrapper and rely on wrapHandlerAsync for this one.
    throw new Error('ASYNC_REQUIRED');
}

/** Async variant for prefab instantiation. */
function handleInstantiatePrefab(event: any, argsJson: string) {
    try {
        const args = argsJson ? JSON.parse(argsJson) : {};
        const scene = cc.director.getScene();
        if (!scene) {
            event.reply(null, JSON.stringify({ success: false, error: 'No active scene' }));
            return;
        }

        const prefabPath = args.prefabPath;
        if (!prefabPath) {
            event.reply(null, JSON.stringify({ success: false, error: 'prefabPath is required' }));
            return;
        }

        const parent = args.parent ? resolveNode(args.parent) : scene;
        if (!parent) {
            event.reply(null, JSON.stringify({success:false,error:'Prefab parent not found'}));
            return;
        }

        const loadCallback = (err: any, prefab: any) => {
            try {
                if (err) {
                    event.reply(null, JSON.stringify({ success: false, error: `Failed to load prefab: ${err.message || err}` }));
                    return;
                }
                const node = cc.instantiate(prefab);
                parent.addChild(node);
                if (args.position) {
                    node.x = args.position.x || 0;
                    node.y = args.position.y || 0;
                }
                event.reply(null, JSON.stringify({
                    success: true,
                    data: { uuid: node.uuid, name: node.name, path: getNodePath(node) },
                }));
            } catch (e: any) {
                event.reply(null, JSON.stringify({ success: false, error: e.message }));
            }
        };

        // If path starts with db:// or looks like a UUID, resolve UUID first then load by UUID
        const isDbPath = prefabPath.startsWith('db://');
        const isUuidLike = /^[0-9a-f]{8}-/.test(prefabPath);

        if (isDbPath || isUuidLike) {
            // Load by UUID via cc.assetManager.loadAny (works for any asset, not just resources/)
            let uuid = prefabPath;
            if (isDbPath) {
                // Convert db:// URL to UUID using Editor API (available in scene-script context)
                const _Editor = (globalThis as any).Editor;
                if (_Editor && _Editor.assetdb && typeof _Editor.assetdb.urlToUuid === 'function') {
                    uuid = _Editor.assetdb.urlToUuid(prefabPath);
                }
                if (!uuid) {
                    event.reply(null, JSON.stringify({ success: false, error: `Cannot resolve UUID for: ${prefabPath}` }));
                    return;
                }
            }
            if (cc.assetManager) {
                cc.assetManager.loadAny({ uuid, type: cc.Prefab }, loadCallback);
            } else if (cc.loader) {
                cc.loader.load({ uuid, type: 'uuid' }, loadCallback);
            } else {
                event.reply(null, JSON.stringify({ success: false, error: 'No asset loading API available' }));
            }
        } else {
            // Normal resources path
            if (cc.assetManager && cc.assetManager.resources) {
                cc.assetManager.resources.load(prefabPath, cc.Prefab, loadCallback);
            } else if (cc.loader) {
                cc.loader.loadRes(prefabPath, cc.Prefab, loadCallback);
            } else {
                event.reply(null, JSON.stringify({ success: false, error: 'No asset loading API available' }));
            }
        }
    } catch (err: any) {
        event.reply(null, JSON.stringify({ success: false, error: err.message || String(err) }));
    }
}

/** Editor wrapper nodes that bracket the prefab content in edit mode. */
const EDIT_WRAPPER_NAMES = ['Editor Scene Background', 'Editor Scene Foreground', 'should_hide_in_hierarchy'];

async function _viewControl({ action, nodes, tool }: any) {
    const scene = typeof _Scene !== 'undefined' && _Scene;
    const gizmos = scene?.gizmosView;
    const view = scene?.view;
    if (!view || !gizmos?.transformTool) return { success: false, error: 'Open a scene with the Scene view visible' };
    const state = () => ({
        engine: '2.x', mode: _getViewMode().mode || 'scene',
        tool: gizmos.transformTool,
        scale: gizmos.scale
    });
    if (action === 'gizmo_tool') {
        if (!['position', 'rotation', 'scale', 'rect'].includes(tool)) throw new Error('Invalid gizmo tool');
        scene.setTransformTool(tool);
        if (state().tool !== tool) throw new Error('Creator did not switch tools. Check scene editing mode.');
    } else if (action === 'camera_focus' || action === 'camera_reset') {
        const selection = (globalThis as any).Editor.Selection;
        const old: string[] = selection.curSelection('node').slice();
        const targets = action === 'camera_reset' ? ['Canvas'] : nodes?.length ? nodes : old;
        if (!targets.length) throw new Error('Select a node to focus first');
        const ids = targets.map((id: string) => {
            const node = resolveNode(id);
            if (!node) throw new Error('Cannot focus missing node: ' + id);
            return node.uuid;
        });
        selection.select('node', ids);
        await new Promise(resolve => setTimeout(resolve, 100));
        if (!ids.every((id: string) => selection.curSelection('node').includes(id))) throw new Error('Creator did not select the focus target');
        view.focusNode();
        await new Promise(resolve => setTimeout(resolve, 320));
        if (action === 'camera_reset') selection.select('node', old);
        return { success: true, data: { ...state(), focusedNodes: ids } };
    } else if (!['status', 'gizmo_tool_query'].includes(action)) throw new Error('Unknown viewport action');
    return { success: true, data: state() };
}

/**
 * Read the editor's edit-mode flag from the scene view's Vue model.
 * In CC 2.4.x, _Scene.view._vm.mode is 'prefab' in prefab edit mode and
 * 'scene' otherwise; isInEditMode mirrors this as a boolean. This is the
 * authoritative signal (the toolbar reads the same state).
 */
function _getViewMode(): { mode: string; isInEditMode: boolean | null } {
    try {
        const vm = (_Scene as any)?.view?._vm;
        if (vm) {
            return {
                mode: typeof vm.mode === 'string' ? vm.mode : '',
                isInEditMode: typeof vm.isInEditMode === 'boolean' ? vm.isInEditMode : null,
            };
        }
    } catch (_) { /* ignore */ }
    return { mode: '', isInEditMode: null };
}

/**
 * Read the URL of the asset currently being edited from _Scene internals
 * (secondary signal; not populated on all 2.x builds).
 */
function _getEditingUrl(): string {
    try {
        if (typeof _Scene !== 'undefined' && _Scene) {
            const s = _Scene as any;
            const url = s._url || s.url || s._editingUrl ||
                (s.EditingInfo && s.EditingInfo.url) || '';
            if (typeof url === 'string') return url;
        }
    } catch (_) { /* ignore */ }
    return '';
}

/**
 * Locate the prefab root node while in prefab edit mode. In CC 2.4.x the
 * prefab content sits as a top-level sibling between the "Editor Scene
 * Background" and "Editor Scene Foreground" wrapper nodes — so the root is
 * the single top-level child that is not a wrapper. Older builds wrapped the
 * content inside "should_hide_in_hierarchy"; that layout is handled too.
 */
function _findPrefabEditRoot(scene: any): any {
    const top = scene.children || [];

    // Legacy wrapper: prefab content nested inside "should_hide_in_hierarchy"
    for (let i = 0; i < top.length; i++) {
        if (top[i].name === 'should_hide_in_hierarchy' && top[i].children && top[i].children.length > 0) {
            return top[i].children[0];
        }
    }

    // 2.4.x layout: the non-wrapper top-level node is the prefab root
    const contentNodes = top.filter((c: any) => EDIT_WRAPPER_NAMES.indexOf(c.name) === -1);
    if (contentNodes.length >= 1) return contentNodes[0];
    if (top.length === 1) return top[0];
    return null;
}

/**
 * Multi-signal probe: is the editor in prefab edit mode, and if so where is
 * the prefab root? Returns raw signals so the main process can decide.
 */
function _prefabModeInfo() {
    const scene = cc.director.getScene();
    if (!scene) {
        return { success: true, data: { inPrefabMode: false, editingUrl: '', root: null, signals: { noScene: true } } };
    }

    const view = _getViewMode();
    const editingUrl = _getEditingUrl();
    const urlSaysPrefab = /\.prefab$/i.test(editingUrl);

    const top = scene.children || [];
    const hasWrapperNode = top.some((c: any) => c.name === 'should_hide_in_hierarchy');

    // Primary signal: the scene view's Vue mode flag. Secondary: editing URL /
    // legacy wrapper node — used only when the view model is unavailable.
    const inPrefabMode = view.mode
        ? view.mode === 'prefab'
        : (view.isInEditMode === true || urlSaysPrefab || hasWrapperNode);
    const rootNode = inPrefabMode ? _findPrefabEditRoot(scene) : null;

    let rootInfo: any = null;
    if (rootNode) {
        let prefabAssetUuid = '';
        try {
            const asset = rootNode._prefab && rootNode._prefab.asset;
            prefabAssetUuid = (asset && (asset._uuid || asset.uuid)) || '';
        } catch (_) { /* ignore */ }
        rootInfo = {
            uuid: rootNode.uuid,
            name: rootNode.name,
            path: getNodePath(rootNode),
            childCount: rootNode.childrenCount,
            prefabAssetUuid,
        };
    }

    return {
        success: true,
        data: {
            inPrefabMode,
            editingUrl,
            root: rootInfo,
            signals: { viewMode: view.mode, isInEditMode: view.isInEditMode, urlSaysPrefab, hasWrapperNode, topLevelCount: top.length },
        },
    };
}

/**
 * Serialize the prefab root of the current edit-mode scene back to prefab
 * JSON. Unlike _createPrefab this does NOT clone or reset PrefabInfo, so
 * existing fileIds survive — critical when overwriting the original asset
 * (instances in other scenes reference nodes by fileId).
 */
function _prefabEditSerialize(args: any) {
    const scene = cc.director.getScene();
    if (!scene) return { success: false, error: 'No active scene' };

    let root = args.root ? resolveNode(args.root) : null;
    if (!root) root = _findPrefabEditRoot(scene);
    if (!root) {
        return { success: false, error: 'Cannot locate prefab root — editor does not appear to be in prefab edit mode.' };
    }

    const _Editor = (globalThis as any).Editor;
    if (!_Editor || typeof _Editor.serialize !== 'function') {
        return { success: false, error: 'Editor.serialize not available in scene process' };
    }

    try {
        const prefab = new cc.Prefab();
        prefab.data = root;
        const serialized = _Editor.serialize(prefab);
        return {
            success: true,
            data: { serialized, root: { uuid: root.uuid, name: root.name } },
        };
    } catch (err: any) {
        return { success: false, error: `Failed to serialize prefab root: ${err.message}` };
    }
}

/**
 * Query prefab-instance linkage of a node: walk to the instance root and
 * report the linked prefab asset uuid. Used by apply/revert.
 */
function _prefabInstanceInfo(args: any) {
    const id = args.node || args.identifier;
    const node = resolveNode(id);
    if (!node) return { success: false, error: `Node not found: ${id}` };

    // Instance root: _prefab.root of the nearest linked ancestor (2.x keeps a
    // PrefabInfo on every node of an instance, all pointing at the root).
    let root: any = null;
    let cur: any = node;
    while (cur && cur instanceof cc.Node) {
        if (cur._prefab) {
            root = cur._prefab.root || cur;
            break;
        }
        cur = cur.parent;
    }

    if (!root || !root._prefab) {
        return {
            success: true,
            data: { isPrefabInstance: false, node: { uuid: node.uuid, name: node.name, path: getNodePath(node) } },
        };
    }

    let prefabAssetUuid = '';
    try {
        const asset = root._prefab.asset;
        prefabAssetUuid = (asset && (asset._uuid || asset.uuid)) || '';
    } catch (_) { /* ignore */ }

    return {
        success: true,
        data: {
            isPrefabInstance: true,
            rootUuid: root.uuid,
            rootName: root.name,
            rootPath: getNodePath(root),
            prefabAssetUuid,
        },
    };
}

function _unlinkPrefab(args: any) {
    const id = args.node || args.identifier;
    const node = resolveNode(id);
    if (!node) return { success: false, error: `Node not found: ${id}` };

    // Clear PrefabInfo from the ENTIRE subtree, not just the root. CC 2.x stores
    // a _prefab (PrefabInfo) on every node of a prefab instance. Clearing only
    // the root leaves children linked, so the editor later dereferences a
    // half-broken PrefabInfo and crashes ("Cannot read property 'asset' of null"
    // on selection, "'sync' of null" on scene switch), leaving it unusable.
    let cleared = 0;
    const stack: any[] = [node];
    while (stack.length) {
        const n = stack.pop();
        if (n._prefab) { n._prefab = null; cleared++; }
        const children = n.children || [];
        for (let i = 0; i < children.length; i++) stack.push(children[i]);
    }

    _markNodeDirty(node);
    return { success: true, data: { uuid: node.uuid, name: node.name, unlinked: true, clearedNodes: cleared } };
}

// ────────────────────── Internal utilities ──────────────────────

/**
 * Safely add a component to a node in Cocos Creator 2.x.
 * Tries multiple resolution strategies:
 * 1. Resolve "cc.X" to the actual cc.X class reference
 * 2. Resolve "sp.X" to the actual sp.X class reference
 * 3. Try cc.js.getClassByName
 * 4. Fallback to string-based addComponent
 */
function _safeAddComponent(node: any, typeName: string, onError?: (msg: string) => void): any {
    // Map of common component short names to class references
    const g = typeof globalThis !== 'undefined' ? globalThis : (typeof window !== 'undefined' ? window : {}) as any;
    const ccNs = g.cc || cc;
    const spNs = g.sp;

    // Strategy 1: Direct class reference from cc/sp namespace
    let cls: any = null;
    if (typeName.startsWith('cc.')) {
        const shortName = typeName.slice(3);
        cls = ccNs[shortName];
    } else if (typeName.startsWith('sp.')) {
        const shortName = typeName.slice(3);
        if (spNs) cls = spNs[shortName];
    } else {
        // Try cc namespace first, then sp
        cls = ccNs[typeName];
        if (!cls && spNs) cls = spNs[typeName];
    }

    let lastErr = '';
    if (cls) {
        try {
            const comp = node.addComponent(cls);
            if (comp) return comp;
        } catch (e: any) {
            lastErr = e.message || String(e);
        }
    }

    // Strategy 2: cc.js.getClassByName
    try {
        cls = cc.js.getClassByName(typeName);
        if (cls) {
            const comp = node.addComponent(cls);
            if (comp) return comp;
        }
    } catch (e: any) { lastErr = e.message || String(e); }

    // Strategy 3: Try without prefix
    if (typeName.startsWith('cc.') || typeName.startsWith('sp.')) {
        try {
            cls = cc.js.getClassByName(typeName.slice(3));
            if (cls) {
                const comp = node.addComponent(cls);
                if (comp) return comp;
            }
        } catch (e: any) { lastErr = e.message || String(e); }
    }

    // Strategy 4: Fallback to string (may work for user scripts)
    try {
        return node.addComponent(typeName);
    } catch (e: any) {
        lastErr = e.message || String(e);
        if (onError) onError(lastErr);
        return null;
    }
    if (onError && lastErr) onError(lastErr);
}

/** Find a component on a node by class name string. */
function _findComponent(node: any, typeName: string): any {
    const g = typeof globalThis !== 'undefined' ? globalThis : (typeof window !== 'undefined' ? window : {}) as any;
    const ccNs = g.cc || cc;
    const spNs = g.sp;

    // Strategy 1: resolve class reference and use getComponent(class)
    let cls: any = null;
    if (typeName.startsWith('cc.')) cls = ccNs[typeName.slice(3)];
    else if (typeName.startsWith('sp.') && spNs) cls = spNs[typeName.slice(3)];
    else cls = ccNs[typeName];

    if (cls) {
        const comp = node.getComponent(cls);
        if (comp) return comp;
    }

    // Strategy 2: string-based getComponent
    try {
        const comp = node.getComponent(typeName);
        if (comp) return comp;
    } catch (e) {}

    // Strategy 3: match by class name from all components
    const comps = node.getComponents(cc.Component);
    for (const c of comps) {
        const className = cc.js.getClassName(c);
        if (className === typeName || className === `cc.${typeName}` || className === typeName.replace('cc.', '')) return c;
    }
    return null;
}

/** Serialize a cc value to JSON-safe form. */
function _serializeValue(val: any): any {
    if (val == null) return null;
    if ((cc as any).Asset && val instanceof (cc as any).Asset) return {uuid:val._uuid || val.uuid, name:val.name, __type__:cc.js.getClassName(val)};
    if (typeof val === 'number' || typeof val === 'string' || typeof val === 'boolean') return val;

    // cc.Color
    if (val instanceof cc.Color) {
        return { r: val.r, g: val.g, b: val.b, a: val.a, __type__: 'Color' };
    }
    // cc.Vec2
    if (val instanceof cc.Vec2) {
        return { x: val.x, y: val.y, __type__: 'Vec2' };
    }
    // cc.Size
    if (val instanceof cc.Size) {
        return { width: val.width, height: val.height, __type__: 'Size' };
    }
    // cc.Rect
    if (val instanceof cc.Rect) {
        return { x: val.x, y: val.y, width: val.width, height: val.height, __type__: 'Rect' };
    }
    // cc.Node reference — return uuid only
    if (val instanceof cc.Node) {
        return { uuid: val.uuid, name: val.name, __type__: 'Node' };
    }
    // Generic object — attempt shallow clone
    if (typeof val === 'object') {
        if (val.uuid) return { uuid: val.uuid, __type__: 'Asset' };
        try {
            return JSON.parse(JSON.stringify(val));
        } catch (_) {
            return String(val);
        }
    }
    return String(val);
}

/** Deserialize a JSON value back to a cc type, using the existing property value for type hints. */
function _deserializeValue(val: any, existingVal: any): any {
    if (val == null) return val;

    // Explicit __type__ hint
    if (val.__type__) {
        switch (val.__type__) {
            case 'Color': return new cc.Color(val.r, val.g, val.b, val.a);
            case 'Vec2': return new cc.Vec2(val.x, val.y);
            case 'Size': return new cc.Size(val.width, val.height);
            case 'Rect': return new cc.Rect(val.x, val.y, val.width, val.height);
        }
    }

    // Infer from existing value type
    if (existingVal instanceof cc.Color && typeof val === 'object') {
        return new cc.Color(val.r ?? 255, val.g ?? 255, val.b ?? 255, val.a ?? 255);
    }
    if (existingVal instanceof cc.Vec2 && typeof val === 'object') {
        return new cc.Vec2(val.x ?? 0, val.y ?? 0);
    }
    if (existingVal instanceof cc.Size && typeof val === 'object') {
        return new cc.Size(val.width ?? 0, val.height ?? 0);
    }

    // Node reference: if existingVal is a cc.Node, resolve string as node path/UUID
    if (existingVal instanceof cc.Node && typeof val === 'string') {
        const resolved = resolveNode(val);
        if (resolved) return resolved;
    }

    // Component reference: if existingVal is a cc.Component, resolve string as node path and get same component type
    if (existingVal instanceof cc.Component && typeof val === 'string') {
        const resolved = resolveNode(val);
        if (resolved) {
            const compType = (existingVal as any).constructor;
            const comp = resolved.getComponent(compType);
            if (comp) return comp;
            // Do NOT return the node — storing a cc.Node where a cc.Component is expected
            // causes serialization issues (component ref becomes invalid on save)
        }
    }

    return val;
}

/**
 * Get the property type info from a Cocos 2.x component's class metadata.
 * Returns the `type` or `ctor` field from the property definition if available.
 * In Cocos 2.x, property metadata is stored on constructor.__attrs__ with keys like "propName$_$type".
 */
function _getPropertyTypeInfo(comp: any, propName: string): { type?: any; isArray?: boolean } | null {
    const ctor = comp.constructor;
    if (!ctor) return null;

    // Try cc.Class.attr (official API)
    if ((cc as any).Class && (cc as any).Class.attr) {
        const attrs = (cc as any).Class.attr(ctor, propName);
        if (attrs) {
            return { type: attrs.ctor || attrs.type, isArray: attrs.type === 'Array' || attrs.type === Array };
        }
    }

    // Fallback: read __attrs__ directly
    const allAttrs = ctor.__attrs__;
    if (!allAttrs) return null;

    const typeKey = propName + '$_$type';
    const ctorKey = propName + '$_$ctor';
    const type = allAttrs[ctorKey] || allAttrs[typeKey] || null;
    if (!type) return null;

    return { type, isArray: allAttrs[typeKey] === 'Array' || allAttrs[typeKey] === Array };
}

/**
 * Check if a type constructor is a cc.Asset subclass.
 */
function _isAssetType(typeCtor: any): boolean {
    if (!typeCtor) return false;
    const Asset = (cc as any).Asset;
    if (!Asset) return false;
    return typeCtor === Asset || typeCtor.prototype instanceof Asset;
}

/**
 * Check if a type constructor is cc.Node.
 */
function _isNodeType(typeCtor: any): boolean {
    return typeCtor === cc.Node;
}

/**
 * Check if a type constructor is a cc.Component subclass.
 */
function _isComponentType(typeCtor: any): boolean {
    if (!typeCtor) return false;
    return typeCtor === cc.Component || typeCtor.prototype instanceof cc.Component;
}

/**
 * Resolve a property value using type metadata from the component's class definition.
 * This handles custom script properties (node refs, asset refs, arrays) that aren't
 * in the hardcoded ASSET_PROPERTIES or NODE_REF_PROPS lists.
 *
 * Returns { handled: true, value: ... } if resolved, or { handled: false } if not.
 */
async function _resolvePropertyByType(comp: any, propName: string, val: any): Promise<{ handled: boolean; value?: any; error?: string }> {
    const typeInfo = _getPropertyTypeInfo(comp, propName);
    const existingVal = comp[propName];

    // --- Array properties ---
    if (Array.isArray(val) && (Array.isArray(existingVal) || (typeInfo && typeInfo.isArray))) {
        const elementType = typeInfo?.type;
        const resolvedArray: any[] = [];

        for (const item of val) {
            if (typeof item === 'string' && elementType) {
                if (_isNodeType(elementType)) {
                    const node = resolveNode(item);
                    if (node) { resolvedArray.push(node); continue; }
                } else if (_isComponentType(elementType)) {
                    const node = resolveNode(item);
                    if (node) {
                        const c = node.getComponent(elementType);
                        if (c) { resolvedArray.push(c); continue; }
                    }
                } else if (_isAssetType(elementType)) {
                    try {
                        const asset = await _loadAssetProperty(item, elementType);
                        if (asset) { resolvedArray.push(asset); continue; }
                    } catch (_) { /* fall through */ }
                }
            }
            // Also check existing array element types as fallback
            if (typeof item === 'string' && existingVal && existingVal.length > 0) {
                const sample = existingVal[0];
                if (sample instanceof cc.Node) {
                    const node = resolveNode(item);
                    if (node) { resolvedArray.push(node); continue; }
                } else if (sample instanceof cc.Component) {
                    const node = resolveNode(item);
                    if (node) {
                        const c = node.getComponent((sample as any).constructor);
                        if (c) { resolvedArray.push(c); continue; }
                    }
                }
            }
            resolvedArray.push(item);
        }
        return { handled: true, value: resolvedArray };
    }

    // --- Scalar properties with type metadata ---
    if (typeof val === 'string' && typeInfo?.type) {
        if (_isNodeType(typeInfo.type)) {
            const node = resolveNode(val);
            if (node) return { handled: true, value: node };
            return { handled: true, value: null, error: `Node not found: ${val}` };
        }
        if (_isComponentType(typeInfo.type)) {
            const node = resolveNode(val);
            if (node) {
                const c = node.getComponent(typeInfo.type);
                if (c) return { handled: true, value: c };
                return { handled: true, value: null, error: `Component ${cc.js.getClassName(typeInfo.type)} not found on node "${val}"` };
            }
            return { handled: true, value: null, error: `Node not found: ${val}` };
        }
        if (_isAssetType(typeInfo.type)) {
            try {
                const asset = await _loadAssetProperty(val, typeInfo.type);
                return { handled: true, value: asset };
            } catch (e: any) {
                return { handled: true, value: null, error: e.message };
            }
        }
    }

    // --- Scalar properties: infer from existing value (no type metadata) ---
    if (typeof val === 'string' && existingVal) {
        if (existingVal instanceof cc.Node) {
            const node = resolveNode(val);
            if (node) return { handled: true, value: node };
        }
        if (existingVal instanceof cc.Component) {
            const node = resolveNode(val);
            if (node) {
                const c = node.getComponent((existingVal as any).constructor);
                if (c) return { handled: true, value: c };
            }
        }
        if ((cc as any).Asset && existingVal instanceof (cc as any).Asset) {
            try {
                const asset = await _loadAssetProperty(val, (existingVal as any).constructor);
                return { handled: true, value: asset };
            } catch (e: any) {
                return { handled: true, value: null, error: e.message };
            }
        }
    }

    return { handled: false };
}

// === Animation Operations ===

function _animationQueryClips(args: any) {
    const node = resolveNode(args.node);
    if (!node) return { success: false, error: `Node not found: ${args.node}` };
    const anim = node.getComponent(cc.Animation);
    if (!anim) return { success: false, error: `No cc.Animation component on node "${args.node}"` };
    const clips = anim.getClips().map((clip: any) => ({
        name: clip.name,
        uuid: clip._uuid || '',
        duration: clip.duration,
        sample: clip.sample,
        speed: clip.speed,
        wrapMode: clip.wrapMode,
    }));
    return { success: true, data: { clips, count: clips.length }, message: `Found ${clips.length} animation clip(s).` };
}

function _animationQueryClipInfo(args: any) {
    const node = resolveNode(args.node);
    if (!node) return { success: false, error: `Node not found: ${args.node}` };
    const anim = node.getComponent(cc.Animation);
    if (!anim) return { success: false, error: `No cc.Animation component on node "${args.node}"` };
    const clip = anim.getClips().find((c: any) => c.name === args.clipName);
    if (!clip) return { success: false, error: `Clip "${args.clipName}" not found on node` };
    return {
        success: true,
        data: {
            name: clip.name, uuid: clip._uuid || '', duration: clip.duration,
            sample: clip.sample, speed: clip.speed, wrapMode: clip.wrapMode,
            curveData: clip.curveData,
            events: clip.events,
        },
    };
}

function _animationQueryState(args: any) {
    const node = resolveNode(args.node);
    if (!node) return { success: false, error: `Node not found: ${args.node}` };
    const anim = node.getComponent(cc.Animation);
    if (!anim) return { success: false, error: `No cc.Animation component on node "${args.node}"` };
    const currentClip = anim.currentClip;
    const state = currentClip && anim.getAnimationState(currentClip.name);
    return {
        success: true,
        data: {
            playing: !!state?.isPlaying && !state?.isPaused && !anim._animator?.isPaused,
            paused: !!(state?.isPaused || anim._animator?.isPaused),
            currentClip: currentClip ? currentClip.name : null,
            defaultClip: anim.defaultClip ? anim.defaultClip.name : null,
            playOnLoad: anim.playOnLoad,
        },
    };
}

function _animationPlay(args: any) {
    const node = resolveNode(args.node);
    if (!node) return { success: false, error: `Node not found: ${args.node}` };
    const anim = node.getComponent(cc.Animation);
    if (!anim) return { success: false, error: `No cc.Animation component on node "${args.node}"` };
    const name = args.clipName || anim.defaultClip?.name;
    if (!name || !anim.getClips().some((clip:any)=>clip?.name===name)) {
        return {success:false,error:'The requested clip is not attached to this node'};
    }
    if (!anim.play(name)) return {success:false,error:'The animation did not start'};
    return { success: true, message: `Animation playing${args.clipName ? ': ' + args.clipName : ''}.` };
}

function _animationPause(args: any) {
    const node = resolveNode(args.node);
    if (!node) return { success: false, error: `Node not found: ${args.node}` };
    const anim = node.getComponent(cc.Animation);
    if (!anim) return { success: false, error: `No cc.Animation on node` };
    anim.pause();
    return { success: true, message: 'Animation paused.' };
}

function _animationResume(args: any) {
    const node = resolveNode(args.node);
    if (!node) return { success: false, error: `Node not found: ${args.node}` };
    const anim = node.getComponent(cc.Animation);
    if (!anim) return { success: false, error: `No cc.Animation on node` };
    anim.resume();
    return { success: true, message: 'Animation resumed.' };
}

function _animationStop(args: any) {
    const node = resolveNode(args.node);
    if (!node) return { success: false, error: `Node not found: ${args.node}` };
    const anim = node.getComponent(cc.Animation);
    if (!anim) return { success: false, error: `No cc.Animation on node` };
    anim.stop();
    return { success: true, message: 'Animation stopped.' };
}

// === Spine Operations ===

function _spineInfo(args: any) {
    const node = resolveNode(args.node);
    if (!node) return { success: false, error: `Node not found: ${args.node}` };
    const spine = node.getComponent('sp.Skeleton');
    if (!spine) return { success: false, error: `No sp.Skeleton on node "${args.node}"` };
    const skeletonData = spine.skeletonData;
    let animations: string[] = [];
    let skins: string[] = [];
    if (skeletonData && skeletonData.getAnimsEnum) {
        const animEnum = skeletonData.getAnimsEnum();
        animations = Object.keys(animEnum).filter((k: string) => k !== '<None>' && animEnum[k] !== 0);
    }
    if (skeletonData && skeletonData.getSkinsEnum) {
        const skinEnum = skeletonData.getSkinsEnum();
        skins = Object.keys(skinEnum).filter((k: string) => k !== '<None>');
    }
    return {
        success: true,
        data: {
            node: args.node, nodeUuid: node.uuid,
            defaultAnimation: spine.defaultAnimation || '',
            defaultSkin: spine.defaultSkin || '',
            loop: spine.loop, timeScale: spine.timeScale,
            premultipliedAlpha: spine.premultipliedAlpha,
            animations, skins,
        },
        message: `Spine info: ${animations.length} animations, ${skins.length} skins`,
    };
}

function _spineListAnimations(args: any) {
    const node = resolveNode(args.node);
    if (!node) return { success: false, error: `Node not found: ${args.node}` };
    const spine = node.getComponent('sp.Skeleton');
    if (!spine) return { success: false, error: `No sp.Skeleton on node` };
    let animations: string[] = [];
    if (spine.skeletonData && spine.skeletonData.getAnimsEnum) {
        const animEnum = spine.skeletonData.getAnimsEnum();
        animations = Object.keys(animEnum).filter((k: string) => k !== '<None>' && animEnum[k] !== 0);
    }
    return { success: true, data: { animations, current: spine.defaultAnimation || '' } };
}

function _spineListSkins(args: any) {
    const node = resolveNode(args.node);
    if (!node) return { success: false, error: `Node not found: ${args.node}` };
    const spine = node.getComponent('sp.Skeleton');
    if (!spine) return { success: false, error: `No sp.Skeleton on node` };
    let skins: string[] = [];
    if (spine.skeletonData && spine.skeletonData.getSkinsEnum) {
        const skinEnum = spine.skeletonData.getSkinsEnum();
        skins = Object.keys(skinEnum).filter((k: string) => k !== '<None>');
    }
    return { success: true, data: { skins, current: spine.defaultSkin || '' } };
}

function _spineSetAnimation(args: any) {
    const node = resolveNode(args.node);
    if (!node) return { success: false, error: `Node not found: ${args.node}` };
    const spine = node.getComponent('sp.Skeleton');
    if (!spine) return { success: false, error: `No sp.Skeleton on node` };
    if (!_spineListAnimations(args).data?.animations.includes(args.animation)) return {success:false,error:'Animation not found'};
    spine.defaultAnimation = args.animation;
    spine.setAnimation(0, args.animation, spine.loop);
    return { success: true, message: `Animation set to "${args.animation}"` };
}

function _spineSetSkin(args: any) {
    const node = resolveNode(args.node);
    if (!node) return { success: false, error: `Node not found: ${args.node}` };
    const spine = node.getComponent('sp.Skeleton');
    if (!spine) return { success: false, error: `No sp.Skeleton on node` };
    if (!_spineListSkins(args).data?.skins.includes(args.skin)) return {success:false,error:'Skin not found'};
    spine.defaultSkin = args.skin;
    spine.setSkin(args.skin);
    return { success: true, message: `Skin set to "${args.skin}"` };
}

function _spineSetProperty(args: any) {
    const node = resolveNode(args.node);
    if (!node) return { success: false, error: `Node not found: ${args.node}` };
    const spine = node.getComponent('sp.Skeleton');
    if (!spine) return { success: false, error: `No sp.Skeleton on node` };
    const prop = args.property;
    if (['loop','timeScale','premultipliedAlpha','defaultCacheMode','useTint','debugSlots','debugBones'].includes(prop) && prop in spine) {
        if (typeof spine[prop] === 'boolean') {
            if (![true,false,'true','false'].includes(args.value)) return {success:false,error:'Expected a boolean'};
            args.value = args.value === true || args.value === 'true';
        } else if (typeof spine[prop] === 'number') {
            args.value=Number(args.value);
            if (!Number.isFinite(args.value)) return {success:false,error:'Expected a number'};
        }
        (spine as any)[prop] = args.value;
        return { success: true, message: `Property "${prop}" set to ${JSON.stringify(args.value)}` };
    }
    return { success: false, error: `Unknown spine property: ${prop}` };
}

// === Label Operations ===

function _findTextComponent(node: any): { comp: any; type: string } | null {
    const label = node.getComponent(cc.Label);
    if (label) return { comp: label, type: 'cc.Label' };
    const richText = node.getComponent(cc.RichText);
    if (richText) return { comp: richText, type: 'cc.RichText' };
    const editBox = node.getComponent(cc.EditBox);
    if (editBox) return { comp: editBox, type: 'cc.EditBox' };
    return null;
}

const ALIGN_H: Record<string, number> = { LEFT: 0, CENTER: 1, RIGHT: 2, left: 0, center: 1, right: 2 };
const ALIGN_V: Record<string, number> = { TOP: 0, CENTER: 1, BOTTOM: 2, top: 0, center: 1, bottom: 2 };
const OVERFLOW_MAP: Record<string, number> = { NONE: 0, CLAMP: 1, SHRINK: 2, RESIZE_HEIGHT: 3, none: 0, clamp: 1, shrink: 2, resize_height: 3 };

function _labelInfo(args: any) {
    const node = resolveNode(args.node);
    if (!node) return { success: false, error: `Node not found: ${args.node}` };
    const tc = _findTextComponent(node);
    if (!tc) return { success: false, error: `No text component on node "${args.node}"` };
    const { comp, type } = tc;
    const data: any = { node: args.node, nodeUuid: node.uuid, componentType: type, text: comp.string || '' };
    if (type === 'cc.Label') {
        Object.assign(data, {
            fontSize: comp.fontSize, lineHeight: comp.lineHeight,
            horizontalAlign: comp.horizontalAlign, verticalAlign: comp.verticalAlign,
            overflow: comp.overflow, enableWrapText: comp.enableWrapText,
            useSystemFont: comp.useSystemFont, fontFamily: comp.fontFamily, font: comp.font?._uuid || null,
            color: node.color ? { r: node.color.r, g: node.color.g, b: node.color.b } : null,
        });
    }
    return { success: true, data };
}

function _labelList() {
    const scene = cc.director.getScene();
    if (!scene) return { success: false, error: 'No active scene' };
    const results: any[] = [];
    const stack: any[] = [...scene.children];
    while (stack.length) {
        const node = stack.pop();
        const tc = _findTextComponent(node);
        if (tc) {
            results.push({
                name: node.name, uuid: node.uuid, type: tc.type,
                text: tc.comp.string || '', fontSize: tc.comp.fontSize,
            });
        }
        for (let i = node.childrenCount - 1; i >= 0; i--) stack.push(node.children[i]);
    }
    return { success: true, data: { labels: results }, message: `Found ${results.length} text node(s).` };
}

function _labelSetText(args: any) {
    const node = resolveNode(args.node);
    if (!node) return { success: false, error: `Node not found: ${args.node}` };
    const tc = _findTextComponent(node);
    if (!tc) return { success: false, error: `No text component on node` };
    tc.comp.string = args.text;
    return { success: true, message: `Text set.` };
}

async function _fontAsset(args: any) {
    if (!args.font) return null;
    if (args.useSystemFont === true) throw new Error('Choose a font asset or a system font');
    const font = await _loadAssetProperty(args.font, cc.Font);
    if (!(font instanceof cc.Font)) throw new Error('Expected a font asset');
    return font;
}

function _applyFont(node: any, label: any, args: any, font: any) {
    _recordNodeBeforeChange(node);
    if (font) {
        label.useSystemFont = false;
        label.font = font;
    } else {
        if (args.useSystemFont !== undefined) label.useSystemFont = !!args.useSystemFont;
        if (args.fontFamily) label.fontFamily = args.fontFamily;
    }
    _markNodeDirty(node);
}

async function _labelSetFont(args: any) {
    const node = resolveNode(args.node);
    if (!node) return { success: false, error: `Node not found: ${args.node}` };
    const label = node.getComponent(cc.Label);
    if (!label) return { success: false, error: `No cc.Label on node` };
    _applyFont(node, label, args, await _fontAsset(args));
    return { success: true, message: 'Font settings updated.' };
}

function _labelSetStyle(args: any) {
    const node = resolveNode(args.node);
    if (!node) return { success: false, error: `Node not found: ${args.node}` };
    const label = node.getComponent(cc.Label);
    if (!label) return { success: false, error: `No cc.Label on node` };
    const changes: string[] = [];
    if (args.fontSize !== undefined) { label.fontSize = args.fontSize; changes.push('fontSize'); }
    if (args.lineHeight !== undefined) { label.lineHeight = args.lineHeight; changes.push('lineHeight'); }
    if (args.horizontalAlign !== undefined) {
        label.horizontalAlign = typeof args.horizontalAlign === 'string' ? (ALIGN_H[args.horizontalAlign] ?? 0) : args.horizontalAlign;
        changes.push('hAlign');
    }
    if (args.verticalAlign !== undefined) {
        label.verticalAlign = typeof args.verticalAlign === 'string' ? (ALIGN_V[args.verticalAlign] ?? 0) : args.verticalAlign;
        changes.push('vAlign');
    }
    if (args.overflow !== undefined) {
        label.overflow = typeof args.overflow === 'string' ? (OVERFLOW_MAP[args.overflow] ?? 0) : args.overflow;
        changes.push('overflow');
    }
    if (args.enableWrapText !== undefined) { label.enableWrapText = !!args.enableWrapText; changes.push('wrap'); }
    if (args.color) {
        node.color = new cc.Color(args.color.r ?? 255, args.color.g ?? 255, args.color.b ?? 255);
        changes.push('color');
    }
    return { success: true, message: `Style updated: ${changes.join(', ')}` };
}

function _labelSetOutline(args: any) {
    const node = resolveNode(args.node);
    if (!node) return { success: false, error: `Node not found: ${args.node}` };
    let outline = node.getComponent(cc.LabelOutline);
    if (!outline) outline = node.addComponent(cc.LabelOutline);
    if (args.enabled !== undefined) outline.enabled = !!args.enabled;
    else outline.enabled = true;
    if (args.color) outline.color = new cc.Color(args.color.r ?? 0, args.color.g ?? 0, args.color.b ?? 0, args.color.a ?? 255);
    if (args.width !== undefined) outline.width = args.width;
    return { success: true, message: 'Outline updated.' };
}

function _labelSetShadow(args: any) {
    const node = resolveNode(args.node);
    if (!node) return { success: false, error: `Node not found: ${args.node}` };
    let shadow = node.getComponent(cc.LabelShadow);
    if (!shadow) shadow = node.addComponent(cc.LabelShadow);
    if (args.enabled !== undefined) shadow.enabled = !!args.enabled;
    else shadow.enabled = true;
    if (args.color) shadow.color = new cc.Color(args.color.r ?? 0, args.color.g ?? 0, args.color.b ?? 0, args.color.a ?? 255);
    if (args.offset) shadow.offset = new cc.Vec2(args.offset.x ?? 2, args.offset.y ?? 2);
    if (args.blur !== undefined) shadow.blur = args.blur;
    return { success: true, message: 'Shadow updated.' };
}

async function _labelBatchSetFont(args: any) {
    const font = await _fontAsset(args);
    const scene = cc.director.getScene();
    if (!scene) return { success: false, error: 'No active scene' };
    const filter = args.filter ? args.filter.toLowerCase() : null;
    let updated = 0;
    const stack: any[] = [...scene.children];
    while (stack.length) {
        const node = stack.pop();
        const label = node.getComponent(cc.Label);
        if (label && (!filter || node.name.toLowerCase().indexOf(filter) >= 0)) {
            _applyFont(node, label, args, font);
            updated++;
        }
        for (let i = node.childrenCount - 1; i >= 0; i--) stack.push(node.children[i]);
    }
    return { success: true, data: { updated }, message: `Font updated on ${updated} label(s).` };
}

function _labelBatchSetStyle(args: any) {
    const scene = cc.director.getScene();
    if (!scene) return { success: false, error: 'No active scene' };
    const filter = args.filter ? args.filter.toLowerCase() : null;
    let updated = 0;
    const stack: any[] = [...scene.children];
    while (stack.length) {
        const node = stack.pop();
        const label = node.getComponent(cc.Label);
        if (label && (!filter || node.name.toLowerCase().indexOf(filter) >= 0)) {
            if (args.fontSize !== undefined) label.fontSize = args.fontSize;
            if (args.color) node.color = new cc.Color(args.color.r ?? 255, args.color.g ?? 255, args.color.b ?? 255);
            updated++;
        }
        for (let i = node.childrenCount - 1; i >= 0; i--) stack.push(node.children[i]);
    }
    return { success: true, data: { updated }, message: `Style updated on ${updated} label(s).` };
}

// === Composite Operations ===

async function _compositeCreateButton(args: any) {
    const parent = resolveNode(args.parent);
    if (!parent) return { success: false, error: `Parent not found: ${args.parent}` };
    const btnNode = new cc.Node(args.name);
    parent.addChild(btnNode);
    const w = (args.size && args.size.width) || 200;
    const h = (args.size && args.size.height) || 60;
    btnNode.setContentSize(w, h);
    if (args.position) { btnNode.x = args.position.x || 0; btnNode.y = args.position.y || 0; }
    const sprite = btnNode.addComponent(cc.Sprite);
    sprite.type = cc.Sprite.Type.SLICED;
    sprite.sizeMode = cc.Sprite.SizeMode.CUSTOM;
    const btn = btnNode.addComponent(cc.Button);
    if (args.color) btnNode.color = new cc.Color(args.color.r ?? 255, args.color.g ?? 255, args.color.b ?? 255);

    // Resolve transition type
    const TRANSITION_MAP: Record<string, number> = { NONE: 0, COLOR: 1, SPRITE: 2, SCALE: 3 };
    const transitionStr = (args.transition || 'SCALE').toUpperCase();
    btn.transition = TRANSITION_MAP[transitionStr] ?? 3;

    // Load and apply normalSprite — sets the node's cc.Sprite.spriteFrame (visible background)
    const spriteWarnings: string[] = [];
    if (args.normalSprite) {
        try {
            const normalSF = await _loadAssetProperty(args.normalSprite, cc.SpriteFrame);
            sprite.spriteFrame = normalSF;
            // For SPRITE transition, also set the Button component's normalSprite
            if (btn.transition === 2) {
                btn.normalSprite = normalSF;
            }
        } catch (err: any) {
            spriteWarnings.push(`normalSprite "${args.normalSprite}": ${err.message}`);
        }
    }

    // Load and apply pressedSprite — sets cc.Button.pressedSprite for SPRITE transition
    if (args.pressedSprite) {
        try {
            const pressedSF = await _loadAssetProperty(args.pressedSprite, cc.SpriteFrame);
            if (btn.transition === 2) {
                btn.pressedSprite = pressedSF;
            }
        } catch (err: any) {
            spriteWarnings.push(`pressedSprite "${args.pressedSprite}": ${err.message}`);
        }
    }

    // Label child — use NONE overflow + explicit size to ensure text is visible
    const labelNode = new cc.Node('Label');
    btnNode.addChild(labelNode);
    labelNode.setContentSize(w, h);
    const label = labelNode.addComponent(cc.Label);
    label.string = args.text || '';
    label.fontSize = args.fontSize || 28;
    label.horizontalAlign = cc.Label.HorizontalAlign.CENTER;
    label.verticalAlign = cc.Label.VerticalAlign.CENTER;
    label.overflow = cc.Label.Overflow.CLAMP;
    // Force label to re-layout with correct size
    labelNode.setContentSize(w, h);

    const message = spriteWarnings.length > 0
        ? `Button "${args.name}" created (sprite warnings: ${spriteWarnings.join('; ')})`
        : `Button "${args.name}" created.`;
    return {
        success: true,
        data: { button: { uuid: btnNode.uuid, name: args.name }, label: { uuid: labelNode.uuid } },
        message,
        instruction: 'Next: Configure click event with cocos_component(action:"click_event")'
    };
}

function _compositeCreateLabel(args: any) {
    const parent = resolveNode(args.parent);
    if (!parent) return { success: false, error: `Parent not found: ${args.parent}` };
    const node = new cc.Node(args.name);
    parent.addChild(node);
    if (args.size) { node.width = args.size.width; node.height = args.size.height; }
    if (args.position) { node.x = args.position.x || 0; node.y = args.position.y || 0; }
    const label = node.addComponent(cc.Label);
    label.string = args.text || 'Label';
    label.fontSize = args.fontSize || 24;
    label.horizontalAlign = cc.Label.HorizontalAlign.CENTER;
    label.verticalAlign = cc.Label.VerticalAlign.CENTER;
    return { success: true, data: { uuid: node.uuid, name: args.name }, message: `Label "${args.name}" created.` };
}

function _compositeCreateImage(args: any) {
    const parent = resolveNode(args.parent);
    if (!parent) return { success: false, error: `Parent not found: ${args.parent}` };
    const node = new cc.Node(args.name);
    parent.addChild(node);
    // Guard args.size: the batch path (composite_batch_create_image) passes per-item
    // objects that may omit size, which previously crashed ("Cannot read 'width' of undefined").
    node.width = (args.size && args.size.width) || 100;
    node.height = (args.size && args.size.height) || 100;
    if (args.position) { node.x = args.position.x || 0; node.y = args.position.y || 0; }
    const sprite = node.addComponent(cc.Sprite);
    sprite.sizeMode = cc.Sprite.SizeMode.CUSTOM;
    return { success: true, data: { uuid: node.uuid, name: args.name }, message: `Image "${args.name}" created.` };
}

/**
 * Toggle — matches CC 2.x editor "Create > UI > Toggle" output:
 * Toggle (cc.Toggle + cc.Sprite, size:40x40)
 *   └── checkmark (cc.Sprite, same size as parent)
 * Toggle.checkMark → checkmark's cc.Sprite (auto-bound)
 * Toggle.isChecked = true
 * Toggle.transition = 0 (NONE)
 * All Sprite.sizeMode = CUSTOM
 */
async function _compositeCreateToggle(args: any) {
    const parent = resolveNode(args.parent);
    if (!parent) return { success: false, error: `Parent not found: ${args.parent}` };

    _recordNodeBeforeChange(parent);

    const w = (args.size && args.size.width) || 40;
    const h = (args.size && args.size.height) || 40;

    // Root node: Toggle (cc.Toggle + cc.Sprite)
    const toggleNode = new cc.Node(args.name || 'Toggle');
    parent.addChild(toggleNode);
    toggleNode.setContentSize(w, h);
    if (args.position) { toggleNode.x = args.position.x || 0; toggleNode.y = args.position.y || 0; }

    const bgSprite = toggleNode.addComponent(cc.Sprite);
    bgSprite.sizeMode = cc.Sprite.SizeMode.CUSTOM;

    const toggle = toggleNode.addComponent(cc.Toggle);
    toggle.transition = 0; // cc.Button.Transition.NONE

    // Child: checkmark (cc.Sprite, same size as parent — matches editor)
    const checkmarkNode = new cc.Node('checkmark');
    toggleNode.addChild(checkmarkNode);
    checkmarkNode.setContentSize(w, h);
    const checkmarkSprite = checkmarkNode.addComponent(cc.Sprite);
    checkmarkSprite.sizeMode = cc.Sprite.SizeMode.CUSTOM;

    // Bind checkMark reference and set checked state
    toggle.checkMark = checkmarkSprite;
    toggle.isChecked = args.isChecked !== undefined ? args.isChecked : true;

    // Load sprites
    const spriteWarnings: string[] = [];
    if (args.bgSprite) {
        try {
            const sf = await _loadAssetProperty(args.bgSprite, cc.SpriteFrame);
            bgSprite.spriteFrame = sf;
        } catch (err: any) {
            spriteWarnings.push(`bgSprite "${args.bgSprite}": ${err.message}`);
        }
    }
    if (args.checkSprite) {
        try {
            const sf = await _loadAssetProperty(args.checkSprite, cc.SpriteFrame);
            checkmarkSprite.spriteFrame = sf;
        } catch (err: any) {
            spriteWarnings.push(`checkSprite "${args.checkSprite}": ${err.message}`);
        }
    }

    _markNodeDirty(toggleNode);
    _markNodeDirty(parent);

    const message = spriteWarnings.length > 0
        ? `Toggle "${args.name}" created (sprite warnings: ${spriteWarnings.join('; ')})`
        : `Toggle "${args.name}" created.`;
    return {
        success: true,
        data: {
            toggle: { uuid: toggleNode.uuid, name: toggleNode.name, path: _getNodePath(toggleNode) },
            child: { uuid: checkmarkNode.uuid },
            childUuids: { checkmark: checkmarkNode.uuid },
        },
        message,
    };
}

/**
 * Slider — matches CC 2.x editor "Create > UI > Slider" output:
 * Slider (cc.Slider + cc.Sprite[track], size:300x20)
 *   └── Handle (cc.Sprite + cc.Button, size:30x30)
 * Slider.handle → Handle's cc.Button (auto-bound)
 * Slider.direction = 0 (Horizontal)
 * Slider.progress = 0.5
 * All Sprite.sizeMode = CUSTOM
 */
async function _compositeCreateSlider(args: any) {
    const parent = resolveNode(args.parent);
    if (!parent) return { success: false, error: `Parent not found: ${args.parent}` };

    _recordNodeBeforeChange(parent);

    const w = (args.size && args.size.width) || 300;
    const h = (args.size && args.size.height) || 20;

    // Root node: Slider (cc.Slider + cc.Sprite as track)
    const sliderNode = new cc.Node(args.name || 'Slider');
    parent.addChild(sliderNode);
    sliderNode.setContentSize(w, h);
    if (args.position) { sliderNode.x = args.position.x || 0; sliderNode.y = args.position.y || 0; }

    const trackSprite = sliderNode.addComponent(cc.Sprite);
    trackSprite.sizeMode = cc.Sprite.SizeMode.CUSTOM;

    const slider = sliderNode.addComponent(cc.Slider);

    // Child: Handle (cc.Sprite + cc.Button, size:30x30)
    const handleNode = new cc.Node('Handle');
    sliderNode.addChild(handleNode);
    handleNode.setContentSize(30, 30);
    const handleSprite = handleNode.addComponent(cc.Sprite);
    handleSprite.sizeMode = cc.Sprite.SizeMode.CUSTOM;
    const handleButton = handleNode.addComponent(cc.Button);

    // Bind handle and set properties
    slider.handle = handleButton;
    slider.direction = (typeof args.direction === 'number') ? args.direction : 0; // 0 = Horizontal
    slider.progress = (args.progress !== undefined) ? args.progress : 0.5;

    // Load sprites
    const spriteWarnings: string[] = [];
    if (args.trackSprite) {
        try {
            const sf = await _loadAssetProperty(args.trackSprite, cc.SpriteFrame);
            trackSprite.spriteFrame = sf;
        } catch (err: any) {
            spriteWarnings.push(`trackSprite "${args.trackSprite}": ${err.message}`);
        }
    }
    if (args.handleSprite) {
        try {
            const sf = await _loadAssetProperty(args.handleSprite, cc.SpriteFrame);
            handleSprite.spriteFrame = sf;
        } catch (err: any) {
            spriteWarnings.push(`handleSprite "${args.handleSprite}": ${err.message}`);
        }
    }

    _markNodeDirty(sliderNode);
    _markNodeDirty(parent);

    const message = spriteWarnings.length > 0
        ? `Slider "${args.name}" created (sprite warnings: ${spriteWarnings.join('; ')})`
        : `Slider "${args.name}" created.`;
    return {
        success: true,
        data: {
            slider: { uuid: sliderNode.uuid, name: sliderNode.name, path: _getNodePath(sliderNode) },
            child: { uuid: handleNode.uuid },
            childUuids: { Handle: handleNode.uuid },
        },
        message,
    };
}

/**
 * ProgressBar — matches CC 2.x editor "Create > UI > ProgressBar" output:
 * ProgressBar (cc.ProgressBar + cc.Sprite[bg], size:300x20)
 *   └── Bar (cc.Sprite[fill], same size, anchor:(0, 0.5))
 * ProgressBar.barSprite → Bar's cc.Sprite (auto-bound)
 * ProgressBar.totalLength = parent.width
 * ProgressBar.progress = 0.5
 * ProgressBar.mode = 0 (HORIZONTAL)
 * All Sprite.sizeMode = CUSTOM
 */
async function _compositeCreateProgressBar(args: any) {
    const parent = resolveNode(args.parent);
    if (!parent) return { success: false, error: `Parent not found: ${args.parent}` };

    _recordNodeBeforeChange(parent);

    const w = (args.size && args.size.width) || 300;
    const h = (args.size && args.size.height) || 20;

    // Root node: ProgressBar (cc.ProgressBar + cc.Sprite as bg)
    const pbNode = new cc.Node(args.name || 'ProgressBar');
    parent.addChild(pbNode);
    pbNode.setContentSize(w, h);
    if (args.position) { pbNode.x = args.position.x || 0; pbNode.y = args.position.y || 0; }

    const bgSprite = pbNode.addComponent(cc.Sprite);
    bgSprite.sizeMode = cc.Sprite.SizeMode.CUSTOM;

    // Child: Bar (cc.Sprite as fill, same size, anchor:(0, 0.5))
    // Created BEFORE adding ProgressBar so binding works on init
    const barNode = new cc.Node('Bar');
    pbNode.addChild(barNode);
    barNode.setContentSize(w, h);
    barNode.anchorX = 0;
    barNode.anchorY = 0.5;
    const barSprite = barNode.addComponent(cc.Sprite);
    barSprite.sizeMode = cc.Sprite.SizeMode.CUSTOM;

    // Now add ProgressBar component and bind
    const progressBar = pbNode.addComponent(cc.ProgressBar);
    progressBar.barSprite = barSprite;
    progressBar.totalLength = w;
    progressBar.mode = (typeof args.mode === 'number') ? args.mode : 0; // 0 = HORIZONTAL
    progressBar.progress = (args.progress !== undefined) ? args.progress : 0.5;

    // Load sprites
    const spriteWarnings: string[] = [];
    if (args.bgSprite) {
        try {
            const sf = await _loadAssetProperty(args.bgSprite, cc.SpriteFrame);
            bgSprite.spriteFrame = sf;
        } catch (err: any) {
            spriteWarnings.push(`bgSprite "${args.bgSprite}": ${err.message}`);
        }
    }
    if (args.fillSprite) {
        try {
            const sf = await _loadAssetProperty(args.fillSprite, cc.SpriteFrame);
            barSprite.spriteFrame = sf;
        } catch (err: any) {
            spriteWarnings.push(`fillSprite "${args.fillSprite}": ${err.message}`);
        }
    }

    _markNodeDirty(pbNode);
    _markNodeDirty(parent);

    const message = spriteWarnings.length > 0
        ? `ProgressBar "${args.name}" created (sprite warnings: ${spriteWarnings.join('; ')})`
        : `ProgressBar "${args.name}" created.`;
    return {
        success: true,
        data: {
            progressbar: { uuid: pbNode.uuid, name: pbNode.name, path: _getNodePath(pbNode) },
            child: { uuid: barNode.uuid },
            childUuids: { Bar: barNode.uuid },
        },
        message,
    };
}

/**
 * EditBox — matches CC 2.x editor "Create > UI > EditBox" output:
 * EditBox (cc.EditBox + cc.Sprite[bg], size:300x50)
 *   ├── PLACEHOLDER_LABEL (cc.Label, size matches parent minus padding, anchor:(0,1))
 *   └── TEXT_LABEL (cc.Label, size matches parent minus padding, anchor:(0,1), initially inactive)
 * EditBox.textLabel → TEXT_LABEL's cc.Label
 * EditBox.placeholderLabel → PLACEHOLDER_LABEL's cc.Label
 * EditBox.placeholder = 'Enter text...'
 * EditBox.maxLength = -1
 * All child labels: overflow = CLAMP, verticalAlign = CENTER
 *
 * Key: after addComponent(cc.EditBox), CC 2.x auto-creates PLACEHOLDER_LABEL and TEXT_LABEL
 * children. We iterate to find them and fix their contentSize.
 */
async function _compositeCreateEditBox(args: any) {
    const parent = resolveNode(args.parent);
    if (!parent) return { success: false, error: `Parent not found: ${args.parent}` };

    _recordNodeBeforeChange(parent);

    const w = (args.size && args.size.width) || 300;
    const h = (args.size && args.size.height) || 50;

    // Root node: EditBox (cc.EditBox + cc.Sprite as bg)
    const ebNode = new cc.Node(args.name || 'EditBox');
    parent.addChild(ebNode);
    ebNode.setContentSize(w, h);
    if (args.position) { ebNode.x = args.position.x || 0; ebNode.y = args.position.y || 0; }

    const bgSprite = ebNode.addComponent(cc.Sprite);
    bgSprite.sizeMode = cc.Sprite.SizeMode.CUSTOM;

    // addComponent(cc.EditBox) auto-creates PLACEHOLDER_LABEL and TEXT_LABEL children
    const editBox = ebNode.addComponent(cc.EditBox);

    // Fix auto-created label children: set contentSize, overflow, alignment
    const pad = 5;
    const childUuids: Record<string, string> = {};
    for (let i = 0; i < ebNode.childrenCount; i++) {
        const child = ebNode.children[i];
        if (child.name === 'PLACEHOLDER_LABEL' || child.name === 'TEXT_LABEL') {
            _recordNodeBeforeChange(child);
            child.anchorX = 0;
            child.anchorY = 1;
            childUuids[child.name] = child.uuid;
            const label = child.getComponent(cc.Label);
            if (label) {
                // Set overflow FIRST — CLAMP makes label respect contentSize
                label.overflow = cc.Label.Overflow.CLAMP;
                label.verticalAlign = cc.Label.VerticalAlign.CENTER;
            }
            // Set size AFTER overflow=CLAMP so label doesn't override it
            child.width = w - pad * 2;
            child.height = h - pad * 2;
            if (child.name === 'TEXT_LABEL') {
                child.active = false;
            }
            _markNodeDirty(child);
        }
    }

    // Bind internal references (editBox auto-binds these, but ensure they're correct)
    // editBox.textLabel and editBox.placeholderLabel should already point to the auto-created labels
    // Set properties
    editBox.placeholder = args.placeholder !== undefined ? args.placeholder : 'Enter text...';
    editBox.string = args.text !== undefined ? args.text : '';
    editBox.maxLength = args.maxLength !== undefined ? args.maxLength : -1;
    editBox.inputMode = args.inputMode !== undefined ? args.inputMode : 0; // 0 = ANY

    // Load sprite
    const spriteWarnings: string[] = [];
    if (args.bgSprite) {
        try {
            const sf = await _loadAssetProperty(args.bgSprite, cc.SpriteFrame);
            bgSprite.spriteFrame = sf;
        } catch (err: any) {
            spriteWarnings.push(`bgSprite "${args.bgSprite}": ${err.message}`);
        }
    }

    _markNodeDirty(ebNode);
    _markNodeDirty(parent);

    const message = spriteWarnings.length > 0
        ? `EditBox "${args.name}" created (sprite warnings: ${spriteWarnings.join('; ')})`
        : `EditBox "${args.name}" created.`;
    return {
        success: true,
        data: {
            editbox: { uuid: ebNode.uuid, name: ebNode.name, path: _getNodePath(ebNode) },
            childUuids,
        },
        message,
    };
}

/**
 * ScrollView — matches CC 2.x editor "Create > UI > ScrollView" output:
 * ScrollView (cc.ScrollView, size:300x200)
 *   └── view (cc.Mask[RECT], same size, anchor:(0.5,0.5))
 *       └── content (cc.Widget or cc.Layout, size matches view or larger)
 * ScrollView.content → content node
 * view acts as clip mask
 */
function _compositeCreateScrollView(args: any) {
    const parent = resolveNode(args.parent);
    if (!parent) return { success: false, error: `Parent not found: ${args.parent}` };

    _recordNodeBeforeChange(parent);

    const w = (args.size && args.size.width) || 300;
    const h = (args.size && args.size.height) || 200;

    // Root node: ScrollView (cc.Sprite + cc.ScrollView) — matches CC 2.x editor
    const svNode = new cc.Node(args.name || 'ScrollView');
    parent.addChild(svNode);
    svNode.setContentSize(w, h);
    if (args.position) { svNode.x = args.position.x || 0; svNode.y = args.position.y || 0; }

    const bgSprite = svNode.addComponent(cc.Sprite);
    bgSprite.sizeMode = cc.Sprite.SizeMode.CUSTOM;
    const scrollView = svNode.addComponent(cc.ScrollView);

    // scrollBar child (cc.Scrollbar + cc.Widget + cc.Sprite) — right side vertical
    const scrollBarNode = new cc.Node('scrollBar');
    svNode.addChild(scrollBarNode);
    scrollBarNode.setContentSize(12, h);
    scrollBarNode.anchorX = 1;
    scrollBarNode.anchorY = 0.5;
    scrollBarNode.x = w / 2;
    scrollBarNode.y = 0;
    const sbSprite = scrollBarNode.addComponent(cc.Sprite);
    sbSprite.sizeMode = cc.Sprite.SizeMode.CUSTOM;
    const sbWidget = scrollBarNode.addComponent(cc.Widget);
    sbWidget.isAlignRight = true; sbWidget.right = 0;
    sbWidget.isAlignTop = true; sbWidget.top = 0;
    sbWidget.isAlignBottom = true; sbWidget.bottom = 0;
    const scrollbar = scrollBarNode.addComponent(cc.Scrollbar);
    scrollbar.direction = 1; // VERTICAL

    // scrollBar > bar child (the draggable thumb)
    const barNode = new cc.Node('bar');
    scrollBarNode.addChild(barNode);
    barNode.setContentSize(10, 30);
    const barSprite = barNode.addComponent(cc.Sprite);
    barSprite.sizeMode = cc.Sprite.SizeMode.CUSTOM;
    scrollbar.handle = barSprite;

    // view child (cc.Mask)
    const viewNode = new cc.Node('view');
    svNode.addChild(viewNode);
    viewNode.setContentSize(w, h);
    const mask = viewNode.addComponent(cc.Mask);
    mask.type = 0; // RECT

    // content child (inside view, larger than view for scrolling)
    const contentNode = new cc.Node('content');
    viewNode.addChild(contentNode);
    const contentH = Math.max(h * 2, 400); // taller than view
    contentNode.setContentSize(w - 14, contentH);
    contentNode.anchorX = 0;
    contentNode.anchorY = 1;
    contentNode.x = -w / 2;
    contentNode.y = h / 2;

    // Bind references
    scrollView.content = contentNode;
    scrollView.verticalScrollBar = scrollbar;
    scrollView.horizontal = (args.horizontal === true);
    scrollView.vertical = (args.vertical !== false); // default true

    _markNodeDirty(svNode);
    _markNodeDirty(parent);

    return {
        success: true,
        data: {
            scrollview: { uuid: svNode.uuid, name: svNode.name, path: _getNodePath(svNode) },
            childUuids: { view: viewNode.uuid, content: contentNode.uuid, scrollBar: scrollBarNode.uuid },
        },
        message: `ScrollView "${svNode.name}" created.`,
    };
}

/**
 * PageView — matches CC 2.x editor "Create > UI > PageView" output:
 * PageView (cc.PageView, size:300x200)
 *   └── view (cc.Mask[RECT], same size)
 *       └── content (size matches or larger)
 * PageView.content → content node
 */
function _compositeCreatePageView(args: any) {
    const parent = resolveNode(args.parent);
    if (!parent) return { success: false, error: `Parent not found: ${args.parent}` };

    _recordNodeBeforeChange(parent);

    const w = (args.size && args.size.width) || 300;
    const h = (args.size && args.size.height) || 200;

    // Root node: PageView (cc.PageView only, NO cc.Sprite on root) — matches CC 2.x editor
    const pvNode = new cc.Node(args.name || 'PageView');
    parent.addChild(pvNode);
    pvNode.setContentSize(w, h);
    if (args.position) { pvNode.x = args.position.x || 0; pvNode.y = args.position.y || 0; }

    const pageView = pvNode.addComponent(cc.PageView);

    // background child (cc.Sprite) — separate from root, matches editor
    const bgNode = new cc.Node('background');
    pvNode.addChild(bgNode);
    bgNode.setContentSize(w, h);
    const bgSprite = bgNode.addComponent(cc.Sprite);
    bgSprite.sizeMode = cc.Sprite.SizeMode.CUSTOM;

    // view child (cc.Mask)
    const viewNode = new cc.Node('view');
    pvNode.addChild(viewNode);
    viewNode.setContentSize(w, h);
    const mask = viewNode.addComponent(cc.Mask);
    mask.type = 0; // RECT

    // content child — anchor:(0, 0.5), pos:(-w/2, 0), width=w*3, height=h
    const contentNode = new cc.Node('content');
    viewNode.addChild(contentNode);
    const contentW = w * 3;
    contentNode.setContentSize(contentW, h);
    contentNode.anchorX = 0;
    contentNode.anchorY = 0.5;
    contentNode.x = -w / 2;
    contentNode.y = 0;
    const contentLayout = contentNode.addComponent(cc.Layout);
    contentLayout.type = 1; // HORIZONTAL
    contentLayout.resizeMode = 0; // NONE

    // 3 default pages — each w x (h-60), positioned by Layout at (w/2, w*1.5, w*2.5)
    const pageH = Math.max(h - 60, 50);
    const pageUuids: Record<string, string> = {};
    for (let i = 1; i <= 3; i++) {
        const pageNode = new cc.Node('page_' + i);
        contentNode.addChild(pageNode);
        pageNode.setContentSize(w, pageH);
        pageNode.x = w * (i - 1) + w / 2; // center of each page slot
        pageNode.y = 0;
        const pageSpr = pageNode.addComponent(cc.Sprite);
        pageSpr.sizeMode = cc.Sprite.SizeMode.CUSTOM;
        pageUuids['page_' + i] = pageNode.uuid;
    }

    // indicator child (cc.PageViewIndicator)
    const indicatorNode = new cc.Node('indicator');
    pvNode.addChild(indicatorNode);
    indicatorNode.setContentSize(100, 27);
    indicatorNode.y = -h / 2 - 20;
    try {
        const indicator = indicatorNode.addComponent('cc.PageViewIndicator');
        if (indicator) pageView.indicator = indicator;
    } catch (_) { /* PageViewIndicator may not exist in some 2.x versions */ }

    // Bind content reference
    pageView.content = contentNode;

    _markNodeDirty(pvNode);
    _markNodeDirty(parent);

    return {
        success: true,
        data: {
            pageview: { uuid: pvNode.uuid, name: pvNode.name, path: _getNodePath(pvNode) },
            childUuids: { background: bgNode.uuid, view: viewNode.uuid, content: contentNode.uuid, indicator: indicatorNode.uuid, ...pageUuids },
        },
        message: `PageView "${pvNode.name}" created.`,
    };
}

/**
 * RichText — matches CC 2.x editor "Create > UI > RichText" output:
 * RichText (cc.RichText, size: auto)
 * RichText.string = '<b>RichText</b>'
 * RichText.maxWidth = args.maxWidth || 300
 */
function _compositeCreateRichText(args: any) {
    const parent = resolveNode(args.parent);
    if (!parent) return { success: false, error: `Parent not found: ${args.parent}` };

    _recordNodeBeforeChange(parent);

    const rtNode = new cc.Node(args.name || 'RichText');
    parent.addChild(rtNode);
    if (args.position) { rtNode.x = args.position.x || 0; rtNode.y = args.position.y || 0; }

    const richText = rtNode.addComponent(cc.RichText);
    richText.string = args.text || '<b>RichText</b>';
    richText.maxWidth = args.maxWidth || 300;
    if (args.fontSize) richText.fontSize = args.fontSize;

    _markNodeDirty(rtNode);
    _markNodeDirty(parent);

    return {
        success: true,
        data: {
            richtext: { uuid: rtNode.uuid, name: rtNode.name, path: _getNodePath(rtNode) },
        },
        message: `RichText "${rtNode.name}" created.`,
    };
}

/**
 * Layout — matches CC 2.x editor "Create > UI > Layout" output:
 * Layout (cc.Layout, size:300x60)
 * Layout.type = 1 (HORIZONTAL by default)
 * Layout.spacingX = 10
 * Layout.resizeMode = 1 (CONTAINER)
 */
function _compositeCreateLayout(args: any) {
    const parent = resolveNode(args.parent);
    if (!parent) return { success: false, error: `Parent not found: ${args.parent}` };

    _recordNodeBeforeChange(parent);

    const w = (args.size && args.size.width) || 300;
    const h = (args.size && args.size.height) || 60;

    const layoutNode = new cc.Node(args.name || 'Layout');
    parent.addChild(layoutNode);
    layoutNode.setContentSize(w, h);
    if (args.position) { layoutNode.x = args.position.x || 0; layoutNode.y = args.position.y || 0; }

    const layout = layoutNode.addComponent(cc.Layout);
    // type: 0=NONE, 1=HORIZONTAL, 2=VERTICAL, 3=GRID
    layout.type = (typeof args.layoutType === 'number') ? args.layoutType : 1; // HORIZONTAL
    layout.spacingX = args.spacingX !== undefined ? args.spacingX : 10;
    layout.spacingY = args.spacingY !== undefined ? args.spacingY : 10;
    // resizeMode: 0=NONE, 1=CONTAINER, 2=CHILDREN
    layout.resizeMode = (typeof args.resizeMode === 'number') ? args.resizeMode : 1; // CONTAINER

    _markNodeDirty(layoutNode);
    _markNodeDirty(parent);

    return {
        success: true,
        data: {
            layout: { uuid: layoutNode.uuid, name: layoutNode.name, path: _getNodePath(layoutNode) },
        },
        message: `Layout "${layoutNode.name}" created.`,
    };
}

/**
 * Mask — matches CC 2.x editor "Create > UI > Mask" output:
 * Mask (cc.Mask, size:100x100)
 * Mask.type = 0 (RECT)
 */
function _compositeCreateMask(args: any) {
    const parent = resolveNode(args.parent);
    if (!parent) return { success: false, error: `Parent not found: ${args.parent}` };

    _recordNodeBeforeChange(parent);

    const w = (args.size && args.size.width) || 100;
    const h = (args.size && args.size.height) || 100;

    const maskNode = new cc.Node(args.name || 'Mask');
    parent.addChild(maskNode);
    maskNode.setContentSize(w, h);
    if (args.position) { maskNode.x = args.position.x || 0; maskNode.y = args.position.y || 0; }

    const mask = maskNode.addComponent(cc.Mask);
    // type: 0=RECT, 1=ELLIPSE, 2=IMAGE_STENCIL
    mask.type = (typeof args.maskType === 'number') ? args.maskType : 0; // RECT

    _markNodeDirty(maskNode);
    _markNodeDirty(parent);

    return {
        success: true,
        data: {
            mask: { uuid: maskNode.uuid, name: maskNode.name, path: _getNodePath(maskNode) },
        },
        message: `Mask "${maskNode.name}" created.`,
    };
}

/**
 * Graphics — matches CC 2.x editor "Create > UI > Graphics" output:
 * Graphics (cc.Graphics, size:200x200)
 */
function _compositeCreateGraphics(args: any) {
    const parent = resolveNode(args.parent);
    if (!parent) return { success: false, error: `Parent not found: ${args.parent}` };

    _recordNodeBeforeChange(parent);

    const w = (args.size && args.size.width) || 200;
    const h = (args.size && args.size.height) || 200;

    const gfxNode = new cc.Node(args.name || 'Graphics');
    parent.addChild(gfxNode);
    gfxNode.setContentSize(w, h);
    if (args.position) { gfxNode.x = args.position.x || 0; gfxNode.y = args.position.y || 0; }

    gfxNode.addComponent(cc.Graphics);

    _markNodeDirty(gfxNode);
    _markNodeDirty(parent);

    return {
        success: true,
        data: {
            graphics: { uuid: gfxNode.uuid, name: gfxNode.name, path: _getNodePath(gfxNode) },
        },
        message: `Graphics "${gfxNode.name}" created.`,
    };
}

/**
 * Spine — creates a node with sp.Skeleton component:
 * ToggleContainer — matches CC 2.x editor "Create > UI > ToggleContainer":
 * ToggleContainer (cc.ToggleContainer + cc.Layout[HORIZONTAL], size:300x40)
 *   ├── toggle_1 (cc.Toggle + cc.Sprite, size:40x40) + checkmark child
 *   ├── toggle_2 (same)
 *   └── toggle_3 (same)
 * ToggleContainer.allowSwitchOff = false (radio behavior)
 */
function _compositeCreateToggleContainer(args: any) {
    const parent = resolveNode(args.parent);
    if (!parent) return { success: false, error: `Parent not found: ${args.parent}` };

    _recordNodeBeforeChange(parent);

    const w = (args.size && args.size.width) || 300;
    const h = (args.size && args.size.height) || 40;
    const count = args.count || 3;

    const tcNode = new cc.Node(args.name || 'ToggleContainer');
    parent.addChild(tcNode);
    tcNode.setContentSize(w, h);
    if (args.position) { tcNode.x = args.position.x || 0; tcNode.y = args.position.y || 0; }

    const tc = tcNode.addComponent(cc.ToggleContainer);
    tc.allowSwitchOff = args.allowSwitchOff === true ? true : false;

    const layout = tcNode.addComponent(cc.Layout);
    layout.type = 1; // HORIZONTAL
    layout.spacingX = 10;
    layout.resizeMode = 1; // CONTAINER

    // Create toggle children
    const toggleSize = Math.min(h, 40);
    const childUuids: Record<string, string> = {};
    for (let i = 1; i <= count; i++) {
        const tNode = new cc.Node('toggle_' + i);
        tcNode.addChild(tNode);
        tNode.setContentSize(toggleSize, toggleSize);

        const tSprite = tNode.addComponent(cc.Sprite);
        tSprite.sizeMode = cc.Sprite.SizeMode.CUSTOM;

        const toggle = tNode.addComponent(cc.Toggle);
        toggle.isChecked = (i === 1); // first one checked

        // checkmark child
        const cmNode = new cc.Node('checkmark');
        tNode.addChild(cmNode);
        cmNode.setContentSize(toggleSize, toggleSize);
        const cmSprite = cmNode.addComponent(cc.Sprite);
        cmSprite.sizeMode = cc.Sprite.SizeMode.CUSTOM;
        toggle.checkMark = cmSprite;

        childUuids['toggle_' + i] = tNode.uuid;
        childUuids['checkmark_' + i] = cmNode.uuid;
    }

    _markNodeDirty(tcNode);
    _markNodeDirty(parent);

    return {
        success: true,
        data: {
            togglecontainer: { uuid: tcNode.uuid, name: tcNode.name, path: _getNodePath(tcNode) },
            childUuids,
        },
        message: `ToggleContainer "${tcNode.name}" created with ${count} toggles.`,
    };
}

/**
 * Spine (sp.Skeleton, size depends on data)
 * sp.Skeleton.skeletonData = args.skeletonData (UUID)
 * sp.Skeleton.premultipliedAlpha = false
 */
async function _compositeCreateSpine(args: any) {
    const parent = resolveNode(args.parent);
    if (!parent) return { success: false, error: `Parent not found: ${args.parent}` };

    _recordNodeBeforeChange(parent);

    const spineNode = new cc.Node(args.name || 'Spine');
    parent.addChild(spineNode);
    if (args.size) {
        spineNode.setContentSize(args.size.width || 100, args.size.height || 100);
    }
    if (args.position) { spineNode.x = args.position.x || 0; spineNode.y = args.position.y || 0; }

    // sp.Skeleton is the CC 2.x Spine component
    const sp = (globalThis as any).sp;
    if (!sp || !sp.Skeleton) {
        _markNodeDirty(spineNode);
        _markNodeDirty(parent);
        return { success: false, error: 'sp.Skeleton not available — Spine plugin may not be enabled.' };
    }

    const skeleton = spineNode.addComponent(sp.Skeleton);
    skeleton.premultipliedAlpha = args.premultipliedAlpha !== undefined ? args.premultipliedAlpha : false;

    // Load skeleton data if provided
    const spriteWarnings: string[] = [];
    if (args.skeletonData) {
        try {
            const skData = await _loadAssetProperty(args.skeletonData, sp.SkeletonData);
            skeleton.skeletonData = skData;
        } catch (err: any) {
            spriteWarnings.push(`skeletonData "${args.skeletonData}": ${err.message}`);
        }
    }

    _markNodeDirty(spineNode);
    _markNodeDirty(parent);

    const message = spriteWarnings.length > 0
        ? `Spine "${spineNode.name}" created (warnings: ${spriteWarnings.join('; ')})`
        : `Spine "${spineNode.name}" created.`;
    return {
        success: true,
        data: {
            spine: { uuid: spineNode.uuid, name: spineNode.name, path: _getNodePath(spineNode) },
        },
        message,
    };
}

function _compositeSetupWidget(args: any) {
    const node = resolveNode(args.node);
    if (!node) return { success: false, error: `Node not found: ${args.node}` };
    let widget = node.getComponent(cc.Widget);
    if (!widget) widget = node.addComponent(cc.Widget);
    const PRESETS: Record<string, any> = {
        'full': { isAlignTop: true, isAlignBottom: true, isAlignLeft: true, isAlignRight: true, top: 0, bottom: 0, left: 0, right: 0 },
        'center': { isAlignHorizontalCenter: true, isAlignVerticalCenter: true, horizontalCenter: 0, verticalCenter: 0 },
        'top': { isAlignTop: true, isAlignHorizontalCenter: true, top: 0, horizontalCenter: 0 },
        'bottom': { isAlignBottom: true, isAlignHorizontalCenter: true, bottom: 0, horizontalCenter: 0 },
        'left': { isAlignLeft: true, isAlignVerticalCenter: true, left: 0, verticalCenter: 0 },
        'right': { isAlignRight: true, isAlignVerticalCenter: true, right: 0, verticalCenter: 0 },
        'top-left': { isAlignTop: true, isAlignLeft: true, top: 0, left: 0 },
        'top-right': { isAlignTop: true, isAlignRight: true, top: 0, right: 0 },
        'bottom-left': { isAlignBottom: true, isAlignLeft: true, bottom: 0, left: 0 },
        'bottom-right': { isAlignBottom: true, isAlignRight: true, bottom: 0, right: 0 },
        'stretch-horizontal': { isAlignLeft: true, isAlignRight: true, left: 0, right: 0 },
        'stretch-vertical': { isAlignTop: true, isAlignBottom: true, top: 0, bottom: 0 },
    };
    const preset = PRESETS[args.align];
    if (!preset) return { success: false, error: `Unknown alignment: ${args.align}` };
    if (args.margin) {
        if (args.margin.top !== undefined) preset.top = args.margin.top;
        if (args.margin.bottom !== undefined) preset.bottom = args.margin.bottom;
        if (args.margin.left !== undefined) preset.left = args.margin.left;
        if (args.margin.right !== undefined) preset.right = args.margin.right;
    }
    for (const [k, v] of Object.entries(preset)) {
        (widget as any)[k] = v;
    }
    return { success: true, message: `Widget "${args.align}" applied to "${node.name}".` };
}

function _compositeBatchCreate(args: any) {
    const parent = resolveNode(args.parent);
    if (!parent) return { success: false, error: `Parent not found: ${args.parent}` };
    const count = Math.min(args.count || 1, 50);
    const prefix = args.namePrefix || 'Item';
    const results: any[] = [];
    for (let i = 0; i < count; i++) {
        const name = `${prefix}${i + 1}`;
        const node = new cc.Node(name);
        parent.addChild(node);
        results.push({ uuid: node.uuid, name, success: true });
    }
    return { success: true, data: { created: results, total: count }, message: `Created ${count} nodes.` };
}

/**
 * Batch create buttons — array of button definitions in one call.
 * items: [{name, text?, fontSize?, size?, position?, color?, spriteFrame?, clickEvent?}]
 */
async function _compositeBatchCreateButton(args: any) {
    const parent = resolveNode(args.parent);
    if (!parent) return { success: false, error: `Parent not found: ${args.parent}` };
    const items = args.items || [];
    if (items.length > 50) return { success: false, error: 'Max 50 buttons per batch' };
    const results: any[] = [];
    for (const item of items) {
        const r = await _compositeCreateButton({ parent: args.parent, ...item });
        results.push({ name: item.name, success: r.success, error: r.success ? undefined : (r as any).error });
    }
    const ok = results.filter(r => r.success).length;
    return { success: true, data: { created: results, total: ok }, message: `Created ${ok}/${items.length} buttons.` };
}

/**
 * Batch create labels — array of label definitions in one call.
 * items: [{name, text, fontSize?, size?, position?, color?}]
 */
function _compositeBatchCreateLabel(args: any) {
    const parent = resolveNode(args.parent);
    if (!parent) return { success: false, error: `Parent not found: ${args.parent}` };
    const items = args.items || [];
    if (items.length > 50) return { success: false, error: 'Max 50 labels per batch' };
    const results: any[] = [];
    for (const item of items) {
        const r = _compositeCreateLabel({ parent: args.parent, ...item });
        results.push({ name: item.name, success: r.success });
    }
    const ok = results.filter(r => r.success).length;
    return { success: true, data: { created: results, total: ok }, message: `Created ${ok}/${items.length} labels.` };
}

/**
 * Batch create images — array of image definitions in one call.
 * items: [{name, size, position?, spriteFrame?}]
 */
async function _compositeBatchCreateImage(args: any) {
    const parent = resolveNode(args.parent);
    if (!parent) return { success: false, error: `Parent not found: ${args.parent}` };
    const items = args.items || [];
    if (items.length > 50) return { success: false, error: 'Max 50 images per batch' };
    const results: any[] = [];
    for (const item of items) {
        try {
            const value = item.spriteFrame || item.texture;
            const frame = value ? await _loadAssetProperty(value, cc.SpriteFrame) : null;
            if (value && !(frame instanceof cc.SpriteFrame)) throw new Error('Expected a sprite frame');
            const result = _compositeCreateImage({ ...item, parent: args.parent });
            if (!result.success) throw new Error(result.error);
            if (frame) resolveNode(result.data.uuid).getComponent(cc.Sprite).spriteFrame = frame;
            results.push({ name: item.name, success: true, uuid: result.data.uuid });
        } catch (err: any) {
            results.push({ name: item.name, success: false, error: err.message });
        }
    }
    const ok = results.filter(r => r.success).length;
    return { success: ok === items.length, error: ok === items.length ? undefined : 'Some images failed',
        data: { created: results, total: ok }, message: `Created ${ok}/${items.length} images.` };
}

/**
 * Batch create toggles — array of toggle definitions in one call.
 * items: [{name, size?, position?, isChecked?, bgSprite?, checkSprite?}]
 */
async function _compositeBatchCreateToggle(args: any) {
    const parent = resolveNode(args.parent);
    if (!parent) return { success: false, error: `Parent not found: ${args.parent}` };
    const items = args.items || [];
    if (items.length > 50) return { success: false, error: 'Max 50 toggles per batch' };
    const results: any[] = [];
    for (const item of items) {
        const r = await _compositeCreateToggle({ parent: args.parent, ...item });
        results.push({ name: item.name, success: r.success, error: r.success ? undefined : (r as any).error });
    }
    const ok = results.filter(r => r.success).length;
    return { success: true, data: { created: results, total: ok }, message: `Created ${ok}/${items.length} toggles.` };
}

/**
 * Batch create sliders — array of slider definitions in one call.
 * items: [{name, size?, position?, progress?, direction?, trackSprite?, handleSprite?}]
 */
async function _compositeBatchCreateSlider(args: any) {
    const parent = resolveNode(args.parent);
    if (!parent) return { success: false, error: `Parent not found: ${args.parent}` };
    const items = args.items || [];
    if (items.length > 50) return { success: false, error: 'Max 50 sliders per batch' };
    const results: any[] = [];
    for (const item of items) {
        const r = await _compositeCreateSlider({ parent: args.parent, ...item });
        results.push({ name: item.name, success: r.success, error: r.success ? undefined : (r as any).error });
    }
    const ok = results.filter(r => r.success).length;
    return { success: true, data: { created: results, total: ok }, message: `Created ${ok}/${items.length} sliders.` };
}

/**
 * Batch create progress bars — array of progress bar definitions in one call.
 * items: [{name, size?, position?, progress?, mode?, bgSprite?, fillSprite?}]
 */
async function _compositeBatchCreateProgressBar(args: any) {
    const parent = resolveNode(args.parent);
    if (!parent) return { success: false, error: `Parent not found: ${args.parent}` };
    const items = args.items || [];
    if (items.length > 50) return { success: false, error: 'Max 50 progress bars per batch' };
    const results: any[] = [];
    for (const item of items) {
        const r = await _compositeCreateProgressBar({ parent: args.parent, ...item });
        results.push({ name: item.name, success: r.success, error: r.success ? undefined : (r as any).error });
    }
    const ok = results.filter(r => r.success).length;
    return { success: true, data: { created: results, total: ok }, message: `Created ${ok}/${items.length} progress bars.` };
}

/**
 * Batch create edit boxes — array of edit box definitions in one call.
 * items: [{name, size?, position?, placeholder?, text?, maxLength?, inputMode?, bgSprite?}]
 */
async function _compositeBatchCreateEditBox(args: any) {
    const parent = resolveNode(args.parent);
    if (!parent) return { success: false, error: `Parent not found: ${args.parent}` };
    const items = args.items || [];
    if (items.length > 50) return { success: false, error: 'Max 50 edit boxes per batch' };
    const results: any[] = [];
    for (const item of items) {
        const r = await _compositeCreateEditBox({ parent: args.parent, ...item });
        results.push({ name: item.name, success: r.success, error: r.success ? undefined : (r as any).error });
    }
    const ok = results.filter(r => r.success).length;
    return { success: true, data: { created: results, total: ok }, message: `Created ${ok}/${items.length} edit boxes.` };
}

// === Builder Operations ===

async function _builderBuild(args: any) {
    const parent = resolveNode(args.parent);
    if (!parent) return { success: false, error: `Parent not found: ${args.parent}` };

    if (args.clean) {
        // Remove all children
        parent.removeAllChildren();
    }

    const nodes: any[] = [];
    const errors: string[] = [];
    const rootUuid = await _buildNodeRecursive(args.tree, parent, nodes, errors, '', 0);

    if (!rootUuid) {
        return { success: false, error: `Failed to create root node "${args.tree.name}".`, data: { errors } };
    }

    return {
        success: true,
        data: { rootUuid, rootName: args.tree.name, totalCreated: nodes.length, nodes, errors },
        message: `Built "${args.tree.name}" with ${nodes.length} node(s).${errors.length > 0 ? ` (${errors.length} errors)` : ''}`
    };
}

async function _buildNodeRecursive(def: any, parent: any, nodes: any[], errors: string[], parentPath: string, depth: number): Promise<string | null> {
    const nodePath = parentPath ? `${parentPath}/${def.name}` : def.name;
    const node = new cc.Node(def.name);
    parent.addChild(node);

    // Basic properties
    if (def.active === false) node.active = false;
    if (def.position) { node.x = def.position.x || 0; node.y = def.position.y || 0; }
    if (def.size) { node.width = def.size.width || 100; node.height = def.size.height || 100; }
    if (def.anchor) { node.anchorX = def.anchor.x ?? 0.5; node.anchorY = def.anchor.y ?? 0.5; }
    if (def.scale !== undefined) {
        if (typeof def.scale === 'number') { node.scaleX = def.scale; node.scaleY = def.scale; }
        else { node.scaleX = def.scale.x ?? 1; node.scaleY = def.scale.y ?? 1; }
    }
    if (def.rotation !== undefined) node.angle = -def.rotation;
    if (def.opacity !== undefined) node.opacity = def.opacity;
    if (def.color) {
        const c = typeof def.color === 'string' ? _parseHexColor(def.color) : def.color;
        node.color = new cc.Color(c.r ?? 255, c.g ?? 255, c.b ?? 255);
    }

    // Add components
    if (def.components && Array.isArray(def.components)) {
        for (const compType of def.components) {
            try {
                const addedComp = node.addComponent(compType);
                // Set sensible defaults for cc.Sprite
                if (addedComp instanceof cc.Sprite) {
                    addedComp.sizeMode = cc.Sprite.SizeMode.CUSTOM;
                    _trySetDefaultSpriteFrame(addedComp);
                }
            } catch (e: any) {
                errors.push(`[${nodePath}] add ${compType}: ${e.message}`);
            }
        }
    }

    // Set component properties
    if (def.props) {
        for (const [compType, compProps] of Object.entries(def.props)) {
            const comp = _findComponent(node, compType);
            if (!comp) {
                errors.push(`[${nodePath}] component ${compType} not found`);
                continue;
            }
            for (const [propName, val] of Object.entries(compProps as any)) {
                try {
                    // Asset-typed props (spriteFrame, font, clip, ...) must be
                    // loaded into real cc.Asset instances — assigning a raw path
                    // or UUID string leaves e.g. sprite.spriteFrame as a string,
                    // and the engine then throws "getTexture is not a function".
                    if (_isAssetPath(propName, val, comp[propName], comp)) {
                        const assetType = _resolveAssetTypeForProperty(comp, propName);
                        comp[propName] = await _loadAssetProperty(val as string, assetType);
                    } else {
                        comp[propName] = _deserializeValue(val, comp[propName]);
                    }
                } catch (e: any) {
                    errors.push(`[${nodePath}] set ${compType}.${propName}: ${e.message}`);
                }
            }
        }
    }

    nodes.push({ name: def.name, uuid: node.uuid, path: nodePath, depth });

    // Recurse children
    if (def.children && Array.isArray(def.children)) {
        for (const childDef of def.children) {
            await _buildNodeRecursive(childDef, node, nodes, errors, nodePath, depth + 1);
        }
    }

    // Auto-wire ScrollView.content after children are created
    const scrollView = node.getComponent('cc.ScrollView');
    if (scrollView && !scrollView.content) {
        const viewNode = node.children.find((c: any) => c.name === 'view');
        if (viewNode) {
            const contentNode = viewNode.children.find((c: any) => c.name === 'content');
            if (contentNode) scrollView.content = contentNode;
        }
    }

    return node.uuid;
}

function _parseHexColor(hex: string): { r: number; g: number; b: number; a?: number } {
    if (hex.startsWith('#')) hex = hex.slice(1);
    return {
        r: parseInt(hex.substring(0, 2), 16) || 0,
        g: parseInt(hex.substring(2, 4), 16) || 0,
        b: parseInt(hex.substring(4, 6), 16) || 0,
        a: hex.length >= 8 ? parseInt(hex.substring(6, 8), 16) : 255,
    };
}

// === Capture Operations ===

function _captureSceneSnapshot(args: any) {
    const scene = cc.director.getScene();
    if (!scene) return { success: false, error: 'No active scene' };
    const maxDepth = args.maxDepth || 10;
    let totalNodes = 0;
    const hierarchy = scene.children.map((c: any) => {
        const result = _buildCompactNode(c, '', 0, maxDepth);
        totalNodes += result.nodeCount;
        return result.node;
    });
    return {
        success: true,
        data: { sceneName: scene.name, totalNodes, hierarchy },
        message: `Scene "${scene.name}": ${totalNodes} nodes.`
    };
}

function _captureNodeSnapshot(args: any) {
    const node = resolveNode(args.node);
    if (!node) return { success: false, error: `Node not found: ${args.node}` };
    const maxDepth = args.maxDepth || 15;
    const result = _buildCompactNode(node, '', 0, maxDepth);
    return {
        success: true,
        data: { rootName: node.name, rootUuid: node.uuid, totalNodes: result.nodeCount, layout: result.node },
        message: `Node snapshot "${node.name}": ${result.nodeCount} nodes.`
    };
}

function _buildCompactNode(node: any, parentPath: string, depth: number, maxDepth: number): { node: any; nodeCount: number } {
    const path = parentPath ? `${parentPath}/${node.name}` : node.name;
    const compact: any = {
        name: node.name, uuid: node.uuid, path, active: node.active,
        position: { x: Math.round(node.x * 100) / 100, y: Math.round(node.y * 100) / 100 },
        size: { width: Math.round(node.width), height: Math.round(node.height) },
        components: (node._components || []).map((c: any) => cc.js.getClassName(c)),
    };
    if (node.anchorX !== 0.5 || node.anchorY !== 0.5) compact.anchor = { x: node.anchorX, y: node.anchorY };
    if (node.scaleX !== 1 || node.scaleY !== 1) compact.scale = { x: node.scaleX, y: node.scaleY };
    if (node.angle) compact.rotation = -node.angle;
    if (node.opacity !== 255) compact.opacity = node.opacity;
    // Label text
    const label = node.getComponent(cc.Label);
    if (label) compact.label = { string: label.string || '', fontSize: label.fontSize };
    // Widget info
    const widget = node.getComponent(cc.Widget);
    if (widget) {
        const w: any = {};
        if (widget.isAlignTop) w.top = widget.top;
        if (widget.isAlignBottom) w.bottom = widget.bottom;
        if (widget.isAlignLeft) w.left = widget.left;
        if (widget.isAlignRight) w.right = widget.right;
        compact.widget = w;
    }

    let nodeCount = 1;
    if (depth < maxDepth && node.childrenCount > 0) {
        compact.children = [];
        for (let i = 0; i < node.childrenCount; i++) {
            const childResult = _buildCompactNode(node.children[i], path, depth + 1, maxDepth);
            compact.children.push(childResult.node);
            nodeCount += childResult.nodeCount;
        }
    } else if (node.childrenCount > 0) {
        compact._childCount = node.childrenCount;
    }

    return { node: compact, nodeCount };
}

/**
 * Content-only screenshot — renders the CURRENT scene's root Canvas to an
 * off-screen cc.RenderTexture and reads back the RGBA pixels. Returns the raw
 * bytes (base64) plus width/height; PNG encoding happens in the plugin process
 * (capture-handler) since the scene process has no PNG encoder.
 *
 * This deliberately does NOT switch scenes — the caller (capture-handler) opens
 * the requested scene via the main-process IPC path first and only then calls
 * here, because in 2.x a scene switch tears down and re-injects this very
 * scene-script process. So we always capture "whatever scene is open now".
 *
 * The render is performed with a temporary camera + render texture; the user's
 * scene is left untouched (camera/node destroyed, nothing marked dirty).
 */
async function _captureScreenshotContent(args: any) {
    const scene = cc.director.getScene();
    if (!scene) return { success: false, error: 'No active scene to capture.' };

    // ── Resolve the root Canvas and the design resolution ──────────────────
    const canvasComp = (cc.Canvas as any).instance || null;
    let canvasNode: any = canvasComp ? canvasComp.node : null;
    if (!canvasNode) {
        // Fall back to the first node that owns a cc.Canvas, else the scene root.
        const stack: any[] = [...scene.children];
        while (stack.length && !canvasNode) {
            const n = stack.pop();
            if (n.getComponent && n.getComponent(cc.Canvas)) canvasNode = n;
            else for (let i = n.childrenCount - 1; i >= 0; i--) stack.push(n.children[i]);
        }
    }

    // Default size = the Canvas design resolution (contract default). We take it
    // from the Canvas component first, because in the editor scene process
    // cc.view.getDesignResolutionSize() returns the editor *viewport* size (e.g.
    // 734x598), NOT the project's design resolution (e.g. 1280x720). cc.view is
    // only a fallback, and the visible frame size the last resort.
    let designW = 0, designH = 0;
    const canvasDR = canvasComp && (canvasComp.designResolution || (canvasComp as any)._designResolution);
    if (canvasDR && canvasDR.width && canvasDR.height) {
        designW = Math.round(canvasDR.width); designH = Math.round(canvasDR.height);
    }
    if (!designW || !designH) {
        try {
            const dr = cc.view.getDesignResolutionSize();
            designW = Math.round(dr.width); designH = Math.round(dr.height);
        } catch (_) { /* ignore */ }
    }
    if (!designW || !designH) {
        try {
            const fs = cc.view.getFrameSize ? cc.view.getFrameSize() : cc.winSize;
            designW = Math.round(fs.width); designH = Math.round(fs.height);
        } catch (_) { /* ignore */ }
    }

    const width = Math.max(1, Math.round(args.width || designW || 960));
    const height = Math.max(1, Math.round(args.height || designH || 640));

    // Background color (rgba 0..255). Default = transparent.
    const bg = args.background || {};
    const bgColor = new cc.Color(
        bg.r != null ? bg.r : 0,
        bg.g != null ? bg.g : 0,
        bg.b != null ? bg.b : 0,
        bg.a != null ? bg.a : 0
    );

    // ── Wait until async assets (sprite frames / fonts) are loaded ──────────
    await _waitForRenderReady(scene);

    // ── Build the off-screen render target + temporary camera ──────────────
    let renderTexture: any = null;
    let cameraNode: any = null;
    let createdCamera = false;
    const restore: Array<() => void> = [];

    try {
        renderTexture = new cc.RenderTexture();
        // CRITICAL: the RT must have a depth-STENCIL attachment, otherwise cc.Mask
        // (used directly by Test_Mask and internally by ScrollView/PageView) has no
        // stencil buffer to clip against and clips away ALL content → blank image.
        // In 2.x the enum lives on cc.RenderTexture (NOT cc.Texture2D), and the
        // value that wires up opts.depthStencil is RB_FMT_D24S8.
        const RT: any = cc.RenderTexture;
        let depthFmt: any = undefined;
        if (RT.DepthStencilFormat && RT.DepthStencilFormat.RB_FMT_D24S8 != null) {
            depthFmt = RT.DepthStencilFormat.RB_FMT_D24S8;
        }
        if (typeof renderTexture.initWithSize === 'function') {
            renderTexture.initWithSize(width, height, depthFmt);
        } else if (typeof renderTexture.init === 'function') {
            renderTexture.init({ width, height, depthStencilFormat: depthFmt });
        }

        // Reuse an existing camera if the scene has one; otherwise make a temp one.
        let camera: any = null;
        const existingCameras = (cc.Camera as any).cameras || [];
        if (existingCameras && existingCameras.length) {
            camera = existingCameras.find((c: any) => c && c.enabled) || existingCameras[0];
        }

        if (camera) {
            // Snapshot the camera's render-relevant state so we can restore it.
            const prevTarget = camera.targetTexture;
            const prevClear = camera.clearFlags;
            const prevBg = camera.backgroundColor ? camera.backgroundColor.clone() : null;
            restore.push(() => {
                try { camera.targetTexture = prevTarget; } catch (_) {}
                try { camera.clearFlags = prevClear; } catch (_) {}
                try { if (prevBg) camera.backgroundColor = prevBg; } catch (_) {}
            });
        } else {
            // Create a temporary camera that frames the Canvas content.
            cameraNode = new cc.Node('__mcp_capture_camera');
            (canvasNode || scene).addChild(cameraNode);
            camera = cameraNode.addComponent(cc.Camera);
            createdCamera = true;
            // Cull everything so all groups/layers are captured.
            try { camera.cullingMask = 0xffffffff; } catch (_) {}
            // Orthographic framing matching the design resolution: in 2.x UI
            // space the camera centered at (w/2, h/2) with orthoSize = h/2 maps
            // 1 design unit -> 1 render-texture pixel.
            try { if ('alignWithScreen' in camera) camera.alignWithScreen = false; } catch (_) {}
            try { if ('ortho' in camera) camera.ortho = true; } catch (_) {}
            try { camera.orthoSize = height / 2; } catch (_) {}
            try { cameraNode.setPosition(width / 2, height / 2); } catch (_) {}
            try { cameraNode.zIndex = cc.macro.MAX_ZINDEX; } catch (_) {}
        }

        // Clear to the requested background and render into the texture.
        try {
            if (cc.Camera.ClearFlags) {
                camera.clearFlags = cc.Camera.ClearFlags.COLOR | cc.Camera.ClearFlags.DEPTH | cc.Camera.ClearFlags.STENCIL;
            }
        } catch (_) {}
        try { camera.backgroundColor = bgColor; } catch (_) {}
        try { camera.targetTexture = renderTexture; } catch (_) {}

        // ── Render + wait-for-ready loop ─────────────────────────────────────
        // Heavy scenes (Mask/ScrollView/PageView/deep nesting/many widgets) need
        // more time before they render real content. Instead of a fixed frame
        // count, we render, read back, and check whether the image is non-blank
        // (distinct-colour count). If still blank, we wait longer and retry, up
        // to a generous budget that scales with scene size.
        const NON_BLANK_COLORS = 50;        // contract: >50 distinct colours = non-blank
        const nodeCount = _countNodes(scene);
        const maxAttempts = nodeCount > 200 ? 8 : 5;   // heavier scene → more retries

        let flipped: Uint8Array | null = null;
        let colorCount = 0;
        let opaquePixels = 0;
        const rowBytes = width * 4;

        for (let attempt = 0; attempt < maxAttempts; attempt++) {
            // Tick more frames on later attempts so slow layout/async assets settle.
            const frames = 2 + attempt * 2;
            await _tickFrames(frames);
            try {
                if (typeof camera.render === 'function') {
                    // 2.x: camera.render(rootNode) renders that subtree into targetTexture.
                    camera.render(canvasNode || scene);
                }
            } catch (_) { /* fall back to the auto-render from the frame ticks */ }
            await _tickFrames(1);

            const raw: Uint8Array = renderTexture.readPixels(undefined as any, 0, 0, width, height);
            if (!raw || raw.length < width * height * 4) {
                if (attempt === maxAttempts - 1) {
                    return { success: false, error: `readPixels returned ${raw ? raw.length : 0} bytes, expected ${width * height * 4}.` };
                }
                continue;
            }

            // Flip vertically (GL origin bottom-left).
            const buf = new Uint8Array(width * height * 4);
            for (let y = 0; y < height; y++) {
                const srcRow = (height - 1 - y) * rowBytes;
                buf.set(raw.subarray(srcRow, srcRow + rowBytes), y * rowBytes);
            }

            // Distinct-colour count (sampled) + opaque-pixel count → blank guard.
            const m = _measureImage(buf);
            flipped = buf;
            colorCount = m.colors;
            opaquePixels = m.opaque;

            if (colorCount > NON_BLANK_COLORS) break;  // got real content
            // else: still blank → loop, waiting longer
        }

        if (!flipped) {
            return { success: false, error: 'Failed to read back any pixels.' };
        }

        // Blank self-check: if after all retries the image is still a flat colour,
        // report failure rather than returning a blank image as success.
        if (colorCount <= NON_BLANK_COLORS) {
            return {
                success: false,
                error: `Rendered image is blank (${colorCount} distinct colours, ${opaquePixels} opaque px) after ${maxAttempts} attempts. `
                    + 'The scene may have failed to render (e.g. Mask stencil unsupported, or assets never loaded).',
                data: { width, height, colorCount, opaquePixels }
            };
        }

        // Base64-encode the raw RGBA bytes for transport back to the plugin process.
        const rgbaBase64 = _bytesToBase64(flipped);

        return {
            success: true,
            data: {
                width, height,
                rgbaBase64,
                colorCount,
                opaquePixels,
                usedTempCamera: createdCamera
            }
        };
    } catch (e: any) {
        return { success: false, error: `content capture failed: ${e && e.message ? e.message : String(e)}` };
    } finally {
        // ── Restore the scene: detach target texture, destroy temp objects ──
        for (const fn of restore) { try { fn(); } catch (_) {} }
        try { if (createdCamera && cameraNode) cameraNode.destroy(); } catch (_) {}
        try { if (renderTexture && typeof renderTexture.destroy === 'function') renderTexture.destroy(); } catch (_) {}
        // We intentionally do NOT mark the scene dirty.
    }
}

/** Resolve after `count` engine frames have ticked (lets layout/render settle). */
function _tickFrames(count: number): Promise<void> {
    return new Promise((resolve) => {
        let n = 0;
        const step = () => {
            try {
                if (cc.director && typeof (cc.director as any).tick === 'function') {
                    (cc.director as any).tick(1 / 60);
                }
            } catch (_) {}
            n++;
            if (n >= count) resolve();
            else setTimeout(step, 16);
        };
        setTimeout(step, 16);
    });
}

/** Count active nodes in the scene (used to scale the render-wait budget). */
function _countNodes(scene: any): number {
    let count = 0;
    try {
        const stack: any[] = [...scene.children];
        while (stack.length) {
            const n = stack.pop();
            count++;
            for (let i = n.childrenCount - 1; i >= 0; i--) stack.push(n.children[i]);
        }
    } catch (_) { /* ignore */ }
    return count;
}

/**
 * Sample an RGBA buffer: count distinct colours (capped) and opaque pixels.
 * Distinct-colour count is the contract's non-blank judge (>50 = real content).
 * Sampled (step 4 px) to stay cheap on 1280x720 buffers.
 */
function _measureImage(buf: Uint8Array): { colors: number; opaque: number } {
    const colors = new Set<number>();
    let opaque = 0;
    const stride = 16; // 4 px * 4 bytes
    for (let i = 0; i < buf.length; i += stride) {
        const a = buf[i + 3];
        if (a === 255) opaque++;
        if (a > 0) {
            // pack RGBA into one int key
            const key = (buf[i] << 24) | (buf[i + 1] << 16) | (buf[i + 2] << 8) | a;
            if (colors.size <= 512) colors.add(key);
        }
    }
    return { colors: colors.size, opaque };
}

/**
 * Best-effort wait for sprite frames / fonts to finish loading AND for layout
 * components (Widget/Layout/ScrollView) to settle, so the capture isn't blank.
 * Heavy scenes get a longer budget. Forces layout updates each pass.
 */
function _waitForRenderReady(scene: any, timeoutMs = 4000): Promise<void> {
    return new Promise((resolve) => {
        const start = Date.now();
        const check = () => {
            let pending = 0;
            try {
                const stack: any[] = [...scene.children];
                while (stack.length) {
                    const n = stack.pop();
                    if (!n.activeInHierarchy) { continue; }
                    const sp = n.getComponent && n.getComponent(cc.Sprite);
                    if (sp && sp.spriteFrame) {
                        const tex = sp.spriteFrame.getTexture && sp.spriteFrame.getTexture();
                        if (tex && tex.loaded === false) pending++;
                    }
                    const lb = n.getComponent && n.getComponent(cc.Label);
                    if (lb && lb.font && lb.font.loaded === false) pending++;
                    // Force Widget/Layout to apply alignment now so geometry is final.
                    try {
                        const wg = n.getComponent && n.getComponent(cc.Widget);
                        if (wg && typeof wg.updateAlignment === 'function') wg.updateAlignment();
                    } catch (_) {}
                    try {
                        const ly = n.getComponent && n.getComponent(cc.Layout);
                        if (ly && typeof (ly as any).updateLayout === 'function') (ly as any).updateLayout();
                    } catch (_) {}
                    for (let i = n.childrenCount - 1; i >= 0; i--) stack.push(n.children[i]);
                }
            } catch (_) { pending = 0; }
            if (pending === 0 || Date.now() - start > timeoutMs) resolve();
            else setTimeout(check, 100);
        };
        check();
    });
}

/** Encode a byte array to base64 inside the scene process (no Buffer guarantee). */
function _bytesToBase64(bytes: Uint8Array): string {
    try {
        // Node Buffer is usually available in the scene process.
        const B = (globalThis as any).Buffer;
        if (B && typeof B.from === 'function') return B.from(bytes).toString('base64');
    } catch (_) {}
    // Pure-JS fallback.
    const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
    let out = '';
    let i = 0;
    for (; i + 2 < bytes.length; i += 3) {
        const n = (bytes[i] << 16) | (bytes[i + 1] << 8) | bytes[i + 2];
        out += chars[(n >> 18) & 63] + chars[(n >> 12) & 63] + chars[(n >> 6) & 63] + chars[n & 63];
    }
    const rem = bytes.length - i;
    if (rem === 1) {
        const n = bytes[i] << 16;
        out += chars[(n >> 18) & 63] + chars[(n >> 12) & 63] + '==';
    } else if (rem === 2) {
        const n = (bytes[i] << 16) | (bytes[i + 1] << 8);
        out += chars[(n >> 18) & 63] + chars[(n >> 12) & 63] + chars[(n >> 6) & 63] + '=';
    }
    return out;
}

// === Validate Operations ===

function _validateLayout() {
    const scene = cc.director.getScene();
    if (!scene) return { success: false, error: 'No active scene' };
    const issues: any[] = [];
    const stack: any[] = [...scene.children];
    while (stack.length) {
        const node = stack.pop();
        // Button touch size check
        const btn = node.getComponent(cc.Button);
        if (btn && node.width < 44 && node.height < 44) {
            issues.push({ category: 'touch', severity: 'warning', node: node.name, message: `Button "${node.name}" touch area too small (${node.width}x${node.height}).` });
        }
        // Label font size check
        const label = node.getComponent(cc.Label);
        if (label && label.fontSize < 16) {
            issues.push({ category: 'font', severity: 'warning', node: node.name, message: `Label "${node.name}" has small font (${label.fontSize}px).` });
        }
        // Empty sprite check
        const sprite = node.getComponent(cc.Sprite);
        if (sprite && !sprite.spriteFrame) {
            issues.push({ category: 'sprite', severity: 'info', node: node.name, message: `Sprite "${node.name}" has no spriteFrame.` });
        }
        for (let i = node.childrenCount - 1; i >= 0; i--) stack.push(node.children[i]);
    }
    return { success: true, data: { issues, issueCount: issues.length }, message: issues.length === 0 ? 'No layout issues.' : `Found ${issues.length} layout issues.` };
}

function _validateReferences() {
    const scene = cc.director.getScene();
    if (!scene) return { success: false, error: 'No active scene' };
    const issues: any[] = [];
    const stack: any[] = [...scene.children];
    while (stack.length) {
        const node = stack.pop();
        const comps = node._components || [];
        for (const comp of comps) {
            const className = cc.js.getClassName(comp);
            if (className === 'cc.MissingScript' || className.indexOf('Missing') >= 0) {
                issues.push({ category: 'missing_script', severity: 'error', node: node.name, uuid: node.uuid, message: `Node "${node.name}" has a missing script.` });
            }
        }
        for (let i = node.childrenCount - 1; i >= 0; i--) stack.push(node.children[i]);
    }
    return { success: true, data: { issues, issueCount: issues.length }, message: issues.length === 0 ? 'No broken references.' : `Found ${issues.length} reference issues.` };
}

function _validateHierarchy() {
    const scene = cc.director.getScene();
    if (!scene) return { success: false, error: 'No active scene' };
    const issues: any[] = [];
    let totalNodes = 0;
    let maxDepth = 0;
    let maxChildren = 0;
    function walk(node: any, depth: number) {
        totalNodes++;
        if (depth > maxDepth) maxDepth = depth;
        if (node.childrenCount > maxChildren) maxChildren = node.childrenCount;
        if (depth > 10) issues.push({ category: 'deep_nesting', severity: 'warning', node: node.name, depth, message: `"${node.name}" nested ${depth} levels deep.` });
        if (node.childrenCount > 30) issues.push({ category: 'many_children', severity: 'warning', node: node.name, childCount: node.childrenCount, message: `"${node.name}" has ${node.childrenCount} children.` });
        for (let i = 0; i < node.childrenCount; i++) walk(node.children[i], depth + 1);
    }
    for (const child of scene.children) walk(child, 0);
    return {
        success: true,
        data: { issues, issueCount: issues.length, stats: { totalNodes, maxDepth, maxChildren } },
        message: `${totalNodes} nodes, max depth ${maxDepth}. ${issues.length} hierarchy issues.`
    };
}

/**
 * Check if the current scene has been saved to a .fire file.
 * When a scene is unsaved/new (no file path), calling scene:stash-and-save
 * will pop up a native "Save Scene" dialog, blocking the entire MCP server.
 * Use this check before attempting any save operation.
 */
function _isScenePersisted() {
    try {
        // Method 1: Check _Scene internal state for editing URL
        if (typeof _Scene !== 'undefined' && _Scene) {
            const url = (_Scene as any)._url || (_Scene as any).url || (_Scene as any)._editingUrl || '';
            if (url && url.length > 0 && url !== 'undefined') {
                return { success: true, data: { persisted: true, url } };
            }
        }

        // Method 2: Check if scene has a valid UUID that suggests persistence
        const scene = cc.director.getScene();
        if (scene && scene.uuid) {
            // In 2.x, persisted scenes have stable UUIDs; runtime scenes may have auto-generated ones
            // Check via _Scene.EditingInfo if available
            if (typeof _Scene !== 'undefined' && _Scene) {
                const editInfo = (_Scene as any).EditingInfo;
                if (editInfo && editInfo.url) {
                    return { success: true, data: { persisted: true, url: editInfo.url } };
                }
            }
        }

        // Method 3: Check Editor.remote if available in scene process
        try {
            const _Editor = (globalThis as any).Editor;
            if (_Editor && _Editor.remote && _Editor.remote.currentSceneUuid) {
                const uuid = _Editor.remote.currentSceneUuid;
                if (uuid && uuid.length > 5) {
                    return { success: true, data: { persisted: true, uuid } };
                }
            }
        } catch (_) {}

        return { success: true, data: { persisted: false } };
    } catch (e) {
        return { success: true, data: { persisted: false } };
    }
}

// ────────────────────── Exports ──────────────────────

module.exports = {
    // Scene — called by scene-handler.ts via SceneBridge
    'view_control': wrapAsyncHandler(_viewControl),
    'get_scene_info': wrapHandler(_getSceneInfo),
    'get_hierarchy': wrapHandler(_getHierarchy),
    'is_ready': wrapHandler(_isSceneReady),
    'is_scene_persisted': wrapHandler(_isScenePersisted),

    // Node — called by node-handler.ts via SceneBridge
    'node_find': wrapHandler(_findNode),
    'node_list': wrapHandler(_listNodes),
    'node_info': wrapHandler(_getNodeInfo),
    'node_tree': wrapHandler(_getNodeTree),
    'node_create': wrapHandler(_createNode),
    'node_delete': wrapHandler(_deleteNode),
    'node_modify': wrapHandler(_modifyNode),
    'node_move': wrapHandler(_moveNode),
    'node_duplicate': wrapHandler(_duplicateNode),

    // Component — called by component-handler.ts via SceneBridge
    'component_list': wrapHandler(_listComponents),
    'component_info': wrapHandler(_getComponentInfo),
    'component_add': wrapHandler(_addComponent),
    'component_remove': wrapHandler(_removeComponent),
    'component_set_property': wrapAsyncHandler(_setComponentProperty),
    'component_click_event': wrapHandler(_setupClickEvent),
    'component_batch_click_event': wrapHandler(_batchClickEvent),

    // Prefab — called by prefab-handler.ts via SceneBridge
    'prefab_create': wrapHandler(_createPrefab),
    'prefab_instantiate': handleInstantiatePrefab, // async — has its own event.reply
    'prefab_unlink': wrapHandler(_unlinkPrefab),
    'prefab_mode_info': wrapHandler(_prefabModeInfo),
    'prefab_edit_serialize': wrapHandler(_prefabEditSerialize),
    'prefab_instance_info': wrapHandler(_prefabInstanceInfo),

    // Animation — called by animation-handler.ts via SceneBridge
    'animation_query_clips': wrapHandler(_animationQueryClips),
    'animation_query_clip_info': wrapHandler(_animationQueryClipInfo),
    'animation_query_state': wrapHandler(_animationQueryState),
    'animation_play': wrapHandler(_animationPlay),
    'animation_pause': wrapHandler(_animationPause),
    'animation_resume': wrapHandler(_animationResume),
    'animation_stop': wrapHandler(_animationStop),

    // Spine — called by spine-handler.ts via SceneBridge
    'spine_info': wrapHandler(_spineInfo),
    'spine_list_animations': wrapHandler(_spineListAnimations),
    'spine_list_skins': wrapHandler(_spineListSkins),
    'spine_set_animation': wrapHandler(_spineSetAnimation),
    'spine_set_skin': wrapHandler(_spineSetSkin),
    'spine_set_property': wrapHandler(_spineSetProperty),

    // Label — called by font-handler.ts via SceneBridge
    'label_info': wrapHandler(_labelInfo),
    'label_list': wrapHandler(_labelList),
    'label_set_text': wrapHandler(_labelSetText),
    'label_set_font': wrapAsyncHandler(_labelSetFont),
    'label_set_style': wrapHandler(_labelSetStyle),
    'label_set_outline': wrapHandler(_labelSetOutline),
    'label_set_shadow': wrapHandler(_labelSetShadow),
    'label_batch_set_font': wrapAsyncHandler(_labelBatchSetFont),
    'label_batch_set_style': wrapHandler(_labelBatchSetStyle),

    // Composite — called by composite-handler.ts via SceneBridge
    'composite_create_button': wrapAsyncHandler(_compositeCreateButton),
    'composite_create_label': wrapHandler(_compositeCreateLabel),
    'composite_create_image': wrapHandler(_compositeCreateImage),
    'composite_setup_widget': wrapHandler(_compositeSetupWidget),
    'composite_batch_create': wrapHandler(_compositeBatchCreate),
    'composite_batch_create_button': wrapAsyncHandler(_compositeBatchCreateButton),
    'composite_batch_create_label': wrapHandler(_compositeBatchCreateLabel),
    'composite_batch_create_image': wrapAsyncHandler(_compositeBatchCreateImage),
    'composite_create_toggle': wrapAsyncHandler(_compositeCreateToggle),
    'composite_create_slider': wrapAsyncHandler(_compositeCreateSlider),
    'composite_create_progressbar': wrapAsyncHandler(_compositeCreateProgressBar),
    'composite_create_editbox': wrapAsyncHandler(_compositeCreateEditBox),
    'composite_create_scrollview': wrapHandler(_compositeCreateScrollView),
    'composite_create_pageview': wrapHandler(_compositeCreatePageView),
    'composite_create_richtext': wrapHandler(_compositeCreateRichText),
    'composite_create_layout': wrapHandler(_compositeCreateLayout),
    'composite_create_mask': wrapHandler(_compositeCreateMask),
    'composite_create_graphics': wrapHandler(_compositeCreateGraphics),
    'composite_create_spine': wrapAsyncHandler(_compositeCreateSpine),
    'composite_create_togglecontainer': wrapHandler(_compositeCreateToggleContainer),
    'composite_batch_create_toggle': wrapAsyncHandler(_compositeBatchCreateToggle),
    'composite_batch_create_slider': wrapAsyncHandler(_compositeBatchCreateSlider),
    'composite_batch_create_progressbar': wrapAsyncHandler(_compositeBatchCreateProgressBar),
    'composite_batch_create_editbox': wrapAsyncHandler(_compositeBatchCreateEditBox),

    // Builder — called by builder-handler.ts via SceneBridge
    'builder_build': wrapAsyncHandler(_builderBuild),

    // Capture — called by capture-handler.ts via SceneBridge
    'capture_scene_snapshot': wrapHandler(_captureSceneSnapshot),
    'capture_node_snapshot': wrapHandler(_captureNodeSnapshot),
    'capture_screenshot_content': wrapAsyncHandler(_captureScreenshotContent),

    // Validate — called by validate-handler.ts via SceneBridge
    'validate_layout': wrapHandler(_validateLayout),
    'validate_references': wrapHandler(_validateReferences),
    'validate_hierarchy': wrapHandler(_validateHierarchy),
};
