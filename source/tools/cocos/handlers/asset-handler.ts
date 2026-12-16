/**
 * Asset Handler — cocos_asset (Cocos Creator 2.x)
 * Uses Editor.assetdb callback-style API directly.
 *
 * Actions: query_info, search, find_by_name, create, copy, move, delete, save,
 *          reimport, set_image_import_type, set_image_sprite_frame, import, import_folder, refresh,
 *          query_path, query_uuid, query_url, set_sprite_border
 */

import { projectFile, assetUrl, replaceAssetJson } from '../utils/project-files';
import { getProjectPath } from '../../../settings';
import { ToolResponse, ToolDefinition } from '../../../types';
import { validateArgs, ActionDef, guideHint } from '../utils/param-validator';
import * as fs from 'fs';
import * as path from 'path';

declare const Editor: any;

type ImageImportType = 'raw' | 'sprite';
const IMAGE_IMPORT_TYPES = ['raw', 'sprite', 'Raw', 'Sprite'];

const ACTION_PARAMS: Record<string, ActionDef> = {
    query_info: { required: ['url'] },
    search: { optional: ['type', 'folder'] },
    find_by_name: { required: ['name'], optional: ['type', 'folder'] },
    create: { required: ['url'], optional: ['content', 'overwrite'] },
    copy: { required: ['source', 'target'] },
    move: { required: ['source', 'target'] },
    delete: { required: ['url'] },
    save: { required: ['url', 'content'] },
    reimport: { required: ['url'] },
    set_image_import_type: { required: ['url', 'importType'], enums: { importType: IMAGE_IMPORT_TYPES } },
    set_image_sprite_frame: { required: ['url'] },
    import: { required: ['sourcePath', 'targetFolder'] },
    import_folder: { required: ['sourcePath', 'targetFolder'] },
    refresh: { optional: ['folder'] },
    query_path: { required: ['url'] },
    query_uuid: { required: ['url'] },
    query_url: { required: ['uuid'] },
    set_sprite_border: { required: ['url'], optional: ['top', 'bottom', 'left', 'right'] },
};

interface AssetDbInfo {
    uuid: string;
    url: string;
    path: string;
    type: string;
    isSubAsset: boolean;
}

// A folder import must not silently bring local configuration or signing material into assets.
function privateFile(name: string) {
    return /^(?:credentials?|id_(?:rsa|dsa|ecdsa|ed25519)|secrets?|\.env)(?:\.|$)|\.(?:pem|der|p12|pfx|ppk|key|jks|keystore|mobileprovision|env)$/i.test(name);
}
function validateImportSource(file: string, directory: boolean) {
    if (typeof file !== 'string' || !path.isAbsolute(file) || file.split(/[\\/]/).some(part=>part.startsWith('.')) &&
        !path.resolve(file).startsWith(getProjectPath() + path.sep)) throw new Error('Choose an absolute path outside hidden folders');
    const project = getProjectPath();
    const absolute = path.resolve(file);
    const base = absolute.startsWith(project + path.sep) ? project : path.parse(absolute).root;
    if (absolute === base || absolute === project || project.startsWith(absolute + path.sep)) throw new Error('Select a specific asset or folder');
    let current = base;
    for (const name of path.relative(base, absolute).split(path.sep)) {
        current = path.join(current, name);
        if (privateFile(name) || name.startsWith('.') || fs.lstatSync(current).isSymbolicLink()) throw new Error('Private or linked paths cannot be imported');
    }
    const stat = fs.lstatSync(absolute);
    if (directory ? !stat.isDirectory() : !stat.isFile()) throw new Error('Expected an ordinary asset');
}

// Creator 2.x uses synchronous lookups in the main process and callback APIs for writes.

