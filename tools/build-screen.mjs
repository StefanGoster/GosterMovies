// The optional desktop renderer uses the installed Evergreen WebView2.
// No SDK or personal data is checked in. Fetch only during explicit install.
import {homeIcon} from './home-icon.mjs';
import {coachFiles} from './coach/pack.mjs';
import {studioMaterial,textures} from '../server/materials.mjs';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {createHash,randomUUID} from 'node:crypto';
import {readFile,writeFile,mkdir,rename,stat,lstat,readdir} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
const run=promisify(execFile);
const root=fileURLToPath(new URL('../',import.meta.url));
const cache=join(root,'.runtime');
const version='1.0.4402.50';
const expected='ce932a5fc2e49a050839434eec3d31f8ff0b7cb8e2ffcc79cb541b256f4b1f2b';
const sdk=join(cache,'Microsoft.Web.WebView2.'+version+'.nupkg');
const url='https://api.nuget.org/v3-flatcontainer/microsoft.web.webview2/'+version+'/microsoft.web.webview2.'+version+'.nupkg';
const hash=b=>createHash('sha256').update(b).digest('hex');
const core='Microsoft.Web.WebView2.Core.dll';
const native=['HomeScreen.cs','HomeWork.cs','HomeActivation.cs','HomeLibrary.cs','HomePanel.cs','HomeHero.cs','HomeTray.cs','HomeTrain.cs','HomeBackground.cs','HomeDock.cs','ScreenWindows.cs'];
const products=['GosterScreen.exe','GosterHome.ico','WebView2Loader.dll',core,'LICENSE.txt','NOTICE.txt',
  'scene/index.html','scene/credits.json','scene/wallpaper.js','scene/preferences.html','scene/preferences.js','scene/preferences.css','scene/hero.html','scene/hero.js','scene/hero-pcm.js','scene/hero.css','scene/scenes.js','scene/project.json','scene/Three-LICENSE.txt'];
const scripts=['tools/coach/views.json','tools/coach/rock.json','tools/home-icon.mjs','tools/coach/raster.mjs','tools/build-screen.mjs','tools/build-wallpaper.mjs','tools/coach/pack.mjs','tools/coach/controller.mjs',
  'tools/coach/camera.mjs','tools/coach/sources.json',
  ...['index.html','preferences.html','preferences.css','preferences.js','hero.html','hero.js','hero-pcm.js','hero.css','home-config.js','project.json','library.js','journey.js','weather.js','coach-data.js','scenery.js','tree-data.js','woodland.js','excursions.js','landmarks.js','vistas.js','plateau.js','balloons.js','rock-profiles.js','outcrops.js','coast.js','timepiece.js','linen.js','window-controls.js','table-motion.js','carriage.js','seating.js','hearth.js','hero-rig.js','hero-marks.js','hero-steps.js','hero-tricks.js','hero-board.js','hero-ride.js','hero-rod.js','hero-props.js','hero-action.js','hero-seat.js','table-objects.js','passage.js','placement.js','equipment.js','dualsense.js','objects.js','alcove.js','recess.js','link.js','picker.js','projection.js','wallpaper.js'].map(s=>'tools/wallpaper/'+s),
  'tools/home-objects.json','tools/cache-props.mjs',
  ...native.map(f=>'server/'+f),
  ...['set-art','release-scene','studio-light','room-layout','feature-rail','studio-sets',
  'player-motion','listening-room','record','classic-face','classic-player','desktop-deck'].map(s=>'dist/'+s+'.js'),
  'server/materials.mjs','server/HomeScreen.manifest','package-lock.json'];
