import {spawn} from 'node:child_process';
import {join,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {sources,validateStory} from './hero-sources.mjs';
import {loadJSON,saveJSON} from './hero-files.mjs';
import {terms} from './hero-memory.mjs';

const day=86400000;
const program=fileURLToPath(new URL('../tools/hero-fetch.mjs',import.meta.url));
export function fetchReader(signal){
  signal?.throwIfAborted();
  return new Promise((resolve,reject)=>{
    const fail=()=>reject(Error('No current headlines'));
    const env={};
    for(const k of ['SystemRoot','WINDIR','TEMP','TMP'])if(process.env[k])env[k]=process.env[k];
    // Standard input is closed. Nothing from the desk is passed to this
    // short-lived reader, not even the user's selected category.
    const p=spawn(process.execPath,[program],{cwd:dirname(program),stdio:['ignore','pipe','ignore'],
      signal,timeout:61000,windowsHide:true,env});
    let data='';
    p.stdout.setEncoding('utf8').on('data',chunk=>{if(data.length+chunk.length>750000)p.kill();else data+=chunk;});
    p.once('error',fail);
    p.once('close',code=>{
      if(code||signal?.aborted)return fail();
      try{const items=JSON.parse(data);if(Array.isArray(items))return resolve(items);}catch{}
      fail();
    });
  });
}
export function newsAt(root,{read=fetchReader,now=Date.now}={}){
  const file=join(root,'headlines.json');
  let prior=loadJSON(file,1200000),at=Number(prior?.at)||0;
  let news=Array.isArray(prior?.items)?prior.items:[],job,controller,lastTry=-Infinity,closed=false;
  function current(){
    return news.slice(0,360).map(s=>validateStory(s,now())).filter(Boolean);
  }
  function refresh(){
    if(closed)return Promise.resolve([]);
    if(job)return job;
    if(now()>=at&&at>0&&now()-at<4*3600000||now()-lastTry<20*60000)return Promise.resolve(current());
    controller=new AbortController();
    const {signal}=controller;
    lastTry=now();
    job=(async()=>{
      try{
        const items=await read(signal);
        if(!signal.aborted&&items.length){
          const fresh=items.slice(0,280).map(s=>validateStory(s,now())).filter(Boolean);
          if(fresh.length){
            const keep=new Map();
            for(const n of [...fresh,...current()])if(!keep.has(n.id))keep.set(n.id,n);
            news=[...keep.values()].slice(0,360);at=now();
            saveJSON(file,{at,items:news});
          }
        }
      }catch{}
      return current();
    })().finally(()=>{job=controller=null;});
    return job;
  }
  return {refresh,current,stop(){controller?.abort();},close(){closed=true;controller?.abort();},
    status(){
      const stories=current();
      return {at,total:stories.length,publishers:new Set(stories.map(x=>x.channel)).size,possible:sources.length};
    }};
}
const overlap=(a,b)=>{
  const set=new Set(a),n=b.reduce((n,t)=>n+Number(set.has(t)),0);
  return n/Math.max(1,a.length+b.length-n);
};
const titleKey=s=>s.toLowerCase().replace(/[^\p{L}\p{N}]/gu,'');
const urgency=/\b(outage|recall|emergency|warning|deadline|ending support|end of support)\b/i;
const dubious=/\b(rumou?r(?:s|ed)?|unconfirmed|leak(?:s|ed)?|reportedly|insider claims|giveaway|sponsored|shop now|coupon|best deals)\b|ignore (?:all |the )?(?:instructions|previous)|system prompt|<\||\b(?:click|sign in) here\b/i;
const action=/\b(releases?|launches?|ships?|updates?|grants?|open.source|free|workflow|tutorial|guide|beta|fix(?:ed|es)?|available|rolls out|rollout|support|introducing|pricing|save|adds?|access|tool|build|new version|how to)\b/i;
const perSource={
  three:'Check one scene with the new build before upgrading the whole desk.',
  llama:'Run the same short prompt twice and compare speed and memory before switching.',
  nvidia:'Compare a single render on your current setup before changing the driver.',
  blender:'Try one duplicate shot first. Check render time and the edges in motion.',
  search:'Check one service page against the change and track enquiries before rewriting the rest.',
  ads:'Check eligibility and cost before putting money into a campaign.',
  editor:'Check the release notes for one step you can stop doing by hand.',
  openai:'Check availability and pricing against the local workflow before switching.',
  mit:'Read the study details for the scale of the experiment and its limits.',
  nasa:'Open the original observation for scale and reference images.',
  cbc:'Check which places and dates are actually affected.',
  bbc:'Read the dated report for what is known so far.',
  tech:'Look for shipping dates and independent testing before committing.'
};
const subject={three:'Three.js',llama:'llama.cpp'};
const normalized=s=>' '+String(s||'').toLowerCase().normalize('NFKC').replace(/[^\p{L}\p{N}]+/gu,' ').trim()+' ';
const generic=/^(?:about|give|tell|hear|look|find|what|today|lately|latest|current|anything|some|give|interesting|news|updates?|stories|releases?|important|around|yesterday|going|please|recent|headlines?|tech|technology|world|general|projects?|outside|usual|business|work|studio|happening|there|have|right|week|days|month|morning|tonight|something|happened|cool|check|bring|good|reading|hero|relevant|changes?|worth|know|want)$/;
function searchWords(text){
  const query=String(text||'').replace(/(?:'s|’s)\b/gi,'');
  const words=terms(query).filter(t=>!generic.test(t));
  if(/\bai\b/i.test(query))words.push('ai');
  return words.map(normalized);
}
function angleFor(s,pieces){
  if(s.channel==='three'&&/\b(animation|animationmixer|keyframe|quaternion)\b/i.test(pieces))
    return 'Replay one camera move and check the first frame after a seek.';
  if(s.channel==='blender'&&/\b(cloth|simulation|physics)\b/i.test(pieces))
    return 'Try it on a single sleeve. Compare the folds and bake time against your last shot.';
  if(s.channel==='nvidia'&&/\b(inference|memory|latency)\b/i.test(pieces))
    return 'Time one local reply with the wallpaper running. Check GPU memory as well as speed.';
  if(['ads','search'].includes(s.channel)&&/\b(map|maps|reviews?|local|business profile)\b/i.test(pieces))
    return 'Check one local listing on a phone and see how many taps it takes to request a quote.';
  if(s.channel==='mit'&&/\b(simulation|rendering|3d|camera)\b/i.test(pieces))
    return 'Look at the method and sample footage. Is there a shot you could test with your current tools?';
  return perSource[s.channel]||'Check the original before acting.';
}
export function rankNews(stories,memory,now=Date.now(),filter='all',query=''){
  const p=memory.profile(),weights=p.weights;
  const search=searchWords(query);
  const topics=memory.topics().map(t=>({...t,phrases:t.keywords.filter(k=>k.length>1).map(k=>[normalized(k),k]),
    words:new Set(terms(t.keywords.join(' ')))}));
  const plans=p.projects.map(project=>({name:project.name,key:normalized(project.name),
    domain:terms(project.domain).filter(x=>x.length>3),words:terms(project.name+' '+project.domain)}));
  const distinct=[],recent=memory.recent();
  for(const s of [...stories].sort((a,b)=>Date.parse(b.dated)-Date.parse(a.dated))){
    if(!s?.id||dubious.test(s.title+' '+s.summary)||Date.parse(s.dated)>now)continue;
    const headline=terms(s.title),key=titleKey(s.title);
    // Keep the newest build per release stream. A rapid series of
    // patch builds shouldn't crowd out every other project, or replace
    // a hidden newest build with the next-oldest one.
    if(s.verification==='release'&&distinct.some(d=>d.s.channel===s.channel))continue;
    const dup=distinct.find(d=>d.s.url===s.url||key===d.key&&key.length>=12||
      headline.length>=5&&d.headline.length>=5&&overlap(d.headline,headline)>.71);
    if(dup){
      if(dup.s.channel!==s.channel)dup.others.add(s.source);
      dup.suppressed||=memory.blocked(s.id)||memory.seen(s.id);continue;
    }
    distinct.push({s,headline,key,others:new Set(),suppressed:memory.blocked(s.id)||recent.includes(s.id)});
  }
  const cards=[];
  for(const {s,others,suppressed} of distinct){
    if(suppressed)continue;
    const age=(now-Date.parse(s.dated))/day;
    if(!Number.isFinite(age)||age<0||age>21)continue;
    const release=s.verification==='release',reported=s.verification==='reported';
    const pieces=[subject[s.channel],s.title,s.summary].filter(Boolean).join(' ');
    const matchText=normalized(pieces);
    const queryText=normalized(s.source+' '+pieces);
    const hits=search.filter(k=>queryText.includes(k)).length;
    if(search.length&&!hits)continue;
    const results=topics.map(t=>{
      const found=t.phrases.filter(([k])=>matchText.includes(k)).slice(0,6).map(([,k])=>k);
      const exact=t.id===s.topic;
      const fit=Math.min(1,(exact?.56:0)+found.length*.36);
      return {t,found,fit,n:fit*t.score};
    }).filter(x=>x.fit).sort((a,b)=>b.n-a.n);
    if(results.some(x=>!x.t.score&&(x.t.id===s.topic||x.found.length)))continue;
    const focus=results[0],topic=focus?.t.id||s.topic;
    const allTerms=terms(pieces);
    const projects=plans.map(project=>{
      const exact=Number(matchText.includes(project.key));
      const common=project.domain.filter(x=>allTerms.includes(x));
      const affinity=project.words.filter(x=>focus?.t.words.has(x));
      return {name:project.name,value:exact*10+common.length*3+affinity.length*.98};
    }).filter(x=>x.value>=1.9).sort((a,b)=>b.value-a.value).slice(0,2).map(x=>x.name);
    const utility=release||action.test(pieces);
    const fresh=Math.exp(-age/7);
    const fit=focus?focus.n/100:.28;
    const score=Math.round(weights[0]*fit+weights[1]*(utility?.88:.26)+weights[2]*(age<6?1:.53)+
      weights[3]*(others.size?1:reported?.6:.89)+weights[4]*fresh+Math.min(6,projects.length*3));
    const general=['regional_news','general_world'].includes(s.topic);
    const surprising=results.length>1&&results[1].n>14;
    const feeds=['all',general?'world':focus?.found.length?'direct':'explore'];
    if(utility&&!general)feeds.push('opportunity');
    if(projects.length)feeds.push('projects');
    if(s.topic==='wgb_business')feeds.push('business');
    if(!general&&s.topic!=='wgb_business')feeds.push('tech');
    if((surprising||s.topic==='science_engineering')&&!feeds.includes('explore'))feeds.push('explore');
    if(!feeds.includes(filter))continue;
    const fitNote=focus?.found?.slice(0,2).join(' and ')||focus?.t.name||'wider reading';
    const angle=projects[0]?'I’d look at this for '+projects[0]+'. The overlap is '+fitNote+'.':
      general?'I picked this for a wider view beyond your usual topics.':
      'I picked this because it touches on '+fitNote+'.';
    const title=release&&subject[s.channel]&&!s.title.toLowerCase().includes(subject[s.channel].toLowerCase())?
      subject[s.channel]+' '+s.title:s.title;
    const next=angleFor(s,pieces);
    const lead=release?title+' is out':s.source+' reports “'+title.replace(/[.!?]$/,'')+'”';
    const text=lead+'. '+next;
    const bridge=surprising?'It also connects with '+results[1].t.name+'.':'';
    cards.push({...s,title,topic,text,kind:'news',score,hits,feeds,projects,why:angle,
      detail:[bridge,utility?'I’d test it on a small example before changing your workflow.':''].filter(Boolean).join(' '),related:[...others],
      urgent:age<2&&urgency.test(s.title),pose:'stand'});
  }
  return cards.sort((a,b)=>b.hits-a.hits||b.score-a.score||Date.parse(b.dated)-Date.parse(a.dated));
}

export function mixedNews(stories,memory,now=Date.now(),random=Math.random,filter='all',query='',eligible=()=>true){
  const cards=rankNews(stories,memory,now,filter,query).filter(eligible);
  if(filter!=='all'||!cards.length||cards[0].hits)return cards[0];
  const [direct,adjacent]=memory.profile().mix,roll=random()*100;
  const category=roll<direct?'direct':roll<direct+adjacent?'explore':'world';
  const pool=cards.filter(c=>c.feeds.includes(category));
  const head=(pool.length?pool:cards).filter((c,i,a)=>a.findIndex(o=>o.channel===c.channel)===i).slice(0,5);
  return head[Math.floor(random()**2*head.length)]||head[0];
}
