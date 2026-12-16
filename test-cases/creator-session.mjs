import {readFileSync,realpathSync} from 'node:fs';
import {resolve,join} from 'node:path';
import assert from 'node:assert/strict';
export const root=resolve('.work/vberAI-2x-QA');
assert.equal(realpathSync(root),root);
export const read=file=>readFileSync(join(root,file),'utf8');
assert.equal(read('.is-mcp-test'),'isolated creator fixture v1');
assert.equal(JSON.parse(read('project.json')).name,'vberAI-2x-QA');
const {port}=JSON.parse(read('settings/.mcp-port.json'));
assert.ok(Number.isInteger(port)&&port>=48371&&port<=48380);
const endpoint='http://127.0.0.1:'+port+'/mcp';
let sid,seq=0;
const schema=new Map();
const headers=()=>({'content-type':'application/json',accept:'application/json, text/event-stream',...(sid?{'mcp-session-id':sid}:{})});
async function rpc(method,params,notice=false){
    const r=await fetch(endpoint,{method:'POST',headers:headers(),body:JSON.stringify({jsonrpc:'2.0',id:notice?undefined:++seq,method,params}),redirect:'error',signal:AbortSignal.timeout(36000)});
    if(!r.ok)throw Error(method+' HTTP '+r.status);
    if(notice)return;
    sid=r.headers.get('mcp-session-id')||sid;
    const msg=await r.json();
    if(msg.error)throw Error(msg.error.message);
    return msg.result;
}
export async function disconnect(){
    if(sid) await fetch(endpoint,{method:'DELETE',headers:headers(),redirect:'error',signal:AbortSignal.timeout(4000)}).catch(()=>{});
}
export function checkInputs(tool,args){
    const fields=schema.get(tool);
    assert.ok(fields);
    for(const [key,value] of Object.entries(args)){
        const field=fields[key];
        assert.ok(field,'Undocumented argument '+tool+'.'+key);
        const type=Array.isArray(value)?'array':value===null?'null':typeof value;
        const types=[field.type].flat();
        assert.ok(types.includes(type)||types.includes('integer')&&Number.isInteger(value),'Argument type mismatch '+tool+'.'+key+' '+type);
        if(field.enum)assert.ok(field.enum.includes(value),'Enum mismatch '+tool+'.'+key);
    }
}
export async function call(tool,action,args={}){
    assert.ok(sid);
    const result=await rpc('tools/call',{name:'cocos_'+tool,arguments:{...args,action,expectedProject:root}});
    const body=JSON.parse(result.content[0].text);
    assert.equal(body.project,root,'Unexpected active project');
    if (result.content[1]) body.image=result.content[1];
    return body;
}
export async function connect(){
    const init=await rpc('initialize',{protocolVersion:'2025-03-26',capabilities:{},clientInfo:{name:'creator-fixture',version:'1.0'}});
    assert.equal(init.serverInfo.name,'cocos2x-mcp-server');
    assert.ok(init.instructions.split('\n')[0].endsWith(': '+root));
    await rpc('notifications/initialized',{},true);
    const p=await call('editor','project_info');
    assert.equal(p.data.path,root);
    const {tools}=await rpc('tools/list');
    for(const t of tools)schema.set(t.name.slice(6),t.inputSchema.properties);
    const actions=tools.flatMap(t=>t.inputSchema.properties.action.enum.map(a=>t.name.slice(6)+'.'+a));
    assert.equal(tools.length,16);
    assert.equal(new Set(actions).size,138);
    return actions;
}