function assetdbQueryAssets(pattern: string, type?: string): Promise<any[]> {
    return new Promise((resolve) => {
        try {
            const aliases: Record<string, string> = {
                'cc.Texture2D':'texture', 'cc.ImageAsset':'texture', 'cc.SceneAsset':'scene',
                'cc.SpriteFrame':'sprite-frame', 'cc.Prefab':'prefab', 'cc.AnimationClip':'animation-clip'
            };
            const ccType = type && type !== 'all' ? aliases[type] || type : null;
            Editor.assetdb.queryAssets(pattern, ccType, (err: any, results: any[]) => {
                if (err) { resolve([]); return; }
                resolve(results || []);
            });
        } catch { resolve([]); }
    });
}

function assetdbQueryInfoByUuid(uuid: string): Promise<any | null> {
    return new Promise((resolve) => {
        try {
            if (typeof Editor.assetdb.assetInfoByUuid === 'function') {
                return resolve(Editor.assetdb.assetInfoByUuid(uuid) || null);
            }
            Editor.assetdb.queryInfoByUuid(uuid, (err: any, info: any) => {
                if (err || !info) { resolve(null); return; }
                resolve(info);
            });
        } catch { resolve(null); }
    });
}

function assetdbQueryUuidByUrl(url: string): Promise<string | null> {
    return new Promise((resolve) => {
        try {
            // 2.x: synchronous urlToUuid
            if (typeof Editor.assetdb.urlToUuid === 'function') {
                const uuid = Editor.assetdb.urlToUuid(url);
                resolve(uuid || null);
                return;
            }
            // Fallback: queryInfoByUrl
            if (typeof Editor.assetdb.queryInfoByUrl === 'function') {
                Editor.assetdb.queryInfoByUrl(url, (err: any, info: any) => {
                    if (err || !info || !info.uuid) { resolve(null); return; }
                    resolve(info.uuid);
                });
                return;
            }
            resolve(null);
        } catch { resolve(null); }
    });
}

function assetdbQueryUrlByUuid(uuid: string): Promise<string | null> {
    return new Promise((resolve) => {
        try {
            if (typeof Editor.assetdb.uuidToUrl === 'function') return resolve(Editor.assetdb.uuidToUrl(uuid) || null);
            Editor.assetdb.queryUrlByUuid(uuid, (err: any, url: string) => {
                if (err || !url) { resolve(null); return; }
                resolve(url);
            });
        } catch { resolve(null); }
    });
}

function assetdbQueryPathByUrl(url: string): Promise<string | null> {
    return new Promise((resolve) => {
        try {
            if (typeof Editor.assetdb.assetInfo === 'function') return resolve(Editor.assetdb.assetInfo(url)?.path || null);
            Editor.assetdb.queryPathByUrl(url, (err: any, fspath: string) => {
                if (err || !fspath) { resolve(null); return; }
                resolve(fspath);
            });
        } catch { resolve(null); }
    });
}

function assetdbCreateAsset(url: string, content: string): Promise<{ uuid: string; url: string } | null> {
    return new Promise((resolve) => {
        try {
            Editor.assetdb.create(url, content, (err: any, results: any[]) => {
                if (err) { resolve(null); return; }
                const item = Array.isArray(results) ? results[0] : results;
                resolve(item ? { uuid: item.uuid, url: item.url } : null);
            });
        } catch { resolve(null); }
    });
}

function assetdbSaveExists(url: string, content: string): Promise<boolean> {
    return new Promise((resolve) => {
        try {
            Editor.assetdb.saveExists(url, content, (err: any) => {
                resolve(!err);
            });
        } catch { resolve(false); }
    });
}

function assetdbMove(srcUrl: string, destUrl: string): Promise<boolean> {
    return new Promise((resolve) => {
        try {
            Editor.assetdb.move(srcUrl, destUrl, (err: any) => {
                resolve(!err);
            });
        } catch { resolve(false); }
    });
}

function assetdbDelete(urls: string[]): Promise<boolean> {
    return new Promise((resolve) => {
        try {
            Editor.assetdb.delete(urls, (err: any) => {
                resolve(!err);
            });
        } catch { resolve(false); }
    });
}

function assetdbRefresh(url: string): Promise<boolean> {
    return new Promise((resolve) => {
        try {
            Editor.assetdb.refresh(url, (err: any) => {
                resolve(!err);
            });
        } catch { resolve(false); }
    });
}

