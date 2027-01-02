// Local wallpaper supervisor. There is no network endpoint, cookie, public
// token, raw command, file path or writable library operation in the view.
import {createInterface} from 'node:readline';
import {spawn} from 'node:child_process';
import {workMode} from './home-work.mjs';
import {settingsAt,addonSettings,panelAction} from '../tools/home-options.mjs';
export {panelAction};
import {windowsAppearance,startDesktopStyles} from '../tools/windows-look.mjs';
import {existsSync} from 'node:fs';
import {join} from 'node:path';
import {backgrounds} from './backgrounds.mjs';
import {heroDesk} from './hero.mjs';
import {windowClimate,validClimate} from './climate.mjs';
import {screenBuild} from '../tools/build-screen.mjs';
import {movies} from './library.mjs';
import {sleeve} from './sleeves.mjs';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
const require=createRequire(import.meta.url);
const identities=require('./ids.json');
const ru={window:{}};
runInNewContext(readFileSync(new URL('../dist/ru-data.js',import.meta.url),'utf8'),ru);
const stock=[...movies,...require('../dist/comedy.js').movies,...require('../dist/store-stock.js').movies,
  ...ru.window.GosterRU.map(m=>({...m,id:'imdb-'+m.imdbId}))];
const posterId=m=>identities[m.id]||m.imdbId||m.id;
const runtime=fileURLToPath(new URL('../.runtime/',import.meta.url));

const filmPattern=/^[a-z0-9][a-z0-9-]{0,119}$/i;
const gamePattern=/^[a-f0-9]{64}$/;
const allowed=(s,v)=>typeof v==='string'&&s.test(v);
const keys=(obj,fields)=>Object.keys(obj).every(k=>fields.includes(k));
const category=n=>n==='movies'||n==='games';
const choice=(n,id)=>category(n)&&allowed(n==='movies'?filmPattern:gamePattern,id);
export function deskAddress(section,id){
  if(section==='music'&&!id)return 'http://127.0.0.1:8080/#desktop/music';
  if(!choice(section,id))throw Error('Unknown selection');
  return 'http://127.0.0.1:8080/#'+(section==='movies'?'title=':'desktop/games/')+id;
}
async function openDesk(section,id){
  const url=deskAddress(section,id);
  const app=[
    join(process.env.ProgramFiles,'Google/Chrome/Application/chrome.exe'),
    join(process.env['ProgramFiles(x86)'],'Microsoft/Edge/Application/msedge.exe'),
  ].find(path=>existsSync(path));
  if(!app)throw Error('No local app');
  const child=spawn(app,['--start-maximized','--app='+url],{detached:true,stdio:'ignore'});
  await new Promise((resolve,reject)=>{child.once('spawn',resolve);child.once('error',reject);});
  child.unref();
}

function stats(s){
  if(!s||!Number.isFinite(s.rate))return;
  const result={};
  for(const k of ['rate','p95','max','width','height','limit','frames','calls','late','cpu','art','samples','objects','clip','figure']){
    if(Number.isFinite(s[k]))result[k]=Math.min(20000,Math.max(0,Math.round(s[k]*10)/10));
  }
  if(['awake','paused','movie','game','static','hidden','away','fullscreen','resting','scene','poster','web','video'].includes(s.mode))result.mode=s.mode;
  if(['desk','movies','games','peer','music'].includes(s.view))result.view=s.view;
  if(['classic','vinyl','deck','room'].includes(s.device))result.device=s.device;
  return result;
}

const unavailable=()=>{throw Error('Unavailable on the desktop');};
const safeArt=art=>art?.bytes?.length>48&&art.bytes.length<=8*1024*1024&&
  ['image/jpeg','image/png','image/webp'].includes(art.type);
