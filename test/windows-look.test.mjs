import test from 'node:test';
import assert from 'node:assert/strict';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {mkdtemp,rm,mkdir,readFile,writeFile,readdir} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {tmpdir} from 'node:os';
import {taskbarAppearance,windowsAppearance} from '../tools/windows-look.mjs';
import {panelAction} from '../server/wallpaper.mjs';
import {controlReply,controlSession} from '../tools/home-windows.mjs';
import {PassThrough} from 'node:stream';
import {EventEmitter,once} from 'node:events';
const run=promisify(execFile);
const names=['desktop','visible_window','maximized_window','start_opened','search_opened','task_view_opened','battery_saver'].map(v=>v+'_appearance');
async function fixture(t){
  const base=await mkdtemp(join(tmpdir(),'gh-look-'));
  t.after(()=>rm(base,{recursive:true,force:true,maxRetries:6}));
  const directory=join(base,'.private');
  const folder=join(base,'Packages','28017CharlesMilette.TranslucentTB_v826wp6bftszj','RoamingState');
  await mkdir(folder,{recursive:true});await mkdir(directory);
  const file=join(folder,'settings.json');
  const doc={};
  for(const key of names)doc[key]={enabled:key!=='visible_window_appearance',accent:key==='start_opened_appearance'?'blur':'clear',
    color:'#00000000',show_peek:true,show_line:false,blur_radius:9,rules:{window_class:{},process_name:{},window_title:{}}};
  doc.ignored_windows={window_class:{unrelated:'no changes'}};
  const header='\uFEFF// Example settings\r\n';
  const original=header+JSON.stringify(doc,null,2).replaceAll('\n','\r\n');
  await writeFile(file,original);
  return {base,folder,directory,file,doc,header,original,tb:taskbarAppearance(directory,base)};
}
test('Windows Start settings use a separate throwaway registry key', {skip:process.platform!=='win32'},async t=>{
  const {base}=await fixture(t);
  const out=join(base,'.runtime','Controls');
  await mkdir(out,{recursive:true});
  const compiler=join(process.env.SystemRoot,'Microsoft.NET/Framework64/v4.0.30319/csc.exe');
  const exe=join(out,'test.exe'),opts={windowsHide:true,timeout:25000};
  await run(compiler,['/nologo','/platform:x64','/target:exe','/reference:System.Web.Extensions.dll','/main:WindowsSectionsTest','/out:'+exe,
    resolve('tools/HomeSettings.cs'),resolve('test/WindowsSections.cs')],opts);
  assert.match((await run(exe,[],opts)).stdout,/fixture passed/);
});
test('clear covers Start, search, maximized, task view and fallback, without disturbing any other option',async t=>{
  const {file,tb,original,folder}=await fixture(t);
  assert.deepEqual(await tb.read(),{finish:'custom',canRestore:false});
  await tb.set('clear');
  assert.deepEqual(await tb.read(),{finish:'clear',canRestore:true});
  assert.equal(await readFile(file,'utf8'),original.replace('"blur"','"clear"'));
  assert.equal(await tb.set('clear'),null);
  await tb.set('normal');
  assert.equal((await tb.read()).finish,'normal');
  await tb.set('minimal');
  assert.equal((await tb.read()).finish,'clear');
  await tb.set('revert');
  assert.equal(await readFile(file,'utf8'),original);
  assert.deepEqual(await readdir(folder),['settings.json']);
});
test('custom window rules, partial settings and malformed backups are left alone',async t=>{
  const {directory,file,doc,tb,original}=await fixture(t);
  for(const bad of [{...doc,disable_saving:true},{...doc,desktop_appearance:null},
    {...doc,visible_window_appearance:{...doc.visible_window_appearance,rules:{process_name:{sample:'blur'}}}}]){
    const raw=JSON.stringify(bad);
    await writeFile(file,raw);
    assert.equal((await tb.read()).finish,null);
    await assert.rejects(tb.set('minimal'));
    assert.equal(await readFile(file,'utf8'),raw);
  }
  await writeFile(file,original);
  await writeFile(join(directory,'windows-taskbar-v1.json'),'{"version":2}');
  await assert.rejects(tb.set('normal'));
  assert.equal(await readFile(file,'utf8'),original);
});
test('only the local panel accepts Windows choices and a failed preset rolls back the changed profile',async t=>{
  const {file,directory,tb,original}=await fixture(t);
  const calls=[];
  const appearance=windowsAppearance(directory,async op=>{
    calls.push(op);
    if(op==='section-minimal')throw Error('simulated write failure');
    return {available:true,all:false,pins:true,size:1,recent:false,running:true};
  },tb);
  const send=data=>panelAction(data,null,null,appearance);
  await assert.rejects(send({op:'windows',name:'minimal'}));
  assert.equal(await readFile(file,'utf8'),original);
  for(const bad of [{op:'windows',name:'clear',value:true},{op:'windows',name:'open'},{op:'windows',name:'reset'},
    {op:'windows',name:'../file'},{op:'windows',name:null},{op:'windows',name:'minimal',path:'/tmp'}])await assert.rejects(send(bad));
  assert.deepEqual(calls,['section-minimal']);
  const read=await send({op:'windows',name:'view'});
  assert.equal(read.finish,'custom');
  assert.equal(read.size,1);
  const result=await Promise.all(['normal','clear','revert'].map(name=>send({op:'windows',name})));
  assert.deepEqual(result.map(r=>r.finish),['normal','clear','custom']);
  assert.equal(await readFile(file,'utf8'),original);
});
test('without a recognized utility Start still works and taskbar settings stay unavailable',async t=>{
  const {directory,base}=await fixture(t);
  const tb=taskbarAppearance(directory,join(base,'uninstalled'));
  const read=windowsAppearance(directory,async op=>({available:true,pins:true,all:false,size:1,recent:false,changed:op==='section-minimal'}),tb);
  assert.equal((await read('minimal')).changed,true);
  assert.equal((await read('view')).finish,null);
  await assert.rejects(read('clear'));
  assert.deepEqual(await readdir(directory),[]);
});
test('standalone settings reply only through a private pipe, with no display, media or activity messages',async()=>{
  let count=0;
  const options=async data=>{count++;return {bar:true,dock:false,hideMissing:false};};
  const appearance=async name=>{count++;assert.equal(name,'view');return {available:true};};
  const encode=data=>JSON.stringify({kind:'panel',json:JSON.stringify({seq:17,data})});
  for(const bad of ['{','null','x'.repeat(1025),JSON.stringify({kind:'start'}),JSON.stringify({kind:'panel',json:'{}'})])
    assert.equal(await controlReply(bad,options,appearance),undefined);
  for(const bad of [{op:'background',side:'wide'},{op:'change',name:'all',value:true},{op:'library'},{op:'play'},
    {op:'windows',name:'view',args:'invalid'},{op:'options',name:'all'}]){
    const cmd=await controlReply(encode(bad),options,appearance);
    assert.deepEqual(JSON.parse(cmd.json),{seq:17,error:true});
  }
  assert.equal(count,0);
  const child=new EventEmitter();
  child.stdout=new PassThrough();child.stdin=new PassThrough();
  const intro=once(child.stdin,'data'),finished=controlSession(child,options,appearance);
  assert.deepEqual(JSON.parse((await intro)[0]),{cmd:'windows'});
  child.stdout.write(JSON.stringify({kind:'ready'})+'\n');
  const out=once(child.stdin,'data');
  child.stdout.write(encode({op:'windows',name:'view'})+'\n');
  const reply=JSON.parse((await out)[0]);
  assert.equal(reply.cmd,'panel');assert.equal(reply.i,0);
  assert.deepEqual(JSON.parse(reply.json),{seq:17,result:{available:true}});
  const output=once(child.stdin,'data');
  child.stdout.write(encode({op:'options'})+'\n');
  assert.equal(JSON.parse(JSON.parse((await output)[0]).json).result.bar,true);
  child.stdout.end();child.emit('close',0);assert.equal(await finished,0);assert.equal(count,2);
});
test('an administrator cancellation leaves every taskbar profile unchanged',async t=>{
  const {directory,file,original,tb}=await fixture(t);
  const apply=windowsAppearance(directory,async op=>{assert.equal(op,'section-minimal-rule');throw Error('Cancelled');},tb);
  await assert.rejects(apply('minimal-rule'),/Cancelled/);
  assert.equal(await readFile(file,'utf8'),original);
});

