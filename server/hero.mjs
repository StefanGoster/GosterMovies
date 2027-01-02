// Owner-only desktop companion. Renderer gets just the avatar, animation,
// bubbles and a real movie cover. Memory and conversation live on the
// private panel pipe and are never registered as web routes.
import {installation} from './hero-files.mjs';
import {askLocal,cleanupInputs,plain} from './hero-runtime.mjs';
import {memoryAt} from './hero-memory.mjs';
import {newsAt} from './hero-discovery.mjs';
import {curator,respondTo,suggestions,rankFilms} from './hero-curator.mjs';
import {cues} from './hero-lines.mjs';
import {sources,articleURL} from './hero-sources.mjs';
import {prepareVoice,voiceWorker,recorded,transcribe} from './hero-speech.mjs';

const delay={chatty:[5,12],easy:[18,34],occasional:[44,86]};
const direct=new Set(['story','film','funny','trick','quote','fact','business','tech','projects','world',
  'surprise','opportunity','stand','hop','fish','skate','smoke','push']);
const prompts={
  meaning:'What’s your take on that? Give me an unexpected connection to something I care about.',
  action:'What is one concrete thing I can try in ten minutes based on that?',
  deeper:'Take that a step further. What could I be missing?',
  reason:'Explain why that might matter to me.'
};
const unavailable=()=>{throw Error('That option is unavailable');};
export function nextRemark(mode,random=Math.random){
  const slot=delay[mode];
  return slot?Math.round((slot[0]+random()*(slot[1]-slot[0]))*60000):Infinity;
}
const safeSource=item=>item?.url&&(cues.some(c=>c.id===item.id&&c.url===item.url)||
  sources.some(channel=>channel.source===item.source&&articleURL(channel,item.url)===item.url));
const fields=(m,keys)=>Object.keys(m).every(k=>keys.includes(k));

