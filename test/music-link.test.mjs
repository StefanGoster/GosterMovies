import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {EventEmitter} from 'node:events';
import {browserMusic,song} from '../server/music-link.mjs';
import {desktopContent} from '../server/wallpaper.mjs';
import {extension} from '../tools/music-install.mjs';
import {sites,source,origins,base} from '../tools/chrome-music/sites.mjs';
import {readFile} from 'node:fs/promises';
import {runInNewContext} from 'node:vm';
import {setImmediate as tick} from 'node:timers/promises';

const fake=()=>({id:randomUUID(),title:'Fixture',artist:'Band',player:'YouTube Music',playing:true,
  duration:91,seconds:55,previous:true,toggle:true,extra:'omit',image:'/9j/AAAA'});
function fixture(){
  let t=100000;
  const pipe=new EventEmitter();
  const wires=[];
  pipe.write=b=>wires.push(JSON.parse(b.subarray(4)));
  pipe.destroy=()=>{pipe.closed=true;};
  const bridge=browserMusic({channel:async()=>'local',dial:()=>pipe,now:()=>t});
  const push=data=>{
    const raw=Buffer.from(JSON.stringify(data)),prefix=Buffer.alloc(4);
    prefix.writeUInt32LE(raw.length);pipe.emit('data',prefix.subarray(0,2));
    pipe.emit('data',Buffer.concat([prefix.subarray(2),raw]));
  };
  return {pipe,wires,bridge,push,tick:n=>{t+=n;}};
}
test('optional websites have no page access on installation and restrict cover origins',()=>{
  const m=extension('fixture');
  assert.deepEqual(m.host_permissions,origins(base));
  assert.deepEqual(m.permissions,['nativeMessaging','scripting']);
  assert.equal(m.incognito,'not_allowed');
  for(const host of Object.keys(sites)){
    if(host!==base)assert.ok(m.optional_host_permissions.includes('https://'+host+'/*'));
    const raw=fake();raw.player=sites[host].label;
    assert.equal(song(raw).player,raw.player);
  }
  const image='https://i.ytimg.com/vi/0abcde01234/mqdefault.jpg';
  assert.equal(source(base,image),image);
  assert.equal(source('open.spotify.com','https://i.scdn.co/image/aa'),'https://i.scdn.co/image/aa');
  assert.equal(source('open.spotify.com',image),undefined);
  for(const url of [image.replace('https','http'),image.replace('.com','.com:81'),image.replace('i.ytimg','other.site/i.ytimg'),
    image.replace('i.ytimg','name@i.ytimg'),image.replace('/vi/','/track/'),'https://example.org/movie.jpg',
    'data:image/png;base64,AAA=','https://127.0.0.1/cover','file:///cover'])assert.equal(source(base,url),undefined);
});
test('connector clamps timing and text and discards fields not used on the desk',()=>{
  assert.equal(song({...fake(),id:'bad'}),undefined);assert.equal(song({...fake(),player:'unknown'}),undefined);
  const track=song({...fake(),artist:'aa\u202edd',title:'🎧'.repeat(98),duration:-2,seconds:Infinity,toggle:1});
  assert.equal(track.title.length,180);assert.equal(track.artist,'aa dd');assert.equal(track.duration,0);
  assert.equal(track.seconds,0);assert.equal(track.toggle,false);assert.ok(!('extra'in track));
});
test('a thumbnail survives updates only for the matching identity and expires',async t=>{
  const {pipe,bridge,tick,push}=fixture();t.after(bridge.close);
  await bridge.snapshot();const track=fake();
  push({state:track});tick(2000);
  assert.equal((await bridge.snapshot()).track.seconds,57);
  push({state:{...track,image:null}});
  assert.ok((await bridge.snapshot()).image);
  push({state:{...track,title:'New title',image:null}});
  assert.equal((await bridge.snapshot()).image,undefined);
  tick(6600);assert.equal(await bridge.snapshot(),undefined);
  pipe.emit('data',Buffer.from([255,255,255,255]));
  assert.equal(pipe.closed,true);
});
test('one stale transport message cannot steer the next track or a desktop player',async t=>{
  const {bridge,push,wires}=fixture();t.after(bridge.close);await bridge.snapshot();
  const raw=fake();push({state:raw});
  const {track}=await bridge.snapshot();
  assert.equal((await bridge.control('launch',track.id)).ok,false);
  assert.equal((await bridge.control('next',track.id)).ok,false);
  const sent=bridge.control('toggle',track.id);
  assert.equal((await bridge.control('toggle',track.id)).ok,false);
  assert.equal(wires.length,1);
  push({...wires[0],id:randomUUID(),ok:true});push({...wires[0],ok:false});
  assert.equal((await sent).ok,false);
  const session={id:'7'.repeat(64),player:'Desktop',title:'On the PC',toggle:true,playing:true};
  const desk=desktopContent({home:{music:bridge,command:async()=>({available:true,sessions:[session]})}});t.after(()=>desk.close());
  push({state:{...raw,playing:false}});
  assert.equal((await desk.action(0,{op:'media'})).track.title,'On the PC');
  push({state:fake()});
  await assert.rejects(desk.action(0,{op:'transport',id:session.id,key:'toggle'}));
  assert.equal(wires.length,1);
});
test('a revoked optional site stays off even with an old live content script',async()=>{
  let portListener,removed,allowed=true,posted=0,disconnected=0;
  const listen={addListener(){}};
  const mock={
    runtime:{id:'test',onInstalled:listen,onStartup:listen,onMessage:listen,onConnect:{addListener:f=>portListener=f},
      connectNative:()=>({postMessage(x){if(x.state)posted++;},disconnect(){},onDisconnect:listen,onMessage:listen})},
    scripting:{async getRegisteredContentScripts(){return [];},async registerContentScripts(){}},
    permissions:{contains:async()=>allowed,onAdded:listen,onRemoved:{addListener:f=>removed=f}},
  };
  const code=await readFile(new URL('../tools/chrome-music/worker.mjs',import.meta.url),'utf8');
  runInNewContext(code.slice(code.indexOf('\n')),{chrome:mock,sites,base,source,origins,URL,nativeName:'test',
    setInterval:()=>1,clearInterval(){}});
  const open=()=>{
    let send;
    const state=fake();state.art=[];
    portListener({name:'music',sender:{id:'test',frameId:0,url:'https://open.spotify.com/',tab:{}},
      onMessage:{addListener:f=>send=f},postMessage(){send({state});},onDisconnect:listen,disconnect(){disconnected++;}});
    send({state});return ()=>send({state});
  };
  const tell=open();await tick();assert.equal(posted,1);
  allowed=false;removed();await tick();
  tell();open();await tick();
  assert.equal(disconnected,2);assert.equal(posted,1);
});
