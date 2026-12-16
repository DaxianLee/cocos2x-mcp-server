![vberAI · Cocos Creator MCP](docs/images/cocos-mcp.png)

<div align="center">

[简体中文](README.md) · [English](README.EN.md) · [繁體中文](README.zh-TW.md) · [日本語](README.ja.md) · [한국어](README.ko.md) · [Español](README.es.md) · [Português](README.pt.md) · **Français** · [Deutsch](README.de.md) · [Русский](README.ru.md) · [Tiếng Việt](README.vi.md)

</div>

# Pilotez Cocos Creator avec votre assistant IA

vberAI Cocos MCP relie votre assistant au projet ouvert pour examiner une scène, créer des interfaces, gérer des prefabs et modifier des animations. Tous les outils fonctionnent hors ligne. « Ouvrir vberAI » lance vberAI Studio dans votre navigateur par défaut.

**Cocos Creator 2.4.x** · **16 outils · 138 actions · 7 thèmes de référence**

**[Télécharger v1.1.4](https://github.com/DaxianLee/cocos2x-mcp-server/releases/tag/v1.1.4)**　·　[Windows ZIP](https://github.com/DaxianLee/cocos2x-mcp-server/releases/download/v1.1.4/cocos2x-mcp-server-1.1.4-windows.zip)　·　[Linux ZIP](https://github.com/DaxianLee/cocos2x-mcp-server/releases/download/v1.1.4/cocos2x-mcp-server-1.1.4-linux.zip)　·　[macOS ZIP](https://github.com/DaxianLee/cocos2x-mcp-server/releases/download/v1.1.4/cocos2x-mcp-server-1.1.4-macos.zip)　·　[Empreintes SHA-256](https://github.com/DaxianLee/cocos2x-mcp-server/releases/download/v1.1.4/cocos2x-mcp-server-1.1.4-SHA256SUMS.txt)

Les 138 actions ont été testées dans Creator 2.4.13 sous macOS avec un projet isolé importé via Cocos Dashboard. Les autres versions et toutes les combinaisons de paramètres restent à vérifier. [Résultats](docs/verification.md)

[Catalogue des outils](docs/tools.md) · [vberAI Studio](https://www.vberai.com/zh-CN/studio) · [GitHub](https://github.com/DaxianLee/cocos2x-mcp-server) · [Issues](https://github.com/DaxianLee/cocos2x-mcp-server/issues)

## Choisir le plugin MCP adapté à votre moteur

Pour Cocos Creator 2.4.x, suivez le [démarrage rapide](#démarrage-rapide) de cette page. Pour les autres projets, choisissez le plugin correspondant à votre éditeur.

| Moteur | Dépôt GitHub | Installation |
| --- | --- | --- |
| Cocos Creator 3.x | [cocos-mcp-server](https://github.com/DaxianLee/cocos-mcp-server) | Compilez l’extension pour la version 3.x en suivant le README du dépôt, puis activez-la dans le gestionnaire d’extensions de Creator. |
| Unity | [unity-mcp-server](https://github.com/DaxianLee/unity-mcp-server) | Si vous disposez déjà du paquet `.tgz`, ouvrez le menu **+** du Package Manager et choisissez l’option **from tarball** pour l’importer. |
| Godot | [godot-mcp](https://github.com/DaxianLee/godot-mcp) | Copiez le dossier `addons/godot_mcp` du dépôt dans le répertoire `addons/` du projet, puis activez le plugin dans **Paramètres du projet → Plugins**. |

## vberAI Studio · Un même salon, deux univers

Envie de changer le décor sans déplacer les boutons ? Importez un PSD, une maquette Figma ou un prefab Cocos dans **vberAI Studio**. Redessinez le fond, les icônes et les boutons avec l’IA.

| Original · Égypte antique | Avec Studio · Île tropicale |
| :---: | :---: |
| [![Original · Égypte antique](static/studio/lobby-original.webp)](https://www.vberai.com/zh-CN/studio) | [![Avec Studio · Île tropicale](static/studio/lobby-tropical.webp)](https://www.vberai.com/zh-CN/studio) |

**[Essayez vberAI Studio avec l’interface de votre jeu ↗](https://www.vberai.com/zh-CN/studio)**

1. **Créez dans Studio**　Retouchez les calques, détourez les sprites et créez animations image par image, voix et sons. Exportez les scènes, les prefabs et les visuels pour Cocos.
2. **Testez dans Creator**　Demandez à Cocos MCP de vérifier les nœuds, les références et les clics. Rouvrez le prefab dans Studio pour la prochaine retouche.

> Vérifie les clics des boutons Rejoindre et Créer une salle, liste les références manquantes et capture le salon en cours d’exécution.

[Découvrir vberAI pour Cocos, Unity et Godot ↗](https://vberai.com/)

## Démarrage rapide

**Installation hors ligne**

Fermez Creator et extrayez toute l’archive ZIP de votre système. Dans le dossier extrait, lancez la commande en indiquant la racine du projet. Les dépendances sont incluses et npm n’est pas requis.

| OS | ZIP · v1.1.4 | PowerShell / Bash |
| --- | --- | --- |
| Windows | [`cocos2x-mcp-server-1.1.4-windows.zip`](https://github.com/DaxianLee/cocos2x-mcp-server/releases/download/v1.1.4/cocos2x-mcp-server-1.1.4-windows.zip) | `.\install-windows.ps1 -ProjectPath "D:\Games\My Game"` |
| Linux | [`cocos2x-mcp-server-1.1.4-linux.zip`](https://github.com/DaxianLee/cocos2x-mcp-server/releases/download/v1.1.4/cocos2x-mcp-server-1.1.4-linux.zip) | `bash ./install-linux.sh "/home/me/My Game"` |
| macOS | [`cocos2x-mcp-server-1.1.4-macos.zip`](https://github.com/DaxianLee/cocos2x-mcp-server/releases/download/v1.1.4/cocos2x-mcp-server-1.1.4-macos.zip) | `bash ./install-macos.sh "/Users/me/My Game"` |

Vous pouvez aussi copier le dossier extrait à l’emplacement ci-dessous. Sauvegardez et déplacez la version précédente. Le programme refuse d’écraser une installation existante.

`packages/cocos2x-mcp-server/package.json` · `packages/cocos2x-mcp-server/dist/main.js`

Par défaut, à l’ouverture du panneau, l’extension vérifie les mises à jour sur vberAI et demande les notes de version dans la langue du panneau. Elle ne transmet ni compte, ni identifiant d’appareil, ni contenu du projet. L’onglet Serveur permet de désactiver la vérification automatique ou de la lancer manuellement. La page de téléchargement s’ouvre uniquement sur clic.

Même si le service de mise à jour est indisponible, vous pouvez démarrer MCP, connecter un client et utiliser les outils immédiatement. Un échec de la vérification automatique ne déclenche aucune alerte. Vous pouvez fermer la fenêtre de vérification manuelle à tout moment ou réessayer en cas d’échec.

<details>
<summary><strong>Installation depuis les sources et création des archives</strong></summary>

Installez [Node.js 22.12+](https://nodejs.org/en/download) avec [npm 10](https://docs.npmjs.com/downloading-and-installing-node-js-and-npm/) et [Git](https://git-scm.com/downloads). Rouvrez le terminal, vérifiez les versions et exécutez les commandes dans un **dossier de travail distinct pour le code source**.

Choisissez .msi sous Windows, .pkg sous macOS ou les instructions de votre distribution Linux.

```bash
node --version
npm --version
npm ci --ignore-scripts
npm run build:prod
npm test
npm run package
npm run test:packages
```

Utilisez `npm ci` pour les versions verrouillées ou `npm install` pour ajouter ou mettre à jour une dépendance.

Exécutez `npm run package` dans le dossier de l’extension pour créer les trois ZIP et leurs empreintes SHA-256 dans `releases/`, ou choisissez une plateforme.

- [Windows](scripts/package-windows.ps1) · `npm run package:windows`
- [Linux](scripts/package-linux.sh) · `npm run package:linux`
- [macOS](scripts/package-macos.sh) · `npm run package:macos`

Après la création des archives, lancez `npm run test:packages` pour vérifier les ZIP, l’installation et la protection de la version précédente.

</details>

1. Rouvrez le projet et sélectionnez **Extension → vberAI · Cocos MCP 2.x**.
   - **Démarrer le serveur** → `http://127.0.0.1:4000/mcp`. Si le port est occupé, utilisez l’adresse affichée dans le panneau.
   - **Config rapide** → Cursor, Windsurf, Trae CN, VS Code, Kiro, Qoder, Devin, Codex CLI.
2. **Config manuelle (Claude CLI + Gemini CLI)** → Claude CLI, Gemini CLI.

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

Ouvrez une scène et essayez cette requête en lecture seule.

> Avec cocos_scene, lis la hiérarchie actuelle. Liste les chemins des nœuds sous Canvas qui possèdent un composant Button. Laisse la scène intacte.

<p align="center">
  <img src="docs/images/panel-en.png" alt="vberAI · Cocos MCP" width="650">
</p>

## Connexion et sécurité

Par défaut, seules les connexions locales sont acceptées. Le mode réseau local ne vérifie pas l’identité des clients. Activez-le uniquement sur un réseau de confiance. Certaines opérations enregistrent la scène automatiquement. Sauvegardez votre projet au préalable. Le client IA peut avoir besoin d’Internet.

- MCP → `http://127.0.0.1:4000/mcp`
- HTTP → `http://127.0.0.1:4000/health`
- [Catalogue des outils](docs/tools.md) → `tools/list` · `cocos_knowledge` · `cocos_validate`

## Dépannage

Si le panneau est absent, vérifiez l’imbrication des dossiers et redémarrez Creator. En cas de problème de connexion, testez `/health` sur le port affiché et configurez le client avec `/mcp`.

[Tools](docs/images/tools-en.png) · [MCP](docs/images/clients-en.png)

## Apprenons ensemble

Je m’appelle Aaron (李大仙). Contactez-moi sur WeChat ou par e-mail pour échanger sur vos projets Cocos avec l’IA.

[**Aaron@vberai.com**](mailto:Aaron@vberai.com) · [Voir l’onglet de contact](docs/images/contact-en.png)

<img src="static/contact/wechat.jpg" width="264" alt="WeChat · Aaron (李大仙)">

## Licence

Le code est fourni à des fins d’étude, de discussion et de modification personnelle. L’utilisation commerciale et la revente du code ou de ses dérivés sont interdites.

[vberAI Studio](https://www.vberai.com/zh-CN/studio)
