/**
 * Cocos Creator 2.x Editor API type declarations
 * These are global objects available in the editor's main process
 */

declare namespace Editor {
    const projectPath: string;

    namespace remote {
        const projectPath: string;
    }

    namespace Panel {
        function open(panelName: string, ...args: any[]): void;
        function close(panelName: string): void;
    }

    namespace Ipc {
        function sendToMain(message: string, ...args: any[]): void;
        function sendToPanel(panelName: string, message: string, ...args: any[]): void;
        function sendToAll(message: string, ...args: any[]): void;
    }

    namespace Scene {
        function callSceneScript(
            extensionName: string,
            funcName: string,
            args: any,
            callback: (err: any, result: any) => void
        ): void;
    }

    namespace assetdb {
        function queryAssets(
            pattern: string,
            type: string | null,
            callback: (err: any, results: any[]) => void
        ): void;
        function queryInfoByUuid(uuid: string, callback: (err: any, info: any) => void): void;
        function queryUrlByUuid(uuid: string, callback: (err: any, url: string) => void): void;
        /** 2.x synchronous URL-to-UUID lookup */
        function urlToUuid(url: string): string;
        function queryInfoByUrl(url: string, callback: (err: any, info: any) => void): void;
        function queryPathByUuid(uuid: string, callback: (err: any, path: string) => void): void;
        // Note: 'delete' is a reserved word, use Editor.assetdb['delete']() in code
        function deleteAsset(urls: string[], callback?: (err: any) => void): void;
        function create(url: string, data: string, callback?: (err: any, results: any[]) => void): void;
        function refresh(url: string, callback?: (err: any, results: any[]) => void): void;
    }

    function log(...args: any[]): void;
    function warn(...args: any[]): void;
    function error(...args: any[]): void;
}
