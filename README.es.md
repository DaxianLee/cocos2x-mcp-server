![vberAI · Cocos Creator MCP](docs/images/cocos-mcp.png)

<div align="center">

[简体中文](README.md) · [English](README.EN.md) · [繁體中文](README.zh-TW.md) · [日本語](README.ja.md) · [한국어](README.ko.md) · **Español** · [Português](README.pt.md) · [Français](README.fr.md) · [Deutsch](README.de.md) · [Русский](README.ru.md) · [Tiếng Việt](README.vi.md)

</div>

# Controla Cocos Creator con tu asistente de IA

Con vberAI Cocos MCP puedes consultar la escena abierta, crear interfaces, gestionar prefabs y editar animaciones desde tu asistente. Todas las herramientas funcionan sin conexión. «Abrir vberAI» abre vberAI Studio en el navegador predeterminado.

**Cocos Creator 2.4.x** · **16 herramientas · 138 acciones · 7 temas de consulta**

**[Descargar v1.1.4](https://github.com/DaxianLee/cocos2x-mcp-server/releases/tag/v1.1.4)**　·　[Windows ZIP](https://github.com/DaxianLee/cocos2x-mcp-server/releases/download/v1.1.4/cocos2x-mcp-server-1.1.4-windows.zip)　·　[Linux ZIP](https://github.com/DaxianLee/cocos2x-mcp-server/releases/download/v1.1.4/cocos2x-mcp-server-1.1.4-linux.zip)　·　[macOS ZIP](https://github.com/DaxianLee/cocos2x-mcp-server/releases/download/v1.1.4/cocos2x-mcp-server-1.1.4-macos.zip)　·　[Sumas SHA-256](https://github.com/DaxianLee/cocos2x-mcp-server/releases/download/v1.1.4/cocos2x-mcp-server-1.1.4-SHA256SUMS.txt)

Probamos las 138 acciones en Creator 2.4.13 para macOS con un proyecto aislado importado desde Cocos Dashboard. No se verificaron todas las combinaciones de parámetros ni otras versiones. [Resultados](docs/verification.md)

[Catálogo de herramientas](docs/tools.md) · [vberAI Studio](https://www.vberai.com/zh-CN/studio) · [GitHub](https://github.com/DaxianLee/cocos2x-mcp-server) · [Issues](https://github.com/DaxianLee/cocos2x-mcp-server/issues)

## Elige el complemento MCP para tu motor

Para Cocos Creator 2.4.x, sigue los [primeros pasos](#primeros-pasos) de esta página. Para otros proyectos, elige el complemento que corresponda a tu editor.

| Motor | Repositorio de GitHub | Instalación |
| --- | --- | --- |
| Cocos Creator 3.x | [cocos-mcp-server](https://github.com/DaxianLee/cocos-mcp-server) | Compila la extensión para 3.x siguiendo el README del repositorio y actívala en el gestor de extensiones de Creator. |
| Unity | [unity-mcp-server](https://github.com/DaxianLee/unity-mcp-server) | Si ya tienes un paquete `.tgz`, abre el menú **+** de Package Manager y elige la opción **from tarball** para importarlo. |
| Godot | [godot-mcp](https://github.com/DaxianLee/godot-mcp) | Copia la carpeta `addons/godot_mcp` del repositorio en `addons/` de tu proyecto y activa el complemento en **Ajustes del proyecto → Complementos**. |

## vberAI Studio · Un vestíbulo, dos mundos

¿Quieres cambiar de tema sin volver a colocar los botones? Importa un PSD, un diseño de Figma o un prefab de Cocos en **vberAI Studio** y usa la IA para redibujar el fondo, los iconos y los botones.

| Original · Antiguo Egipto | Con Studio · Isla tropical |
| :---: | :---: |
| [![Original · Antiguo Egipto](static/studio/lobby-original.webp)](https://www.vberai.com/zh-CN/studio) | [![Con Studio · Isla tropical](static/studio/lobby-tropical.webp)](https://www.vberai.com/zh-CN/studio) |

**[Prueba vberAI Studio con la interfaz de tu juego ↗](https://www.vberai.com/zh-CN/studio)**

1. **Crea en Studio**　Edita capas, recorta sprites y crea animaciones por fotogramas, voces y efectos de sonido. Exporta escenas, prefabs y gráficos para Cocos.
2. **Comprueba en Creator**　Pide a Cocos MCP que revise nodos, referencias y eventos de botones. Puedes volver a abrir el prefab en Studio para retocarlo.

> Revisa los clics de Unirse y Crear sala, enumera las referencias rotas y captura el vestíbulo en ejecución.

[Descubre vberAI para Cocos, Unity y Godot ↗](https://vberai.com/)

## Primeros pasos

**Instalación sin conexión**

Cierra Creator y descomprime el ZIP de tu sistema por completo. Desde la carpeta extraída, ejecuta el comando con la ruta raíz del proyecto. Las dependencias están incluidas y no necesitas npm.

| OS | ZIP · v1.1.4 | PowerShell / Bash |
| --- | --- | --- |
| Windows | [`cocos2x-mcp-server-1.1.4-windows.zip`](https://github.com/DaxianLee/cocos2x-mcp-server/releases/download/v1.1.4/cocos2x-mcp-server-1.1.4-windows.zip) | `.\install-windows.ps1 -ProjectPath "D:\Games\My Game"` |
| Linux | [`cocos2x-mcp-server-1.1.4-linux.zip`](https://github.com/DaxianLee/cocos2x-mcp-server/releases/download/v1.1.4/cocos2x-mcp-server-1.1.4-linux.zip) | `bash ./install-linux.sh "/home/me/My Game"` |
| macOS | [`cocos2x-mcp-server-1.1.4-macos.zip`](https://github.com/DaxianLee/cocos2x-mcp-server/releases/download/v1.1.4/cocos2x-mcp-server-1.1.4-macos.zip) | `bash ./install-macos.sh "/Users/me/My Game"` |

También puedes copiar la carpeta extraída a la ruta indicada. Haz una copia de la versión anterior y muévela antes de instalar. El script no sobrescribe una instalación existente.

`packages/cocos2x-mcp-server/package.json` · `packages/cocos2x-mcp-server/dist/main.js`

Al abrir el panel, la extensión consulta por defecto si hay una nueva versión en vberAI y solicita sus notas en el idioma del panel. No envía datos de cuenta, identificadores de dispositivo ni contenido del proyecto. En Servidor puedes desactivar la consulta automática o buscar actualizaciones manualmente. La página de descarga solo se abre al hacer clic.

Si el servicio de actualizaciones no responde, puedes iniciar MCP, conectar clientes y usar las herramientas de inmediato. Si falla la consulta automática, no se muestra ningún aviso. Puedes cerrar la consulta manual en cualquier momento o reintentarla si falla.

<details>
<summary><strong>Instalación desde el código y empaquetado</strong></summary>

Instala [Node.js 22.12+](https://nodejs.org/en/download) con [npm 10](https://docs.npmjs.com/downloading-and-installing-node-js-and-npm/) y [Git](https://git-scm.com/downloads). Vuelve a abrir la terminal, comprueba las versiones y ejecuta los comandos desde una **carpeta independiente para el código fuente**.

Elige .msi para Windows, .pkg para macOS o las instrucciones de tu distribución de Linux.

```bash
node --version
npm --version
npm ci --ignore-scripts
npm run build:prod
npm test
npm run package
npm run test:packages
```

Usa `npm ci` para instalar las versiones fijadas o `npm install` para añadir o actualizar dependencias.

Ejecuta `npm run package` en la extensión para generar tres ZIP y sus sumas SHA-256 en `releases/`, o elige un sistema.

- [Windows](scripts/package-windows.ps1) · `npm run package:windows`
- [Linux](scripts/package-linux.sh) · `npm run package:linux`
- [macOS](scripts/package-macos.sh) · `npm run package:macos`

Tras el empaquetado, ejecuta `npm run test:packages` para comprobar los ZIP, la instalación y la protección de versiones anteriores.

</details>

1. Vuelve a abrir el proyecto y selecciona **Extensión → vberAI · Cocos MCP 2.x**.
   - **Iniciar servidor** → `http://127.0.0.1:4000/mcp`. Si el puerto está ocupado, usa la dirección que aparece en el panel.
   - **Config rápida** → Cursor, Windsurf, Trae CN, VS Code, Kiro, Qoder, Devin, Codex CLI.
2. **Config manual (Claude CLI + Gemini CLI)** → Claude CLI, Gemini CLI.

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

Abre una escena y prueba esta consulta de solo lectura.

> Usa cocos_scene para leer la jerarquía actual. Enumera las rutas de los nodos bajo Canvas que tengan un componente Button. Deja la escena intacta.

<p align="center">
  <img src="docs/images/panel-en.png" alt="vberAI · Cocos MCP" width="650">
</p>

## Conexión y seguridad

Por defecto solo se aceptan conexiones locales. El acceso LAN no autentica a los clientes. Actívalo solo en redes de confianza. Algunas operaciones guardan la escena automáticamente. Haz una copia de seguridad antes de editar. El cliente de IA puede necesitar internet.

- MCP → `http://127.0.0.1:4000/mcp`
- HTTP → `http://127.0.0.1:4000/health`
- [Catálogo de herramientas](docs/tools.md) → `tools/list` · `cocos_knowledge` · `cocos_validate`

## Solución de problemas

Si falta el panel, comprueba que no haya una carpeta de más y reinicia Creator. Si no puedes conectar, prueba `/health` en el puerto indicado y configura el cliente con `/mcp`.

[Tools](docs/images/tools-en.png) · [MCP](docs/images/clients-en.png)

## Aprendamos juntos

Soy Aaron (李大仙). Escríbeme por WeChat o correo y cuéntame cómo usas la IA en Cocos.

[**Aaron@vberai.com**](mailto:Aaron@vberai.com) · [Ver la pestaña de contacto](docs/images/contact-en.png)

<img src="static/contact/wechat.jpg" width="264" alt="WeChat · Aaron (李大仙)">

## Licencia

Puedes estudiar, comentar y modificar el código para uso personal. Se prohíben el uso comercial y la reventa del código y sus derivados.

[vberAI Studio](https://www.vberai.com/zh-CN/studio)