test('tray preference can be added to an older profile, rolled back and shown again',async t=>{
  const {tb,file,original,header}=await fixture(t);
  assert.equal(await tb.iconHidden(),false);
  const undo=await tb.setIcon(true);
  assert.equal(await tb.iconHidden(),true);
  assert.ok((await readFile(file,'utf8')).startsWith(header));
  await undo();
  assert.equal(await readFile(file,'utf8'),original);
  await tb.setIcon(true);
  await tb.set('minimal');
  await tb.set('revert');
  assert.equal(await tb.iconHidden(),true);
  await tb.setIcon(false);
  assert.equal(await tb.iconHidden(),false);
});

test('the signed companion preset is opt-in, scoped to two styles and preserves search',async t=>{
  const {desktopStyles}=await import('../tools/desktop-styles.mjs');
  const {directory,tb}=await fixture(t),path=join(directory,'windows-styles-v1.json');
  const mod=(id,version,include)=>({id,version,enabled:false,author:'m417z',
    config:{include,includeCustom:[],excludeCustom:[],userScope:'none'}});
  const mods=[mod('start-menu-size','1.2',['StartMenuExperienceHost.exe','explorer.exe','ShellHost.exe']),
    mod('windows-11-file-explorer-styler','1.7.2',['explorer.exe'])];
  const app={hideTrayIcon:false,engine:{injectIntoGames:false,injectIntoCriticalProcesses:false,injectIntoIncompatiblePrograms:false}};
  const size={width:'0',height:'0',searchHeight:'0',searchWidth:'0'},glass={theme:'',backgroundTranslucentEffect:'',backgroundTranslucentEffectRegion:''};
  let launches=0,access=0,fail=false;
  const styles=desktopStyles(directory,tb,async()=>{
    access++;
    return {launch:async()=>{launches++;},cli:async (op,key,action,id,...args)=>{
      if(op==='app'){
        if(action==='get')return {settings:structuredClone(app)};
        assert.equal(id,'hideTrayIcon');app.hideTrayIcon=args[0]==='true';return;
      }
      assert.equal(op,'mod');
      if(key==='list')return {mods:structuredClone(mods)};
      if(key==='enable'||key==='disable'){mods.find(m=>m.id===action).enabled=key==='enable';return;}
      assert.equal(key,'settings');
      const settings=mods[0].id===id?size:glass;
      if(action==='get')return {settings:{...settings}};
      if(fail&&settings===glass){fail=false;throw Error('staged failure');}
      for(const kv of args){const [k,v]=kv.split('=');settings[k]=v;}
    }};
  });
  assert.equal(await styles.read(false),undefined);await styles.begin(false);assert.equal(access,0);
  await writeFile(path,JSON.stringify({version:1,height:672,frost:true,single:true}));
  await styles.begin(false);assert.equal(launches,0);
  fail=true;await assert.rejects(styles.set('reapply',false));
  assert.equal(size.height,'0');assert.equal(await tb.iconHidden(),false);
  assert.ok(mods.every(m=>!m.enabled));
  await styles.set('reapply',false);
  assert.equal(launches,1);
  assert.equal(size.height,'672');assert.equal(size.searchHeight,'-1');
  assert.equal(glass.backgroundTranslucentEffect,'acrylicblur');assert.equal(app.hideTrayIcon,true);
  assert.equal((await styles.read(true)).blur,true);
  await styles.set('acrylic-folders',true);
  assert.equal((await styles.read(true)).blur,false);
  glass.backgroundTranslucentEffect='default';
  await styles.set('reapply',true);
  assert.equal(glass.backgroundTranslucentEffect,'acrylic');
  await styles.set('frost',true);
  assert.equal(glass.backgroundTranslucentEffect,'acrylicblur');
  assert.equal((await styles.read(true)).needsApply,false);
  await styles.set('fit-six',true);
  size.height='0';assert.equal((await styles.read(true)).needsApply,true);
  await styles.set('reapply',true);assert.equal(size.height,'758');
  await styles.set('styles-off',true);
  assert.ok(mods.every(m=>!m.enabled));
  assert.equal(app.hideTrayIcon,false);assert.equal(await tb.iconHidden(),false);
  app.engine.injectIntoGames=true;
  assert.deepEqual(await styles.read(true),{unavailable:true});
  await assert.rejects(styles.set('fit-five',false));
  await assert.rejects(styles.set('custom-path',false));assert.equal(launches,1);
});
test('single styling engine owns only the two approved taskbar fills, supports undo and leaves the retired utility alone',async t=>{
  const {desktopStyles}=await import('../tools/desktop-styles.mjs');
  const {directory}=await fixture(t),file=join(directory,'windows-styles-v1.json');
  await writeFile(file,JSON.stringify({version:1,height:672,frost:true,single:true,clear:true}));
  const mod=(id,version,include=['explorer.exe'])=>({id,version,enabled:true,author:'m417z',
    config:{include,includeCustom:[],excludeCustom:[],userScope:'none'}});
  const mods=[mod('start-menu-size','1.2',['StartMenuExperienceHost.exe','explorer.exe','ShellHost.exe']),
    mod('windows-11-file-explorer-styler','1.7.2'),mod('windows-11-taskbar-styler','1.11.2')];
  const app={hideTrayIcon:true,engine:{injectIntoGames:false,injectIntoCriticalProcesses:false,injectIntoIncompatiblePrograms:false}};
  const bar={theme:'',clickThroughTaskbar:'0','controlStyles[0].target':'','controlStyles[0].styles[0]':''};
  const groups=[{width:'0',height:'672',searchHeight:'-1',searchWidth:'-1'},
    {theme:'Translucent Explorer11',backgroundTranslucentEffect:'acrylicblur',backgroundTranslucentEffectRegion:''},bar];
  const retired=new Proxy({},{get(){throw Error('Touched retired app');}});
  const styles=desktopStyles(directory,retired,async()=>({cli:async(op,key,action,id,...args)=>{
    if(op==='app'){
      if(action==='get')return {settings:structuredClone(app)};
      assert.equal(id,'hideTrayIcon');app.hideTrayIcon=args[0]==='true';return;
    }
    if(key==='list')return {mods:structuredClone(mods)};
    if(key==='enable'||key==='disable'){mods.find(m=>m.id===action).enabled=key==='enable';return;}
    const settings=groups[mods.findIndex(m=>m.id===id)];
    if(action==='get')return {settings:structuredClone(settings)};
    for(const item of args){
      const first=item.indexOf('=');settings[item.slice(0,first)]=item.slice(first+1);
    }
  }}));
  let cancel=false;
  const appearance=windowsAppearance(directory,async name=>{
    if(cancel&&name==='section-minimal')throw Error('Denied');
    return {styleRunning:true,available:true};
  },retired,styles);
  assert.equal((await appearance('view')).styles.needsApply,true);
  assert.equal((await appearance('reapply')).finish,'clear');
  assert.equal((await appearance('view')).styles.needsApply,false);
  assert.equal(bar['controlStyles[0].styles[0]'],'Fill=Transparent');
  assert.match(bar['controlStyles[0].target'],/Rectangle#BackgroundFill$/);
  assert.match(bar['controlStyles[1].target'],/Rectangle#BackgroundStroke$/);
  assert.equal(bar['controlStyles[1].styles[0]'],'Fill=Transparent');
  assert.equal((await appearance('normal')).finish,'normal');
  cancel=true;await assert.rejects(appearance('minimal'));
  assert.equal(mods[2].enabled,false);
  assert.equal(JSON.parse(await readFile(file,'utf8')).clear,false);
  cancel=false;
  assert.equal((await appearance('reapply')).finish,'normal');
  assert.equal((await appearance('clear')).finish,'clear');
  assert.ok((await appearance('view')).integrated);
  await appearance('styles-off');assert.ok(mods.every(m=>!m.enabled));assert.equal(app.hideTrayIcon,false);
  bar.theme='other';
  assert.equal((await appearance('view')).styles.unavailable,true);
  await assert.rejects(appearance('clear'));assert.ok(mods.every(m=>!m.enabled));
  bar.theme='';mods[2].config.include=['other.exe'];
  await assert.rejects(appearance('clear'));
  mods[2].config.include=['explorer.exe'];bar.clickThroughTaskbar='1';
  await assert.rejects(appearance('clear'));
  bar.clickThroughTaskbar='0';mods.pop();
  await assert.rejects(appearance('normal'));
});
