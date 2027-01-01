import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {createHash,randomUUID} from 'node:crypto';
import {readFile,writeFile,lstat,mkdir,rename} from 'node:fs/promises';
import {join} from 'node:path';
import {lstatSync,readFileSync,writeFileSync,renameSync,unlinkSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('../',import.meta.url));
const run=promisify(execFile);
const digest=b=>createHash('sha256').update(b).digest('hex');
const directory=join(root,'.runtime','Controls');
const src=join(root,'tools','HomeSettings.cs');
const file='home-native.json';
let building;
async function compile(){
  if(process.platform!=='win32'||process.arch!=='x64')throw Error('Windows x64 required');
  const id=digest(await readFile(src)).slice(0,22);
  const out=join(directory,'Preferences-'+id+'.exe');
  await mkdir(directory,{recursive:true});
  if(!(await lstat(directory)).isDirectory())throw Error('Unknown settings folder');
  if(!await lstat(out).catch(()=>null)){
    const compiler=join(process.env.SystemRoot,'Microsoft.NET/Framework64/v4.0.30319/csc.exe');
    const tmp=join(directory,randomUUID()+'.exe');
    await run(compiler,['/nologo','/optimize+','/platform:x64','/target:exe','/reference:System.Web.Extensions.dll',
      '/out:'+tmp,src],{windowsHide:true,timeout:24000});
    await writeFile(tmp+'.digest',digest(await readFile(tmp)),{flag:'wx'});
    await rename(tmp+'.digest',out+'.digest');
    await rename(tmp,out);
  }
  if(!(await lstat(out)).isFile()||digest(await readFile(out))!==await readFile(out+'.digest','utf8'))
    throw Error('The installed control helper has changed.');
  return out;
}
export async function systemOption(op){
  if(!['status','hide','show','reset','check','preserve','swap','undo','session'].includes(op))throw Error('Invalid option');
  building??=compile().finally(()=>{building=null;});
  const exe=await building;
  const {stdout}=await run(exe,[op],{windowsHide:true,timeout:23000});
  return JSON.parse(stdout);
}
// Local-only session latch. It can stop the renderer during startup or
// backoff without a network command, a renderer window or a settings edit.
// A different sign-in or explicit Wallpaper shortcut invalidates the digest.
export async function exitMarker(folder=directory,system=systemOption){
  const {session}=await system('session');
  if(!/^[0-9a-f]{64}$/.test(session)||!lstatSync(folder).isDirectory())throw Error('Windows session unavailable.');
  const file=join(folder,'wallpaper.exit');
  const value=settings=>digest(session+' '+(settings?.launchId||''));
  function read(){
    const status=lstatSync(file,{throwIfNoEntry:false});
    if(!status)return '';
    if(!status.isFile()||status.size!==64)throw Error('Unknown desktop session file. Nothing changed.');
    const result=readFileSync(file,'utf8');
    if(!/^[0-9a-f]{64}$/.test(result))throw Error('Unknown desktop session file. Nothing changed.');
    return result;
  }
  return {
    closed(settings){return read()===value(settings);},
    record(settings){
      const key=value(settings);
      if(read()===key)return;
      const tmp=join(folder,'exit-'+randomUUID()+'.tmp');
      writeFileSync(tmp,key,{flag:'wx',mode:0o600,flush:true});
      try{renameSync(tmp,file);}catch(e){unlinkSync(tmp);throw e;}
    },
  };
}
export async function settingsAt(dir){
  const path=join(dir,file);
  const stat=await lstat(path).catch(e=>{if(e.code!=='ENOENT')throw e;});
  if(!stat)return null;
  if(!stat.isFile()||stat.size>8192)throw Error('Unknown settings file. Preferences preserved.');
  const saved=JSON.parse(await readFile(path,'utf8'));
  if(saved?.version!==1||typeof saved.enabled!=='boolean'||['bar','dock','replaced','hideMissing'].some(k=>k in saved&&typeof saved[k]!=='boolean'))
    throw Error('Unrecognized preferences. Nothing changed.');
  return saved;
}
export async function writeSettings(dir,settings){
  if(!(await lstat(dir)).isDirectory())throw Error('Invalid settings directory');
  await settingsAt(dir);
  const tmp=join(dir,'desk-'+randomUUID()+'.tmp');
  await writeFile(tmp,JSON.stringify(settings,null,2),{flag:'wx',mode:0o600});
  await rename(tmp,join(dir,file));
}
export function addonSettings(dir,system=systemOption){
  let pending=Promise.resolve(),latest=0;
  return function options(data){
    const task=pending.then(async()=>{
      const {op,name,value}=data;
      if((op!=='options'&&op!=='change')||Object.keys(data).some(k=>!['op','name','value'].includes(k))
        ||(op==='options'&&Object.keys(data).length!==1)
        ||(op==='change'&&(!['dock','bar','all','hideMissing'].includes(name)||typeof value!=='boolean')))throw Error('Invalid option');
      const current=await settingsAt(dir);
      if(!current?.enabled)throw Error('Disabled');
      if(op==='change'){
        if(Date.now()-latest<180)throw Error('Busy');
        latest=Date.now();
        if(name!=='all'){
          current[name]=value;
          await writeSettings(dir,current);
        }
      }
      const start=await system(name==='all'?(value?'show':'hide'):'status').catch(()=>({}));
      if(name==='all'&&(!start.available||start.all!==value))throw Error('Unavailable');
      return {hideMissing:current.hideMissing===true,bar:current.bar===true,dock:current.dock===true,all:start.available?start.all:null};
    });
    pending=task.catch(()=>{});
    return task;
  };
}
