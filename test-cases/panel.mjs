// Render the compiled Creator 2.x panel against an isolated main process.
// Substitute the editor host, clipboard, Electron shell and public update feed.
import https from 'node:https';
import {Readable} from 'node:stream';
import {EventEmitter} from 'node:events';
import puppeteer from 'puppeteer-core';
import {createRequire} from 'node:module';
import {mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync} from 'node:fs';
import {resolve, join} from 'node:path';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
const require = createRequire(import.meta.url);
const root = process.cwd();
const render = process.argv.includes('--screenshots');
const read = file => readFileSync(file,'utf8');
mkdirSync('.work',{recursive:true});
const temp = mkdtempSync(resolve('.work/panel-'));
const project = join(temp,'Orchard');
mkdirSync(join(project,'assets'),{recursive:true});
Object.assign(process.env,{HOME:temp,USERPROFILE:temp,APPDATA:temp,LOCALAPPDATA:temp,XDG_CONFIG_HOME:temp});
global.Editor = {projectPath:project, error:console.error, log:console.log};
// Keep the actual update IPC, version comparison and link validation in the test.
const realGet = https.get;
const updateRequests = [];
const product = 'https://api.vberai.com/api/v1/products/cocos-mcp-2x/';
const download = 'https://www.vberai.com/zh-CN/game-engines/cocos';
const installed = require('../package.json').version;
let feedVersion = installed;
let pauseNext;
function holdNextRequest(){
    return new Promise(resolve=>{pauseNext=resolve});
}
let feedNotes = 'Release notes';
https.get = (url, options, handle) => {
    updateRequests.push(url);
    const request=new EventEmitter();
    request.destroy=()=>request.emit('close');
    const respond=()=>{
        if (!feedVersion || !url.startsWith(product)) {
            request.emit('error',Error('offline'));
            request.emit('close');
            return;
        }
        const entry={version:feedVersion,releaseNotes:feedNotes};
        const data={productCode:'cocos-mcp-2x',...(url.includes('changelog?')?{changelog:[entry]}:{...entry,downloadUrl:download})};
        const response=Readable.from([Buffer.from(JSON.stringify({success:true,data}))]);
        response.statusCode=200;
        response.once('close',()=>request.emit('close'));
        handle(response);
    };
    if(pauseNext){
        pauseNext(respond);
        pauseNext=undefined;
    } else queueMicrotask(respond);
    return request;
};
const main = require('../dist/main');
main.load();
const errors = [], urls = [], externalRequests = [];
let browser;
try {
    browser = await puppeteer.launch({
        executablePath:process.env.CHROME_PATH || ({darwin:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
            linux:'/usr/bin/google-chrome', win32:'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe'})[process.platform],
        headless:true,userDataDir:join(temp,'browser'),args:['--disable-background-networking','--no-first-run','--disable-sync']
    });
    const page = await browser.newPage();
    page.setDefaultTimeout(6000);
    page.on('pageerror',e=>{console.error(e.message);errors.push(e.message)});
    page.on('console',msg=>{ if(msg.type()==='error') errors.push(msg.text()); });
    await page.setRequestInterception(true);
    page.on('request',r=>{
        if (/^https?:/.test(r.url())) { externalRequests.push(r.url()); return r.abort(); }
        return r.continue();
    });
    if (render) {
        await page.setViewport({width:1280,height:358,deviceScaleFactor:1.5});
        await page.goto(pathToFileURL(resolve('docs/images/cocos-mcp.svg')).href);
        await page.evaluate(()=>document.fonts.ready);
        await page.screenshot({path:'docs/images/cocos-mcp.png',omitBackground:true});
    }
    await page.goto('about:blank');
    await page.setViewport({width:760,height:820,deviceScaleFactor:1.5});
    await page.setContent('<style>body{margin:0}#host{height:100vh}</style><div id="host"></div>');
    await page.exposeFunction('dispatch',(name,...args)=>new Promise((resolve,reject)=>{
        assert.ok(name.startsWith('cocos2x-mcp-server:'));
        main.messages[name.split(':')[1]]({reply:(e,r)=>e?reject(e):resolve(r)},...args);
    }));
    await page.exposeFunction('openDestination',url=>urls.push(url));
    await page.exposeFunction('destinationCount',()=>urls.length);
    await page.addScriptTag({path:resolve('node_modules/vue/dist/vue.global.prod.js')});
    const files = {};
    for(const file of ['dist/panel/index.js','dist/panel/icons.js','panel/index.js','static/brand-icon.js',
        'static/panel-i18n.js','static/external-links.js','static/template/default/index.html','static/style/default/index.css',
        'static/template/vue/mcp-server-app.html','package.json', ...readdirSync('i18n').map(f=>'i18n/'+f)]) files['/pkg/'+file]=read(file);
    for(const file of ['static/contact/wechat.jpg','static/icon.png','static/server-art.svg','static/studio/lobby-original.webp','static/studio/lobby-tropical.webp']) files['/pkg/'+file]=readFileSync(file).toString('base64');
    await page.evaluate(files=>{
        const paths = {join:(...paths)=>new URL(paths.join('/'),'file:///').pathname, isAbsolute:s=>s.startsWith('/')};
        paths.resolve=paths.join;
        paths.dirname=file=>file.slice(0,file.lastIndexOf('/'));
        const cache = {}, clipboard = [];
        Object.defineProperty(navigator, 'clipboard', {value:{writeText:async text=>clipboard.push(text)}});
        window.copies = clipboard;
        const modules = {
            vue:window.Vue, os:{homedir:()=>'/sandbox', networkInterfaces:()=>({})}, path:paths,
            electron:{shell:{openExternal:window.openDestination},clipboard:{writeText:text=>clipboard.push(text)}},
            fs:{
                existsSync:name=>name in files,
                readdirSync:dir=>Object.keys(files).filter(path=>path.startsWith(dir+'/')).map(p=>p.split('/').pop()),
                readFileSync(name) { if(name in files) return files[name]; throw Object.assign(new Error(name),{code:'ENOENT'}); },
                mkdirSync(){}, writeFileSync(name,value){files[name]=value;},
                renameSync(a,b){files[b]=files[a]; delete files[a]}, unlinkSync(name){delete files[name];}
            }
        };
        function load(name) {
            if (modules[name]) return modules[name];
            if (!files[name]) name += '.js';
            if (cache[name]) return cache[name];
            if (!files[name]) throw Error('Missing module '+name);
            if (name.endsWith('.json')) return JSON.parse(files[name]);
            const mod = {exports:{}}, dir=name.slice(0,name.lastIndexOf('/'));
            const local = p=>load(p.startsWith('.') ? paths.join(dir,p) : p);
            new Function('module','exports','require','__dirname','process',files[name])(mod,mod.exports,local,dir,{pid:1});
            return cache[name]=mod.exports;
        }
        window.Editor = {lang:'zh',url:()=>'/pkg',Panel:{extend(definition){
            const shadow=document.querySelector('#host').attachShadow({mode:'open'});
            let panel;
            window.remount=()=>{
                if (panel) definition.close.call(panel);
                shadow.innerHTML='<style>'+definition.style+'</style>'+definition.template;
                panel={$app:shadow.querySelector(definition.$.app)};
                definition.ready.call(panel);
            };
            window.query=selector=>shadow.querySelector(selector);
            window.list=selector=>[...shadow.querySelectorAll(selector)];
            window.unmount=()=>definition.close.call(panel);
            window.remount();
        }},Ipc:{sendToMain(name,...args){
            const cb=args.pop(); window.dispatch(name,...args).then(result=>cb(null,result),err=>cb(err));
        }}};
        load('/pkg/panel/index.js');
    },files);
    const click = selector => page.evaluate(s=>query(s).click(),selector);
    const input = (selector,value,evt='input') => page.evaluate((s,v,e)=>{
        const el=query(s);el.value=v;el.dispatchEvent(new Event(e,{bubbles:true}));
    },selector,value,evt);
    const tab = n=>click('nav button:nth-child('+n+')');
    await page.waitForFunction(()=>list('.tool').length===16);
    assert.deepEqual(await page.evaluate(()=>list('nav button').map(b=>b.firstChild.nextSibling.textContent.trim())),['服务器','工具管理','一键配置','联系我']);
    await page.waitForFunction(()=>!query('.update-controls button').disabled);
    assert.deepEqual(updateRequests,[product+'version?edition=standalone']);
    assert.equal(await page.evaluate(()=>query('.release-dialog').open),false);
    assert.ok(await page.evaluate(()=>query('.endpoint button').disabled && !query('.endpoint button.copied')));
    await click('.state .primary');
    await page.waitForFunction(()=>query('.connection.online'));
    const endpoint=await page.evaluate(()=>query('.endpoint code').textContent);
    assert.equal((await (await fetch(endpoint.replace('/mcp','/health'))).json()).tools,16);
    for(const locale of ['zh','en']){
        await input('.language select',locale,'change');
        for(const [i,key] of ['panel','tools','clients','contact'].entries()){
            await tab(i+1);
            if(i===2)await page.waitForFunction(()=>list('.client-item').length===8);
            await page.evaluate(async()=>{await Promise.all(list('img').map(img=>img.decode()));await document.fonts.ready});
            await new Promise(resolve=>setTimeout(resolve,220));
            assert.ok(await page.evaluate(()=>query('main').scrollWidth<=query('main').clientWidth+1));
            if(render){
                if(i===0)await page.setViewport({width:760,height:930,deviceScaleFactor:1.5});
                await page.screenshot({path:'docs/images/'+key+'-'+locale+'.png'});
                if(i===0)await page.setViewport({width:760,height:820,deviceScaleFactor:1.5});
            }
        }
    }
    assert.deepEqual(urls,[]);
    await tab(1);
    await click('.endpoint button');
    await page.waitForFunction(()=>copies.length===1);
    assert.equal(await page.evaluate(()=>copies[0]),endpoint);
    assert.ok(await page.evaluate(()=>!!query('.endpoint button.copied')));
    await click('.state .stop');
    await page.waitForFunction(()=>query('.endpoint button').disabled);
    assert.equal(await page.evaluate(()=>!!query('.endpoint button.copied')),false);
    await click('.state .primary');
    await page.waitForFunction(()=>query('.connection.online'));
    assert.equal(await page.evaluate(()=>!!query('.endpoint button.copied')),false);
    await click('.studio-link');
    await page.waitForFunction(async()=>await destinationCount()===1);
    assert.deepEqual(urls,['https://www.vberai.com/zh-CN/studio']);
    await tab(1);
    await click('.studio-art');
    assert.equal(urls.length,1);
    await click('.studio-action');
    await page.waitForFunction(async()=>await destinationCount()===2);
    assert.deepEqual(urls,Array(2).fill('https://www.vberai.com/zh-CN/studio'));
    await tab(2);
    await input('.search input','cocos_scene');
    await page.waitForFunction(()=>list('.tool').length===1);
    await click('.tool-filter .actions button:last-child');
    await page.waitForFunction(()=>query('nav small').textContent.trim()==='15/16');
    await click('.tools .section-header button');
    await click('.profiles .actions button');
    await input('.profiles input','Sandbox');
    await click('.profiles form .primary');
    await page.waitForFunction(()=>list('.profiles option').length===2 && query('nav small').textContent.trim()==='16/16');
    await click('.tools .section-header button');
    await input('.search input','');
    await tab(3);
    await page.evaluate(()=>{ navigator.clipboard.writeText=()=>Promise.reject(new Error('clipboard denied')); });
    await click('.client-item button[aria-label]');
    await page.waitForFunction(()=>copies.length>1);
    assert.match(await page.evaluate(()=>copies[1]),/127\.0\.0\.1/);
    await page.setViewport({width:560,height:680});
    for(const locale of await page.evaluate(()=>list('.language option').map(o=>o.value))){
        await input('.language select',locale,'change');
        await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
        assert.equal(await page.evaluate(()=>query('.mcp-app').dir),locale==='ar'?'rtl':'ltr');
        assert.ok(await page.evaluate(()=>query('.masthead').scrollWidth<=query('.masthead').clientWidth+1),locale);
    }
    await tab(1);await click('.state .stop');
    await page.waitForFunction(()=>!query('.connection.online'));
    const remount=async()=>{
        await page.evaluate(()=>remount());
        await page.waitForFunction(()=>!query('.update-controls button').disabled && list('.tool').length===16);
    };
    const isOpen=()=>page.evaluate(()=>query('.release-dialog').open);
    const title=()=>page.evaluate(()=>query('#release-title').textContent.trim());
    await input('.language select','en','change');
    await page.setViewport({width:760,height:820});
    await click('button.version');
    await page.waitForFunction(()=>query('dialog[open] .release-notes'));
    assert.equal(await title(),'No updates available');
    assert.equal(await page.evaluate(()=>query('#release-detail bdi').textContent),'v'+installed);
    assert.equal(await page.evaluate(()=>query('.release-notes p').textContent),feedNotes);
    assert.equal(await page.evaluate(()=>!!query('dialog .primary')),false);
    assert.equal(updateRequests.at(-1),product+'changelog?edition=standalone&locale=en-US');
    await click('dialog .actions button:not(.primary):not(.quiet)');
    await click('#auto-check');
    assert.equal(await page.evaluate(()=>query('#auto-check').checked),false);
    assert.equal(await page.evaluate(()=>!!query('.update-controls + .error')),false);
    const before=updateRequests.length;
    feedVersion='1.10.0';
    feedNotes='<img src="https://invalid.example/test">\nPlain text only';
    await remount();
    assert.equal(updateRequests.length,before);
    assert.equal(await page.evaluate(()=>query('#auto-check').checked),false);
    await click('.update-controls button');
    await page.waitForFunction(()=>query('dialog[open] .primary'));
    assert.match(await title(),/1\.10\.0/);
    assert.equal(await page.evaluate(()=>query('.release-notes p').textContent),feedNotes);
    assert.equal(await page.evaluate(()=>list('.release-notes img').length),0);
    assert.equal(urls.length,2);
    await click('dialog .primary');
    await page.waitForFunction(async()=>await destinationCount()===3);
    assert.equal(urls.at(-1),download);
    await click('dialog .quiet');
    assert.equal(await isOpen(),false);
    await click('#auto-check');
    await input('.language select','zh','change');
    await remount();
    assert.equal(await isOpen(),false,'the skipped release stays hidden');
    assert.equal(updateRequests.at(-1),product+'changelog?edition=standalone&locale=zh-CN');
    await click('button.version');
    await page.waitForFunction(()=>query('dialog[open] .primary'));
    await click('dialog .actions button:not(.primary):not(.quiet)');
    feedVersion='1.10.1';
    feedNotes='更新说明\n'+'示例'.repeat(4000);
    await page.setViewport({width:560,height:680});
    await remount();
    await page.waitForFunction(()=>query('dialog[open] .primary'));
    assert.match(await title(),/发现新版本.*1\.10\.1/);
    assert.ok(await page.evaluate(()=>query('dialog').scrollWidth<=query('dialog').clientWidth+1 &&
        query('.release-notes p').scrollHeight>query('.release-notes p').clientHeight));
    await page.keyboard.press('Escape');
    await page.waitForFunction(()=>!query('dialog').open);
    // Leave the automatic request unanswered. The panel and tools must work before
    // the network deadline, and the same MCP session must keep working afterwards.
    feedVersion=null;
    const beforeStall=updateRequests.length;
    const held=holdNextRequest();
    await page.evaluate(()=>remount());
    const lateResponse=await held;
    await page.waitForFunction(()=>list('.tool').length===16 && query('.update-controls button').disabled);
    assert.equal(await isOpen(),false);
    await click('.state .primary');
    await page.waitForFunction(()=>query('.connection.online'));
    const local=await page.evaluate(()=>query('.endpoint code').textContent);
    assert.match(local,/^http:\/\/127\.0\.0\.1:\d+\/mcp$/);
    let session, id=0;
    const rpc=async(method,params={})=>{
        const res=await fetch(local,{method:'POST',headers:{'Content-Type':'application/json',
            ...(session?{'Mcp-Session-Id':session}:{})},
            body:JSON.stringify({jsonrpc:'2.0',id:++id,method,params})});
        assert.equal(res.status,200);
        if(!session)session=res.headers.get('mcp-session-id');
        assert.ok(session);
        const body=await res.json();
        assert.ok(body.result,JSON.stringify(body.error));
        return body.result;
    };
    const callKnowledge=async()=>{
        const result=await rpc('tools/call',{name:'cocos_knowledge',
            arguments:{action:'component_properties',query:'cc.Label'}});
        assert.equal(JSON.parse(result.content[0].text).success,true);
    };
    assert.equal((await rpc('initialize')).serverInfo.version,installed);
    assert.equal((await rpc('tools/list')).tools.length,16);
    await callKnowledge();
    for(const n of [2,3,4,1]){
        await tab(n);
        await page.waitForFunction(n=>list('nav button')[n-1].classList.contains('selected'),{},n);
    }
    assert.equal(await page.evaluate(()=>query('.update-controls button').disabled),true);
    await page.waitForFunction(()=>!query('.update-controls button').disabled);
    lateResponse();
    assert.equal(updateRequests.length,beforeStall+1);
    assert.equal(await isOpen(),false);
    assert.ok(await page.evaluate(()=>!!query('.connection.online')));
    await callKnowledge();
    // Lose just the update IPC response. Wait for the panel's independent deadline,
    // then deliver an obsolete "new version" reply after a different check has run.
    await page.evaluate(()=>{
        const send=Editor.Ipc.sendToMain;
        Editor.Ipc.sendToMain=(name,...args)=>{
            if(!name.endsWith(':check-update'))return send(name,...args);
            Editor.Ipc.sendToMain=send;
            window.deliverLateReply=args.pop();
        };
    });
    await click('.update-controls button');
    await page.waitForFunction(()=>query('dialog[open] .update-spinner'));
    await click('dialog .actions button');
    await callKnowledge();
    await click('.state .stop');
    await page.waitForFunction(()=>!query('.connection.online'));
    await page.waitForFunction(()=>!query('.update-controls button').disabled,{timeout:14000});
    assert.equal(await isOpen(),false);
    await click('.update-controls button');
    await page.waitForFunction(()=>query('dialog[open]')&&!query('.update-controls button').disabled);
    await page.evaluate(()=>deliverLateReply(null,{status:'available',latestVersion:'9.9.9'}));
    assert.equal(await title(),'检查更新失败');
    assert.equal(await page.evaluate(()=>query('dialog .primary').textContent.trim()),'重试');
    assert.equal(await page.evaluate(()=>!!query('dialog .release-notes')),false);
    // Preserve the open modal while retrying. A dismissed modal must stay closed.
    await page.evaluate(()=>{
        window.dialogOpenings=0;
        const dialog=query('dialog');
        const show=dialog.showModal.bind(dialog);
        dialog.showModal=()=>{dialogOpenings++;show()};
    });
    const count=updateRequests.length;
    const pending=holdNextRequest();
    feedVersion='1.1.0';
    feedNotes='Older release notes';
    await page.emulateMediaFeatures([{name:'prefers-reduced-motion',value:'reduce'}]);
    await page.evaluate(()=>{
        const retry=query('dialog .primary');
        retry.click();retry.click();
    });
    const finish=await pending;
    await page.waitForFunction(()=>query('dialog[open] .update-spinner'));
    assert.equal(await page.evaluate(()=>getComputedStyle(query('dialog .update-spinner')).animationName),'none');
    assert.ok(await page.evaluate(()=>query('.update-controls button').getAttribute('aria-busy')==='true' &&
        query('.update-controls button').disabled && query('button.version').disabled &&
        query('.update-controls .update-spinner') && !query('dialog .primary')));
    assert.equal(updateRequests.length,count+1);
    assert.equal(await page.evaluate(()=>dialogOpenings),0);
    await click('dialog .actions button');
    finish();
    await page.waitForFunction(()=>!query('.update-controls button').disabled);
    assert.equal(await isOpen(),false);
    assert.equal(await page.evaluate(()=>dialogOpenings),0);
    assert.equal(updateRequests.length,count+1);
    await page.emulateMediaFeatures([]);
    // Check an older response again with the dialog visible, including narrow windows and RTL.
    await page.setViewport({width:435,height:680});
    await click('.update-controls button');
    await page.waitForFunction(()=>query('dialog[open]')&&!query('.update-controls button').disabled);
    assert.equal(await title(),'暂无可用更新');
    assert.equal(await page.evaluate(()=>query('#release-detail bdi').textContent),'v'+installed);
    assert.ok(await page.evaluate(()=>!query('.release-notes')&&!query('dialog .primary') &&
        !query('dialog').textContent.includes('1.1.0')&&!query('dialog').textContent.includes('Older release notes')));
    assert.equal(updateRequests.length,count+2);
    for(const locale of await page.evaluate(()=>list('.language option').map(o=>o.value))){
        await input('.language select',locale,'change');
        await page.evaluate(()=>new Promise(r=>requestAnimationFrame(r)));
        assert.ok(await page.evaluate(()=>query('dialog').scrollWidth<=query('dialog').clientWidth+1),locale);
    }
    await click('dialog .actions button');
    await input('.language select','zh','change');
    await page.setViewport({width:760,height:820});
    feedVersion=null;
    await click('.update-controls button');
    await page.waitForFunction(()=>query('dialog[open] .release-warning'));
    feedVersion=installed;
    feedNotes='';
    await click('dialog .primary');
    await page.waitForFunction(()=>query('dialog[open]')&&!query('.update-controls button').disabled);
    assert.equal(await title(),'暂无可用更新');
    assert.equal(await page.evaluate(()=>!!query('.release-notes')),false);
    if(render)await page.screenshot({path:'docs/images/update-zh.png'});
    await click('dialog .actions button');
    assert.equal(urls.length,3);
    const repo='https://github.com/DaxianLee/cocos2x-mcp-server';
    assert.deepEqual(await page.evaluate(()=>list('footer a').map(a=>[a.textContent.trim(),a.href])),
        [['Issues',repo+'/issues'],['GitHub',repo]]);
    await click('footer a:first-of-type');
    await page.waitForFunction(async()=>await destinationCount()===4);
    await click('footer a:last-of-type');
    await page.waitForFunction(async()=>await destinationCount()===5);
    assert.deepEqual(urls.slice(3),[repo+'/issues',repo]);
    assert.equal(page.url(),'about:blank');
    await page.evaluate(()=>unmount());
    assert.deepEqual(errors,[]);assert.deepEqual(externalRequests,[]);
    console.log('PASS: compiled 2.x panel, real loopback server, four tabs, 20 locales, profile, filter, copy, Studio link and automatic/manual update flow, retry, dismissal, older releases, offline fallback and skipped versions.');
} finally {
    https.get=realGet;
    main.unload();
    await browser?.close();
    rmSync(temp,{recursive:true,force:true});
}
