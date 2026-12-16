import * as path from 'path';
import * as fs from 'fs';
import {getProjectPath} from '../../../settings';

// Creator can read a clip or texture metadata while its previous refresh is still
// in flight. Publish complete JSON in one rename, without truncating the live file.
export function replaceAssetJson(file: string, suffix: '.anim' | '.meta', data: unknown): void {
    const target = projectFile(file, suffix);
    const stat = fs.statSync(target);
    if (!stat.isFile()) throw new Error('Expected a regular asset file');
    fs.accessSync(target, fs.constants.W_OK);
    const json = JSON.stringify(data, null, 2);
    const dir = fs.mkdtempSync(path.join(path.dirname(target), '.mcp-write-'));
    const pending = path.join(dir, 'content');
    try {
        fs.writeFileSync(pending, json, {encoding:'utf8', flag:'wx', mode:stat.mode & 0o777});
        fs.renameSync(pending, target);
    } finally {
        fs.rmSync(dir, {recursive:true, force:true});
    }
}

// AssetDB can return an absolute filename. Validate it again before direct I/O,
// including the nearest existing parent when the file has not been created yet.
export function projectFile(file: string, suffix: string, assetsOnly = true): string {
    const project = getProjectPath();
    if (!path.isAbsolute(project) || !path.isAbsolute(file) || !file.toLowerCase().endsWith(suffix)) {
        throw new Error('Invalid project file or extension');
    }
    const relative = path.relative(project, file);
    const parts = relative.split(path.sep);
    if (path.isAbsolute(relative) || !relative || parts[0] === '..' ||
        !((assetsOnly ? ['assets'] : ['assets','temp']).includes(parts[0]))) {
        throw new Error('Destination is outside the project asset or capture directory');
    }
    let current = project;
    for (const part of parts) {
        current = path.join(current, part);
        try {
            if (fs.lstatSync(current).isSymbolicLink()) throw new Error('Linked destinations are not supported');
        } catch (error: any) {
            if (error.code === 'ENOENT') break;
            throw error;
        }
    }
    return path.resolve(file);
}

export function assetUrl(value: string, allowRoot = false) {
    if (typeof value !== 'string' || !(value.startsWith('db://assets/') || (allowRoot && value === 'db://assets')) ||
        /[\\\0]|(?:^|\/)\.{1,2}(?:\/|$)|%2e|%2f|%5c/i.test(value) ||
        value.slice(5).split('/').some(part => part.startsWith('.') || /[:*?"<>|]/.test(part) || /[. ]$/.test(part)) ||
        (!allowRoot && !value.slice('db://assets/'.length).replace(/\//g,''))) {
        throw new Error('Expected a project asset URL under db://assets/');
    }
    return value;
}
