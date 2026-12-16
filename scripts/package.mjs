import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync, lstatSync} from 'node:fs';
import {createRequire} from 'node:module';
import {join, relative, sep} from 'node:path';
import {fileURLToPath} from 'node:url';
import {zipSync} from 'fflate';

const require = createRequire(import.meta.url);
const root = fileURLToPath(new URL('../',import.meta.url));
const {scripts,devDependencies,...manifest} = require('../package.json');
const {name,version} = manifest;
const platforms = ['windows','linux','macos'];
const target = process.argv[2] || 'all';
if (target !== 'all' && !platforms.includes(target)) throw Error('Unknown platform');
const output = join(root,'releases');
const prefix = name + '-' + version;
const read = file => readFileSync(join(root,file),'utf8');
const files = Object.create(null);
const add = (file,data) => { files[name + '/' + file] = Buffer.from(data); };
const copy = (file,base=root) => {
    if (!lstatSync(join(base,file)).isFile()) throw Error('Expected a plain file: ' + file);
    add(file,readFileSync(join(base,file)));
};
function collectBuild(base,dir='dist') {
    for (const item of readdirSync(join(base,dir),{withFileTypes:true})) {
        const file = dir + '/' + item.name;
        if (item.isDirectory()) collectBuild(base,file);
        else if (item.isFile() && /^[a-z0-9/_-]+\.js$/i.test(file)) copy(file,base);
        else throw Error('Unexpected build output: ' + file);
    }
}

// Include the CommonJS files actually loaded by Vue and TOML in both editor
// modes, plus their package metadata and copyright notices. Never walk all
// of node_modules or include the compiler, test browser or native tools.
function runtime() {
    const list = new Set();
    for (const mode of ['development','production']) {
        const code = "require('vue');require('@iarna/toml');console.log(JSON.stringify(Object.keys(require.cache)))";
        const paths = JSON.parse(execFileSync(process.execPath,['-e',code],{
            cwd:root,env:{...process.env,NODE_ENV:mode},encoding:'utf8'
        }));
        for(const path of paths) list.add(relative(root,path).split(sep).join('/'));
    }
    const lock = require('../package-lock.json').packages;
    const packages = new Set();
    for(const file of [...list].sort()){
        const match = /^(node_modules\/(?:@[\w-]+\/)?[\w-]+)\/[\w./-]+\.js$/.exec(file);
        if (!match || file.includes('..') || !lock[match[1]] || lock[match[1]].dev) throw Error('Unexpected dependency ' + file);
        packages.add(match[1]);
        copy(file);
    }
    for (const dir of [...packages].sort()) {
        const pkg = JSON.parse(read(dir+'/package.json'));
        if (lock[dir].version !== pkg.version) throw Error('Run npm ci before packaging');
        for (const key of ['scripts','devDependencies','bin','publishConfig']) delete pkg[key];
        add(dir+'/package.json',JSON.stringify(pkg,null,2)+'\n');
        copy(dir+'/LICENSE');
    }
    // entities publishes CommonJS .js files beneath an ES module package.
    // Keep the nested module marker so both Creator and Node load the same code.
    if (packages.has('node_modules/entities')) {
        const marker = 'node_modules/entities/dist/commonjs/package.json';
        if (JSON.parse(read(marker)).type !== 'commonjs') throw Error('Unexpected entities module type');
        add(marker, '{"type":"commonjs"}\n');
    }
}

mkdirSync(join(root,'.work'),{recursive:true});
const stage = mkdtempSync(join(root,'.work/build-'));
try {
    const run = (script,...args) => execFileSync(process.execPath,[script,...args],{cwd:root,stdio:'inherit'});
    const dist = join(stage,'dist');
    run(require.resolve('typescript/bin/tsc'),'-p','tsconfig.production.json','--outDir',dist);
    run('scripts/validate-schemas.js',dist);
    collectBuild(stage);
    runtime();
    for (const file of ['panel/index.js','static/brand-icon.js','static/external-links.js','static/panel-i18n.js',
        'static/studio/lobby-original.webp','static/studio/lobby-tropical.webp','static/icon.png','static/contact/wechat.jpg','static/server-art.svg','static/style/default/index.css',
        'static/template/default/index.html','static/template/vue/mcp-server-app.html']) copy(file);
    for (const lang of 'ar de en es fil fr hi id it ja ko ms pl pt ru th tr vi zh-TW zh'.split(' ')) copy('i18n/'+lang+'.js');
    add('package.json',JSON.stringify(manifest,null,2)+'\n');
    const terms = [read('README.md').match(/^### 使用条款[\s\S]+/m), read('README.EN.md').match(/^### License[\s\S]+/m)];
    if (terms.some(t=>!t)) throw Error('Missing usage terms');
    add('README.md',['# vberAI · Cocos MCP 2.x '+version, 'LiDaxian · vberAI · https://vberai.com/ · Aaron@vberai.com',
        '[GitHub](' + manifest.repository.url.replace(/^git\+|\.git$/g, '') + ') · [Issues](' + manifest.bugs.url + ')',
        'Open the package menu → vberAI · Cocos MCP 2.x → Start Server. Default endpoint http://127.0.0.1:4000/mcp',
        ...terms.map(t=>t[0].trim())].join('\n\n')+'\n');
    mkdirSync(output,{recursive:true});
    const checksums=[];
    for(const os of (target==='all'?platforms:[target])){
        const win=os==='windows';
        const installer='install-'+os+(win?'.ps1':'.sh');
        const command=win?'.\\install-windows.ps1 -ProjectPath "D:\\Games\\My Game"':'bash ./'+installer+' "/path/to/My Game"';
        const instructions=[
            'vberAI · Cocos MCP 2.x '+version+' / '+os+' / Creator 2.4.x',
            '关闭 Creator，完整解压。先备份并移走旧版。把下方示例路径改成项目根目录，运行对应命令。',
            'Close Creator, extract the complete ZIP and move any previous copy outside packages/. Replace the example project path.',
            '',command,'',
            '也可手动将 '+name+' 文件夹复制到项目的 packages/ 下，无需 npm。请勿覆盖旧版。',
            'Manual installation: copy the '+name+' folder into the project packages/ directory. No npm required.',
            '重新打开项目，选择「扩展 → vberAI · Cocos MCP 2.x」。Reopen the project and select vberAI · Cocos MCP 2.x.',
            'http://127.0.0.1:4000/mcp'
        ];
        const zip=zipSync({...files,'INSTALL.txt':Buffer.from(instructions.join('\r\n')+'\r\n'),
            [installer]:[Buffer.from(read(win?'scripts/install-windows.ps1':'scripts/install.sh').replace(/\r\n/g,'\n')),
                {os:3,attrs:(win?0o100644:0o100755)<<16}]},{level:6,mtime:new Date(2020,0,1)});
        const filename=prefix+'-'+os+'.zip';
        writeFileSync(join(output,filename),zip);
        checksums.push(createHash('sha256').update(zip).digest('hex')+'  '+filename);
        console.log('Created '+filename);
    }
    writeFileSync(join(output,prefix+(target==='all'?'':'-'+target)+'-SHA256SUMS.txt'),checksums.join('\n')+'\n');
} finally { rmSync(stage,{recursive:true,force:true}); }
