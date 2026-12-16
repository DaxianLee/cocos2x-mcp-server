import * as path from 'path';
import * as fs from 'fs';
import { MCPServerSettings, ToolManagerSettings, ToolConfiguration } from './types';

export const DEFAULT_SETTINGS: MCPServerSettings = {
    port: 4000, autoStart: false, allowLanAccess: false, maxConnections: 10
};

export function getProjectPath(): string {
    const editor = (globalThis as any).Editor;
    // Both forms occur in Creator 2.4 packages, depending on the host process.
    return editor?.projectPath || editor?.Project?.path || editor?.remote?.projectPath || '';
}

export function settingsFile(name: 'project.json' | 'mcp-server.json' | 'tool-manager.json' | '.mcp-port.json', root = getProjectPath()) {
    if (!path.isAbsolute(root)) throw new Error('Creator project path is unavailable.');
    const folder = path.join(root, 'settings');
    const file = path.join(folder, name);
    for (const entry of [folder, file]) {
        try {
            if (fs.lstatSync(entry).isSymbolicLink()) throw new Error('Linked settings are not supported.');
        } catch (error: any) {
            if (error.code !== 'ENOENT') throw error;
        }
    }
    return file;
}

function write(name: 'mcp-server.json' | 'tool-manager.json', data: unknown) {
    const file = settingsFile(name);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    const temp = fs.mkdtempSync(path.join(path.dirname(file), '.mcp-'));
    try {
        fs.writeFileSync(path.join(temp, 'settings'), JSON.stringify(data, null, 2) + '\n', { mode: 0o600 });
        fs.renameSync(path.join(temp, 'settings'), file);
    } finally { fs.rmSync(temp, { recursive: true, force: true }); }
}

export function validateSettings(raw: Partial<MCPServerSettings>): MCPServerSettings {
    const {port, autoStart, maxConnections, allowLanAccess} = { ...DEFAULT_SETTINGS, ...raw };
    if (!Number.isInteger(port) || port < 1024 || port > 65535) throw new Error('Port must be 1024–65535');
    if (!Number.isInteger(maxConnections) || maxConnections < 1 || maxConnections > 100) throw new Error('Connection limit must be 1–100');
    return { port, maxConnections, autoStart: autoStart === true, allowLanAccess: allowLanAccess === true };
}

export function readSettings(): MCPServerSettings {
    const file = settingsFile('mcp-server.json');
    if (!fs.existsSync(file)) return { ...DEFAULT_SETTINGS };
    try { return validateSettings(JSON.parse(fs.readFileSync(file, 'utf8'))); }
    catch { console.warn('[MCP] Invalid settings, using local defaults.'); return { ...DEFAULT_SETTINGS }; }
}

export function saveSettings(settings: MCPServerSettings) { write('mcp-server.json', validateSettings(settings)); }

export function readToolManagerSettings(): ToolManagerSettings {
    const file = settingsFile('tool-manager.json');
    if (!fs.existsSync(file)) return {configurations: [], currentConfigId: '', maxConfigSlots: 5};
    const raw = JSON.parse(fs.readFileSync(file, 'utf8'));
    if (!Array.isArray(raw?.configurations)) throw new Error('Invalid tool profiles');
    return {configurations: raw.configurations.map(checkProfile), currentConfigId: raw.currentConfigId, maxConfigSlots: 5};
}

export function saveToolManagerSettings(settings: ToolManagerSettings) { write('tool-manager.json', settings); }
export function exportToolConfiguration(config: ToolConfiguration) { return JSON.stringify(config, null, 2); }

function checkProfile(config: any): ToolConfiguration {
    if (!config || typeof config.id !== 'string' || !config.id || typeof config.name !== 'string' || !config.name.trim()
        || !Array.isArray(config.tools) || !config.tools.every((t: any) =>
            t && typeof t.category === 'string' && typeof t.name === 'string' && typeof t.enabled === 'boolean')) {
        throw new Error('Invalid tool profile');
    }
    return config;
}

export function importToolConfiguration(json: string) { return checkProfile(JSON.parse(json)); }
