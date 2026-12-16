import * as http from 'http';
import * as fs from 'fs';
import * as path from 'path';
import { randomBytes } from 'crypto';
import { MCPServerSettings, ServerStatus, ToolDefinition, ToolConfig } from './types';
import { CocosTools } from './tools/cocos/cocos-tools';
import { getProjectPath, settingsFile, validateSettings } from './settings';
import { closePreview } from './tools/cocos/handlers/editor-handler';
import { MCPLogger } from './tools/cocos/utils/mcp-logger';
import { scanForDangerousFiles } from './tools/cocos/utils/file-guard';
import { SceneBridge } from './scene-bridge/bridge';
import { dlog } from './utils/debug-log';
import { isIP, Socket } from 'net';
import { networkInterfaces } from 'os';

// Save edits only for operations that change the open scene. Animation
// files and prefab editing have their own persistence paths.
const sceneEdits: Record<string, string[]> = {
    cocos_node: ['create','delete','modify','move','duplicate'],
    cocos_component: ['add','remove','set_property','click_event','batch_click_event'],
    cocos_prefab: ['instantiate','unlink','apply','revert'],
    cocos_spine: ['set_animation','set_skin','set_property'],
    cocos_label: ['set_text','set_font','set_style','set_outline','set_shadow','batch_set_font','batch_set_style'],
    cocos_builder: ['build'],
    cocos_template: ['apply']
};

const protocol = '2025-03-26';
const maxBody = 5 * 1024 * 1024;
const sessionId = () => randomBytes(16).toString('hex');

export class MCPServer {
    private readonly projectPath = getProjectPath();
    private readonly cocos = new CocosTools();
    private readonly catalogue = this.cocos.getTools().map(tool => ({ ...tool, name: 'cocos_' + tool.name }));
    private toolsList: ToolDefinition[] = this.catalogue;
    private httpServer?: http.Server;
    private starting?: Promise<void>;
    private boundPort = 0;
    private readonly sockets = new Set<Socket>();
    private readonly streams = new Map<string, http.ServerResponse>();
    private readonly sessions = new Map<string, number>();
    private timer?: NodeJS.Timeout;
    private generation = 0;
    private settings: MCPServerSettings;

    constructor(settings: MCPServerSettings) { this.settings = validateSettings(settings); }
    getSettings() { return { ...this.settings }; }
    getAvailableTools() { return this.toolsList; }
    getStatus(): ServerStatus {
        return {running: !!this.httpServer?.listening, port: this.boundPort || this.settings.port, clients: this.sessions.size};
    }
    updateEnabledTools(enabled: ToolConfig[]) {
        const names = new Set(enabled.map(t => t.category + '_' + t.name));
        this.toolsList = this.catalogue.filter(t => names.has(t.name));
        for (const stream of this.streams.values()) stream.write('event: message\ndata: {"jsonrpc":"2.0","method":"notifications/tools/list_changed"}\n\n');
    }

