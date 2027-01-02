// Explicit, reversible switch to the PC-hosted wallpaper. Nothing in the
// installer is accessible from a browser, a paired device or a cover.
import {execFile} from 'node:child_process';
import {randomUUID} from 'node:crypto';
import {promisify} from 'node:util';
import {join,resolve} from 'node:path';
import {mkdir,readFile,writeFile,unlink,lstat} from 'node:fs/promises';
import {setTimeout as wait} from 'node:timers/promises';
import {fileURLToPath} from 'node:url';
import {screenBuild} from './build-screen.mjs';
import {windowsAppearance} from './windows-look.mjs';
import {settingsAt,writeSettings,systemOption,exitMarker} from './home-options.mjs';

const run=promisify(execFile);
const root=fileURLToPath(new URL('../',import.meta.url));
const dir=join(root,'.private');
const origin='http://127.0.0.1:8080';
export async function screenReport(){
  const page=await fetch(origin,{redirect:'error',signal:AbortSignal.timeout(3600)});
  const cookie=page.headers.get('set-cookie')?.split(';')[0];
  if(!page.ok||!/^gm_session=[a-f\d]{64}$/.test(cookie)||!(await page.text()).includes('data-pc-host src="host.js"'))
    throw Error('GosterMovies is not running.');
  const info=await fetch(origin+'/api/desktop',{method:'POST',headers:{origin,cookie,'X-GosterMovies':'1',
      'content-type':'application/json'},body:'{"action":"wallpaper"}',redirect:'error',signal:AbortSignal.timeout(5000)});
  if(!info.ok)throw Error('Update the local PC host first.');
  return {...await info.json(),commit:info.headers.get('x-gostermovies-build')};
}
export function ready(report,build,legacy){
  if(report?.state!=='running'||report.build!==build||!Array.isArray(report.screens)||!report.screens.length
    ||!report.screens.every(s=>s.attached&&s.hz>0))return false;
  if(legacy?.we&&report.screens.length!==2)return false;
  if((legacy?.rocket||legacy?.rocketRun)&&!(report.dock?.enabled&&report.dock.count>0&&report.dock.icons===report.dock.count))return false;
  return true;
}
async function observe(test,timeout,exiting=false){
  const until=Date.now()+timeout;
  do{
    const report=await screenReport();
    if(test(report))return report;
    if(!exiting&&report.state==='retry'&&!['display-change','already-running'].includes(report.detail))throw Error('The wallpaper needs attention ('+report.detail+').');
    await wait(550);
  }while(Date.now()<until);
  throw Error('The display handover could not be verified.');
}
export async function activate({directory=dir,before,replace,build,system=systemOption,confirm,check=observe}){
  let legacy,attempted=false;
  const want={version:1,enabled:true,bar:false,dock:true,...before,replaced:replace};
  want.enabled=true;
  want.launchId=randomUUID();
  if(replace){
    const status=await system('check');
    if(status.we||status.weRun)await confirm();
    legacy=await system('preserve');
    if((status.rocket||status.rocketRun)&&!want.dock)throw Error('Enable the left dock first.');
  }
  await writeSettings(directory,want);
  try{
    const first=await check(r=>ready(r,build,legacy),50000);
    if(replace){
      attempted=true;
      await system('swap');
      // Confirm that detaching the other player did not move our windows.
      await wait(4650);
      const status=await system('check');
      if(status.rocket||status.rocketRun||status.weRun)throw Error('Another dock or wallpaper is active.');
      return await check(r=>ready(r,build,legacy),35000);
    }
    return first;
  }catch(e){
    await writeSettings(directory,before||{version:1,enabled:false});
    if(attempted)await system('undo');
    throw e;
  }
}
export async function reopen(directory,before,build,check=observe){
  if(before?.enabled!==true)throw Error('Desktop disabled.');
  // An explicit Start shortcut wakes the existing supervisor without
  // swapping desktop applications or changing Windows preferences.
  await writeSettings(directory,{...before,launchId:randomUUID()});
  return check(r=>ready(r,build),50000);
}
export async function exitWallpaper(settings,{status=screenReport,session=exitMarker,check=observe}={}){
  const stopped=r=>!r.stopping&&!r.screens.length&&(r.state==='exited'||!settings?.enabled&&r.state==='off');
  const current=await status();
  if(stopped(current))return current;
  if(!settings?.enabled)throw Error('The desktop is not enabled.');
  const marker=await session();
  marker.record(settings);
  return check(stopped,14000,true);
}
export async function nativeCommand(op,{replace=false,confirm}={}){
  if(process.platform!=='win32'||!['install','apply','exit','restore','status'].includes(op))throw Error('Use install, apply, exit, restore or status on Windows.');
  const before=await settingsAt(dir);
  if(op==='exit'){
    await exitWallpaper(before);
    console.log('Goster Home Wallpaper is closed. Sign-in settings are unchanged.');return;
  }
  if(op==='status'){
    console.log(JSON.stringify({enabled:!!before?.enabled,wall:await screenReport().catch(()=>null),
      start:await systemOption('status').catch(()=>null),windows:await windowsAppearance(dir)('view').catch(()=>null)},null,2));
    return;
  }
  if(op==='restore'){
    const look=windowsAppearance(dir);
    if((await look('view')).canRestore)await look('revert');
    if(before?.enabled){
      await writeSettings(dir,{...before,enabled:false});
      if(await screenReport().catch(()=>null))await observe(r=>r.state==='off',14000);
      if(before.replaced)await systemOption('undo');
    }
    await systemOption('reset');
    console.log('Windows wallpaper and Start preferences restored.');return;
  }
  const build=await screenBuild({online:op==='install'});
  await run(process.execPath,['tools/launch.mjs','--no-browser'],{cwd:root,windowsHide:true,timeout:22000});
  const current=await screenReport();
  // An already enabled desktop only needs to wake up. Re-running the
  // installation here could interfere with startup, Exit or another dock.
  if(op==='apply'&&before?.enabled){
    const result=ready(current,build.id)?current:await reopen(dir,before,build.id);
    console.log('Goster Home Wallpaper on '+result.screens.length+' display(s).');return;
  }
  if(before?.enabled&&ready(current,build.id)&&(!replace||before.replaced)){
    console.log('Running Windows desktop build '+build.id);return;
  }
  confirm??=async()=>{const {verifyManagedPair}=await import('./home-wallpaper.mjs');await verifyManagedPair();};
  const result=await activate({before,replace:!!before?.replaced||replace,build:build.id,confirm});
  console.log('Windows desktop '+result.build+' on '+result.screens.length+' display(s).');
}
if(resolve(process.argv[1]||'.')===fileURLToPath(import.meta.url)){
  const lock=join(dir,'home-wallpaper.lock');
  let owned=false;
  try{
    const op=process.argv[2]||'status';
    if(op!=='status'){
      await mkdir(dir,{recursive:true});
      if((await lstat(lock).catch(()=>null))?.isFile()){
        const pid=Number(await readFile(lock,'utf8'));
        if(Number.isSafeInteger(pid)&&pid>0)try{process.kill(pid,0);}catch(e){
          if(e.code==='ESRCH'&&await readFile(lock,'utf8')===String(pid))await unlink(lock);
        }
      }
      await writeFile(lock,String(process.pid),{flag:'wx'});owned=true;
    }
    await nativeCommand(op,{replace:op==='install'&&process.argv.includes('--replace')});
  }catch(e){console.error(e.code==='EEXIST'?'A wallpaper operation is in progress.':e.message);process.exitCode=1;}
  finally{if(owned)await unlink(lock);}
}
