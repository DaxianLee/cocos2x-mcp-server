![vberAI · Cocos Creator MCP](docs/images/cocos-mcp.png)

<div align="center">

[简体中文](README.md) · [English](README.EN.md) · **繁體中文** · [日本語](README.ja.md) · [한국어](README.ko.md) · [Español](README.es.md) · [Português](README.pt.md) · [Français](README.fr.md) · [Deutsch](README.de.md) · [Русский](README.ru.md) · [Tiếng Việt](README.vi.md)

</div>

# 用 AI 操作 Cocos Creator

vberAI Cocos MCP 讓 AI 助理讀取場景、建立 UI、管理預製體、編輯動畫，並在編輯器內檢查結果。所有工具都能離線使用。點選「開啟 vberAI」，即可在預設瀏覽器中開啟 vberAI Studio。

**Cocos Creator 2.4.x** · **16 個工具 · 138 項操作 · 7 個知識主題**

**[下載 v1.1.4](https://github.com/DaxianLee/cocos2x-mcp-server/releases/tag/v1.1.4)**　·　[Windows ZIP](https://github.com/DaxianLee/cocos2x-mcp-server/releases/download/v1.1.4/cocos2x-mcp-server-1.1.4-windows.zip)　·　[Linux ZIP](https://github.com/DaxianLee/cocos2x-mcp-server/releases/download/v1.1.4/cocos2x-mcp-server-1.1.4-linux.zip)　·　[macOS ZIP](https://github.com/DaxianLee/cocos2x-mcp-server/releases/download/v1.1.4/cocos2x-mcp-server-1.1.4-macos.zip)　·　[SHA-256 校驗清單](https://github.com/DaxianLee/cocos2x-mcp-server/releases/download/v1.1.4/cocos2x-mcp-server-1.1.4-SHA256SUMS.txt)

在 macOS 透過 Cocos Dashboard 匯入隔離專案，使用 Creator 2.4.13 實測了全部 138 個操作。其他版本與參數組合尚未逐一驗證。[測試紀錄與重現步驟](docs/verification.md)

[完整工具表](docs/tools.md) · [vberAI Studio](https://www.vberai.com/zh-CN/studio) · [GitHub](https://github.com/DaxianLee/cocos2x-mcp-server) · [Issues](https://github.com/DaxianLee/cocos2x-mcp-server/issues)

## 依引擎選擇 MCP 外掛

使用 Cocos Creator 2.4.x，請直接閱讀本頁的[快速開始](#快速開始)。其他專案請依引擎選擇對應的外掛。

| 引擎 | GitHub 儲存庫 | 安裝方式 |
| --- | --- | --- |
| Cocos Creator 3.x | [cocos-mcp-server](https://github.com/DaxianLee/cocos-mcp-server) | 依儲存庫的 README 建置 3.x 擴充套件，再到 Creator 的「擴充套件管理員」啟用。 |
| Unity | [unity-mcp-server](https://github.com/DaxianLee/unity-mcp-server) | 若已有 `.tgz` 套件，請在 Package Manager 的 **+** 選單中選取含 **from tarball** 的選項來匯入。 |
| Godot | [godot-mcp](https://github.com/DaxianLee/godot-mcp) | 將儲存庫中的 `addons/godot_mcp` 資料夾複製到專案的 `addons/` 目錄，再到「專案設定 → 外掛」啟用。 |

## vberAI Studio · 同一座遊戲大廳，從古埃及到熱帶海島

想換主題又不想重排按鈕？將 PSD、Figma 設計稿或現有的 Cocos 預製體匯入 **vberAI Studio**，用 AI 重繪背景、圖示與按鈕。下方兩版保留相同的主要入口，呈現不同美術風格。

| 原版 · 古埃及 | Studio 換膚 · 熱帶海島 |
| :---: | :---: |
| [![原版 · 古埃及](static/studio/lobby-original.webp)](https://www.vberai.com/zh-CN/studio) | [![Studio 換膚 · 熱帶海島](static/studio/lobby-tropical.webp)](https://www.vberai.com/zh-CN/studio) |

**[用自己的遊戲介面試試 vberAI Studio ↗](https://www.vberai.com/zh-CN/studio)**

1. **在 Studio 製作美術**　逐層編輯、去背與換膚，還能製作序列幀動畫、配音和音效。匯出 Cocos 場景、預製體與美術資源。
2. **在 Creator 驗證互動**　請 Cocos MCP 檢查節點、資源參照與按鈕事件。下次改稿可將預製體帶回 Studio。

> 檢查加入房間與建立房間的點擊事件，列出缺失的資源參照，再擷取執行畫面。

[探索 vberAI 的 Cocos、Unity 與 Godot 工具 ↗](https://vberai.com/)

## 快速開始

**離線安裝**

關閉 Creator，完整解壓縮對應系統的 ZIP。執行下方指令並換成專案根目錄。套件內含執行依賴，離線安裝無須 npm。

| OS | ZIP · v1.1.4 | PowerShell / Bash |
| --- | --- | --- |
| Windows | [`cocos2x-mcp-server-1.1.4-windows.zip`](https://github.com/DaxianLee/cocos2x-mcp-server/releases/download/v1.1.4/cocos2x-mcp-server-1.1.4-windows.zip) | `.\install-windows.ps1 -ProjectPath "D:\Games\My Game"` |
| Linux | [`cocos2x-mcp-server-1.1.4-linux.zip`](https://github.com/DaxianLee/cocos2x-mcp-server/releases/download/v1.1.4/cocos2x-mcp-server-1.1.4-linux.zip) | `bash ./install-linux.sh "/home/me/My Game"` |
| macOS | [`cocos2x-mcp-server-1.1.4-macos.zip`](https://github.com/DaxianLee/cocos2x-mcp-server/releases/download/v1.1.4/cocos2x-mcp-server-1.1.4-macos.zip) | `bash ./install-macos.sh "/Users/me/My Game"` |

也可以手動複製解壓後的資料夾到下列位置。請先備份並移走舊版，安裝程式不會覆寫。

`packages/cocos2x-mcp-server/package.json` · `packages/cocos2x-mcp-server/dist/main.js`

預設在開啟面板時向 vberAI 查詢版本，有新版時依面板語言取得更新日誌。外掛不傳送帳號、裝置識別碼或專案內容。在伺服器頁籤可關閉自動檢查或手動檢查更新。下載頁僅在點擊後開啟。

更新服務無法使用時，仍可立即啟動 MCP、連接用戶端並呼叫工具。自動檢查失敗時不會跳出提示。手動檢查時可隨時關閉視窗，失敗後可重試。

<details>
<summary><strong>從原始碼安裝與打包</strong></summary>

安裝 [Node.js 22.12+](https://nodejs.org/en/download)（含 [npm 10](https://docs.npmjs.com/downloading-and-installing-node-js-and-npm/)）及 [Git](https://git-scm.com/downloads)，重新開啟終端機。檢查版本後，在 **獨立的原始碼工作目錄** 執行指令。

Windows 選用 .msi，macOS 選用 .pkg，Linux 請依下載頁的發行版指示操作。

```bash
node --version
npm --version
npm ci --ignore-scripts
npm run build:prod
npm test
npm run package
npm run test:packages
```

使用 `npm ci` 安裝鎖定的版本。新增或更新相依套件時改用 `npm install`。

在擴充套件目錄執行 `npm run package`，產生三個系統的 ZIP 與 SHA-256 校驗檔至 `releases/`，也可分別打包。

- [Windows](scripts/package-windows.ps1) · `npm run package:windows`
- [Linux](scripts/package-linux.sh) · `npm run package:linux`
- [macOS](scripts/package-macos.sh) · `npm run package:macos`

打包後執行 `npm run test:packages`，檢查壓縮檔、安裝及舊版保護。

</details>

1. 重新開啟專案，選擇 **擴充功能 → vberAI · Cocos MCP 2.x**。
   - **啟動伺服器** → `http://127.0.0.1:4000/mcp`. 如果連接埠被占用，請使用面板顯示的實際位址。
   - **一鍵設定** → Cursor, Windsurf, Trae CN, VS Code, Kiro, Qoder, Devin, Codex CLI.
2. **手動設定 (Claude CLI + Gemini CLI)** → Claude CLI, Gemini CLI.

<details>
<summary>Streamable HTTP · Cursor JSON / Codex TOML</summary>

```json
{
  "mcpServers": {
    "cocos-creator-2x": {
      "url": "http://127.0.0.1:4000/mcp"
    }
  }
}
```

```toml
[mcp_servers.cocos-creator-2x]
url = "http://127.0.0.1:4000/mcp"
```

</details>

開啟場景後，請 AI 先執行唯讀查詢。

> 使用 cocos_scene 讀取目前的場景階層，列出 Canvas 下所有含 Button 元件的節點路徑。先不要修改場景。

<p align="center">
  <img src="docs/images/panel-zh.png" alt="vberAI · Cocos MCP" width="650">
</p>

## 連線與安全

預設僅限本機連線。區域網路模式不驗證呼叫端，請只在可信任的網路中啟用。部分操作會自動儲存場景，建議先備份專案。AI 用戶端可能需要網路。

- MCP → `http://127.0.0.1:4000/mcp`
- HTTP → `http://127.0.0.1:4000/health`
- [完整工具表](docs/tools.md) → `tools/list` · `cocos_knowledge` · `cocos_validate`

## 疑難排解

若面板未出現，請確認目錄沒有多一層，並重新啟動 Creator。若連線失敗，請用面板上的實際連接埠檢查 `/health`，用戶端則使用 `/mcp`。

[Tools](docs/images/tools-zh.png) · [MCP](docs/images/clients-zh.png)

## 聯絡我，互相學習

我是 Aaron（李大仙）。歡迎透過微信或電子郵件，分享你在 Cocos 裡運用 AI 的經驗。

[**Aaron@vberai.com**](mailto:Aaron@vberai.com) · [查看「聯絡我」分頁](docs/images/contact-zh.png)

<img src="static/contact/wechat.jpg" width="264" alt="WeChat · Aaron (李大仙)">

## 使用條款

原始碼可供學習、交流和自行修改。專案程式碼與衍生程式碼禁止商用或轉售。

[vberAI Studio](https://www.vberai.com/zh-CN/studio)
