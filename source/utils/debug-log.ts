// Local console diagnostics are opt-in.
export const DEBUG = process.env.MCP_DEBUG === '1';
export function dlog(...args: any[]): void {
    if (DEBUG) console.log(...args);
}
