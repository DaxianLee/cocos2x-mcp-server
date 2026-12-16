![vberAI · Cocos Creator MCP](docs/images/cocos-mcp.png)

<div align="center">

**简体中文** · [English](README.EN.md) · [繁體中文](README.zh-TW.md) · [日本語](README.ja.md) · [한국어](README.ko.md) · [Español](README.es.md) · [Português](README.pt.md) · [Français](README.fr.md) · [Deutsch](README.de.md) · [Русский](README.ru.md) · [Tiếng Việt](README.vi.md)

</div>

# 用 AI 操作 Cocos Creator

**vberAI Cocos MCP** 把 AI 助手接到你正在编辑的项目。让它读取场景层级、搭建 UI、批量调整动画，再用快照检查结果。你可以在 Creator 里直接查看每一步的变化。

**Creator 2.4.x**　·　**16 个工具**　·　**138 个操作（含 7 个知识查询）**

**[下载 v1.1.4](https://github.com/DaxianLee/cocos2x-mcp-server/releases/tag/v1.1.4)**　·　[Windows ZIP](https://github.com/DaxianLee/cocos2x-mcp-server/releases/download/v1.1.4/cocos2x-mcp-server-1.1.4-windows.zip)　·　[Linux ZIP](https://github.com/DaxianLee/cocos2x-mcp-server/releases/download/v1.1.4/cocos2x-mcp-server-1.1.4-linux.zip)　·　[macOS ZIP](https://github.com/DaxianLee/cocos2x-mcp-server/releases/download/v1.1.4/cocos2x-mcp-server-1.1.4-macos.zip)　·　[SHA-256 校验清单](https://github.com/DaxianLee/cocos2x-mcp-server/releases/download/v1.1.4/cocos2x-mcp-server-1.1.4-SHA256SUMS.txt)

在 macOS 上通过 Cocos Dashboard 导入隔离工程，使用 Creator 2.4.13 实测了全部 138 个操作。其他版本和参数组合尚未逐一验证。截图来自连接本机服务的 2.x 编译面板，在隔离的 Chromium 中生成。[测试记录与复现方法](docs/verification.md)

[快速开始](#快速开始)　/　[完整工具表](docs/tools.md)　/　[常见问题](#常见问题)　/　[vberAI Studio ↗](https://www.vberai.com/zh-CN/studio)　/　[GitHub](https://github.com/DaxianLee/cocos2x-mcp-server)　/　[反馈问题 ↗](https://github.com/DaxianLee/cocos2x-mcp-server/issues)

> [!TIP]
> **所有工具均可离线运行。** 安装后直接启动本地 MCP 服务。点击面板右上角的「打开 vberAI」，即可在系统浏览器中访问 [vberAI Studio](https://www.vberai.com/zh-CN/studio)。

## 按引擎选择 MCP 插件

Cocos Creator 2.4.x 项目请直接查看[快速开始](#快速开始)。其他项目请按引擎选择下表中的插件。

| 引擎 | GitHub 仓库 | 安装指引 |
| --- | --- | --- |
| Cocos Creator 3.x | [cocos-mcp-server](https://github.com/DaxianLee/cocos-mcp-server) | 按仓库 README 构建 3.x 插件，然后在 Creator 的「扩展管理器」中启用。 |
| Unity | [unity-mcp-server](https://github.com/DaxianLee/unity-mcp-server) | 在 Package Manager 的 **+** 菜单中选择 **Add / Install package from tarball**，导入已有的 `.tgz` 安装包。 |
| Godot | [godot-mcp](https://github.com/DaxianLee/godot-mcp) | 将仓库中的 `addons/godot_mcp` 文件夹复制到项目的 `addons/` 下，在「项目设置 → 插件」中启用。 |

## vberAI Studio · 同一个大厅，从古埃及到热带海岛

想给游戏换个主题，又不想把大厅的按钮重新摆一遍？在 **vberAI Studio** 导入 PSD、Figma 设计稿或已有的 Cocos 预制体，用 AI 重绘背景、图标和按钮。对比下图，两版大厅保留了相同的主要入口，画风却完全不同。

| 原版 · 古埃及 | Studio 换肤 · 热带海岛 |
| :---: | :---: |
| [![原版 · 古埃及](static/studio/lobby-original.webp)](https://www.vberai.com/zh-CN/studio) | [![Studio 换肤 · 热带海岛](static/studio/lobby-tropical.webp)](https://www.vberai.com/zh-CN/studio) |

**[用自己的游戏界面试试 vberAI Studio ↗](https://www.vberai.com/zh-CN/studio)**

1. **在 Studio 里完成美术**　按图层调整素材、抠图和换肤，还能制作序列帧动画、配音和音效。把满意的版本导出为 Cocos 场景、预制体和美术资源。
2. **在 Creator 里验证交互**　让 Cocos MCP 检查真实节点、资源引用和按钮事件。下一轮改稿还可以把场景或预制体带回 Studio 编辑。

> 检查大厅里“加入房间”和“创建房间”的点击事件，列出缺失的资源引用，再截一张运行画面。

[探索 vberAI 的 Cocos、Unity 和 Godot 工具 ↗](https://vberai.com/)

## 快速开始

### 1. 安装到项目

**离线安装**

关闭 Creator。从下表下载对应系统的 ZIP，或按下方说明从源码打包。将 ZIP 的 SHA-256 与[SHA-256 校验清单](https://github.com/DaxianLee/cocos2x-mcp-server/releases/download/v1.1.4/cocos2x-mcp-server-1.1.4-SHA256SUMS.txt)中对应文件的值比对，一致后再完整解压。压缩包内已含运行依赖，离线安装无需 npm。请从解压目录执行命令，将示例路径替换为含 `assets/` 和 `project.json` 或 `settings/project.json` 的 Creator 2.x 项目根目录。

| OS | ZIP · v1.1.4 | PowerShell / Bash |
| --- | --- | --- |
| Windows | [`cocos2x-mcp-server-1.1.4-windows.zip`](https://github.com/DaxianLee/cocos2x-mcp-server/releases/download/v1.1.4/cocos2x-mcp-server-1.1.4-windows.zip) | `.\install-windows.ps1 -ProjectPath "D:\Games\My Game"` |
| Linux | [`cocos2x-mcp-server-1.1.4-linux.zip`](https://github.com/DaxianLee/cocos2x-mcp-server/releases/download/v1.1.4/cocos2x-mcp-server-1.1.4-linux.zip) | `bash ./install-linux.sh "/home/me/My Game"` |
| macOS | [`cocos2x-mcp-server-1.1.4-macos.zip`](https://github.com/DaxianLee/cocos2x-mcp-server/releases/download/v1.1.4/cocos2x-mcp-server-1.1.4-macos.zip) | `bash ./install-macos.sh "/Users/me/My Game"` |

也可把解压出的 `cocos2x-mcp-server` 文件夹手动复制到项目的 `packages/` 目录。最终应有 `packages/cocos2x-mcp-server/package.json` 和 `packages/cocos2x-mcp-server/dist/main.js`。安装脚本会拒绝覆盖旧版。

默认在打开面板时向 vberAI 查询版本，有新版时按面板语言请求更新日志。插件不发送账号、设备标识或项目内容。在「服务器」中可关闭自动检查，或点击「检查更新」手动查看。若本地版本较新，[更新弹窗](docs/images/update-zh.png) 会隐藏旧版本的日志和下载入口。下载页仅在点击后打开。

更新服务不可用时仍可立即启动 MCP、连接客户端和调用工具。自动检查失败时不会弹窗。手动检查时可以随时关闭弹窗，失败后可重试。

<details>
<summary><strong>源码安装与打包</strong></summary>

安装 [Node.js 22.12+](https://nodejs.org/en/download)（含 [npm 10](https://docs.npmjs.com/downloading-and-installing-node-js-and-npm/)），重新打开终端，在包含 `package.json` 和 `package-lock.json` 的插件源码根目录运行以下命令。

Windows 选用 .msi，macOS 选用 .pkg，Linux 按下载页选择对应发行版的安装方式。

```bash
node --version
npm --version
npm ci --ignore-scripts
npm run build:prod
npm test
npm run package
npm run test:packages
```

首次安装用 `npm ci` 按锁文件还原依赖。需要新增或更新依赖时改用 `npm install`，无需重复执行两者。

打包完成后，从 `releases/` 选择对应的 ZIP，按上方步骤解压并安装。同目录提供 SHA-256 校验清单。也可以只打包一个系统。

- [Windows](scripts/package-windows.ps1) · `npm run package:windows`
- [Linux](scripts/package-linux.sh) · `npm run package:linux`
- [macOS](scripts/package-macos.sh) · `npm run package:macos`

打包后运行 `npm run test:packages`，检查压缩包、安装过程和旧版保护。

</details>

<details>
<summary>从旧版本升级</summary>

先停服并关闭编辑器，备份旧扩展目录和项目的 `settings/`。将旧扩展移出 `packages/` 后再安装，避免两个同名扩展同时加载。已有的端口和自动启动偏好会沿用。请在「工具管理」中核对启用状态，再刷新 AI 客户端的工具列表。

</details>

### 2. 启动并连接

1. 重新打开项目，选择 **扩展 → vberAI · Cocos MCP 2.x**。
2. 点击 **启动服务器**。默认地址为 `http://127.0.0.1:4000/mcp`。端口被占用时，复制面板显示的实际地址。
3. 打开 **一键配置**，选择客户端。配置完成后，在客户端重新连接 MCP 服务。

| 客户端 | 连接方式 |
| --- | --- |
| Cursor、Windsurf、Trae CN、VS Code、Kiro、Qoder、Devin、Codex CLI | 在一键配置页添加到已有配置文件，也可以复制配置自行合并 |
| Claude CLI、Gemini CLI | 选择用户级或项目级，复制生成的命令到终端执行 |
| 其他支持 Streamable HTTP 的客户端 | 新增 HTTP 服务，填入面板提供的完整 `/mcp` 地址 |

<details>
<summary>手动配置示例 · Cursor JSON / Codex TOML</summary>

将对应条目并入已有配置，保留其他服务。多个项目同时运行时，请分别设置名称和端口。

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

### 3. 先试一次只读查询

在 Creator 里打开一个场景，把下面这句话发给 AI 助手。

> 使用 cocos_scene 的 hierarchy 操作，设置 includeComponents 为 true，读取当前场景层级，找出 Canvas 下所有带 Button 组件的节点。按路径列出它们，先不要修改场景。

<p align="center">
  <img src="docs/images/panel-zh.png" alt="vberAI Cocos MCP 中文面板，离线模式下服务已启动，可复制连接地址、配置端口并管理工具" width="680">
</p>

## 从场景检查到 UI 搭建

| 想做什么 | 可以这样问 | 相关工具 |
| --- | --- | --- |
| 找到布局问题 | 检查结算页的按钮触控区和文字大小，列出没有分配图片的精灵。 | `cocos_scene` · `cocos_validate` · `cocos_view` |
| 搭建一个弹窗 | 在 Canvas 下新建暂停弹窗，包含标题、继续按钮和退出按钮。沿用项目里的字体。 | `cocos_builder` · `cocos_template` · `cocos_label` |
| 批量调整控件 | 找到选关页的关卡卡片，统一按钮尺寸并绑定已有的选关回调。 | `cocos_node` · `cocos_component` · `cocos_composite` |
| 排查丢失的图片 | 列出背包预制体依赖的贴图，检查是否有失效引用。 | `cocos_asset` · `cocos_prefab` |
| 验证动画效果 | 列出角色的 Spine 动画和皮肤，检查入场动画，再为当前场景截图。 | `cocos_animation` · `cocos_spine` · `cocos_capture` |
| 查组件与编辑器信息 | 查询 Label 的可用属性，再读取插件最近的诊断日志。 | `cocos_knowledge` · `cocos_editor` |

[查看全部工具、操作名和源码入口 →](docs/tools.md)

<details>
<summary>开发者示例 · 用 JSON-RPC 查询 cc.Label 的属性</summary>

完成 MCP 初始化后，向面板的 `/mcp` 地址发送以下请求。知识库随插件分发，查询时无需访问外部服务。

```json
{
  "jsonrpc": "2.0",
  "id": 1,
  "method": "tools/call",
  "params": {
    "name": "cocos_knowledge",
    "arguments": { "action": "component_properties", "query": "cc.Label" }
  }
}
```

2.x 的所有工具都通过 `action` 选择操作，包含 `cocos_knowledge`。调用 `tools/list` 可获取当前启用工具的参数定义。

</details>

<details>
<summary>面板导览 · 工具筛选、配置方案与客户端接入</summary>

在 **工具管理** 中按工具名或描述搜索。筛选后，「全选」和「取消全选」只影响当前结果。点击 **配置方案** 可以创建、导入和切换多套工具组合。

<img src="docs/images/tools-zh.png" width="680" alt="工具管理页，包含搜索、配置方案和 16 个工具的独立开关">

在 **一键配置** 中选择「自动配置」修改现有客户端配置，或选择「手动配置」复制 CLI 命令。将指针停在文件夹图标上，可先查看目标路径。

<img src="docs/images/clients-zh.png" width="680" alt="客户端配置页，包含本地服务地址、客户端列表、复制配置和打开配置按钮">

</details>

## 离线使用与项目安全

- **本地运行**。启动插件、调用工具和查询内置知识库均无需联网。你选择的 AI 客户端或模型可能需要联网。
- **默认仅本机可访问**。局域网开关会让同一网络中的其他设备也能操作编辑器。MCP 接口不验证调用者身份，请只在可信网络开启。
- **诊断日志**仅在内存中保留最近 500 条，停服后清空。
- **写入操作会改变项目**，部分操作会自动保存场景。建议先备份或使用版本控制，在「工具管理」中关闭用不到的工具。

## 常见问题

**客户端连不上？** 先在浏览器访问 [默认健康检查地址](http://127.0.0.1:4000/health)。如果面板显示其他端口，请相应替换。返回 `status: ok` 后，确认客户端连接的是 `/mcp`，传输方式为 Streamable HTTP。

**一键配置找不到文件？** 先在客户端创建配置文件，或使用「复制配置」手动合并。面板不会为未安装的客户端创建配置文件。

**找不到面板？** 检查插件是否多套了一层目录，确认 `dist/main.js` 存在，再重启 Creator。端口冲突时服务会向后尝试最多 9 个端口，客户端地址须手动同步。

**需要纯游戏画面？** 打开含 Canvas 的场景，通过 `cocos_capture` 调用 `screenshot`。默认的 `content` 模式使用引擎的 `cc.RenderTexture`，`window` 模式包含编辑器界面。

## 开发与验证

| 命令 | 用途 |
| --- | --- |
| `npm run build` / `npm run watch` | 编译 TypeScript 并校验工具定义，或启动持续编译 |
| `npm run build:prod` | 生成可读的 CommonJS 文件，省略源码映射 |
| `npm test` | 验证工具、本地 HTTP 通信、Studio 入口、面板语言和工具文档 |
| `npm run test:regression` | 检查工具定义、纹理导入和回滚 |
| `npm run docs:tools` | 编译后按照工具定义更新目录 |
| `npm run test:public` | 离线检查源码、图片元数据、外链和依赖锁文件 |
| `npm run test:creator:fixture` / `npm run test:creator` | 创建隔离工程，在 Creator 中打开后执行[实机测试](docs/verification.md) |

运行 `npm run test:ui` 验证面板交互。此开发测试使用本机 Chrome，可用 `CHROME_PATH` 指定可执行文件。

[服务入口](source/main.ts) · [MCP 通信](source/mcp-server.ts) · [工具注册](source/tools/cocos/cocos-tools.ts) · [界面源码](source/panel/index.ts)

## 联系我，互相学习

我是 Aaron（李大仙）。欢迎加微信或发邮件，聊聊你在 Cocos 里用 AI 解决了什么问题，还有哪些步骤值得一起改进。

[**Aaron@vberai.com**](mailto:Aaron@vberai.com) · [查看「联系我」选项卡](docs/images/contact-zh.png)

<img src="static/contact/wechat.jpg" width="264" alt="WeChat · Aaron (李大仙)">

## 关于项目

由 **LiDaxian 与 vberAI** 维护。请通过 [GitHub Issues](https://github.com/DaxianLee/cocos2x-mcp-server/issues) 反馈问题，附上 Creator 版本、复现步骤和已去除个人信息的报错片段。

### 使用条款

本项目提供源代码，允许学习、交流和自行修改。项目代码及其衍生代码不得用于商业用途或转售。
