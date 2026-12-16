![vberAI · Cocos Creator MCP](docs/images/cocos-mcp.png)

<div align="center">

[简体中文](README.md) · [English](README.EN.md) · [繁體中文](README.zh-TW.md) · [日本語](README.ja.md) · [한국어](README.ko.md) · [Español](README.es.md) · **Português** · [Français](README.fr.md) · [Deutsch](README.de.md) · [Русский](README.ru.md) · [Tiếng Việt](README.vi.md)

</div>

# Controle o Cocos Creator com seu assistente de IA

O vberAI Cocos MCP conecta o assistente ao projeto aberto para inspecionar cenas, criar interfaces, gerenciar prefabs e editar animações. Todas as ferramentas funcionam offline. “Abrir vberAI” abre o vberAI Studio no navegador padrão.

**Cocos Creator 2.4.x** · **16 ferramentas · 138 ações · 7 tópicos de referência**

**[Baixar v1.1.4](https://github.com/DaxianLee/cocos2x-mcp-server/releases/tag/v1.1.4)**　·　[Windows ZIP](https://github.com/DaxianLee/cocos2x-mcp-server/releases/download/v1.1.4/cocos2x-mcp-server-1.1.4-windows.zip)　·　[Linux ZIP](https://github.com/DaxianLee/cocos2x-mcp-server/releases/download/v1.1.4/cocos2x-mcp-server-1.1.4-linux.zip)　·　[macOS ZIP](https://github.com/DaxianLee/cocos2x-mcp-server/releases/download/v1.1.4/cocos2x-mcp-server-1.1.4-macos.zip)　·　[Somas SHA-256](https://github.com/DaxianLee/cocos2x-mcp-server/releases/download/v1.1.4/cocos2x-mcp-server-1.1.4-SHA256SUMS.txt)

Testamos as 138 ações no Creator 2.4.13 para macOS com um projeto isolado importado pelo Cocos Dashboard. Não verificamos todas as combinações de parâmetros nem outras versões. [Resultados](docs/verification.md)

[Catálogo de ferramentas](docs/tools.md) · [vberAI Studio](https://www.vberai.com/zh-CN/studio) · [GitHub](https://github.com/DaxianLee/cocos2x-mcp-server) · [Issues](https://github.com/DaxianLee/cocos2x-mcp-server/issues)

## Escolha o plugin MCP para o seu motor

Para o Cocos Creator 2.4.x, siga os [primeiros passos](#primeiros-passos) desta página. Para outros projetos, escolha o plugin correspondente ao seu editor.

| Motor | Repositório no GitHub | Instalação |
| --- | --- | --- |
| Cocos Creator 3.x | [cocos-mcp-server](https://github.com/DaxianLee/cocos-mcp-server) | Compile a extensão para 3.x seguindo o README do repositório e ative-a no gerenciador de extensões do Creator. |
| Unity | [unity-mcp-server](https://github.com/DaxianLee/unity-mcp-server) | Se já tiver um pacote `.tgz`, abra o menu **+** do Package Manager e escolha a opção **from tarball** para importá-lo. |
| Godot | [godot-mcp](https://github.com/DaxianLee/godot-mcp) | Copie a pasta `addons/godot_mcp` do repositório para `addons/` no seu projeto e ative o plugin em **Configurações do projeto → Plugins**. |

## vberAI Studio · Um lobby, dois mundos

Quer mudar o tema sem reposicionar os botões? Importe um PSD, um layout do Figma ou um prefab do Cocos no **vberAI Studio**. Use IA para redesenhar o fundo, os ícones e os botões.

| Original · Egito Antigo | Com Studio · Ilha tropical |
| :---: | :---: |
| [![Original · Egito Antigo](static/studio/lobby-original.webp)](https://www.vberai.com/zh-CN/studio) | [![Com Studio · Ilha tropical](static/studio/lobby-tropical.webp)](https://www.vberai.com/zh-CN/studio) |

**[Experimente o vberAI Studio com a interface do seu jogo ↗](https://www.vberai.com/zh-CN/studio)**

1. **Crie no Studio**　Edite camadas, recorte sprites e crie animações quadro a quadro, vozes e efeitos sonoros. Exporte cenas, prefabs e imagens para o Cocos.
2. **Teste no Creator**　Peça ao Cocos MCP para conferir nós, referências e eventos dos botões. Na próxima revisão, abra o prefab novamente no Studio.

> Confira os cliques em Entrar e Criar sala, liste as referências ausentes e capture a tela do lobby em execução.

[Conheça o vberAI para Cocos, Unity e Godot ↗](https://vberai.com/)

## Primeiros passos

**Instalação offline**

Feche o Creator e extraia todos os arquivos do ZIP do seu sistema. Na pasta extraída, execute o comando com o caminho da raiz do projeto. As dependências estão incluídas e a instalação dispensa npm.

| OS | ZIP · v1.1.4 | PowerShell / Bash |
| --- | --- | --- |
| Windows | [`cocos2x-mcp-server-1.1.4-windows.zip`](https://github.com/DaxianLee/cocos2x-mcp-server/releases/download/v1.1.4/cocos2x-mcp-server-1.1.4-windows.zip) | `.\install-windows.ps1 -ProjectPath "D:\Games\My Game"` |
| Linux | [`cocos2x-mcp-server-1.1.4-linux.zip`](https://github.com/DaxianLee/cocos2x-mcp-server/releases/download/v1.1.4/cocos2x-mcp-server-1.1.4-linux.zip) | `bash ./install-linux.sh "/home/me/My Game"` |
| macOS | [`cocos2x-mcp-server-1.1.4-macos.zip`](https://github.com/DaxianLee/cocos2x-mcp-server/releases/download/v1.1.4/cocos2x-mcp-server-1.1.4-macos.zip) | `bash ./install-macos.sh "/Users/me/My Game"` |

Você também pode copiar a pasta extraída para o destino abaixo. Faça um backup e mova a versão anterior. O instalador não sobrescreve uma instalação existente.

`packages/cocos2x-mcp-server/package.json` · `packages/cocos2x-mcp-server/dist/main.js`

Por padrão, ao abrir o painel, a extensão consulta a vberAI e solicita as notas de uma nova versão no idioma do painel. A extensão não envia informações de conta, ID do dispositivo nem conteúdo do projeto. Na aba Servidor, você pode desativar a verificação automática ou verificar manualmente. A página de download só abre com um clique.

Mesmo que o serviço de atualização esteja indisponível, você pode iniciar o MCP, conectar clientes e usar as ferramentas de imediato. Se a verificação automática falhar, nenhum aviso será exibido. Você pode fechar a janela de verificação manual a qualquer momento ou tentar novamente em caso de falha.

<details>
<summary><strong>Instalação pelo código e empacotamento</strong></summary>

Instale [Node.js 22.12+](https://nodejs.org/en/download) com [npm 10](https://docs.npmjs.com/downloading-and-installing-node-js-and-npm/) e [Git](https://git-scm.com/downloads). Reabra o terminal, confira as versões e execute os comandos em uma **pasta separada para o código-fonte**.

Escolha .msi no Windows, .pkg no macOS ou as instruções da sua distribuição Linux.

```bash
node --version
npm --version
npm ci --ignore-scripts
npm run build:prod
npm test
npm run package
npm run test:packages
```

Use `npm ci` para instalar as versões fixadas ou `npm install` para adicionar ou atualizar dependências.

Execute `npm run package` na pasta da extensão para gerar os três ZIPs e as somas SHA-256 em `releases/`, ou escolha uma plataforma.

- [Windows](scripts/package-windows.ps1) · `npm run package:windows`
- [Linux](scripts/package-linux.sh) · `npm run package:linux`
- [macOS](scripts/package-macos.sh) · `npm run package:macos`

Após gerar os pacotes, execute `npm run test:packages` para verificar os ZIPs, a instalação e a proteção da versão anterior.

</details>

1. Reabra o projeto e escolha **Extensão → vberAI · Cocos MCP 2.x**.
   - **Iniciar servidor** → `http://127.0.0.1:4000/mcp`. Se a porta estiver ocupada, use o endereço exibido no painel.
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

Abra uma cena e teste esta consulta somente de leitura.

> Use cocos_scene para ler a hierarquia atual. Liste os caminhos dos nós em Canvas com o componente Button. Mantenha a cena intacta.

<p align="center">
  <img src="docs/images/panel-en.png" alt="vberAI · Cocos MCP" width="650">
</p>

## Conexão e segurança

Por padrão, o servidor aceita apenas conexões locais. O acesso via LAN não autentica os clientes. Ative-o apenas em redes confiáveis. Algumas operações salvam a cena automaticamente. Faça um backup antes de editar. O cliente de IA pode precisar de internet.

- MCP → `http://127.0.0.1:4000/mcp`
- HTTP → `http://127.0.0.1:4000/health`
- [Catálogo de ferramentas](docs/tools.md) → `tools/list` · `cocos_knowledge` · `cocos_validate`

## Solução de problemas

Se o painel não aparecer, confira os níveis de pasta e reinicie o Creator. Se a conexão falhar, teste `/health` na porta exibida e use `/mcp` no cliente.

[Tools](docs/images/tools-en.png) · [MCP](docs/images/clients-en.png)

## Vamos aprender juntos

Sou Aaron (李大仙). Fale comigo pelo WeChat ou por e-mail e conte como você usa IA no Cocos.

[**Aaron@vberai.com**](mailto:Aaron@vberai.com) · [Ver a aba de contato](docs/images/contact-en.png)

<img src="static/contact/wechat.jpg" width="264" alt="WeChat · Aaron (李大仙)">

## Licença

O código pode ser estudado, compartilhado para discussão e modificado para uso pessoal. O uso comercial e a revenda do código e de seus derivados são proibidos.

[vberAI Studio](https://www.vberai.com/zh-CN/studio)
