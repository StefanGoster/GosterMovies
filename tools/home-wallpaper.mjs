// Reversible handoff to the installed Windows wallpaper host. Only the
// official CLI changes selections. Never write to Wallpaper Engine's config.
import {execFile,spawn} from 'node:child_process';
import {promisify} from 'node:util';
import {createHash,randomUUID} from 'node:crypto';
import {dirname,join,resolve,basename,normalize} from 'node:path';
import {existsSync,lstatSync,readFileSync,mkdirSync,writeFileSync,renameSync,readdirSync,unlinkSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {setTimeout as pause} from 'node:timers/promises';

const run=promisify(execFile);
const app=fileURLToPath(new URL('../',import.meta.url));
const stateFile=join(app,'.private','home-wallpaper.json');
const locations=['Monitor0','Monitor1'];
const key=p=>normalize(p||'.').toLowerCase();
const same=(a,b)=>key(a)===key(b);
const prefix=/^goster-home-stereo-[a-f0-9]{12}$/;
const read=file=>JSON.parse(readFileSync(file,'utf8').replace(/^\uFEFF/,''));
const names=['Three-LICENSE.txt','index.html','preview.jpg','project.json','scenes.js','still.jpg','wallpaper.js'];
const engineDir=()=>join(process.env['ProgramFiles(x86)'],'Steam','steamapps','common','wallpaper_engine');

function identity(folder){
  if(!lstatSync(folder).isDirectory()||readdirSync(folder).sort().join()!==names.join())throw Error('Unrecognized wallpaper project.');
  const sha=createHash('sha256');
  for(const name of names){
    const file=join(folder,name),st=lstatSync(file);
    if(!st.isFile()||st.size>32*1024**2)throw Error('Unexpected wallpaper file.');
    sha.update(name).update(readFileSync(file));
  }
  return 'goster-home-stereo-'+sha.digest('hex').slice(0,12);
}
function store(state){
  const dir=dirname(stateFile);
  mkdirSync(dir,{recursive:true});
  if(!lstatSync(dir).isDirectory()||(existsSync(stateFile)&&!lstatSync(stateFile).isFile()))throw Error('Unexpected private folder.');
  const tmp=join(dir,'wallpaper-'+randomUUID()+'.tmp');
  writeFileSync(tmp,JSON.stringify(state,null,2),{flag:'wx'});
  renameSync(tmp,stateFile);
}
export function activePair(config){
  const choices=Object.values(config).filter(o=>o?.general?.wallpaperconfig);
  if(choices.length!==1)throw Error('Choose one active Wallpaper Engine profile.');
  const {layout,selectedwallpapers:active}=choices[0].general.wallpaperconfig;
  if(layout!==0||!active)throw Error('Use separate displays in Wallpaper Engine.');
  const result={};
  for(const display of locations){
    const record=active[display];
    if(record&&Object.keys(record).some(name=>name!=='file'))throw Error('A custom display group or playlist is selected. It was preserved.');
    const s=record?.file??'';
    if(typeof s!=='string'||s.includes('\0'))throw Error('Unexpected display entry.');
    result[display]=s;
  }
  return result;
}
function safePrevious(file){
  if(!file)return;
  const project=join(dirname(file),'project.json');
  const meta=read(project);
  if(!lstatSync(file).isFile()||!lstatSync(project).isFile()||
    !['web','video','scene'].includes(String(meta.type).toLowerCase())||
    !same(join(dirname(file),meta.file),file))throw Error('Cannot verify the previous wallpaper. Preserved existing choices.');
}
function managed(file,engine){
  const folder=dirname(file);
  return prefix.test(basename(folder))&&same(dirname(folder),join(engine,'projects','myprojects'))&&
    basename(file).toLowerCase()==='index.html';
}
// A later, unrelated selection must survive Restore. A second Apply or
// package upgrade while our wallpaper is active keeps the original backup.
export function switches(state,now,operation,engine){
  const dest=join(engine,'projects','myprojects',state.project,'index.html');
  const changes=[];
  for(const display of locations){
    const from=now[display];
    const ours=managed(from,engine)&&state.managed?.includes(basename(dirname(from)));
    if(operation==='restore'){
      if(ours&&typeof state.previous?.[display]==='string')changes.push({display,from,to:state.previous[display]});
    }else if(operation==='apply'&&!same(from,dest)){
      if(!ours)state.previous[display]=from;
      changes.push({display,from,to:dest});
    }
  }
  return changes;
}
async function platform(engine){
  const exe=join(engine,'wallpaper64.exe');
  if(!lstatSync(exe).isFile())throw Error('Install Wallpaper Engine first.');
  const shell=join(process.env.SystemRoot,'System32','WindowsPowerShell','v1.0','powershell.exe');
  const command="$ErrorActionPreference='Stop';$sig=Get-AuthenticodeSignature -LiteralPath $env:GOSTER_SIGNED_ENGINE;"+
    "if($sig.Status -ne 'Valid' -or $sig.SignerCertificate.Subject -notmatch 'Skutta'){throw 'Unknown Wallpaper Engine publisher'};"+
    "Add-Type -AssemblyName System.Windows.Forms;if(@([Windows.Forms.Screen]::AllScreens).Count -ne 2){throw 'Expected two displays'};"+
    "$running=@(Get-Process -Name 'wallpaper64','wallpaper32' -ErrorAction SilentlyContinue);"+
    "if($running.Count -gt 0){if($running.Count -ne 1 -or $running[0].Path -ne $env:GOSTER_SIGNED_ENGINE){throw 'Unexpected wallpaper host'};'ready'}else{'stopped'}";
  const env={...process.env,GOSTER_SIGNED_ENGINE:exe};
  // A PowerShell 7 caller can export incompatible modules to Windows PowerShell.
  for(const key of Object.keys(env))if(key.toLowerCase()==='psmodulepath')delete env[key];
  const {stdout}=await run(shell,['-NoProfile','-NonInteractive','-Command',command],
    {env,windowsHide:true,timeout:21000});
  return {exe,running:stdout.trim()==='ready'};
}
function readActive(engine){return activePair(read(join(engine,'config.json')));}
export async function verifyManagedPair(){
  const engine=engineDir();
  await platform(engine);
  const now=readActive(engine);
  const saved=read(stateFile);
  if(saved.version!==1||!Array.isArray(saved.managed)||locations.some(id=>
    !managed(now[id],engine)||!saved.managed.includes(basename(dirname(now[id])))))
    throw Error('An unrelated wallpaper is selected. It was preserved.');
}
export function wallpaperArguments({display,to}){
  const monitor=locations.indexOf(display);
  if(monitor<0)throw Error('Unknown display.');
  const payload=to?['openWallpaper','-file',join(dirname(to),'project.json')]:['closeWallpaper'];
  // Separate displays are identified by number. Locations are for
  // named groups and are ambiguous if two monitors show the same HTML.
  return ['-control',...payload,'-monitor',String(monitor)];
}
async function command(exe,item){
  const args=wallpaperArguments(item);
  await new Promise((resolve,reject)=>{
    const cli=spawn(exe,args,{cwd:dirname(exe),stdio:'ignore',windowsHide:true,timeout:13000});
    cli.once('error',reject);
    cli.once('exit',code=>code===0?resolve():reject(Error('Could not switch wallpaper.')));
  });
}
async function selected(engine,display,goal){
  for(let i=0;i<50;i++){
    await pause(255);
    try{if(same(readActive(engine)[display],goal))return true;}catch{/* Engine is writing a new selection. */}
  }
  return false;
}

export async function changePair(state,op,{engine,readSelection,change,confirm,persist,validate=safePrevious}){
  const now=readSelection();
  const changes=switches(state,now,op,engine);
  for(const item of changes){validate(item.from);validate(item.to);}
  // Persist before issuing the first command, even if the second one fails.
  persist(state);
  const sent=[];
  try{
    for(const item of changes){
      if(!same(readSelection()[item.display],item.from))throw Error('Display changed while switching.');
      sent.push(item);await change(item);
      if(!(await confirm(item.display,item.to)))throw Error('Wallpaper Engine did not confirm the new selection.');
    }
    const after=readSelection();
    for(const item of changes)if(!same(after[item.display],item.to))
      throw Error('Wallpaper Engine changed a display during verification.');
    return changes.length;
  }catch(err){
    let rolled=true;
    for(const item of sent.reverse()){
      try{
        const current=readSelection()[item.display];
        if(same(current,item.to)){
          await change({...item,to:item.from});
          if(!(await confirm(item.display,item.from)))rolled=false;
        }else if(!same(current,item.from))rolled=false;
      }catch{rolled=false;}
    }
    throw Error(err.message+(rolled?' Previous selections retained.':' Check display settings. Restore data remains private.'));
  }
}
async function start(){
  const op=process.argv[2]||'status';
  if(process.platform!=='win32'||!['install','apply','restore','status'].includes(op))throw Error('Use install, apply, restore or status on Windows.');
  if(op!=='install'&&existsSync(join(app,'.private','home-native.json'))){
    const {nativeCommand}=await import('./home-native.mjs');
    return nativeCommand(op,{confirm:verifyManagedPair});
  }
  const engine=engineDir(),{exe,running}=await platform(engine);
  const state=existsSync(stateFile)?read(stateFile):{version:1,previous:{},managed:[]};
  if(state.version!==1||!state.previous||!Array.isArray(state.managed)||state.managed.some(s=>!prefix.test(s)))throw Error('Preserved unrecognized wallpaper state.');
  if(op==='install'){
    const {build,install}=await import('./build-wallpaper.mjs');
    const folder=await build(join(app,'.runtime','GosterHomeStereo'),{materials:true});
    const project=identity(folder),target=join(engine,'projects','myprojects',project);
    if(!existsSync(target))install(folder,engine,project);
    if(identity(target)!==project)throw Error('Local project differs. It was preserved.');
    state.project=project;
    if(!state.managed.includes(project))state.managed.push(project);
    store(state);
    console.log('Verified offline project '+project+'. Active choices unchanged.');return;
  }
  if(op==='status'){
    const current=readActive(engine);
    console.log('Wallpaper Engine '+(running?'running':'stopped'));
    for(const id of locations)console.log(id,managed(current[id],engine)?basename(dirname(current[id])):'other wallpaper');
    return;
  }
  if(!prefix.test(state.project)||!state.managed.includes(state.project))throw Error('Install the paired wallpaper first.');
  if(op==='apply'&&identity(join(engine,'projects','myprojects',state.project))!==state.project)throw Error('Wallpaper changed. Rebuild it first.');
  if(!running){
    const player=spawn(exe,['-silent'],{cwd:engine,windowsHide:true,stdio:'ignore',detached:true});
    await new Promise((resolve,reject)=>{player.once('error',reject);player.once('spawn',resolve);});
    player.unref();
    await pause(4500);
    if(!(await platform(engine)).running)throw Error('Wallpaper Engine did not start.');
  }
  const n=await changePair(state,op,{engine,readSelection:()=>readActive(engine),change:item=>command(exe,item),
    confirm:(display,goal)=>selected(engine,display,goal),persist:store});
  console.log((op==='apply'?'Applied':'Restored')+' on '+n+' display(s).');
}
if(resolve(process.argv[1]||'.')===fileURLToPath(import.meta.url)){
  const lock=join(app,'.private','home-wallpaper.lock');
  let owned=false;
  try{
    mkdirSync(dirname(lock),{recursive:true});
    if(['install','apply','restore'].includes(process.argv[2])){
      if(existsSync(lock)&&lstatSync(lock).isFile()){
        const pid=Number(readFileSync(lock,'utf8'));
        if(Number.isSafeInteger(pid)&&pid>0)try{process.kill(pid,0);}
        catch(err){
          if(err.code==='ESRCH'&&readFileSync(lock,'utf8')===String(pid))unlinkSync(lock);
        }
      }
      writeFileSync(lock,String(process.pid),{flag:'wx'});owned=true;
    }
    await start();
  }catch(err){
    console.error(err.code==='EEXIST'?'A wallpaper operation is in progress.':err.message);
    process.exitCode=1;
  }finally{if(owned)unlinkSync(lock);}
}
