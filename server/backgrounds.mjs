// Native-only background picker. Local Workshop content never enters the
// movie HTTP server. The view receives opaque ids and bounded image previews.
import {createHash,randomUUID} from 'node:crypto';
import {lstat,readdir,readFile,writeFile,rename,realpath,open} from 'node:fs/promises';
import {resolve,dirname,basename,join,relative,isAbsolute,normalize,sep} from 'node:path';
import {sceneSource,webSource} from './scene-source.mjs';
import {steamPath} from './desktop.mjs';

const digest=s=>createHash('sha256').update(s).digest('hex');
const goodKey=k=>typeof k==='string'&&/^[a-f0-9]{64}$/.test(k);
const cleanName=s=>typeof s==='string'&&s.length<236&&s!=='.'&&s!=='..'&&
  !/[\\/:*?"<>|\u0000-\u001f]/.test(s)&&!/[\s.]$/.test(s);
const bad=()=>{throw Error('Unavailable desktop background');};
const noFile=e=>{if(e.code!=='ENOENT')throw e;};
const folder=async path=>(await lstat(path).catch(noFile))?.isDirectory();
const regular=async(path,limit=Infinity)=>{
  const f=await lstat(path).catch(noFile);
  return f?.isFile()&&f.size>0&&f.size<=limit;
};
const readJSON=async path=>{
  if(!await regular(path,4*1024**2))return null;
  const j=JSON.parse((await readFile(path,'utf8')).replace(/^\uFEFF/,''));
  return j&&typeof j==='object'&&!Array.isArray(j)?j:null;
};
const inside=(a,b)=>{
  const rel=relative(a,b);
  return rel!==''&&rel!=='..'&&!rel.startsWith('..'+sep)&&!isAbsolute(rel);
};
async function child(root,sub){
  if(!cleanName(sub))return null;
  const d=join(root,sub);
  if(!await folder(d)||!inside(root,await realpath(d)))return null;
  return d;
}
const title=(s,fallback)=>String(s||'').replace(/\[[^\]]{0,42}\]/g,' ')
  .replace(/[\x00-\x1f\u202a-\u202e\u2066-\u2069]/g,' ').replace(/\s+/g,' ').trim().slice(0,108)||fallback;
async function project(root,name,source){
  const path=await child(root,name);
  if(!path)return;
  const manifest=join(path,'project.json'),j=await readJSON(manifest);
  if(!j||source==='mine'&&/goster\s*home/i.test(j.title))return;
  const id=digest(normalize(path).toLowerCase());
  let type=String(j.type||'').toLowerCase();
  if(!type&&j.official&&/\.json$/i.test(j.file))type='scene';
  const preview=cleanName(j.preview)&&/\.(?:png|gif|jpe?g|webp)$/i.test(j.preview)?join(path,j.preview):null;
  const base={id,path,manifest,source,preview,title:title(j.title,'Untitled'),type};
  if(!type&&/^\d{1,16}$/.test(j.dependency)&&j.preset&&source==='steam')
    return {...base,type:'preset',dependency:String(j.dependency)};
  const ext={scene:/\.json$/i,video:/\.mp4$/i,web:/\.html?$/i};
  if(!Object.hasOwn(ext,type)||!cleanName(j.file)||!ext[type].test(j.file))return;
  const file=type==='scene'&&await regular(join(path,'scene.pkg'))?join(path,'scene.pkg'):join(path,j.file);
  if(!await regular(file))return;
  if(type==='video'){
    const f=await open(file,'r');
    try{
      const head=Buffer.alloc(12);
      await f.read(head,0,12,0);
      if(head.toString('ascii',4,8)!=='ftyp')return;
    }finally{await f.close();}
  }
  return {...base,file};
}
async function steamFolders(steam){
  const config=join(steam,'steamapps','libraryfolders.vdf');
  const roots=new Set([resolve(steam)]);
  if(await regular(config,1400000)){
    for(const [,v] of (await readFile(config,'utf8')).matchAll(/"path"\s+"([^"\r\n]+)"/g)){
      const p=v.replaceAll('\\\\','\\');
      if(/^[a-z]:[\\/]/i.test(p)&&roots.size<24)roots.add(resolve(p));
    }
  }
  return [...roots].map(p=>join(p,'steamapps'));
}
export async function scanBackgrounds(steam){
  const maps=new Map(),library=new Map(),presets=[];
  let engine;
  async function scan(path,source){
    if(!await folder(path))return;
    const root=await realpath(path);
    const subs=(await readdir(root,{withFileTypes:true})).filter(d=>d.isDirectory()&&
      (source!=='steam'||/^\d{1,16}$/.test(d.name))).slice(0,4000);
    for(let n=0;n<subs.length;n+=12){
      const rows=await Promise.all(subs.slice(n,n+12).map(d=>project(root,d.name,source).catch(()=>null)));
      for(const row of rows){
        if(!row)continue;
        if(row.dependency){presets.push(row);continue;}
        maps.set(row.id,row);
        if(source==='steam')library.set(basename(row.path),row);
      }
    }
  }
  for(const apps of await steamFolders(steam??await steamPath())){
    const dir=join(apps,'common','wallpaper_engine');
    if(!engine&&await folder(dir)&&await regular(join(dir,'wallpaper64.exe'))){
      engine=await realpath(dir);
      await scan(join(engine,'projects','defaultprojects'),'included');
      await scan(join(engine,'projects','myprojects'),'mine');
    }
    await scan(join(apps,'workshop','content','431960'),'steam');
  }
  for(const p of presets){
    const src=library.get(p.dependency);
    if(src)maps.set(p.id,{...p,file:src.file,base:src});
  }
  return {engine,maps};
}
export async function thumbnail(item){
  if(!item?.preview||!await folder(item.path)||!inside(item.path,await realpath(item.preview))||
      !await regular(item.preview,1600000))return {};
  const b=await readFile(item.preview);
  const kind=b.subarray(0,4).equals(Buffer.from('89504e47','hex'))?'png':
    b[0]===255&&b[1]===216&&b[2]===255?'jpeg':b.toString('ascii',0,4)==='GIF8'?'gif':
    b.toString('ascii',8,12)==='WEBP'?'webp':'';
  return kind?{image:'data:image/'+kind+';base64,'+b.toString('base64')}:{};
}

