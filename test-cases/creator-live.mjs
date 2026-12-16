// Run only against the dedicated Dashboard fixture. No browser/client setup or global editor preferences.
import assert from 'node:assert/strict';
import {existsSync,readFileSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {setTimeout as wait} from 'node:timers/promises';
import {call,checkInputs,connect,disconnect,read,root} from './creator-session.mjs';
const stamp='QA'+Date.now().toString(36);
const dir='db://assets/', home=dir+'Scene/helloworld.fire', parent='Canvas/'+stamp;
const path=file=>join(root,'assets',file);
const current=async()=> (await call('scene','get_info')).data?.name;
const ok=assert.ok, eq=assert.equal;
const checked=[], seen=new Set();
async function poll(fn,timeout=5500){
    const until=Date.now()+timeout;
    do {try{if(await fn())return;}catch{}await wait(180);}while(Date.now()<until);
    throw Error('Postcondition did not become true');
}
async function step(key,args={},check,kind='pass'){
    const [tool,action]=key.split('.');
    const row={key,status:kind};
    checked.push(row);seen.add(key);
    let body;
    try{
        body=await call(tool,action,args);
        if(body.success!==true)throw Error(body.error||'Missing success flag');
        if(body.data?.errors?.length)throw Error(JSON.stringify(body.data.errors).slice(0,240));
        if(body.data?.failed>0)throw Error('Some batch operations failed');
        if(check)await check(body.data,body);
        checkInputs(tool,{...args,action});
    }catch(e){
        row.status='fail';row.reason=e.message.replaceAll(root,'<QA>').slice(0,200);
        console.error('FAIL',key,row.reason);
    }
    if(process.env.QA_VERBOSE==='1'||row.status==='fail')console.log(key,JSON.stringify(body?.data??body?.message??'',(k,v)=>k==='pngBase64'?'(png)':v).replaceAll(root,'<QA>').slice(0,280));
    return body?.data;
}
async function denied(key,args){
    const [tool,action]=key.split('.');
    const response=await call(tool,action,args);
    eq(response.success,false,'Should reject '+key);
    checked.push({key,status:'rejected-as-expected'});
}
const info=async node=>(await call('node','info',{node})).data;
const has=async(node,type)=>ok((await info(node))?.components.some(c=>c.type===type),'Expected '+type);
const selected=new Set(process.argv.slice(2));
const run=name=>!selected.size||selected.has(name);
async function diagnostics(catalogue){
    await step('editor.project_info',{},d=>eq(d.path,root));
    await step('editor.project_settings',{},d=>eq(d['design-resolution-width'],960));
    await step('editor.editor_info',{},d=>eq(d.editorVersion,'2.4.13'));
    for(const id of catalogue.filter(t=>t.startsWith('knowledge.'))){
        await step(id,id.endsWith('properties')?{query:'cc.Label'}:id.endsWith('guide')?{query:'node.create'}:{},d=>ok(d&&Object.keys(d).length));
    }
    await step('editor.console_logs',{},d=>ok(d.logs.some(l=>l.includes('cocos_editor.editor_info'))));
    await step('editor.console_clear');
    await step('editor.mcp_log_read',{},d=>eq(d.logs.length,0));
    await step('editor.mcp_log_clear');
    await step('scene.get_info',{},d=>eq(d.name,'helloworld'));
    await step('scene.is_ready',{},d=>eq(d.ready,true));
    await step('scene.hierarchy',{includeComponents:true},d=>ok(d.some(n=>n.name==='Canvas'&&n.components.some(c=>c.type==='cc.Canvas'))));
    await step('scene.list',{},d=>ok(d.scenes.some(s=>s.path===home),'Missing the open .fire scene'));
}
async function assets(){
    const url=dir+stamp+'.txt',next=dir+stamp+'2.txt',moved=dir+stamp+'3.txt';
    const file=path(stamp+'.txt'),movedFile=path(stamp+'3.txt');
    const texture=dir+'Texture/HelloWorld.png';
    const meta=JSON.parse(read('assets/Texture/HelloWorld.png.meta'));
    const uuid=meta.uuid;
    await step('asset.search',{},d=>ok(d.assets.some(a=>a.url===home)));
    await step('asset.find_by_name',{name:'HelloWorld'},d=>ok(d.assets.some(a=>a.url===texture)));
    await step('asset.query_info',{url:texture},d=>eq(d.uuid,uuid));
    await step('asset.query_path',{url:texture},d=>eq(d.path,path('Texture/HelloWorld.png')));
    await step('asset.query_url',{uuid},d=>eq(d.url,texture));
    await step('asset.query_uuid',{url:texture},d=>eq(d.uuid,uuid));
    await step('asset.create',{url,content:'Alpha'},()=>eq(readFileSync(file,'utf8'),'Alpha'));
    await denied('asset.create',{url,content:'Rejected',overwrite:'false'});
    eq(readFileSync(file,'utf8'),'Alpha');
    await step('asset.create',{url,content:'Replaced',overwrite:true},()=>eq(readFileSync(file,'utf8'),'Replaced'));
    await step('asset.save',{url,content:'Beta'},()=>eq(readFileSync(file,'utf8'),'Beta'));
    await step('asset.copy',{source:url,target:next},()=>eq(readFileSync(path(stamp+'2.txt'),'utf8'),'Beta'));
    await denied('asset.copy',{source:url,target:next});
    await denied('asset.move',{source:url,target:next});
    await denied('asset.save',{url:dir+stamp+'.fire',content:'invalid'});
    await denied('asset.import',{sourcePath:join(root,'.is-mcp-test'),targetFolder:'db://assets'});
    eq(readFileSync(file,'utf8'),'Beta');
    await step('asset.move',{source:next,target:moved},()=>eq(readFileSync(movedFile,'utf8'),'Beta'));
    await step('asset.reimport',{url});
    await step('asset.delete',{url},()=>poll(()=>!existsSync(file)));
    const targetFolder=dir+stamp+'Import';
    await step('asset.import_folder',{sourcePath:join(root,'import/many'),targetFolder},d=>{eq(d.filesCopied,2);eq(readFileSync(path(stamp+'Import/a.txt'),'utf8'),'A')});
    await denied('asset.import_folder',{sourcePath:join(root,'import/many'),targetFolder});
    eq(readFileSync(path(stamp+'Import/b.txt'),'utf8'),'B');
    await step('asset.import',{sourcePath:join(root,'import/one.txt'),targetFolder},()=>eq(readFileSync(path(stamp+'Import/one.txt'),'utf8'),'isolated text'));
    await step('asset.refresh',{folder:targetFolder});
    const image=dir+stamp+'.png';
    await step('asset.copy',{source:texture,target:image},()=>ok(readFileSync(path(stamp+'.png')).equals(readFileSync(path('Texture/HelloWorld.png'))),'Binary bytes differ'));
    const metadata=()=>JSON.parse(read('assets/'+stamp+'.png.meta'));
    await step('asset.set_image_import_type',{url:image,importType:'raw'},()=>eq(metadata().type,'raw'));
    await step('asset.set_image_sprite_frame',{url:image},()=>eq(metadata().type,'sprite'));
    await step('asset.set_sprite_border',{url:image,top:3,left:4,right:5,bottom:2},()=>eq(Object.values(metadata().subMetas)[0].borderLeft,4));
}
async function nodes(){
    const node=parent+'/Leaf',componentType='cc.Label';
    await step('node.create',{parent,name:'Leaf',size:{width:192,height:74}},d=>eq(d.path,node));
    await step('node.find',{node},d=>eq(d.path,node));
    await step('node.list',{},d=>ok(d.some(n=>n.path===node)));
    await step('node.tree',{node:parent},d=>ok(d.children.some(n=>n.path===node)));
    await step('node.modify',{node,position:{x:-8,y:36},opacity:184},d=>eq(d.position.y,36));
    await step('node.info',{node},d=>{eq(d.size.width,192);eq(d.opacity,184)});
    const copy=await step('node.duplicate',{node},d=>ok(d.uuid));
    await step('node.move',{node:copy?.uuid,targetParent:'Canvas'},d=>eq(d.path,'Canvas/Leaf'));
    await step('node.delete',{node:copy?.uuid},()=>poll(async()=>!(await info(copy.uuid))));
    await step('component.add',{node,componentType},()=>has(node,componentType));
    await step('component.list',{node},d=>ok(d.some(c=>c.type===componentType)));
    await step('component.set_property',{node,componentType,property:'string',value:'MCP live'},async()=>eq((await call('label','info',{node})).data.text,'MCP live'));
    await step('component.info',{node,componentType},d=>ok(JSON.stringify(d).includes('MCP live')));
    await denied('component.set_property',{node,componentType,property:'missingSetting',value:1});
    await step('component.remove',{node,componentType},()=>poll(async()=>!(await info(node)).components.some(c=>c.type===componentType)));
    await step('component.add',{node:parent,componentType:'AuditClick'},()=>has(parent,'AuditClick'));
}
async function composites(){
    const types={button:'cc.Button',label:'cc.Label',image:'cc.Sprite',toggle:'cc.Toggle',slider:'cc.Slider',progressbar:'cc.ProgressBar',editbox:'cc.EditBox',scrollview:'cc.ScrollView',pageview:'cc.PageView',richtext:'cc.RichText',layout:'cc.Layout',mask:'cc.Mask',graphics:'cc.Graphics',togglecontainer:'cc.ToggleContainer',spine:'sp.Skeleton'};
    const skeletonData=JSON.parse(read('assets/SpineDemo/spineboy.json.meta')).uuid;
    const spriteFrame=Object.values(JSON.parse(read('assets/Texture/HelloWorld.png.meta')).subMetas)[0].uuid;
    for(const [name,type] of Object.entries(types)){
        const args={parent,name};
        if(name==='spine')args.skeletonData=skeletonData;
        if(name==='image')args.spriteFrame=spriteFrame;
        await step('composite.create_'+name,args,async(d,b)=>{
            await has(parent+'/'+name,type);
            if(b.message?.includes('warnings:'))throw Error(b.message);
            if(name==='image')ok(JSON.stringify((await call('component','info',{node:parent+'/image',componentType:type})).data).includes(spriteFrame),'SpriteFrame not bound');
        });
    }
    await step('composite.setup_widget',{node:parent+'/image',align:'center'},()=>has(parent+'/image','cc.Widget'));
    await step('composite.batch',{parent,count:2,namePrefix:'Item'},async()=>ok((await call('node','tree',{node:parent})).data.children.filter(c=>c.name.startsWith('Item')).length===2));
    for(const name of ['button','label','image','toggle','slider','progressbar','editbox']){
        const items=[1,2].map(i=>({name:name+i,text:'Item '+i,position:{x:i*40,y:0}}));
        if(name==='image')items[0].spriteFrame=spriteFrame;
        await step('composite.batch_create_'+name,{parent,items},async d=>{
            if(name==='image')ok(JSON.stringify((await call('component','info',{node:parent+'/image1',componentType:types.image})).data).includes(spriteFrame));
            eq(d.total,2);for(const item of items)await has(parent+'/'+item.name,types[name]);
        });
    }
    const event={node:parent+'/button',targetNode:parent,componentName:'AuditClick',handlerName:'onAuditClick',customEventData:'qa'};
    await step('component.click_event',event);
    await step('component.batch_click_event',{events:[1,2].map(i=>({...event,node:event.node+i}))},d=>ok(!JSON.stringify(d).includes('"success":false')));
    for(const op of ['layout','references','hierarchy'])await step('validate.'+op,{rootNode:parent},d=>ok(d));
    await step('builder.build',{parent,tree:{name:'Panel',children:[{type:'label',name:'Caption',text:'Hello'}]}},async d=>{eq(d.totalCreated,2);await has(parent+'/Panel/Caption','cc.Label')});
    await step('template.list',{},d=>eq(d.templates.length,4));
    for(const template of ['dialog','scroll_list','nav_bar','settings_page'])await step('template.apply',{parent,template,name:'T'+template},async d=>{ok(d.totalCreated>1);ok(await info(parent+'/T'+template))});
}
async function textAndSpine(){
    const node=parent+'/label',label=async()=> (await call('label','info',{node})).data;
    await step('label.list',{},d=>ok(d.labels.some(l=>l.name==='label')));
    await step('label.set_text',{node,text:'测试✦QA'},async()=>eq((await label()).text,'测试✦QA'));
    const font=JSON.parse(read('assets/AuditFont.ttf.meta')).uuid;
    await step('label.set_font',{node,font},async()=>eq((await label()).font,font));
    await step('label.set_font',{node,useSystemFont:true,fontFamily:'Arial'},async()=>eq((await label()).fontFamily,'Arial'));
    await step('label.set_style',{node,fontSize:37,lineHeight:41,horizontalAlign:'CENTER'},async()=>eq((await label()).fontSize,37));
    await step('label.info',{node},d=>eq(d.lineHeight,41));
    await step('label.set_outline',{node,width:2,enabled:true},()=>has(node,'cc.LabelOutline'));
    await step('label.set_shadow',{node,enabled:true,blur:2,offset:{x:1,y:2}},()=>has(node,'cc.LabelShadow'));
    await step('label.batch_set_font',{font,filter:'label'},async()=>eq((await label()).font,font));
    await step('label.batch_set_font',{useSystemFont:true,fontFamily:'Helvetica',filter:'label'},async()=>eq((await label()).fontFamily,'Helvetica'));
    await step('label.batch_set_style',{fontSize:23,filter:'label'},async()=>eq((await label()).fontSize,23));
    const s={node:parent+'/spine'};
    await step('spine.list_animations',s,d=>ok(d.animations.includes('idle')));
    await step('spine.list_skins',s,d=>ok(d.skins.includes('default')));
    await step('spine.set_animation',{...s,animation:'idle'});
    await step('spine.set_skin',{...s,skin:'default'});
    await step('spine.set_property',{...s,property:'timeScale',value:0.75});
    await step('spine.info',s,d=>{eq(d.defaultAnimation,'idle');eq(d.defaultSkin,'default');eq(d.timeScale,0.75)});
}
async function execute(){
    const catalogue=await connect();
    console.log('Real Creator QA',stamp,'loaded',catalogue.length,'actions');
    if(await current()!=='helloworld'){
        await step('scene.open',{scenePath:home});
        await poll(async()=>await current()==='helloworld');
    }
    if(run('read'))await diagnostics(catalogue);
    if(run('assets'))await assets();
    if(['ui','anim','prefab','view','scenes'].some(run)){
        await step('node.create',{name:stamp,parent:'Canvas',size:{width:700,height:440}},d=>eq(d.path,parent));
        ok(await info(parent));
    }
    if(run('ui')){await nodes();await composites();await textAndSpine()}
    if(run('anim'))await animations();
    if(run('view'))await views();
    if(run('prefab'))await prefabs();
    if(run('scenes'))await scenes();
    if(run('preview'))await preview();
    const missing=catalogue.filter(k=>!seen.has(k));
    if(!selected.size){
        assert.deepEqual(missing,[]);
        const passed=new Set(checked.filter(c=>c.status==='pass').map(c=>c.key));
        assert.deepEqual(catalogue.filter(k=>!passed.has(k)),[]);
    }
}
try {await execute()} finally {
    await disconnect();
    const failures=checked.filter(c=>c.status==='fail');
    writeFileSync('.work/live-'+stamp+'.json',JSON.stringify(checked,null,2));
    console.log('Calls',checked.length,'unique actions',seen.size,'failed calls',failures.length,failures.map(f=>f.key).join(', '));
    if(failures.length)process.exitCode=1;
}
async function animations(){
    const clipName=stamp+'Fade', url=dir+clipName+'.anim', node=parent;
    const clip=()=>JSON.parse(read('assets/'+clipName+'.anim'));
    const created=await step('animation.create_clip',{url,clipName},d=>{ok(d.uuid);eq(clip()._name,clipName)});
    const clipUuid=created?.uuid;
    await step('animation.change_sample',{clipUuid,sample:24},()=>eq(clip().sample,24));
    await step('animation.change_speed',{clipUuid,speed:1.5},()=>eq(clip().speed,1.5));
    await step('animation.change_wrap_mode',{clipUuid,wrapMode:2},()=>eq(clip().wrapMode,2));
    await denied('animation.create_clip',{url,clipName});
    await step('animation.batch_file',{clipUuid,data:{tracks:[{propKey:'x',keyframes:[{frame:0,value:0},{frame:48,value:5}]}]}},()=>{
        eq(clip()._duration,2);eq(clip().curveData.props.x[1].value,5);
    });
    await step('animation.preset_list',{},d=>ok(JSON.stringify(d).includes('sprite_fade_in')));
    const texture=dir+'Texture/HelloWorld.png';
    const frame=Object.values(JSON.parse(read('assets/Texture/HelloWorld.png.meta')).subMetas)[0].uuid;
    await step('animation.preset',{clipUuid,preset:'sprite_sequence',images:[texture,texture],sample:24},()=>{
        const frames=clip().curveData.comps['cc.Sprite'].spriteFrame;
        eq(frames[0].value.__uuid__,frame);eq(frames[1].value.__uuid__,frame);
    });
    await step('animation.preset',{clipUuid,preset:'sprite_fade_in',duration:54},()=>eq(clip().curveData.props.opacity[1].value,255));
    await wait(850);
    await step('component.add',{node,componentType:'cc.Animation'});
    await step('component.set_property',{node,componentType:'cc.Animation',property:'defaultClip',value:clipUuid});
    await step('animation.query_clips',{node},d=>ok(d.clips.some(c=>c.uuid===clipUuid)));
    await step('animation.query_clip_info',{node,clipName},d=>{eq(d.uuid,clipUuid);eq(d.curveData.props.opacity[1].value,255)});
    await step('animation.play',{node,clipName});
    await step('animation.query_state',{node},d=>eq(d.currentClip,clipName));
    for(const action of ['pause','resume','stop']) {
        await step('animation.'+action,{node},async()=>{
            const state=(await call('animation','query_state',{node})).data;
            eq(state.paused,action==='pause');eq(state.playing,action==='resume');
        });
    }
}
async function views(){
    await step('view.status',{},d=>ok(d.mode));
    for(const tool of ['rotation','scale','rect','position']){
        await step('view.gizmo_tool',{tool},d=>eq(d.tool,tool));
        await step('view.gizmo_tool_query',{},d=>eq(d.tool,tool));
    }
    await denied('view.camera_focus',{nodes:[stamp+'-missing']});
    await step('view.camera_focus',{nodes:[parent]},async d=>{ok(d.focusedNodes.includes((await info(parent)).uuid));ok(d.scale>0)});
    await step('view.camera_reset',{},async d=>ok(d.focusedNodes.includes((await info('Canvas')).uuid)));
    await step('capture.scene_snapshot',{maxDepth:2},d=>ok(JSON.stringify(d).includes('Canvas')));
    await step('capture.node_snapshot',{node:parent},d=>ok(JSON.stringify(d).includes(stamp)));
    for(const mode of ['content','window'])await step('capture.screenshot',{mode,width:480,height:320,maxWidth:580,delay:150},(d,b)=>{
        const png=readFileSync(d.path);
        ok(d.path.startsWith(join(root,'temp')+'/'));
        eq(png.subarray(0,8).toString('hex'),'89504e470d0a1a0a');
        eq(b.image?.data,png.toString('base64'));ok(png.length>500);
        if(mode==='content'){eq(d.width,480);eq(d.height,320);ok(d.opaquePixels>0);ok(d.colorCount>1)}
    });
}
async function prefabs(){
    const name=stamp+'Piece', prefabPath=dir+name+'.prefab', file=path(name+'.prefab');
    await step('node.create',{parent,name,size:{width:40,height:50}});
    await step('prefab.create',{node:parent+'/'+name,prefabPath},()=>ok(existsSync(file)));
    const original=readFileSync(file);
    await denied('prefab.create',{node:parent+'/'+name,prefabPath});
    ok(original.equals(readFileSync(file)));
    await wait(750);
    await step('prefab.list',{},d=>ok(d.prefabs.some(p=>p.path===prefabPath),'Missing .prefab'));
    await step('prefab.info',{prefabPath},d=>ok(JSON.stringify(d).includes(name)));
    await step('prefab.validate',{prefabPath},d=>eq(d.valid,true));
    const instance=await step('prefab.instantiate',{prefabPath,parent:'Canvas'},async d=>ok(await info(d.uuid)));
    const node=instance?.uuid;
    if(node)await step('node.modify',{node,size:{width:133,height:54}});
    await step('prefab.apply',{node},d=>{eq(d.verified,true);ok(readFileSync(file,'utf8').includes('133'))});
    if(node)await step('node.modify',{node,size:{width:172,height:54}});
    await step('prefab.revert',{node},()=>poll(async()=> (await info(node))?.size.width===133,2000));
    await step('prefab.unlink',{node});
    await step('scene.save');
    await wait(1350);
    const edit=await step('prefab.edit_enter',{prefabPath},d=>eq(d.status,'editing'));
    if(edit?.prefabRoot?.uuid)await step('node.create',{parent:edit.prefabRoot.uuid,name:'QAEdited'});
    await step('prefab.edit_save',{prefabPath},()=>poll(()=>readFileSync(file,'utf8').includes('QAEdited')));
    await step('prefab.edit_exit',{prefabPath},()=>poll(async()=>await current()==='helloworld'));
    const probe=await step('prefab.edit_test',{prefabPath,parent},async d=>ok((await info(d.uuid)).children.length));
    if(probe?.uuid)await step('node.delete',{node:probe.uuid});
    await step('prefab.delete',{prefabPath},()=>poll(()=>!existsSync(file)));
}
async function scenes(){
    const name=stamp+'Scene';
    await step('scene.save',{},()=>poll(()=>read('assets/Scene/helloworld.fire').includes(stamp)));
    if(run('ui'))ok((read('assets/Scene/helloworld.fire').match(/onAuditClick/g)||[]).length>=3);
    const created=await step('scene.create',{name},async d=>{ok(d.uuid);await poll(async()=>await current()===name,9000)});
    if(run('view')){
        await step('capture.screenshot',{scenePath:home,width:480,height:320},async(d,b)=>{
            eq(await current(),'helloworld');
            eq(b.image.data,readFileSync(d.path).toString('base64'));
            ok(await info(parent));
        });
        await step('scene.open',{scenePath:created.path},async d=>{ok(d.ready);eq(await current(),name)});
    }
    await step('scene.open',{scenePath:home},async d=>{ok(d.ready);await poll(async()=>await current()==='helloworld');ok(await info(parent))});
}
async function preview(){
    const result=await step('editor.run',{},async d=>{
        eq(d.platform,'window');eq(d.visible,true);
        ok(/^http:\/\/localhost:\d+\/$/.test(d.url));
        const res=await fetch(d.url,{signal:AbortSignal.timeout(5000),redirect:'error'});
        ok(res.ok);ok((await res.text()).toLowerCase().includes('cocos'));
    });
    await wait(800);
    await step('editor.refresh_preview',{},d=>{eq(d.port,result.port);eq(d.reloaded,true)});
    await step('editor.stop',{},d=>eq(d.closed,true));
}
