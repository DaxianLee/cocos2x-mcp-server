/**
 * SceneBridge — Main process side bridge for Cocos Creator 2.x
 *
 * In 2.x, scene operations must run inside the scene-script process.
 * This module wraps `Editor.Scene.callSceneScript()` as a Promise API
 * so that MCP tool handlers can await scene operations.
 */

declare const Editor: any;

const EXTENSION_NAME = 'cocos2x-mcp-server';
const DEFAULT_TIMEOUT_MS = 10_000;

export class SceneBridge {
    /**
     * Call a method in the scene script process and return the parsed result.
     *
     * @param method  - The function name exported from scene-script.js
     * @param args    - Optional arguments (will be JSON-serialised)
     * @param timeout - Timeout in ms (default 10 s)
     */
    static call(method: string, args?: any, timeout: number = DEFAULT_TIMEOUT_MS): Promise<any> {
        return new Promise((resolve, reject) => {
            const argsJson = args !== undefined ? JSON.stringify(args) : '';

            let settled = false;
            const timer = setTimeout(() => {
                if (!settled) {
                    settled = true;
                    reject(new Error(`SceneBridge: call to "${method}" timed out after ${timeout}ms`));
                }
            }, timeout);

            try {
                Editor.Scene.callSceneScript(
                    EXTENSION_NAME,
                    method,
                    argsJson,
                    (err: any, resultJson: string) => {
                        if (settled) return;
                        settled = true;
                        clearTimeout(timer);

                        if (err) {
                            reject(new Error(
                                `SceneBridge: "${method}" failed — ${typeof err === 'string' ? err : JSON.stringify(err)}`
                            ));
                            return;
                        }

                        try {
                            const result = resultJson ? JSON.parse(resultJson) : undefined;
                            resolve(result);
                        } catch (parseErr: any) {
                            reject(new Error(
                                `SceneBridge: failed to parse result from "${method}" — ${parseErr.message}`
                            ));
                        }
                    }
                );
            } catch (callErr: any) {
                if (!settled) {
                    settled = true;
                    clearTimeout(timer);
                    reject(new Error(
                        `SceneBridge: failed to invoke "${method}" — ${callErr.message}`
                    ));
                }
            }
        });
    }
}
