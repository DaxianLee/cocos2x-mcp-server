// Offline checks for the public source tree and compiled plugin. Never print a matched value.
import {readFileSync, readdirSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('../',import.meta.url));
const skip=new Set(['.git','.work','node_modules','test-cases/result','releases']);
const read=file=>readFileSync(join(root,file));
const pkg=JSON.parse(read('package.json'));
const lock=JSON.parse(read('package-lock.json'));
const secrets=[
    /-----BEGIN (?:[A-Z0-9 ]+ )?PRIVATE KEY-----/,
    /\b(?:AKIA|ASIA)[A-Z0-9]{16}\b|\b(?:gh[pousr]_|github_pat_|glpat-|npm_|sk-(?:proj-)?|xox[baprs]-)[a-zA-Z0-9_-]{20,}/,
    /\beyJ[\w-]{8,}\.[\w-]{8,}\.[\w-]{10,}/,
    /(?:https?|ssh):\/\/[^\s/@]+:[^\s/@]+@/i,
    /\b(?:password|passwd|access[_-]?token|api[_-]?key|client[_-]?secret)\b["']?\s*[:=]\s*["'][^"'\r\n ]{14,}["']/i,
    /\/(?:Users|home)\/(?!me\/|user\/)[\w.\-]+\/|\b[A-Z]:[\\/]Users[\\/](?!me[\\/]|user[\\/])[\w.-]+[\\/]/i
];
const blocked=/(?:^|\/)(?:\.env[^/]*|\.git|\.npmrc|\.ssh|id_(?:rsa|ed25519|dsa).*|credentials?\b.*|secrets?\b.*|dev-tools|deploy|sidecar|auth|backend|\.DS_Store)(?:\/|$)|\.(?:p12|pfx|pem|der|key|crt|cer|jks|keystore|mobileprovision|log|bak|ppk|dll|exe|so|dylib|node|wasm|zip|map|tgz|sqlite|db)$/i;
const operational=/\b(?:oauth2?|sidecar|machine-id|license-manager|javascript-obfuscator|postinstall|preinstall|device-identity|paywall|subscription|telemetry|sentry|analytics|stripe|firebase)\b|studio\.vberai\.com|激活码|付费解锁|设备绑定|授权服务器|登录账号|自动更新/i;
const code=/^(?:dist|source|i18n|panel|static)\//;
const allowed=new Set(['https://www.vberai.com/zh-CN/studio','https://vberai.com/','http://www.w3.org/2000/svg','http://www.w3.org/1999/xlink']);
const repo='https://github.com/DaxianLee/cocos2x-mcp-server';
let count=0, dependencies=0, images=0;
const issues=[];
function fail(file,why){ issues.push(why+' in '+file); }
function scan(file){
    const data=read(file);
    count++;
    if (/\.(png|jpg|webp)$/i.test(file)){
        images++;
        if (!/^(docs\/images|static)\//.test(file) || !['89504e47','ffd8ffe0','52494646'].includes(data.subarray(0,4).toString('hex'))) fail(file,'unexpected image');
        for(const marker of ['Exif\x00\x00','GPSLatitude','GPSLongitude','xmpmeta'])if(data.includes(marker))fail(file,'inspect image metadata');
        return;
    }
    if(data.includes(0))return fail(file,'unexpected binary');
    const text=data.toString('utf8');
    if(secrets.some(rx=>rx.test(text))) fail(file,'possible credential or personal path');
    if(file==='scripts/audit.mjs'||file.startsWith('test-cases/'))return;
    if(operational.test(text))fail(file,'review operational reference');
    if(!code.test(file))return;
    const update = file==='source/update-checker.ts'||file==='dist/update-checker.js';
    if(!update && /(?:from\s+|require\(\s*)['"](?:node:)?https['"]/.test(text))fail(file,'unexpected HTTPS client');
    if(/\bchild_process\b|\beval\s*\(|\bnew Function\s*\(|\bfetch\s*\(|\bXMLHttpRequest\b|\bWebSocket\b|\bhttps?\.(?:get|request)\s*\(/.test(text))fail(file,'review dynamic execution or network client');
    for(const [url] of text.matchAll(/(?:https?|wss?):\/\/[\w.\/-]+/g)){
        if(update && url==='https://api.vberai.com/api/v1/products/cocos-mcp-2x/')continue;
        if((file==='static/external-links.js'||file==='static/template/vue/mcp-server-app.html') && (url===repo||url===repo+'/issues'))continue;
        if(file==='static/external-links.js' && url==='https://www.vberai.com/game-engines/cocos')continue;
        if(!allowed.has(url)&&!/^http:\/\/(?:localhost|127\.0\.0\.1)$/.test(url))fail(file,'nonlocal URL');
    }
}
function visit(dir=''){
    for(const ent of readdirSync(join(root,dir),{withFileTypes:true})){
        const file=dir?dir+'/'+ent.name:ent.name;
        if(skip.has(file)&&ent.isDirectory())continue;
        // Finder metadata is ignored by Git. Archive tests reject it in any shipped path.
        if(ent.isFile() && ent.name==='.DS_Store')continue;
        if(blocked.test(file))fail(file,'restricted file');
        else if(ent.isDirectory())visit(file);
        else if(ent.isFile())scan(file);
        else fail(file,'not a regular file');
    }
}
visit();
if(pkg.repository?.url!=='git+'+repo+'.git'||pkg.bugs?.url!==repo+'/issues')fail('package.json','incorrect repository or issue tracker');
if(!pkg.private||Object.keys(pkg.scripts).some(k=>/^(pre|post)?(install|publish|pack|prepare|version)(Only)?$/i.test(k)))fail('package.json','lifecycle hook or publication setting');
for(const [name,entry] of Object.entries(lock.packages)){
    if(!name)continue;
    dependencies++;
    if(!/^https:\/\/registry\.npmjs\.org\//.test(entry.resolved)||!/^sha512-/.test(entry.integrity)||entry.hasInstallScript||entry.link)fail('package-lock.json','review dependency '+name);
}
if (issues.length) {
    for(const msg of issues)console.error(msg);
    process.exitCode=1;
}else console.log('PASS: '+count+' files including '+images+' images, '+dependencies+' locked packages. Lock SHA-256 '+createHash('sha256').update(read('package-lock.json')).digest('hex'));
