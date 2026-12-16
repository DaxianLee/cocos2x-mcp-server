![vberAI · Cocos Creator MCP](docs/images/cocos-mcp.png)

<div align="center">

[简体中文](README.md) · [English](README.EN.md) · [繁體中文](README.zh-TW.md) · **日本語** · [한국어](README.ko.md) · [Español](README.es.md) · [Português](README.pt.md) · [Français](README.fr.md) · [Deutsch](README.de.md) · [Русский](README.ru.md) · [Tiếng Việt](README.vi.md)

</div>

# AI アシスタントから Cocos Creator を操作

vberAI Cocos MCP は、編集中のプロジェクトを AI アシスタントに接続します。シーン階層の確認、UI の構築、プレハブの管理、アニメーションの編集が可能です。すべてのツールをオフラインで使用できます。「vberAI を開く」を選ぶと、既定のブラウザーで vberAI Studio が開きます。

**Cocos Creator 2.4.x** · **16 ツール · 138 アクション · 7 つのナレッジトピック**

**[v1.1.4 ダウンロード](https://github.com/DaxianLee/cocos2x-mcp-server/releases/tag/v1.1.4)**　·　[Windows ZIP](https://github.com/DaxianLee/cocos2x-mcp-server/releases/download/v1.1.4/cocos2x-mcp-server-1.1.4-windows.zip)　·　[Linux ZIP](https://github.com/DaxianLee/cocos2x-mcp-server/releases/download/v1.1.4/cocos2x-mcp-server-1.1.4-linux.zip)　·　[macOS ZIP](https://github.com/DaxianLee/cocos2x-mcp-server/releases/download/v1.1.4/cocos2x-mcp-server-1.1.4-macos.zip)　·　[SHA-256 チェックサム](https://github.com/DaxianLee/cocos2x-mcp-server/releases/download/v1.1.4/cocos2x-mcp-server-1.1.4-SHA256SUMS.txt)

macOS の Cocos Dashboard にテスト専用プロジェクトを読み込み、Creator 2.4.13 で 138 種類の操作をすべて確認しました。他のバージョンや引数の全組み合わせは検証していません。[テスト記録](docs/verification.md)

[ツール一覧](docs/tools.md) · [vberAI Studio](https://www.vberai.com/zh-CN/studio) · [GitHub](https://github.com/DaxianLee/cocos2x-mcp-server) · [Issues](https://github.com/DaxianLee/cocos2x-mcp-server/issues)

## エンジンに合う MCP プラグインを選ぶ

Cocos Creator 2.4.x をお使いの場合は、このページの[クイックスタート](#クイックスタート)に進んでください。他のエンジンには次のプラグインを使います。

| エンジン | GitHub リポジトリ | インストール手順 |
| --- | --- | --- |
| Cocos Creator 3.x | [cocos-mcp-server](https://github.com/DaxianLee/cocos-mcp-server) | リポジトリの README に従って 3.x 用の拡張機能をビルドし、Creator の拡張機能マネージャーで有効にします。 |
| Unity | [unity-mcp-server](https://github.com/DaxianLee/unity-mcp-server) | `.tgz` パッケージが手元にある場合は、Package Manager の **+** メニューで **from tarball** を含む項目を選び、ファイルを読み込みます。 |
| Godot | [godot-mcp](https://github.com/DaxianLee/godot-mcp) | リポジトリの `addons/godot_mcp` フォルダーをプロジェクトの `addons/` にコピーし、「プロジェクト設定 → プラグイン」で有効にします。 |

## vberAI Studio · 同じロビーを古代エジプトから南の島へ

ボタンの配置を保ったままテーマを変えたいときは、PSD、Figma のデザイン、既存の Cocos プレハブを **vberAI Studio** に取り込み、AI で背景やアイコン、ボタンを描き替えられます。

| 変更前 · 古代エジプト | Studio で変更後 · 南の島 |
| :---: | :---: |
| [![変更前 · 古代エジプト](static/studio/lobby-original.webp)](https://www.vberai.com/zh-CN/studio) | [![Studio で変更後 · 南の島](static/studio/lobby-tropical.webp)](https://www.vberai.com/zh-CN/studio) |

**[自分のゲーム UI で vberAI Studio を試す ↗](https://www.vberai.com/zh-CN/studio)**

1. **Studio で素材を制作**　レイヤー編集、切り抜き、着せ替えに加え、連番アニメーションや音声、効果音を作成。Cocos 用のシーン、プレハブ、画像を書き出せます。
2. **Creator で動作確認**　Cocos MCP でノード、素材の参照、ボタンイベントを確認。次の修正ではプレハブを Studio に戻せます。

> 入室と部屋作成のクリックイベントを確認し、参照切れを一覧にして、実行中のロビーを撮影して。

[vberAI の Cocos・Unity・Godot 向けツールを見る ↗](https://vberai.com/)

## クイックスタート

**オフラインでインストール**

Creator を閉じ、OS に合う ZIP をすべて展開します。展開先で次のコマンドを実行し、パスをプロジェクトのルートに置き換えます。依存関係は同梱されており、npm は不要です。

| OS | ZIP · v1.1.4 | PowerShell / Bash |
| --- | --- | --- |
| Windows | [`cocos2x-mcp-server-1.1.4-windows.zip`](https://github.com/DaxianLee/cocos2x-mcp-server/releases/download/v1.1.4/cocos2x-mcp-server-1.1.4-windows.zip) | `.\install-windows.ps1 -ProjectPath "D:\Games\My Game"` |
| Linux | [`cocos2x-mcp-server-1.1.4-linux.zip`](https://github.com/DaxianLee/cocos2x-mcp-server/releases/download/v1.1.4/cocos2x-mcp-server-1.1.4-linux.zip) | `bash ./install-linux.sh "/home/me/My Game"` |
| macOS | [`cocos2x-mcp-server-1.1.4-macos.zip`](https://github.com/DaxianLee/cocos2x-mcp-server/releases/download/v1.1.4/cocos2x-mcp-server-1.1.4-macos.zip) | `bash ./install-macos.sh "/Users/me/My Game"` |

展開したフォルダーを下記の場所に手動でコピーすることもできます。既存の拡張機能は上書きされません。旧版はバックアップしてから移動してください。

`packages/cocos2x-mcp-server/package.json` · `packages/cocos2x-mcp-server/dist/main.js`

既定ではパネルを開くと vberAI に更新を問い合わせ、新版がある場合はパネルの言語で変更履歴を取得します。アカウント、端末 ID、プロジェクトの内容は送信しません。サーバータブで自動確認を無効にしたり、手動で確認したりできます。ダウンロードページはクリック時のみ開きます。

更新サーバーに接続できなくても、すぐに MCP を起動し、クライアントを接続してツールを使用できます。自動確認に失敗しても通知は表示されません。手動確認のダイアログはいつでも閉じることができ、失敗した場合は再試行できます。

<details>
<summary><strong>ソースからのインストールと配布用ビルド</strong></summary>

[npm 10](https://docs.npmjs.com/downloading-and-installing-node-js-and-npm/) を含む [Node.js 22.12+](https://nodejs.org/en/download) と [Git](https://git-scm.com/downloads) をインストールします。ターミナルを開き直してバージョンを確認し、**ソース用の独立した作業ディレクトリ** から実行します。

Windows では .msi、macOS では .pkg を選び、Linux では各ディストリビューションの手順に従ってください。

```bash
node --version
npm --version
npm ci --ignore-scripts
npm run build:prod
npm test
npm run package
npm run test:packages
```

固定バージョンの復元には `npm ci`、依存パッケージの追加や更新には `npm install` を使います。

拡張機能のフォルダーで `npm run package` を実行すると、3 種類の ZIP と SHA-256 一覧が `releases/` に生成されます。個別の作成も可能です。

- [Windows](scripts/package-windows.ps1) · `npm run package:windows`
- [Linux](scripts/package-linux.sh) · `npm run package:linux`
- [macOS](scripts/package-macos.sh) · `npm run package:macos`

作成後に `npm run test:packages` を実行すると、ZIP、インストール、上書き防止を検証できます。

</details>

1. プロジェクトを開き直し、**拡張機能 → vberAI · Cocos MCP 2.x** を選択します。
   - **サーバー起動** → `http://127.0.0.1:4000/mcp`. ポートが使用中の場合は、パネルに表示されたアドレスを使用してください。
   - **クイック設定** → Cursor, Windsurf, Trae CN, VS Code, Kiro, Qoder, Devin, Codex CLI.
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

シーンを開き、まずは読み取り専用の操作を試してください。

> cocos_scene で現在の階層を調べ、Canvas 配下で Button コンポーネントを持つノードのパスを一覧にしてください。シーンは変更しないでください。

<p align="center">
  <img src="docs/images/panel-en.png" alt="vberAI · Cocos MCP" width="650">
</p>

## 接続と安全性

初期設定ではローカル接続のみです。LAN 接続には認証がないため、信頼できるネットワークでのみ有効にしてください。一部の操作ではシーンが自動保存されます。事前にバックアップを取ってください。AI クライアントにはネット接続が必要な場合があります。

- MCP → `http://127.0.0.1:4000/mcp`
- HTTP → `http://127.0.0.1:4000/health`
- [ツール一覧](docs/tools.md) → `tools/list` · `cocos_knowledge` · `cocos_validate`

## トラブルシューティング

パネルが表示されない場合はフォルダーの二重配置を確認して Creator を再起動してください。接続できない場合は表示中のポートで `/health` を確認し、クライアントには `/mcp` を指定します。

[Tools](docs/images/tools-en.png) · [MCP](docs/images/clients-en.png)

## 一緒に学びましょう

Aaron（李大仙）です。WeChat またはメールで、Cocos での AI 活用について情報交換しましょう。

[**Aaron@vberai.com**](mailto:Aaron@vberai.com) · [連絡先タブを見る](docs/images/contact-en.png)

<img src="static/contact/wechat.jpg" width="264" alt="WeChat · Aaron (李大仙)">

## ライセンス

学習、情報交換、個人での改変にソースコードを利用できます。本コードおよび派生コードの商用利用・再販売は禁止されています。

[vberAI Studio](https://www.vberai.com/zh-CN/studio)
