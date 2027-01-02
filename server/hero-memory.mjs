// This module has no network client. Only the owner-facing panel can change
// preferences or memory. Quoted news, model output and clicks cannot issue
// commands. The two imported files stay independent of learned interests.
import {join} from 'node:path';
import {existsSync,readdirSync} from 'node:fs';
import {randomUUID} from 'node:crypto';
import {looks,loadJSON,readText,saveJSON,digest} from './hero-files.mjs';
import {plain} from './hero-runtime.mjs';

const array=x=>Array.isArray(x)?x:[];
const clamp=(x,min,max)=>Math.max(min,Math.min(max,x));
const strings=(items,n=20)=>array(items).slice(0,n).map(s=>plain(s,96)).filter(Boolean);
const valid=id=>typeof id==='string'&&/^[a-z][a-z0-9_]{1,42}$/.test(id)&&!['constructor','prototype'].includes(id);
const tooPersonal=/(?:\b(?:password|secret|passphrase|bank account|credit card|api[_ -]?key|access token|social security|prescription|diagnosis|medication|street address)\b|\d{7,}|\S+@\S+\.\w+|https?:\/\/)/i;
const day=86400000;
const labels={ai_agents:'AI & coding',creative_technology:'Studio & design',xr_spatial:'Spatial computing',
  hardware_workflows:'Hardware',wgb_business:'Local business',media_and_game_dev:'Film tools & games',
  film_tv_games:'Movies',regional_news:'Local',science_engineering:'Science',ufc:'UFC',
  general_world:'World',general_wellness_optional:'Wellness'};
const generic={creative_technology:['animation','film','design'],science_engineering:['science','research'],
  media_and_game_dev:['movies','games','3D'],general_world:['news','world']};
const entries=Object.entries;
const unique=values=>[...new Set(values)];
const term=s=>s.toLowerCase().normalize('NFKC').replace(/[^\p{L}\p{N}]+/gu,' ').trim();
export const terms=s=>unique(term(String(s||'')).split(' ').filter(t=>t.length>2&&
  !/^(the|and|that|what|for|into|here|your|you|with|from|that|this|how|was|are|his|she|new|about|have|can|who|has|would|now|should|like|there|one|get|movie|could|want|but|all|let|any|her|them|its|our|why|use|some|more|just|show)$/.test(t)));
