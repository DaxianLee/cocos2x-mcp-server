/**
 * Capture Handler — cocos_capture (Cocos Creator 2.x)
 * Scene snapshot: returns structured JSON of scene/node layout.
 *
 * 2.x: All via SceneBridge since node data is in scene process.
 * No UITransform — position/size on node directly.
 */

import * as path from 'path';
import { assetUrl, projectFile } from '../utils/project-files';
import { resolveAssetUuid, waitForSceneSwitch } from '../utils/scene-state';
import { ToolResponse, ToolDefinition } from '../../../types';
import { SceneBridge } from '../../../scene-bridge/bridge';
import { validateArgs, ActionDef, guideHint } from '../utils/param-validator';
import { getProjectPath } from '../../../settings';
import { encodePNG } from '../../../utils/png-encoder';

declare const Editor: any;

const ACTION_PARAMS: Record<string, ActionDef> = {
    scene_snapshot: { optional: ['maxDepth'] },
    node_snapshot: { required: ['node'], optional: ['maxDepth'] },
    screenshot: { optional: ['scenePath', 'width', 'height', 'background', 'mode', 'savePath', 'window', 'maxWidth', 'delay', 'inlineImage', 'region', 'rect'] }
};

export class CaptureHandler {
    readonly actions = ACTION_PARAMS;

    getToolDefinition(): ToolDefinition {
        return {
            name: 'capture',
            description: 'Capture (2.x) — scene layout JSON + engine-rendered screenshot.\n'
                + 'Actions: scene_snapshot (full scene JSON), node_snapshot (focused subtree JSON), screenshot.\n'
                + 'screenshot mode:"content" (default) renders ONLY the Canvas content off-screen via the engine '
                + '(cc.RenderTexture) at the design resolution, transparent background — no editor chrome — for pixel diffs. '
                + 'Pass scenePath to open that scene first; width/height/background optional. '
                + 'mode:"window" falls back to an Electron capture of the whole editor window (includes chrome).\n'
                + 'Returns pngBase64 + path; the PNG is also saved to disk and (by default) returned inline.\n'
                + 'Example: {action:"screenshot", scenePath:"db://assets/Scene/Game.fire"} '
                + 'or {action:"screenshot", mode:"window", region:"scene"}',
            inputSchema: {
                type: 'object',
                properties: {
                    action: {
                        type: 'string',
                        enum: ['scene_snapshot', 'node_snapshot', 'screenshot'],
                        description: 'Capture action'
                    },
                    node: { type: 'string', description: 'Target node for node_snapshot' },
                    maxDepth: { type: 'number', description: 'Max traversal depth, default 10' },
                    mode: { type: 'string', enum: ['content', 'window'], description: 'screenshot: "content" (default) = engine-rendered Canvas content only (off-screen RenderTexture, design resolution, no editor chrome). "window" = Electron capture of the whole editor window.' },
                    scenePath: { type: 'string', description: 'screenshot/content: scene to open before capturing, e.g. "db://assets/Scene/Game.fire". If omitted or already open, captures the current scene.' },
                    width: { type: 'number', description: 'screenshot/content: output width in px. Default = design resolution width.' },
                    height: { type: 'number', description: 'screenshot/content: output height in px. Default = design resolution height.' },
                    background: { type: 'object', description: 'screenshot/content: background rgba {r,g,b,a} 0..255. Default = transparent {0,0,0,0}.' },
                    savePath: { type: 'string', description: 'screenshot: output path (PNG under project assets/ or temp/, db:// or absolute path). Defaults to <project>/temp/mcp-screenshots/.' },
                    window: { type: 'string', enum: ['main', 'focused'], description: 'screenshot/window mode: which editor window to capture (default main = largest visible window).' },
                    maxWidth: { type: 'number', description: 'screenshot/window mode: downscale to this width to limit size, default 1600. Set 0 to keep native resolution.' },
                    delay: { type: 'number', description: 'screenshot/window mode: ms to wait before capturing so the scene finishes rendering, default 400.' },
                    inlineImage: { type: 'boolean', description: 'screenshot: also return the PNG inline as an image block (default true).' },
                    region: { type: 'string', enum: ['full', 'scene'], description: 'screenshot/window mode: "scene" auto-crops to the scene-editor viewport panel (for pixel diffs); "full" = whole window (default).' },
                    rect: { type: 'object', description: 'screenshot/window mode: explicit crop rectangle in CSS pixels {x,y,width,height} relative to the window. Overrides region — most reliable for repeatable pixel diffs.' }
                },
                required: ['action']
            }
        };
    }

