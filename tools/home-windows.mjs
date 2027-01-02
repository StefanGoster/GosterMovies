// A settings-only launch from the existing Goster Home shortcut. No server,
// desktop session change, wallpaper startup, gallery or network listener.
import {spawn} from 'node:child_process';
import {createInterface} from 'node:readline';
import {fileURLToPath} from 'node:url';
import {resolve} from 'node:path';
import {settingsAt,addonSettings,panelAction} from './home-options.mjs';
import {windowsAppearance} from './windows-look.mjs';

const privateDir=fileURLToPath(new URL('../.private',import.meta.url));

export async function controlReply(line,options,appearance){
  if(typeof line!=='string'||line.length>1024)return;
  let msg,seq,data;
  try{
    msg=JSON.parse(line);
    if(msg?.kind!=='panel'||typeof msg.json!=='string'||msg.json.length>260)return;
    ({seq,data}=JSON.parse(msg.json));
  }catch{return;}
  if(!Number.isSafeInteger(seq)||seq<=0)return;
  const reply=body=>({cmd:'panel',i:0,json:JSON.stringify({seq,...body})});
  try{
    if(data?.op==='change'&&!['bar','dock','hideMissing'].includes(data.name))throw Error('Unsupported option');
    const result=await panelAction(data,options,null,appearance);
    return reply({result});
  }catch{return reply({error:true});}
}

export async function controlSession(child,options,appearance){
  const lines=createInterface({input:child.stdout,crlfDelay:Infinity});
  const jobs=new Set();
  let ended=false;
  child.stdin.on('error',()=>{ended=true;});
  const write=cmd=>{if(!ended&&child.stdin.writable)child.stdin.write(JSON.stringify(cmd)+'\n');};
  const result=new Promise(resolve=>{
    child.once('error',()=>resolve(1));
    child.once('close',n=>resolve(n??1));
  });
  const timeout=setTimeout(()=>{write({cmd:'stop'});child.stdin.end();},40000);
  try{
    lines.on('line',line=>{
      if(line.length>1024||jobs.size>=24||ended)return;
      let kind;
      try{kind=JSON.parse(line)?.kind;}catch{return;}
      if(kind==='ready'){clearTimeout(timeout);return;}
      if(kind!=='panel')return;
      const job=controlReply(line,options,appearance).then(cmd=>{if(cmd)write(cmd);});
      jobs.add(job);
      job.then(()=>jobs.delete(job),()=>jobs.delete(job));
    });
    write({cmd:'windows'});
    return await result;
  }finally{
    ended=true;clearTimeout(timeout);lines.close();
    await Promise.allSettled(jobs);
  }
}

async function main(){
  if(process.platform!=='win32'||process.argv.length!==2||!(await settingsAt(privateDir))?.enabled)return 2;
  const {screenBuild}=await import('./build-screen.mjs');
  const bundle=await screenBuild();
  const child=spawn(bundle.exe,[],{cwd:bundle.dir,windowsHide:true,stdio:['pipe','pipe','ignore']});
  return controlSession(child,addonSettings(privateDir),windowsAppearance(privateDir));
}
if(resolve(process.argv[1]||'.')===fileURLToPath(import.meta.url)){
  main().then(code=>{process.exitCode=code;},()=>{process.exitCode=1;});
}