function assetdbImport(rawFiles: string[], destUrl: string): Promise<any[]> {
    return new Promise((resolve) => {
        try {
            Editor.assetdb.import(rawFiles, destUrl, (err: any, results: any[]) => {
                if (err) { resolve([]); return; }
                resolve(results || []);
            });
        } catch { resolve([]); }
    });
}

export class AssetHandler {
    private readonly imageImports = new Map<string, Promise<ToolResponse>>();

    readonly actions = ACTION_PARAMS;

    getToolDefinition(): ToolDefinition {
        return {
            name: 'asset',
            description: 'Asset operations — query/search/create/delete assets, path-UUID conversion, sprite border.\nCommon: query_uuid, find_by_name, search, create, delete, set_sprite_border.\nset_image_import_type: Switch a source image between Raw and Sprite in place, preserving the Texture UUID. set_image_sprite_frame selects Sprite.\nset_sprite_border: Set nine-patch border on a texture for SLICED mode.\nExample: {action:"set_sprite_border", url:"db://assets/textures/btn.png", top:10, bottom:10, left:15, right:15}',
            inputSchema: {
                type: 'object',
                properties: {
                    action: {
                        type: 'string',
                        enum: Object.keys(ACTION_PARAMS),
                        description: 'Asset action to perform'
                    },
                    url: { type: 'string', description: 'Asset URL, e.g. "db://assets/textures/bg.png"' },
                    uuid: { type: 'string', description: 'Asset UUID' },
                    importType: { type: 'string', enum: IMAGE_IMPORT_TYPES, description: 'Target image import mode for set_image_import_type (raw or sprite)' },
                    type: { type: 'string', description: 'Type filter, e.g. "cc.ImageAsset", "cc.Prefab", "all"', default: 'all' },
                    folder: { type: 'string', description: 'Search folder, e.g. "db://assets/textures"' },
                    name: { type: 'string', description: 'Name pattern for find_by_name' },
                    content: { type: 'string', description: 'File content for create/save' },
                    source: { type: 'string', description: 'Source path for copy/move' },
                    target: { type: 'string', description: 'Target path for copy/move' },
                    overwrite: { type: 'boolean', description: 'Overwrite existing file', default: false },
                    sourcePath: { type: 'string', description: 'External file path for import' },
                    targetFolder: { type: 'string', description: 'Target folder for import' },
                    top: { type: 'number', description: 'Border top for nine-patch (set_sprite_border)' },
                    bottom: { type: 'number', description: 'Border bottom for nine-patch (set_sprite_border)' },
                    left: { type: 'number', description: 'Border left for nine-patch (set_sprite_border)' },
                    right: { type: 'number', description: 'Border right for nine-patch (set_sprite_border)' },
                },
                required: ['action']
            }
        };
    }

