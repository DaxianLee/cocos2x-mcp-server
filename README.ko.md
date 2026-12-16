![vberAI · Cocos Creator MCP](docs/images/cocos-mcp.png)

<div align="center">

[简体中文](README.md) · [English](README.EN.md) · [繁體中文](README.zh-TW.md) · [日本語](README.ja.md) · **한국어** · [Español](README.es.md) · [Português](README.pt.md) · [Français](README.fr.md) · [Deutsch](README.de.md) · [Русский](README.ru.md) · [Tiếng Việt](README.vi.md)

</div>

# AI 도우미로 Cocos Creator 제어하기

vberAI Cocos MCP로 현재 프로젝트의 씬 구조를 살펴보고 UI를 만들거나 프리팹과 애니메이션을 편집할 수 있습니다. 모든 도구를 오프라인으로 사용할 수 있습니다. ‘vberAI 열기’를 선택하면 기본 브라우저에서 vberAI Studio가 열립니다.

**Cocos Creator 2.4.x** · **도구 16개 · 작업 138개 · 지식 주제 7개**

**[v1.1.4 다운로드](https://github.com/DaxianLee/cocos2x-mcp-server/releases/tag/v1.1.4)**　·　[Windows ZIP](https://github.com/DaxianLee/cocos2x-mcp-server/releases/download/v1.1.4/cocos2x-mcp-server-1.1.4-windows.zip)　·　[Linux ZIP](https://github.com/DaxianLee/cocos2x-mcp-server/releases/download/v1.1.4/cocos2x-mcp-server-1.1.4-linux.zip)　·　[macOS ZIP](https://github.com/DaxianLee/cocos2x-mcp-server/releases/download/v1.1.4/cocos2x-mcp-server-1.1.4-macos.zip)　·　[SHA-256 체크섬](https://github.com/DaxianLee/cocos2x-mcp-server/releases/download/v1.1.4/cocos2x-mcp-server-1.1.4-SHA256SUMS.txt)

macOS에서 Cocos Dashboard로 가져온 별도 테스트 프로젝트를 사용해 Creator 2.4.13의 138개 작업을 모두 확인했습니다. 다른 버전과 모든 매개변수 조합은 검증하지 않았습니다. [테스트 기록](docs/verification.md)

[도구 목록](docs/tools.md) · [vberAI Studio](https://www.vberai.com/zh-CN/studio) · [GitHub](https://github.com/DaxianLee/cocos2x-mcp-server) · [Issues](https://github.com/DaxianLee/cocos2x-mcp-server/issues)

## 엔진에 맞는 MCP 플러그인 선택

Cocos Creator 2.4.x를 사용한다면 이 페이지의 [빠른 시작](#빠른-시작)을 따라 하세요. 다른 엔진을 사용한다면 아래에서 해당 플러그인을 선택하세요.

| 엔진 | GitHub 저장소 | 설치 방법 |
| --- | --- | --- |
| Cocos Creator 3.x | [cocos-mcp-server](https://github.com/DaxianLee/cocos-mcp-server) | 저장소의 README에 따라 3.x용 확장 프로그램을 빌드한 뒤 Creator의 확장 관리자에서 활성화하세요. |
| Unity | [unity-mcp-server](https://github.com/DaxianLee/unity-mcp-server) | `.tgz` 패키지가 있다면 Package Manager의 **+** 메뉴에서 **from tarball** 항목을 선택해 가져오세요. |
| Godot | [godot-mcp](https://github.com/DaxianLee/godot-mcp) | 저장소의 `addons/godot_mcp` 폴더를 프로젝트의 `addons/`에 복사하고 **프로젝트 설정 → 플러그인**에서 활성화하세요. |

## vberAI Studio · 같은 로비를 고대 이집트에서 열대 섬으로

버튼 배치는 그대로 두고 테마를 바꿔 보세요. PSD, Figma 디자인 또는 기존 Cocos 프리팹을 **vberAI Studio**로 가져와 AI로 배경과 아이콘, 버튼을 다시 그릴 수 있습니다.

| 원본 · 고대 이집트 | Studio 적용 · 열대 섬 |
| :---: | :---: |
| [![원본 · 고대 이집트](static/studio/lobby-original.webp)](https://www.vberai.com/zh-CN/studio) | [![Studio 적용 · 열대 섬](static/studio/lobby-tropical.webp)](https://www.vberai.com/zh-CN/studio) |

**[내 게임 UI로 vberAI Studio 체험하기 ↗](https://www.vberai.com/zh-CN/studio)**

1. **Studio에서 아트 제작**　레이어 편집과 배경 제거, 스킨 변경부터 프레임 애니메이션, 음성, 효과음까지 제작하고 Cocos 씬, 프리팹, 이미지로 내보내세요.
2. **Creator에서 동작 확인**　Cocos MCP로 노드, 에셋 참조와 버튼 이벤트를 검사하세요. 다음 수정 때는 프리팹을 Studio로 다시 가져올 수 있습니다.

> 방 참가와 방 만들기 버튼의 클릭 이벤트를 확인하고 누락된 에셋 참조를 나열한 다음 실행 화면을 캡처해 줘.

[Cocos, Unity, Godot용 vberAI 도구 보기 ↗](https://vberai.com/)

## 빠른 시작

**오프라인 설치**

Creator를 닫고 운영체제에 맞는 ZIP을 모두 풀어 주세요. 압축을 푼 폴더에서 예시 경로를 프로젝트 루트로 바꾸고 명령을 실행하세요. 실행에 필요한 패키지가 포함되어 있어 npm이 필요 없습니다.

| OS | ZIP · v1.1.4 | PowerShell / Bash |
| --- | --- | --- |
| Windows | [`cocos2x-mcp-server-1.1.4-windows.zip`](https://github.com/DaxianLee/cocos2x-mcp-server/releases/download/v1.1.4/cocos2x-mcp-server-1.1.4-windows.zip) | `.\install-windows.ps1 -ProjectPath "D:\Games\My Game"` |
| Linux | [`cocos2x-mcp-server-1.1.4-linux.zip`](https://github.com/DaxianLee/cocos2x-mcp-server/releases/download/v1.1.4/cocos2x-mcp-server-1.1.4-linux.zip) | `bash ./install-linux.sh "/home/me/My Game"` |
| macOS | [`cocos2x-mcp-server-1.1.4-macos.zip`](https://github.com/DaxianLee/cocos2x-mcp-server/releases/download/v1.1.4/cocos2x-mcp-server-1.1.4-macos.zip) | `bash ./install-macos.sh "/Users/me/My Game"` |

압축을 푼 폴더를 아래 경로로 직접 복사해도 됩니다. 설치 프로그램은 기존 확장 기능을 덮어쓰지 않습니다. 이전 버전을 백업한 뒤 다른 곳으로 옮기세요.

`packages/cocos2x-mcp-server/package.json` · `packages/cocos2x-mcp-server/dist/main.js`

기본적으로 패널을 열 때 vberAI에서 새 버전을 확인하고 새 버전이 있으면 패널 언어로 변경 내역을 요청합니다. 계정, 기기 ID, 프로젝트 내용은 전송하지 않습니다. 서버 탭에서 자동 확인을 끄거나 수동으로 확인할 수 있습니다. 다운로드 페이지는 클릭할 때만 열립니다.

업데이트 서버에 연결할 수 없어도 즉시 MCP를 시작하고 클라이언트를 연결해 도구를 사용할 수 있습니다. 자동 확인에 실패해도 알림이 뜨지 않습니다. 수동 확인 창은 언제든 닫을 수 있으며 실패하면 다시 시도할 수 있습니다.

<details>
<summary><strong>소스 설치와 패키징</strong></summary>

[npm 10](https://docs.npmjs.com/downloading-and-installing-node-js-and-npm/)이 포함된 [Node.js 22.12+](https://nodejs.org/en/download)와 [Git](https://git-scm.com/downloads)을 설치하세요. 터미널을 다시 열어 버전을 확인한 뒤 **별도의 소스 작업 폴더**에서 실행하세요.

Windows는 .msi, macOS는 .pkg를 선택하고 Linux는 배포판 안내를 따르세요.

```bash
node --version
npm --version
npm ci --ignore-scripts
npm run build:prod
npm test
npm run package
npm run test:packages
```

잠긴 버전은 `npm ci`로 설치하세요. 의존성을 추가하거나 업데이트할 때는 `npm install`을 사용하세요.

확장 폴더에서 `npm run package`를 실행하면 `releases/`에 세 운영체제용 ZIP과 SHA-256 목록이 생성됩니다. 개별 패키징도 가능합니다.

- [Windows](scripts/package-windows.ps1) · `npm run package:windows`
- [Linux](scripts/package-linux.sh) · `npm run package:linux`
- [macOS](scripts/package-macos.sh) · `npm run package:macos`

패키징 후 `npm run test:packages` 명령으로 ZIP, 설치 및 덮어쓰기 방지를 확인하세요.

</details>

1. 프로젝트를 다시 열고 **확장 → vberAI · Cocos MCP 2.x**를 선택하세요.
   - **서버 시작** → `http://127.0.0.1:4000/mcp`. 포트가 사용 중이면 패널에 표시된 실제 주소를 사용하세요.
   - **빠른 설정** → Cursor, Windsurf, Trae CN, VS Code, Kiro, Qoder, Devin, Codex CLI.
2. **수동 구성 (Claude CLI + Gemini CLI)** → Claude CLI, Gemini CLI.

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

씬을 연 뒤 AI 도우미에게 읽기 전용 작업을 요청해 보세요.

> cocos_scene으로 현재 씬 계층을 확인하고 Canvas 아래에서 Button 컴포넌트가 있는 노드의 경로를 나열해 줘. 씬은 변경하지 마.

<p align="center">
  <img src="docs/images/panel-en.png" alt="vberAI · Cocos MCP" width="650">
</p>

## 연결과 안전

기본 설정은 로컬 연결만 허용합니다. LAN 모드에서는 호출자를 인증하지 않으므로 신뢰할 수 있는 네트워크에서만 사용하세요. 일부 작업은 씬을 자동 저장하므로 프로젝트를 먼저 백업하세요. AI 클라이언트는 인터넷 연결이 필요할 수 있습니다.

- MCP → `http://127.0.0.1:4000/mcp`
- HTTP → `http://127.0.0.1:4000/health`
- [도구 목록](docs/tools.md) → `tools/list` · `cocos_knowledge` · `cocos_validate`

## 문제 해결

패널이 보이지 않으면 폴더가 중첩되지 않았는지 확인하고 Creator를 다시 시작하세요. 연결이 안 되면 패널의 포트로 `/health`를 확인하고 클라이언트 주소에 `/mcp`를 사용하세요.

[Tools](docs/images/tools-en.png) · [MCP](docs/images/clients-en.png)

## 함께 배워요

Aaron(李大仙)입니다. WeChat이나 이메일로 Cocos에서 AI를 활용한 경험을 나눠 주세요.

[**Aaron@vberai.com**](mailto:Aaron@vberai.com) · [연락하기 탭 보기](docs/images/contact-en.png)

<img src="static/contact/wechat.jpg" width="264" alt="WeChat · Aaron (李大仙)">

## 라이선스

학습, 정보 교류 및 개인적인 수정을 위해 소스 코드를 사용할 수 있습니다. 이 프로젝트의 코드와 파생 코드는 상업적 사용 및 재판매가 금지됩니다.

[vberAI Studio](https://www.vberai.com/zh-CN/studio)
