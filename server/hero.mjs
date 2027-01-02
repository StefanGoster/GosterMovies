// Owner-only desktop companion. Renderer gets just the avatar, animation,
// bubbles and a real movie cover. Memory and conversation live on the
// private panel pipe and are never registered as web routes.
import {setTimeout as waitFor} from 'node:timers/promises';
import {installation,looks,fabrics} from './hero-files.mjs';
import {askLocal,cleanupInputs,plain} from './hero-runtime.mjs';
import {memoryAt} from './hero-memory.mjs';
import {newsAt} from './hero-discovery.mjs';
import {curator,respondTo,suggestions,rankFilms} from './hero-curator.mjs';
import {moves,moveLabel,nextRide,requestCue} from './hero-moves.mjs';
import {cues} from './hero-lines.mjs';
import {followUp} from './hero-clarity.mjs';
import {sources,articleURL} from './hero-sources.mjs';
import {prepareVoice,phraseTiming,speechParts,voiceWorker,recorded,transcribe} from './hero-speech.mjs';

// Only the fixed local script can reuse a prepared recording.
const script=new Set(cues.flatMap(c=>[c.text,c.meaning,c.experiment]).filter(Boolean));
const delay={lively:[2,5],chatty:[5,12],easy:[18,34],occasional:[44,86]};
const direct=new Set(['story','film','funny','trick','quote','fact','business','tech','projects','world',
  'surprise','opportunity','stand','hop','fish','seat','smoke','push','unlearned',...moves]);
