import {assemble} from '../tools/music-install.mjs';
import {browserMusic,channelName} from '../server/music-link.mjs';
import {desktopContent} from '../server/wallpaper.mjs';
import {spawn} from 'node:child_process';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {setTimeout as wait} from 'node:timers/promises';
import {once} from 'node:events';
import {randomUUID} from 'node:crypto';
import assert from 'node:assert/strict';

if(process.platform!=='win32'){console.log('Windows only');process.exit(0);}
const root=await mkdtemp(join(tmpdir(),'goster-pipe-'));
let child,desk;
const browser=browserMusic({channel:()=>channelName(root)});
const send=state=>{
  const b=Buffer.from(JSON.stringify(state)),head=Buffer.alloc(4);head.writeUInt32LE(b.length);
  child.stdin.write(head);
  child.stdin.write(b.subarray(0,8));child.stdin.write(b.subarray(8));
};
try{
  const {exe,config}=await assemble(root);
  const wrong=spawn(exe,['chrome-extension://test/'],{windowsHide:true});
  assert.equal((await once(wrong,'exit'))[0],2);
  child=spawn(exe,[config.origin,'--parent-window=0'],{windowsHide:true});
  const id=randomUUID(),track={id,title:'North platform',artist:'Local fixture',unlisted:'hidden',playing:true,
    duration:241,seconds:23,player:'YouTube Music',image:'/9j/AAA=',toggle:true,next:true,previous:false};
  let requests=0,buffer=Buffer.alloc(0),ready=false;
  child.stdout.on('data',c=>{
    buffer=Buffer.concat([buffer,c]);
    while(buffer.length>3){
      const size=buffer.readUInt32LE();
      if(buffer.length<size+4)return;
      const msg=JSON.parse(buffer.subarray(4,size+4));buffer=buffer.subarray(size+4);
      if(msg.query){ready=true;send({state:track});continue;}
      assert.equal(msg.id,id);assert.equal(msg.command,'next');requests++;
      send({request:msg.request,ok:true,id:msg.id});
    }
  });
  let extra=0;
  desk=desktopContent({home:{music:browser,command:async()=>{extra++;return {available:false};}}});
  let result;
  for(let i=0;i<90;i++){
    const state=await browser.snapshot();if(state?.track){result=state;break;}
    await wait(95);
  }
  assert.ok(ready);assert.equal(result?.track.title,track.title);
  assert.ok(!JSON.stringify(result).includes('hidden'));
  const view=await desk.action(1,{op:'media',needsArt:true});
  assert.equal(view.image,'data:image/jpeg;base64,/9j/AAA=');
  assert.equal(view.track.player,'YouTube Music');assert.notEqual(view.track.id,id);
  assert.ok(view.track.seconds>=23&&view.track.seconds<=26);
  const ask=(key,target=1)=>desk.action(target,{op:'transport',key,id:view.track.id});
  await assert.rejects(ask('next',0));await assert.rejects(ask('previous'));
  assert.deepEqual(await ask('next'),{ok:true});
  assert.equal(requests,1);assert.equal(extra,0);
  send({state:{...track,id:randomUUID(),title:'Harbour',image:undefined}});
  await wait(375);
  await assert.rejects(ask('next'));
  const changed=await desk.action(1,{op:'media',needsArt:true});
  assert.equal(changed.track.title,'Harbour');assert.ok(!changed.image);
  send({state:null});await wait(80);
  assert.equal(await browser.snapshot(),undefined);
  console.log('Isolated Windows pipe verified. Wrong extension rejected. Cover, time, one matching click, track switch, no stale action or image, disconnect passed.');
}finally{
  browser.close();desk?.close();
  if(child?.exitCode===null){child.stdin.end();await once(child,'close');}
  await rm(root,{recursive:true,force:true,maxRetries:3});
}
