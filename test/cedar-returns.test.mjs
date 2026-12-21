import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {createRequire} from 'node:module';

const source=readFileSync(new URL('../dist/cedar-returns.js',import.meta.url),'utf8');
const endings=['warn','stay','send','leave'];

test('an original bookmark is copied once and verified before upgrading the first night',()=>{
  const key='goster.cedar.returns.v1';
  const old=JSON.stringify({v:1,ending:'warn',c:'',open:false,previous:''});
  const store=new Map([[key,old]]);
  const window={localStorage:{getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,v)}};
  vm.runInNewContext(source,{window});
  const session=window.GosterReturns.create();
  session.visit('bridge',18);
  session.visit('press',18);
  assert.equal(store.get(key+'.original'),old);
  assert.equal(JSON.parse(store.get(key)).night.ending,'warn');
  assert.equal(window.GosterReturns.create().progress.chapter,2);
});
const clues=['bridge','espresso','record','laundry'];
const nextPlaces=[
  ['laundry','record'],['record','laundry'],['espresso','gum'],['bridge','press'],
  ['gum','soda'],['press','laundry'],['gum','record'],['espresso','laundry'],
  ['bridge','soda'],['record','laundry'],['espresso','soda'],
];
const routes=[
  ['press','gum'],['espresso','soda'],['bridge','press'],['soda','record'],
  ['laundry','espresso'],['bridge','record'],['espresso','soda'],['bridge','press'],
  ['record','gum'],['espresso','press'],['gum','bridge'],['press','record'],
];
function browser(saved=null){
  const keys=new Set();
  const localStorage={
    getItem(key){keys.add(key);return saved;},
    setItem(key,value){keys.add(key);saved=value;},
    removeItem(key){keys.add(key);saved=null;},
  };
  const window={localStorage};
  vm.runInNewContext(source,{window});
  return {window,keys,create:window.GosterReturns.create,read:()=>saved};
}

function play(browser,ending,bits){
  const {create}=browser;
  let run=create();
  const replies=[];
  const first=run.start(ending);
  assert.ok(first);
  for(let i=0;i<12;i++){
    const place=i?nextPlaces[i-1][bits[i-1]]:clues[endings.indexOf(ending)];
    assert.equal(run.progress.chapter,i+1);
    assert.equal(run.visit('tower')[1],run.hint());
    for(const stop of ['car','photo','bench','phone','rider','unknown'])assert.equal(run.visit(stop),null);
    const reveal=run.visit(place,i%2?23:8);
    assert.ok(reveal,ending+' '+i+' '+place);
    replies.push(reveal[1]);
    assert.deepEqual(run.visit(place),reveal);
    assert.deepEqual(run.visit('tower'),reveal);
    const guide=run.hint();
    run=create(); // Reload halfway through every chapter.
    assert.equal(run.hint(),guide);
    assert.equal(run.start('send'),guide);
    assert.equal(run.progress.ending,ending);
    if(i===9){
      run.visit(routes[i][bits[i]],13);
      assert.equal(run.progress.completed,9);
    }
    const reply=run.visit(routes[i][bits[i]],13);
    assert.ok(reply);
    replies.push(reply[1]);
    assert.equal(run.progress.completed,i+1);
  }
  assert.equal(create().progress.done,true);
  assert.equal(create().visit('tower')[1],replies.at(-1));
  assert.equal(run.visit('press'),null);
  return {run,replies};
}

test('The first receipt unlocks the side story. A reset affects only its own small bookmark.',()=>{
  const b=browser(),story=b.create();
  assert.equal(story.progress.active,false);
  assert.equal(story.visit('tower'),null);
  for(const invalid of ['','other','__proto__','constructor',null])assert.equal(story.start(invalid),'');
  assert.equal(b.read(),null);
  story.start('warn');
  story.visit('bridge',19.832);
  assert.equal(b.read().includes('19.832'),false);
  assert.ok(b.read().length<128);
  story.reset();
  assert.equal(b.create().progress.chapter,0);
  assert.equal(b.keys.size,1);
  assert.equal(b.read(),null);
});

test('All twelve chapters continue across reloads. The invitation and last cut select four codas.',()=>{
  const outcomes=new Set();
  for(const [i,ending] of endings.entries()){
    const bits=Array(12).fill(i%2);bits[9]=i>>1;
    const b=browser(),{run,replies}=play(b,ending,bits);
    outcomes.add(run.progress.coda);
    for(const [index,line] of replies.entries()){
      const words=line.split(/\s+/).length;
      assert.ok(words>=20&&words<=(index===23?78:35),line);
      assert.doesNotMatch(line,/undefined/);
    }
    assert.ok(b.read().length<128);
    run.start('leave');
    assert.equal(run.progress.chapter,1);
    const replay=run.visit('laundry')[1];
    assert.notEqual(replay,replies[0]);
    assert.match(replay,/This time you catch/);
  }
  assert.equal(outcomes.size,4);
});

test('Early decisions change memories many chapters later even on the same route back',()=>{
  const a=Array(12).fill(0),b=a.slice();b[0]=1;
  const one=play(browser(),'send',a),two=play(browser(),'send',b);
  assert.notEqual(one.replies[10],two.replies[10]);
});

