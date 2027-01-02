// Only the native desk uses this channel. Chrome sends the visible music
// state through its per-user native host. No server or browser URL is opened.
import {createConnection} from 'node:net';
import {createHash} from 'node:crypto';
import {join} from 'node:path';
import {readFile,lstat} from 'node:fs/promises';
import {sites} from '../tools/chrome-music/sites.mjs';

const providers=new Set(Object.values(sites).map(x=>x.label));
const label=(v,n)=>typeof v==='string'?v.replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g,' ').trim().slice(0,n):'';
const finite=n=>Number.isFinite(n)&&n>=0&&n<864000?n:0;
const stable=v=>createHash('sha256').update(v).digest('hex');
export const musicDirectory=()=>process.env.LOCALAPPDATA&&join(process.env.LOCALAPPDATA,'GosterHome','Music');
export async function channelName(root=musicDirectory()){
  if(!root)return;
  const f=join(root,'bridge.json');
  const info=await lstat(f);
  if(!info.isFile()||info.size>1000)return;
  const {channel}=JSON.parse(await readFile(f,'utf8'));
  if(typeof channel==='string'&&/^GosterHome\.Music\.[a-f0-9]{48}$/.test(channel))return channel;
}

export function song(value){
  const title=label(value?.title,180);
  if(!title||!providers.has(value?.player)||typeof value.id!=='string'||
    !/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(value.id))return;
  const artist=label(value.artist,130);
  const id=stable(JSON.stringify(['music',value.id,value.player,title,artist]));
  return {id,title,artist,player:value.player,playing:value.playing===true,extension:true,
    seconds:finite(value.seconds),duration:finite(value.duration),
    toggle:value.toggle===true,previous:value.previous===true,next:value.next===true};
}

export function browserMusic({channel=channelName,dial=createConnection,now=Date.now}={}){
  let next=0,connecting,client,closed=false,state,last=0,serial=0,ack,idle;
  const alive=()=>state&&now()-last<6500&&now()>=last;
  function reject(){
    if(ack){clearTimeout(ack.timer);ack.resolve({ok:false});ack=null;}
  }
  function reset(){
    const old=client;client=null;state=null;
    reject();clearTimeout(idle);
    old?.destroy();
    next=now()+1450;
  }
  function accept(message){
    if(Number.isSafeInteger(message?.request)){
      if(ack?.request===message.request&&message.id===ack.key){
        clearTimeout(ack.timer);ack.resolve({ok:message.ok===true});ack=null;
      }
      return;
    }
    const value=message?.state, track=song(value);
    if(!track){state=null;return;}
    const image=typeof value.image==='string'&&value.image.length<=190000&&
      /^\/9j\/[a-z0-9+/]+=*$/i.test(value.image)?'data:image/jpeg;base64,'+value.image:
      track.id===state?.track.id?state.image:undefined;
    last=now();state={track,image,key:value.id};
  }
  function start(name){
    const socket=client=dial('\\\\.\\pipe\\'+name);
    let buffer=Buffer.alloc(0);
    const stop=()=>{if(client===socket)reset();};
    socket.on('error',stop);socket.on('close',stop);
    socket.on('data',chunk=>{
      if(client!==socket)return;
      if(buffer.length+chunk.length>411000)return stop();
      buffer=buffer.length?Buffer.concat([buffer,chunk]):chunk;
      while(buffer.length>=4){
        const n=buffer.readUInt32LE();
        if(n>205000||n<2)return stop();
        if(buffer.length<n+4)return;
        try{accept(JSON.parse(buffer.toString('utf8',4,n+4)));}catch{return stop();}
        buffer=buffer.subarray(n+4);
      }
    });
  }
  async function snapshot(){
    if(closed)return;
    if(!client&&now()>=next&&!connecting){
      connecting=(async()=>{
        const name=await channel().catch(()=>null);
        if(!name){next=now()+15000;return;}
        if(!closed)start(name);
      })().finally(()=>connecting=null);
    }
    if(connecting)await connecting;
    if(!client)return;
    clearTimeout(idle);
    idle=setTimeout(reset,13500);idle.unref?.();
    if(!alive())return;
    const track={...state.track};
    if(track.playing&&track.duration)track.seconds=Math.min(track.duration,track.seconds+(now()-last)/1000);
    return {track,image:state.image};
  }
  function control(command,id){
    if(!['toggle','previous','next'].includes(command)||ack||!client||!alive()||
      state.track.id!==id||!state.track[command])return Promise.resolve({ok:false});
    const key=state.key,request=serial=serial%999999998+1;
    const raw=Buffer.from(JSON.stringify({command,id:key,request}));
    const header=Buffer.alloc(4);header.writeUInt32LE(raw.length);
    return new Promise(resolve=>{
      ack={resolve,request,key,timer:setTimeout(reject,2000)};
      try{client.write(Buffer.concat([header,raw]));}catch{reset();}
    });
  }
  return {snapshot,control,close(){closed=true;reset();}};
}
