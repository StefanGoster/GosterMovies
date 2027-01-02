import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {PassThrough} from 'node:stream';
import {EventEmitter} from 'node:events';
import {setTimeout as wait} from 'node:timers/promises';
import {desktopContent,deskAddress,wallpaperDesk} from '../server/wallpaper.mjs';
import {settingsAt,writeSettings,addonSettings} from '../tools/home-options.mjs';
import {ready,activate,reopen} from '../tools/home-native.mjs';
import {casePosition,caseTravel,railSelection} from '../tools/wallpaper/placement.js';
import {playerPose,objectPose,joinery,project,floor,ceiling} from '../tools/wallpaper/recess.js';

const key='1e'.repeat(32);
const title='imdb-tt1000200';
const bytes=Buffer.alloc(64,1);
const image={type:'image/jpeg',bytes};
const game={id:key,title:'A game',store:'Sample',portrait:true,cover:'pc-art/'+key,install:'private'};
const film={id:title,title:'A film',year:2001,type:'movie',imdbId:'tt1000200',note:'private'};
const settings={version:1,dock:true,bar:true,enabled:true};
async function temp(t){
  const dir=await mkdtemp(join(tmpdir(),'screen-fixture-'));
  t.after(()=>rm(dir,{recursive:true,force:true}));
  return dir;
}
function host(opts={}){
  let time=12000;
  const opens=[];
  const content=desktopContent({
    films:[film,{...film,id:'duplicate'},{...film,id:'bad/path'},{...film,id:'offline',imdbId:'tt1234567'}],
    home:{command:async()=>({games:[game,{...game,id:'invalid'},{...game,id:'0'.repeat(64),cover:null}]}),
      art:async id=>id===key?image:null, gameLocations:()=>({folders:['private']})},
    offline:{hasCover:n=>n===film.imdbId,cover:()=>image},db:{catalog:()=>[]},
    now:()=>time,open:async(...args)=>opens.push(args),updates:{},...opts,
  });
  return {content,opens,tick:ms=>time+=ms,ask:(data,i=0)=>content.action(i,data)};
}
test('wallpaper exposes only identities with available art, never executable paths or history',async()=>{
  const {ask,content,opens,tick}=host();
  const result=await ask({op:'list'});
  assert.deepEqual(result.movies,[{id:title,title:film.title,year:'2001',kind:'Movie'}]);
  assert.deepEqual(result.games,[{id:key,title:game.title,kind:'Sample',wide:false}]);
  assert.doesNotMatch(JSON.stringify(result),/private/);
  assert.match((await ask({op:'art',section:'movies',id:title})).image,/^data:image\/jpeg/);
  assert.match((await ask({op:'reverse',section:'games',id:key})).image,/^data:image\/jpeg/);
  for(const data of [{op:'read'},{op:'list',file:'file'},{op:'launch',id:key},{op:'art',section:'games',id:'8'.repeat(64)},
    {op:'open',section:'movies',id:'..'},{op:'open',section:'games',id:key,path:'edit'},
    {op:'open',section:'music',id:'https://other.invalid/'},{op:'purge'},{op:'write'},{op:'change',name:'dock',value:false}]){
    await assert.rejects(ask(data));
  }
  await assert.rejects(ask({op:'list'},4));
  await ask({op:'open',section:'movies',id:title});
  await assert.rejects(ask({op:'open',section:'movies',id:title}));
  tick(2300);await ask({op:'open',section:'games',id:key});
  tick(2300);await ask({op:'open',section:'music'});
  assert.deepEqual(opens,[['movies',title],['games',key],['music',undefined]]);
  assert.equal(deskAddress('movies',title),'http://127.0.0.1:8080/#title='+title);
  assert.equal(deskAddress('games',key),'http://127.0.0.1:8080/#desktop/games/'+key);
  assert.throws(()=>deskAddress('games','a; calc'));
  content.close();await assert.rejects(ask({op:'list'}));
});
test('the paired monitor receives one selection, clears on exit and expires stale highlights',async()=>{
  const {content,tick,ask}=host();
  await ask({op:'list'});
  const sample={op:'status',section:'movies',id:title,stats:{rate:119.91,mode:'awake',samples:4,machine:'private',description:'private'}};
  await ask(sample);
  assert.deepEqual(content.snapshot(0),{rate:119.9,mode:'awake',samples:4,age:0});
  assert.deepEqual((await ask({op:'status'},1)).peer,{section:'movies',id:title});
  tick(3601);assert.equal((await ask({op:'status'},1)).peer,null);
  await ask(sample);await ask({op:'status'});assert.equal((await ask({op:'status'},1)).peer,null);
});
test('player buttons require a recent track on this display and recheck the selected session',async()=>{
  const commands=[];
  let active={id:key,playing:true,previous:true,next:false,toggle:true};
  const {ask,tick,content}=host({home:{command:async input=>{
    if(input.action==='sessions')return {available:true,sessions:[active]};
    if(input.action==='sleeve')return {};
    commands.push(input);return {ok:true};
  }}});
  const press=(button,screen=1,id=key)=>ask({op:'transport',key:button,id},screen);
  await assert.rejects(press('pause'));
  await ask({op:'media'},1);
  await assert.rejects(press('pause',0));
  await assert.rejects(press('pause',1,'c'.repeat(64)));
  await assert.rejects(press('next'));
  await assert.rejects(press('volume'));
  await assert.rejects(ask({op:'transport',id:key,key:'pause',url:'extra'},1));
  await press('play'); // already playing
  const shown=active;
  active={...shown,id:'d'.repeat(64)};
  await assert.rejects(press('pause'));
  assert.deepEqual(commands,[]);
  active=shown;
  const first=press('pause');
  await assert.rejects(press('previous'));
  assert.deepEqual(await first,{ok:true});
  await assert.rejects(press('pause'));
  tick(350);
  await press('previous');
  tick(8001);
  await assert.rejects(press('pause'));
  assert.deepEqual(commands,[{action:'toggle',id:key},{action:'previous',id:key}]);
  content.close();
  await assert.rejects(press('play'));
});
test('away state contains no screen or account details',async()=>{
  const {content,ask}=host();
  await ask({op:'status',stats:{mode:'away',rate:0,details:'unused',user:'unrelated'}});
  assert.deepEqual(content.snapshot(0),{mode:'away',rate:0,age:0});
  content.close();
});
test('a temporary media outage backs off without inventing a track or asking for playback',async()=>{
  let calls=0;
  const {ask,tick}=host({home:{command:async input=>{
    calls++;assert.deepEqual(input,{action:'sessions'});throw Error('offline');
  }}});
  const read=()=>ask({op:'media'});
  assert.deepEqual(await read(),{available:false});
  for(const duration of [1500,3500,8000,18000,45000]){
    const before=calls;
    tick(duration-1);assert.deepEqual(await read(),{available:false});assert.equal(calls,before);
    tick(1);await read();assert.equal(calls,before+1);
  }
  tick(1150);await ask({op:'media',refresh:true});assert.equal(calls,7);
  await ask({op:'media',refresh:true});assert.equal(calls,7);
  await assert.rejects(ask({op:'media',refresh:'unsafe'}));
});
test('one missed session recovers at the next poll, even if its thumbnail has not arrived',async()=>{
  const current={id:key,playing:true,title:'Sample',toggle:true};
  let failed=false,covers=0,replies=0,finish;
  const {ask,tick}=host({home:{command:async ({action})=>{
    if(action==='sessions'){
      replies++;
      if(failed)throw Error('offline');
      return {available:true,sessions:[current]};
    }
    assert.equal(action,'sleeve');
    if(++covers===1)return new Promise(ok=>{finish=ok;});
    return {image:covers===2?'':'new'};
  }}});
  const read=screen=>ask({op:'media',id:key,needsArt:true},screen);
  const [first,second]=await Promise.all([read(0),read(1)]);
  assert.deepEqual(first,{available:true,track:current});
  assert.deepEqual(first,second);assert.equal(covers,1);assert.equal(replies,1);
  failed=true;tick(2000);
  assert.deepEqual(await read(0),{available:false});
  await assert.rejects(ask({op:'transport',key:'toggle',id:key},0));
  failed=false;tick(2000);
  assert.deepEqual(await read(0),first);
  finish({image:'discard'});await wait(0);
  assert.equal((await read(0)).image,undefined);
  tick(2000);await read(0);await wait(0);
  assert.equal((await read(1)).image,'new');
  assert.equal((await ask({op:'media',id:key})).image,undefined);
  assert.equal(covers,3);
});
test('active playback wins, ties stay stable and stale covers and buttons cannot cross tracks',async()=>{
  const a={id:key,title:'A',playing:true,toggle:true};
  const b={...a,id:'b'.repeat(64),title:'B'};
  let queue=[a,b],finish;
  const {ask,tick}=host({home:{command:async ({action,id})=>{
    if(action==='sessions')return {available:true,sessions:queue};
    assert.equal(action,'sleeve');
    if(id===key)return new Promise(ok=>{finish=ok;});
    return {image:'B'};
  }}});
  const read=()=>ask({op:'media',needsArt:true});
  assert.equal((await read()).track.title,'A');
  queue=[b,a];tick(2000);assert.equal((await read()).track.title,'A');
  queue=[{...a,playing:false},b];tick(2000);
  assert.equal((await read()).track.title,'B');
  finish({image:'A'});await wait(0);
  assert.equal((await read()).image,'B');
  await assert.rejects(ask({op:'transport',key:'toggle',id:key}));
  queue=[];tick(2000);assert.deepEqual(await read(),{available:true});
  await assert.rejects(ask({op:'transport',key:'toggle',id:b.id}));
});
test('add-ons persist locally, validate each option and expose no OS or installer commands',async t=>{
  const dir=await temp(t),calls=[];
  const options=addonSettings(dir,async op=>{calls.push(op);return {available:true,all:op==='show'};});
  await assert.rejects(options({op:'options'}));
  await writeSettings(dir,settings);
  assert.deepEqual(await options({op:'options'}),{dock:true,bar:true,all:false,hideMissing:false});
  for(const bad of [{name:'undo',value:false},{name:'dock',value:'false'},{name:'bar',value:true,file:'a'}]){
    await assert.rejects(options({op:'change',...bad}));
  }
  await options({op:'change',name:'bar',value:false});
  assert.deepEqual(await settingsAt(dir),{...settings,bar:false});
  await wait(205);await options({op:'change',name:'all',value:true});
  assert.deepEqual(calls,['status','status','show']);
  await writeFile(join(dir,'home-native.json'),'{"version":33,"enabled":true}');
  await assert.rejects(writeSettings(dir,settings));
});
test('replacement requires both surfaces, a complete dock and an owned pair before any change',async t=>{
  const directory=await temp(t),calls=[];
  const legacy={we:true,rocket:true};
  const system=async op=>{calls.push(op);return legacy;};
  const ok={state:'running',build:'id',dock:{enabled:true,count:2,icons:2},screens:[{attached:true,hz:120},{attached:true,hz:60}]};
  assert.ok(ready(ok,'id',legacy));
  for(const bad of [{screens:ok.screens.slice(1)},{dock:null},{build:'old'},{dock:{...ok.dock,icons:1}},{state:'starting'}])
    assert.equal(ready({...ok,...bad},'id',legacy),false);
  const args={directory,replace:true,system,build:'id'};
  await assert.rejects(activate({...args,confirm:async()=>{throw Error('other selection');}}));
  assert.deepEqual(calls,['check']);assert.equal(await settingsAt(directory),null);
  calls.length=0;
  await assert.rejects(activate({...args,confirm:async()=>{},check:async()=>{throw Error('no dock');}}));
  assert.deepEqual(calls,['check','preserve']);assert.equal((await settingsAt(directory)).enabled,false);
  calls.length=0;
  await assert.rejects(activate({...args,confirm:async()=>{},system:async op=>{
    const a=await system(op);if(op==='swap')throw Error('changed entry');return a;
  },check:async fn=>{assert.ok(fn(ok));return ok;}}));
  assert.deepEqual(calls,['check','preserve','swap','undo']);
  assert.equal((await settingsAt(directory)).enabled,false);
});
test('renderer lifecycle is opt-in and tracks real movie activity without exposing media state',async t=>{
  const directory=await temp(t),commands=[],child=new EventEmitter();
  child.stdout=new PassThrough();child.stdin=new PassThrough();child.exitCode=null;
  child.stdin.on('data',chunk=>commands.push(JSON.parse(chunk.toString('utf8'))));
  const player={active:{paused:false,preparing:false}};
  const supervisor=wallpaperDesk({directory,player,build:async()=>({id:'s',dir:directory,exe:'fixture'}),launch:()=>child});
  t.after(()=>{child.exitCode=0;supervisor.close();});
  await writeSettings(directory,settings);supervisor.start();
  for(let i=0;i<80&&!commands.length;i++)await wait(20);
  assert.equal(commands[0].mode,'desktop');assert.equal(commands[0].bar,true);
  assert.deepEqual(commands[1],{cmd:'activity',activity:'movie'});
  child.stdout.write('{"kind":"attached","screens":[{"attached":true,"hz":120}]}\n');
  await wait(20);assert.equal(supervisor.report().state,'running');
  player.active.paused=true;
  for(let i=0;i<60&&commands.length<3;i++)await wait(30);
  assert.deepEqual(commands[2],{cmd:'activity',activity:''});
  supervisor.close();assert.deepEqual(commands.at(-1),{cmd:'stop'});assert.equal(supervisor.report().state,'off');
});
test('the opening, loaded player and front shelf stay in bounds across both monitor shapes',()=>{
  for(const aspect of [9/16,.75,1.25,4/3,16/9,21/9]){
    const {width,plane}=joinery(aspect);
    assert.ok(project(width,plane)<aspect);
    for(const type of ['classic','deck','vinyl'])for(const h of [0,.5,1]){
      const p=playerPose(type,aspect,0,h);
      assert.ok(p.y+p.half<ceiling&&p.base>floor);
      assert.ok(p.x+p.width/2<width);
      assert.ok(Math.abs(project(p.x+p.width/2,p.z))<aspect);
    }
    for(let i=0;i<=2;i++){
      const p=objectPose(i,aspect);
      assert.ok(p.base===floor&&Math.abs(p.x)+p.width*.5<width);
      assert.ok(objectPose(i,aspect,1).z>p.z);
    }
    assert.equal(railSelection(-1,20),0);assert.equal(railSelection(77,20),19);
    const first=casePosition(0,aspect);
    assert.ok(Math.hypot(first.width+.02*first.height,first.depth)<casePosition(1,aspect).x);
    for(let n=0;n<=200;n++){
      const c=caseTravel(0,aspect,n/200,true);
      const right=caseTravel(1,aspect,n/200,false),left=caseTravel(-1,aspect,n/200,false);
      const edge=(Math.hypot(.714,.084)+Math.abs(Math.sin(c.bank))*.51)*first.height;
      assert.ok(left.x+edge<c.x&&c.x+edge<right.x);
      const toe=c.y-first.height*(.505+.36*Math.abs(Math.sin(c.bank))+.042*Math.abs(Math.sin(c.lean)));
      const depth=c.z-first.height*(.042+.36*Math.abs(Math.sin(c.angle))+.505*Math.abs(Math.sin(c.lean)));
      assert.ok(toe>=first.y-first.height/2-.0001||depth>.896,'clear the shelf edge before setting the case down');
    }
  }
});
test('Exit stays off until explicitly reopened, leaving host, uploads and add-ons alone',async t=>{
  const directory=await temp(t),commands=[],children=[];
  const launch=()=>{
    const child=new EventEmitter();
    child.stdout=new PassThrough();child.stdin=new PassThrough();child.exitCode=null;
    child.stdin.on('data',chunk=>commands.push(JSON.parse(chunk.toString('utf8'))));
    child.stdin.on('end',()=>{child.exitCode=0;child.emit('exit',0);});
    children.push(child);
    return child;
  };
  const player={active:{paused:false,preparing:false}};
  const supervisor=wallpaperDesk({directory,player,build:async()=>({id:'vista',dir:directory,exe:'fixture'}),launch});
  t.after(()=>supervisor.close());
  const saved={...settings,replaced:true,bar:false};
  await writeSettings(directory,saved);supervisor.start();
  async function until(condition){
    for(let i=0;i<180;i++){if(condition())return;await wait(25);}
    assert.fail('Supervisor state did not change');
  }
  const attach=()=>{
    children.at(-1).stdout.write(JSON.stringify({kind:'attached',tray:true,button:true,minimized:true,
      screens:[{attached:true,hz:120},{attached:true,hz:60}]})+'\n');
  };
  await until(()=>children.length===1);
  const original=children[0];
  original.stdout.write('{"kind":"exit"}\n');
  assert.equal(supervisor.report().state,'starting');
  attach();
  await until(()=>supervisor.report().state==='running');
  assert.deepEqual(supervisor.report().identity,{tray:true,button:true,startedMinimized:true});
  for(const button of [false,true,false]){
    children.at(-1).stdout.write(JSON.stringify({kind:'settingsWindow',button})+'\n');
    await wait(20);
    assert.equal(supervisor.report().identity.button,button);
    assert.equal(supervisor.report().state,'running');
    assert.equal(children.length,1);
  }
  // Untrusted web payloads and malformed packets must never become lifecycle events.
  original.stdout.write('{"kind":"exit","url":"extra"}\n');
  original.stdout.write(JSON.stringify({kind:'request',i:0,json:JSON.stringify({seq:1,data:{op:'exit'}})})+'\n');
  await wait(35);assert.equal(supervisor.report().state,'running');
  original.stdout.write('{"kind":"exit"}\n');
  await until(()=>supervisor.report().state==='exited');
  await wait(2660);
  assert.equal(children.length,1);
  assert.equal(commands.at(-1).cmd,'stop');
  assert.deepEqual(await settingsAt(directory),saved);
  assert.equal(player.active.paused,false);
  await reopen(directory,saved,'vista',async ready=>{
    await until(()=>children.length===2);
    attach();await until(()=>ready(supervisor.report()));
    assert.equal(commands.at(-1).activity,'movie');
    original.stdout.write('{"kind":"exit"}\n');
    await wait(50);assert.equal(supervisor.report().state,'running');
    return supervisor.report();
  });
  const {launchId,...preserved}=await settingsAt(directory);
  assert.match(launchId,/^[0-9a-f-]{36}$/);assert.deepEqual(preserved,saved);
  await assert.rejects(reopen(directory,{...saved,enabled:false},'vista'));
});
test('A maintenance restart can inherit Exit and leave the desktop untouched',async t=>{
  const directory=await temp(t);
  const saved={...settings,launchId:'previous'};
  await writeSettings(directory,saved);
  let builds=0;
  const supervisor=wallpaperDesk({directory,player:{},startClosed:true,
    build:async()=>{builds++;throw Error('No native launches in this fixture');}});
  t.after(()=>supervisor.close());
  supervisor.start();
  for(let i=0;i<100&&supervisor.report().state!=='exited';i++)await wait(20);
  assert.equal(supervisor.report().state,'exited');
  assert.equal(builds,0);
  assert.deepEqual(await settingsAt(directory),saved);
  await writeSettings(directory,{...saved,launchId:'explicit-open'});
  for(let i=0;i<200&&!builds;i++)await wait(20);
  assert.equal(builds,1);
  assert.equal(supervisor.report().state,'retry');
});
test('Recovery waits for the old process to exit even if cleanup takes longer than the retry delay',async t=>{
  const directory=await temp(t),children=[];
  const launch=()=>{
    const child=Object.assign(new EventEmitter(),{
      pid:50000+children.length,stdin:new PassThrough(),stdout:new PassThrough(),exitCode:null,
      signalCode:null,kill(){this.killed=true;},
    });
    child.stdin.resume();
    children.push(child);
    return child;
  };
  const supervisor=wallpaperDesk({directory,player:{},startClosed:false,launch,
    build:async()=>({id:'test',dir:directory,exe:'fixture'})});
  t.after(()=>supervisor.close());
  await writeSettings(directory,settings);
  supervisor.start();
  for(let i=0;i<100&&!children.length;i++)await wait(20);
  assert.equal(children.length,1);
  const old=children[0];
  old.stdout.write('{"kind":"error","code":"web-view"}\n');
  assert.equal(supervisor.report().state,'retry');
  assert.equal(old.stdin.writableEnded,true);
  await wait(2700);
  assert.equal(children.length,1,'A second process was started while the previous one was still closing');
  old.exitCode=1;old.emit('exit',1);
  for(let i=0;i<180&&children.length===1;i++)await wait(20);
  assert.equal(children.length,2);
  assert.ok(!old.killed);
  children[1].stdout.write('{"kind":"attached","screens":[{"attached":true}]}\n');
  old.stdout.write('{"kind":"exit"}\n');
  old.emit('close',1);
  assert.equal(supervisor.report().state,'running');
  children[1].exitCode=0;
});
test('Repeated failures just after attachment back off until the desktop has been healthy for a minute',async t=>{
  const directory=await temp(t),children=[];
  const launch=()=>{
    const child=Object.assign(new EventEmitter(),{stdin:new PassThrough(),stdout:new PassThrough(),exitCode:null});
    child.stdin.resume();
    children.push(child);
    return child;
  };
  await writeSettings(directory,settings);
  t.mock.timers.enable({apis:['Date'],now:1000000});
  const supervisor=wallpaperDesk({directory,player:{},launch,startClosed:false,
    build:async()=>({id:'test',dir:directory,exe:'fixture'})});
  t.after(()=>supervisor.close());
  async function failAfter(count,ms){
    for(let i=0;i<180&&children.length<count;i++)await wait(20);
    assert.equal(children.length,count);
    const child=children.at(-1);
    child.stdout.write('{"kind":"attached","screens":[{"attached":true}]}\n');
    assert.equal(supervisor.report().state,'running');
    t.mock.timers.tick(ms);
    child.exitCode=1;child.emit('exit',1);
    assert.equal(supervisor.report().state,'retry');
  }
  supervisor.start();
  await failAfter(1,100);
  t.mock.timers.tick(1500);
  await failAfter(2,100);
  t.mock.timers.tick(1500);
  await wait(2660);
  assert.equal(children.length,2,'A single attached frame must not reset the delay');
  t.mock.timers.tick(1500);
  await failAfter(3,61000);
  t.mock.timers.tick(1500);
  for(let i=0;i<180&&children.length<4;i++)await wait(20);
  assert.equal(children.length,4,'A healthy run restores the short first retry');
});

