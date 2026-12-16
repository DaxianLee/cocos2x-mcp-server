# Cocos Creator 2.x 实机验证

[简体中文](../README.md) · [English](../README.EN.md) · [逐项结果 / Action results](creator-2.4.13.json) · [工具与参数](tools.md)

在 macOS 上使用 Creator 2.4.13 和插件 1.1.4 完成验证。初次验证 1.1.0 时通过 Cocos Dashboard 2.2.1 导入独立工程。验证 1.1.4 时通过 Creator 的 `--path` 打开新生成的隔离工程，加载 macOS ZIP 中的插件。全量测试时工程中只有待测插件。记录中的 SHA-256 对应该安装包。

| 检查 | 通过情况 |
| --- | --- |
| 实机 MCP | 16 个工具、138 个不同操作均有成功用例。共 165 项正向检查、10 项预期拒绝 |
| 场景切换和预览 | 另做 3 轮，每轮 7 项，包含新建、保存、切回原场景、预览、刷新和停止 |
| 动画与视图 | 另做 5 轮，每轮 35 项，包含 33 项成功和 2 项预期拒绝 |
| 离线与回归 | 29 个离线用例和 92 个回归断言通过 |
| 面板 | 在 Chromium 中测试编译后的四个页面、真实本地服务、20 种语言、筛选、配置、复制状态随停服重置以及 Studio、GitHub、Issues 点击 |
| 更新检查 | 在 Creator 内置运行时中验证 TLS 握手超时。在隔离面板中测试离线启动、会话连续性、重试、关闭、跳过版本和长日志 |
| 分发 | 3 个安装包共 9 项检查。离线重装依赖后重新构建，三个 ZIP 的 SHA-256 均与前一轮相同 |

## 1.1.4 审查记录

