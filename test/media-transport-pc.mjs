// An isolated, muted browser advertises a unique silent WAV to Windows.
// Never take control of the user's existing browser or current player.
import assert from 'node:assert/strict'
import {chromium} from './browser.mjs'
import {withoutPads} from './no-pad.mjs'
import {windowsHome} from '../server/desktop.mjs'
import {desktopContent} from '../server/wallpaper.mjs'
import {randomUUID} from 'node:crypto'
const browser=withoutPads(await chromium.launch({channel:'chrome',headless:true,args:['--mute-audio','--autoplay-policy=no-user-gesture-required','--enable-features=HardwareMediaKeyHandling,MediaSessionService']}))
const title='Goster Silent Fixture '+randomUUID();
const hub=windowsHome(process.env.TEMP)
const page=await browser.newPage()
try {
const origin='http://127.0.0.1:36991/'
await page.route('**/*',r=>r.request().url()===origin?r.fulfill({contentType:'text/html',body:'<audio controls loop></audio>'}):r.abort())
await page.goto(origin);
console.log('registered',await page.evaluate(async label=>{
 const data=new ArrayBuffer(44+44100*2*60),b=new DataView(data);
 for(const [off,v] of [[0,'RIFF'],[8,'WAVEfmt '],[36,'data']]) [...v].forEach((c,i)=>b.setUint8(off+i,c.charCodeAt(0)))
 for(const [off,v] of [[4,data.byteLength-8],[16,16],[24,44100],[28,88200],[40,data.byteLength-44]]) b.setUint32(off,v,true)
 for(const [off,v] of [[20,1],[22,1],[32,2],[34,16]])b.setUint16(off,v,true)
 const el=document.querySelector('audio');el.src=URL.createObjectURL(new Blob([data],{type:'audio/wav'})); await el.play();
 const c=document.createElement('canvas');c.width=c.height=256;const brush=c.getContext('2d');
 brush.fillStyle='#227866';brush.fillRect(0,0,256,256);brush.fillStyle='#fa4';brush.fillRect(72,72,112,112);
 navigator.mediaSession.metadata=new MediaMetadata({title:label,artist:'Fixture',artwork:[{src:c.toDataURL(),type:'image/png',sizes:'256x256'}]});
 window.events=[];
 for(const action of ['play','pause','nexttrack','previoustrack'])navigator.mediaSession.setActionHandler(action,()=>{window.events.push(action);if(action==='pause')el.pause();if(action==='play')el.play()})
 return [!el.paused,el.duration]
},title))
const find=async()=>{for(let i=0;i<5;i++){await page.waitForTimeout(1200);const {sessions}=await hub.command({action:'sessions'});const s=sessions.find(o=>o.title===title);if(s)return s}}
const s=await find()
assert.equal(s?.title,title,'Chrome did not offer the fixture to Windows')
assert.ok(s.playing&&s.toggle&&s.next&&s.previous)
const sleeve=await hub.command({action:'sleeve',id:s.id});assert.ok(sleeve.image.startsWith('data:image/jpeg;base64,/9j/'),'Windows did not pass the synthetic artwork')
console.log('Synthetic Windows album sleeve received')
// Exercise the same limited transport as the cassette and Classic. A
// unique title and identity prevent a real media session receiving a test.
const desk=desktopContent({home:{command:async request=>{
 if(request.action==='sessions'){
   const {sessions}=await hub.command(request)
   return {available:true,sessions:sessions.filter(v=>v.title===title&&v.id===s.id)}
 }
 assert.equal(request.id,s.id)
 return hub.command(request)
}}})
try{
 for(const key of ['pause','play','next','previous']){
   const current=await find();assert.equal(current?.id,s.id)
   const loaded=await desk.action(1,{op:'media',id:s.id});assert.equal(loaded.track.id,s.id)
   assert.equal((await desk.action(1,{op:'transport',id:s.id,key})).ok,true)
 }
}finally{desk.close()}
await page.waitForFunction(()=>window.events.length===4,null,{timeout:3000})
assert.deepEqual(await page.evaluate(()=>window.events),['pause','play','nexttrack','previoustrack'])
console.log('Windows media transport • silent Chrome session • pause, play, next and previous passed')
}finally{hub.close();await browser.close()}