    async execute(args: any): Promise<ToolResponse> {
        const validationError = validateArgs(args, 'asset', ACTION_PARAMS);
        if (validationError) return validationError;

        const { action } = args;

        try {
            const checked = (url: string, allowRoot = false) => projectFile(
                path.join(getProjectPath(), assetUrl(url, allowRoot).slice('db://'.length)), '');
            if (['create','delete','save','reimport','set_image_import_type','set_image_sprite_frame','set_sprite_border'].includes(action)) {
                assetUrl(args.url);
                if (getProjectPath()) checked(args.url);
            }
            if (['create','save'].includes(action) && /\.(?:fire|prefab|anim|meta)$/i.test(args.url)) {
                throw new Error('Use the dedicated scene, prefab, animation or texture action for serialized assets.');
            }
            if (action==='refresh' && args.folder) checked(args.folder,true);
            if (['copy','move'].includes(action)) {
                checked(args.source);
                const target = checked(args.target);
                if (fs.existsSync(target)) throw new Error('Target already exists');
                if (/\.meta$/i.test(args.source) || /\.meta$/i.test(args.target)) throw new Error('Cannot move or copy metadata');
            }
            if (action === 'import' || action === 'import_folder') {
                if (!args.targetFolder.startsWith('db://')) args.targetFolder = 'db://assets/' + args.targetFolder;
                checked(args.targetFolder,true);
                validateImportSource(args.sourcePath,action === 'import_folder');
            }
            switch (action) {
                case 'query_info':
                    return await this.queryInfo(args.url);
                case 'search':
                    return await this.search(args.type, args.folder);
                case 'find_by_name':
                    return await this.findByName(args.name, args.type, args.folder);
                case 'create':
                    return await this.createAsset(args.url, args.content, args.overwrite);
                case 'copy':
                    return await this.copyAsset(args.source, args.target);
                case 'move':
                    return await this.moveAsset(args.source, args.target);
                case 'delete':
                    return await this.deleteAsset(args.url);
                case 'save':
                    return await this.saveAsset(args.url, args.content);
                case 'reimport':
                    return await this.reimport(args.url);
                case 'set_image_import_type':
                    return await this.setImageImportType(args.url, args.importType);
                case 'set_image_sprite_frame':
                    return await this.setImageImportType(args.url, 'sprite');
                case 'import':
                    return await this.importFile(args.sourcePath, args.targetFolder);
                case 'import_folder':
                    return await this.importFolder(args.sourcePath, args.targetFolder);
                case 'refresh':
                    return await this.refresh(args.folder);
                case 'query_path':
                    return await this.queryPath(args.url);
                case 'query_uuid':
                    return await this.queryUuid(args.url);
                case 'query_url':
                    return await this.queryUrl(args.uuid);
                case 'set_sprite_border':
                    return await this.setSpriteBorder(args.url, args.top, args.bottom, args.left, args.right);
                default:
                    return { success: false, error: `Unknown asset action: ${action}`, instruction: guideHint('asset') };
            }
        } catch (err: any) {
            return { success: false, error: `Asset action "${action}" failed: ${err.message}` };
        }
    }

    private async queryInfo(url: string): Promise<ToolResponse> {
        // Try as URL first, then as UUID
        let uuid = await assetdbQueryUuidByUrl(url);
        if (!uuid) {
            // Maybe it's already a UUID
            const info = await assetdbQueryInfoByUuid(url);
            if (info) {
                return { success: true, data: info, message: `Asset info for UUID: ${url}` };
            }
            return { success: false, error: `Asset not found: "${url}"` };
        }
        const info = await assetdbQueryInfoByUuid(uuid);
        if (!info) return { success: false, error: `Asset not found: "${url}"` };
        return { success: true, data: { ...info, uuid }, message: `Asset info for: ${url}` };
    }

    private async search(type?: string, folder?: string): Promise<ToolResponse> {
        const pattern = folder ? `${folder}/**/*` : 'db://assets/**/*';
        const results = await assetdbQueryAssets(pattern, type);
        const assets = results.map((item: any) => ({
            name: item.url?.split('/').pop() || '',
            uuid: item.uuid,
            url: item.url,
            type: item.type,
        }));
        return { success: true, data: { assets, count: assets.length }, message: `Found ${assets.length} asset(s).` };
    }

    private async findByName(name: string, type?: string, folder?: string): Promise<ToolResponse> {
        const pattern = folder ? `${folder}/**/*${name}*` : `db://assets/**/*${name}*`;
        const results = await assetdbQueryAssets(pattern, type);
        const assets = results.map((item: any) => ({
            name: item.url?.split('/').pop() || '',
            uuid: item.uuid,
            url: item.url,
            type: item.type,
        }));
        return { success: true, data: { assets, count: assets.length }, message: `Found ${assets.length} asset(s) matching "${name}".` };
    }

