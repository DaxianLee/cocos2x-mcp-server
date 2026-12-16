import { getProjectPath } from '../../../settings';

// Keep local identifiers and credentials out of diagnostics and exported settings.
// Match nested preference paths, environment variables, HTTP headers and camelCase keys.
const MASK = '[redacted]';
const sensitiveName = /(?:authorization|auth|bearer|cookies?|password|passwd|passphrase|pwd|tokens?|secret(?:accesskey|key)?|apikey|accesskey(?:id)?|privatekey|signingkey|credentials?|databaseurl|dburl|connectionstring|sessionid|clientkey|keystorepass)$/i;

function isSensitive(path: string): boolean {
    if (/password|passphrase|credential|secret|token|cookie|authorization|(?:private|api|access|signing|client)[-_ ]?key|certificate|keystore|^__proto__$/i.test(path)) return true;
    return path.split(/[.[\]/\\:]+/).some(key => sensitiveName.test(key.replace(/[^a-z0-9]/gi, '')));
}

export function hideLocalPaths(text: string): string {
    const root = getProjectPath();
    if (typeof root === 'string' && root.length > 1) {
        for (const spelling of new Set([root, root.replace(/\\/g, '/'), root.replace(/\\/g, '\\\\')])) {
            text = text.split(spelling).join('.');
        }
    }
    return text.replace(/(?:\/(?:Users|home)\/|[a-z]:[\\/]+Users[\\/]+)[^/\\\r\n"']+/gi, '~');
}

// The tail may start in the middle of a block. Never expose a fragment up to an orphan end marker.
export function redactKeyBlocks(text: string): string {
    const marker = /-----(BEGIN|END) [A-Z0-9 ]{0,64}PRIVATE KEY(?: BLOCK)?-----/gi;
    let start = 0;
    let hidden = false;
    let clean = '';
    for (const match of text.matchAll(marker)) {
        const index = match.index!;
        if (match[1].toUpperCase() === 'BEGIN') {
            if (!hidden) clean += text.slice(start, index) + MASK;
            hidden = true;
        } else {
            if (!hidden) clean += MASK;
            hidden = false;
            start = index + match[0].length;
        }
    }
    return hidden ? clean : clean + text.slice(start);
}

// Scrub before splitting, truncating, filtering or searching a log. A private key may span lines.
export function redactLog(text: string): string {
    return hideLocalPaths(redactKeyBlocks(text)
        .replace(/\b(?:Bearer|Basic)[ \t]+[^\s"',;]+/gi, MASK)
        .replace(/(\b[a-z][a-z0-9+.-]{0,31}:\/\/)[^/\s@"']+@/gi, '$1' + MASK + '@')
        .replace(/\b(?:gh[pousr]_|github_pat_|sk-(?:proj-)?|npm_|xox[baprs]-)[a-z0-9_-]{16,}\b/gi, MASK)
        .replace(/\beyJ[\w-]+\.[\w-]+\.[\w-]+/g, MASK)
        .replace(/\b(?:AKIA|ASIA)[A-Z0-9]{16}\b/g, MASK)
        .replace(/[^\r\n]+/g, line => {
            // Drop the rest of a sensitive line, including quotes, spaces and escaped JSON.
            const keys = /\b[\w.-]{1,128}(?:\\?["'])?[ \t]*[:=][ \t]*/g;
            let match: RegExpExecArray | null;
            while ((match = keys.exec(line))) {
                if (isSensitive(match[0])) return line.slice(0, keys.lastIndex) + MASK;
            }
            return line;
        }));
}

// Keep the 2.x convention of omitting private fields from project_settings.
// A custom extension may use [{name, value}] instead of a settings object.
export function publicSettings(value: unknown, depth = 0): unknown {
    if (depth > 32) return MASK;
    if (typeof value === 'string') return redactLog(value);
    if (Array.isArray(value)) return value.map(item => publicSettings(item, depth + 1));
    if (value === null || typeof value !== 'object') return value;
    const record = value as Record<string, unknown>;
    const named = [record.name, record.key].some(key => typeof key === 'string' && isSensitive(key));
    const result: Record<string, unknown> = {};
    for (const [key, entry] of Object.entries(record)) {
        if (isSensitive(key) || (named && /^value$/i.test(key))) continue;
        result[hideLocalPaths(key)] = publicSettings(entry, depth + 1);
    }
    return result;
}