// File paths stay on the private pipe between Node and the native host.
// Neither the browser UI nor the movie server can supply a path or command.
const same=(a,b)=>!!a&&!!b&&resolve(a).toLowerCase()===resolve(b).toLowerCase();
async function save(path,data){
  const tmp=path+'.'+randomUUID();
  await writeFile(tmp,JSON.stringify(data),{flag:'wx',mode:0o600});
  await rename(tmp,path);
}
const targets=['wide','seat'];
const defaults=()=>({wide:'local',seat:'local',stars:[]});
export function backgrounds({directory,send,scan=scanBackgrounds,timeout=12000}){
  const storage=join(directory,'home-backgrounds.json');
  const selected=defaults(),modes={wide:'native',seat:'native'},shown={wide:'local',seat:'local'};
  let screens=[],catalog,loading,controller=-1,closed=false;
  let tail=Promise.resolve(),lastScan=0,selecting=false,started=false;
  const queued=operation=>{
    const result=tail.then(operation);
    tail=result.catch(()=>{});
    return result;
  };
  const pending=new Map(),active=new Map();
  function allowed(data){
    return data&&typeof data==='object'&&!Array.isArray(data)&&
      Object.keys(data).every(k=>['op','id','side','on'].includes(k));
  }
  async function inventory(){
    if(catalog&&Date.now()-lastScan<60000)return catalog;
    if(!loading)loading=scan().then(list=>{catalog=list;lastScan=Date.now();return list;}).finally(()=>{loading=null;});
    return loading;
  }
  function panel(side){return side==='seat'?screens.findIndex((s,i)=>i>0&&s.portrait):0;}
  const current=()=>({...shown,stars:selected.stars.slice(),left:panel('seat')>0,modes:{...modes}});
  async function inform(i,id,config){
    if(i<0||closed)return bad();
    const ack=config.mode!=='native';
    const token=randomUUID().replaceAll('-','');
    await new Promise((ok,fail)=>{
      let timer;
      const done=success=>{
        clearTimeout(timer);pending.delete(i);
        if(success)ok();else fail(Error('Background unavailable'));
      };
      if(ack){
        timer=setTimeout(()=>done(false),timeout);
        pending.set(i,{id,token,done});
      }
      try{
        if(send({cmd:'background',i,id,token,page:config.plan?.page,...config})===null)done(false);
        else if(!ack)done(true);
      }catch{done(false);}
    });
    if(closed)return bad();
    if(ack)active.set(i,{id,token});
    else active.delete(i);
  }
  async function validate(item){
    if(!item||!await folder(item.path)||!same(item.path,await realpath(item.path)))return bad();
    const again=await project(dirname(item.path),basename(item.path),item.source);
    if(!again||again.type!==item.type||again.dependency!==item.dependency)return bad();
    if(item.base)await validate(item.base);
    else if(!same(again.file,item.file))return bad();
    return again.dependency?{...again,base:item.base}:again;
  }
  async function apply(side,id){
    const i=panel(side);
    if(i<0||!targets.includes(side)||closed)return bad();
    let config={mode:'native'};
    if(id!=='local'){
      if(!goodKey(id))return bad();
      const item=await validate((await inventory()).maps.get(id));
      const original=item.base||item;
      if(original.type==='video'){
        const stat=await lstat(original.file);
        config={mode:'video',parts:[{path:original.file,offset:0,length:stat.size}]};
      }else if(original.type==='web'){
        config=await webSource(item);
      }else if(original.type==='scene'){
        // Unsupported rigs and 3D-only projects retain their own preview.
        // Explicitly report this distinction to the user on the LCD.
        try{config=await sceneSource(item,catalog.engine);}
        catch{
          const preview=await thumbnail(item);
          if(!preview.image)return bad();
          config={mode:'poster',parts:[{path:item.preview,offset:0,length:(await lstat(item.preview)).size}]};
        }
      }else return bad();
    }
    await inform(i,id,config);
    modes[side]=config.mode;
    shown[side]=id;
  }
  const persist=()=>save(storage,selected);
  async function select(side,id){
    const previous=shown[side],saved=selected[side];
    if(!targets.includes(side)||panel(side)<0||id!=='local'&&!goodKey(id))return bad();
    if(id!=='local'&&!(await inventory()).maps.has(id))return bad();
    try{
      await apply(side,id);
      selected[side]=id;await persist();
    }catch(e){
      selected[side]=saved;
      if(!closed)await apply(side,previous).catch(()=>apply(side,'local').catch(()=>{}));
      throw e;
    }
    return current();
  }
  return {
    start(list){
      if(started)return tail;
      started=true;screens=list;controller=Math.max(0,panel('seat'));
      return queued(async()=>{
        const p=await readJSON(storage).catch(()=>null);
        for(const k of targets)if(goodKey(p?.[k]))selected[k]=p[k];
        selected.stars=Array.isArray(p?.stars)?[...new Set(p.stars.filter(goodKey))].slice(0,600):[];
        for(const k of targets){
          if(selected[k]==='local'||panel(k)<0)continue;
          try{await apply(k,selected[k]);}
          catch{
            // Keep the user's saved id if a Steam drive is offline.
            if(!closed)await apply(k,'local').catch(()=>{});
          }
        }
      });
    },
    async action(i,data){
      if(closed||!started||!allowed(data)||i!==controller||i<0||i>=screens.length)return bad();
      const {op,id,side}=data;
      if(op==='backdrops'){
        await tail;
        const rows=[...(await inventory()).maps.values()].map(({id,type,title,source})=>({id,type,title,source}));
        rows.sort((a,b)=>a.title.localeCompare(b.title,undefined,{numeric:true,sensitivity:'base'}));
        return {...current(),rows};
      }
      if(op==='preview'&&goodKey(id)){
        const item=(await inventory()).maps.get(id);
        if(!item)return bad();
        return thumbnail(item).catch(()=>({}));
      }
      if(op==='star'&&goodKey(id)&&typeof data.on==='boolean'){
        return queued(async()=>{
          if(!(await inventory()).maps.has(id))return bad();
          const before=selected.stars;
          selected.stars=before.filter(k=>k!==id);
          if(data.on)selected.stars=[id,...selected.stars].slice(0,600);
          try{await persist();}catch(e){selected.stars=before;throw e;}
          return current();
        });
      }
      if(op==='background'&&targets.includes(side)&&!selecting){
        selecting=true;
        try{return await queued(()=>select(side,id));}
        finally{selecting=false;}
      }
      return bad();
    },
    decoded(i,id,ok,token){
      const item=pending.get(i);
      if(item){if(item.id===id&&item.token===token)item.done(ok===true);return;}
      // A source may disappear after the first decoded frame. Fall back
      // on this screen without overwriting a recoverable saved choice.
      const clip=active.get(i);
      if(closed||ok!==false||!clip||clip.id!==id||clip.token!==token)return;
      return queued(async()=>{
        if(closed||active.get(i)!==clip)return;
        await apply(i===0?'wide':'seat','local');
        send({cmd:'send',i:controller,json:JSON.stringify({type:'backdropState',state:current()})});
      }).catch(()=>{});
    },
    snapshot(){return {i:controller,state:current()};},
    report(i){
      return i===0?modes.wide:i===panel('seat')?modes.seat:'native';
    },
    close(){
      closed=true;active.clear();
      for(const p of pending.values())p.done(false);
      return tail;
    }
  };
}
