import * as fs from 'fs';
import { checkForUpdate } from './update-checker';
import { MCPServer } from './mcp-server';
import { getProjectPath, readSettings, saveSettings, validateSettings } from './settings';
import { ToolManager } from './tools/tool-manager';
import { MCPConfigManager as Config } from './mcp-config-manager';
import { ClientType, getConfigFilePath, MCP_CLIENTS } from './mcp-client-configs';

let server: MCPServer;
let tools: ToolManager;

function refreshTools() { server.updateEnabledTools(tools.getEnabledTools()); }
function currentId() { return tools.getCurrentConfiguration()!.id; }

function status() {
    const state = server.getStatus();
    const settings = server.getSettings();
    const portFallback = state.running && state.port !== settings.port
        ? { requestedPort: settings.port, actualPort: state.port } : null;
    return { ...state, settings, portFallback };
}

async function updateSettings(input: unknown) {
    const settings = validateSettings(input as any);
    const previous = server;
    const running = previous.getStatus().running;
    const next = new MCPServer(settings);
    next.updateEnabledTools(tools.getEnabledTools());
    previous.stop();
    try {
        if (running) await next.start();
        if (previous !== server) throw new Error('Extension unloaded');
        saveSettings(settings);
        server = next;
    } catch (e) {
        next.stop();
        if (running && previous === server) await previous.start();
        throw e;
    }
    return {success:true, settings};
}

function client(id: ClientType): ClientType {
    if (!Object.prototype.hasOwnProperty.call(MCP_CLIENTS, id)) throw new Error('Unknown MCP client');
    return id;
}
function serverName(value: string) {
    if (typeof value !== 'string' || !/^[a-z0-9_][a-z0-9_-]{0,127}$/i.test(value) || value in Object.prototype)
        throw new Error('Invalid server name');
    return value;
}
function connection(input: any, requireRunning = false) {
    const {running, port} = server.getStatus();
    if (requireRunning && !running) throw new Error('Start the server first');
    return Config.generateCocosServerConfig(port, serverName(input.serverName));
}
function changeProfile(change: () => unknown) {
    const result = change();
    refreshTools();
    return {success:true, result};
}

const actions: Record<string, (...args: any[]) => any> = {
    open: () => Editor.Panel.open('cocos2x-mcp-server'),
    'get-server-status': status,
    'start-server': async () => { await server.start(); return {success:true, ...status()}; },
    'stop-server': () => { server.stop(); return {success:true}; },
    'update-settings': updateSettings,
    'get-server-settings': () => server.getSettings(),
    'get-tools-list': () => server.getAvailableTools(),
    'get-tool-manager-state': () => tools.getToolManagerState(),
    'set-tools': changes => changeProfile(() => tools.updateToolStatusBatch(currentId(), changes)),
    'create-profile': name => changeProfile(() => tools.createConfiguration(name)),
    'rename-profile': name => changeProfile(() => tools.updateConfiguration(currentId(), {name})),
    'delete-profile': () => changeProfile(() => tools.deleteConfiguration(currentId())),
    'select-profile': id => changeProfile(() => tools.setCurrentConfiguration(id)),
    'export-profile': () => tools.exportConfiguration(currentId()),
    'import-profile': json => changeProfile(() => tools.setCurrentConfiguration(tools.importConfiguration(json).id)),
    'get-default-server-name': () => Config.projectServerName(getProjectPath()),
    'get-config-status': name => ({success:true, clients:Config.getConfigStatus(connection({serverName:name}))}),
    'generate-cli-commands': input => ({success:true, commands:Config.generateCLICommands({...connection(input), scope:input.scope})}),
    'generate-client-config': (id, input) => ({success:true, content:Config.generateConfigContent(client(id), connection(input))}),
    'add-to-client': (id, input) => Config.addServer(client(id), connection(input, true)),
    'remove-from-client': (id, name) => Config.removeServer(client(id), connection({serverName:name})),
    'add-to-all-clients': input => ({success:true, results:Object.fromEntries(Config.addToAllClients(connection(input, true)))}),
    'remove-from-all-clients': name => ({success:true, results:Object.fromEntries(Config.removeFromAllClients(connection({serverName:name})))}),
    'open-config-file': async file => {
        const known = (Object.keys(MCP_CLIENTS) as ClientType[]).some(id => {
            try { return getConfigFilePath(id) === file; } catch { return false; }
        });
        if (!known || !fs.statSync(file).isFile()) throw new Error('Unknown or missing client configuration');
        const error = await require('electron').shell.openPath(file);
        return {success:!error, message:error};
    }
};

// Creator 2.x passes a reply event before the payload. Keep IPC requests serial so
// a rapid save/stop pair cannot leave a second listener behind.
let pending = Promise.resolve();
export const messages: Record<string, Function> = {
    // This read-only request must never queue behind, or block, local server controls.
    'check-update': async (event: any, language: string, manual: boolean) => {
        const result = await checkForUpdate(language, manual === true);
        try { event?.reply?.(null, result); }
        catch { /* The originating panel may have closed during the network request. */ }
    }
};
for (const [name, action] of Object.entries(actions)) {
    messages[name] = (event: any, ...args: any[]) => {
        const epoch = lifecycle;
        pending = pending.then(async () => {
            if (epoch !== lifecycle) throw new Error('Extension unloaded');
            const result = await action(...args);
            event?.reply?.(null, result);
        }).catch(error => {
            if (event?.reply) event.reply(new Error(error.message));
            else Editor.error('[MCP]', error.message);
        });
    };
}
let lifecycle = 0;
export function load() {
    if (process.argv.includes('--build') || process.argv.includes('--compile')) return;
    tools = new ToolManager();
    server = new MCPServer(readSettings());
    refreshTools();
    if (server.getSettings().autoStart) {
        pending = server.start().catch(e => Editor.error('[MCP]', e.message));
    }
}

export function unload() {
    lifecycle++;
    server?.stop();
    server = undefined;
}