    async executeToolCall(toolName: string, args: any = {}) {
        if (!this.toolsList.some(t => t.name === toolName)) throw new Error('Unknown or disabled tool: ' + toolName);
        if (!args || typeof args !== 'object' || Array.isArray(args)) throw new Error('Expected an argument object.');
        args = { ...args };
        const currentProjectPath = getProjectPath();

        if (!currentProjectPath || this.projectPath !== currentProjectPath) {
            const msg = `PROJECT MISMATCH — Operation blocked!\nMCP server was started for: ${this.projectPath}\nEditor currently has open: ${currentProjectPath}\nFix: Open the correct project or restart the MCP plugin.`;
            console.error(`[MCPServer] ${msg}`);
            return { success: false, error: msg, projectMismatch: true, expectedProject: this.projectPath, actualProject: currentProjectPath };
        }

        if (args?.expectedProject && currentProjectPath) {
            if (typeof args.expectedProject !== 'string') throw new Error('Expected a project name or directory');
            const normalize = (value: string) => {
                const text = value.replace(/\\/g, '/').replace(/\/+$/, '');
                return process.platform === 'win32' ? text.toLowerCase() : text;
            };
            const expected = normalize(args.expectedProject);
            const actual = normalize(currentProjectPath);
            if (!actual.endsWith('/' + expected) && expected !== actual) {
                const msg = `PROJECT VALIDATION FAILED — Operation blocked!\nClient expected: ${args.expectedProject}\nEditor has open: ${currentProjectPath}`;
                console.error(`[MCPServer] ${msg}`);
                return { success: false, error: msg, projectMismatch: true, expectedProject: args.expectedProject, actualProject: currentProjectPath };
            }
            delete args.expectedProject;
        }

        const parts = toolName.split('_');
        const category = parts[0];
        const toolMethodName = parts.slice(1).join('_');

        const SCENE_TOOL_TIMEOUT = 30000;
        const SCENE_TOOL_NAMES = ['cocos_scene', 'cocos_node', 'cocos_component', 'cocos_builder', 'cocos_composite', 'cocos_prefab'];

        if (category === 'cocos') {
            const toolExecution = this.cocos.execute(toolMethodName, args);

            let result: any;
            if (SCENE_TOOL_NAMES.includes(toolName)) {
                let timer: NodeJS.Timeout;
                try {
                    result = await Promise.race([
                        toolExecution,
                        new Promise<never>((_, reject) =>
                            timer = setTimeout(() => reject(new Error(
                                `Scene operation timed out after ${SCENE_TOOL_TIMEOUT / 1000}s. The editor scene panel may be unresponsive. ` +
                                'Try reopening the scene (cocos_scene action:"open") or restarting the editor.'
                            )), SCENE_TOOL_TIMEOUT)
                        )
                    ]);
                } catch (timeoutErr: any) {
                    MCPLogger.info('MCPServer', `Tool ${toolName} timed out: ${timeoutErr.message}`);
                    return { success: false, error: timeoutErr.message, timedOut: true, instruction: 'Try: 1) Reopen the current scene, 2) Restart Cocos Creator if the problem persists.' };
                } finally { clearTimeout(timer); }
            } else {
                result = await toolExecution;
            }

            const action = args.action;
            const catalog = this.toolsList.find(t => t.name === toolName);
            if (typeof action === 'string' && catalog?.inputSchema?.properties?.action?.enum?.includes(action)
                && !(toolName === 'cocos_editor' && /^(console_|mcp_log_)/.test(action))) {
                MCPLogger.info('MCPServer', `${toolName}.${action} ${result?.success ? 'completed' : 'failed'}`);
            }
            if (result?.success && this.httpServer?.listening && (toolName === 'cocos_composite' || sceneEdits[toolName]?.includes(args.action))) {
                const IMMEDIATE_SAVE_ACTIONS = new Set(['add', 'remove', 'build']);
                if (IMMEDIATE_SAVE_ACTIONS.has(args?.action)) {
                    await this.doAutoSave();
                } else {
                    this.autoSaveScene();
                }
            }

            const SAFETY_REMINDER = 'NEVER directly edit .fire/.scene/.prefab/.anim/.meta files with file-writing tools. Always use cocos_* MCP tools.';

            if (result && typeof result === 'object') {
                result.warning = result.warning ? result.warning + ' | ' + SAFETY_REMINDER : SAFETY_REMINDER;

                const guard = scanForDangerousFiles(args);
                if (guard.detected) {
                    result.warning = result.warning + ' | ' + guard.guidance;
                }

                result.project = currentProjectPath;
            }

            return result;
        }

        throw new Error(`Tool ${toolName} not found`);
    }

    private autoSaveTimer: any = null;
    private static readonly AUTO_SAVE_DELAY = 1000;

    private autoSaveScene(): void {
        if (this.autoSaveTimer) clearTimeout(this.autoSaveTimer);
        this.autoSaveTimer = setTimeout(() => {
            this.autoSaveTimer = null;
            this.doAutoSave().catch(() => {});
        }, MCPServer.AUTO_SAVE_DELAY);
    }

