![vberAI · Cocos Creator MCP](docs/images/cocos-mcp.png)

<div align="center">

[简体中文](README.md) · [English](README.EN.md) · [繁體中文](README.zh-TW.md) · [日本語](README.ja.md) · [한국어](README.ko.md) · [Español](README.es.md) · [Português](README.pt.md) · [Français](README.fr.md) · **Deutsch** · [Русский](README.ru.md) · [Tiếng Việt](README.vi.md)

</div>

# Cocos Creator mit einem KI-Assistenten steuern

vberAI Cocos MCP verbindet den Assistenten mit dem geöffneten Projekt. Du kannst Szenen untersuchen, Oberflächen erstellen, Prefabs verwalten und Animationen bearbeiten. Alle Werkzeuge funktionieren offline. „vberAI öffnen“ öffnet vberAI Studio im Standardbrowser.

**Cocos Creator 2.4.x** · **16 Werkzeuge · 138 Aktionen · 7 Wissensthemen**

**[Download v1.1.4](https://github.com/DaxianLee/cocos2x-mcp-server/releases/tag/v1.1.4)**　·　[Windows ZIP](https://github.com/DaxianLee/cocos2x-mcp-server/releases/download/v1.1.4/cocos2x-mcp-server-1.1.4-windows.zip)　·　[Linux ZIP](https://github.com/DaxianLee/cocos2x-mcp-server/releases/download/v1.1.4/cocos2x-mcp-server-1.1.4-linux.zip)　·　[macOS ZIP](https://github.com/DaxianLee/cocos2x-mcp-server/releases/download/v1.1.4/cocos2x-mcp-server-1.1.4-macos.zip)　·　[SHA-256-Prüfsummen](https://github.com/DaxianLee/cocos2x-mcp-server/releases/download/v1.1.4/cocos2x-mcp-server-1.1.4-SHA256SUMS.txt)

Wir haben alle 138 Aktionen unter macOS in Creator 2.4.13 mit einem über das Cocos Dashboard importierten Testprojekt geprüft. Andere Versionen und sämtliche Parameterkombinationen wurden nicht vollständig geprüft. [Testbericht](docs/verification.md)

[Werkzeugkatalog](docs/tools.md) · [vberAI Studio](https://www.vberai.com/zh-CN/studio) · [GitHub](https://github.com/DaxianLee/cocos2x-mcp-server) · [Issues](https://github.com/DaxianLee/cocos2x-mcp-server/issues)

## Das passende MCP-Plugin für deine Engine

Für Cocos Creator 2.4.x folge dem [Schnellstart](#schnellstart) auf dieser Seite. Für andere Projekte wähle das passende Plugin aus der Tabelle.

| Engine | GitHub-Repository | Installation |
| --- | --- | --- |
| Cocos Creator 3.x | [cocos-mcp-server](https://github.com/DaxianLee/cocos-mcp-server) | Erstelle die Erweiterung für 3.x nach der Anleitung in der README des Repositorys und aktiviere sie im Erweiterungsmanager von Creator. |
| Unity | [unity-mcp-server](https://github.com/DaxianLee/unity-mcp-server) | Wenn du bereits ein `.tgz`-Paket hast, öffne im Package Manager das Menü **+** und importiere es über **from tarball**. |
| Godot | [godot-mcp](https://github.com/DaxianLee/godot-mcp) | Kopiere den Ordner `addons/godot_mcp` aus dem Repository in das Verzeichnis `addons/` deines Projekts. Aktiviere das Plugin unter **Projekteinstellungen → Plugins**. |

## vberAI Studio · Eine Lobby, zwei Welten

Ein neues Thema mit derselben Anordnung der Schaltflächen? Importiere eine PSD-Datei, einen Figma-Entwurf oder ein Cocos-Prefab in **vberAI Studio**. Gestalte Hintergrund, Symbole und Schaltflächen mit KI neu.

| Original · Altes Ägypten | Studio · Tropeninsel |
| :---: | :---: |
| [![Original · Altes Ägypten](static/studio/lobby-original.webp)](https://www.vberai.com/zh-CN/studio) | [![Studio · Tropeninsel](static/studio/lobby-tropical.webp)](https://www.vberai.com/zh-CN/studio) |

**[vberAI Studio mit deiner Spieloberfläche testen ↗](https://www.vberai.com/zh-CN/studio)**

1. **In Studio gestalten**　Bearbeite Ebenen, stelle Sprites frei und erstelle Bildfolgen, Stimmen und Effekte. Exportiere Szenen, Prefabs und Grafiken für Cocos.
2. **In Creator prüfen**　Lass Cocos MCP Knoten, Ressourcen und Klickereignisse prüfen. Für die nächste Änderung öffnest du das Prefab erneut in Studio.

> Prüfe die Klickereignisse für Raumbeitritt und Raumerstellung, liste fehlende Referenzen auf und erstelle einen Screenshot der laufenden Lobby.

[vberAI für Cocos, Unity und Godot entdecken ↗](https://vberai.com/)

## Schnellstart

**Offline installieren**

Schließe Creator und entpacke das ZIP für dein System vollständig. Führe im entpackten Ordner den Befehl mit deinem Projektpfad aus. Die Laufzeitabhängigkeiten sind enthalten, npm ist dafür nicht nötig.

| OS | ZIP · v1.1.4 | PowerShell / Bash |
| --- | --- | --- |
| Windows | [`cocos2x-mcp-server-1.1.4-windows.zip`](https://github.com/DaxianLee/cocos2x-mcp-server/releases/download/v1.1.4/cocos2x-mcp-server-1.1.4-windows.zip) | `.\install-windows.ps1 -ProjectPath "D:\Games\My Game"` |
| Linux | [`cocos2x-mcp-server-1.1.4-linux.zip`](https://github.com/DaxianLee/cocos2x-mcp-server/releases/download/v1.1.4/cocos2x-mcp-server-1.1.4-linux.zip) | `bash ./install-linux.sh "/home/me/My Game"` |
| macOS | [`cocos2x-mcp-server-1.1.4-macos.zip`](https://github.com/DaxianLee/cocos2x-mcp-server/releases/download/v1.1.4/cocos2x-mcp-server-1.1.4-macos.zip) | `bash ./install-macos.sh "/Users/me/My Game"` |

Alternativ kannst du den entpackten Ordner an den folgenden Ort kopieren. Sichere und verschiebe ältere Versionen vorher. Das Skript überschreibt keine Installation.

`packages/cocos2x-mcp-server/package.json` · `packages/cocos2x-mcp-server/dist/main.js`

Beim Öffnen prüft das Panel standardmäßig bei vberAI, ob ein Update vorliegt, und lädt gegebenenfalls die Versionshinweise in der gewählten Sprache. Konto, Gerätekennung und Projektdaten bleiben lokal. Im Server-Tab kannst du die automatische Prüfung ausschalten oder manuell nach Updates suchen. Die Downloadseite öffnet sich nur per Klick.

Auch wenn der Update-Server nicht erreichbar ist, kannst du MCP sofort starten, Clients verbinden und Werkzeuge verwenden. Schlägt die automatische Prüfung fehl, erscheint kein Dialog. Eine manuelle Prüfung kannst du jederzeit schließen und bei einem Fehler wiederholen.

<details>
<summary><strong>Aus dem Quellcode installieren und paketieren</strong></summary>

Installiere [Node.js 22.12+](https://nodejs.org/en/download) mit [npm 10](https://docs.npmjs.com/downloading-and-installing-node-js-and-npm/) und [Git](https://git-scm.com/downloads). Öffne das Terminal erneut, prüfe die Versionen und starte im **separaten Quellcodeverzeichnis**.

Wähle .msi für Windows, .pkg für macOS oder die Anleitung für deine Linux-Distribution.

```bash
node --version
npm --version
npm ci --ignore-scripts
npm run build:prod
npm test
npm run package
npm run test:packages
```

Mit `npm ci` installierst du die festgelegten Versionen. Zum Hinzufügen oder Aktualisieren von Abhängigkeiten dient `npm install`.

Im Erweiterungsordner erstellt `npm run package` alle drei ZIP-Dateien und SHA-256-Prüfsummen in `releases/`. Du kannst auch nur eine Plattform wählen.

- [Windows](scripts/package-windows.ps1) · `npm run package:windows`
- [Linux](scripts/package-linux.sh) · `npm run package:linux`
- [macOS](scripts/package-macos.sh) · `npm run package:macos`

Prüfe danach mit `npm run test:packages` die ZIP-Dateien, die Installation und den Schutz der alten Version.

</details>

1. Öffne das Projekt erneut und wähle **Extension → vberAI · Cocos MCP 2.x**.
   - **Server starten** → `http://127.0.0.1:4000/mcp`. Ist der Port belegt, verwende die im Panel angezeigte Adresse.
   - **Schnellkonfig** → Cursor, Windsurf, Trae CN, VS Code, Kiro, Qoder, Devin, Codex CLI.
2. **Manuelle Konfig (Claude CLI + Gemini CLI)** → Claude CLI, Gemini CLI.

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

Öffne eine Szene und teste zunächst eine reine Leseabfrage.

> Lies mit cocos_scene die aktuelle Hierarchie. Liste alle Knotenpfade unter Canvas mit einer Button-Komponente auf. Lass die Szene unverändert.

<p align="center">
  <img src="docs/images/panel-en.png" alt="vberAI · Cocos MCP" width="650">
</p>

## Verbindung und Sicherheit

Der Server akzeptiert standardmäßig nur lokale Verbindungen. Im LAN erfolgt keine Prüfung der Clients. Aktiviere den Zugriff nur in vertrauenswürdigen Netzen. Einige Aktionen speichern Szenen automatisch. Sichere dein Projekt vorher. Der KI-Client benötigt eventuell Internetzugriff.

- MCP → `http://127.0.0.1:4000/mcp`
- HTTP → `http://127.0.0.1:4000/health`
- [Werkzeugkatalog](docs/tools.md) → `tools/list` · `cocos_knowledge` · `cocos_validate`

## Fehlerbehebung

Fehlt das Panel, prüfe die Ordnertiefe und starte Creator neu. Bei Verbindungsproblemen teste `/health` am angezeigten Port. Der Client benötigt `/mcp`.

[Tools](docs/images/tools-en.png) · [MCP](docs/images/clients-en.png)

## Voneinander lernen

Ich bin Aaron (李大仙). Schreib mir über WeChat oder per E-Mail, wie du KI in Cocos einsetzt.

[**Aaron@vberai.com**](mailto:Aaron@vberai.com) · [Kontakt-Tab ansehen](docs/images/contact-en.png)

<img src="static/contact/wechat.jpg" width="264" alt="WeChat · Aaron (李大仙)">

## Lizenz

Du darfst den Quellcode zu Lernzwecken untersuchen, diskutieren und für den persönlichen Gebrauch ändern. Kommerzielle Nutzung und Weiterverkauf des Codes und seiner Ableitungen sind untersagt.

[vberAI Studio](https://www.vberai.com/zh-CN/studio)
