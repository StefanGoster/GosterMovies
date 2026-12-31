import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {coachData} from '../tools/wallpaper/coach-data.js';
const full=new Uint8Array(5000).fill(97);
const sum=createHash('sha256').update(full).digest('base64');
function fixture(t,read){
  globalThis.gosterFiles={'ridge.png':sum};
  t.after(()=>{delete globalThis.gosterFiles;});
  t.mock.method(globalThis,'fetch',read);
}

test('An altered asset of the correct length cannot reach the texture decoder',async t=>{
  let requests=0,calls=0;
  fixture(t,async(url,options)=>{
    assert.equal(options.credentials,'omit');
    const copy=full.slice();requests++;
    if(requests===1){copy[1500]++;assert.equal(url,'coach/ridge.png');}
    else{assert.equal(options.cache,'reload');assert.equal(url,'coach/ridge.png?decode=1');}
    return new Response(copy);
  });
  const received=await coachData('ridge.png',data=>{calls++;return new Uint8Array(data);});
  assert.deepEqual(received,full);
  assert.equal(requests,2);assert.equal(calls,1);
  await assert.rejects(coachData('unknown.glb'),/Unexpected/);
  await assert.rejects(coachData('../ridge.png'),/Unexpected/);
  assert.equal(requests,2);
});

test('The scene gives up after three corrupt loads and stops promptly on disposal',async t=>{
  let reads=0,decodes=0;
  fixture(t,async()=>{reads++;return new Response(full.slice(1));});
  await assert.rejects(coachData('ridge.png',()=>decodes++),/Incomplete/);
  const abort=new AbortController();abort.abort();
  await assert.rejects(coachData('ridge.png',undefined,abort.signal),{name:'AbortError'});
  assert.equal(reads,3);assert.equal(decodes,0);
});

test('Two displays cannot flood one renderer with concurrent scene decodes',async t=>{
  let peak=0,live=0;
  fixture(t,async()=>new Response(full));
  await Promise.all(Array.from({length:27},()=>coachData('ridge.png',async()=>{
    peak=Math.max(peak,++live);
    await new Promise(ok=>setTimeout(ok,12));
    live--;
  })));
  assert.equal(peak,4);assert.equal(live,0);
});
