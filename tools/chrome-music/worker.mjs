import {sites,base,source,nativeName,origins} from './sites.mjs';

// Only YouTube Music is on by default. Additional hosts are registered
// individually after an explicit permission prompt in the extension.
async function refresh(){
  const old=await chrome.scripting.getRegisteredContentScripts();
  for(const host of Object.keys(sites)){
    if(host===base)continue;
    const id='player-'+host.replaceAll('.','-');
    const had=old.some(x=>x.id===id);
    const ok=await chrome.permissions.contains({origins:origins(host)});
    if(had&&!ok)await chrome.scripting.unregisterContentScripts({ids:[id]});
    if(ok&&!had)await chrome.scripting.registerContentScripts([{id,matches:[origins(host)[0]],js:['player.js']}]);
    if(!ok)for(const [port,item] of players)if(item.host===host){drop(port);port.disconnect();}
  }
}
let edits=Promise.resolve();
const apply=()=>{edits=edits.then(refresh).catch(()=>{});};
chrome.runtime.onInstalled.addListener(apply);
chrome.runtime.onStartup.addListener(apply);
chrome.permissions.onAdded.addListener(apply);
chrome.permissions.onRemoved.addListener(apply);
const players=new Map();
let native, selected, checking, retry=0, lastImage, picture, sent, gaveUp=0, load, lastTry=0, pending;
const now=()=>Date.now();
const tell=(port,value)=>{try{port?.postMessage(value);}catch{}};
function drop(port){
  players.delete(port);
  if(selected===port)selected=null;
  if(pending?.port===port)pending=null;
  report();
}
function connect(){
  if(native||retry||!players.size)return;
  const link=native=chrome.runtime.connectNative(nativeName);
  link.onDisconnect.addListener(()=>{
    void chrome.runtime.lastError;
    if(native!==link)return;
    native=null;sent=null;
    retry=setTimeout(()=>{retry=0;report();},12500);
  });
  link.onMessage.addListener(data=>{
    if(link!==native||!data)return;
    if(data.query){sent=null;report();return;}
    if(!['toggle','previous','next'].includes(data.command)||!Number.isSafeInteger(data.request))return;
    const current=players.get(selected);
    if(!current||current.state?.id!==data.id||now()-current.time>6500||
      !current.state[data.command]||pending&&now()-pending.time<1800)return;
    pending={request:data.request,port:selected,time:now()};
    tell(selected,{command:data.command,id:data.id,request:data.request});
  });
}
async function artwork(url,signal){
  // Exact provider thumbnails only. No credentials, redirect following,
  // arbitrary page URLs or remote metadata search.
  const r=await fetch(url,{credentials:'omit',referrerPolicy:'no-referrer',cache:'force-cache',redirect:'error',signal});
  if(!r.ok||!/^image\/(jpeg|webp|png|avif)(;|$)/i.test(r.headers.get('content-type')||''))return;
  const limit=3*1024*1024;
  if(Number(r.headers.get('content-length'))>limit)return;
  const stream=r.body.getReader(),parts=[];let size=0;
  for(;;){
    const {done,value}=await stream.read();
    if(done)break;
    if((size+=value.byteLength)>limit){await stream.cancel();return;}
    parts.push(value);
  }
  if(!size)return;
  const image=await createImageBitmap(new Blob(parts,{type:r.headers.get('content-type')}));
  try{
    const side=Math.min(image.width,image.height);
    if(side<16||image.width*image.height>16000000)return;
    const px=Math.min(384,side);
    const canvas=new OffscreenCanvas(px,px),ctx=canvas.getContext('2d',{alpha:false});
    ctx.imageSmoothingQuality='high';
    ctx.drawImage(image,(image.width-side)/2,(image.height-side)/2,side,side,0,0,px,px);
    const jpeg=await canvas.convertToBlob({type:'image/jpeg',quality:.85});
    if(jpeg.size>140000)return;
    const bytes=new Uint8Array(await jpeg.arrayBuffer());
    let chars='';
    for(let i=0;i<bytes.length;i+=4096)chars+=String.fromCharCode(...bytes.subarray(i,i+4096));
    return btoa(chars);
  }finally{image.close();}
}
function report(){
  const at=now();
  const list=[...players].filter(([,p])=>p.state&&at-p.time<7600)
    .sort((a,b)=>Number(b[1].state.playing)-Number(a[1].state.playing)||b[1].since-a[1].since);
  const [port,p]=list[0]||[];
  selected=port;
  if(!p){
    if(lastImage)load?.abort();
    lastImage=picture=sent=null;
    tell(native,{state:null});
    if(!players.size){clearInterval(checking);checking=null;native?.disconnect();native=null;}
    return;
  }
  connect();
  const {art,...state}=p.state;
  const urls=[...new Set((Array.isArray(art)?art:[art]).slice(0,8).map(a=>source(p.host,a)).filter(Boolean))];

  const next=state.id+'\n'+urls.join('\n');
  if(lastImage!==next){load?.abort();load=picture=null;lastImage=next;gaveUp=0;lastTry=0;}
  if(!native)return;
  const include=picture&&sent!==next;
  tell(native,{state:{...state,player:sites[p.host].label,...(include?{image:picture}:{})}});
  if(include)sent=next;
  const url=urls[Math.min(gaveUp,urls.length-1)];
  if(url&&!picture&&!load&&gaveUp<3&&at-lastTry>5000){
    const controller=load=new AbortController();
    lastTry=at;
    const timeout=setTimeout(()=>controller.abort(),6500);
    artwork(url,controller.signal).catch(()=>null).then(jpeg=>{
      clearTimeout(timeout);
      if(load!==controller||lastImage!==next)return;
      load=null;
      if(jpeg){picture=jpeg;sent=null;report();}else gaveUp++;
    });
  }
}
chrome.runtime.onConnect.addListener(port=>{
  const sender=port.sender;
  if(port.name!=='music'||sender?.id!==chrome.runtime.id||!sender.tab||sender.tab.incognito||
    sender.frameId!==0||!sender.url?.startsWith('https://'))return;
  const host=new URL(sender.url).hostname;
  if(!Object.hasOwn(sites,host))return;
  const item={host,time:now(),state:null,since:0,allowed:host===base};
  // A previously injected script can still be alive after revocation.
  if(!item.allowed)chrome.permissions.contains({origins:origins(host)}).then(allowed=>{
    if(!players.has(port))return;
    if(!allowed){drop(port);port.disconnect();return;}
    item.allowed=true;tell(port,{check:true});
  }).catch(()=>{drop(port);port.disconnect();});
  players.set(port,item);
  port.onDisconnect.addListener(()=>drop(port));
  port.onMessage.addListener(msg=>{
    if(!players.has(port)||!item.allowed||!msg)return;
    if(Number.isSafeInteger(msg.ack)){
      if(pending?.port===port&&pending.request===msg.ack){
        pending=null;tell(native,{request:msg.ack,id:msg.id,ok:msg.ok===true});
      }
      return;
    }
    const next=msg.state;
    if(next!==null&&(!next||typeof next.title!=='string'||!next.title||!/^[a-f0-9-]{36}$/.test(next.id)))return;
    if(next?.playing&&(!item.state?.playing||item.state.id!==next.id))item.since=now();

    item.state=next;item.time=now();report();
  });
  if(!checking)checking=setInterval(()=>{
    for(const [port,item] of players){
      if(now()-item.time>24000){drop(port);port.disconnect();}
      else tell(port,{check:true});
    }
    if(selected&&now()-(players.get(selected)?.time||0)>7500)report();
  },1800);
});
chrome.runtime.onMessage.addListener((msg,sender,reply)=>{
  if(msg==='connection'&&sender.url===chrome.runtime.getURL('choose.html'))reply({linked:!!native,playing:!!players.get(selected)?.state?.playing});
});
