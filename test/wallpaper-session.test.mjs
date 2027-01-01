import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,readFile,rm,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {EventEmitter} from 'node:events';
import {PassThrough} from 'node:stream';
import {setTimeout as wait} from 'node:timers/promises';
import {exitMarker,settingsAt,writeSettings} from '../tools/home-options.mjs';
import {exitWallpaper,reopen} from '../tools/home-native.mjs';
import {wallpaperDesk,panelAction} from '../server/wallpaper.mjs';

const settings={version:1,dock:true,bar:false,enabled:true,replaced:true,launchId:'current'};
async function until(condition){
  for(let n=0;n<320;n++){if(condition())return;await wait(20);}
  assert.fail('Expected desktop state was not reached');
}
async function sandbox(t){
  const directory=await mkdtemp(join(tmpdir(),'wall-exit-'));
  t.after(()=>rm(directory,{recursive:true,force:true}));
  await writeSettings(directory,settings);
  let user='1'.repeat(64);
  const session=()=>exitMarker(directory,async op=>{assert.equal(op,'session');return {session:user};});
  const children=[];
  function start(extra={}){
    const desk=wallpaperDesk({directory,player:{},session,startClosed:false,updates:{installed:'abc12345'.repeat(5)},
      build:async()=>({id:'vista',dir:directory,exe:'fixture'}),
      launch(){
        const child=Object.assign(new EventEmitter(),{pid:45000+children.length,stdin:new PassThrough(),stdout:new PassThrough(),
          exitCode:null,commands:[]});
        child.stdin.on('data',b=>{
          const msg=JSON.parse(b);child.commands.push(msg);
          if(msg.cmd==='init')child.stdout.write('{"kind":"attached","tray":true,"button":true,"screens":[{"hz":120,"attached":true}]}\n');
        });
        child.retire=()=>{child.exitCode=0;child.emit('exit',0);};
        child.kill=()=>assert.fail('Stop should be acknowledged');
        children.push(child);return child;
      },...extra});
    t.after(()=>{desk.close();for(const c of children)if(c.exitCode===null)c.retire();});
    desk.start();
    return desk;
  }
  return {directory,session,start,children,signIn:()=>{user='2'.repeat(64);}};
}
test('Wallpaper exit survives a host restart but expires on a new Windows sign-in',async t=>{
  const {directory,start,children,signIn}=await sandbox(t);
  const first=start();
  await until(()=>first.report().state==='running');
  assert.equal(children[0].commands[0].version,'abc12345');
  children[0].stdout.write('{"kind":"exit"}\n');
  await until(()=>first.report().state==='exited');
  assert.ok(first.report().stopping);
  children[0].retire();
  assert.equal(first.report().stopping,false);
  await first.close();
  const second=start();
  await until(()=>second.report().state==='exited');
  assert.equal(children.length,1);
  assert.deepEqual(await settingsAt(directory),settings);
  const marker=await readFile(join(directory,'wallpaper.exit'),'utf8');
  assert.match(marker,/^[0-9a-f]{64}$/);
  assert.notEqual(marker,'1'.repeat(64));
  await second.close();signIn();
  const next=start();
  await until(()=>next.report().state==='running');
  assert.equal(children.length,2);
});
test('Shell exit waits for retirement, is idempotent and explicit reopen wakes one renderer',async t=>{
  const {directory,start,children,session}=await sandbox(t);
  const desk=start();
  const status=async()=>desk.report();
  await until(()=>desk.report().state==='running');
  const result=await exitWallpaper(settings,{session,status,check:async (stopped,timeout,exiting)=>{
    assert.equal(exiting,true);
    await until(()=>desk.report().state==='exited');
    assert.equal(children[0].commands.at(-1).cmd,'stop');
    assert.equal(stopped(desk.report()),false);
    children[0].retire();
    assert.ok(stopped(desk.report()));return status();
  }});
  assert.equal(result.state,'exited');
  await exitWallpaper(settings,{status,session:()=>assert.fail('already closed')});
  assert.deepEqual(await settingsAt(directory),settings);
  await reopen(directory,settings,'vista',async ready=>{
    await until(()=>ready(desk.report()));return status();
  });
  assert.equal(children.length,2);
  assert.equal((await session()).closed(await settingsAt(directory)),false);
  await assert.rejects(panelAction({op:'exit'}));
});
test('A shell Exit during a build cancels attachment without launching a window',async t=>{
  const {session,start,children,directory}=await sandbox(t);
  let done;
  const desk=start({build:()=>new Promise(resolve=>{done=resolve;})});
  await until(()=>!!done);
  const closed=await exitWallpaper(settings,{session,status:async()=>desk.report(),check:async test=>{
    done({id:'test',dir:directory,exe:'fixture'});
    await until(()=>test(desk.report()));return desk.report();
  }});
  assert.equal(closed.state,'exited');assert.equal(children.length,0);
});
test('Exit interrupts retry backoff and does not flip the installed desktop switch',async t=>{
  const {directory,session,start,children}=await sandbox(t);
  const desk=start({build:async()=>{throw Error('fixture');}});
  await until(()=>desk.report().state==='retry');
  await exitWallpaper(settings,{session,status:async()=>desk.report(),check:async test=>{
    await until(()=>test(desk.report()));return desk.report();
  }});
  assert.equal(children.length,0);
  assert.deepEqual(await settingsAt(directory),settings);
});
test('A missing Windows session reader or an unknown marker cannot break the current Exit',async t=>{
  const {directory,session,start,children}=await sandbox(t);
  const file=join(directory,'wallpaper.exit');
  await writeFile(file,'unrelated');
  const marker=await session();
  assert.throws(()=>marker.record(settings),/Unknown/);
  for(const reader of [session,async()=>{throw Error('offline');}]){
    const desk=start({session:reader});
    await until(()=>desk.report().state==='running');
    children.at(-1).stdout.write('{"kind":"exit"}\n');
    await until(()=>desk.report().state==='exited');
    assert.equal(desk.report().detail,'exit-host-only');
    children.at(-1).retire();
    await desk.close();
  }
  assert.equal(await readFile(file,'utf8'),'unrelated');
});
