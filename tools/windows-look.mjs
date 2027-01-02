// PC-only Windows preferences. Accept a small command vocabulary from the
// trusted settings panel, never a file name, key, program or arbitrary value.
import {lstat,readFile,writeFile,rename,unlink} from 'node:fs/promises';
import {randomUUID} from 'node:crypto';
import {isAbsolute,join} from 'node:path';
import {isDeepStrictEqual} from 'node:util';
import {desktopStyles,styleCommands} from './desktop-styles.mjs';
import {systemOption} from './home-options.mjs';

const profiles=['desktop','visible_window','maximized_window','start_opened','search_opened',
  'task_view_opened','battery_saver'].map(n=>n+'_appearance');
const commands=['view','minimal','compact','auto','large','recent','no-recent','list','no-list','clear','normal','glass','accent','enforce','release','minimal-rule','revert'];
const looks=['normal','clear','blur','acrylic','opaque'];
const fileName='windows-taskbar-v1.json';
function check(condition){if(!condition)throw Error('Check Windows appearance settings.');}
const regular=async path=>{
  const st=await lstat(path);
  check(st.isFile()&&st.nlink===1&&st.size>0&&st.size<=131072);
  return readFile(path,'utf8');
};
const parse=text=>JSON.parse(text.replace(/^\uFEFF/,'').replace(/^\s*\/\/[^\r\n]*/gm,''));
function snapshot(raw){
  const doc=parse(raw);
  check(doc&&typeof doc==='object'&&!Array.isArray(doc)&&!doc.disable_saving);
  const state={};
  for(const key of profiles){
    const a=doc[key];
    check(a&&looks.includes(a.accent)&&typeof a.show_line==='boolean'&&/^#[0-9a-f]{8}$/i.test(a.color));
    // Leave custom per-application effects alone instead of reporting a
    // misleading global switch that some windows silently override.
    if(a.rules)check(Object.values(a.rules).every(v=>v&&typeof v==='object'&&!Object.keys(v).length));
    state[key]={accent:a.accent,color:a.color,show_line:a.show_line};
  }
  return state;
}
function plan(raw,next){
  const expected=parse(raw);
  let result=raw;
  for(const key of profiles){
    const item=next[key];
    check(item&&looks.includes(item.accent)&&/^#[0-9a-f]{8}$/i.test(item.color)&&typeof item.show_line==='boolean');
    const blocks=Array.from(result.matchAll(new RegExp('"'+key+'"\\s*:\\s*\\{[^{}]*','g')));
    check(blocks.length===1);
    const block=blocks[0],start=block.index;
    let part=block[0];
    for(const field of ['accent','color','show_line']){
      const re=new RegExp('("'+field+'"\\s*:\\s*)("[#a-zA-Z0-9_]+"|true|false)','g');
      check(Array.from(part.matchAll(re)).length===1);
      part=part.replace(re,(_,prefix)=>prefix+JSON.stringify(item[field]));
      expected[key][field]=item[field];
    }
    result=result.slice(0,start)+part+result.slice(start+block[0].length);
  }
  check(isDeepStrictEqual(expected,parse(result)));
  return result;
}
async function exchange(file,before,after){
  if(before===after)return;
  const tmp=file+'.'+randomUUID()+'.tmp';
  await writeFile(tmp,after,{flag:'wx',flush:true});
  try{
    check(await regular(file)===before&&await regular(tmp)===after);
    await rename(tmp,file);
  }catch(err){await unlink(tmp).catch(()=>{});throw err;}
  check(isDeepStrictEqual(snapshot(await regular(file)),snapshot(after)));
}
export function taskbarAppearance(dir,local=process.env.LOCALAPPDATA){
  const backup=join(dir,fileName);
  async function path(){
    check(local&&isAbsolute(local));
    let root=local;
    for(const part of ['Packages','28017CharlesMilette.TranslucentTB_v826wp6bftszj','RoamingState']){
      root=join(root,part);check((await lstat(root)).isDirectory());
    }
    return join(root,'settings.json');
  }
  async function saved(){
    let json;
    try{json=await regular(backup);}catch(e){if(e.code==='ENOENT')return null;throw e;}
    const prior=JSON.parse(json);
    check(prior.version===1&&prior.state);
    const normalized=snapshot(JSON.stringify(prior.state));
    check(isDeepStrictEqual(normalized,prior.state));
    return prior.state;
  }
  async function read(){
    try{
      const current=snapshot(await regular(await path()));
      const original=await saved();
      const items=Object.values(current);
      const clear=items.every(v=>v.accent==='clear'&&v.color==='#00000000'&&!v.show_line);
      const normal=items.every(v=>v.accent==='normal');
      return {finish:clear?'clear':normal?'normal':'custom',canRestore:!!original&&!isDeepStrictEqual(current,original)};
    }catch{return {finish:null,canRestore:false};}
  }
  async function set(action){
    check(['minimal','clear','normal','revert'].includes(action));
    check((await lstat(dir)).isDirectory());
    const original=await saved();
    if(action==='revert'&&!original)return null;
    const file=await path();
    const before=await regular(file),current=snapshot(before);
    const next=action==='revert'?original:structuredClone(current);
    if(action!=='revert')for(const v of Object.values(next)){
      v.accent=action==='normal'?'normal':'clear';
      if(action!=='normal')v.color='#00000000';
      v.show_line=action==='normal';
    }
    const after=plan(before,next);
    if(after===before)return null;
    if(!original){
      await writeFile(backup,JSON.stringify({version:1,state:current}),{flag:'wx',flush:true});
      check(isDeepStrictEqual(await saved(),current));
    }
    await exchange(file,before,after);
    return ()=>exchange(file,after,before);
  }
  async function iconHidden(){
    try{
      const data=parse(await regular(await path()));
      if(data?.disable_saving||!data?.desktop_appearance||('hide_tray' in data&&typeof data.hide_tray!=='boolean'))return null;
      return data.hide_tray===true;
    }catch{return null;}
  }
  async function setIcon(hide){
    check(typeof hide==='boolean');
    const file=await path(),raw=await regular(file),expected=parse(raw);
    snapshot(raw);
    if((expected.hide_tray??false)===hide)return;
    const pattern=/("hide_tray"\s*:\s*)(true|false)/g;
    let next;
    if('hide_tray' in expected){
      check(typeof expected.hide_tray==='boolean'&&Array.from(raw.matchAll(pattern)).length===1);
      next=raw.replace(pattern,(_,prefix)=>prefix+hide);
    }else{
      const line=raw.includes('\r\n')?'\r\n':'\n';
      next=raw.replace(/^(\uFEFF?(?:\s*\/\/[^\n]*\n)*\s*\{)/,(_,first)=>first+line+'  "hide_tray": '+hide+',');
    }
    expected.hide_tray=hide;
    check(isDeepStrictEqual(parse(next),expected));
    await exchange(file,raw,next);
    check(await iconHidden()===hide);
    return ()=>exchange(file,next,raw);
  }
  return {read,set,iconHidden,setIcon};
}

// Serialize reads with changes. A full preset never leaves the taskbar changed
// when Windows rejects the Start update. A PC without TranslucentTB can still
// set up a compact Start menu.
export function windowsAppearance(dir,system=systemOption,tb=taskbarAppearance(dir),styles=desktopStyles(dir,tb)){
  let pending=Promise.resolve();
  return function appearance(command){
    const job=pending.then(async()=>{
      const style=styleCommands.includes(command);
      check(commands.includes(command)||style);
      const integrated=await styles.integrated?.();
      // Only one owner for the taskbar. Never read or write the retired
      // utility's configuration once the three-style preset is provisioned.
      const look=integrated?{finish:null,canRestore:false}:await tb.read();
      const taskOnly=command==='clear'||command==='normal';
      const apply=command==='reapply'||command==='reapply-rule';
      const native=apply?(command==='reapply-rule'?'minimal-rule':'minimal'):style||taskOnly?'view':command;
      const combined=native==='minimal'||native==='minimal-rule'||native==='revert';
      const useTaskbar=!integrated&&(taskOnly||(combined&&look.finish!==null));
      const rollback=useTaskbar?await tb.set(taskOnly?command:native==='minimal-rule'?'minimal':native):null;
      let win,undoStyles;
      try{
        if(style||command==='revert'||(integrated&&(taskOnly||combined))){
          const before=await system('section-view');
          undoStyles=await styles.set(command,before.styleRunning===true);
        }
        win=await system('section-'+native);
        if(native!=='view')check(win.available===true);
      }catch(e){
        try{await undoStyles?.();}finally{if(rollback)await rollback();}
        throw e;
      }
      const current=useTaskbar?await tb.read():look;
      const available=win.available===true;
      const extras=await styles.read(win.styleRunning===true);
      if(integrated&&extras&&!extras.unavailable){
        current.finish=extras.clear?(extras.configured?'clear':'custom'):'normal';
      }
      return {available,glass:typeof win.glass==='boolean'?win.glass:null,rule:win.rule||'free',pendingLayout:win.pendingLayout===true,all:available?win.all:null,recent:available?win.recent:null,pins:available?win.pins:null,
        size:available?win.size:null,finish:current.finish,running:integrated?extras?.active===true:win.running===true,...(integrated?{integrated:true}:{}),changed:win.changed===true,
        canRestore:current.canRestore||win.different===true||extras?.changed===true,...(extras?{styles:extras}:{})};
    });
    pending=job.catch(()=>{});
    return job;
  };
}

// A manually exited helper stays off during the rest of this desktop session.
export async function startDesktopStyles(dir){
  try{
    await lstat(join(dir,'windows-styles-v1.json'));
    const {styleRunning}=await systemOption('section-view');
    await desktopStyles(dir,taskbarAppearance(dir)).begin(styleRunning===true);
  }catch{} // An absent or incompatible helper never blocks the wallpaper.
}