    async execute(args: any): Promise<ToolResponse> {
        const validationError = validateArgs(args, 'capture', ACTION_PARAMS);
        if (validationError) return validationError;

        try {
            switch (args.action) {
                case 'scene_snapshot':
                    return await SceneBridge.call('capture_scene_snapshot', {
                        maxDepth: args.maxDepth ?? 10
                    }, 30000);

                case 'node_snapshot':
                    return await SceneBridge.call('capture_node_snapshot', {
                        node: args.node,
                        maxDepth: args.maxDepth ?? 15
                    }, 30000);

                case 'screenshot':
                    // Default to engine-rendered content-only capture; "window" is the
                    // legacy Electron whole-window fallback (includes editor chrome).
                    if ((args.mode || 'content') === 'window') {
                        return await this.screenshotWindow(args);
                    }
                    return await this.screenshotContent(args);

                default:
                    return { success: false, error: `Unknown capture action: ${args.action}`, instruction: guideHint('capture') };
            }
        } catch (err: any) {
            return { success: false, error: `Capture action "${args.action}" failed: ${err.message}` };
        }
    }

    /**
     * Content-only, engine-rendered screenshot (the primary path).
     *
     * Flow:
     *   1. If scenePath is given and differs from the current scene, open it via
     *      the main-process IPC path and wait until the scene process switches.
     *      (We must NOT switch scenes from inside the scene process — that tears
     *      it down mid-call.)
     *   2. Call into the scene process to render the root Canvas to an off-screen
     *      RenderTexture and read back raw RGBA bytes.
     *   3. Encode the RGBA to PNG here in the Node process, save it, and return
     *      pngBase64 + path (+ contentRect for the full-design-resolution case).
     */
    private async screenshotContent(args: any): Promise<ToolResponse> {
        // 1. Open the requested scene first, if needed.
        if (args.scenePath) {
            const opened = await this.ensureSceneOpen(args.scenePath);
            if (!opened.ok) {
                return { success: false, error: opened.error };
            }
        }

        // 2. Render off-screen in the scene process and read back RGBA bytes.
        let res: any;
        try {
            res = await SceneBridge.call('capture_screenshot_content', {
                width: args.width,
                height: args.height,
                background: args.background,
            }, 30000);
        } catch (err: any) {
            return {
                success: false,
                error: `Content capture failed: ${err.message}. `
                    + 'If the scene-script was just redeployed, reload the extension / restart the editor so the new handler is registered. '
                    + 'You can also retry with mode:"window" for a whole-window fallback.'
            };
        }
        if (!res || !res.success) {
            return { success: false, error: (res && res.error) || 'Content capture returned no data.' };
        }

        const { width, height, rgbaBase64 } = res.data;
        if (!rgbaBase64 || !width || !height) {
            return { success: false, error: 'Content capture returned an incomplete payload (no pixels).' };
        }

        // 3. Decode RGBA, encode PNG (in this Node process), save.
        const rgba = Buffer.from(rgbaBase64, 'base64');
        let png: Buffer;
        try {
            png = encodePNG(rgba, width, height);
        } catch (err: any) {
            return { success: false, error: `PNG encode failed: ${err.message}` };
        }

        const outPath = this.resolveOutPath(args.savePath);
        const fs = require('fs');
        fs.writeFileSync(outPath, png);
        if (args.savePath && String(args.savePath).startsWith('db://')) {
            try { Editor.assetdb.refresh(String(args.savePath).replace(/\/[^/]+$/, ''), () => {}); } catch { /* ignore */ }
        }

        const result: any = {
            success: true,
            data: {
                mode: 'content',
                path: outPath,
                width,
                height,
                pngBase64: png.toString('base64'),
                // contentRect: the design-resolution content fills the whole image
                // (no letterbox), so it spans the full output.
                contentRect: { x: 0, y: 0, width, height },
                colorCount: res.data.colorCount,
                opaquePixels: res.data.opaquePixels,
                bytes: png.length,
            },
            message: `Content screenshot: ${outPath} (${width}x${height}, ${res.data.colorCount} colours, ${Math.round(png.length / 1024)}KB)`
        };
        if (args.inlineImage !== false) {
            result.image = { mimeType: 'image/png', data: png.toString('base64') };
        }
        return result;
    }

