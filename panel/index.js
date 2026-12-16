// Creator 2.x evaluates the entry inside its resource manager. Resolve the
// actual package before loading modules, especially the package's own Vue.
(function () {
    const fs = require('fs');
    const path = require('path');
    const name = 'cocos2x-mcp-server';
    const roots = [];
    try { roots.push(Editor.url('packages://' + name)); } catch (_) {}
    const project = Editor.projectPath || (Editor.Project && Editor.Project.path) || (Editor.remote && Editor.remote.projectPath);
    if (project) roots.push(path.join(project, 'packages', name));
    if (typeof __dirname === 'string') roots.push(path.resolve(__dirname, '..'));
    roots.push(path.join(require('os').homedir(), '.CocosCreator', 'packages', name));
    const entry = roots.filter(root => typeof root === 'string' && path.isAbsolute(root))
        .map(root => path.join(root, 'dist', 'panel', 'index.js'))
        .find(file => fs.existsSync(file));
    if (!entry) throw new Error('Build or reinstall vberAI Cocos MCP 2.x');
    Editor.Panel.extend(require(entry));
})();