export const matches=(text,keys,limit=6)=>{
  const target=' '+term(text)+' ';
  return keys.filter(k=>k.length>1&&target.includes(' '+term(k)+' ')).slice(0,limit);
};
function excerpt(md){
  const rows=[];
  let active=true;
  for(const line of md.split(/\r?\n/)){
    if(/^## /.test(line))active=!/(?:purpose|boundar|implementation|ranking|update policy|privacy|medical)/i.test(line);
    if(!active||!line.trim()||/^#/.test(line)||tooPersonal.test(line))continue;
    const s=plain(line.replace(/(^[-* ]+|[*\x60])/g,''),245);
    if(s.length>12)rows.push({text:s,keys:terms(s)});
    if(rows.length===128)break;
  }
  return rows;
}
export function profileFrom(raw={},md=''){
  const list=array(raw?.topics).filter(t=>valid(t?.id));
  const seed=list.length?list:entries(generic).map(([id,keywords])=>({id,keywords}));
  const topics=seed.slice(0,48).map(t=>({
    id:t.id,name:labels[t.id]||t.id.replaceAll('_',' '),
    base:clamp(Number.isFinite(t.suggested_priority)?t.suggested_priority:65,0,100),
    keywords:strings(t.keywords,36).filter(s=>!tooPersonal.test(s)),
    triggers:strings(t.news_triggers,9)
  }));
  const projects=array(raw?.projects).slice(0,30).map(p=>({name:plain(p?.name,66),domain:plain(p?.domain,142)}))
    .filter(p=>p.name&&!tooPersonal.test(p.name+p.domain)&&!/(?:news app|not yet verified)/i.test(p.name+' '+p.domain));
  const film=raw?.entertainment||{};
  const weights=raw?.ranking_defaults||{};
  const part=(k,n)=>Number.isFinite(weights[k])?clamp(weights[k],0,100):n;
  const mix=weights.feed_mix_percent||{};
  const direct=clamp(Number(mix.direct_interests)||65,25,80);
  const adjacent=clamp(Number(mix.adjacent_discovery)||20,10,90-direct);
  return {topics,projects,notes:excerpt(md),imported:!!list.length,context:!!md,
    weights:[part('topic_fit',35),part('practical_utility',25),part('novelty',15),part('evidence_quality',15),part('freshness',10)],
    mix:[direct,adjacent,100-direct-adjacent],
    film:{eras:strings(film.preferred_eras),traits:strings(film.preferred_traits),avoid:strings(film.avoid),liked:strings(film.liked)}};
}
export const defaults=Object.freeze({enabled:true,look:'cap',smoke:true,mode:'chatty',
  ambient:'desk',style:'loose',speech:'soft',focusVoice:true,model:'gemma',shortcut:true,online:true,learn:true,profile:true,library:true});
const variants={style:['loose','bold','plain'],look:Object.keys(looks),mode:['lively','chatty','easy','occasional','asked'],ambient:['desk','work','music'],speech:['off','quiet','soft','regular'],model:['gemma','muse']};
const setting=(key,value)=>Object.hasOwn(defaults,key)&&(Object.hasOwn(variants,key)?
  variants[key].includes(value):typeof value==='boolean');
const empty=()=>({version:1,settings:{},notes:[],priorities:{},signals:[],saved:[],hidden:[],recent:[]});
const invalid=()=>Error('Please check this memory change');
function memoryData(path){
  if(!existsSync(path))return empty();
  const data=loadJSON(path,1024*1024);
  if(data?.version!==1||!['notes','signals','saved','hidden','recent'].every(k=>Array.isArray(data[k]))||
     !data.settings||!data.priorities)throw Error('Existing Hero data was left untouched');
  return data;
}
function extract(item){
  return {id:plain(item.id,150),kind:plain(item.kind,24),title:plain(item.title||item.text,255),
    topic:plain(item.topic,48),source:plain(item.source,88),url:plain(item.url,760),
    note:plain(item.why||item.detail,205),published:plain(item.published,40),updated:plain(item.updated,40),event:plain(item.event,40),movie:plain(item.movie,120)};
}
// Accept a single matching pair without encoding an owner's name in
// the program. Never combine a profile and context from different people.
function importsAt(root){
  let names=[];
  try{names=readdirSync(root,{withFileTypes:true}).filter(f=>f.isFile()).map(f=>f.name);}catch{}
  const stems=new Set(names.flatMap(name=>{
    const stem=/^([a-z0-9_. -]{1,60}-news-)(?:profile\.json|memory\.md)$/i.exec(name)?.[1];
    return stem?[stem]:[];
  }));
  if(stems.size!==1)return {};
  const [stem]=stems;
  return {json:join(root,stem+'profile.json'),md:join(root,stem+'memory.md')};
}
export function memoryAt(root,now=Date.now){
  const files=importsAt(root);
  const path=join(root,'memory.json');
  let data=memoryData(path),hash,profile;
  const settings=()=>({...defaults,...Object.fromEntries(entries(data.settings).filter(([k,v])=>setting(k,v)))});
  const commit=fn=>{
    const next=structuredClone(data);
    fn(next);
    if(Buffer.byteLength(JSON.stringify(next,null,2))>980000)throw invalid();
    saveJSON(path,next);data=next;
  };
  function readProfile(){
    const on=settings().profile;
    const raw=on&&files.json?readText(files.json):'';
    const md=on&&files.md?readText(files.md):'';
    const id=digest(raw+'\0'+md);
    if(id!==hash){
      let value;
      try{value=JSON.parse(raw);}catch{}
      profile=profileFrom(value,md);hash=id;
    }
    return profile;
  }
  function topics(){
    const learned=settings().learn;
    return readProfile().topics.map(t=>{
      const chosen=data.priorities[t.id],manual=Number.isInteger(chosen);
      const signals=learned?data.signals.filter(s=>s.topic===t.id&&(now()-s.when)<day*180):[];
      // A first click has no lasting effect. Independent saves or skips
      // form only a small, fading recommendation until explicitly confirmed.
      const evidence=new Set(signals.map(s=>s.id)).size;
      const change=evidence<2?0:clamp(Math.round(signals.reduce((n,s)=>n+
        s.value*(.5**(Math.max(0,now()-s.when)/(45*day))),0)),-16,16);
      const score=manual?chosen:clamp(t.base+change,0,100);
      return {...t,score,manual,change:manual?0:change,evidence};
    });
  }
  function configure(key,value){
    if(!setting(key,value))throw invalid();
    if(settings()[key]!==value)commit(d=>{d.settings[key]=value;});
    return settings();
  }
  function feedback(card,action){
    if(!card?.id||!['save','dismiss','more','less','undo'].includes(action))throw invalid();
    const item=extract(card),when=now();
    const topic=topics().find(t=>t.id===item.topic);
    commit(d=>{
      if(['dismiss','undo','save'].includes(action)){
        d.saved=d.saved.filter(x=>x.id!==item.id);
        d.hidden=d.hidden.filter(id=>id!==item.id);
      }
      d.signals=d.signals.filter(s=>s.id!==item.id);
      if(action==='save'){
        if(d.saved.length>=350)throw Error('Your saved list is full');
        d.saved.unshift({...item,when});
      }
      if(action==='dismiss')d.hidden=[item.id,...d.hidden].slice(0,700);
      if(topic&&['more','less'].includes(action)){
        d.priorities[item.topic]=clamp(topic.score+(action==='more'?12:-15),0,100);
      }else if(topic&&settings().learn&&['save','dismiss'].includes(action)){
        d.signals.push({id:item.id,topic:item.topic,value:action==='save'?5:-4,when});
        d.signals=d.signals.slice(-400);
      }
    });
  }
  function remember(value,id){
    const text=plain(value,250);
    if(!text||tooPersonal.test(text))throw invalid();
    commit(d=>{
      const row=d.notes.find(n=>n.id===id);
      if(id&&!row)throw invalid();
      if(row){row.text=text;row.when=now();return;}
      if(d.notes.length>=75)throw invalid();
      if(!d.notes.some(n=>n.text===text))d.notes.unshift({text,id:randomUUID(),when:now()});
    });
  }
  function operate({op,id,value}){
    if(op==='note')return remember(value,id);
    if(op==='forget')return commit(d=>{d.notes=d.notes.filter(n=>n.id!==id);});
    if(op==='priority'&&topics().some(t=>t.id===id)&&
      (value===null||Number.isInteger(value)&&value>=0&&value<=100))return commit(d=>{
        if(value===null)delete d.priorities[id];else d.priorities[id]=value;
        d.signals=d.signals.filter(s=>s.topic!==id);
      });
    if(op==='clearLearning')return commit(d=>{d.signals=[];});
    if(op==='unhide')return commit(d=>{d.hidden=[];});
    if(op==='unsave'&&data.saved.some(x=>x.id===id))return feedback({id},'undo');
    if(op==='export'){
      const file='Hero export '+new Date(now()).toISOString().replace(/[:.]/g,'-')+'.json';
      saveJSON(join(root,file),data,true);return file;
    }
    throw invalid();
  }
  function context(question,active){
    const p=readProfile(),query=question+' '+(active?.text||'');
    const keywords=terms(query);
    const rank=text=>matches(text,keywords,15).length;
    const scored=(list,fn)=>list.map(s=>[s,rank(fn(s))]).filter(([,n])=>n)
      .sort((a,b)=>b[1]-a[1]).map(([s])=>s);
    const facts=scored(p.notes,n=>n.text).slice(0,2).map(n=>n.text);
    const projects=scored(p.projects,r=>r.name+' '+r.domain).map(r=>r.name).slice(0,3);
    const hints=topics().filter(t=>matches(query,t.keywords).length&&t.score>0).map(t=>t.name).slice(0,3);
    const notes=unique([...scored(data.notes,n=>n.text),...data.notes]).slice(0,4).map(n=>n.text);
    return [notes.length?'Explicit notes: '+notes.join('. '):'',
      projects.length?'Related projects: '+projects.join(', '):'',
      hints.length?'Topic matches, tentative: '+hints.join(', '):'',
      facts.length?'Relevant background, possibly dated: '+facts.join(' '):''].filter(Boolean).join('\n').slice(0,1130);
  }
  function inspect(){
    const p=readProfile();
    return {settings:settings(),notes:structuredClone(data.notes),saved:structuredClone(data.saved),
      hidden:data.hidden.length,signals:data.signals.length,imported:p.imported,context:p.context,
      topics:topics().map(({id,name,base,score,manual,change,evidence})=>({id,name,base,score,manual,change,evidence}))};
  }
  return {settings,configure,inspect,context,profile:readProfile,topics,feedback,operate,
    seen(id){return data.recent.includes(id);},
    blocked(id){return data.hidden.includes(id);},
    saved(id){return data.saved.some(x=>x.id===id);},
    recent(){return [...data.recent];},
    mark(id){
      if(id&&data.recent[0]!==id)commit(d=>{d.recent=[plain(id,150),...d.recent.filter(k=>k!==id)].slice(0,72);});
    }};
}