    private async createAsset(url: string, content?: string, overwrite?: boolean): Promise<ToolResponse> {
        if (overwrite !== undefined && typeof overwrite !== 'boolean') {
            return { success: false, error: 'overwrite must be a boolean' };
        }
        if (content !== undefined && typeof content !== 'string') {
            return { success: false, error: 'content must be a string' };
        }
        const existingUuid = await assetdbQueryUuidByUrl(url);
        const file = projectFile(path.join(getProjectPath(), assetUrl(url).slice(5)), '');
        if (!existingUuid && fs.existsSync(file)) {
            return { success: false, error: 'File already exists on disk. Refresh the asset database first.' };
        }
        if (existingUuid && overwrite !== true) {
            return { success: false, error: `Asset already exists: "${url}". Set overwrite=true to replace.` };
        }

        if (existingUuid) {
            if (typeof content !== 'string') return {success:false, error:'Provide content to overwrite an asset'};
            const saved = await assetdbSaveExists(url, content);
            if (saved) {
                return { success: true, data: { uuid: existingUuid, url }, message: `Asset overwritten: ${url}` };
            }
            return { success: false, error: `Failed to overwrite: "${url}"` };
        }

        const result = await assetdbCreateAsset(url, content || '');
        if (result) {
            return { success: true, data: result, message: `Asset created: ${url}` };
        }
        return { success: false, error: `Failed to create asset: "${url}"` };
    }

    private async copyAsset(source: string, target: string): Promise<ToolResponse> {
        // AssetDB.create expects text. Preserve the exact bytes and let Creator generate a new UUID.
        const sourcePath = await assetdbQueryPathByUrl(source);
        if (!sourcePath || !fs.existsSync(sourcePath)) {
            return { success: false, error: `Source asset not found: "${source}"` };
        }
        const destination = projectFile(path.join(getProjectPath(), assetUrl(target).slice(5)), '');
        fs.mkdirSync(path.dirname(destination), { recursive: true });
        fs.copyFileSync(projectFile(sourcePath, ''), destination, fs.constants.COPYFILE_EXCL);
        const refreshed = await assetdbRefresh(target);
        const uuid = refreshed && Editor.assetdb.urlToUuid(target);
        if (!uuid) return { success: false, error: 'File copied but not registered by Creator. Refresh the containing folder.' };
        return { success: true, data: { uuid, url: target }, message: 'Asset copied' };
    }

    private async moveAsset(source: string, target: string): Promise<ToolResponse> {
        const ok = await assetdbMove(source, target);
        if (ok) {
            return { success: true, data: { source, target }, message: `Asset moved: ${source} -> ${target}` };
        }
        return { success: false, error: `Failed to move asset from "${source}" to "${target}"` };
    }

    private async deleteAsset(url: string): Promise<ToolResponse> {
        const file = await assetdbQueryPathByUrl(url);
        if (!file) return {success:false, error:'Asset not found'};
        const ok = await assetdbDelete([url]);
        if (ok) {
            // The database callback can precede the OS moving the file to Trash.
            for (let i=0; i<50 && fs.existsSync(file); i++) await new Promise(resolve=>setTimeout(resolve,50));
            if (fs.existsSync(file)) return {success:false, error:'Deletion has not been confirmed on disk'};
        }
        if (ok) {
            return { success: true, data: { url }, message: `Asset deleted: ${url}` };
        }
        return { success: false, error: `Failed to delete asset: "${url}"` };
    }

    private async saveAsset(url: string, content: string): Promise<ToolResponse> {
        const ok = await assetdbSaveExists(url, content);
        if (ok) {
            return { success: true, data: { url }, message: `Asset saved: ${url}` };
        }
        return { success: false, error: `Failed to save asset: "${url}"` };
    }

    private async reimport(url: string): Promise<ToolResponse> {
        const ok = await assetdbRefresh(url);
        if (ok) {
            return { success: true, data: { url }, message: `Asset reimported: ${url}` };
        }
        return { success: false, error: `Failed to reimport: "${url}"` };
    }