test('YouTube Music survives a broker outage without becoming a transport target, then yields to a real track',async()=>{
  const backup={id:key,title:'Local title',playing:true,player:'Chrome',caption:true};
  const live={...backup,id:'aa'.repeat(32),title:'Current',toggle:true,caption:false};
  let recovered=false,visible=true,captionChecks=0;
  const requests=[];
  const {ask,tick,content}=host({home:{
    command:async({action})=>{
      requests.push(action);
      if(action==='sessions')return recovered?{available:true,sessions:[live]}:{available:false};
      return {};
    },
    musicCaption:async()=>{captionChecks++;return visible?backup:undefined;},
  }});
  for(let i=0;i<3;i++){
    assert.deepEqual((await ask({op:'media',needsArt:true})).track,backup);
    await assert.rejects(ask({op:'transport',id:key,key:'toggle'}));
    tick(2100);
  }
  assert.deepEqual(requests,['sessions','sessions','sessions']);
  visible=false;
  assert.deepEqual(await ask({op:'media'}),{available:false});
  for(let i=0;i<6;i++){tick(3600);await ask({op:'media'});}
  assert.equal(captionChecks,10);
  visible=true;tick(3600);
  assert.equal((await ask({op:'media'})).track?.id,key);
  recovered=true;tick(2100);
  assert.equal((await ask({op:'media'})).track?.id,live.id);
  assert.equal(captionChecks,11);
  await assert.rejects(ask({op:'transport',id:key,key:'previous'}));
  assert.ok(!requests.includes('toggle')&&!requests.includes('previous'));
  content.close();
});

