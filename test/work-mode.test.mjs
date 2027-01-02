import test from 'node:test';
import assert from 'node:assert/strict';
import {EventEmitter} from 'node:events';
import {PassThrough} from 'node:stream';
import {workMode} from '../server/home-work.mjs';

function rig(){
  const updates=[],children=[],bundle={exe:'GosterScreen.exe',dir:'Desk'};
  const lease=workMode(x=>updates.push(x),(file,args,opts)=>{
    assert.equal(file,bundle.exe);assert.deepEqual(args,['--work-mode']);
    assert.equal(opts.windowsHide,true);assert.equal(opts.cwd,bundle.dir);
    const c=Object.assign(new EventEmitter(),{stdin:new PassThrough(),stdout:new PassThrough()});
    children.push(c);return c;
  });
  return {lease,updates,children,request:flag=>lease.request(flag,bundle)};
}
test('Work mode holds one lease, reports only Windows acknowledgements and survives screen reattachment',async()=>{
  const {lease,children,request,updates}=rig();
  request('on');request(1);request(false);assert.equal(children.length,0);
  request(true);request(true);request(false);
  const c=children[0];
  assert.equal(c.stdin.read().toString(),'awake\n');
  assert.deepEqual(lease.state(),{flag:false,waiting:true,problem:false});
  c.stdout.write('awake-saver\r\n');
  request(true);lease.publish();
  assert.equal(children.length,1);
  assert.deepEqual(updates.at(-1),{flag:true,waiting:false,problem:false});
  request(false);assert.ok(lease.state().waiting);assert.equal(c.stdin.read().toString(),'release\n');
  c.emit('close',0);
  assert.deepEqual(lease.state(),{flag:false,waiting:false,problem:false});
  request(true);const b=children.at(-1);b.stdout.write('awake\n');
  const done=lease.close();assert.ok(b.stdin.writableEnded);b.emit('close',0);
  await done;request(true);assert.equal(children.length,2);
});
test('Work mode rejects malformed responses, early exits, denied launches and busy toggles',async()=>{
  const {lease,children,request}=rig();
  request(true);const c=children[0];c.stdout.write('unknown\n');
  assert.ok(c.stdin.writableEnded);c.emit('close',1);
  assert.ok(lease.state().problem);assert.equal(lease.state().flag,false);
  request(true);children[1].emit('error',Error('No access'));children[1].emit('close',1);
  assert.ok(lease.state().problem);
  request(true);children[2].stdout.write('awake\n');children[2].emit('close',0);
  assert.equal(lease.state().flag,false);assert.ok(lease.state().problem);
  request(true);const b=children.at(-1);const stop=lease.close();
  b.stdout.write('awake\n');assert.equal(lease.state().flag,false);b.emit('close',0);
  await stop;
});
test('Work mode needs a local native desktop launch',()=>{
  const lease=workMode(()=>{},()=>{throw Error('Not installed');});
  lease.request(true,{exe:'missing'});
  assert.deepEqual(lease.state(),{flag:false,waiting:false,problem:true});
});