export function heroDesk({send,install=installation(),now=Date.now,random=Math.random,
  media,library,ai=askLocal,decode=transcribe,voice,news,memory,schedule=true}){
  if(!install)return;
  memory??=memoryAt(install.root,now);
  news??=newsAt(install.root,{now});
  voice??=voiceWorker(install);
  cleanupInputs(install.root,now()).catch(()=>{});
  const get=memory.settings;
  const director=curator({memory,news,now,random,movies:async query=>{
    const {entries,history,progress}=await library.choices();
    return rankFilms(entries,history,progress,memory,query,random);
  }});
  let closed=false,opened=false,present=false,quiet=true,shortcut=false,busy=false,recording=false;
  let hidden=false,problem='',speaking='',due=Infinity,timer,active,lastCover,topic,turn,spoken,draft,serial=0;
  const lines=[];
  const allowed=()=>!closed&&get().enabled;
  const post=(cmd,packet={})=>{if(!closed)send({cmd,...packet});};
  const wall=info=>post('send',{i:0,json:JSON.stringify({type:'hero',...info})});
  const tell=payload=>{if(opened)post('friend',{json:JSON.stringify(payload)});};
  const arm=()=>{due=nextRemark(get().mode,random)+now();};
  const onDesk=()=>allowed()&&present&&!quiet&&!hidden;
  const ambientOK=()=>onDesk()&&!opened&&!busy&&!recording&&get().mode!=='asked';
  const capability=()=>{
    const {look,enabled,smoke}=get();
    return {enabled,look,smoke,available:install.available(look),present,problem,shortcut,
      canSpeak:install.available('python','voice','filter','wheel'),
      canListen:install.available('whisper','encoder','decoder','tokens'),
      gemma:install.available('engine','gemma'),muse:install.available('engine','muse'),
      cap:install.available('cap'),hood:install.available('hood')};
  };
  const config=()=>({...capability(),...get(),registered:shortcut});
  function status(extra={}){
    tell({type:'state',lines:lines.map(({key,self,text})=>({key,self,text})),
      focus:active?{...active,summary:undefined,poster:undefined,saved:memory.saved(active.id),hasLink:!!safeSource(active)}:null,
      chips:suggestions(active),config:config(),busy,speaking,...extra});
  }
  function details(extra={}){
    tell({type:'details',...memory.inspect(),config:config(),reader:news.status(),...extra});
  }
  function halt(){
    spoken?.abort();spoken=null;voice.stop();speaking='';
    post('silence');wall({voice:[]});
  }
  function cancel(){
    turn?.abort();turn=null;draft?.abort();draft=null;busy=recording=false;
    halt();arm();
  }
  function attach(){
    const c=config();
    post('character',{flag:c.enabled,bar:c.enabled&&c.canListen&&c.shortcut});
    wall({config:capability()});
  }
  function configure(name,value){
    if(name==='model'&&!['muse','gemma'].includes(value))return unavailable();
    if(name==='model'&&!install.available('engine',value)||name==='look'&&!install.available(value))return unavailable();
    const before=get()[name];
    memory.configure(name,value);
    if(!get().online)news.stop();
    if(!get().enabled||['model','profile','library','online'].includes(name)){
      cancel();
      if(!get().enabled||name==='profile'||name==='library'){
        lines.length=0;active=topic=lastCover=null;wall({dismiss:true});
      }
    }
    if(name==='speech')halt();
    if(name==='mode')arm();
    if((name==='look'&&before!==value)||!get().enabled){present=false;problem='';}
    attach();status(name==='look'?{avatar:install.portrait?.(get().look),photo:!lines.length?install.portrait?.(get().look,true):undefined}:{});details();
    return config();
  }
  function panel(data){
    if(data?.op==='heroOptions'&&fields(data,['op']))return config();
    if(data?.op==='heroChange'&&fields(data,['op','name','value']))return configure(data.name,data.value);
    if(data?.op==='heroChat'&&allowed()&&fields(data,['op'])){post('conversation');return {ok:true};}
    return unavailable();
  }
  async function desk(i,data){
    if(i!==0||data?.op!=='hero'||!fields(data,['op','name','look']))return unavailable();
    const c=capability();
    if(data.name==='desk')return c;
    if(data.name==='gone'){present=false;arm();if(!opened)cancel();return {};}
    if(!allowed()||!c.available||data.look!==c.look)return unavailable();
    if(data.name==='asset')return install.outfit(c.look);
    if(data.name==='shown'){present=true;problem='';arm();return {};}
    if(data.name==='problem'){present=false;problem='Could not load this outfit.';return {};}
    return unavailable();
  }
  const playing=async()=>{
    try{return !!(await media());}catch{return true;}
  };
  function play(pcm){
    if(!pcm||get().speech==='off'||recording||!allowed()||quiet||(!opened&&hidden))return;
    const s=prepareVoice(pcm,get().speech);
    post('speak',{json:s.audio});wall({voice:s.voice});
  }
  async function readAloud(item,background=false,replay=false){
    if(!item?.text||!allowed()||quiet||get().speech==='off'||recording||!capability().canSpeak)return;
    const token=new AbortController();
    spoken?.abort();spoken=token;
    const valid=()=>!token.signal.aborted&&allowed()&&!quiet&&!recording&&
      (background?ambientOK():opened&&active===item);
    try{
      const line=cues.find(c=>c.id===item.id&&c.text===item.text);
      let pcm=line&&await recorded(install,line.text);
      if(!valid())return;
      if(!pcm){
        if((!replay&&await playing())||!valid())return;
        if(!background){speaking=voice.loaded?'Speaking soon':'Warming up voice';status();}
        pcm=await voice.render(item.text,{signal:token.signal});
      }
      if(!valid()||(!replay&&await playing())||!valid())return;
      if(background&&!await deliver(item,true,token.signal))return true;
      if(valid())play(pcm);
      return true;
    }catch{
      if(valid()&&!background)tell({type:'notice',text:'Voice couldn’t start. You can still chat here.'});
    }finally{
      if(spoken===token){spoken=null;speaking='';if(!background)status();}
    }
  }
  function add(text,self=false){
    lines.push({text,self,key:++serial});
    if(lines.length>32)lines.shift();
  }
  async function deliver(item,background=false,signal){
    let cover;
    if(item.movie&&get().library)try{cover=await library.cover(item.movie);}catch{}
    if(signal?.aborted||!allowed()||background&&!ambientOK()||!background&&!opened)return false;
    if(item.movie&&!cover){
      if(background)return false;
      item={kind:'info',text:'The cover is missing here. Want me to pick another film?'};
    }
    active=item;lastCover=cover;
    if(['movie','news','quote','fact','thought'].includes(item.kind))topic=item;
    if(item.id)memory.mark(item.id);
    add(item.text);
    if(onDesk())wall({pose:item.pose,cover,text:background?item.text:undefined});
    if(!background)status(cover?{cover}:{});
    return true;
  }
  async function ambient(){
    if(now()<due||!ambientOK())return;
    arm();
    if(spoken||turn||await playing()||!ambientOK())return;
    const token=new AbortController();
    turn=token;
    try{
      const item=await director.select('ambient','',token.signal);
      if(!ambientOK()||token.signal.aborted||item.kind==='info')return;
      if(!await readAloud(item,true)&&ambientOK()&&!token.signal.aborted&&!await playing())await deliver(item,true,token.signal);
    }finally{if(turn===token)turn=null;}
  }
  function clearSpeech(){
    spoken?.abort();spoken=null;speaking='';post('silence');wall({voice:[]});
  }
  async function response(action,raw){
    if(busy||recording)return;
    const query=action==='type'?plain(raw,630):'';
    if(!query&&action==='type')return;
    const id=query?respondTo(query):action;
    const option=suggestions(active).find(c=>c.id===action);
    if(!query&&!option&&!direct.has(action))return unavailable();
    if(id==='open'&&active?.movie&&get().library){await library.open(active.movie);return;}
    clearSpeech();turn?.abort();
    const job=turn=new AbortController(),signal=job.signal;
    const history=lines.slice(-6);
    const ask=query||prompts[action]||option?.label||action;
    add(query||option?.label||{opportunity:'Opportunities',tech:'New tech',projects:'My projects',
      surprise:'Unexpected',business:'Business',world:'World',stand:'Take a breather',hop:'Jump across',
      fish:'Go fishing',skate:'Do a kickflip',smoke:'Smoke break',push:'Try some push-ups'}[action]||action,true);
    busy=true;status();
    let item;
    try{
      if(direct.has(id))item=await director.select(id,query,signal);
      else if(id==='reason'&&active?.why)item={kind:'answer',text:[active.why,active.detail].filter(Boolean).join(' ')};
      else{
        const model=get().model;
        // Never mix the large experimental model and voice graphs in VRAM.
        if(model==='muse')voice.stop();
        const context=[
          topic?[topic.text,topic.why,topic.source,topic.published?'Published '+topic.published:'',
            topic.updated?'Updated '+topic.updated:'',topic.event?'Event '+topic.event:'Event date unknown.'].filter(Boolean).join(' '):'',
          memory.context(ask,topic)
        ].filter(Boolean).join('\n');
        const text=await ai(install,model,{question:ask,history,context},signal);
        item={kind:'answer',text};
      }
    }catch{
      if(!signal.aborted)item={kind:'info',text:'I couldn’t get a local answer just then. Want to try again?'};
    }
    try{
      if(!item||signal.aborted||!opened||closed)return;
      await deliver(item,false,signal);
    }finally{
      if(turn===job){turn=null;busy=false;status();}
    }
    if(opened&&!signal.aborted&&active===item)void readAloud(item);
  }
  async function dictate(audio){
    if(!recording||!opened||busy||!capability().canListen)return;
    recording=false;
    const job=draft=new AbortController();
    busy=true;status();
    try{
      const value=await decode(install,audio,job.signal);
      if(draft===job)tell({type:'draft',text:value});
    }catch{
      if(draft===job)tell({type:'notice',text:'No clear words came through. Try again or type here.'});
    }finally{if(job===draft){busy=false;draft=null;status();}}
  }
  async function chat(data){
    if(closed||!data||typeof data.op!=='string')return;
    const {op,id,value}=data;
    if(op==='closed'){opened=false;cancel();return;}
    if(!allowed())return;
    if(op==='ready'){
      if(!opened){
        // Opening a bubble keeps the current line audible. Discard only
        // unfinished background work, which must not replace that line.
        turn?.abort();turn=null;spoken?.abort();spoken=null;
        opened=true;arm();
      }
      wall({dismiss:true});status({cover:lastCover,avatar:install.portrait?.(get().look),photo:!lines.length?install.portrait?.(get().look,true):undefined});return;
    }
    if(!opened)return;
    if(op==='details'){details();return;}
    if(op==='configure'){configure(id,value);return;}
    if(op==='clear'){
      cancel();lines.length=0;active=topic=lastCover=null;wall({dismiss:true});status({photo:install.portrait?.(get().look,true)});return;
    }
    if(op==='cancel'){cancel();status();return;}
    if(op==='hush'){halt();status();return;}
    if(op==='listen'){
      if(busy)return;
      halt();recording=true;status();return;
    }
    if(op==='draft')return dictate(value);
    if(op==='reply')return response(id,value);
    if(op==='repeat'&&!recording&&!busy&&active){clearSpeech();return readAloud(active,false,true);}
    if(op==='feedback'&&active?.id&&id===active.id){
      memory.feedback(active,value);
      if(value==='dismiss'){clearSpeech();active=topic=lastCover=null;wall({dismiss:true});}
      status();details();
      const label={more:'Topic priority raised.',less:'Topic priority lowered.',dismiss:'Dismissed. You can reset hidden suggestions under Interests.',save:'Saved on this PC.',undo:'Removed from saved.'};
      if(label[value])tell({type:'notice',text:label[value]});
      return;
    }
    if(op==='source'){
      const item=id?memory.inspect().saved.find(c=>c.id===id):active;
      if(item&&safeSource(item))post('source',{json:item.url});
      return;
    }
    if(op==='savedFilm'&&get().library){
      const saved=memory.inspect().saved.find(item=>item.id===id);
      if(saved?.movie)await library.open(saved.movie);
      return;
    }
    if(op==='folder'){post('heroFiles');return;}
    const file=memory.operate(data);
    details(file?{exported:file}:{});
  }
  function presence(mode,registered){
    const paused=!!mode&&mode!=='hidden';
    const wasHidden=hidden;
    hidden=mode==='hidden';
    if(typeof registered==='boolean')shortcut=registered;
    if(paused&&!quiet||hidden&&!wasHidden&&!opened){
      if(!opened)cancel();else halt();
      wall({dismiss:true});
    }
    if(quiet!==paused||wasHidden!==hidden)arm();
    quiet=paused;
  }
  if(schedule){
    timer=setInterval(()=>{ambient().catch(()=>{});},16000);
    timer.unref();
  }
  return {desk,panel,attach,presence,ambient,config,
    async chat(data){try{await chat(data);}catch{tell({type:'notice',text:'That action didn’t work. Check the selection and try again.'});}},
    close(){
      if(closed)return;
      closed=true;opened=false;clearInterval(timer);cancel();news.close();voice.close();
    }};
}