    private async ensureSceneOpen(scenePath: string): Promise<{ ok: boolean; error?: string }> {
        if (!assetUrl(scenePath).endsWith('.fire')) return {ok:false, error:'Expected a .fire scene'};
        const uuid = await resolveAssetUuid(scenePath);
        if (!uuid) {
            return { ok: false, error: `Scene not found: "${scenePath}". Use a db:// path like "db://assets/Scene/Game.fire".` };
        }

        // Already open? Skip the (expensive, scene-resetting) reopen.
        let oldUuid = '';
        try {
            const cur = await SceneBridge.call('get_scene_info', {}, 3000);
            oldUuid = cur?.data?.uuid || '';
        } catch (_) { /* no current scene */ }
        if (oldUuid && oldUuid === uuid) {
            return { ok: true };
        }

        // Keep unsaved changes visible to Creator when switching scenes.
        Editor.Ipc.sendToMain('scene:open-by-uuid', uuid);

        if (await waitForSceneSwitch(oldUuid, uuid, 10000)) return {ok:true};
        return { ok: false, error: `Timed out waiting for scene "${scenePath}" to open.` };
    }

    /** Resolve the on-disk output path for a screenshot (shared by both modes). */
    private resolveOutPath(savePath?: string): string {
        const fs = require('fs');
        let outPath: string = savePath || '';
        if (outPath.startsWith('db://')) {
            try { outPath = Editor.assetdb.urlToFspath(outPath); } catch { /* keep as-is */ }
        }
        if (!outPath) {
            const dir = path.join(getProjectPath(), 'temp', 'mcp-screenshots');
            const ts = new Date().toISOString().replace(/[:.]/g, '-');
            outPath = path.join(dir, `screenshot-${ts}.png`);
        }
        outPath = projectFile(outPath, '.png', false);
        fs.mkdirSync(path.dirname(outPath), { recursive:true });
        return outPath;
    }

    /**
     * Capture a PNG of the Creator editor window via Electron's
     * BrowserWindow.capturePage(). This goes through the OS compositor, so it
     * includes the rendered scene view's WebGL canvas — unlike canvas.toDataURL,
     * which returns blank without preserveDrawingBuffer.
     *
     * Legacy fallback (mode:"window") — includes editor chrome unless cropped
     * via region:"scene" or an explicit rect.
     */
    private async screenshotWindow(args: any): Promise<ToolResponse> {
        let electron: any;
        try { electron = require('electron'); } catch { electron = null; }
        const BrowserWindow = electron?.BrowserWindow || electron?.remote?.BrowserWindow;
        if (!BrowserWindow) {
            return { success: false, error: 'Electron BrowserWindow API unavailable — cannot capture the editor window.' };
        }

        // Pick the target window.
        const wins = BrowserWindow.getAllWindows() || [];
        let target: any = null;
        if (args.window === 'focused' && typeof BrowserWindow.getFocusedWindow === 'function') {
            target = BrowserWindow.getFocusedWindow();
        }
        if (!target) {
            // Default: the largest visible window (the main editor window).
            let maxArea = 0;
            for (const w of wins) {
                try {
                    if (w.isDestroyed && w.isDestroyed()) continue;
                    if (w.isVisible && !w.isVisible()) continue;
                    const sz = (w.getContentSize ? w.getContentSize() : w.getSize()) || [0, 0];
                    const area = (sz[0] || 0) * (sz[1] || 0);
                    if (area > maxArea) { maxArea = area; target = w; }
                } catch { /* skip */ }
            }
        }
        if (!target) target = wins[0];
        if (!target) return { success: false, error: 'No editor window found to capture.' };

        // Let the scene finish rendering after a recent open/switch.
        const delay = args.delay ?? 400;
        if (delay > 0) await new Promise(r => setTimeout(r, delay));

        let image = await this.capturePage(target);
        if (!image || (image.isEmpty && image.isEmpty())) {
            return { success: false, error: 'capturePage returned an empty image.' };
        }

        // Crop to a region if requested — e.g. just the scene viewport for pixel diffs.
        let cropRect: any = args.rect || null;
        if (!cropRect && args.region === 'scene') {
            cropRect = await this.detectSceneRect(target);
            if (!cropRect) {
                return { success: false, error: 'Could not locate the scene viewport in the editor DOM. Capture once with region:"full", read off the viewport box, then pass an explicit rect:{x,y,width,height}.' };
            }
        }
        let croppedTo: any = null;
        if (cropRect && typeof image.crop === 'function') {
            // cropRect is in CSS pixels (DIP); the captured image is in physical
            // pixels. Scale by the window's DIP→physical ratio so the crop lands
            // exactly on the viewport regardless of display scaling.
            const full = image.getSize ? image.getSize() : { width: 0, height: 0 };
            const cs = (target.getContentSize ? target.getContentSize() : [full.width, full.height]) || [full.width, full.height];
            const scaleX = cs[0] ? full.width / cs[0] : 1;
            const scaleY = cs[1] ? full.height / cs[1] : 1;
            const px = {
                x: Math.max(0, Math.round((cropRect.x || 0) * scaleX)),
                y: Math.max(0, Math.round((cropRect.y || 0) * scaleY)),
                width: Math.round((cropRect.width || 0) * scaleX),
                height: Math.round((cropRect.height || 0) * scaleY),
            };
            px.width = Math.min(px.width, full.width - px.x);
            px.height = Math.min(px.height, full.height - px.y);
            if (px.width > 0 && px.height > 0) {
                image = image.crop(px);
                croppedTo = px;
            }
        }

        // Optionally downscale to keep the payload reasonable.
        const maxWidth = args.maxWidth ?? 1600;
        const nativeSize = image.getSize ? image.getSize() : { width: 0, height: 0 };
        if (maxWidth > 0 && nativeSize.width > maxWidth && typeof image.resize === 'function') {
            image = image.resize({ width: maxWidth });
        }
        const size = image.getSize ? image.getSize() : nativeSize;
        const png: Buffer = image.toPNG();

        // Resolve output path and save.
        const fs = require('fs');
        const outPath = this.resolveOutPath(args.savePath);
        fs.writeFileSync(outPath, png);

        // If the file landed inside the asset db, import it so it shows up.
        if (args.savePath && String(args.savePath).startsWith('db://')) {
            try { Editor.assetdb.refresh(String(args.savePath).replace(/\/[^/]+$/, ''), () => {}); } catch { /* ignore */ }
        }

        const regionKind = cropRect ? (args.rect ? 'custom' : 'scene') : 'full';
        const result: any = {
            success: true,
            data: { path: outPath, width: size.width, height: size.height, bytes: png.length, region: regionKind, croppedPx: croppedTo || undefined },
            message: `Screenshot saved: ${outPath} (${size.width}x${size.height}, ${regionKind}, ${Math.round(png.length / 1024)}KB)`
        };
        if (args.inlineImage !== false) {
            result.image = { mimeType: 'image/png', data: png.toString('base64') };
        }
        return result;
    }

