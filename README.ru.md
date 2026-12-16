![vberAI · Cocos Creator MCP](docs/images/cocos-mcp.png)

<div align="center">

[简体中文](README.md) · [English](README.EN.md) · [繁體中文](README.zh-TW.md) · [日本語](README.ja.md) · [한국어](README.ko.md) · [Español](README.es.md) · [Português](README.pt.md) · [Français](README.fr.md) · [Deutsch](README.de.md) · **Русский** · [Tiếng Việt](README.vi.md)

</div>

# Управляйте Cocos Creator через ИИ-ассистента

vberAI Cocos MCP подключает ассистента к открытому проекту. Изучайте иерархию сцен, создавайте интерфейсы, работайте с префабами и анимацией. Все инструменты доступны без интернета. Кнопка «Открыть vberAI» открывает vberAI Studio в браузере по умолчанию.

**Cocos Creator 2.4.x** · **16 инструментов · 138 действий · 7 справочных тем**

**[Скачать v1.1.4](https://github.com/DaxianLee/cocos2x-mcp-server/releases/tag/v1.1.4)**　·　[Windows ZIP](https://github.com/DaxianLee/cocos2x-mcp-server/releases/download/v1.1.4/cocos2x-mcp-server-1.1.4-windows.zip)　·　[Linux ZIP](https://github.com/DaxianLee/cocos2x-mcp-server/releases/download/v1.1.4/cocos2x-mcp-server-1.1.4-linux.zip)　·　[macOS ZIP](https://github.com/DaxianLee/cocos2x-mcp-server/releases/download/v1.1.4/cocos2x-mcp-server-1.1.4-macos.zip)　·　[Контрольные суммы SHA-256](https://github.com/DaxianLee/cocos2x-mcp-server/releases/download/v1.1.4/cocos2x-mcp-server-1.1.4-SHA256SUMS.txt)

Все 138 операций проверены в Creator 2.4.13 на macOS в отдельном проекте, импортированном через Cocos Dashboard. Другие версии и все возможные сочетания параметров не проверялись. [Результаты](docs/verification.md)

[Каталог инструментов](docs/tools.md) · [vberAI Studio](https://www.vberai.com/zh-CN/studio) · [GitHub](https://github.com/DaxianLee/cocos2x-mcp-server) · [Issues](https://github.com/DaxianLee/cocos2x-mcp-server/issues)

## Выбор плагина MCP для вашего движка

Для Cocos Creator 2.4.x перейдите к разделу [«Быстрый старт»](#быстрый-старт) на этой странице. Для других проектов выберите плагин в таблице.

| Движок | Репозиторий на GitHub | Установка |
| --- | --- | --- |
| Cocos Creator 3.x | [cocos-mcp-server](https://github.com/DaxianLee/cocos-mcp-server) | Соберите расширение для 3.x по инструкции в README репозитория и включите его в менеджере расширений Creator. |
| Unity | [unity-mcp-server](https://github.com/DaxianLee/unity-mcp-server) | Если у вас уже есть пакет `.tgz`, откройте меню **+** в Package Manager и выберите пункт **from tarball** для импорта. |
| Godot | [godot-mcp](https://github.com/DaxianLee/godot-mcp) | Скопируйте папку `addons/godot_mcp` из репозитория в каталог `addons/` проекта и включите плагин в разделе **Настройки проекта → Плагины**. |

## vberAI Studio · Одно лобби, два мира

Хотите сменить стиль, сохранив расположение кнопок? Импортируйте PSD, макет Figma или префаб Cocos в **vberAI Studio**. Перерисуйте фон, значки и кнопки с помощью ИИ.

| Исходный вариант · Древний Египет | После Studio · Тропический остров |
| :---: | :---: |
| [![Исходный вариант · Древний Египет](static/studio/lobby-original.webp)](https://www.vberai.com/zh-CN/studio) | [![После Studio · Тропический остров](static/studio/lobby-tropical.webp)](https://www.vberai.com/zh-CN/studio) |

**[Попробовать vberAI Studio на интерфейсе своей игры ↗](https://www.vberai.com/zh-CN/studio)**

1. **Создавайте в Studio**　Редактируйте слои, вырезайте спрайты, создавайте покадровую анимацию, озвучку и звуки. Экспортируйте сцены, префабы и графику для Cocos.
2. **Проверяйте в Creator**　Попросите Cocos MCP проверить узлы, ссылки и события кнопок. Для дальнейших правок верните префаб в Studio.

> Проверь обработчики входа и создания комнаты, перечисли недостающие ресурсы и сделай снимок запущенного лобби.

[Инструменты vberAI для Cocos, Unity и Godot ↗](https://vberai.com/)

## Быстрый старт

**Установка без сети**

Закройте Creator и полностью распакуйте ZIP для своей системы. Из распакованной папки запустите команду, подставив путь к корню проекта. Все зависимости уже включены, npm не нужен.

| OS | ZIP · v1.1.4 | PowerShell / Bash |
| --- | --- | --- |
| Windows | [`cocos2x-mcp-server-1.1.4-windows.zip`](https://github.com/DaxianLee/cocos2x-mcp-server/releases/download/v1.1.4/cocos2x-mcp-server-1.1.4-windows.zip) | `.\install-windows.ps1 -ProjectPath "D:\Games\My Game"` |
| Linux | [`cocos2x-mcp-server-1.1.4-linux.zip`](https://github.com/DaxianLee/cocos2x-mcp-server/releases/download/v1.1.4/cocos2x-mcp-server-1.1.4-linux.zip) | `bash ./install-linux.sh "/home/me/My Game"` |
| macOS | [`cocos2x-mcp-server-1.1.4-macos.zip`](https://github.com/DaxianLee/cocos2x-mcp-server/releases/download/v1.1.4/cocos2x-mcp-server-1.1.4-macos.zip) | `bash ./install-macos.sh "/Users/me/My Game"` |

Можно также скопировать распакованную папку по указанному ниже пути. Сохраните резервную копию и перенесите старую версию. Установщик не перезаписывает расширения.

`packages/cocos2x-mcp-server/package.json` · `packages/cocos2x-mcp-server/dist/main.js`

По умолчанию при открытии панели расширение проверяет наличие новой версии на vberAI и запрашивает список изменений на языке панели. Данные аккаунта, идентификатор устройства и содержимое проекта не передаются. На вкладке сервера можно отключить автопроверку или проверить обновления вручную. Страница загрузки открывается только по нажатию.

Даже если сервер обновлений недоступен, вы можете сразу запустить MCP, подключить клиент и использовать инструменты. При сбое автоматической проверки уведомление не появляется. Окно ручной проверки можно закрыть в любой момент, а при ошибке проверку можно повторить.

<details>
<summary><strong>Установка из исходников и сборка архивов</strong></summary>

Установите [Node.js 22.12+](https://nodejs.org/en/download) с [npm 10](https://docs.npmjs.com/downloading-and-installing-node-js-and-npm/) и [Git](https://git-scm.com/downloads). Откройте терминал заново, проверьте версии и выполните команды из **отдельной папки для исходного кода**.

Выберите .msi для Windows, .pkg для macOS или инструкцию для вашего дистрибутива Linux.

```bash
node --version
npm --version
npm ci --ignore-scripts
npm run build:prod
npm test
npm run package
npm run test:packages
```

Команда `npm ci` устанавливает зафиксированные версии. Для добавления или обновления зависимостей используйте `npm install`.

В каталоге расширения выполните `npm run package`, чтобы создать три ZIP и контрольные суммы SHA-256 в `releases/`, или выберите одну платформу.

- [Windows](scripts/package-windows.ps1) · `npm run package:windows`
- [Linux](scripts/package-linux.sh) · `npm run package:linux`
- [macOS](scripts/package-macos.sh) · `npm run package:macos`

После сборки выполните `npm run test:packages` для проверки архивов, установки и защиты от перезаписи.

</details>

1. Снова откройте проект и выберите **Расширения → vberAI · Cocos MCP 2.x**.
   - **Запустить сервер** → `http://127.0.0.1:4000/mcp`. Если порт занят, используйте адрес из панели.
   - **Быстрая настройка** → Cursor, Windsurf, Trae CN, VS Code, Kiro, Qoder, Devin, Codex CLI.
2. **Ручная настройка (Claude CLI + Gemini CLI)** → Claude CLI, Gemini CLI.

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

Откройте сцену и начните с запроса без изменений.

> С помощью cocos_scene прочитай иерархию сцены. Перечисли пути узлов под Canvas с компонентом Button. Ничего не меняй.

<p align="center">
  <img src="docs/images/panel-en.png" alt="vberAI · Cocos MCP" width="650">
</p>

## Подключение и безопасность

По умолчанию доступны только локальные подключения. В режиме LAN сервер не проверяет клиентов. Включайте его только в доверенной сети. Некоторые операции автоматически сохраняют сцену. Сделайте резервную копию проекта. Клиенту ИИ может потребоваться интернет.

- MCP → `http://127.0.0.1:4000/mcp`
- HTTP → `http://127.0.0.1:4000/health`
- [Каталог инструментов](docs/tools.md) → `tools/list` · `cocos_knowledge` · `cocos_validate`

## Устранение неполадок

Если панели нет, проверьте вложенность папок и перезапустите Creator. При ошибке связи проверьте `/health` на порту из панели. Для клиента укажите путь `/mcp`.

[Tools](docs/images/tools-en.png) · [MCP](docs/images/clients-en.png)

## Давайте учиться друг у друга

Я Аарон (李大仙). Напишите мне в WeChat или по электронной почте, как вы используете ИИ в Cocos.

[**Aaron@vberai.com**](mailto:Aaron@vberai.com) · [Посмотреть вкладку контактов](docs/images/contact-en.png)

<img src="static/contact/wechat.jpg" width="264" alt="WeChat · Aaron (李大仙)">

## Лицензия

Исходный код доступен для изучения, обсуждения и личных изменений. Коммерческое использование и перепродажа кода и его производных запрещены.

[vberAI Studio](https://www.vberai.com/zh-CN/studio)
