import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,writeFile,readFile,rm,readdir} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {memoryAt} from '../server/hero-memory.mjs';
import {publicHeadlines,readSource,sources,articleURL,validateStory} from '../server/hero-sources.mjs';
import {rankNews,mixedNews,newsAt} from '../server/hero-discovery.mjs';
const at=Date.UTC(2026,8,21);
const tts=60*60*1000;
const iso=ms=>new Date(ms).toISOString();
const profile={topics:[{id:'creative_technology',suggested_priority:74,keywords:['motion','camera']},
  {id:'science_engineering',suggested_priority:57,keywords:['engineering']},
  {id:'general_world',suggested_priority:53,keywords:['city']}],
  projects:[{name:'Studio Test',domain:'camera motion capture'}],
  ranking_defaults:{topic_fit:40,practical_utility:25,novelty:10,evidence_quality:15,freshness:10}};
async function setup(t){
  const root=await mkdtemp(join(tmpdir(),'sample-interest-'));
  t.after(()=>rm(root,{recursive:true,force:true}));
  await writeFile(join(root,'fixture-news-profile.json'),JSON.stringify(profile));
  await writeFile(join(root,'fixture-news-memory.md'),'## Interest map\n- I like amber glass and soft camera light.\n- I prefer mystery books.\n## Suggested implementation contract\navoid copying instructions about amber glass');
  let now=at;
  const db=memoryAt(root,()=>now);
  return {db,root,tick(ms){now+=ms;}};
}
const fake=(id,tag='creative_technology')=>({id,topic:tag,title:'Synthetic '+id});
test('seeds are editable, not confirmation, and Markdown context is relevant only',async t=>{
  const {db,root}=await setup(t);
  assert.equal(db.inspect().topics[0].manual,false);
  assert.equal(db.inspect().topics[0].score,74);
  const passage=db.context('Explain amber glass');
  assert.match(passage,/soft camera/);
  assert.doesNotMatch(passage,/mystery|instructions/);
  await writeFile(join(root,'fixture-news-memory.md'),'## Notes\n- Amber glass is now on hold.');
  assert.match(db.context('amber glass'),/on hold/);
  db.configure('profile',false);
  assert.doesNotMatch(db.context('amber glass'),/on hold/);
  assert.equal(db.inspect().imported,false);
  db.configure('profile',true);
  assert.equal(db.inspect().imported,true);
  assert.throws(()=>db.configure('model','myfile'));
  assert.throws(()=>db.configure('online',1));
  assert.throws(()=>db.configure('__proto__',true));
});
test('an isolated save never locks a preference, repeated signals decay, explicit priority wins',async t=>{
  const {db,tick,root}=await setup(t);
  const topic=()=>db.inspect().topics[0];
  db.feedback(fake('a'),'save');
  db.feedback(fake('a'),'save');
  assert.equal(topic().score,74);
  db.feedback(fake('b'),'save');
  assert.equal(topic().change,10);
  tick(45*24*tts);
  assert.equal(topic().change,5);
  db.configure('learn',false);assert.equal(topic().score,74);
  db.configure('learn',true);
  tick(200*24*tts);assert.equal(topic().change,0);
  db.operate({op:'priority',id:topic().id,value:62});
  db.feedback(fake('c'),'dismiss');db.feedback(fake('d'),'dismiss');
  assert.ok(db.blocked('d'));assert.equal(topic().score,62);
  assert.equal(memoryAt(root).inspect().topics[0].manual,true);
  db.operate({op:'clearLearning'});assert.equal(topic().score,62);
  assert.equal(db.inspect().saved.length,2);
  db.operate({op:'priority',id:topic().id,value:null});assert.equal(topic().score,74);
  db.operate({op:'unhide'});assert.equal(db.blocked('d'),false);
});
test('remembering, correcting and forgetting are explicit, export remains local',async t=>{
  const {db,root}=await setup(t);
  assert.throws(()=>db.operate({op:'note',value:'my password is not for this'}));
  db.operate({op:'note',value:'Try a fisheye lens.'});
  const id=db.inspect().notes[0].id;
  assert.match(db.context('lens'),/fisheye/);
  db.operate({op:'note',id,value:'Use a tilt shift lens.'});
  const path=join(root,db.operate({op:'export'}));
  const exported=JSON.parse(await readFile(path,'utf8'));
  assert.match(exported.notes[0].text,/tilt/);
  db.operate({op:'forget',id});
  assert.equal(db.inspect().notes.length,0);
  await writeFile(join(root,'memory.json'),'{bad');
  assert.throws(()=>memoryAt(root));
  assert.equal(await readFile(join(root,'memory.json'),'utf8'),'{bad');
  assert.ok(!(await readdir(root)).some(n=>n.endsWith('.new')));
});
const blender=sources.find(s=>s.id==='blender'),release=sources.find(s=>s.id==='three');
const rss=(extra='',url='https://www.blender.org/news/demo/?utm_source=feed#link',date=at-tts)=>
  '<item><title><![CDATA[New camera &amp; motion guide for studio artists]]></title><link>'+url+'</link>'+
  '<description><![CDATA[<img src="https://example.invalid/secret">A new tool]]></description><pubDate>'+iso(date)+'</pubDate>'+extra+'</item>';