    private async doAutoSave(): Promise<void> {
        try {
            // Check if the scene has been saved to a .fire file before attempting stash-and-save.
            // If the scene is unsaved/new, stash-and-save will pop up a native "Save Scene" dialog,
            // which blocks the entire MCP server until the user manually interacts with it.
            let persisted = false;
            try {
                const checkResult = await SceneBridge.call('is_scene_persisted', {}, 3000);
                persisted = checkResult?.data?.persisted === true;
            } catch (_) {
                // If the check itself fails, assume not persisted to be safe
                persisted = false;
            }

            // Leave new scenes dirty so Creator can ask the user to save them.
            if (!persisted || getProjectPath() !== this.projectPath) return;

            dlog('[MCPServer] Auto-save: sending scene:stash-and-save');
            if (typeof Editor !== 'undefined' && Editor.Ipc) {
                // In 2.x, scene save is handled by the scene panel (renderer process).
                // sendToPanel routes to the correct handler; sendToMain does not reach it.
                if (typeof Editor.Ipc.sendToPanel === 'function') {
                    Editor.Ipc.sendToPanel('scene', 'scene:stash-and-save');
                } else if (typeof Editor.Ipc.sendToAll === 'function') {
                    Editor.Ipc.sendToAll('scene:stash-and-save');
                }
            }
        } catch (e) {
            console.warn('[MCPServer] Auto-save failed:', e);
        }
    }

    public getInstructions(projectPath?: string): string {
        const p = projectPath ?? this.projectPath;
        return `Cocos Creator 2.x MCP Server — Connected to project: ${p}\n\n`
            + 'CRITICAL RULES:\n'
            + '1. ABSOLUTELY NEVER use file-writing tools (write_file, edit_file, sed, etc.) on .fire, .prefab, .anim, .meta files. These are serialized UUID-referenced assets — ANY direct text editing WILL corrupt them. ALWAYS use MCP tools (cocos_scene, cocos_node, cocos_component, cocos_animation).\n'
            + '2. PREFER db:// paths over UUIDs when referencing assets.\n'
            + '3. NEVER fabricate or guess UUIDs — always query via cocos_asset or cocos_scene.\n'
            + '4. If you see broken references, use cocos_validate to diagnose.\n'
            + '\n## QUICK REFERENCE\n\n'
            + '### Scene\n- Open/save/create → cocos_scene\n- Hierarchy → cocos_scene {action:"hierarchy"}\n- Validate → cocos_validate\n\n'
            + '### Node\n- CRUD → cocos_node\n- Info → cocos_node {action:"info"}\n- Subtree → cocos_node {action:"tree"}\n- Transform → cocos_node {action:"modify"}\n\n'
            + '### Component\n- Add/remove → cocos_component\n- Info → cocos_component {action:"info"}\n- Set property → cocos_component {action:"set_property"}\n- Click event → cocos_component {action:"click_event"}\n\n'
            + '### UI\n- Create button/label/image → cocos_composite\n- Build from JSON → cocos_builder\n- Template → cocos_template\n\n'
            + '### Prefab\n- Create/instantiate → cocos_prefab\n- Edit → cocos_prefab {action:"edit_enter"}\n\n'
            + '### Animation\n- Create/edit → cocos_animation\n- Preset → cocos_animation {action:"preset"}\n\n'
            + '### Assets & Editor\n- Find/query → cocos_asset\n- Project info → cocos_editor\n- Viewport → cocos_view\n\n'
            + '### Knowledge\n- Component props → cocos_knowledge {action:"component_properties"}\n- Tool guide → cocos_knowledge {action:"tool_guide"}\n\n'
            + '### Batch (3+ items → use batch)\n- UI elements → cocos_composite {action:"batch"}\n- Events → cocos_component {action:"batch_click_event"}\n- Buttons → cocos_composite {action:"batch_create_button"}\n';
    }

    start(): Promise<void> {
        if (!this.starting) {
            const generation = this.generation;
            this.starting = this.listen(generation).finally(() => {
                if (generation === this.generation) this.starting = undefined;
            });
        }
        return this.starting;
    }