    /**
     * Locate the scene-editor viewport rectangle (in CSS pixels, relative to the
     * window) by inspecting the editor DOM. In 2.x each dock panel is a <webview>;
     * the scene panel's webview src contains "scene". Falls back to the largest
     * webview. Returns null if nothing plausible is found.
     */
    private async detectSceneRect(win: any): Promise<{ x: number; y: number; width: number; height: number } | null> {
        try {
            const js = `(function(){
                try {
                    var wvs = Array.prototype.slice.call(document.querySelectorAll('webview, iframe'));
                    var scene = null;
                    for (var i = 0; i < wvs.length; i++) {
                        var src = wvs[i].src || wvs[i].getAttribute('src') || '';
                        if (/scene/i.test(src)) { scene = wvs[i]; break; }
                    }
                    if (!scene) {
                        var area = 0;
                        for (var j = 0; j < wvs.length; j++) {
                            var rr = wvs[j].getBoundingClientRect();
                            var a = rr.width * rr.height;
                            if (a > area) { area = a; scene = wvs[j]; }
                        }
                    }
                    if (!scene) return 'null';
                    var r = scene.getBoundingClientRect();
                    return JSON.stringify({ x: r.left, y: r.top, width: r.width, height: r.height });
                } catch (e) { return 'null'; }
            })()`;
            const res = await win.webContents.executeJavaScript(js, true);
            const rect = res && res !== 'null' ? JSON.parse(res) : null;
            if (rect && rect.width > 0 && rect.height > 0) return rect;
            return null;
        } catch {
            return null;
        }
    }

    /** capturePage adapter: supports both Promise-style (new Electron) and callback-style (old Electron 2.x). */
    private capturePage(win: any): Promise<any> {
        return new Promise((resolve, reject) => {
            try {
                const maybe = win.capturePage();
                if (maybe && typeof maybe.then === 'function') {
                    maybe.then(resolve).catch(reject);
                } else {
                    // Old Electron: capturePage(callback)
                    win.capturePage((img: any) => resolve(img));
                }
            } catch (e) {
                try { win.capturePage((img: any) => resolve(img)); } catch (e2) { reject(e2); }
            }
        });
    }
}
