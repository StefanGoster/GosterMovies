// Install a per-user native messaging target, never a forced extension.
// Chrome still requires the owner to load and approve the extension.
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {createHash,generateKeyPairSync,randomBytes} from 'node:crypto';
import {readFile,writeFile,rename,lstat,readdir,mkdir} from 'node:fs/promises';
import {join,dirname,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {sites,base,origins,nativeName} from './chrome-music/sites.mjs';
import {musicDirectory} from '../server/music-link.mjs';
import {png} from './coach/raster.mjs';
import {mark} from './home-icon.mjs';
const run=promisify(execFile);
const here=dirname(fileURLToPath(import.meta.url));
const key='HKCU\\Software\\Google\\Chrome\\NativeMessagingHosts\\'+nativeName;
const reg=(...args)=>run(join(process.env.SystemRoot,'System32/reg.exe'),args,{windowsHide:true,timeout:8000});
const hash=b=>createHash('sha256').update(b).digest('hex');
async function exists(path){try{return await lstat(path);}catch(e){if(e.code!=='ENOENT')throw e;}}
async function folder(path){
  if(!await exists(path))await mkdir(path);
  const f=await lstat(path);
  if(!f.isDirectory()||f.isSymbolicLink())throw Error('Unexpected music installation folder');
}
async function put(file,bytes){
  const target=await exists(file);
  if(target&&(!target.isFile()||target.isSymbolicLink()))throw Error('Unexpected installation file');
  const temp=file+'.'+randomBytes(6).toString('hex');
  await writeFile(temp,bytes,{flag:'wx',mode:0o600,flush:true});
  await rename(temp,file);
}
function origin(spki){
  return 'chrome-extension://'+hash(Buffer.from(spki,'base64')).slice(0,32)
    .replace(/[0-9a-f]/g,c=>String.fromCharCode(97+parseInt(c,16)))+'/';
}
export function extension(pub){
  const main=origins(base);
  return {
    manifest_version:3,name:'Goster Home · Music',version:'1.0.0',key:pub,minimum_chrome_version:'120',
    description:'Bring music titles, real cover art and playback controls to your local Goster Home desk.',
    incognito:'not_allowed',icons:{16:'16.png',48:'48.png',128:'128.png'},
    permissions:['nativeMessaging','scripting'],host_permissions:main,
    optional_host_permissions:[...new Set(Object.keys(sites).flatMap(origins))].filter(o=>!main.includes(o)),
    content_scripts:[{matches:[main[0]],js:['player.js']}],
    background:{service_worker:'worker.mjs',type:'module'},
    action:{default_title:'Goster Home music',default_popup:'choose.html'}
  };
}
export async function assemble(root){
  if(process.platform!=='win32'||!root)throw Error('Requires a Windows profile.');
  await folder(root);
  const file=join(root,'bridge.json'), dir=join(root,'Player'), manifest=join(root,'player.json');
  let config;
  if(await exists(file)){
    const f=await lstat(file);
    if(!f.isFile()||f.size>1000)throw Error('Unknown music configuration.');
    config=JSON.parse(await readFile(file,'utf8'));
    if(!/^GosterHome\.Music\.[a-f0-9]{48}$/.test(config.channel)||config.origin!==origin(config.pub))throw Error('Invalid player registration.');
  }else{
    if((await readdir(root)).length)throw Error('The music folder is already in use.');
    // Generate a stable unpacked extension ID for this PC. Only the public
    // bytes are kept. They do not authorize any network or account access.
    const pub=generateKeyPairSync('rsa',{modulusLength:2048}).publicKey.export({format:'der',type:'spki'}).toString('base64');
    config={origin:origin(pub),pub,channel:'GosterHome.Music.'+randomBytes(24).toString('hex')};
    await put(file,JSON.stringify(config));
  }
  await folder(dir);
  const source=join(here,'../server/MusicPort.cs');
  const exe=join(root,'Player-'+hash(await readFile(source)).slice(0,16)+'.exe');
  const build=exe+'.'+randomBytes(6).toString('hex')+'.exe';
  await run(join(process.env.SystemRoot,'Microsoft.NET/Framework64/v4.0.30319/csc.exe'),
    ['/nologo','/optimize+','/target:exe','/platform:x64','/reference:System.Web.Extensions.dll','/out:'+build,source],{windowsHide:true,timeout:20000});
  if((await exists(exe))?.isSymbolicLink())throw Error('Unexpected player path.');
  await rename(build,exe);
  for(const name of ['sites.mjs','player.js','worker.mjs','choose.html','choose.mjs']){
    await put(join(dir,name),await readFile(join(here,'chrome-music',name)));
  }
  for(const n of [16,48,128])await put(join(dir,n+'.png'),png(n,n,mark(n)));
  await put(join(dir,'manifest.json'),JSON.stringify(extension(config.pub),null,2));
  await put(manifest,JSON.stringify({name:nativeName,description:'Goster Home music controls',
    path:exe,type:'stdio',allowed_origins:[config.origin]},null,2));
  return {exe,dir,manifest,config};
}
async function install(mode){
  const root=musicDirectory();
  if(process.platform!=='win32'||!root)throw Error('Requires a Windows profile.');
  const manifest=join(root,'player.json');
  const current=await reg('query',key,'/ve').then(r=>r.stdout.trim(),e=>{if(e.code!==1)throw e;return '';});
  if(current&&!current.toLowerCase().endsWith(manifest.toLowerCase()))throw Error('Another player already owns this registration.');
  if(mode==='unlink'){
    if(current)await reg('delete',key,'/ve','/f');
    return;
  }
  if(mode!=='install')throw Error('Choose install or unlink.');
  await folder(dirname(root));
  const {dir}=await assemble(root);
  await reg('add',key,'/ve','/t','REG_SZ','/d',manifest,'/f');
  if(!(await reg('query',key,'/ve')).stdout.trim().endsWith(manifest))throw Error('Chrome music registration did not persist.');
  console.log('Chrome folder',dir);
}
if(resolve(process.argv[1]||'')===fileURLToPath(import.meta.url)){
  install(process.argv[2]).catch(e=>{console.error(e.stdout||e.message);process.exitCode=1;});
}
