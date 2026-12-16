// Compatible with the Node 14.16 runtime embedded by Creator 2.4.13.
const fs = require('fs');
const path = require('path');
const http = require('http');
const assert = require('assert').strict;
const Module = require('module');
const root = path.resolve(process.argv[2]);
const pkg = require(path.join(root, 'package.json'));
const projectPath = path.dirname(path.dirname(root));
assert.equal(path.basename(path.dirname(root)), 'packages');
assert.ok(fs.existsSync(path.join(projectPath, '.is-mcp-test')));
for(const key of ['HOME','USERPROFILE','APPDATA','LOCALAPPDATA','XDG_CONFIG_HOME']) process.env[key]=projectPath;
// Neither the checkout nor global paths may fill a gap in the ZIP.
    const resolve=Module._resolveFilename;
    Module._resolveFilename=function(...args){
        const hit=resolve.apply(this,args);
        if(path.isAbsolute(hit)) assert.ok(hit.startsWith(root+path.sep),'Module outside ZIP: '+hit);
        return hit;
    };
let panel;
const scene = require(path.join(root,pkg['scene-script']));
const canvas = {_components:[{type:'cc.Button',uuid:'button',enabled:true}],uuid:'canvas', name:'Canvas', active:true, children:[], childrenCount:0};
const game = {name:'Sandbox', uuid:'scene', children:[canvas], childrenCount:1};
canvas.parent=game;
canvas.addChild=node=>{ node.parent=canvas; canvas.children.push(node); canvas.childrenCount++; };
class Node {
    constructor(name) { Object.assign(this,{name,uuid:'node-1',active:true,children:[],childrenCount:0}); }
    destroy() { this.parent.children.splice(this.parent.children.indexOf(this),1); this.parent.childrenCount--; }
}
global._Scene={dirty:false};
global.cc = {Node,js:{getClassName:c=>c.type},director:{getScene:()=>game},engine:{getInstanceById:id=>id==='canvas'?canvas:null}};
global.Editor = {
    ...(process.versions.electron ? {Project:{path:projectPath}} : {projectPath}), log:()=>{}, error:console.error, url:url=>url==='packages://'+pkg.name?root:null,
    Panel:{extend:obj=>panel=obj,open:name=>assert.equal(name,pkg.name)},
    Scene:{callSceneScript(name,method,args,reply){
        assert.equal(name,pkg.name);
        assert.equal(typeof scene[method],'function',method);
        scene[method]({reply},args);
    }},
    assetdb:{queryAssets(pattern,type,callback){callback(null,[{uuid:'scene',url:'db://assets/Sandbox.fire'}]);}}
};
const main = require(path.join(root,pkg.main));
const ipc = (key,...args)=>new Promise((resolve,reject)=>main.messages[key]({reply:(err,data)=>err?reject(err):resolve(data)},...args));
let port,sid;
function rpc(method,params={}) {
    const data=JSON.stringify({jsonrpc:'2.0',id:1,method,params});
    return new Promise((resolve,reject)=>{
        const request=http.request({hostname:'127.0.0.1',port,method:'POST',path:'/mcp',headers:{
            'Content-Type':'application/json', ...(sid?{'Mcp-Session-Id':sid}:{})}},res=>{
            if(res.headers['mcp-session-id']) sid=res.headers['mcp-session-id'];
            let text='';
            res.on('data',buf=>text+=buf);
            res.on('end',()=>{try{
                assert.equal(res.statusCode,200);
                const reply=JSON.parse(text);assert.ok(reply.result,JSON.stringify(reply.error));resolve(reply.result);
            }catch(e){reject(e)}});
        });
        request.on('error',reject);
        request.end(data);
    });
}
(async()=>{
    require(path.join(root,pkg.panel.main));
    assert.equal(typeof panel.ready,'function');assert.ok(panel.template.includes('mcp-server-app'));
    main.load();
    await ipc('open');
    assert.equal(typeof main.messages['check-update'],'function');
    const https=require('https');
    const get=https.get;
    // A loopback peer reads the TLS handshake and never replies. Exercise Node's real
    // HTTPS timeout path while the plugin handles scene requests on its own port.
    let update, started;
    let completed=false, handshake=false;
    const stalled=require('net').createServer(socket=>{
        socket.on('error',()=>{}); // The plugin will end the connection.
        socket.once('data',()=>{handshake=true;});
    });
    await new Promise((resolve,reject)=>stalled.once('error',reject).listen(0,'127.0.0.1',resolve));
    stalled.unref();
    try {
        let attempted=false;
        https.get=(url)=>{
            attempted=url==='https://api.vberai.com/api/v1/products/cocos-mcp-2x/version?edition=standalone';
            throw Error('Offline');
        };
        assert.deepEqual(await ipc('check-update','zh',true),{status:'error'});
        assert.ok(attempted);
        https.get=(_url,options,handle)=>get('https://127.0.0.1:'+stalled.address().port+'/',options,handle);
        started=Date.now();
        update=ipc('check-update','zh',false).then(result=>{completed=true;return result;});
    } finally { https.get=get; }
    assert.equal((await ipc('get-server-status')).running,false);
    port=(await ipc('start-server')).port;
    const init=await rpc('initialize');
    assert.equal(init.serverInfo.version,pkg.version);assert.ok(sid);
    assert.equal((await rpc('tools/list')).tools.length,16);
    const call=async(name,args)=>{
        const reply=await rpc('tools/call',{name:'cocos_'+name,arguments:args});
        const body=JSON.parse(reply.content[0].text);
        assert.equal(body.success,true,body.error);
        return body.data;
    };
    assert.ok(await call('knowledge',{action:'component_properties',query:'cc.Label'}));
    assert.equal((await call('scene',{action:'get_info'})).name,'Sandbox');
    assert.equal((await call('scene',{action:'hierarchy'}))[0].name,'Canvas');
    assert.equal((await call('scene',{action:'hierarchy',includeComponents:true}))[0].components[0].type,'cc.Button');
    assert.equal((await call('node',{action:'list'}))[0].uuid,'canvas');
    const node=await call('node',{action:'create',parent:'canvas',name:'Play',size:{width:160,height:54}});
    assert.equal(node.path,'Canvas/Play');
    assert.equal(global._Scene.dirty,true);
    const changed=await call('node',{action:'modify',node:'Play',position:{x:42,y:-6},opacity:215});
    assert.deepEqual(changed.size,{width:160,height:54});
    assert.deepEqual(changed.position,{x:42,y:-6});
    assert.equal((await call('node',{action:'info',node:'Play'})).opacity,215);
    assert.equal(completed,false,'MCP waited for the update server');
    assert.deepEqual(await update,{status:'error'});
    stalled.close();
    assert.ok(handshake && Date.now()-started>=4900,'expected a TLS handshake timeout');
    assert.equal((await ipc('get-server-status')).running,true);
    await call('node',{action:'delete',node:'Play'});
    assert.equal(canvas.children.length,0);
    assert.equal((await call('scene',{action:'list'})).scenes[0].path,'db://assets/Sandbox.fire');
    assert.equal((await ipc('generate-cli-commands',{serverName:'cocos2x-test',scope:'user'})).success,true);
    await ipc('stop-server');
    console.log('PASS '+process.platform+' Node '+process.versions.node+' Electron '+(process.versions.electron||'—')+
        ': isolated package, concurrent TLS timeout, panel entry, HTTP, knowledge, scene, node create/modify/delete and AssetDB bridge');
})().catch(err=>{console.error(err);process.exitCode=1}).finally(()=>main.unload());
