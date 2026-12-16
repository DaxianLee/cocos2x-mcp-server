/**
 * Editor Handler — cocos_editor (Cocos Creator 2.x)
 * Provides project info, local MCP diagnostics, MCP log read/clear, editor info.
 *
 * 2.x differences:
 * - No Editor.Message — uses Editor.Ipc, Editor.Profile, direct fs reads
 * - No preferences-tools, server-tools, build-system — simplified set
 * - Project settings in settings/project.json
 */

import { getProjectPath, settingsFile } from '../../../settings';
import { ToolResponse, ToolDefinition } from '../../../types';
import { waitForPreviewScene } from '../utils/scene-state';
import { MCPLogger } from '../utils/mcp-logger';
import { publicSettings } from '../utils/privacy';
import { validateArgs, ActionDef, guideHint } from '../utils/param-validator';
import * as fs from 'fs';
import * as path from 'path';

declare const Editor: any;

// This window belongs only to this plugin instance. Never close an editor or user browser window.
let preview: any;
export function closePreview() {
    if (!preview || preview.isDestroyed()) return false;
    const window = preview;
    window.destroy();
    preview = undefined;
    return window.isDestroyed();
}

// Keep a stalled built-in server from leaving a hidden window or an unresolved tools/call.
// Only repeat a timed-out load, and only while this exact preview is still open.
async function loadPreview(window: any, url: string) {
    for (let attempt = 0; attempt < 2; attempt++) {
        if (window !== preview || window.isDestroyed()) throw new Error('Preview closed');
        let timer: NodeJS.Timeout;
        let timedOut = false;
        try {
            await Promise.race([
                window.loadURL(url),
                new Promise((_, reject) => {
                    timer = setTimeout(() => {
                        timedOut = true;
                        reject(new Error('Creator preview timed out'));
                    }, 10000);
                })
            ]);
            return;
        } catch (error) {
            if (!timedOut || window.isDestroyed()) throw error;
            window.webContents.stop();
            if (attempt) throw error;
            await new Promise(resolve => setTimeout(resolve, 500));
        } finally {
            clearTimeout(timer);
        }
    }
}

function previewPort() {
    const port = Number(Editor.PreviewServer?._previewPort);
    if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('Creator preview server is unavailable');
    return port;
}

// Project-specific extensions can put private keys in arbitrary nested settings.
function readProjectSettings(file: string) {
    try {
        return publicSettings(JSON.parse(fs.readFileSync(file, 'utf8'))) as Record<string, unknown>;
    } catch {
        throw new Error('Failed to read project settings. Check the local JSON file.');
    }
}

const ACTION_PARAMS: Record<string, ActionDef> = {
    project_info: {},
    project_settings: { optional: ['category'] },
    run: { optional: ['platform', 'port'] },
    stop: {},
    refresh_preview: {},
    console_logs: { optional: ['limit', 'logType'] },
    console_clear: {},
    mcp_log_read: { optional: ['lines', 'keyword'] },
    mcp_log_clear: {},
    editor_info: {},
};

export class EditorHandler {
    readonly actions = ACTION_PARAMS;

    getToolDefinition(): ToolDefinition {
        return {
            name: 'editor',
            description: 'Editor utilities — project info, local MCP diagnostics, run/stop/refresh preview.\nActions: project_info, project_settings, run, stop, refresh_preview, console_logs, console_clear, mcp_log_read, mcp_log_clear, editor_info.\nrun opens an isolated local preview. refresh_preview reloads the preview. stop closes only the plugin window. console_* and mcp_log_* share the in-memory MCP log.\nExample: {action:"run"} → edit something → {action:"refresh_preview"}',
            inputSchema: {
                type: 'object',
                properties: {
                    action: {
                        type: 'string',
                        enum: Object.keys(ACTION_PARAMS),
                        description: 'Editor action to perform'
                    },
                    category: { type: 'string', description: 'Settings category' },
                    platform: { type: 'string', description: 'Default: window. Use browser for an external browser tab, which stop cannot close.' },
                    port: { type: 'number', description: 'Optional expected port. Must match this project’s running preview server.' },
                    limit: { type: 'number', description: 'Max log entries to return' },
                    logType: { type: 'string', description: 'Log type filter: info, warn, debug, error' },
                    keyword: { type: 'string', description: 'Search keyword for logs' },
                    lines: { type: 'number', description: 'Number of log lines to read' },
                },
                required: ['action']
            }
        };
    }

    async execute(args: any): Promise<ToolResponse> {
        const validationError = validateArgs(args, 'editor', ACTION_PARAMS);
        if (validationError) return validationError;

        const { action } = args;

        try {
            switch (action) {
                case 'project_info':
                    return this.getProjectInfo();
                case 'project_settings':
                    return this.getProjectSettings(args.category);
                case 'run':
                    return await this.runPreview(args.platform, args.port);
                case 'stop':
                    return { success: true, data: { closed: closePreview() }, message: 'External tabs and the built-in preview server are left running.' };
                case 'refresh_preview':
                    return await this.refreshPreview();
                case 'console_logs':
                    return this.getConsoleLogs(args.limit, args.logType);
                case 'console_clear':
                    return this.clearConsole();
                case 'mcp_log_read':
                    return this.readMCPLog(args.lines, args.keyword);
                case 'mcp_log_clear':
                    return this.clearMCPLog();
                case 'editor_info':
                    return this.getEditorInfo();
                default:
                    return { success: false, error: `Unknown editor action: ${action}`, instruction: guideHint('editor') };
            }
        } catch (err: any) {
            return { success: false, error: `Editor action "${action}" failed: ${err.message}` };
        }
    }