    private async listen(generation: number) {
        if (this.httpServer?.listening) return;
        if (!path.isAbsolute(this.projectPath) || this.projectPath !== getProjectPath()) throw new Error('No active project');
        const host = this.settings.allowLanAccess ? '0.0.0.0' : '127.0.0.1';
        const last = Math.min(this.settings.port + 9, 65535);
        for (let port = this.settings.port; port <= last; port++) {
            const server = http.createServer((req, res) => {
                this.request(req, res).catch(() => {
                    if (!res.headersSent) res.writeHead(500);
                    res.end();
                });
            });
            server.on('connection', socket => {
                this.sockets.add(socket);
                socket.once('close', () => this.sockets.delete(socket));
            });
            try {
                await new Promise<void>((resolve, reject) => {
                    server.once('error', reject);
                    server.listen(port, host, () => { server.removeListener('error', reject); resolve(); });
                });
            } catch (err: any) {
                if (generation !== this.generation) return;
                if (port < last && ['EADDRINUSE', 'EACCES'].includes(err.code)) continue;
                throw err;
            }
            if (generation !== this.generation) { server.close(); return; }
            this.httpServer = server;
            this.boundPort = port;
            server.on('error', error => console.error('[MCP]', error.message));
            this.timer = setInterval(() => {
                for (const [id, lastSeen] of this.sessions) {
                    const stream = this.streams.get(id);
                    if (stream) stream.write(': ping\n\n');
                    else if (Date.now() - lastSeen > 300000) this.sessions.delete(id);
                }
            }, 30000);
            this.discovery(port);
            return;
        }
    }

    private discovery(port?: number) {
        try {
            const file = settingsFile('.mcp-port.json', this.projectPath);
            if (port) {
                fs.mkdirSync(path.dirname(file), {recursive: true});
                const base = 'http://127.0.0.1:' + port;
                const temp = file + '.' + sessionId();
                fs.writeFileSync(temp, JSON.stringify({port, url: base + '/mcp', health: base + '/health', pid: process.pid}), {flag:'wx'});
                fs.renameSync(temp, file);
            } else if (fs.existsSync(file)) {
                const saved = JSON.parse(fs.readFileSync(file, 'utf8'));
                if (saved.pid === process.pid && saved.port === this.boundPort) fs.unlinkSync(file);
            }
        } catch { console.warn('[MCP] Unable to update port discovery file.'); }
    }

    stop() {
        this.generation++;
        this.starting = undefined;
        if (this.boundPort) this.discovery();
        this.boundPort = 0;
        clearTimeout(this.autoSaveTimer);
        clearInterval(this.timer);
        this.httpServer?.close();
        this.httpServer = undefined;
        for (const stream of this.streams.values()) stream.end();
        for (const socket of this.sockets) socket.destroy();
        this.sockets.clear();
        this.streams.clear();
        this.sessions.clear();
        closePreview();
        MCPLogger.clear();
    }

    private allowed(req: http.IncomingMessage): boolean {
        const host = (req.headers.host || '').toLowerCase();
        const valid = new Set(['127.0.0.1', 'localhost']);
        if (this.settings.allowLanAccess) {
            for (const items of Object.values(networkInterfaces())) {
                for (const item of items || []) if (isIP(item.address) === 4) valid.add(item.address);
            }
        }
        if (![...valid].some(name => host === name || host === name + ':' + this.boundPort)) return false;
        const origin = req.headers.origin;
        if (origin === undefined) return true;
        try {
            const url = new URL(origin);
            return ['http:', 'https:'].includes(url.protocol) && valid.has(url.hostname) && url.origin === origin;
        } catch { return false; }
    }