const prompts={
  meaning:'Explain your last point in everyday words and give me one concrete example.',
  clarify:'Explain what you just told me using a specific example. Define any unfamiliar word.',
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
  let lastMove='',queuedMove,boardReady=install.available('board');
  const called=new Map();
  let caption=null,starting=null;
  const lines=[],audio={sent:0,started:0,rejected:0};
  let firstRemark=true,resting=false,liveClip=0,tail;
  const allowed=()=>!closed&&get().enabled;
  const post=(cmd,packet={})=>{if(!closed)send({cmd,...packet});};
  const wall=info=>post('send',{i:0,json:JSON.stringify({type:'hero',...info})});
  const tell=payload=>{if(opened)post('friend',{json:JSON.stringify(payload)});};

  const onDesk=()=>allowed()&&present&&!quiet&&!hidden;
  // Only initiate a remark if the desk is available or the owner opted
  // into audio in the background. An open draft, a focused conversation
  // and any full-screen, game, movie, lock or pause always win.
  const overWork=()=>get().ambient!=='desk'&&get().speech!=='off';
  const ambientOK=()=>allowed()&&present&&!quiet&&(!hidden||overWork())&&
    (!opened||resting)&&!busy&&!recording&&get().mode!=='asked';
  const firstDelay=()=>Math.round(24000+random()*21000);
  const arm=(first=false)=>{
    const mode=get().mode;
    due=now()+(first&&['chatty','lively'].includes(mode)?firstDelay():nextRemark(mode,random));
  };
  const resumeAfterPause=()=>{
    if(!Number.isFinite(due))return;
    due=Math.max(due,now()+firstDelay());
  };
  const capability=()=>{
    const {look,enabled,smoke}=get();
    return {enabled,look,smoke,available:install.available(look),present,problem,shortcut,
      canSpeak:install.available('python','voice','filter','wheel'),
      canListen:install.available('whisper','encoder','decoder','tokens'),
      gemma:install.available('engine','gemma'),muse:install.available('engine','muse'),
      cap:install.available('cap'),looks:Object.fromEntries(Object.entries(looks).filter(([id])=>install.available(id)))};
  };
  const config=()=>({...capability(),...get(),registered:shortcut,paused:quiet});
  function status(extra={}){
    tell({type:'state',lines:lines.map(({key,self,text})=>({key,self,text})),
      focus:active?{...active,summary:undefined,poster:undefined,saved:memory.saved(active.id),hasLink:!!safeSource(active)}:null,
      chips:suggestions(active),config:config(),busy,speaking,caption,...extra});
  }
  function details(extra={}){
    tell({type:'details',...memory.inspect(),config:config(),reader:news.status(),...extra});
  }
  function halt(){
    clearSpeech();voice.stop();
  }
  function cancel(){
    queuedMove=null;
    turn?.abort();turn=null;draft?.abort();draft=null;busy=recording=false;
    halt();arm();
  }
  function attach(){
    const c=config();
    post('character',{flag:c.enabled,bar:c.enabled&&c.canListen&&c.shortcut,background:overWork()});
    wall({config:capability()});
  }
  function configure(name,value){
    if(name==='model'&&!['muse','gemma'].includes(value))return unavailable();
    if(name==='model'&&!install.available('engine',value)||name==='look'&&(!Object.hasOwn(looks,value)||!install.available(value)))return unavailable();
    const before=get()[name];
    memory.configure(name,value);
    if(!get().online)news.stop();
    if(!get().enabled||['model','profile','library','online'].includes(name)){
      cancel();
      if(!get().enabled||name==='profile'||name==='library'){
        lines.length=0;active=topic=lastCover=null;lastMove='';called.clear();wall({dismiss:true});
      }
    }
    if(name==='speech'||name==='ambient')halt();
    if(name==='mode'||name==='ambient')arm(firstRemark&&overWork());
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
    if(i!==0||data?.op!=='hero'||!fields(data,data.name==='shown'?['op','name','look','board']:['op','name','look']))return unavailable();
    const c=capability();
    if(data.name==='desk')return c;
    if(data.name==='gone'){present=false;arm();if(!opened)cancel();return {};}
    if(!allowed()||!c.available||data.look!==c.look)return unavailable();
    if(data.name==='tackle')return install.prop?.('tackle')??null;
    if(data.name==='asset')return install.outfit(c.look);
    if(data.name==='fabric'&&fabrics.includes(c.look)&&install.cloth)return install.cloth(c.look);
    if(data.name==='shown'){
      if(!present)arm(firstRemark&&overWork());
      boardReady=install.available('board')&&data.board!==false;
      present=true;problem='';playQueued();return {};
    }
    if(data.name==='problem'){present=false;problem='Could not load this outfit.';return {};}
    return unavailable();
  }
  const playing=async()=>{
    try{return !!(await media());}catch{return true;}
  };
  function clearSpeech(){
    spoken?.abort();spoken=null;clearTimeout(tail);tail=null;
    caption=starting=null;
    speaking='';liveClip=0;post('silence');wall({voice:[],endCaption:true});
  }
  function voiceResult(id,started){
    if(id!==liveClip||!id)return;
    liveClip=0;
    if(started){
      audio.started++;
      const step=starting;starting=null;
      if(step){
        if(caption&&caption.key===step.key){
          caption={key:step.key,start:Date.now(),words:step.words};
          status();
        }
        if(!hidden)wall({voice:step.voice,...(step.background&&caption?{caption}:{})});
      }
      return;
    }
    audio.rejected++;clearSpeech();
    tell({type:'notice',text:'Windows couldn’t play that line. Check the selected output, then try Replay.'});
    status();
  }
  function play(pcm,background,part,overMusic){
    if(!pcm||get().speech==='off'||recording||!allowed()||quiet||(!opened&&hidden&&!overWork()))return;
    const s=prepareVoice(pcm,get().speech,overMusic&&get().focusVoice);
    clearTimeout(tail);
    liveClip=++audio.sent;
    starting={voice:s.voice,background,key:caption?.key,
      words:caption?phraseTiming(part.text,part.parts,part.index,s.voice):[]};
    post('speak',{json:s.audio,i:liveClip});
    speaking='Speaking';
    if(!background)status();
    tail=setTimeout(()=>{
      tail=null;
      if(speaking==='Speaking'){
        if(!spoken||part.index===part.parts.length-1){
          caption=null;starting=null;speaking='';
          if(background)wall({endCaption:true});
        }else speaking='Preparing voice';
        status();
      }
    },Math.ceil(s.duration+75));
    tail.unref();
    return s.duration;
  }
  // Probe once per reply. Do not hold up speech on a stalled media session
  // or change the mix between phrases of a single reply. Unknown stays soft.
  async function musicMix(background,signal){
    if(!get().focusVoice||get().speech==='quiet'||background&&get().ambient!=='music')return false;
    let timer;
    try{
      const expired=new Promise(resolve=>{timer=setTimeout(()=>resolve(false),260);timer.unref?.();});
      return (await Promise.race([media(),expired]))===true&&!signal.aborted;
    }catch{return false;}finally{clearTimeout(timer);}
  }
  const yieldToPlayer=async background=>background&&get().ambient!=='music'&&await playing();
  async function readAloud(item,background=false,preview=false){
    if(!item?.text||!allowed()||quiet||get().speech==='off'||recording||!capability().canSpeak)return;
    const token=new AbortController();
    spoken?.abort();spoken=token;
    const valid=()=>!token.signal.aborted&&allowed()&&!quiet&&!recording&&get().speech!=='off'&&
      (background?ambientOK():opened&&(preview||active===item));
    let delivered=false,end=0;
    try{
      const mix=musicMix(background,token.signal);
      const known=script.has(item.text);
      const parts=speechParts(item.text);
      for(const [index,part] of parts.entries()){
        if(!valid())return delivered;
        let pcm=known&&parts.length===1&&await recorded(install,item.text);
        if(!valid())return delivered;
        if(!pcm){
          if(!background&&!index){speaking=voice.loaded?'Preparing voice':'Warming up voice';status();}
          pcm=await voice.render(part,{signal:token.signal});
        }
        if(!valid())return delivered;
        // Prepare the next phrase while this one plays. Stop, dictation,
        // a fresh reply and quiet modes cancel both playback and the queue.
        const remaining=end-performance.now();
        if(remaining>0)await waitFor(remaining,undefined,{signal:token.signal});
        const overMusic=await mix;
        if(!valid()||await yieldToPlayer(background)||!valid())return delivered;
        if(background&&!delivered&&!await deliver(item,true,token.signal,true))return true;
        if(!valid())return delivered;
        const duration=play(pcm,background,{text:item.text,parts,index},overMusic);
        if(!duration)return delivered;
        end=performance.now()+duration+95;
        delivered=true;
      }
      return delivered;
    }catch{
      if(valid()&&!background)tell({type:'notice',text:'Voice couldn’t finish. Use Replay to try again.'});
      return delivered;
    }finally{
      if(spoken===token){
        spoken=null;
        if(!tail){speaking='';caption=null;if(background&&delivered)wall({endCaption:true});}
        if(!background)status();
      }
    }
  }
  function add(text,self=false){
    lines.push({text,self,key:++serial});
    if(lines.length>32)lines.shift();
  }
  function playQueued(){
    if(!queuedMove||!onDesk())return;
    if(queuedMove.until>now()&&boardReady)wall({pose:queuedMove.pose});
    queuedMove=null;
  }
  async function deliver(item,background=false,signal,voiced=false){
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
    caption=(background?voiced:!quiet&&get().speech!=='off'&&capability().canSpeak)?{key:serial}:null;
    if(!background&&item.pose)queuedMove=null;
    if(onDesk())wall({pose:item.pose,cover,text:background?item.text:undefined,waitForVoice:background&&voiced});
    else if(item.kind==='move'&&!background)queuedMove={pose:item.pose,until:now()+60000};
    if(opened)status(cover?{cover}:{});
    return true;
  }
  async function ambient(){
    if(now()<due||!ambientOK()||spoken||turn||tail)return;
    // Don't miss the whole interval if a song just happened to be on.
    // Set the guard before any asynchronous probe.
    const token=new AbortController();
    turn=token;
    due=now()+30000;
    try{
      if(await yieldToPlayer(true)||!ambientOK()||token.signal.aborted)return;
      const item=await director.select(firstRemark&&overWork()?'intro':'ambient','',token.signal);
      if(!ambientOK()||token.signal.aborted||item.kind==='info')return;
      let done=await readAloud(item,true);
      if(!done&&ambientOK()&&!token.signal.aborted&&!await yieldToPlayer(true))
        done=await deliver(item,true,token.signal);
      if(done){firstRemark=false;arm();}
    }finally{if(turn===token)turn=null;}
  }
  async function response(action,raw){
    if(busy||recording)return;
    const query=action==='type'?plain(raw,630):'';
    if(!query&&action==='type')return;
    let id=query?respondTo(query,lastMove):action;
    if(id==='trick')id=nextRide(lastMove,random);
    const option=suggestions(active).find(c=>c.id===action);
    const follow=followUp(active?.kind==='answer'&&active.continuation?topic:active,id);
    if(!query&&!option&&!direct.has(action))return unavailable();
    if(id==='open'&&active?.movie&&get().library){await library.open(active.movie);return;}
    clearSpeech();turn?.abort();
    const job=turn=new AbortController(),signal=job.signal;
    const history=lines.slice(-6);
    const ask=query||prompts[id]||option?.label||action;
    add(query||option?.label||moveLabel(id)||{opportunity:'Opportunities',tech:'New tech',projects:'My projects',
      surprise:'Unexpected',business:'Business',world:'World',stand:'Take a breather',hop:'Jump across',
      fish:'Go fishing',seat:'Take a seat',smoke:'Smoke break',push:'Try some push-ups'}[action]||action,true);
    busy=true;status();
    let item;
    try{
      if(follow&&follow.text!==active?.text)item={...follow,continuation:true};
      else if(moves.includes(id)){
        if(!boardReady)item={kind:'info',text:'My board isn’t ready. I can still hang out on the camera.'};
        else{
          item=requestCue(id,get().style,called.get(id));
          if(onDesk())called.set(id,item.id);
          else item={kind:'move',pose:id,text:moveLabel(id)+' is up next. Show the desk in the next minute to see it.'};
          lastMove=id;
        }
      }else if(id==='unlearned')item={kind:'info',text:'That one’s outside my bag. Want a tre flip, a three, or a gazelle?'};
      else if(direct.has(id)||id==='thought'&&option)item=await director.select(id,query,signal);
      else if(id==='reason'&&active?.why)item={kind:'answer',text:[active.why,active.detail].filter(Boolean).join(' ')};
      else{
        const model=get().model;
        // Never mix the large experimental model and voice graphs in VRAM.
        if(model==='muse')voice.stop();
        const context=[
          topic?[topic.text,topic.meaning,topic.why,topic.source,topic.published?'Published '+topic.published:'',
            topic.updated?'Updated '+topic.updated:'',topic.event?'Event '+topic.event:'Event date unknown.'].filter(Boolean).join(' '):'',
          memory.context(ask,topic)
        ].filter(Boolean).join('\n');
        const text=await ai(install,model,{question:ask,history,context,style:get().style},signal);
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
    if(op==='closed'){opened=resting=false;cancel();return;}
    if(!allowed())return;
    if(op==='ready'){
      if(!opened){
        // Opening a bubble keeps the current line audible. Discard only
        // unfinished background work, which must not replace that line.
        turn?.abort();turn=null;spoken?.abort();spoken=null;
        opened=true;resting=false;arm();
      }
      wall({dismiss:true});status({cover:lastCover,avatar:install.portrait?.(get().look),photo:!lines.length?install.portrait?.(get().look,true):undefined});return;
    }
    if(!opened)return;
    if(op==='rest'){
      const away=value===true;
      if(away!==resting){
        resting=away;
        if(!away){
          if(!busy&&turn){turn.abort();turn=null;}
          resumeAfterPause();
        }
      }
      return;
    }
    if(op==='details'){details();return;}
    if(op==='configure'){configure(id,value);return;}
    if(op==='clear'){
      cancel();lines.length=0;active=topic=lastCover=null;lastMove='';called.clear();wall({dismiss:true});status({photo:install.portrait?.(get().look,true)});return;
    }
    if(op==='cancel'){cancel();status();return;}
    if(op==='hush'){halt();status();return;}
    if(op==='sample'&&!recording&&!busy){
      clearSpeech();return readAloud(cues.find(c=>c.id==='glass'),false,true);
    }
    if(op==='listen'){
      if(busy)return;
      halt();recording=true;status();return;
    }
    if(op==='draft')return dictate(value);
    if(op==='reply'){resting=false;return response(id,value);}
    if(op==='repeat'&&!recording&&!busy&&active){clearSpeech();return readAloud(active);}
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
    const wasHidden=hidden,wasQuiet=quiet;
    hidden=mode==='hidden';
    if(typeof registered==='boolean')shortcut=registered;
    quiet=paused;
    if((paused&&!wasQuiet)||(hidden&&!wasHidden&&!opened&&!overWork())){
      if(!opened||resting){turn?.abort();turn=null;}
      halt();
      wall({dismiss:true});
    }
    if(!paused&&(wasQuiet||(wasHidden&&!hidden&&!overWork())))resumeAfterPause();
    if(!paused&&!hidden)playQueued();
    if(wasQuiet!==paused)status();
  }
  if(schedule){
    timer=setInterval(()=>{ambient().catch(()=>{});},5500);
    timer.unref();
  }
  return {desk,panel,attach,presence,ambient,config,voiceResult,output:()=>({...audio}),
    async chat(data){try{await chat(data);}catch{tell({type:'notice',text:'That action didn’t work. Check the selection and try again.'});}},
    close(){
      if(closed)return;
      closed=true;opened=false;clearInterval(timer);cancel();news.close();voice.close();
    }};
}
