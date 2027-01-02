// The native main screen alone receives the display mesh. The wallpaper
// has no access to the profile, conversations, microphone or network.
import * as T from './vendor/three.module.js';
import {actor} from './hero-rig.js';
import {loadBoard} from './hero-board.js';
import {perform} from './hero-action.js';

export function seatMate({contacts,water,camera,scene,glass,tea,light,sunSide,room,desk,controls,wake}){
  const link=window.wallDesk;
  if(!controls||!link?.primary||!link.request)return;
  const button=document.getElementById('guest'),bubble=document.getElementById('remark');
  if(!button||!bubble)return;
  const {signal}=controls;
  const point=new T.Vector3();
  let guest,options={},look='',loading='',serial=0,picture=0,previous=0,spoken=0,talk=[],expires=0;
  let lastHit=0,x=-2000,y=-2000,signature='',dirty=false;
  const paint=()=>{dirty=true;wake();};
  const ask=(name,data={})=>link.request({op:'hero',name,...data});
  function stop(){
    guest?.dispose();guest=null;look='';
    button.hidden=bubble.hidden=true;
    contacts?.forEach(p=>p.set(0,2,0));water?.set(0,0,0,0);
    delete document.body.dataset.arrived;delete document.body.dataset.guest;delete document.body.dataset.pose;
    picture++;talk=[];expires=0;lastHit=0;signature='';
    if(!signal.aborted){controls.setArea();paint();}
  }
  let transcript='',captionTimer;
  function sayAlong(cue){
    clearTimeout(captionTimer);
    if(!transcript||bubble.hidden)return;
    if(!cue){bubble.textContent=transcript;transcript='';x=-2000;paint();return;}
    let i=0;
    function word(){
      if(signal.aborted||!transcript)return;
      const ms=Date.now()-cue.start;
      while(i<cue.words.length&&cue.words[i][0]<=ms)i++;
      if(i){
        bubble.textContent=transcript.slice(0,cue.words[i-1][1]);
        x=-2000;paint();
      }
      if(i<cue.words.length)captionTimer=setTimeout(word,Math.max(5,cue.words[i][0]-ms));
    }
    word();
  }
  function changeNote(text,seconds=18,wait=false){
    clearTimeout(captionTimer);transcript=wait?text:'';
    if(wait)text='…';
    bubble.textContent=text||'';
    bubble.hidden=!text;expires=performance.now()+1000*seconds;
    x=-2000;paint();
  }
  async function dress(config){
    if(signal.aborted||!config||!Object.hasOwn(config,'enabled'))return;
    options=config;
    if(!config.available||!config.enabled){++serial;loading='';stop();return;}
    const outfit=config.look;
    if(!Object.hasOwn(config.looks||{cap:true},outfit))return;
    if(loading===outfit)return;
    const n=++serial;
    loading='';
    if(look===outfit&&guest){
      if(config.present===false)ask('shown',{look,board:!!guest.gear.board}).catch(()=>{});
      return;
    }
    loading=outfit;
    try{
      // Once the newer rig is present, only the selected local fabric changes.
      // Preserve movement, the board, the caption and speech in progress.
      if(guest?.dress&&look!=='cap'&&outfit!=='cap'){
        const current=guest;
        const map=await ask('fabric',{look:outfit});
        const valid=()=>current===guest&&n===serial&&!signal.aborted;
        if(!valid()||!await current.dress(map,valid)||!valid())return;
        look=outfit;document.body.dataset.guest=look;paint();
        ask('shown',{look,board:!!guest.gear.board}).catch(()=>{});
        return;
      }
      const [data,tackle]=await Promise.all([ask('asset',{look:outfit}),ask('tackle',{look:outfit}).catch(()=>null)]);
      if(n!==serial||signal.aborted)return;
      if(data?.version!==1||data.look!==outfit)throw Error('Missing outfit');
      const character=await actor(data,light,sunSide,room);
      if(n!==serial||signal.aborted){character.dispose();return;}
      const board=await loadBoard(data.board,light,room);
      if(n!==serial||signal.aborted){board?.dispose();character.dispose();return;}
      const ready=perform(scene,character,data.skate,light,room,board,tackle);
      stop();guest=ready;look=outfit;previous=0;
      document.body.dataset.guest=look;
      button.hidden=false;
      paint();
      ask('shown',{look,board:!!guest.gear.board}).catch(()=>{});
    }catch{
      if(n===serial&&!signal.aborted)ask('problem',{look:outfit}).catch(()=>{});
    }finally{if(n===serial)loading='';}
  }
  async function sleeve(src){
    if(!guest||typeof src!=='string'||src.length>1500000||!/^data:image\/(?:jpeg|webp|png);base64,/.test(src))return;
    const n=++picture;
    const bytes=Uint8Array.from(atob(src.split(',')[1]),b=>b.charCodeAt(0));
    const image=await createImageBitmap(new Blob([bytes]),{imageOrientation:'flipY'});
    if(n!==picture||!guest||signal.aborted){image.close();return;}
    if(image.width>2048||image.height>2048){image.close();return;}
    const art=new T.Texture(image);art.anisotropy=4;art.flipY=false;art.colorSpace=T.SRGBColorSpace;art.needsUpdate=true;
    art.addEventListener('dispose',()=>image.close());
    guest.gear.photo(art);guest.do('dvd');paint();
  }
  function message(event){
    if(event.config)void dress(event.config);
    if(!guest)return;
    if(event.dismiss)changeNote('');
    if(event.text)changeNote(event.text.slice(0,256),Math.min(48,16+event.text.length*.084),event.waitForVoice);
    if(event.caption||event.endCaption)sayAlong(event.caption);
    if(event.cover)sleeve(event.cover).catch(()=>{});
    if(event.pose&&event.pose!=='dvd')guest.do(event.pose);
    if(Array.isArray(event.voice)){spoken=performance.now();talk=event.voice.slice(0,1250);}
    paint();
  }
  const unhook=link.on('hero',message);
  const hide=link.on('quiet',mode=>{if(mode){talk=[];previous=0;changeNote('');}});
  const open=()=>{changeNote('');link.hero?.();};
  button.addEventListener('click',open,{signal});
  bubble.addEventListener('click',open,{signal});
  button.addEventListener('pointerenter',paint,{signal});
  const reset=()=>{x=-2000;paint();};
  window.addEventListener('resize',reset,{signal});
  signal.addEventListener('abort',()=>{
    ++serial;clearTimeout(captionTimer);unhook?.();hide?.();stop();
    // A disabled display cannot keep scheduling conversations.
    ask('gone').catch(()=>{});
  },{once:true});
  ask('desk').then(c=>{if(!serial)return dress(c);}).catch(()=>{});
  function hit(now){
    if(!guest)return;
    if(now-lastHit<65&&!dirty)return;
    const head=point.copy(guest.mark).project(camera);
    const a=Math.round((1+head.x)*.5*innerWidth),b=Math.round((1-head.y)*.5*innerHeight);
    const sig=String(bubble.hidden)+'|'+guest.air+'|'+innerWidth+'|'+innerHeight;
    if(sig===signature&&Math.abs(x-a)+Math.abs(y-b)<8)return;
    signature=sig;x=a;y=b;lastHit=now;
    const near=document.body.dataset.couch==='on';
    const size=Math.max(26,innerHeight*(near?.13:.054));
    button.style.transform='translate3d('+Math.round(a-.5*size)+'px,'+Math.round(b-size*.43)+'px,0)';
    if(!bubble.hidden){
      const w=bubble.offsetWidth,h=bubble.offsetHeight,margin=16;
      const side=near&&b-size*.55-h<margin;
      bubble.toggleAttribute('data-side',side);
      const pivot=side?(a>innerWidth*.5?margin:innerWidth-margin-w):a-.5*w;
      const left=Math.max(margin,Math.min(innerWidth-margin-w,Math.round(pivot)));
      const top=Math.max(margin,Math.round(side?innerHeight*.072:b-size*.64-h));
      bubble.style.setProperty('--tail',Math.max(21,Math.min(w-21,a-left))+'px');
      bubble.style.transform='translate3d('+left+'px,'+top+'px,0)';
    }
    controls.setArea();
  }
  return {update(still){
    if(!guest)return false;
    const now=performance.now();
    if(!bubble.hidden&&now>expires&&!bubble.matches(':hover,[data-hot]'))changeNote('');
    const dt=previous?Math.min(.06,(now-previous)*.001):0;previous=now;
    const frame=Math.max(0,(now-spoken)*.025),i=Math.floor(frame);
    const a=talk[i]||0,b=talk[i+1]||0;
    const sample=a+(b-a)*(frame-i);
    const moved=guest.tick(still?0:dt,desk.layout,glass,tea,{talk:sample,still,drag:desk.dragging,
      smoke:options.smoke!==false,eye:button.matches('[data-hot],:hover')||!!sample});
    if(contacts)guest.supports(contacts);
    if(water)water.copy(guest.gear.angling.water);
    const state=guest.arrived?guest.name:'';
    if(document.body.dataset.arrived!==state)document.body.dataset.arrived=state;
    if(document.body.dataset.pose!==guest.name)document.body.dataset.pose=guest.name;
    return dirty||moved;
  },place(){hit(performance.now());dirty=false;},get mark(){return guest?.follow;},get smoke(){return guest?.gear.smoke;}};
}
