// Same public desk for every installation. A user's name, interests, model,
// library, location, voice, prompts and even the current topic are never
// parameters of a feed request. Every publisher sees a normal HTTPS read.
import {createHash} from 'node:crypto';
const feed=(id,source,url,topic,kind,hosts)=>Object.freeze({id,source,url,topic,kind,
  hosts:Object.freeze(hosts||[new URL(url).hostname])});
export const sources=Object.freeze([
  feed('blender','Blender','https://www.blender.org/feed/','creative_technology','primary',['www.blender.org','studio.blender.org','code.blender.org']),
  feed('three','Three.js releases','https://github.com/mrdoob/three.js/releases.atom','media_and_game_dev','release'),
  feed('llama','llama.cpp releases','https://github.com/ggml-org/llama.cpp/releases.atom','ai_agents','release'),
  feed('editor','VS Code','https://code.visualstudio.com/feed.xml','ai_agents','primary'),
  feed('nvidia','NVIDIA Developer','https://developer.nvidia.com/blog/feed/','hardware_workflows','primary'),
  feed('openai','OpenAI','https://openai.com/news/rss.xml','ai_agents','primary'),
  feed('mit','MIT News','https://news.mit.edu/rss/feed','science_engineering','institution'),
  feed('nasa','NASA','https://www.nasa.gov/feed/','science_engineering','institution',['www.nasa.gov','science.nasa.gov','blogs.nasa.gov']),
  feed('search','Google Search Central','https://developers.google.com/search/blog/feed.xml','wgb_business','primary'),
  feed('ads','Google Commerce','https://blog.google/products/ads-commerce/rss/','wgb_business','primary'),
  feed('cbc','CBC News','https://www.cbc.ca/webfeed/rss/rss-canada','regional_news','reported'),
  feed('bbc','BBC News','https://feeds.bbci.co.uk/news/world/rss.xml','general_world','reported',['www.bbc.com','www.bbc.co.uk']),
  feed('tech','The Verge','https://www.theverge.com/rss/index.xml','xr_spatial','reported')
]);
export function articleURL(feed,value){
  if(typeof value!=='string'||value.length>760||!/^\s*https:\/\//i.test(value)||/[\s\\\u0000-\u001f\u007f]/.test(value.trim()))return '';
  try{
    const u=new URL(value.trim());
    if(u.protocol!=='https:'||u.username||u.password||u.port||!feed.hosts.includes(u.hostname)||u.pathname==='/')return '';
    if(feed.kind==='release'&&!u.pathname.startsWith(new URL(feed.url).pathname.replace(/\.atom$/,'/tag/')))return '';
    if(/(?:^|\/)(?:redirect|out|login|logout|share|oauth|download)(?:\/|$)/i.test(u.pathname))return '';
    u.hash='';u.search='';
    return u.href;
  }catch{return '';}
}
export const itemId=url=>'news-'+createHash('sha256').update(url).digest('hex').slice(0,26);
export function validateStory(story,now=Date.now()){
  const channel=sources.find(s=>s.id===story?.channel);
  if(!channel)return;
  const url=articleURL(channel,story.url);
  const title=clean(story.title,185);
  const published=Date.parse(story.published),updated=Date.parse(story.updated);
  const dated=story.published?published:updated;
  if(!url||title.length<2||!Number.isFinite(dated)||dated>now||now-dated>45*86400000)return;
  const event=Date.parse(story.event);
  return {id:itemId(url),channel:channel.id,url,title,summary:clean(story.summary,275),
    dated:new Date(dated).toISOString(),
    published:Number.isFinite(published)?new Date(published).toISOString():'',
    updated:Number.isFinite(updated)&&updated<=now?new Date(updated).toISOString():'',
    event:Number.isFinite(event)&&event>=Date.UTC(1980,0)&&event<=now+366*86400000?new Date(event).toISOString():'',
    source:channel.source,verification:channel.kind,topic:channel.topic};
}
function decode(value){
  const entities={amp:'&',apos:"'",quot:'"',lt:'<',gt:'>',nbsp:' ',lsquo:'‘',rsquo:'’',ndash:'–',mdash:'—'};
  return value.replace(/&(#x[0-9a-f]{1,6}|#\d{1,7}|[a-z]{2,6});/gi,(s,id)=>{
    if(id[0]!=='#')return entities[id]||' ';
    const n=Number(id.slice(1).replace(/^x/i,'0x'));
    return n>0&&n<0x110000?String.fromCodePoint(n):' ';
  });
}
const clean=(raw,max)=>typeof raw==='string'?decode(raw.slice(0,6000))
  .replace(/<(?:style|script)\b[^>]*>[\s\S]*?<\/(?:style|script)>/gi,' ')
  .replace(/<[^>]*(?:>|$)/g,' ').replace(/https?:\/\/\S+/gi,'')
  .replace(/^\s*(?:img|a|figure|source)\s+(?:width|height|src(?:set)?|alt|class|href)\s*=[\s\S]*$/i,'')
  .replace(/[<>|\u0000-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/gu,' ')
  .replace(/\s+/g,' ').trim().slice(0,max):'';

// Parse only the bounded fields used here. No XML document resolution,
// article loads, embedded media, tracking pixels, browser cookies or HTML.
function field(chunk,key){
  const start=chunk.match(new RegExp('<'+key+'(?:\\s[^>]{0,1200})?>','i'));
  if(!start)return '';
  const i=start.index+start[0].length,j=chunk.indexOf('</'+key+'>',i);
  return j<i?'':chunk.slice(i,j).trim().replace(/^<!\[CDATA\[|\]\]>$/g,'').trim();
}
function linkFrom(chunk){
  const value=field(chunk,'link');
  if(value&&!value.startsWith('<'))return decode(value);
  for(const [tag] of chunk.matchAll(/<link\s[^>]{1,1200}>/gi)){
    if(/\brel=/.test(tag)&&!/\brel=["']alternate["']/.test(tag))continue;
    const href=tag.match(/\bhref=["']([^"']+)["']/i)?.[1];
    if(href)return decode(href);
  }
}
export function readSource(channel,xml,now=Date.now()){
  if(typeof xml!=='string'||xml.length>3600000||/<!DOCTYPE|<!ENTITY/i.test(xml.slice(0,Math.max(0,xml.search(/<(?:item|entry)\b/i)))))return [];
  const result=[],seen=new Set();
  for(const part of xml.split(/<(?:item|entry)(?:\s[^>]{0,1024})?>/i,101).slice(1)){
    const end=part.search(/<\/(?:item|entry)>/i);
    if(end<0)continue;
    const body=part.slice(0,end);
    const story=validateStory({channel:channel.id,title:field(body,'title'),url:linkFrom(body),
      summary:field(body,'description')||field(body,'summary')||field(body,'content'),
      published:field(body,'pubDate')||field(body,'published')||field(body,'dc:date'),
      updated:field(body,'updated'),event:field(body,'eventDate')||field(body,'ev:startdate')},now);
    if(!story||seen.has(story.id))continue;
    seen.add(story.id);result.push(story);
    if(result.length>=20)break;
  }
  return result;
}

async function readOne(channel,http,now){
  try{
    const res=await http(channel.url,{redirect:'error',credentials:'omit',referrerPolicy:'no-referrer',
      signal:AbortSignal.timeout(11000),headers:{Accept:'application/rss+xml, application/atom+xml, application/xml, text/xml'}});
    if(!res.ok||res.url&&res.url!==channel.url||Number(res.headers.get('content-length'))>3600000)return [];
    const bytes=[];
    let total=0;
    for await(const block of res.body){
      total+=block.length;
      if(total>3600000)return [];
      bytes.push(block);
    }
    return readSource(channel,Buffer.concat(bytes).toString('utf8'),now);
  }catch{return [];}
}
export async function publicHeadlines(http=fetch,now=Date.now()){
  const items=[];
  let next=0;
  async function read(){
    while(next<sources.length)items.push(...await readOne(sources[next++],http,now));
  }
  await Promise.all([read(),read(),read()]);
  return items;
}