    private async setImageImportType(url: unknown, requestedType: unknown): Promise<ToolResponse> {
        if (typeof url !== 'string' || !url.startsWith('db://assets/')) {
            return { success: false, error: 'Use the project image URL, e.g. db://assets/textures/bg.png.' };
        }
        const importType = typeof requestedType === 'string' && requestedType.toLowerCase();
        if (importType !== 'raw' && importType !== 'sprite') {
            return { success: false, error: 'importType must be raw or sprite.' };
        }

        // Serialize writes to the same image. A queued request reads fresh import settings.
        const previous = this.imageImports.get(url);
        const run = () => this.importImage(url, importType);
        const importing = previous ? previous.then(run, run) : run();
        this.imageImports.set(url, importing);
        try {
            return await importing;
        } finally {
            if (this.imageImports.get(url) === importing) this.imageImports.delete(url);
        }
    }

    private async importImage(url: string, importType: ImageImportType): Promise<ToolResponse> {
        const db = Editor.assetdb;
        const before: AssetDbInfo | null = db.assetInfo(url);
        if (!before?.uuid || !before.path || before.url !== url || before.type !== 'texture' || before.isSubAsset) {
            return { success: false, error: `Expected a source image at "${url}".` };
        }

        // In Creator 2.x the source asset itself owns the Texture2D UUID.
        const textureUuid = before.uuid;
        const meta = db.loadMetaByUuid(textureUuid)?.serialize();
        if (!meta || meta.uuid !== textureUuid || meta.importer !== 'texture') {
            return { success: false, error: `Creator did not return texture import settings for "${url}".` };
        }

        const querySpriteFrames = () => {
            const children: AssetDbInfo[] = db.subAssetInfosByUuid(textureUuid) ?? [];
            return children.filter(child => child.type === 'sprite-frame' && child.isSubAsset && child.uuid && child.url)
                .map(({ uuid, url }) => ({ uuid, url }));
        };
        const hasOriginalTexture = () => {
            const image: AssetDbInfo | null = db.assetInfo(url);
            return image?.uuid === textureUuid && image.url === url && image.path === before.path && image.type === 'texture';
        };
        const saveMeta = (settings: string) => new Promise<void>((resolve, reject) => {
            db.saveMeta(textureUuid, settings, (err: Error | null) => err ? reject(err) : resolve());
        });

        const previousImportType: string = meta.type;
        const changed = previousImportType !== importType;
        let spriteFrames = querySpriteFrames();
        const framesMatch = () => importType === 'sprite' ? spriteFrames.length > 0 : spriteFrames.length === 0;
        if (changed || !framesMatch()) {
            const snapshot = JSON.stringify(meta);
            const originalFrames = spriteFrames.map(frame => frame.uuid).sort();
            try {
                // AssetDB imports in place and calls back once sub-assets have been updated.
                await saveMeta(JSON.stringify({ ...meta, type: importType }));
                spriteFrames = querySpriteFrames();
                if (!hasOriginalTexture() || db.loadMetaByUuid(textureUuid)?.type !== importType || !framesMatch()) {
                    throw new Error(`Could not verify ${importType} import with the original Texture UUID ${textureUuid}.`);
                }
            } catch (error) {
                const reason = error instanceof Error ? error.message : String(error);
                if (!hasOriginalTexture()) {
                    return { success: false, error: `${reason} The original Texture no longer resolves at "${url}".` };
                }
                const currentType = db.loadMetaByUuid(textureUuid)?.type;
                if (currentType !== importType && currentType !== previousImportType) {
                    return { success: false, error: `${reason} Import settings changed externally during the operation.` };
                }
                try {
                    await saveMeta(snapshot);
                    const restoredFrames = querySpriteFrames().map(frame => frame.uuid).sort();
                    if (!hasOriginalTexture() || db.loadMetaByUuid(textureUuid)?.type !== previousImportType ||
                        JSON.stringify(restoredFrames) !== JSON.stringify(originalFrames)) {
                        throw new Error('Original texture settings or SpriteFrame UUIDs differ.');
                    }
                } catch (restoreError) {
                    return { success: false, error: `${reason} Could not restore the original import: ${restoreError}.` };
                }
                return { success: false, error: `${reason} Original import restored.` };
            }
        }
        return {
            success: true,
            data: { url, uuid: textureUuid, textureUuid, previousImportType, importType, changed, spriteFrames },
        };
    }

