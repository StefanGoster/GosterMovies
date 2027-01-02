import {spawn} from 'node:child_process';
import {createInterface} from 'node:readline';
import {join} from 'node:path';
import {lstat,readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {digest,saveFile} from './hero-files.mjs';
import {offlineEnv,localRun,plain,withInput} from './hero-runtime.mjs';

const program=fileURLToPath(new URL('../tools/hero-speech.py',import.meta.url));
const invalid=()=>Error('Voice unavailable');
const waveBytes=24000*2*30;
export function wav(pcm,hz){
  if(!Buffer.isBuffer(pcm)||pcm.length%2||pcm.length<1600||pcm.length>waveBytes||![16000,24000].includes(hz))throw invalid();
  const b=Buffer.allocUnsafe(44+pcm.length);
  b.write('RIFF');b.writeUInt32LE(36+pcm.length,4);b.write('WAVEfmt ',8);
  b.writeUInt32LE(16,16);b.writeUInt16LE(1,20);b.writeUInt16LE(1,22);
  b.writeUInt32LE(hz,24);b.writeUInt32LE(hz*2,28);b.writeUInt16LE(2,32);
  b.writeUInt16LE(16,34);b.write('data',36);b.writeUInt32LE(pcm.length,40);
  pcm.copy(b,44);return b;
}
// Use short voiced frames to match quiet and loud takes. Limit peaks with
// look-ahead and smooth release, without changing a device or another app.
function dialogueGains(b,level){
  const size=(b.length-44)/2,step=120; // 5 ms at 24 kHz
  const top=level==='regular'?.45:.265;
  const db=level==='regular'?-19.5:-23;
  const count=Math.ceil(size/step);
  const energy=new Float64Array(count),ceiling=new Float64Array(count);
  for(let i=0;i<size;i++){
    const x=b.readInt16LE(44+2*i)/32768,k=Math.floor(i/step);
    energy[k]+=x*x/step;
    ceiling[k]=Math.max(ceiling[k],Math.abs(x));
  }
  let sum=0,n=0;
  const gate=Math.max(.00006,Math.max(...energy)*.016);
  for(const e of energy)if(e>gate){sum+=e;n++;}
  if(!n)return;
  const match=Math.min(level==='regular'?1.32:.82,10**(db/20)/Math.sqrt(sum/n));
  const gains=new Float64Array(count+1);
  let envelope=0,limit=1;
  for(let k=0;k<count;k++){
    envelope+=((energy[k]>envelope)?.62:.049)*(energy[k]-envelope);
    const gain=match*Math.min(1.19,Math.max(.7,(sum/n/Math.max(1e-6,envelope))**.20));
    const allowed=top/Math.max(.001,ceiling[k],ceiling[k-1]||0);
    limit=Math.min(allowed,gain,limit+.024);
    gains[k]=limit;
  }
  gains[count]=gains[count-1];
  for(let k=count-1;k>=0;k--)gains[k]=Math.min(gains[k],gains[k+1]+.093);
  return gains;
}
export function prepareVoice(pcm,level='soft',overMusic=false){
  if(!['soft','regular','quiet'].includes(level))throw invalid();
  const factor=level==='regular'?.27:level==='quiet'?.055:.105,voice=[];
  const b=wav(pcm,24000),step=960*2;
  const gains=overMusic&&level!=='quiet'&&dialogueGains(b,level);
  for(let i=44;i<b.length;i+=step){
    const limit=Math.min(b.length,i+step);
    let total=0;
    for(let j=i;j<limit;j+=2){
      const s=b.readInt16LE(j);
      total+=s*s;
      let gain=factor;
      if(gains){
        const frame=(j-44)/240,k=Math.floor(frame);
        gain=gains[k]+(gains[k+1]-gains[k])*(frame-k);
      }
      b.writeInt16LE(Math.round(s*gain),j);
    }
    voice.push(Math.min(1,Math.round(Math.sqrt(total*2/(limit-i))/32)/100));
  }
  return {audio:b.toString('base64'),voice,duration:pcm.length/48};
}
// A synthesis request is short. A reply can be longer. Never clip the
// remainder of a reply just because it crossed a model token boundary.
export function speechParts(value){
  let text=plain(value,1800).replace(/https?:\/\/\S+|www\.\S+|\S+@\S+/gi,'')
    .replace(/[\u2022*_#\x60]/g,' ').replace(/\s+/g,' ').trim();
  const parts=[];
  while(text.length>230){
    const first=text.slice(0,230);
    const sentence=Array.from(first.matchAll(/[.!?…][”"’)]?(?=\s)/gu)).at(-1);
    const pause=Array.from(first.matchAll(/[,;:](?=\s)/gu)).at(-1);
    const stop=sentence&&sentence.index>=42?sentence.index+sentence[0].length:
      pause&&pause.index>=100?pause.index+1:first.lastIndexOf(' ');
    const cut=stop>0?stop:229-(/[\uD800-\uDBFF]/.test(first[228])?1:0);
    parts.push(text.slice(0,cut).trim());
    text=text.slice(cut).trim();
  }
  if(text)parts.push(text);
  return parts;
}
// Timings are approximate, derived from the actual local PCM. Give
// stressed syllables more room and let real silence pause the reveal.
export function phraseTiming(text,parts,index,energy){
  const words=Array.from(text.matchAll(/\S+/gu));
  if(!words.length||!energy.length)return [];
  const total=parts.map(s=>s.trim().split(/\s+/u).length);
  const first=total.slice(0,index).reduce((n,a)=>n+a,0);
  const phrase=words.slice(first,index===parts.length-1?words.length:first+total[index]);
  const weights=phrase.map(m=>Math.max(2,Math.sqrt(m[0].length)*2)+(/[.!?,…]$/.test(m[0])?1.4:0));
  const sum=weights.reduce((a,b)=>a+b,0);
  const clock=[];let ticks=0,count=0;
  for(const e of energy){
    ticks+=e<.02?.004:.52+Math.min(.7,e*1.3);
    clock.push(ticks);
  }
  let k=0;
  return phrase.map((match,i)=>{
    const at=ticks*count/sum;
    while(k+1<clock.length&&clock[k]<at)k++;
    if(!i)while(k+1<Math.min(clock.length,7)&&energy[k]<.022)k++;
    count+=weights[i];
    return [Math.max(0,40*k-38),match.index+match[0].length];
  });
}
export const spokenLine=value=>speechParts(value)[0]||'';
// Pronunciation hints belong to speech alone, never to subtitles, saved
// text, transcripts or word indexes. Re-key only affected public takes.
export const pronunciation=text=>text.replace(/\btre(?=\s+flip\b|[,.?!]|\s+(?:I |the deck))/gi,'tray');
export const voicePath=(install,text)=>join(install.cache,digest('ryan-1\n'+pronunciation(spokenLine(text)))+'.pcm');
export async function recorded(install,text){
  const path=voicePath(install,text);
  try{
    const f=await lstat(path);
    if(f.isFile()&&f.size>=1600&&f.size<=waveBytes&&!(f.size%2))return await readFile(path);
  }catch{}
}

export function voiceWorker(install,{idle=75000,launch=spawn}={}){
  let worker,expires,closed=false;
  function retire(w){
    if(!w)return;
    if(worker===w){clearTimeout(expires);worker=null;}
    clearTimeout(w.timer);
    w.reject?.(invalid());w.reject=w.resolve=null;
    if(!w.child.killed&&w.child.exitCode===null)w.child.kill();
  }
  const stop=()=>retire(worker);
  function request(w,msg){
    return new Promise((resolve,reject)=>{
      if(w!==worker||w.resolve||closed)return reject(invalid());
      w.resolve=resolve;w.reject=reject;
      w.timer=setTimeout(()=>retire(w),msg.line?43000:128000);
      w.child.stdin.write(JSON.stringify(msg)+'\n');
    });
  }
  async function start(signal){
    const [python,wheel,filter]=await Promise.all(['python','wheel','filter','voice'].map(install.file));
    signal?.throwIfAborted();
    if(closed||worker)throw invalid();
    const child=launch(python,['-I','-B','-u',program],{cwd:install.cache,windowsHide:true,
      env:offlineEnv(),stdio:['pipe','pipe','ignore']});
    const w=worker={child};
    child.once('error',()=>retire(w));child.stdin.on('error',()=>retire(w));
    child.once('close',()=>retire(w));
    createInterface({input:child.stdout}).on('line',s=>{
      if(w!==worker||!w.resolve)return;
      try{
        if(s.length>2000000)throw invalid();
        const a=JSON.parse(s);
        if(a.error)throw invalid();
        if(a.ready!==true&&typeof a.pcm!=='string')return;
        clearTimeout(w.timer);w.resolve(a);w.reject=w.resolve=null;
      }catch{retire(w);}
    });
    const ready=await request(w,{torch:install.torch,collection:install.collection,wheel,filter});
    if(!ready.ready){retire(w);throw invalid();}
    return w;
  }
  return {
    get busy(){return !!worker?.resolve;},
    get loaded(){return !!worker;},
    async render(value,{signal,keep=false}={}){
      const line=spokenLine(value);
      if(!line||closed)throw invalid();
      const found=keep?await recorded(install,line):null;
      signal?.throwIfAborted();
      if(found)return found;
      if(worker?.resolve)throw invalid();
      clearTimeout(expires);
      signal?.addEventListener('abort',stop,{once:true});
      try{
        const w=worker||await start(signal);
        const result=await request(w,{line:pronunciation(line)});
        signal?.throwIfAborted();
        const pcm=Buffer.from(result.pcm,'base64');
        if(pcm.length<1600||pcm.length>waveBytes||pcm.length%2)throw invalid();
        // Only explicitly selected, public script lines can be pre-rendered.
        // Conversation, library choices and memory never enter this cache.
        if(keep)saveFile(voicePath(install,line),pcm);
        return pcm;
      }finally{
        signal?.removeEventListener('abort',stop);
        if(worker&&!worker.resolve){expires=setTimeout(stop,idle);expires.unref?.();}
      }
    },
    stop, close(){closed=true;stop();}
  };
}
export function parseDraft(result){
  for(const raw of [result.out,result.err]){
    for(const line of (raw||'').split(/\r?\n/).reverse()){
      const start=line.indexOf('{'),end=line.lastIndexOf('}');
      if(start<0||end<=start)continue;
      try{
        const text=plain(JSON.parse(line.slice(start,end+1)).text,630);
        if(text&&!/^\s*[\[(].*[\])]\s*$/.test(text))return text;
      }catch{}
    }
  }
  throw invalid();
}
export async function transcribe(install,encoded,signal,run=localRun){
  // The panel records only raw mono 16 kHz PCM. Construct a fresh header
  // here, so a webview cannot submit an arbitrary file type to the decoder.
  if(typeof encoded!=='string'||encoded.length>640000||!/^[\w+/]+={0,2}$/.test(encoded)||encoded.includes('_'))throw invalid();
  const pcm=Buffer.from(encoded,'base64');
  if(pcm.length<6400||pcm.length>480000)throw invalid();
  let total=0;
  for(let i=0;i+1<pcm.length;i+=2)total+=pcm.readInt16LE(i)**2;
  if(total<pcm.length*30**2)throw invalid();
  const [exe,tokens,encoder,decoder]=await Promise.all(['whisper','tokens','encoder','decoder'].map(install.file));
  signal?.throwIfAborted();
  return withInput(install.root,'wav',wav(pcm,16000),async path=>{
    const result=await run(exe,['--tokens='+tokens,'--whisper-encoder='+encoder,'--whisper-decoder='+decoder,
      '--whisper-language=en','--whisper-task=transcribe','--num-threads=6',path],
    {signal,ms:34000,stderr:true});
    return parseDraft(result);
  });
}