export function desktopContent({home,offline,db,updates,films=stock,open=openDesk,now=Date.now,gamesChanged=()=>{},preferences,climate}){
  let scan,inventory,scanAt=-Infinity,spotlight,lastOpen=-Infinity,closed=false;
  const metrics=new Map();
  async function list(){
    if(inventory&&now()-scanAt<120000)return inventory;
    if(!scan)scan=(async()=>{
      const {games}=await home.command({action:'games'}).catch(()=>({games:[]}));
      const catalog=new Map(),posters=new Map(),seen=new Set();
      for(const m of [...films,...db.catalog()]){
        const number=posterId(m);
        if(!allowed(filmPattern,m.id)||!m.title||seen.has(number)||!offline.hasCover(number))continue;
        seen.add(number);posters.set(m.id,number);
        catalog.set(m.id,{id:m.id,title:m.title.slice(0,160),year:String(m.year||'').slice(0,4),
          kind:m.type==='series'?'Series':'Movie'});
      }
      const entries={movies:catalog,posters,games:new Map(games.filter(g=>g.cover&&g.title&&allowed(gamePattern,g.id))
        .map(g=>[g.id,{id:g.id,title:g.title,kind:g.store,wide:!g.portrait}]))};
      if(!closed)gamesChanged(home.gameLocations());
      inventory=entries;scanAt=now();return entries;
    })().finally(()=>{scan=null;});
    return scan;
  }
  let media,lastPoll=-Infinity,poll,failures=0,cover,controlling=false,transportUntil=-Infinity;
  const displayed=new Map();
  // Prefer the same playing session across Windows enumeration changes. A
  // paused player must yield as soon as another player actually starts.
  function choose(sessions=[]){
    const previous=media?.track;
    const active=sessions.filter(s=>s.playing);
    const candidates=active.length?active:sessions;
    return candidates.find(s=>s.id===previous?.id)||
      candidates.find(s=>s.player&&s.player===previous?.player)||candidates[0];
  }
  async function mediaInfo(refresh){
    // The caption fallback is cheap and needs to notice Chrome starting
    // even when Windows has stopped publishing sessions.
    const wait=[1400,1500,3500,8000,18000,45000][failures];
    const delay=refresh?1100:home.musicCaption?Math.min(3500,wait):wait;
    if(media&&now()-lastPoll<delay)return media;
    if(!poll)poll=(async()=>{
      const tab=await home.music?.snapshot();
      if(tab?.track.playing){
        lastPoll=now();failures=0;cover=null;
        return media={available:true,...tab};
      }
      const info=await home.command({action:'sessions'}).catch(()=>({available:false}));
      lastPoll=now();
      failures=info.available?0:Math.min(5,failures+1);
      const item=info.available&&choose(info.sessions);
      if(tab&&!item?.playing&&(!item||item.player==='Chrome'||item.player==='YouTube Music')){
        cover=null;failures=0;
        return media={available:true,...tab};
      }
      if(!item?.playing && home.musicCaption){
        const music=await home.musicCaption().catch(()=>undefined);
        if(music){
          cover=null;
          failures=0;
          return media={available:true,track:music};
        }
      }
      if(!item){
        cover=null;
        return media={available:!!info.available};
      }
      if(item.id!==cover?.id)cover={id:item.id,attempt:0,retry:0,image:''};
      return media={available:true,track:item};
    })().finally(()=>{poll=null;});
    return poll;
  }
  // Thumbnail providers often lag behind the title. Never make the first
  // title wait for one, or allow late artwork to cross a track change.
  function requestCover(entry){
    if(!entry||entry.image||entry.pending||entry.retry>now()||closed)return;
    entry.pending=true;
    home.command({action:'sleeve',id:entry.id}).then(result=>{
      if(!closed&&entry===cover)entry.image=result?.image||'';
    }).catch(()=>{}).finally(()=>{
      entry.retry=now()+[1800,5000,15000,45000][Math.min(3,entry.attempt++)];
      entry.pending=false;
    });
  }
  async function action(i,data){
    if(closed||!Number.isInteger(i)||i<0||i>=4||!data||typeof data!=='object'||Array.isArray(data))return unavailable();
    const {op,section,id}=data;
    if(op==='climate'&&climate&&validClimate(data))return climate(data);
    if((op==='options'||op==='change')&&preferences)return preferences(data);
    if(op==='list'&&keys(data,['op'])){
      const entries=await list();
      return {movies:[...entries.movies.values()],games:[...entries.games.values()]};
    }
    if(op==='media'&&keys(data,['op','id','refresh','needsArt'])&&
      (data.refresh===undefined||typeof data.refresh==='boolean')&&
      (data.needsArt===undefined||typeof data.needsArt==='boolean')){
      const nowPlaying=await mediaInfo(data.refresh);
      if(closed)return unavailable();
      if(nowPlaying.track&&!nowPlaying.track.caption)displayed.set(i,{id:nowPlaying.track.id,at:now(),extension:nowPlaying.track.extension});
      else displayed.delete(i);
      if(nowPlaying.track?.extension&&!data.needsArt&&data.id===nowPlaying.track.id)
        return {available:true,track:nowPlaying.track};
      if(nowPlaying.track&&cover?.id===nowPlaying.track.id&&(data.needsArt||data.id!==cover.id)){
        if(cover.image)return {...nowPlaying,image:cover.image};
        requestCover(cover);
      }
      return nowPlaying;
    }
    if(op==='transport'&&keys(data,['op','id','key'])){
      const seen=displayed.get(i);
      if(!seen||seen.id!==id||now()-seen.at>8000||controlling||now()<transportUntil||
        !allowed(gamePattern,id)||!['previous','toggle','next','pause','play'].includes(data.key))return unavailable();
      controlling=true;
      try{
        const tab=await home.music?.snapshot();
        if(!seen.extension&&tab?.track.playing)return unavailable();
        const active=seen.extension?tab?.track:choose((await home.command({action:'sessions'})).sessions);
        const button=['play','pause'].includes(data.key)?'toggle':data.key;
        if(closed||active?.id!==id||!active[button])return unavailable();
        if(data.key==='play'&&active.playing||data.key==='pause'&&!active.playing)return {ok:true};
        transportUntil=now()+310;
        // Only the session the user saw, once. The Windows helper checks
        // its opaque track identity again just before sending the command.
        const result=seen.extension?await home.music.control(button,id):await home.command({action:button,id});
        if(!result?.ok)return unavailable();
        return {ok:true};
      }finally{lastPoll=-Infinity;controlling=false;}
    }
    if(op==='status'&&keys(data,['op','section','id','stats'])){
      const sample=stats(data.stats);
      if(sample)metrics.set(i,{...sample,at:now()});
      if(choice(section,id)&&inventory?.[section].has(id)){
        spotlight={i,section,id,time:now()};
      }else if(spotlight?.i===i)spotlight=null;
      if(spotlight&&now()-spotlight.time>3500)spotlight=null;
      return {peer:spotlight&&spotlight.i!==i?{section:spotlight.section,id:spotlight.id}:null};
    }
    if(!keys(data,['op','section','id']))return unavailable();
    const exists=choice(section,id)&&inventory?.[section].has(id);
    if(op==='reverse'&&exists){
      if(section==='games'){
        const art=await home.art(id,'reverse');
        if(!safeArt(art))return {};
        return {image:'data:'+art.type+';base64,'+art.bytes.toString('base64')};
      }
      const key=inventory.posters.get(id);
      const wrap=await sleeve(runtime,key);
      return wrap?{image:'data:image/jpeg;base64,'+wrap.toString('base64'),wrap:true}:{};
    }
    if(op==='art'&&exists){
      const art=section==='movies'?offline.cover(inventory.posters.get(id)):await home.art(id);
      if(!safeArt(art))return unavailable();
      return {image:'data:'+art.type+';base64,'+art.bytes.toString('base64')};
    }
    if(op==='open'&&(exists||(section==='music'&&id===undefined))){
      if(now()-lastOpen<2200||updates.switching||closed)return unavailable();
      lastOpen=now();await open(section,id);
      return {ok:true};
    }
    return unavailable();
  }
  // Keep watch state here. The character panel only receives a suggestion.
  const companion={
    async choices(){
      const {movies,posters}=await list(),history={};
      const seen=db.snapshot().entries;
      const entries=[...films,...db.catalog()].map(m=>{
        const value=seen[m.id]?.value;
        if(value)history[m.id]={value:{rating:value.rating,status:value.status,inspo:value.inspo,watchlist:value.watchlist}};
        return {id:m.id,ref:posterId(m),title:m.title,year:m.year,type:m.type,
          category:m.category,shelf:m.shelf,genres:m.genres,cast:m.cast,
          missing:!movies.has(m.id)||!posters.has(m.id)};
      });
      const progress=db.items().filter(x=>x.position>0&&x.position<x.duration).map(({id})=>({id,active:true}));
      return {entries,history,progress};
    },
    async cover(id){
      if(!(await list()).movies.has(id))return;
      const art=offline.cover(inventory.posters.get(id));
      if(safeArt(art)&&art.bytes.length<=1100000)return 'data:'+art.type+';base64,'+art.bytes.toString('base64');
    },
    async open(id){
      if(!(await list()).movies.has(id))return unavailable();
      return action(0,{op:'open',section:'movies',id});
    }
  };
  return {action,companion,playing:async()=>!!(await mediaInfo(true))?.track?.playing,close(){closed=true;cover=media=null;metrics.clear();displayed.clear();},snapshot(i){
    if(!metrics.has(i))return {};
    const {at,...sample}=metrics.get(i);return {...sample,age:Math.round((now()-at)/1000)};
  }};
}

