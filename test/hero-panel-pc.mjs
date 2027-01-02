// Headless, synthetic owner and a generated input signal. No use of the
// PC's actual microphone, speakers, accounts, library or installed profile.
import {chromium} from './browser.mjs';
import {withoutPads} from './no-pad.mjs';
import {desktopHost} from './desktop-host.mjs';
import {screenBuild} from '../tools/build-screen.mjs';
import {heroDesk} from '../server/hero.mjs';
import {memoryAt} from '../server/hero-memory.mjs';
import {mkdtemp,rm} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import assert from 'node:assert/strict';

export async function checkPanel({portrait,shot=async()=>{}}={}){
  const build=await screenBuild();
  const host=await desktopHost(join(build.dir,'scene'));
  const root=await mkdtemp(join(tmpdir(),'gm-hero-'));
  const memory=memoryAt(root);
  memory.configure('speech','off');
  const browser=withoutPads(await chromium.launch({channel:'chrome',headless:true,args:[...host.args,'--mute-audio','--autoplay-policy=no-user-gesture-required']}));
  const errors=[],calls=[],outbound=[];
  const page=await browser.newPage({viewport:{width:448,height:604}});
  page.setDefaultTimeout(8500);
  let drafts=0,asks=0,speaks=0;
  const send=d=>page.evaluate(v=>window.host(v),d);
  let chain=Promise.resolve();
  const owner=heroDesk({install:{root,cache:root,available:()=>true,portrait},memory,random:()=>0,schedule:false,media:async()=>false,
    library:{choices:async()=>({entries:[],history:{},progress:[]})},
    voice:{stop(){},close(){},render:async()=>Buffer.alloc(72000,24)},
    ai:async()=>{asks++;return 'We could let the train lights ripple across the ceiling first.';},
    decode:async(i,raw)=>{const b=Buffer.from(raw,'base64');assert.ok(b.length>6400&&b.some(x=>x));drafts++;return 'Let’s try the window.';},
    send:d=>{if(d.cmd==='speak')speaks++;if(d.cmd==='friend')chain=chain.then(()=>send(JSON.parse(d.json)));}});
  try{
    owner.presence('',true);
    page.on('pageerror',e=>errors.push(e.message));
    page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,162));});
    page.on('request',r=>{if(!r.url().startsWith(host.origin+'/')&&!r.url().startsWith('data:'))outbound.push(r.url());});
    await page.exposeFunction('owner',async raw=>{
      if(raw==='close'){calls.push({op:'closed'});return;}
      const data=JSON.parse(raw);
      calls.push(data);
      await owner.chat(data);
    });
    await page.addInitScript(()=>{
      let deliver;
      Object.defineProperty(window.chrome,'webview',{value:{
        addEventListener:(name,fn)=>{deliver=fn;},postMessage:raw=>void window.owner(raw)
      }});
      window.host=data=>deliver({data});
      window.openings=0;
      Object.defineProperty(navigator.mediaDevices,'getUserMedia',{value:async constraints=>{
        window.openings++;
        if(constraints.video)throw Error('Unexpected video');
        const ctx=new AudioContext(),track=ctx.createOscillator(),bus=ctx.createMediaStreamDestination();
        track.frequency.value=303;track.connect(bus);track.start();
        window.signal=ctx;window.fake=bus.stream;
        return bus.stream;
      }});
    });
    await page.goto(host.origin+'/hero.html');
    await send({type:'intro'});
    const has=async text=>page.getByText(text,{exact:false}).first().waitFor({state:'visible'});
    const click=async name=>page.getByRole('button',{name,exact:true}).click();
    await has('What’s on your mind');
    assert.equal(await page.evaluate(()=>window.openings),0);
    assert.equal(await page.locator('#replies button').count(),4);
    await shot(page,'hello');
    await has('Voice off');await click('Enable Hero’s voice');
    await page.locator('#volume[aria-pressed=true]').waitFor();
    await click('Settings');await page.locator('#opt-ambient').selectOption('music');
    await page.waitForFunction(()=>document.querySelector('#opt-ambient').value==='music');
    await click('Try voice');
    await has('Speaking');
    assert.equal(speaks,1);assert.equal(memory.settings().ambient,'music');
    await click('Mute Hero');await has('Voice off');
    await click('Tell me a fact');
    await has('Saturn');
    await has('Go deeper');
    await shot(page,'fact');
    await click('Save for later');
    await page.getByRole('button',{name:'Remove from saved'}).waitFor();
    await click('Saved & memory');await has('NASA');
    await click('Memory');await page.locator('#noteText').fill('Try practical effects');
    await click('Add');await has('Try practical effects');
    await page.locator('#body button[title="Edit"]').click();
    await page.locator('#noteText').fill('Try the shot before lunch');
    await click('Update');await has('Try the shot before lunch');
    await click('Interests');await has('Learn from feedback');
    await shot(page,'topics');await click('Back to chat');
    await click('Settings');await has('Ctrl + 5');
    assert.equal(await page.locator('#opt-look option').count(),20);
    assert.equal(await page.locator('#opt-look option[value=hood]').count(),0);
    await page.locator('#opt-look').selectOption('herooxblood');
    await page.waitForFunction(()=>document.querySelector('#opt-look').value==='herooxblood');
    await shot(page,'settings');
    await click('Back to chat');await click('Explore');await has('Opportunities');
    await shot(page,'explore');await click('Kickflip');
    await has('kickflip');
    await page.locator('#entry').fill('Try a move with the window.');
    await page.locator('#entry').press('Enter');
    await has('train lights');
    await shot(page,'chat');
    for(const [width,height] of [[342,408],[390,515],[460,660]]){
      await page.setViewportSize({width,height});
      const bounds=await page.evaluate(()=>['thread','replies','writer','entry'].map(id=>{
        const n=document.getElementById(id),r=n.getBoundingClientRect();
        return [id,r.top>=-1&&r.bottom<=innerHeight+1&&r.left>=0&&r.right<=innerWidth+1,r.height];
      }));
      assert.ok(bounds.every(([,fits,h])=>fits&&h>16),JSON.stringify(bounds));
    }
    // A second press ends recording. The transcribed text must stay in the box.
    await send({type:'toggleMic'});
    await has('Listening ·');
    // Headless audio may start several hundred ms after the UI. Wait on the synthetic audio clock.
    await page.waitForFunction(()=>window.signal.currentTime>=1.25);
    await send({type:'toggleMic'});
    await page.waitForFunction(()=>document.getElementById('entry').value.includes('window'));
    assert.equal(drafts,1);assert.equal(asks,1);
    assert.equal(await page.evaluate(()=>window.fake.getTracks()[0].readyState),'ended');
    await page.locator('#entry').fill('');
    for(const event of ['Escape','blur','pause']){
      await send({type:'toggleMic'});await has('Listening ·');
      if(event==='Escape')await page.keyboard.press(event);
      if(event==='blur')await page.evaluate(()=>window.dispatchEvent(new Event('blur')));
      if(event==='pause')await send({type:'pause'});
      await page.waitForFunction(()=>window.fake.getTracks()[0].readyState==='ended');
    }
    assert.equal(drafts,1);
    assert.equal(asks,1);
    assert.equal(memory.inspect().notes[0].text,'Try the shot before lunch');
    assert.equal(memory.settings().look,'herooxblood');
    assert.equal(memory.inspect().saved.length,1);
    assert.equal(calls.filter(c=>c.op==='draft').length,1);
    await chain;
    assert.deepEqual(errors,[]);assert.deepEqual(outbound,[]);
    console.log('Hero · chat, four suggestions, profile edits, save, outfit, three sizes, input draft, Escape, blur and pause OK');
  }finally{
    owner.close();await browser.close();await host.close();await rm(root,{recursive:true,force:true});
  }
}

if(process.argv[1]?.endsWith('hero-panel-pc.mjs'))await checkPanel();