    private getProjectInfo(): ToolResponse {
        try {
            const projectPath = getProjectPath() || 'unknown';
            const projectName = path.basename(projectPath);

            // Read project.json for design resolution
            let designResolution = { width: 960, height: 640 };
            try {
                const settingsPath = settingsFile('project.json');
                if (fs.existsSync(settingsPath)) {
                    const settings = readProjectSettings(settingsPath);
                    designResolution = {
                        width: Number(settings['design-resolution-width']) || 960,
                        height: Number(settings['design-resolution-height']) || 640,
                    };
                }
            } catch {}

            return {
                success: true,
                data: {
                    name: projectName,
                    path: projectPath,
                    engineVersion: '2.x',
                    designResolution,
                },
                message: `Project: ${projectName} (Cocos Creator 2.x)`
            };
        } catch (err: any) {
            return { success: false, error: `Failed to get project info: ${err.message}` };
        }
    }

    private getProjectSettings(category?: string): ToolResponse {
        try {
            const projectPath = getProjectPath();
            if (!projectPath) return { success: false, error: 'Cannot determine project path' };

            const settingsPath = settingsFile('project.json');
            if (!fs.existsSync(settingsPath)) {
                return { success: false, error: 'Project settings file not found' };
            }

            const settings = readProjectSettings(settingsPath);

            if (category) {
                // Filter by category prefix
                const filtered: any = {};
                for (const [key, value] of Object.entries(settings)) {
                    if (key.startsWith(category) || key.includes(category)) {
                        filtered[key] = value;
                    }
                }
                return { success: true, data: filtered };
            }

            return { success: true, data: settings };
        } catch (err: any) {
            return { success: false, error: `Failed to get project settings: ${err.message}` };
        }
    }

    private async runPreview(platform = 'window', port?: number): Promise<ToolResponse> {
        await waitForPreviewScene();
        const actual = previewPort();
        if (port !== undefined && port !== actual) throw new Error('Port does not match this project’s preview server');
        const url = `http://localhost:${actual}/`;
        const { BrowserWindow, shell } = require('electron');
        if (platform === 'browser') {
            await shell.openExternal(url);
            return { success: true, data: { url, port: actual, platform } };
        }
        if (platform !== 'window') throw new Error('Choose window or browser');
        if (!preview || preview.isDestroyed()) {
            const win = new BrowserWindow({
                width: 960, height: 680, show: false, title: 'Creator 2.x · Preview',
                webPreferences: { nodeIntegration: false, contextIsolation: true, sandbox: true, webSecurity: true,
                    partition: 'cocos2x-preview-' + process.pid }
            });
            preview = win;
            win.on('closed', () => { if (preview === win) preview = undefined; });
            win.webContents.setWindowOpenHandler?.(() => ({ action: 'deny' }));
            win.webContents.on('new-window', (event: any) => event.preventDefault());
            for (const eventName of ['will-navigate', 'will-redirect']) {
                win.webContents.on(eventName, (event: any, dest: string) => { if (!dest.startsWith(url)) event.preventDefault(); });
            }
            win.webContents.session.setPermissionRequestHandler((_wc: any, _permission: any, done: any) => done(false));
        }
        const window = preview;
        try {
            await loadPreview(window, url);
            window.showInactive();
            return { success: true, data: { url, port: actual, platform, visible: window.isVisible() } };
        } catch (error) {
            if (preview === window) closePreview();
            throw error;
        }
    }

    private async refreshPreview(): Promise<ToolResponse> {
        await waitForPreviewScene();
        const port = previewPort();
        if (preview && !preview.isDestroyed()) {
            await loadPreview(preview, `http://localhost:${port}/`);
            return { success: true, data: { port, reloaded: true } };
        }
        Editor.PreviewServer.browserReload();
        return { success: true, data: { port, reloaded: false }, message: 'Sent reload request to external previews.' };
    }

    private getConsoleLogs(limit = 100, logType?: string): ToolResponse {
        const logs = MCPLogger.entries().filter(line => !logType || line.includes('[' + logType.toUpperCase() + ']'))
            .slice(-Math.max(1, limit));
        return { success: true, data: { logs, count: logs.length }, message: 'Local MCP diagnostics' };
    }

    private clearConsole(): ToolResponse { return this.clearMCPLog(); }

    private readMCPLog(lines = 100, keyword?: string): ToolResponse {
        const entries = MCPLogger.entries();
        const logs = entries.slice(-Math.max(1, lines)).filter(line => !keyword || line.toLowerCase().includes(keyword.toLowerCase()));
        return { success: true, data: {total: entries.length, returned: logs.length, logs} };
    }

    private clearMCPLog(): ToolResponse {
        MCPLogger.clear();
        return { success: true, message: 'MCP debug log cleared.' };
    }

    private getEditorInfo(): ToolResponse {
        try {
            const info: any = {
                platform: process.platform,
                arch: process.arch,
                nodeVersion: process.version,
                pid: process.pid,
                uptime: process.uptime(),
                memoryUsage: process.memoryUsage(),
            };

            // Try to get editor version
            try {
                info.editorVersion = Editor?.App?.version || Editor?.versions?.['editor'] || '2.x';
            } catch {}

            return { success: true, data: info, message: 'Editor info retrieved.' };
        } catch (err: any) {
            return { success: false, error: `Failed to get editor info: ${err.message}` };
        }
    }
}