// Start only from a locally installed, opted-in PC host. Requests between
// C# and Node use inherited pipes. No persistent per-title data is written.
export function wallpaperDesk(options){
  const {directory,player,build=screenBuild,launch=spawn}=options;
  const preferences=options.preferences||addonSettings(directory);
  const appearance=windowsAppearance(directory);
  const climate=options.climate||windowClimate();
  let stylesChecked=false;
  const work=workMode(v=>send(worker,{cmd:'work',...v}),launch);
  let surfaces,released=Promise.resolve();
  let worker,retiring,content,guest,closing=false,working=false,active,watch,busy,startup,buildId,layout=[],dock,detail='';
  let attempt=0,resume=0,state='off',prior,identity,attachedAt;
  // Always honor Exit in memory, even if Windows session lookup or disk
  // access fails. Only the installed local host has a cross-restart latch.
  let dismissed=false,launchId,marker;
  function alreadyClosed(settings){
    try{return !!marker?.closed(settings);}catch{return false;}
  }
  // A maintenance restart can inherit the prior Exit without touching
  // preferences or turning off normal startup at the next Windows sign-in.
  let inheritExit=options.startClosed??(process.env.GOSTER_HOME_START_CLOSED==='1');
  // A verified, in-session app update can deliberately carry an active
  // request once. Normal starts, sign-in, user Exit and real off stay off.
  let resumeWork=options.resumeWork??(!!options.session&&process.env.GOSTER_HOME_RESUME_WORK==='1');
  if(options.session)delete process.env.GOSTER_HOME_RESUME_WORK;
  function leaveClosed(settings,record=false){
    resumeWork=false;
    launchId=settings?.launchId;dismissed=true;resume=attempt=0;detail='';
    if(record&&options.session){
      try{marker.record(settings);}catch{detail='exit-host-only';}
    }
    work.release();stop();state='exited';
  }
  function send(proc,packet){
    if(!proc||proc!==worker||proc.stdin.destroyed||!proc.stdin.writable)return null;
    return proc.stdin.write(JSON.stringify(packet)+'\n');
  }
  function stop(){
    clearTimeout(startup);clearInterval(busy);
    if(surfaces){released=surfaces.close().catch(()=>{});surfaces=null;}
    if(worker){
      const child=worker;
      guest?.close();guest=null;
      worker=null;content?.close();content=null;
      // A failed view can still own the Windows lease during shutdown.
      // Do not try to launch another renderer while this one is unwinding.
      if(child.pid&&child.exitCode===null&&child.signalCode==null){
        retiring=child;
        const retired=()=>{
          child.off('exit',retired);child.off('close',retired);
          if(retiring===child)retiring=undefined;
        };
        child.once('exit',retired);child.once('close',retired);
        setTimeout(()=>{
          if(retiring===child&&child.exitCode===null&&child.signalCode==null&&!child.killed)child.kill();
        },3500).unref();
      }
      child.stdin.end('{"cmd":"stop"}\n');
    }
    state='off';layout=[];dock=undefined;identity=undefined;prior=undefined;
  }
  function trouble(error){
    detail=/^[\w-]{1,96}$/.test(error)?error:'initialization';
    // An immediate loss after the first frame still counts as a failed
    // start. A stable minute earns a quick first retry again.
    if(state==='running'&&Date.now()-attachedAt>=60000)attempt=0;
    stop();state='retry';
    resume=Date.now()+Math.min(60000,1400*2**Math.min(6,attempt++));
  }
  async function begin(settings){
    state='starting';detail='';
    await released;
    const result=await build();
    if(closing)return;
    if(alreadyClosed(settings)){leaveClosed(settings);return;}
    buildId=result.id;
    const child=launch(result.exe,[],{cwd:result.dir,windowsHide:true,stdio:['pipe','pipe','ignore']});
    worker=child;
    const lost=()=>{if(worker===child&&!closing)trouble(detail||'renderer-exit');};
    child.once('exit',lost);child.once('error',lost);
    child.stdin.on('error',lost);child.stdout.on('error',lost);
    startup=setTimeout(()=>{if(worker===child)trouble('timeout');},45000).unref();
    // A validated selection targets the existing foreground WebView.
    // The child independently checks the section and catalogue id.
    const open=options.open||((section,id)=>{
      if(state!=='running'||send(child,{cmd:'library',page:section,id})===null)throw Error('Library unavailable');
    });
    const client=content=desktopContent({...options,open,preferences,climate,gamesChanged:info=>send(child,{cmd:'games',...info})});
    const gallery=surfaces=backgrounds({directory,send:message=>send(child,message)});
    if(options.companion){
      try{guest=heroDesk({send:message=>send(child,message),library:client.companion,media:client.playing});}catch{guest=null;}
    }
    const friend=guest;
    let pending=0;
    createInterface({input:child.stdout}).on('line',async line=>{
      if(child!==worker||closing||line.length>654000)return;
      let msg;
      try{msg=JSON.parse(line);}catch{return;}
      if(msg?.kind==='hero'&&friend&&typeof msg.json==='string'&&pending<24){
        let data;
        try{data=JSON.parse(msg.json);}catch{return;}
        if(line.length>6000&&data?.op!=='draft')return;
        pending++;
        try{await friend.chat(data);}finally{pending--;}
        return;
      }
      if(line.length>6000)return;
      if(msg?.kind==='voice'&&friend){
        if(Number.isSafeInteger(msg.i))friend.voiceResult(msg.i,msg.flag===true);
        return;
      }
      if(msg?.kind==='presence'&&friend){
        if(typeof msg.mode==='string')friend.presence(msg.mode,msg.flag===true);
        return;
      }
      if(msg?.kind==='work'&&state==='running'){
        work.request(msg.flag,result);return;
      }
      if(msg?.kind==='exit'){
        if(state==='running'&&Object.keys(msg).length===1){
          leaveClosed(active,true);
        }
        return;
      }
      if(!msg||typeof msg!=='object')return;
      if(msg.kind==='error'){trouble(msg.code);return;}
      if(msg.kind==='decode'){gallery.decoded(msg.i,msg.id,msg.ok===true,msg.token);return;}
      if(msg.kind==='dock'&&state==='running'){dock=msg.dock;return;}
      if(msg.kind==='settingsWindow'&&identity&&state==='running'){
        identity.button=msg.button===true;return;
      }
      if(msg.kind==='attached'&&Array.isArray(msg.screens)){
        if(!msg.screens.length||msg.screens.some(s=>!s.attached))return trouble('placement');
        clearTimeout(startup);
        if(state!=='running')attachedAt=Date.now();
        state='running';layout=msg.screens;dock=msg.dock;
        if(resumeWork){resumeWork=false;work.request(true,result);}
        else if(Object.values(work.state()).some(Boolean))work.publish();
        friend?.attach();
        identity={tray:msg.tray===true,button:msg.button===true,startedMinimized:msg.minimized===true};
        if(!stylesChecked&&options.session){stylesChecked=true;void startDesktopStyles(directory);}
        gallery.start(layout).then(()=>{
          if(worker!==child||closing)return;
          const {i,state}=gallery.snapshot();
          if(state.wide==='local'&&state.seat==='local')return;
          send(child,{cmd:'send',i,json:JSON.stringify({type:'backdropState',state})});
        }).catch(()=>{if(worker===child)detail='background-fallback';});
        return;
      }
      if(msg.kind==='panel'&&Number.isSafeInteger(msg.i)&&typeof msg.json==='string'&&pending<24){
        const {i}=msg;
        let seq,data;
        try{({seq,data}=JSON.parse(msg.json));}catch{return;}
        if(!Number.isSafeInteger(seq))return;
        pending++;
        try{
          const result=['heroOptions','heroChange','heroChat'].includes(data?.op)?
            (friend?friend.panel(data):{available:false}):await panelAction(data,preferences,gallery,appearance);
          if(data.op==='change')reconcile();
          if(data.op==='background'){
            const snap=gallery.snapshot();
            send(child,{cmd:'send',i:snap.i,json:JSON.stringify({type:'backdropState',state:snap.state})});
          }
          send(child,{cmd:'panel',i,json:JSON.stringify({seq,result})});
        }catch{send(child,{cmd:'panel',i,json:JSON.stringify({seq,error:true})});}
        finally{pending--;}
        return;
      }
      if(msg.kind==='settings'){
        const data=msg.name?{op:'change',name:msg.name,value:msg.value}:{op:'options'};
        const values=await preferences(data).catch(()=>null);
        if(!msg.name&&values)send(child,{cmd:'menu',dock:values.dock,bar:values.bar,all:values.all});
        if(msg.name&&values)reconcile();
        return;
      }
      if(msg.kind!=='request'||!Number.isInteger(msg.i)||typeof msg.json!=='string'||pending>=24)return;
      const i=msg.i;
      let seq,data;
      try{({seq,data}=JSON.parse(msg.json));}catch{return;}
      if(!Number.isSafeInteger(seq))return;
      pending++;
      try{
        const isPicker=['backdrops','star','background','preview'].includes(data?.op);
        const result=await (isPicker?gallery.action(i,data):data?.op==='hero'&&friend?friend.desk(i,data):client.action(i,data));
        if(data?.op==='change')reconcile();
        send(child,{cmd:'send',i,json:JSON.stringify({seq,result})});
      }catch{send(child,{cmd:'send',i,json:JSON.stringify({seq,error:true})});}
      finally{pending--;}
    });
    const commit=options.updates?.installed;
    send(child,{cmd:'init',profile:join(runtime,'screen-profile'),mode:'desktop',
      version:/^[a-f0-9]{40}$/.test(commit)?commit.slice(0,8):'',hideMissing:settings.hideMissing===true,
      dock:settings.dock===true,bar:settings.bar===true});
    function activity(){
      const s=player.active;
      const activity=s&&!s.preparing&&!s.paused?'movie':'';
      if(activity!==prior){prior=activity;send(child,{cmd:'activity',activity});}
    }
    busy=setInterval(activity,600).unref();activity();
  }
  async function reconcile(){
    if(working||closing)return;
    working=true;
    try{
      const settings=await settingsAt(directory);
      if(closing)return;
      if(settings?.version!==1||settings.enabled!==true){inheritExit=dismissed=resumeWork=false;active=null;resume=attempt=0;work.release();stop();return;}
      if(marker===undefined&&options.session){
        try{marker=await options.session();}catch{marker=null;}
        if(closing)return;
      }
      if(inheritExit){inheritExit=false;active=settings;leaveClosed(active,true);return;}
      if(dismissed&&settings.launchId===launchId)return;
      if(alreadyClosed(settings)){active=settings;leaveClosed(active);return;}
      if(settings.launchId!==active?.launchId)resume=attempt=0;
      dismissed=false;
      if(worker&&active?.dock!==settings.dock){
        send(worker,{cmd:'dock',flag:settings.dock===true});
        if(dock)dock.enabled=settings.dock===true;
      }
      if(worker&&active?.hideMissing!==settings.hideMissing)send(worker,{cmd:'shortcuts',flag:settings.hideMissing===true});
      if(worker&&active?.bar!==settings.bar)send(worker,{cmd:'bar',flag:settings.bar===true});
      active=settings;
      if(!worker&&!retiring&&Date.now()>=resume)await begin(settings);
    }catch{if(!closing)trouble('build');}
    finally{working=false;}
  }
  return {
    start(){
      if(watch||closing)return;
      watch=setInterval(reconcile,2500).unref();reconcile();
    },
    report(){return {state,...(work.state().flag?{workMode:true}:{}),stopping:!!retiring,build:buildId,detail,dock,identity,...(guest?{voice:guest.output()}:{}),bar:active?.bar===true,screens:layout.map((s,i)=>({...s,...content?.snapshot(i),background:surfaces?.report(i)}))};},
    close(){closing=true;clearInterval(watch);stop();return Promise.all([released,work.close()]);},
  };
}