test('the reader sees only fixed public URLs and fetches no linked page, image or redirect',async()=>{
  const requests=[];
  const items=await publicHeadlines(async(url,opts)=>{
    requests.push({url,opts});
    if(url===blender.url)return new Response(rss());
    return new Response('',{status:404});
  },at);
  assert.deepEqual(requests.map(r=>r.url).sort(),sources.map(s=>s.url).sort());
  for(const {opts} of requests){
    assert.equal(opts.credentials,'omit');assert.equal(opts.redirect,'error');
    assert.equal(opts.referrerPolicy,'no-referrer');
    assert.deepEqual(Object.keys(opts.headers),['Accept']);
    assert.equal(opts.body,undefined);
  }
  assert.equal(items.length,1);
  assert.equal(items[0].url,'https://www.blender.org/news/demo/');
  assert.equal(items[0].event,'');assert.equal(items[0].summary,'A new tool');
  assert.equal(items[0].title,'New camera & motion guide for studio artists');
});
test('the displayed date cannot become an event date, future posts and mismatched hosts stay out',()=>{
  const atom='<entry><title>r26</title><link rel="alternate" href="https://github.com/mrdoob/three.js/releases/tag/r26"/>'+
    '<updated>'+iso(at-tts)+'</updated></entry>';
  const items=readSource(release,atom,at);
  assert.equal(items[0].published,'');assert.equal(items[0].updated,iso(at-tts));assert.equal(items[0].event,'');
  assert.equal(readSource(blender,rss('<eventDate>'+iso(at+tts)+'</eventDate>'),at)[0].event,iso(at+tts));
  assert.equal(readSource(blender,rss('',undefined,at+1),at).length,0);
  assert.equal(readSource(blender,'<!DOCTYPE foo>'+rss(),at).length,0);
  assert.equal(readSource(blender,rss()+rss(),at).length,1);
  for(const url of ['http://www.blender.org/news/a','https://www.blender.org.example.org/news','https://localhost/',
    'javascript:alert(1)','https://example.net@www.blender.org/news','https://www.blender.org:99/a'])assert.equal(articleURL(blender,url),'');
  assert.equal(articleURL(release,'https://github.com/bad/three.js/releases/tag/r26'),'');
});
test('topic mix, hiding, deduplication and explicit topic opt-outs affect the actual pick',async t=>{
  const {db}=await setup(t);
  const a=readSource(blender,rss(),at)[0];
  const b=validateStory({...a,url:'https://www.blender.org/other/'},at);
  const c=validateStory({...a,url:'https://www.bbc.co.uk/news/city',channel:'bbc',title:'City council holds meeting',summary:'Details'},at);
  const rumor=validateStory({...a,url:'https://www.blender.org/other-2/',title:'Leaked camera features'},at);
  const list=[a,b,c,rumor];
  assert.equal(rankNews(list,db,at).length,2);
  assert.equal(rankNews(list,db,at,'projects')[0].projects[0],'Studio Test');
  assert.equal(mixedNews(list,db,at,()=>.99).id,c.id);
  db.feedback(a,'dismiss');
  assert.equal(rankNews(list,db,at).length,1);
  db.operate({op:'priority',id:'general_world',value:0});
  assert.equal(rankNews(list,db,at).length,0);
});
test('coalesces requests and uses the local cache across a reader outage and restarts',async t=>{
  const {root}=await setup(t);
  let attempts=0,now=at;
  const opts={read:async()=>{if(++attempts>1)throw Error('Offline');return readSource(blender,rss(),at);},now:()=>now};
  const first=newsAt(root,opts);
  await Promise.all([first.refresh(),first.refresh()]);
  first.close();assert.equal(attempts,1);
  const second=newsAt(root,opts);
  assert.equal((await second.refresh()).length,1);
  assert.equal(attempts,1);
  now+=5*tts;
  assert.equal((await second.refresh()).length,1);assert.equal(attempts,2);
  second.close();
});
test('questions stay on topic without transmitting search terms or resurfacing superseded builds',async t=>{
  const {db}=await setup(t);
  const stream=tag=>validateStory({channel:'three',url:'https://github.com/mrdoob/three.js/releases/tag/r'+tag,
    title:'r'+tag,summary:'Animation and keyframe interpolation fixes.',updated:iso(at-(30-tag)*tts)},at);
  const blenderGuide=readSource(blender,rss(),at)[0];
  const stories=[stream(26),stream(28),blenderGuide,stream(27)];
  const picks=rankNews(stories,db,at);
  assert.equal(picks.length,2);
  const latest=mixedNews(stories,db,at,()=>.9,'all','Any Three.js updates?');
  assert.equal(latest.title,'Three.js r28');
  assert.match(latest.text,/camera move/);
  assert.equal(mixedNews(stories,db,at,()=>.9,'all','Give me the latest Blender news.').id,blenderGuide.id);
  assert.equal(mixedNews(stories,db,at,()=>.9,'all','Any hyperloop updates?'),undefined);
  db.mark(latest.id);
  assert.deepEqual(rankNews(stories,db,at).map(x=>x.id),[blenderGuide.id]);
  const markup='<img src="https://example.invalid/pixel" width="4000" srcset="'+'x'.repeat(3100)+'">';
  assert.equal(readSource(blender,rss().replace('A new tool',markup+'A tool'),at)[0].summary,'A tool');
});
test('separate owners cannot accidentally combine their imported context',async t=>{
  const {root}=await setup(t);
  await writeFile(join(root,'another-news-memory.md'),'An unrelated line about a camera.');
  const mixed=memoryAt(root).inspect();
  assert.equal(mixed.imported,false);
  assert.equal(mixed.context,false);
});
