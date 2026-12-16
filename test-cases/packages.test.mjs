import {test} from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {mkdirSync, mkdtempSync, existsSync, readFileSync, rmSync, writeFileSync, symlinkSync, readdirSync} from 'node:fs';
import {dirname, join, resolve} from 'node:path';
import {unzipSync} from 'fflate';
const {name,version}=JSON.parse(readFileSync('package.json'));
const base=name+'-'+version;
let firstPayload;
const read = file=>readFileSync(file,'utf8');
const sums=read('releases/'+base+'-SHA256SUMS.txt').trim().split('\n');
const creator=process.env.CREATOR_2X_RUNTIME||'/Applications/Cocos/Creator/2.4.13/CocosCreator.app/Contents/MacOS/CocosCreator';
mkdirSync('.work',{recursive:true});
const sandbox=mkdtempSync(resolve('.work/distribution-'));
const decoded = bytes=>Buffer.from(bytes).toString('utf8');
function command(exe,args,env={},success=true){
    const run=spawnSync(exe,args,{encoding:'utf8',timeout:25000,env:{...process.env,...env}});
    if(run.error) throw run.error;
    if (success) assert.equal(run.status,0,run.stderr+'\n'+run.stdout);
    else assert.notEqual(run.status,0,'unexpected overwrite');
    if (run.stdout.includes('PASS')) console.log(run.stdout.trim());
}
function smoke(plugin){
    command(process.execPath,['test-cases/runtime.cjs',plugin],{NODE_ENV:'production'});
    if (existsSync(creator)) command(creator,['test-cases/runtime.cjs',plugin],{ELECTRON_RUN_AS_NODE:'1',NODE_ENV:'development'});
}
try {
    for(const platform of ['macos','linux','windows']){
        const win=platform==='windows';
        const file=base+'-'+platform+'.zip',zip=readFileSync('releases/'+file);
        const data=unzipSync(zip);
        const dir=join(sandbox,platform),bundle=join(dir,'unpacked'),project=join(dir,'My Game 示例');
        const installer='install-'+platform+(win?'.ps1':'.sh');
        const get=path=>data[name+'/'+path];
        await test(platform+' ZIP, SHA-256, entrypoints, notices and allowlist',()=>{
            assert.equal(sums.length,3);
            const live=JSON.parse(read('docs/creator-2.4.13.json'));
            if (platform==='macos' && process.env.CHECK_TESTED_ZIP==='1') {
                assert.equal(live.version,version);
                assert.equal(live.macosZipSHA256,createHash('sha256').update(zip).digest('hex'));
            }
            assert.ok(sums.includes(createHash('sha256').update(zip).digest('hex')+'  '+file));
            assert.ok(data[installer]&&data['INSTALL.txt']);
            const entries=Object.keys(data).filter(p=>p.startsWith(name+'/')).sort();
            assert.ok(entries.length>0);
            const manifest=entries.map(p=>[p,createHash('sha256').update(data[p]).digest('hex')]);
            if(!firstPayload)firstPayload=manifest;
            assert.deepEqual(manifest,firstPayload,'Platform payloads differ');
            for(const [path,bytes] of Object.entries(data)){
                const relative=path.slice(name.length+1);
                if(path.startsWith(name+'/')&&!['package.json','README.md'].includes(relative)){
                    assert.match(relative,/^(?:dist|static|panel|i18n|node_modules)\//);
                    if(!relative.endsWith('package.json'))assert.ok(readFileSync(relative).equals(bytes),'Payload differs from local file '+relative);
                }
                assert.ok(path===installer||path==='INSTALL.txt'||path.startsWith(name+'/'));
                assert.ok(!path.split('/').includes('.DS_Store'));
                assert.doesNotMatch(path,/(?:^|\/)(?:\.|dev-tools|sidecar|auth|test-cases|scripts|source)\/|\.\.|\\|\.(?:exe|pfx|pem|key|env|map|node|ts|wasm|shasum|dll|dylib|log)$/i);
                if (path.endsWith('package.json')) {
                    const pkg=JSON.parse(decoded(bytes));assert.ok(!pkg.scripts && !pkg.devDependencies);
                }
                if (/\.(js|html|json|md|txt|ps1|sh)$/.test(path)) {
                    const text=decoded(bytes);
                    assert.ok(!/-----BEGIN [^\n]*PRIVATE KEY-----|\b(?:AKIA|ASIA)[A-Z0-9]{16}\b|\b(?:gh[pousr]_|github_pat_|glpat-|npm_|sk-(?:proj-)?|xox[baprs]-)[a-zA-Z0-9_-]{20,}/.test(text),'Check credential pattern in '+path);
                    if (!path.includes('node_modules/')) assert.ok(!/sidecar|license-manager|oauth|machine-id|subscription|device-identity|preinstall|postinstall|studio\.vberai\.com|javascript-obfuscator|paywall|telemetry|qa-preview-check|qa-test-helper/i.test(text),'Unexpected operational or QA code in '+path);
                }
                const target=join(bundle,path);mkdirSync(dirname(target),{recursive:true});writeFileSync(target,bytes);
            }
            const pkg=JSON.parse(decoded(get('package.json')));
            assert.deepEqual(JSON.parse(decoded(get('node_modules/entities/dist/commonjs/package.json'))),{type:'commonjs'});
            const repo='https://github.com/DaxianLee/cocos2x-mcp-server';
            assert.equal(pkg.repository.url,'git+'+repo+'.git');
            assert.equal(pkg.bugs.url,repo+'/issues');
            for(const url of [repo,repo+'/issues']){
                assert.ok(decoded(get('static/template/vue/mcp-server-app.html')).includes('href="'+url+'"'));
                assert.ok(decoded(get('README.md')).includes('('+url+')'));
            }
            for(const path of [pkg.main,pkg.panel.main,pkg['scene-script'],'dist/panel/index.js','static/icon.png','static/contact/wechat.jpg',
                'node_modules/vue/LICENSE','node_modules/@iarna/toml/LICENSE']) assert.ok(get(path),path);
            for(const path of ['static/icon.png','static/contact/wechat.jpg'])assert.ok(readFileSync(path).equals(get(path)));
            const checker=decoded(get('dist/update-checker.js'));
            assert.ok(checker.includes('https://api.vberai.com/api/v1/products/cocos-mcp-2x/'));
            assert.ok(checker.includes('version?edition=standalone') && checker.includes('changelog?edition=standalone&locale='));
            assert.ok(!checker.includes('products/cocos-mcp/'));
            assert.ok(decoded(get('dist/main.js')).includes('check-update'));
            assert.ok(decoded(get('static/template/vue/mcp-server-app.html')).includes('release-dialog'));
            assert.match(decoded(get('dist/panel/index.js')),/https:\/\/www\.vberai\.com\/zh-CN\/studio/);
            assert.match(decoded(get('README.md')),/不得用于商业用途或转售/);
            assert.ok(!Object.keys(data).some(f=>/puppeteer|\/typescript\/|\/fflate\//i.test(f)));
        });
        mkdirSync(join(project,'assets'),{recursive:true});writeFileSync(join(project,'.is-mcp-test'),'');
        const path=join(project,'packages',name);
        const native=win?process.platform==='win32':process.platform!=='win32';
        if(native){
            await test(platform+' install, invalid project and overwrite protection',()=>{
                const run=(success=true)=>win?command('powershell.exe',['-NoProfile','-File',join(bundle,installer),'-ProjectPath',project],{},success)
                    :command('bash',[join(bundle,installer),project],{},success);
                run(false);assert.equal(existsSync(path),false);
                writeFileSync(join(project,'project.json'),'{}');
                if (!win) {
                    const alias=join(project,'packages'),other=join(dir,'other');
                    mkdirSync(other);symlinkSync(other,alias,'dir');run(false);
                    assert.equal(readdirSync(other).length,0);rmSync(alias);
                }
                run();
                const manifest=join(path,'package.json');
                const original=read(manifest);
                writeFileSync(manifest,'preserve me');
                run(false);assert.equal(read(manifest),'preserve me');writeFileSync(manifest,original);
            });
        } else {
            await test(platform+' installer static checks and manual extraction',()=>{
                const s=read(join(bundle,installer));
                if(win) for(const marker of ['ReparsePoint','Test-Path -LiteralPath $target','[IO.Directory]::Move','project.json'])assert.ok(s.includes(marker));
                mkdirSync(path,{recursive:true});
                for(const [file,bytes] of Object.entries(data)) if(file.startsWith(name+'/')){
                    const out=join(project,'packages',file);mkdirSync(dirname(out),{recursive:true});writeFileSync(out,bytes);
                }
            });
        }
        await test(platform+' payload in a clean Creator project',()=>smoke(path));
    }
} finally {rmSync(sandbox,{recursive:true,force:true});}