| 范围 | 发现和修正 | 验证方式 |
| --- | --- | --- |
| 仓库与问题反馈 | 1.1.3 页脚缺少 GitHub 和 Issues。现指向 [2.x 仓库](https://github.com/DaxianLee/cocos2x-mcp-server) 和 [Issues](https://github.com/DaxianLee/cocos2x-mcp-server/issues) | 对照 11 份 README、插件清单和 ZIP 内的入口。点击测试截获系统浏览器调用，核对地址和面板留在原页。另核对了公开仓库和 Issues 页面 |
| 客户端配置 | 旧版仅按名称和本地 URL 格式判断，可能误删其他端口的配置。现按实际服务地址和客户端生成格式核对，保留含额外字段的配置 | 在 8 种客户端的临时文件中验证添加、识别和删除。另测同名冲突、手动修改和批量删除 |
| 资源写入 | 字符串 `"false"` 曾触发覆盖。现要求布尔值 `true`。文件夹导入先检查目标树的重名冲突 | 实机回读被拒绝的文件与主动覆盖后的内容。离线验证后续文件重名时不会提前写入前面的文件 |
| 截图 | 切换场景时曾将中间场景当作目标。现在等待指定 UUID | 模拟三个场景依次加载，实机跨场景截图后回读节点和 PNG |
| 动画 | 根轨道改存到 `curveData.props` 或 `curveData.comps`，子节点轨道保留在 `paths`。图片序列引用 SpriteFrame UUID。单独更新事件或轨道时保留另一项 | 比对本机 2.4.13 示例结构、磁盘文件、图片元数据和加载后的动画曲线。重复验证播放状态与场景视图 |
| 文件完整性 | 连续写入时曾出现编辑器读到不完整 JSON。现在先完整写入临时文件，再替换动画或纹理元数据 | 模拟替换失败，核对原文件和临时目录。最终实机日志中未再出现此前的时间轴异常和动画导入错误 |
| 本地信息 | 为项目设置和内存日志补充嵌套键值对、连接信息及本地路径的脱敏 | 使用合成数据，核对返回值与原始文件。MCP 初始化及工具结果仍向已连接的客户端提供项目路径，用于核对当前工程 |
| 依赖 | npm 审计最初报告 15 个受影响的依赖项，含间接依赖。升级 Vue 与面板测试用 Puppeteer，更新锁文件，保留打包所需的 CommonJS 声明 | 在隔离目录核对相同的 53 个公开依赖，审计结果为 0 项。该结果仅代表本次查询时 npm 已收录的风险 |

客户端端口或配置字段改变后，同名条目需在客户端内手动核对。自动配置会重新序列化 JSON 或 TOML，注释和排版可能改变。文件夹预检覆盖已存在的冲突，无法保证磁盘故障或并发写入时整批回滚。

## 更新检查

- 1.1.4 的更新检查与本地服务分开执行。版本和更新日志请求分别限时 5 秒。若编辑器未回传结果，面板在 11 秒后恢复检查按钮。等待期间可以关闭手动检查窗口并使用其他功能。
- `npm run test:packages` 让本机测试服务器接收 TLS 握手后保持静默。三份安装包均在 Node 22 和 Creator 内置 Node 14 中启动 MCP，超时前通过 HTTP 读取模拟场景、创建和修改节点。超时后使用原会话删除节点，并查询场景列表。此项使用模拟的编辑器接口，完整编辑器回归单独进行。
- `npm run test:ui` 让自动检查挂起，期间从面板启动本机服务、切换四个页面、列出 16 个工具，在超时前后通过同一会话调用 `cocos_knowledge`。另模拟丢失检查更新的 IPC 回调，确认服务可以停止，手动重试后迟到的旧回调不会覆盖新结果。
- 离线用例覆盖 DNS、连接和证书错误、HTTP 503、提前断开、无响应、异常数据及更新日志超时。日志服务单独失效时，保留版本接口已返回的说明。
- 先前使用 1.1.2 在 Creator 内置运行时中访问过公开接口，当时线上版本为 1.1.0，自动和手动检查均未请求旧版日志或返回下载地址。1.1.4 的故障测试均在本地完成。[查看更新弹窗](images/update-zh.png)。
- 有新版时获取对应语言的更新日志。同版本仅在手动检查时获取日志，内容为空就隐藏日志区域。自动检查失败时保持静默。手动检查失败时可以在同一窗口重试，关闭后收到回复也不会重新弹窗。
- 面板测试使用模拟版本服务，验证重复点击只产生一次请求、关闭自动检查后重开面板不会发起请求、手动查看已跳过的版本、下载地址白名单、日志以纯文本显示、窄窗口及减少动态效果偏好。测试拦截浏览器跳转，不下载或运行任何更新文件。
- `npm test` 和 `npm run test:ui` 使用本地测试数据，无需访问版本服务。安装包的实际更新检查使用 vberAI 公共服务。

## 实际核对的内容

- 测试通过 `initialize`、`tools/list`、`tools/call` 访问运行中的插件，结合场景回读和磁盘文件判断结果。逐项记录只保留操作名称与统计，不包含游戏数据或本机路径。
- 核对节点增删、组件属性、点击事件序列化、图片与字体绑定、Spine 状态、动画文件与播放状态、预制体编辑及回退。图片复制检查原始字节，导入类型和九宫格边框检查元数据。截图检查 PNG 与返回数据一致。
- 拒绝覆盖已存在的复制、移动和预制体目标，拒绝直接写场景、导入隐藏文件、设置无效组件属性及聚焦不存在的节点。
- 视图工具核对四种变换工具的切换与回读。聚焦使用节点选择和场景视图，重置聚焦 Canvas。预览使用当前工程的实际端口。默认预览窗口由插件管理，指定 `platform: "browser"` 时需自行关闭外部标签页。
- `console_logs` 和 `console_clear` 作用于插件内存日志，与 `mcp_log_read` 和 `mcp_log_clear` 共用记录。插件不会读取其他扩展的控制台历史。
- 最终一轮实机日志包含 9 条 Chromium DisplayCompositor 的 GL 错误和旧运行时弃用告警。截图有像素内容，预览启动、刷新和关闭检查通过。另一次独立诊断检查了预览加载和刷新后的画面，能看到测试场景。没有进行逐帧渲染比对，也未穷举每个参数组合。

## 如何复测

使用 Node.js 22.12 或更高版本、npm 和本机 Creator 2.4.13。实机用例会增删资源并保存场景，只能在脚本专门生成的测试工程中运行。不要把它指向工作项目。

```sh
npm ci --ignore-scripts
npm run build:prod
npm test
npm run test:ui
npm run test:public
npm run package
npm run test:packages
npm run test:creator:fixture
```

脚本从本机 Creator 安装目录的模板创建 `.work/vberAI-2x-QA`。如安装位置不同，设置 `CREATOR_TEMPLATES` 指向包含 `hello-world` 和 `example-cases` 的目录。若目标已存在，脚本会退出。示例和测试输出仅保存在忽略目录中。

在 Dashboard 导入该工程，使用 Creator 2.4.13 打开并等候导入完成。确认测试工程在前台，运行 `npm run test:creator`。测试验证目录标记、真实工程路径和本机端口 48371 至 48380，逐次传入 `expectedProject`。普通安装的默认端口仍为 4000。重复测试可用 `node test-cases/creator-live.mjs scenes preview` 和 `node test-cases/creator-live.mjs anim view`。详细结果位于 `.work/live-*.json`。完成后关闭测试工程，再移除该临时目录。

## 源码与包检查范围

`npm run test:public` 检查公开工作区和编译文件，排除 Git 元数据、依赖目录、构建临时目录和测试输出。它检查受限文件类型、常见凭据特征、个人路径、图片元数据、运营模块特征、外链、依赖来源及安装脚本。仅报告规则与文件名。该检查不查询在线漏洞库。另行使用 `npm audit --package-lock-only --ignore-scripts` 查询 npm 依赖审计结果。

`npm run test:packages` 校验归档内容、文件摘要、版权文件、安装脚本及已有扩展保护。三份载荷均在 macOS 上使用 Node 22.20.0 和 Creator 内置 Node 14.16.0 / Electron 13.1.4 检查。Linux 的 Bash 安装脚本在 macOS 上执行，Windows 安装脚本做静态检查和手动解压测试。未在 Windows、Linux 或其他 Creator 补丁版本上运行完整编辑器。客户端写入只使用临时配置文件。

## Reproducing the editor test

Run the commands above, import the generated disposable project in Cocos Dashboard, open it in Creator 2.4.13 and run `npm run test:creator`. The test modifies that project. It checks its marker, absolute path and loopback port before issuing requests. The [record](creator-2.4.13.json) lists the 138 actions covered on macOS, ten expected rejections, three scene and preview repeats, and five animation and view repeats. Windows and Linux were checked at package level. The test does not cover all argument combinations or native operation on those platforms.
