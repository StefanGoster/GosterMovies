// Optional local styling. Only the desktop settings pipe can make a change.
// The portable install is provisioned separately. No downloads, system service,
// command line text, install paths or mod IDs are taken from the WebView.
import {execFile,spawn} from 'node:child_process';
import {createHash,randomUUID} from 'node:crypto';
import {join,isAbsolute} from 'node:path';
import {lstat,readFile,writeFile,rename,unlink} from 'node:fs/promises';
import {promisify} from 'node:util';
import {isDeepStrictEqual as same} from 'node:util';

const run=promisify(execFile),start='start-menu-size',folder='windows-11-file-explorer-styler';
const bar='windows-11-taskbar-styler';
const background='Taskbar.TaskbarFrame > Grid#RootGrid > Taskbar.TaskbarBackground > Grid > Rectangle#Background';
const transparent={
  'controlStyles[0].target':background+'Fill','controlStyles[0].styles[0]':'Fill=Transparent',
  'controlStyles[1].target':background+'Stroke','controlStyles[1].styles[0]':'Fill=Transparent'
};
const build={
  'windhawk.exe':'18cb23551ed9960e2c948eafcd28f336bba2f788736c8b9c8a40c785a44fec7b',
  'windhawk-cli.exe':'a9b2450f77d1a26c7583893d17bbab5da30bff8f02e8c9c4825911816a19b7f5',
  'windhawk-core.dll':'5cd19c4ba1c91fb0d566fd27e600b2a2857926637ed00594aa6eb543f0141c63',
  'windhawk.ini':'a666e66f88c590b03e7d3d10b423943db05e10ad74261d4c0783d177f0e17747'
};
const heights=[0,586,672,758];
export const styleCommands=['fit-off','fit-four','fit-five','fit-six','frost','solid','acrylic-folders','one-icon','all-icons','reapply','reapply-rule','styles-off'];
const fail=()=>{throw Error('Check the installed desktop styles.');};
function check(v){if(!v)fail();}
function valid(v){
  check(v?.version===1&&heights.includes(v.height)&&typeof v.frost==='boolean'&&typeof v.single==='boolean');
  check(v.blur===undefined||typeof v.blur==='boolean');
  check(v.clear===undefined||typeof v.clear==='boolean');
  return {version:1,height:v.height,frost:v.frost,single:v.single,blur:v.blur!==false,
    ...(v.clear===undefined?{}:{clear:v.clear})};
}
async function portable(local){
  check(process.platform==='win32'&&local&&isAbsolute(local));
  const parent=join(local,'GosterHome'),cwd=join(parent,'Windhawk');
  for(const path of [parent,cwd,join(cwd,'AppData')])check((await lstat(path)).isDirectory());
  await Promise.all(Object.entries(build).map(async ([name,hash])=>{
    const path=join(cwd,name),st=await lstat(path);
    check(st.isFile()&&st.size<4*1024**2&&createHash('sha256').update(await readFile(path)).digest('hex')===hash);
  }));
  const cli=async(...args)=>{
    const {stdout}=await run(join(cwd,'windhawk-cli.exe'),['--json',...args],{cwd,timeout:7500,windowsHide:true,maxBuffer:65536});
    const result=JSON.parse(stdout);
    check(result?.success===true&&result.schemaVersion===1);
    return result.data;
  };
  return {cli,launch:()=>new Promise((resolve,reject)=>{
    const p=spawn(join(cwd,'windhawk.exe'),['-tray-only'],{cwd,detached:true,windowsHide:true,stdio:'ignore'});
    p.once('spawn',()=>{p.unref();resolve();});p.once('error',reject);
  })};
}
async function readEngine({cli},integrated){
  const [mods,app,size,glass]=await Promise.all([
    cli('mod','list'),cli('app','settings','get'),cli('mod','settings','get',start),cli('mod','settings','get',folder)
  ]);
  const safe=app.settings,engine=safe.engine;
  check(!safe.safeMode&&!safe.showExternalMods&&engine.injectIntoGames===false&&
    engine.injectIntoIncompatiblePrograms===false&&engine.injectIntoCriticalProcesses===false);
  check(mods.mods.length===(integrated?3:2));
  function get(id,version,targets){
    const m=mods.mods.find(v=>v.id===id),c=m?.config;
    check(m&&m.author==='m417z'&&m.version===version&&typeof m.enabled==='boolean'&&
      same(c.include,targets)&&!c.includeExcludeCustomOnly&&!c.includeCustom.length&&
      !c.excludeCustom.length&&!c.patternsMatchCriticalSystemProcesses&&c.userScope==='none');
    return m.enabled;
  }
  const enabled=get(start,'1.2',['StartMenuExperienceHost.exe','explorer.exe','ShellHost.exe']);
  const folders=get(folder,'1.7.2',['explorer.exe']);
  const a=size.settings,b=glass.settings;
  check(/^\d{1,4}$/.test(a.height)&&typeof safe.hideTrayIcon==='boolean');
  const state={enabled,folders,a,b,hidden:safe.hideTrayIcon};
  if(integrated){
    state.clear=get(bar,'1.11.2',['explorer.exe']);
    const c=(await cli('mod','settings','get',bar)).settings;
    // Never overwrite a custom theme, click-through mode or extra XAML rules.
    check(c.theme===''&&c.clickThroughTaskbar==='0');
    for(const [k,v] of Object.entries(c)){
      if(Object.hasOwn(transparent,k))check(typeof v==='string'&&(v===''||v===transparent[k]));
      else if(/^(controlStyles|styleConstants|themeResourceVariables)\[/.test(k))check(v==='');
    }
    state.c=c;
  }
  return state;
}
const expected=(prefs,prior)=>({
  ...(prefs.clear===undefined?{}:{clear:prefs.clear,c:prefs.clear?{...prior.c,...transparent}:prior.c}),
  enabled:prefs.height!==0,folders:prefs.frost,hidden:prefs.single,
  a:prefs.height?{...prior.a,height:String(prefs.height),width:'0',searchHeight:'-1',searchWidth:'-1'}:prior.a,
  b:prefs.frost?{...prior.b,theme:'Translucent Explorer11',backgroundTranslucentEffect:prefs.blur?'acrylicblur':'acrylic',backgroundTranslucentEffectRegion:''}:prior.b
});
async function changeEngine({cli},before,after){
  for(const [id,key,values,fields] of [[start,'enabled','a',['width','height','searchWidth','searchHeight']],
    [folder,'folders','b',['theme','backgroundTranslucentEffect','backgroundTranslucentEffectRegion']]]){
    const changes=fields.filter(q=>before[values][q]!==after[values][q]).map(q=>q+'='+after[values][q]);
    if(changes.length)await cli('mod','settings','set',id,...changes);
    if(before[key]!==after[key])await cli('mod',after[key]?'enable':'disable',id);
  }
  if(before.c){
    const changed=Object.keys(transparent).filter(k=>(before.c[k]||'')!==(after.c[k]||''));
    if(changed.length)await cli('mod','settings','set',bar,...changed.map(k=>k+'='+(after.c[k]||'')));
    if(before.clear!==after.clear)await cli('mod',after.clear?'enable':'disable',bar);
  }
  if(before.hidden!==after.hidden)await cli('app','settings','set','hideTrayIcon',String(after.hidden),'--confirm-app-restart');
}
export function desktopStyles(dir,task,provider=()=>portable(process.env.LOCALAPPDATA)){
  const file=join(dir,'windows-styles-v1.json');
  async function prefs(){
    let st;
    try{st=await lstat(file);}catch(e){if(e.code==='ENOENT')return null;throw e;}
    check(st.isFile()&&st.nlink===1&&st.size<1024);
    return valid(JSON.parse(await readFile(file,'utf8')));
  }
  async function save(old,v){
    if(same(old,v))return;
    check((await lstat(dir)).isDirectory()&&same(await prefs(),old));
    const tmp=file+'.'+randomUUID()+'.tmp';
    await writeFile(tmp,JSON.stringify(valid(v)),{flag:'wx',flush:true});
    try{await rename(tmp,file);}catch(e){await unlink(tmp).catch(()=>{});throw e;}
  }
  async function read(running){
    try{
      const v=await prefs();if(!v)return;
      const integrated=v.clear!==undefined;
      const state=await readEngine(await provider(),integrated);
      const single=integrated?state.hidden:await task.iconHidden();
      const off=!state.enabled&&!state.folders&&!state.clear;
      return {height:state.enabled?Number(state.a.height):0,frost:state.folders,blur:state.b.backgroundTranslucentEffect==='acrylicblur',single:state.hidden&&single===true,
        ...(integrated?{clear:state.clear,configured:Object.entries(transparent).every(([k,x])=>state.c[k]===x)}:{}),
        active:running,needsApply:!same(expected(v,state),state)||(!off&&!running)||v.single!==single,
        changed:!off||state.hidden||single===true};
    }catch{return {unavailable:true};}
  }
  async function begin(running){
    if(running)return;
    const v=await prefs();
    if(!v||(!v.height&&!v.frost&&!v.clear))return;
    const service=await provider();
    const current=await readEngine(service,v.clear!==undefined);
    // A manual disable or safe mode is intentional. Never repair at login.
    if(current.enabled||current.folders||current.clear)await service.launch();
  }
  async function set(cmd,running){
    const old=await prefs();
    if(!old&&cmd==='revert')return;
    const integrated=old?.clear!==undefined;
    check(old&&(styleCommands.includes(cmd)||cmd==='revert'||(integrated&&['clear','normal','minimal','minimal-rule'].includes(cmd))));
    const service=await provider(),before=await readEngine(service,integrated),next={...old};
    if(integrated){
      if(['minimal','minimal-rule','clear'].includes(cmd))next.clear=true;
      if(['normal','styles-off','revert'].includes(cmd))next.clear=false;
    }
    if(cmd.startsWith('fit-'))next.height=heights[styleCommands.indexOf(cmd)];
    if(cmd==='frost'||cmd==='acrylic-folders')Object.assign(next,{frost:true,blur:cmd==='frost'});
    if(cmd==='solid')next.frost=false;
    if(cmd==='one-icon'||cmd==='all-icons')next.single=cmd==='one-icon';
    if(cmd==='styles-off'||cmd==='revert')Object.assign(next,{height:0,frost:false,single:false});
    const after=expected(next,before);
    let undoIcon;
    const restore=async()=>{
      try{await changeEngine(service,await readEngine(service,integrated),before);}
      finally{await undoIcon?.();}
    };
    try{
      if(!integrated&&typeof await task.iconHidden()==='boolean')undoIcon=await task.setIcon(next.single);
      await changeEngine(service,before,after);
      if(!same(before,after))check(same(await readEngine(service,integrated),after));
      if(!running&&(next.height||next.frost||next.clear))await service.launch();
      await save(old,next);
    }catch(e){await restore();throw e;}
    return async()=>{await restore();await save(next,old);};
  }
  return {read,set,begin,integrated:async()=>(await prefs())?.clear!==undefined};
}