test('an explicit update can carry Work mode once, without undoing a later Off',async t=>{
  const directory=await temp(t),children=[],guards=[];
  await writeSettings(directory,settings);
  function launch(file,args){
    const child=Object.assign(new EventEmitter(),{stdin:new PassThrough(),stdout:new PassThrough(),exitCode:null});
    child.stdin.resume();child.kill=()=>{};
    if(args.includes('--work-mode')){
      guards.push(child);
      child.stdin.once('finish',()=>{child.exitCode=0;child.emit('close',0);});
    }else children.push(child);
    return child;
  }
  const home=wallpaperDesk({directory,player:{},launch,startClosed:false,resumeWork:true,
    build:async()=>({id:'test',dir:directory,exe:'fixture'})});
  t.after(()=>home.close());
  home.start();
  for(let i=0;i<150&&!children.length;i++)await wait(20);
  const desk=children[0];
  assert.equal(guards.length,0);
  const attach=()=>desk.stdout.write('{"kind":"attached","screens":[{"attached":true}]}\n');
  attach();assert.equal(guards.length,1);
  guards[0].stdout.write('awake\n');
  assert.equal(home.report().workMode,true);
  attach();assert.equal(guards.length,1);
  desk.stdout.write('{"kind":"work","flag":false}\n');
  await wait(12);
  assert.equal(home.report().workMode,undefined);
  attach();assert.equal(guards.length,1);
  desk.exitCode=0;
});
