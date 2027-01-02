// PC-local launcher. Only opaque, enumerated identities can reach this
// interface. No endpoint accepts an executable, URL, command or arguments.
import { execFile,spawn } from 'node:child_process';
import { promisify } from 'node:util';
import { createHash,randomBytes } from 'node:crypto';
import { dirname,join,basename,win32 } from 'node:path';
import { lstat,open,readFile,readdir,rename,unlink,writeFile } from 'node:fs/promises';
import { browserMusic } from './music-link.mjs';
import { buildMedia } from '../tools/build-media.mjs';

const exec=promisify(execFile);
const key=(...parts)=>createHash('sha256').update(JSON.stringify(parts)).digest('hex');
const label=value=>String(value??'').replace(/[\x00-\x1F\x7f\u202a-\u202e\u2066-\u2069]/gu,' ').trim().slice(0,180);
const idRE=/^[a-f0-9]{64}$/;
const tagRE=/^[a-z0-9_-]{1,90}$/i;
const drive=path=>typeof path==='string'&&/^[a-z]:[\\/]/i.test(path)&&!/[\x00-\x1f":*?<>|]/.test(path.slice(2));
const ordinary=(name)=>name&&!/[\x00-\x1f\\/:"*?<>|]/.test(name)&&name!=='.'&&name!=='..';
const reject=(message='That selection is unavailable. Refresh Goster Home.')=>Object.assign(Error(message),{status:422,code:'HOME'});
async function readSmall(file,max=1024*1024){
  const stat=await lstat(file);
  if(!stat.isFile()||stat.size>max)throw reject();
  return readFile(file,'utf8');
}
const names=dir=>readdir(dir).catch(()=>[]);
const directory=async dir=>(await lstat(dir).catch(()=>null))?.isDirectory();
const installed=async file=>(await lstat(file).catch(()=>null))?.isFile();

// Parse only scalar fields that the storefronts publish locally. In
// particular, ignore command lines, launch paths, launch options and users.
const field=(s,name)=>new RegExp('"'+name+'"\\s+"([^"\\r\\n]{1,400})"','i').exec(s)?.[1];
export function steamEntry(acf,appid) {
  if(!/^[1-9]\d{0,9}$/.test(appid)||field(acf,'appid')!==appid||!(Number(field(acf,'StateFlags'))&4))return;
  const title=label(field(acf,'name')),folder=field(acf,'installdir');
  if(!title||!ordinary(folder)||/^(?:Steamworks Common Redistributables|Steam Linux Runtime.*|SteamVR|Wallpaper Engine|Proton .*)$/i.test(title))return;
  return {id:key('Steam',appid),title,folder,store:'Steam',uri:'steam://rungameid/'+appid};
}
export function epicEntry(data) {
  const {CatalogNamespace,CatalogItemId,AppName,DisplayName}=data;
  const parts=[CatalogNamespace,CatalogItemId,AppName];
  if(!parts.every(p=>typeof p==='string'&&tagRE.test(p))||!label(DisplayName)||data.bIsIncompleteInstall||
    data.bIsApplication===false||data.bIsDLC||data.bIsPlugin||(data.MainGameAppName&&data.MainGameAppName!==AppName))return;
  const uri='com.epicgames.launcher://apps/'+parts.join('%3A')+'?action=launch&silent=true';
  return {id:key('Epic',...parts),title:label(DisplayName),store:'Epic',uri};
}
export async function steamPath() {
  try {
    const {stdout}=await exec(join(process.env.SystemRoot,'System32','reg.exe'),
      ['query','HKCU\\Software\\Valve\\Steam','/v','SteamPath'],{windowsHide:true,timeout:3500,maxBuffer:4096});
    const path=/SteamPath\s+REG_SZ\s+([^\r\n]+)/i.exec(stdout)?.[1]?.trim();
    if(drive(path))return win32.normalize(path);
  } catch {}
  return join(process.env['ProgramFiles(x86)']||'C:\\Program Files (x86)','Steam');
}
async function gameArt(steam,id) {
  const cache=join(steam,'appcache','librarycache'),sub=join(cache,id);
  if(!await directory(sub))return;
  // Steam also stores artwork inside per-asset revision folders. Only descend
  // one level, and never follow a link on the way to an artwork file.
  const files=await names(sub);
  const candidates=new Map(files.map(file=>[file,join(sub,file)]));
  for(const revision of files.filter(file=>/^[a-f0-9]{32,64}$/i.test(file)).slice(0,16)) {
    const folder=join(sub,revision);
    if(!await directory(folder))continue;
    for(const file of await names(folder))if(!candidates.has(file))candidates.set(file,join(folder,file));
  }
  const options=['library_600x900.jpg','library_capsule.jpg','library_600x900.png',
    ...[...candidates.keys()].filter(f=>/^[a-f\d]{32,64}\.(?:jpe?g|png)$/i.test(f)).slice(0,12),
    'library_header.jpg','header.jpg','library_hero.jpg','logo.png'];
  let best,front,wide,mark;
  for(const file of options) {
    const path=candidates.get(file);
    if(!path)continue;
    if(!await installed(path))continue;
    if(file==='logo.png')mark=path;
    // Hashed covers use the same dimensions as Steam's named capsule art.
    const portrait=/^library_(?:600x900|capsule)/.test(file);
    if(portrait){front??={path,portrait:true};continue;}
    if(/^[a-f\d]{32,64}\./i.test(file)) {
      const size=await dimensions(path).catch(()=>null);
      if(!size||size.w<168||size.h<70)continue;
      if(file.endsWith('.png')&&size.w>=400&&size.w>size.h&&size.w<1600){
        mark??=path;continue;
      }
      if(size.h>size.w*1.26){front??={path,portrait:true};continue;}
      if(size.w>=460&&size.w>size.h*1.55&&(!wide||size.w>wide.width))wide={path,width:size.w};
    }
    best??={path,portrait:false};
  }
  const jacket=front||best;
  if(jacket){
    const hero=candidates.get('library_hero.jpg')||wide?.path||candidates.get('header.jpg')||candidates.get('library_header.jpg');
    if(hero&&hero!==jacket.path&&await installed(hero))jacket.reverse={path:hero};
    if(mark&&mark!==jacket.path&&mark!==hero)jacket.logo={path:mark};
  }
  return jacket;
}
async function dimensions(path){
  const f=await open(path,'r');
  try {
    const b=Buffer.alloc(32768);
    const {bytesRead:n}=await f.read(b,0,b.length,0);
    if(n>=24&&b.readUInt32BE(0)===0x89504e47)return {w:b.readUInt32BE(16),h:b.readUInt32BE(20)};
    if(n<12||b.readUInt16BE(0)!==0xffd8)return;
    for(let i=2;i+9<n&&b[i]===255;){
      const tag=b[i+1],len=b.readUInt16BE(i+2);
      if(len<2||tag===0xda||tag===0xd9)break;
      if([0xc0,0xc1,0xc2].includes(tag))return {w:b.readUInt16BE(i+7),h:b.readUInt16BE(i+5)};
      i+=2+len;
    }
  } finally {await f.close();}
}
export async function scanGames({steam,epic}={}) {
  steam??=await steamPath();
  epic??=join(process.env.ProgramData,'Epic/EpicGamesLauncher/Data/Manifests');
  const rows=new Map(),paths=new Set([steam]);
  const vdf=await readSmall(join(steam,'steamapps','libraryfolders.vdf')).catch(()=>'');
  for(const [,value] of vdf.matchAll(/"path"\s+"([^"\r\n]+)"/g)){
    const folder=value.replaceAll('\\\\','\\');
    if(drive(folder)&&paths.size<24)paths.add(win32.normalize(folder));
  }
  for(const folder of paths){
    const dir=join(folder,'steamapps');
    const files=(await names(dir)).filter(s=>/^appmanifest_\d+\.acf$/.test(s)).slice(0,1500);
    for(const file of files) {
      try {
        const id=file.slice(12,-4);
        const row=steamEntry(await readSmall(join(dir,file)),id);
        if(!row||!await directory(join(dir,'common',row.folder)))continue;
        row.install=join(dir,'common',row.folder);
        row.art=await gameArt(steam,id);
        rows.set(row.id,row);
      } catch { /* Ignore an interrupted update or a game currently moving. */ }
    }
  }
  for(const file of (await names(epic)).filter(f=>f.endsWith('.item')).slice(0,1500)){
    try{
      const meta=JSON.parse((await readSmall(join(epic,file),4*1024**2)).replace(/^\uFEFF/,''));
      const row=epicEntry(meta);
      if(row&&drive(meta.InstallLocation)&&await directory(meta.InstallLocation)){
        row.install=meta.InstallLocation;rows.set(row.id,row);
      }
    }catch{}
  }
  return [...rows.values()];
}
async function cover(art) {
  if(!art||!await installed(art.path))return;
  const size=await dimensions(art.path).catch(()=>null);
  if(!size||size.w*size.h>12000000||!size.w||!size.h)return;
  const stat=await lstat(art.path);
  if(!stat.isFile()||stat.size>8*1024**2)return;
  const bytes=await readFile(art.path);
  return {bytes,type:bytes[0]===0x89?'image/png':'image/jpeg'};
}
// The file chooser runs separately. Only the media operations go
// through this private, serial pipe. No listening port or background service.
// An interrupted command is never retried, particularly a toggle or skip.
export function mediaBridge({build=buildMedia,idleMs=14000,timeoutMs=6500}={}){
  let pipe,waiting,expiry,serial=Promise.resolve(),closed=false;
  function discard(child){
    if(!child||pipe!==child)return;
    pipe=undefined;
    clearTimeout(expiry);
    if(waiting){
      clearTimeout(waiting.timer);
      waiting.reject(reject('Windows media controls are unavailable.'));
      waiting=undefined;
    }
    child.stdin.destroy();
    if(child.exitCode===null)child.kill();
  }
  function connect(file){
    const child=spawn(file,['watch'],{windowsHide:true,stdio:['pipe','pipe','ignore']});
    pipe=child;
    const failed=()=>discard(child);
    child.once('error',failed);
    child.once('exit',failed);
    child.stdin.on('error',failed);
    child.stdout.on('error',failed);
    child.stdout.setEncoding('utf8');
    let buffer='';
    child.stdout.on('data',chunk=>{
      if(child!==pipe)return;
      buffer+=chunk;
      if(!waiting||buffer.length>256*1024)return failed();
      if(!buffer.endsWith('\n'))return;
      let data;
      try{data=JSON.parse(buffer);}catch{return failed();}
      buffer='';
      clearTimeout(waiting.timer);
      waiting.resolve(data);
      waiting=undefined;
      expiry=setTimeout(failed,idleMs);
    });
  }
  async function request(command,id){
    if(closed)throw reject();
    if(command==='choose'){
      const {stdout}=await exec(await build(),['choose'],{windowsHide:true,timeout:180000,maxBuffer:16384});
      return JSON.parse(stdout);
    }
    const status=(command==='sessions'||command==='caption')&&id===undefined;
    if(!status&&(!['sleeve','toggle','previous','next'].includes(command)||typeof id!=='string'||!idRE.test(id)))throw reject();
    if(!pipe){
      const file=await build();
      if(closed)throw reject();
      connect(file);
    }
    const active=pipe;
    clearTimeout(expiry);
    return new Promise((resolve,reject)=>{
      waiting={resolve,reject,timer:setTimeout(()=>discard(active),timeoutMs)};
      active.stdin.write((status?command:command+' '+id)+'\n');
    });
  }
  return {
    send(command,id){
      if(command==='choose')return request(command,id);
      const pending=serial.then(()=>request(command,id));
      serial=pending.catch(()=>{});
      return pending;
    },
    close(){closed=true;discard(pipe);},
  };
}
export function publicSessions(data){
  if(!data?.available||!Array.isArray(data.sessions))return {available:false,sessions:[]};
  const sessions=data.sessions.filter(s=>s&&typeof s.id==='string'&&idRE.test(s.id)&&typeof s.title==='string').map(s=>({
    id:s.id,title:label(s.title),artist:label(s.artist),player:label(s.player),album:label(s.album),
    seconds:Number.isFinite(s.seconds)?s.seconds:0,duration:Number.isFinite(s.duration)?s.duration:0,
    playing:s.playing===true,toggle:s.toggle===true,previous:s.previous===true,next:s.next===true,
  })).filter(s=>s.title).slice(0,12);
  return {available:true,sessions};
}
async function fingerprint(file){
  if(!drive(file)||!file.toLowerCase().endsWith('.exe')||!await installed(file))throw reject();
  const stat=await lstat(file);
  return key(win32.normalize(file).toLowerCase(),stat.size,stat.mtimeMs);
}
async function launch(game) {
  if(game.uri&&!/^(?:steam:\/\/rungameid\/[1-9]\d{0,9}|com\.epicgames\.launcher:\/\/apps\/[a-z0-9_-]+%3A[a-z0-9_-]+%3A[a-z0-9_-]+\?action=launch&silent=true)$/i.test(game.uri))
    throw reject();
  if(!game.uri&&await fingerprint(game.file)!==game.id)throw reject('This game has changed. Link the updated game again.');
  const app=game.uri?join(process.env.SystemRoot,'explorer.exe'):game.file;
  const child=spawn(app,game.uri?[game.uri]:[],{
    shell:false,windowsHide:Boolean(game.uri),cwd:dirname(app),detached:true,stdio:'ignore',
  });
  await new Promise((resolve,reject)=>{child.once('error',reject);child.once('spawn',resolve);});
  child.unref();
}
export function windowsHome(privatePath,{scan=scanGames,send,run=launch,now=Date.now}={}) {
  const bridge=send?null:mediaBridge();
  const music=bridge&&process.platform==='win32'?browserMusic():undefined;
  send??=bridge.send;
  const listFile=join(privatePath,'home-games.json');
  let games=new Map(),linked=[],scanning,choosing=false,cooldown=0,media,last,until=0;
  async function loadLinked(){
    try {
      const list=JSON.parse(await readSmall(listFile));
      if(!Array.isArray(list)||list.length>200||list.some(g=>!drive(g?.file)||!idRE.test(g.id)||!g.title))throw reject();
      return list.map(({file,id,title})=>({file,id,title:label(title),store:'Linked'}));
    }catch(err){
      if(err.code==='ENOENT')return [];
      throw reject('The saved game list could not be read. Your original file is unchanged.');
    }
  }
  async function save(next) {
    if(next.length>200)throw reject('The linked game list is full. Unlink an older game first.');
    const temp=listFile+'.'+randomBytes(8).toString('hex')+'.tmp';
    try {
      await writeFile(temp,JSON.stringify(next),{flag:'wx',mode:0o600,flush:true});
      await rename(temp,listFile);
      linked=next;
    }finally{await unlink(temp).catch(()=>{});}
  }
  const list=()=>({games:[...games.values()].map(({id,title,store,art})=>({
    id,title,store,cover:art?'pc-art/'+id:null,portrait:!!art?.portrait,
    ...(art?.reverse?{reverse:'pc-art/'+id+'/reverse'}:{}),
      ...(art?.logo?{logo:'pc-art/'+id+'/logo'}:{}),
  })).sort((a,b)=>a.title.localeCompare(b.title,undefined,{numeric:true}))});
  async function scanAll(){
    if(!scanning)scanning=(async()=>{
      const rows=await scan();
      linked=await loadLinked();
      games=new Map([...rows,...linked].map(g=>[g.id,g]));
      return list();
    })().finally(()=>{scanning=null;});
    return scanning;
  }
  async function sessions(){
    if(last&&until>now())return last;
    if(!media)media=send('sessions').then(publicSessions,()=>({available:false,sessions:[]}))
      .then(value=>{last=value;until=now()+1100;return value;}).finally(()=>{media=null;});
    return media;
  }
  async function command(body) {
    if(!body||typeof body!=='object'||Array.isArray(body)||Object.keys(body).some(k=>!['action','id'].includes(k)))throw reject();
    const {action,id}=body;
    if(['games','sessions','choose'].includes(action)&&'id' in body)throw reject();
    if(action==='games')return scanAll();
    if(action==='sessions')return sessions();
    if(action==='sleeve'){
      if(typeof id!=='string'||!idRE.test(id)||!last?.sessions.some(s=>s.id===id))throw reject();
      const {image}=await send('sleeve',id);
      return {image:typeof image==='string'&&image.length<=214000&&/^\/9j\/[A-Za-z0-9+/]+=*$/.test(image)
        ?'data:image/jpeg;base64,'+image:''};
    }
    if(!['launch','choose','unlink','next','previous','toggle'].includes(action)||
       (action!=='choose'&&(typeof id!=='string'||!idRE.test(id))))throw reject();
    if(choosing||cooldown>now())throw reject('Please finish the current Windows action first.');
    if(action==='choose'||action==='unlink') {
      choosing=true;
      try {
        await scanAll();
        if(action==='choose') {
          const pick=await send('choose');
          if(pick.cancelled)return list();
          const {file}=pick;
          const chosen={file,title:label(pick.title)||basename(file,'.exe'),id:await fingerprint(file),store:'Linked'};
          await save([...linked.filter(g=>g.file.toLowerCase()!==file.toLowerCase()),chosen]);
        }else {
          if(!linked.some(g=>g.id===id))throw reject();
          await save(linked.filter(g=>g.id!==id));
        }
        return scanAll();
      }finally{choosing=false;}
    }
    if(action==='launch'){
      const game=games.get(id);
      if(!game)throw reject();
      cooldown=now()+2300;
      await run(game);
      return {requested:true};
    }
    // The helper compares an opaque session and track key again immediately
    // before control, so an unrelated new player cannot inherit an old click.
    if(!last?.sessions.some(s=>s.id===id&&s[action]))throw reject('The Windows player changed. Choose it again.');
    cooldown=now()+240;
    const result=await send(action,id);
    until=0;
    if(!result?.ok)throw reject('The player did not accept the command. Check the active player.');
    return {ok:true};
  }
  return {
    command, music, get busy(){return choosing;},
    // Private renderer only. Deliberately excluded from command() and its
    // HTTP routes, the session list, album art requests and transport keys.
    async musicCaption(){
      const result=await send('caption');
      const title=label(result?.title);
      if(!title||typeof result?.id!=='string'||!idRE.test(result.id))return;
      return {id:result.id,title,artist:'YouTube Music',player:'Chrome',playing:true,caption:true};
    },
    // Internal only. The foreground matcher gets paths over its private
    // pipe, never in the public game list or wallpaper responses.
    gameLocations:()=>({
      folders:[...games.values()].map(g=>g.install).filter(Boolean),
      linked:linked.map(g=>g.file),
    }),
    close(){music?.close();bridge?.close();last=undefined;},
    art:async (id,part)=>{
      const art=idRE.test(id)?games.get(id)?.art:null;
      return art?cover(part==='logo'?art.logo:part==='reverse'?art.reverse:art):null;
    },
  };
}
