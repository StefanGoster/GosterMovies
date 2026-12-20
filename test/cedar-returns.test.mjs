import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

const source=readFileSync(new URL('../dist/cedar-returns.js',import.meta.url),'utf8');
const endings=['warn','stay','send','leave'];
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
    assert.equal(run.visit(place),null);
    const guide=run.hint();
    run=create(); // Reload halfway through every chapter.
    assert.equal(run.hint(),guide);
    assert.equal(run.start('send'),guide);
    assert.equal(run.progress.ending,ending);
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
    for(const line of replies){
      const words=line.split(/\s+/).length;
      assert.ok(words>=20&&words<=35,line);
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