    private async request(req: http.IncomingMessage, res: http.ServerResponse) {
        const send = (status: number, result?: unknown) => {
            res.writeHead(status, {'Content-Type': 'application/json'});
            res.end(result === undefined ? undefined : JSON.stringify(result));
        };
        if (!this.allowed(req)) return send(403, {error:'Forbidden host or origin'});
        if (req.headers.origin) res.setHeader('Access-Control-Allow-Origin', req.headers.origin);
        res.setHeader('Access-Control-Allow-Methods', 'GET, POST, DELETE, OPTIONS');
        res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Mcp-Session-Id, MCP-Protocol-Version, Last-Event-ID');
        res.setHeader('Access-Control-Expose-Headers', 'Mcp-Session-Id');
        if (req.method === 'OPTIONS') return send(204);
        const route = (req.url || '').split('?')[0];
        if (route === '/health' && req.method === 'GET') {
            return send(200, {status:'ok', transport:'streamable-http', protocolVersion:protocol, tools:this.toolsList.length, clients:this.sessions.size});
        }
        if (route === '/api/tools' && req.method === 'GET') {
            return send(200, {tools:this.toolsList.map(({name,description}) => ({
                name, description, category:'cocos', toolName:name.slice(6), apiPath:'/api/cocos/' + name.slice(6)
            }))});
        }
        const simple = /^\/api\/cocos\/([a-z_]+)$/.exec(route);
        if (route !== '/mcp' && !simple) return send(404, {error:'Not found'});
        let sid = req.headers['mcp-session-id'] as string;
        if (sid !== undefined && !this.sessions.has(sid)) return send(404, {error:'Unknown session'});
        if (sid) this.sessions.set(sid, Date.now());
        if (!simple && req.method === 'DELETE' && sid) {
            this.streams.get(sid)?.end();
            this.streams.delete(sid);
            this.sessions.delete(sid);
            return send(204);
        }
        if (!simple && req.method === 'GET') {
            if (!sid && this.sessions.size >= this.settings.maxConnections) return send(429);
            const transient = !sid;
            sid = sid || sessionId();
            this.sessions.set(sid, Date.now());
            this.streams.get(sid)?.end();
            this.streams.set(sid, res);
            res.once('close', () => {
                if (this.streams.get(sid) !== res) return;
                this.streams.delete(sid);
                if (transient) this.sessions.delete(sid);
            });
            res.writeHead(200, {'Content-Type':'text/event-stream', 'Cache-Control':'no-cache', 'Mcp-Session-Id':sid});
            res.write(': connected\n\n');
            return;
        }
        if (req.method !== 'POST') return send(405);
        if (!/^application\/json(?:\s*;|$)/i.test(req.headers['content-type'] || '')) return send(415);
        if (Number(req.headers['content-length']) > maxBody) return send(413);
        const chunks: Buffer[] = [];
        let size = 0;
        for await (const chunk of req) {
            size += chunk.length;
            if (size > maxBody) return send(413);
            chunks.push(chunk);
        }
        let msg: any;
        try { msg = JSON.parse(Buffer.concat(chunks).toString()); }
        catch { return send(400, {jsonrpc:'2.0', id:null, error:{code:-32700, message:'Parse error'}}); }
        if (simple) {
            const tool = 'cocos_' + simple[1];
            try { return send(200, {success:true, tool, result:await this.executeToolCall(tool, msg)}); }
            catch (err: any) { return send(400, {success:false, error:err.message}); }
        }
        const {id, method, params} = msg || {};
        const error = (code: number, message: string) => send(200, {jsonrpc:'2.0', id:id ?? null, error:{code,message}});
        if (msg?.jsonrpc !== '2.0' || typeof method !== 'string') return error(-32600, 'Invalid request');
        if (id === undefined) return send(202);
        let result: any;
        switch (method) {
            case 'initialize':
                if (!sid && this.sessions.size >= this.settings.maxConnections) return send(429);
                sid = sid || sessionId();
                this.sessions.set(sid, Date.now());
                res.setHeader('Mcp-Session-Id', sid);
                result = {
                    protocolVersion:protocol, capabilities:{tools:{listChanged:true}},
                    serverInfo:{name:'cocos2x-mcp-server', version:require('../package.json').version},
                    instructions:this.getInstructions()
                };
                break;
            case 'ping': result = {}; break;
            case 'tools/list': result = {tools:this.toolsList}; break;
            case 'tools/call': {
                if (typeof params?.name !== 'string') return error(-32602, 'Missing tool name');
                try {
                    const output = await this.executeToolCall(params.name, params.arguments);
                    const image = output?.image;
                    if (image) delete output.image;
                    const content: any[] = [{type:'text', text:JSON.stringify(output)}];
                    if (image?.data) content.push({type:'image', data:image.data, mimeType:image.mimeType || 'image/png'});
                    result = {content, isError:output?.success === false};
                } catch (err: any) { return error(-32602, err.message); }
                break;
            }
            default: return error(-32601, 'Method not found');
        }
        send(200, {jsonrpc:'2.0', id, result});
    }
}