    private async importFile(sourcePath: string, targetFolder: string): Promise<ToolResponse> {
        if (!fs.existsSync(sourcePath)) {
            return { success: false, error: `Source file not found: "${sourcePath}"` };
        }
        const destination = targetFolder.replace(/\/$/,'') + '/' + path.basename(sourcePath);
        const file = projectFile(path.join(getProjectPath(),assetUrl(destination).slice(5)), '');
        if (fs.existsSync(file)) return {success:false,error:'Import target already exists'};
        const results = await assetdbImport([sourcePath], targetFolder);
        if (results.length > 0 && fs.existsSync(file)) {
            return {
                success: true,
                data: { imported: results.map((r: any) => ({ uuid: r.uuid, url: r.url })) },
                message: `Imported ${results.length} file(s) to ${targetFolder}`
            };
        }
        return { success: false, error: `Failed to import "${sourcePath}" to "${targetFolder}"` };
    }

    private async importFolder(sourcePath: string, targetFolder: string): Promise<ToolResponse> {
        sourcePath = sourcePath.replace(/\\/g, '/');
        if (!fs.existsSync(sourcePath)) {
            return { success: false, error: `Source folder not found: "${sourcePath}"` };
        }
        if (!fs.statSync(sourcePath).isDirectory()) {
            return { success: false, error: `Source is not a directory: "${sourcePath}". Use action "import" for single files.` };
        }

        const projectPath = getProjectPath();
        if (!projectPath) return { success: false, error: 'Cannot determine project path' };

        const targetAbsolute = path.join(projectPath, targetFolder.slice('db://'.length));

        try {
            projectFile(targetAbsolute, '');
            const relative = path.relative(fs.realpathSync(sourcePath), path.resolve(targetAbsolute));
            if (!relative || (!relative.startsWith('..' + path.sep) && relative !== '..' && !path.isAbsolute(relative))) {
                throw new Error('Destination cannot be inside the imported folder');
            }
            const files: Array<[string,string]> = [];
            const folders: string[] = [];
            this.planFolder(sourcePath, targetAbsolute, files, folders);
            for (const folder of folders) fs.mkdirSync(folder, {recursive:true});
            for (const [src,dest] of files) fs.copyFileSync(src, dest, fs.constants.COPYFILE_EXCL);
            const copyCount = files.length;
            const refreshUrl = targetFolder.startsWith('db://') ? targetFolder : `db://assets/${targetFolder}`;
            if (!await assetdbRefresh(refreshUrl)) throw new Error('Asset database refresh failed');

            return {
                success: true,
                message: `Folder imported: ${copyCount} files copied to ${refreshUrl}. Asset pipeline triggered.`,
                data: { sourcePath, targetFolder: refreshUrl, filesCopied: copyCount }
            };
        } catch (err: any) {
            return { success: false, error: `Folder import failed: ${err.message}` };
        }
    }

    private async refresh(folder?: string): Promise<ToolResponse> {
        const url = folder || 'db://assets';
        const ok = await assetdbRefresh(url);
        if (ok) {
            return { success: true, message: `Refreshed: ${url}` };
        }
        return { success: false, error: `Failed to refresh: "${url}"` };
    }

    private async queryPath(url: string): Promise<ToolResponse> {
        const fspath = await assetdbQueryPathByUrl(url);
        if (fspath) {
            return { success: true, data: { url, path: fspath } };
        }
        return { success: false, error: `Cannot resolve path for: "${url}"` };
    }

    private async queryUuid(url: string): Promise<ToolResponse> {
        const uuid = await assetdbQueryUuidByUrl(url);
        if (uuid) {
            return { success: true, data: { url, uuid } };
        }
        return { success: false, error: `Cannot resolve UUID for: "${url}"` };
    }

    private async queryUrl(uuid: string): Promise<ToolResponse> {
        const url = await assetdbQueryUrlByUuid(uuid);
        if (url) {
            return { success: true, data: { uuid, url } };
        }
        return { success: false, error: `Cannot resolve URL for UUID: "${uuid}"` };
    }