async function digest(folder,files){
  const sh=createHash('sha256');
  for(const name of files){
    const filename=join(folder,name);
    if(!(await lstat(filename)).isFile())throw Error('Unexpected file in the wallpaper build');
    sh.update(name).update(await readFile(filename));
  }
  return sh.digest('hex');
}
async function installedDigest(dir,files,materials){
  const resources=join(dir,'scene','res');
  if(!(await lstat(resources)).isDirectory())throw Error('Unexpected resource folder');
  const names=(await readdir(resources)).sort();
  if(!names.length||names.length>80||names.some(f=>!/^[-a-z0-9.]+\.js$/i.test(f)&&!materials.includes(f))||
    !materials.every(f=>names.includes(f)))throw Error('Unexpected wallpaper resources');
  return await digest(dir,[...files,...names.map(f=>'scene/res/'+f)])+JSON.stringify(await verifyObjects(dir));
}
async function verifyObjects(folder){
  const list=JSON.parse(await readFile(join(root,'tools','home-objects.json'),'utf8'));
  const objects=join(folder,'scene','objects');
  const dirs=await readdir(objects).catch(e=>{if(e.code==='ENOENT')return [];throw e;});
  for(const name of dirs){
    if(!Object.hasOwn(list,name)||!(await lstat(join(objects,name))).isDirectory())throw Error('Unknown prop folder');
    for(const [part,{sha256}] of Object.entries(list[name])){
      const path=join(objects,name,part);
      if(!(await lstat(path)).isFile()||hash(await readFile(path))!==sha256)throw Error('Unexpected prop data');
    }
  }
  return dirs.sort();
}
async function sdkFiles(out,online){
  const data=await readFile(sdk).catch(()=>null);
  if(!data){
    if(!online)throw Error('Install the Windows wallpaper first.');
    const reply=await fetch(url,{redirect:'error',signal:AbortSignal.timeout(90000)});
    if(!reply.ok||Number(reply.headers.get('content-length'))>20*1024**2)throw Error('Cannot obtain the WebView2 SDK');
    const bytes=Buffer.from(await reply.arrayBuffer());
    if(hash(bytes)!==expected)throw Error('WebView2 package digest mismatch');
    await writeFile(sdk,bytes,{flag:'wx'});
  }else if(hash(data)!==expected)throw Error('Unexpected WebView2 package, kept on disk.');
  // Only four fixed files from the hash-checked Microsoft package. Do
  // not run package scripts or extract paths supplied by the archive.
  const ps=join(process.env.SystemRoot,'System32/WindowsPowerShell/v1.0/powershell.exe');
  const env={...process.env,GOSTER_SDK:sdk,GOSTER_DLLS:out};
  for(const k of Object.keys(env))if(k.toLowerCase()==='psmodulepath')delete env[k];
  const code="$ErrorActionPreference='Stop';Add-Type -AssemblyName System.IO.Compression.FileSystem;"+
    "$p=[IO.Compression.ZipFile]::OpenRead($env:GOSTER_SDK);try {"+
    "foreach($n in 'lib/net462/"+core+"','runtimes/win-x64/native/WebView2Loader.dll','LICENSE.txt','NOTICE.txt'){"+
    "$path=Join-Path $env:GOSTER_DLLS ([IO.Path]::GetFileName($n));"+
    "[IO.Compression.ZipFileExtensions]::ExtractToFile($p.GetEntry($n),$path);"+
    "if($n -like '*.dll'){$s=Get-AuthenticodeSignature -LiteralPath $path;"+
    "if($s.Status -ne 'Valid' -or $s.SignerCertificate.Subject -notmatch 'Microsoft Corporation'){throw 'Unverified WebView2 runtime'}}}"+
    "} finally {$p.Dispose()}";
  await run(ps,['-NoProfile','-NonInteractive','-Command',code],{windowsHide:true,timeout:45000,env});
}
async function compile(folder){
  const framework=join(process.env.SystemRoot,'Microsoft.NET/Framework64/v4.0.30319');
  const refs=['System.Windows.Forms.dll','System.Drawing.dll','System.Web.Extensions.dll','Accessibility.dll',
    join(folder,core)];
  const icon=join(folder,'GosterHome.ico');
  await writeFile(icon,homeIcon(),{flag:'wx'});
  try{
    await run(join(framework,'csc.exe'),['/nologo','/target:winexe','/platform:x64','/optimize+',
      '/win32icon:'+icon,'/resource:'+icon+',GosterHome.ico',
      '/win32manifest:'+join(root,'server','HomeScreen.manifest'),
      '/out:'+join(folder,'GosterScreen.exe'),...refs.map(r=>'/reference:'+r),
      ...native.map(s=>join(root,'server',s))],{windowsHide:true,timeout:35000});
  }catch(e){throw Error(e.stdout||'Failed to compile desktop renderer');}
}
export async function screenBuild({online=false}={}){
  if(process.platform!=='win32'||process.arch!=='x64')throw Error('Windows x64 is required.');
  const pack=await readdir(join(cache,'HomeObjects')).catch(()=>[]);
  const photos=coachFiles(cache);
  const materials=[];
  for(const key of textures)if(!key.startsWith('wall-')&&key!=='wall.jpg'&&await studioMaterial(cache,key))materials.push(key);
  const files=[...products,...photos.map(s=>'scene/coach/'+s)];
  const id=hash(await digest(root,scripts)+JSON.stringify(pack.sort())+JSON.stringify(materials)+
    await digest(join(cache,'HomeStudio'),photos)).slice(0,20);
  const home=join(cache,'Desktop');
  await mkdir(home,{recursive:true});
  if(!(await lstat(home)).isDirectory())throw Error('Unexpected desktop runtime folder');
  const dir=join(home,id);
  if(!(await stat(dir).catch(()=>null))){
    const tmp=join(home,'building-'+randomUUID());
    await mkdir(tmp);
    await sdkFiles(tmp,online);
    await compile(tmp);
    const {bundle}=await import('./build-wallpaper.mjs');
    await bundle(join(tmp,'scene'),{materials:true,native:true});
    await writeFile(join(tmp,'digest.txt'),await installedDigest(tmp,files,materials));
    await rename(tmp,dir);
  }
  if(!(await lstat(dir)).isDirectory()||await installedDigest(dir,files,materials)!==await readFile(join(dir,'digest.txt'),'utf8'))
    throw Error('Installed wallpaper files differ. They were left untouched.');
  return {id,dir,exe:join(dir,'GosterScreen.exe')};
}
if(resolve(process.argv[1]||'.')===fileURLToPath(import.meta.url)){
  const result=await screenBuild({online:process.argv.includes('--install')});
  console.log('Verified Windows desktop build',result.id);
}
