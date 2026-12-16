import assert from 'node:assert/strict';
import {test, after} from 'node:test';
import {createRequire} from 'node:module';
import {dirname, resolve, join} from 'node:path';
import {readFileSync,writeFileSync,mkdirSync,mkdtempSync,existsSync,rmSync,readdirSync,symlinkSync} from 'node:fs';
import {createServer, request} from 'node:http';
import {once} from 'node:events';
import {runInNewContext} from 'node:vm';

const require=createRequire(import.meta.url);
const read=file=>readFileSync(file,'utf8');
const {version}=require('../package.json');
mkdirSync('.work',{recursive:true});
const temp=mkdtempSync(resolve('.work/check-'));
const project=join(temp,'Orchard');
Object.assign(process.env,{HOME:temp,USERPROFILE:temp,APPDATA:temp,LOCALAPPDATA:temp,XDG_CONFIG_HOME:temp});
mkdirSync(join(project,'assets'),{recursive:true});
global.Editor={projectPath:project, error:console.error, log:()=>{}};
const main=require('../dist/main');
const {CocosTools}=require('../dist/tools/cocos/cocos-tools');
const {MCPServer}=require('../dist/mcp-server');
const {MCPLogger}=require('../dist/tools/cocos/utils/mcp-logger');
const {validateSettings,readSettings}=require('../dist/settings');
const {assetUrl,projectFile}=require('../dist/tools/cocos/utils/project-files');
const {getConfigFilePath}=require('../dist/mcp-client-configs');
const tools=new CocosTools();
const definitions=tools.getTools();
const ipc=(name,...args)=>new Promise((resolve,reject)=>{
    main.messages[name]({reply:(e,r)=>e?reject(e):resolve(r)},...args);
});
after(()=>{main.unload();rmSync(temp,{recursive:true,force:true});});

function send(port,path='/mcp',method='GET',data,headers={}){
    return new Promise((resolve,reject)=>{
        const req=request({hostname:'127.0.0.1',port,path,method,agent:false,headers:{'content-type':'application/json',...headers}},res=>{
            let body='';
            res.on('data',chunk=>body+=chunk);
            res.on('end',()=>resolve({status:res.statusCode,headers:res.headers,body:body?JSON.parse(body):null}));
        });
        req.on('error',reject);
        req.end(typeof data==='string'?data:JSON.stringify(data));
    });
}
const rpc=(port,method,params={},sid)=>send(port,'/mcp','POST',{jsonrpc:'2.0',id:1,method,params},sid?{'mcp-session-id':sid}:{});

test('16 public tools, 138 actions, 7 knowledge queries and matching tool help',async()=>{
    assert.equal(definitions.length,16);
    const record=JSON.parse(read('docs/creator-2.4.13.json'));
    assert.equal(Object.keys(record.actions).length,definitions.length);
    for(const tool of definitions)assert.deepEqual(record.actions['cocos_'+tool.name],[...tool.inputSchema.properties.action.enum].sort());
    const index=await tools.execute('knowledge',{action:'tool_guide'});
    assert.equal(Object.keys(index.data).length,16);
    let count=0;
    for(const def of definitions){
        const actions=def.inputSchema.properties.action.enum;
        assert.deepEqual(index.data[def.name].actions,actions);
        assert.equal(new Set(actions).size,actions.length);
        for(const action of actions){
            const guide=await tools.execute('knowledge',{action:'tool_guide',query:def.name+'.'+action});
            assert.equal(guide.data.action,action);
            assert.equal(guide.data.tool,'cocos_'+def.name);
            count++;
        }
        assert.equal((await tools.execute(def.name,{action:'missing_action'})).success,false);
    }
    assert.equal(count,138);
    assert.equal(index.data.knowledge.actions.length,7);
    for(const action of index.data.knowledge.actions) assert.equal((await tools.execute('knowledge',{action})).success,true);
    assert.equal((await tools.execute('knowledge',{action:'component_properties',query:'cc.Label'})).data.component,'cc.Label');
    assert.equal((await tools.execute('knowledge',{action:'tool_guide',query:'node.mount_script'})).success,false);
});

