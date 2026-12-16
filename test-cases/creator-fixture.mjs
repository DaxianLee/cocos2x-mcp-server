// Build a disposable game with the bundled Creator 2.4.13 examples. Never use a real project.
import {cpSync,existsSync,mkdirSync,readFileSync,writeFileSync,realpathSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {randomUUID} from 'node:crypto';
import {unzipSync} from 'fflate';
import assert from 'node:assert/strict';
const {name,version}=JSON.parse(readFileSync('package.json'));
const os={darwin:'macos',win32:'windows',linux:'linux'}[process.platform];
const archive=unzipSync(readFileSync('releases/'+name+'-'+version+'-'+os+'.zip'));
const templates=process.env.CREATOR_TEMPLATES||'/Applications/Cocos/Creator/2.4.13/CocosCreator.app/Contents/Resources/templates';
const fixture=resolve('.work/vberAI-2x-QA');
const base=join(templates,'hello-world');
assert.ok(existsSync(join(base,'assets/Scene/helloworld.fire')));
assert.ok(!existsSync(fixture),'Move or remove the earlier disposable fixture first');
mkdirSync('.work',{recursive:true});
assert.equal(realpathSync('.work'),resolve('.work'));
mkdirSync(fixture);
const write=(file,body)=>{const path=join(fixture,file);mkdirSync(join(path,'..'),{recursive:true});writeFileSync(path,body,{flag:'wx'})};
const json=(file,data)=>write(file,JSON.stringify(data,null,2));
json('project.json',{engine:'cocos2d-html5',packages:'packages',version:'2.4.13',id:randomUUID(),name:'vberAI-2x-QA'});
write('.is-mcp-test','isolated creator fixture v1');
for(const file of ['assets','settings/project.json'])cpSync(join(base,file),join(fixture,file),{recursive:true});
cpSync(join(templates,'example-cases/assets/resources/spineboy'),join(fixture,'assets/SpineDemo'),{recursive:true});
cpSync(join(templates,'example-cases/assets/resources/font/Fontin-SmallCaps.ttf'),join(fixture,'assets/AuditFont.ttf'));
json('settings/mcp-server.json',{port:48371,maxConnections:5,autoStart:true,allowLanAccess:false});
write('import/one.txt','isolated text');
write('import/many/a.txt','A');
write('import/many/b.txt','B');
write('assets/Script/AuditClick.js','cc.Class({extends:cc.Component,onAuditClick:function(){this.node.opacity=192;}});\n');
for(const [file,data] of Object.entries(archive)){
    if(!file.startsWith(name+'/')) continue;
    assert.ok(!file.includes('..')&&!file.includes('\\'));
    write('packages/'+file,data);
}
console.log(fixture);