test('an older tab cannot roll back, reset or rewind the saved story',()=>{
  const b=browser(),a=b.create();
  a.start('send');
  const stale=b.create(),oldReset=b.create(),oldRewind=b.create();
  for(const leg of 'record press laundry espresso record bridge espresso soda bridge laundry gum bridge press espresso'.split(' '))a.visit(leg);
  const saved=b.read();
  assert.equal(b.create().progress.chapter,8);
  assert.match(stale.visit('record')[1],/Another tab/);
  assert.equal(stale.progress.chapter,1);
  stale.visit('gum');
  assert.equal(stale.progress.chapter,2);
  oldReset.reset();oldRewind.rewind();
  assert.equal(b.read(),saved);
  assert.equal(b.create().progress.chapter,8);
});

test('a pending choice remains readable from its source and the directory on reload',()=>{
  const b=browser(),a=b.create();
  a.start('send');
  const line=a.visit('record')[1],saved=b.read(),again=b.create();
  assert.match(line,/projector/);
  assert.equal(again.visit('record')[1],line);
  assert.equal(again.visit('tower')[1],line);
  assert.equal(again.hint(),line);
  assert.equal(b.read(),saved);
});

test('a preview is local. Only an explicit second action publishes the invitation',()=>{
  for(const id of ['press','espresso']){
    const raw=JSON.stringify({v:1,ending:'stay',c:'000000000',open:true,previous:''});
    const b=browser(raw),run=b.create();
    const title=id==='press'?/Publish/:/Confirm/;
    assert.equal(run.screening,null);
    run.visit(id);
    assert.match(run.prompt(id),title);
    assert.doesNotMatch(b.create().prompt(id),title);
    run.visit('tower');
    assert.doesNotMatch(run.prompt(id),title);
    run.visit(id);
    assert.equal(raw,b.read());
    run.visit(id);
    assert.equal(run.progress.chapter,11);
    assert.equal(run.screening.invited,id==='press');
    assert.equal(run.screening.projecting,false);
    const active=b.create();
    active.visit(id==='press'?'laundry':'record');
    active.visit(id==='press'?'bridge':'gum');
    assert.equal(active.screening.projecting,true);
    assert.equal(active.screening.operator,id==='press'?'player':'kit');
  }
});

test('v1 recovery, voluntary rewind and a new recommendation preserve the active chapter',()=>{
  const raw=JSON.stringify({v:1,ending:'warn',c:'1101',open:true,previous:''});
  const b=browser(raw),run=b.create();
  assert.equal(run.resume.ending,'warn');
  assert.equal(run.resume.trace,'reach');
  assert.equal(b.read(),raw);
  const guide=run.hint();
  run.rewind();
  const replay=b.create();
  assert.equal(replay.resume,null);
  assert.equal(replay.hint(),guide);
  replay.start('stay',{trace:'watch',route:'never save this'});
  const fresh=b.create();
  assert.equal(fresh.progress.ending,'warn');
  assert.equal(fresh.hint(),guide);
  assert.equal(fresh.resume.ending,'stay');
  assert.equal(fresh.resume.trace,'watch');
  assert.doesNotMatch(b.read(),/route|never save/);
});

test('each of the 16,384 histories has a personal postcard across four endings',()=>{
  const b=browser(),texts=new Set(),codas=new Set();
  let raw;
  b.window.localStorage.getItem=()=>raw;
  for(const ending of endings)for(let i=0;i<4096;i++){
    const c=i.toString(2).padStart(12,'0');
    raw=JSON.stringify({v:1,ending,c,open:false,previous:''});
    const last=b.create();
    codas.add(last.progress.coda);
    const text=last.visit('tower')[1];
    assert.doesNotMatch(text,/undefined/);
    assert.ok(text.split(/\s+/).length<=78);
    texts.add(text);
  }
  assert.equal(codas.size,4);
  assert.equal(texts.size,16384);
});

test('Damaged saves and blocked browser storage do not interrupt a visit',()=>{
  for(const raw of ['{','x'.repeat(500),JSON.stringify({v:1,c:'1111111111111',ending:'warn',open:false,previous:''})]){
    assert.equal(browser(raw).create().progress.active,false);
  }
  const b=browser();
  Object.defineProperty(b.window,'localStorage',{get(){throw Error('blocked');}});
  const local=b.create();
  local.start('stay');local.visit('espresso',7);local.visit('press',7);
  assert.equal(local.progress.completed,1);
  local.reset();
  assert.equal(local.progress.completed,0);
});

test('all staff picks survive reload without saving titles or details of the route',()=>{
  const b=browser();
  b.window.GosterStoreStock=createRequire(import.meta.url)('../dist/store-stock.js');
  vm.runInNewContext(readFileSync(new URL('../dist/cedar-story.js',import.meta.url),'utf8'),{window:b.window});
  const story=b.window.GosterCedarStory;
  const routes={reach:['car','phone'],watch:['pump','roadSlip','freezer','taxi','wagon','tapes','car','phone'],stay:['mill','car','phone']};
  const picks=new Set();
  for(const [trace,stops] of Object.entries(routes))for(const ending of endings){
    const original=story.visit();
    for(const stop of stops)original.notice(stop);
    assert.equal(original.remember(),trace);
    const hour=original.decide(ending);
    assert.equal(original.snapshot(),null);
    const {film}=original.receipt();
    const run=b.create();
    run.start(ending,original.snapshot());
    assert.doesNotMatch(b.read(),/pump|taxi|mill|tapes|first|title|imdb/);
    const restored=story.visit(b.create().resume);
    assert.equal(restored.ending,ending);
    assert.equal(restored.hour,hour);
    assert.equal(restored.read,true);
    assert.equal(restored.receipt(false).film,film);
    picks.add(film.imdbId);
    run.reset();
  }
  assert.equal(picks.size,12);
});