    private async setSpriteBorder(url: string, top?: number, bottom?: number, left?: number, right?: number): Promise<ToolResponse> {
        // Resolve the .meta file path for the texture asset
        // url should be like "db://assets/textures/btn-normal.png"
        let metaFsPath: string | null = null;

        // Get filesystem path via Editor.assetdb
        if (typeof Editor.assetdb.urlToFspath === 'function') {
            try {
                const fspath = Editor.assetdb.urlToFspath(url);
                if (fspath) metaFsPath = fspath + '.meta';
            } catch (_) {}
        }
        if (!metaFsPath) {
            const fsResult = await assetdbQueryPathByUrl(url);
            if (fsResult) metaFsPath = fsResult + '.meta';
        }
        if (!metaFsPath || !fs.existsSync(metaFsPath)) {
            return { success: false, error: `Cannot find .meta file for "${url}". Make sure the URL points to an image asset (e.g. "db://assets/textures/btn.png").` };
        }

        // Read and parse meta file
        let meta: any;
        try {
            meta = JSON.parse(fs.readFileSync(metaFsPath, 'utf-8'));
        } catch (e: any) {
            return { success: false, error: `Failed to parse meta file: ${e.message}` };
        }

        // Find the sprite-frame subMeta entry
        const subMetas = meta.subMetas;
        if (!subMetas || typeof subMetas !== 'object') {
            return { success: false, error: `No subMetas found in "${url}" — is this a texture/image asset?` };
        }

        const subKeys = Object.keys(subMetas);
        if (subKeys.length === 0) {
            return { success: false, error: `No sprite-frame sub-assets found in "${url}".` };
        }

        // Update border values on all sprite-frame sub-assets
        const updated: string[] = [];
        for (const key of subKeys) {
            const sub = subMetas[key];
            if (sub.importer !== 'sprite-frame') continue;
            if (top !== undefined) sub.borderTop = top;
            if (bottom !== undefined) sub.borderBottom = bottom;
            if (left !== undefined) sub.borderLeft = left;
            if (right !== undefined) sub.borderRight = right;
            updated.push(key);
        }

        if (updated.length === 0) {
            return { success: false, error: `No sprite-frame entries found in subMetas of "${url}".` };
        }

        // Write back meta file
        try {
            replaceAssetJson(metaFsPath, '.meta', meta);
        } catch (e: any) {
            return { success: false, error: `Failed to write meta file: ${e.message}` };
        }

        // Refresh asset to reimport with new borders
        await assetdbRefresh(url);

        return {
            success: true,
            data: {
                url,
                updated: updated,
                borderTop: top,
                borderBottom: bottom,
                borderLeft: left,
                borderRight: right,
            },
            message: `Nine-patch border set on "${url}" (${updated.join(', ')}). Top=${top ?? 'unchanged'}, Bottom=${bottom ?? 'unchanged'}, Left=${left ?? 'unchanged'}, Right=${right ?? 'unchanged'}. Asset refreshed.`
        };
    }

    // Check the entire tree for conflicts before writing any part of the import.
    private planFolder(src: string, dest: string, files: Array<[string,string]>, folders: string[]): void {
        if (fs.existsSync(dest)) {
            if (!fs.statSync(dest).isDirectory()) throw new Error('Import directory conflicts with a file');
        } else folders.push(dest);
        const entries = fs.readdirSync(src);
        for (const entry of entries) {
            if (entry.startsWith('.') || privateFile(entry) || /\.meta$/i.test(entry) || entry === 'node_modules') continue;
            const srcPath = path.join(src, entry);
            const destPath = path.join(dest, entry);
            const stat = fs.lstatSync(srcPath);
            if (stat.isSymbolicLink()) continue;
            projectFile(destPath, '');
            if (stat.isDirectory()) {
                this.planFolder(srcPath, destPath, files, folders);
            } else if (stat.isFile()) {
                if (fs.existsSync(destPath)) throw new Error('Import target already exists: ' + entry);
                files.push([srcPath, destPath]);
            }
        }
    }
}