test('all literal 2.x scene bridge methods resolve to exported handlers',()=>{
    const scene=require('../dist/scene-bridge/scene-script');
    let checks=0;
    for(const file of readdirSync('source',{recursive:true}).filter(f=>f.endsWith('.ts'))){
        for(const match of read(join('source',file)).matchAll(/SceneBridge\.call\(\s*['"]([\w-]+)['"]/g)){
            assert.equal(typeof scene[match[1]],'function',file+': '+match[1]);checks++;
        }
    }
    assert.ok(checks>40);
});

test('safe defaults, port collision, session lifetime, origin checks and real JSON-RPC',async()=>{
    const blocker=createServer();
    blocker.listen(0,'127.0.0.1');await once(blocker,'listening');
    const requested=blocker.address().port;
    const defaults=readSettings();
    assert.deepEqual(defaults,{port:4000,autoStart:false,allowLanAccess:false,maxConnections:10});
    for(const port of [0,-1,1023,65536,5.1,'4000'])assert.throws(()=>validateSettings({port}));
    assert.equal(validateSettings({allowLanAccess:'true'}).allowLanAccess,false);
    const server=new MCPServer({...defaults,port:requested,maxConnections:1});
    try {
        await Promise.all([server.start(),server.start()]);
        const {port}=server.getStatus();
        assert.equal(server.httpServer.address().address,'127.0.0.1');
        assert.ok(port>requested && port<=requested+9);
        assert.equal(server.getSettings().port,requested);
        assert.equal(JSON.parse(read(join(project,'settings/.mcp-port.json'))).port,port);
        assert.equal((await send(port,'/health')).body.status,'ok');
        for(const route of ['/health','/api/tools','/api/cocos/editor','/mcp']){
            assert.equal((await send(port,route,'GET',undefined,{origin:'null'})).status,403);
            assert.equal((await send(port,route,'POST',{}, {origin:'https://invalid.example'})).status,403);
            assert.equal((await send(port,route,'POST',{}, {host:'invalid.example'})).status,403);
        }
        assert.equal((await send(port,'/mcp','POST','{}',{'content-type':'text/plain'})).status,415);
        assert.equal((await send(port,'/mcp','POST','{')).body.error.code,-32700);
        assert.equal((await send(port,'/reload')).status,404);
        assert.equal((await send(port,'/api/tools')).body.tools.length,16);
        const init=await rpc(port,'initialize');
        assert.equal(init.body.result.serverInfo.version,version);
        const sid=init.headers['mcp-session-id'];assert.ok(sid);
        assert.equal((await rpc(port,'initialize')).status,429);
        assert.equal((await send(port,'/mcp','POST',{jsonrpc:'2.0',method:'notifications/initialized'},{'mcp-session-id':sid})).status,202);
        assert.equal((await rpc(port,'tools/list',{},sid)).body.result.tools.length,16);
        const args={name:'cocos_knowledge',arguments:{action:'component_properties',query:'cc.Label'}};
        const reply=await rpc(port,'tools/call',args,sid);
        assert.equal(JSON.parse(reply.body.result.content[0].text).data.component,'cc.Label');
        assert.equal((await rpc(port,'ping',{},sid)).status,200);
        const stream=await fetch('http://127.0.0.1:'+port+'/mcp',{headers:{'Mcp-Session-Id':sid}});
        assert.match(stream.headers.get('content-type'),/text\/event-stream/);
        const reader=stream.body.getReader();await reader.read();
        server.updateEnabledTools([]);
        assert.match(Buffer.from((await reader.read()).value).toString(),/notifications\/tools\/list_changed/);
        assert.equal((await rpc(port,'tools/list',{},sid)).body.result.tools.length,0);
        assert.match((await rpc(port,'tools/call',args,sid)).body.error.message,/disabled/);
        assert.equal((await send(port,'/api/cocos/knowledge','POST',args.arguments)).status,400);
        assert.equal((await send(port,'/mcp','DELETE',undefined,{'mcp-session-id':sid})).status,204);
        assert.equal((await rpc(port,'ping',{},sid)).status,404);
        assert.equal((await reader.read()).done,true);
    } finally { server.stop();blocker.close(); }
    assert.equal(existsSync(join(project,'settings/.mcp-port.json')),false);
    assert.equal(server.getStatus().running,false);
});

test('2.x IPC settings and tool profiles persist, including an empty selection',async()=>{
    main.load();
    const state=await ipc('get-tool-manager-state');
    assert.equal(state.availableTools.length,16);
    await ipc('set-tools',state.availableTools.map(({name,category})=>({name,category,enabled:false})));
    const snapshot=await ipc('export-profile');
    await ipc('create-profile','Scratch');
    assert.equal((await ipc('get-tools-list')).length,16);
    await ipc('import-profile',snapshot);
    assert.equal((await ipc('get-tools-list')).length,0);
    await assert.rejects(ipc('import-profile','{}'));
    await assert.rejects(ipc('update-settings',{port:99999}));
    await ipc('update-settings',{port:4155,maxConnections:4,autoStart:true});
    main.unload();main.load();
    const status=await ipc('get-server-status');
    assert.equal(status.running,true);assert.equal(status.settings.port,4155);
    assert.equal((await rpc(status.port,'tools/list')).body.result.tools.length,0);
    await ipc('update-settings',{port:4156,autoStart:false});
    assert.equal((await ipc('get-server-status')).settings.port,4156);
    await ipc('stop-server');
    assert.equal((await ipc('get-server-status')).running,false);
});

test('client files stay in the sandbox, JSON and TOML retain unrelated services',async()=>{
    const config={serverName:'cocos2x-test',serverUrl:'http://127.0.0.1:4156/mcp'};
    const json=getConfigFilePath('cursor'),toml=getConfigFilePath('codex-cli');
    for(const file of [json,toml]){assert.ok(file.startsWith(temp));mkdirSync(dirname(file),{recursive:true});}
    await ipc('start-server');
    assert.equal((await ipc('add-to-client','cursor',config)).success,false);
    assert.equal(existsSync(json),false);
    writeFileSync(json,JSON.stringify({mcpServers:{unrelated:{command:'sample'}}}));
    writeFileSync(toml,'model = "local"\n[mcp_servers.unrelated]\ncommand = "sample"\n');
    const original=read(json);
    assert.equal((await ipc('get-config-status',config.serverName)).clients.filter(c=>c.isAutoConfig).length,8);
    assert.equal(read(json),original);
    for(const type of ['cursor','codex-cli']){
        assert.equal((await ipc('add-to-client',type,config)).success,true);
        assert.equal((await ipc('add-to-client',type,config)).success,false);
        assert.equal((await ipc('remove-from-client',type,'unrelated')).success,false);
        assert.equal((await ipc('remove-from-client',type,config.serverName)).success,true);
    }
    assert.ok(JSON.parse(read(json)).mcpServers.unrelated);
    assert.equal(require('@iarna/toml').parse(read(toml)).model,'local');
    assert.doesNotMatch(read(toml),/cocos2x-test/);
    await assert.rejects(ipc('generate-cli-commands',{serverName:'bad name'}));
    await assert.rejects(ipc('open-config-file',join(temp,'unknown')));
    await ipc('stop-server');main.unload();
});

test('same-name services on other ports and customized entries survive single and bulk removal',async()=>{
    const json=getConfigFilePath('cursor');
    assert.ok(json.startsWith(temp));
    mkdirSync(dirname(json),{recursive:true});
    const name='cocos2x-duplicate';
    main.load();
    try{
        const status=await ipc('get-server-status');
        for(const entry of [{url:'http://127.0.0.1:43002/mcp'},
            {url:'http://127.0.0.1:'+status.port+'/mcp',description:'locally edited'}]){
            const original=JSON.stringify({mcpServers:{[name]:entry}});
            writeFileSync(json,original);
            assert.equal((await ipc('remove-from-client','cursor',name)).success,false);
            await ipc('remove-from-all-clients',name);
            assert.equal(read(json),original);
            const client=(await ipc('get-config-status',name)).clients.find(item=>item.clientType==='cursor');
            assert.equal(client.exists,false);
            assert.equal(client.conflict,true);
        }
    }finally{main.unload();}
});

test('all eight automatic clients recognize and remove their own generated entries',async()=>{
    const {MCPConfigManager}=require('../dist/mcp-config-manager');
    const expected=MCPConfigManager.generateCocosServerConfig(4173,'cocos2x-roundtrip');
    const clients=()=>MCPConfigManager.getConfigStatus(expected).filter(x=>x.isAutoConfig);
    const initial=clients();
    assert.equal(initial.length,8);
    assert.equal(new Set(initial.map(x=>x.configPath)).size,8);
    for(const {clientType,configPath} of initial){
        assert.ok(configPath.startsWith(temp+'/')||configPath.startsWith(temp+'\\'));
        mkdirSync(dirname(configPath),{recursive:true});
        writeFileSync(configPath,clientType==='codex-cli'?'theme = "fixture"\n':'{"theme":"fixture"}');
    }
    const added=MCPConfigManager.addToAllClients(expected);
    for(const client of clients()){
        assert.equal(added.get(client.clientType)?.success,true,client.clientType);
        assert.ok(client.exists&&!client.conflict,client.clientType);
    }
    const removed=MCPConfigManager.removeFromAllClients(expected);
    for(const client of clients()){
        assert.equal(removed.get(client.clientType)?.success,true,client.clientType);
        assert.ok(!client.exists&&!client.conflict,client.clientType);
        assert.equal(MCPConfigManager.readConfig(client.clientType).theme,'fixture');
    }
});

test('asset creation requires an explicit boolean to overwrite existing content',async()=>{
    const writes=[];
    Editor.assetdb={urlToUuid:()=> 'existing',saveExists:(url,text,done)=>{writes.push(text);done(null)}};
    const create=overwrite=>tools.execute('asset',{action:'create',url:'db://assets/existing.txt',content:'new',overwrite});
    try{
        for(const value of ['false',1,{},false,undefined])assert.equal((await create(value)).success,false);
        assert.deepEqual(writes,[]);
        assert.equal((await create(true)).success,true);
        assert.deepEqual(writes,['new']);
    }finally{delete Editor.assetdb}
});

test('folder import checks all destinations before copying when a later file conflicts',async()=>{
    const src=join(project,'import-review'),dest=join(project,'assets/import-review');
    for(const dir of [src,dest])mkdirSync(dir,{recursive:true});
    for(const file of ['a.txt','b.txt'])writeFileSync(join(src,file),'incoming');
    const [first,last]=readdirSync(src);
    writeFileSync(join(dest,last),'original');
    const result=await tools.execute('asset',{action:'import_folder',sourcePath:src,targetFolder:'db://assets/import-review'});
    assert.equal(result.success,false);
    assert.equal(read(join(dest,last)),'original');
    assert.equal(existsSync(join(dest,first)),false);
});

test('a capture waits for the requested scene even when a different scene loads first',async()=>{
    let index=0, captured;
    const scenes=['initial','intermediate','target'];
    Editor.assetdb={urlToUuid:()=> 'target'};
    Editor.Ipc={sendToMain(){}};
    Editor.Scene={callSceneScript(name,method,args,cb){
        if(method==='get_scene_info')return cb(null,JSON.stringify({success:true,data:{uuid:scenes[Math.min(index++,2)]}}));
        if(method==='capture_screenshot_content')captured=scenes[Math.min(index-1,2)];
        cb(null,JSON.stringify({success:true,data:{width:1,height:1,rgbaBase64:'AAAA/w=='}}));
    }};
    try{
        const result=await tools.execute('capture',{action:'screenshot',scenePath:'db://assets/target.fire'});
        assert.equal(result.success,true,result.error);
        assert.equal(captured,'target');
    }finally{delete Editor.Scene;delete Editor.assetdb;delete Editor.Ipc;}
});

test('project guards and bounded in-memory diagnostics',async()=>{
    assert.throws(()=>assetUrl('db://assets/../settings/test.json'));
    assert.throws(()=>assetUrl('db://assets/'));
    assert.throws(()=>projectFile(join(temp,'outside.png'),'.png',false));
    assert.throws(()=>projectFile(join(project,'assets/test.fire'),'.png',false));
    if(process.platform!=='win32'){
        symlinkSync(temp,join(project,'assets/linked'),'dir');
        assert.throws(()=>projectFile(join(project,'assets/linked/test.anim'),'.anim'));
    }
    assert.equal((await tools.execute('component',{action:'set_property',property:'__proto__'})).success,false);
    for(let i=0;i<510;i++)MCPLogger.info('test','message '+i);
    MCPLogger.info('test','password=fixture');
    assert.equal(MCPLogger.entries().length,500);
    assert.doesNotMatch(MCPLogger.entries().at(-1),/fixture/);
    const server=new MCPServer(readSettings());server.stop();
    assert.deepEqual(MCPLogger.entries(),[]);
});

test('failed JSON replacement leaves the live asset intact and cleans up its temporary file',t=>{
    const {replaceAssetJson}=require('../dist/tools/cocos/utils/project-files');
    const assets=join(project,'assets');
    const file=join(assets,'Atomic.anim');
    const before='{"original":true}';
    writeFileSync(file,before);
    const rename=t.mock.method(require('node:fs'),'renameSync',(pending,target)=>{
        assert.equal(target,file);
        assert.equal(read(file),before);
        assert.deepEqual(JSON.parse(read(pending)),{complete:true});
        throw Error('Test interruption');
    });
    assert.throws(()=>replaceAssetJson(file,'.anim',{complete:true}),/Test interruption/);
    rename.mock.restore();
    assert.equal(read(file),before);
    assert.ok(!readdirSync(assets).some(name=>name.startsWith('.mcp-write-')));
});

test('animation editing resolves an exact clip and rejects ambiguous or invalid input',async()=>{
    const dir=join(project,'assets'),clip=join(dir,'Jump.anim'),other=join(dir,'Idle.anim');
    const original=JSON.stringify({__type__:'cc.AnimationClip',_name:'Jump',sample:30,custom:'keep'});
    writeFileSync(clip,original);
    writeFileSync(other,'{}');
    const data={tracks:[{propKey:'opacity',keyframes:[{frame:0,value:10},{frame:30,value:255}]}]};
    const batch=payload=>tools.execute('animation',{action:'batch_file',clipUuid:'jump',data:payload});
    try {
        Editor.assetdb={queryPathByUuid:(id,callback)=>callback(null,dir)};
        assert.equal((await batch(data)).success,false);
        assert.equal(read(clip),original);
        let refreshed;
        Editor.assetdb={uuidToUrl:()=> 'db://assets/Jump.anim',urlToFspath:()=>dir,refresh:url=>refreshed=url};
        for(const invalid of ['bad json',{},{...data,sample:0}])assert.equal((await batch(invalid)).success,false);
        assert.equal(read(clip),original);
        assert.equal((await batch(data)).success,true);
        const saved=JSON.parse(read(clip));
        assert.equal(saved._name,'Jump');assert.equal(saved.custom,'keep');
        assert.deepEqual(saved.curveData.props.opacity[1],{frame:1,value:255});
        assert.equal(saved.curveData.paths,undefined);
        assert.equal(saved._duration,1);assert.equal(refreshed,'db://assets/Jump.anim');
        assert.equal((await batch({events:[{frame:15,func:'sample'}]})).success,true);
        assert.deepEqual(JSON.parse(read(clip)).curveData,saved.curveData);
        const child={nodePath:'Child',propKey:'x',keyframes:[{frame:0,value:5}]};
        assert.equal((await batch({tracks:[...data.tracks,child]})).success,true);
        const mixed=JSON.parse(read(clip));
        assert.equal(mixed.events[0].func,'sample');
        assert.deepEqual(mixed.curveData.props,saved.curveData.props);
        assert.deepEqual(mixed.curveData.paths.Child.props.x,child.keyframes);
        const before=read(clip);
        Editor.assetdb.assetInfo=()=>({type:'texture',uuid:'texture'});
        Editor.assetdb.subAssetInfosByUuid=()=>[];
        const sequence=()=>tools.execute('animation',{action:'preset',clipUuid:'jump',preset:'sprite_sequence',
            images:['db://assets/Jump.png','db://assets/Idle.png']});
        assert.equal((await sequence()).success,false);
        assert.equal(read(clip),before);
        Editor.assetdb.subAssetInfosByUuid=()=>[{type:'sprite-frame',uuid:'frame'}];
        assert.equal((await sequence()).success,true);
        assert.deepEqual(JSON.parse(read(clip)).curveData.comps['cc.Sprite'].spriteFrame[0].value,{__uuid__:'frame'});
        assert.equal(read(other),'{}');
    } finally { delete Editor.assetdb; }
});

test('capture passes RGBA through the 2.x bridge and writes an identical inline and on-disk PNG',async()=>{
    const rgba=Buffer.from([0,255,0,255,255,0,0,255]);
    Editor.Scene={callSceneScript(name,key,args,cb){
        assert.equal(name,'cocos2x-mcp-server');
        assert.equal(key,'capture_screenshot_content');
        cb(null,JSON.stringify({success:true,data:{width:2,height:1,rgbaBase64:rgba.toString('base64')}}));
    }};
    try {
        const result=await tools.execute('capture',{action:'screenshot'});
        assert.equal(result.success,true,result.error);
        assert.ok(result.data.path.startsWith(join(project,'temp','mcp-screenshots')));
        const png=readFileSync(result.data.path);
        assert.equal(png.subarray(0,8).toString('hex'),'89504e470d0a1a0a');
        assert.equal(png.readUInt32BE(16),2);assert.equal(png.readUInt32BE(20),1);
        assert.equal(result.image.data,png.toString('base64'));
        const outside=join(temp,'capture.png');
        assert.equal((await tools.execute('capture',{action:'screenshot',savePath:outside})).success,false);
        assert.equal(existsSync(outside),false);
    } finally { delete Editor.Scene; }
});

test('20 locales, explicit external link and 11 matching README files',async()=>{
    const locales=require('../static/panel-i18n').messages;
    const studio='https://www.vberai.com/zh-CN/studio';
    const repo='https://github.com/DaxianLee/cocos2x-mcp-server';
    const issues=repo+'/issues';
    const relatedRepos=[
        'https://github.com/DaxianLee/cocos-mcp-server',
        'https://github.com/DaxianLee/unity-mcp-server',
        'https://github.com/DaxianLee/godot-mcp'
    ];
    const download=repo+'/releases/download/v'+version+'/cocos2x-mcp-server-'+version+'-';
    const releaseLinks=[
        repo+'/releases/tag/v'+version,
        ...['windows.zip','linux.zip','macos.zip','SHA256SUMS.txt'].map(file=>download+file)
    ];
    const sent=[];const mod={exports:{}};
    runInNewContext(read('static/external-links.js'),{module:mod,require:id=>{
        assert.equal(id,'electron');return {shell:{openExternal:url=>sent.push(url)}};
    }});
    assert.deepEqual(sent,[]);
    await assert.rejects(mod.exports('https://invalid.example'), /Unsupported/);
    for(const url of [repo+'/issues/new',repo+'.git',repo+'/releases',...relatedRepos,...releaseLinks])
        await assert.rejects(mod.exports(url),/Unsupported/);
    for(const url of [studio,repo,issues])await mod.exports(url);
    assert.deepEqual(sent,[studio,repo,issues]);
    assert.equal(Object.keys(locales).length,20);
    for(const locale of Object.values(locales))for(const key of ['server_tab','tools_tab','config_tab','contact_tab','open_vberai','profiles','update_auto','update_installed','update_retry','update_failed','update_download','update_close','check_for_updates','update_checking','update_available_title','update_changelog','update_changelog_empty','update_skip_version','update_no_update'])assert.ok(locale[key],key);
    const readmeLinks=[repo,issues,...relatedRepos,...releaseLinks];
    const docs=readdirSync('.').filter(f=>/^README.*\.md$/.test(f));
    assert.equal(docs.length,11);
    for(const file of docs){
        const md=read(file);
        for(const url of readmeLinks)assert.ok(md.includes(']('+url+')'),file+' missing link to '+url);
        for(const word of [studio,'https://vberai.com/','static/contact/wechat.jpg','Aaron@vberai.com','2.4.13','138','4000/mcp','4000/health',
            'packages/cocos2x-mcp-server','npm ci','npm run package','npm run test:packages',version+'-windows.zip',version+'-linux.zip',version+'-macos.zip'])assert.ok(md.includes(word),file+' '+word);
        for(const ref of md.matchAll(/\]\(([^)]+)\)|src="([^"]+)"/g)){
            const target=ref[1]||ref[2];
            if(target.includes('github.com'))assert.ok(readmeLinks.includes(target),file+' unexpected GitHub destination');
            if(/^(?:https?:|mailto:|#)/.test(target))continue;
            assert.ok(!target.startsWith('/')&&existsSync(target),file+' '+target);
        }
        assert.doesNotMatch(md,/3\.8|1\.8\.4|studio\.vberai\.com|extensions\//i);
    }
});

test('private project settings are omitted even in nested entries and parse errors',async()=>{
    const config=join(project,'settings','project.json');
    mkdirSync(dirname(config),{recursive:true});
    const get=()=>tools.execute('editor',{action:'project_settings'});
    const publicSettings={width:960,nested:[{height:640}]};
    writeFileSync(config,JSON.stringify({width:960,nested:[{height:640,apiKey:'fixture',access_token:'fixture'}],password:'fixture'}));
    assert.deepEqual((await get()).data,publicSettings);
    const marker='synthetic-private-data';
    const synthetic={width:960,profiles:[{name:'client_secret',value:marker},{key:'DB_URL',value:marker}],
        connectionString:marker,session_id:marker,extra:'Basic '+marker,localFile:join(project,'assets','local.txt')};
    const unmodified=JSON.stringify(synthetic);
    writeFileSync(config,unmodified);
    const response=await get();
    assert.equal(response.success,true);
    assert.equal(response.data.width,960);
    assert.equal(JSON.stringify(response.data).includes(marker),false);
    assert.equal(JSON.stringify(response.data).includes(project),false);
    assert.equal(read(config),unmodified);
    MCPLogger.clear();
    for(const value of ['clientSecret='+marker,'Basic '+marker,'session_id: '+marker,project+'/settings'])MCPLogger.info('review',value);
    assert.ok(MCPLogger.entries().every(line=>!line.includes(marker)&&!line.includes(project)));
    MCPLogger.clear();
    writeFileSync(config,'{"secret":"fixture" xxx}');
    const malformed=await get();
    assert.equal(malformed.success,false);
    assert.ok(!JSON.stringify(malformed).includes('fixture'));
    if(process.platform!=='win32'){
        rmSync(config);
        symlinkSync(join(project,'settings','mcp-server.json'),config);
        assert.equal((await get()).success,false);
        rmSync(config);
    }
});

test('asset URL guards reject hidden files, alternate data streams and encoded traversal',()=>{
    for(const part of ['.hidden/a','images/.hidden','x:payload','./file','../file','%2e%2e/file','x%2fy.png','x%5cy.png','x.','x '])
        assert.throws(()=>assetUrl('db://assets/'+part));
    assert.equal(assetUrl('db://assets/空间/图 A.png'),'db://assets/空间/图 A.png');
});
