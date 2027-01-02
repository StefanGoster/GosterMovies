// Exercise the bundled Three.js player and native message path in a blank
// profile. No installed backgrounds, OS input, game launch or real library.
import {chromium} from './browser.mjs';
import {withoutPads} from './no-pad.mjs';
import {bundle} from '../tools/build-wallpaper.mjs';
import {join} from 'node:path';
import {desktopHost} from './desktop-host.mjs';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import assert from 'node:assert/strict';

const folder=await mkdtemp(join(tmpdir(),'gm-picker-'));
let browser,fixture;
try{
  await bundle(folder,{native:true});
  fixture=await desktopHost(folder);
  const {origin}=fixture;
  browser=withoutPads(await chromium.launch({channel:'chrome',headless:true,
    args:['--mute-audio','--enable-unsafe-swiftshader',...fixture.args]}));
  const page=await browser.newPage({viewport:{width:720,height:1280},reducedMotion:'no-preference'});
  page.setDefaultTimeout(16000);
  const errors=[],other=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('request',request=>{
    const url=new URL(request.url());
    if(url.origin!==origin&&!['blob:','data:'].includes(url.protocol))other.push(url.origin);
  });
  await page.addInitScript(()=>{
    let receive;
    const picture=document.createElement('canvas');
    picture.width=picture.height=32;
    const c=picture.getContext('2d');
    c.fillStyle='#b32636';c.fillRect(0,0,32,32);
    const img=picture.toDataURL();
    window.messages=[];
    const rows=['video','scene','web','preset'].map((type,i)=>({type,title:'Test '+(i+1),id:String(i+1).repeat(64)}));
    const state={wide:'local',seat:'local',left:true,stars:[],modes:{wide:'native',seat:'native'}};
    const send=data=>receive({data});
    const handle=raw=>{
      if(/^work:(on|off)$/.test(raw)||/^rail:(on|still|off)$/.test(raw)||raw.startsWith('area:')||raw.startsWith('media:')||['ready','failed'].includes(raw)){
        messages.push(raw);return;
      }
      const {seq,data}=JSON.parse(raw);
      const {op,id,side}=data;
      messages.push(data);
      let result={};
      if(op==='list')result={movies:[],games:[]};
      if(op==='art'||op==='preview')result.image=img;
      if(op==='backdrops')result={rows,...state};
      if(op==='star'){
        state.stars=data.on?[id]:[];result=state;
      }
      if(op==='background'){
        if(id===rows[2].id){send({seq,error:true});return;}
        state[side]=id;state.modes[side]=rows.find(r=>r.id===id)?.type||'native';result=state;
      }
      if(op==='options')result={dock:true,bar:false,all:false};
      send({seq,result:structuredClone(result)});
    };
    Object.defineProperty(window.chrome,'webview',{value:{
      addEventListener:(name,fn)=>{receive=fn;},postMessage:raw=>queueMicrotask(()=>handle(raw))
    }});
    window.host=send;
    window.move=(phase,x,y,steps=0)=>send({type:'mouse',phase,x,y,steps,control:true});
  });
  await page.goto(origin+'/index.html');
  await page.waitForFunction(()=>messages.includes('ready')&&document.querySelector('#deck').dataset.grip);
  const deck=page.locator('#deck');
  const read=async name=>deck.getAttribute('data-'+name);
  const option=label=>page.waitForFunction(value=>document.getElementById('deck').dataset.option===value,label);
  const coord=async()=>String(await read('wheel')).split(',').map(Number);
  const event=(phase,x,y,n=0)=>page.evaluate(a=>move(...a),[phase,x,y,n]);
  const click=async(x,y)=>{for(const phase of ['move','down','up'])await event(phase,x,y);};
  const hit=async(dx=0,dy=0)=>{
    const [x,y,r]=await coord();
    await click(x+r*dx,y+r*dy);
  };
  const scroll=async n=>{
    const [x,y]=await coord();await event('wheel',x,y,n);
  };
  const count=op=>page.evaluate(key=>messages.filter(m=>m.op===key).length,op);
  const recorded=op=>page.evaluate(key=>messages.filter(m=>m.op===key).at(-1),op);
  const ride=await page.evaluate(()=>!!window.gosterRide);
  // Work mode belongs only to the native left seat. A click is a request,
  // never optimistic confirmation. Dragging away cancels it.
  const toggle=page.locator('#work'),gear=page.locator('#gear');
  assert.equal(await toggle.isVisible(),false);
  await page.evaluate(()=>host({type:'screen',number:1,left:true,work:true,hz:120,panel:true}));
  await toggle.waitFor({state:'visible'});
  const light=await toggle.boundingBox(),settings=await gear.boundingBox();
  assert.ok(light.width>26&&light.x>0&&light.x+light.width<=settings.x&&Math.abs(light.y-settings.y)<2);
  if(ride){
    const couch=page.locator('#couch');
    await couch.waitFor({state:'visible'});
    const rect=await couch.boundingBox();
    assert.ok(rect.width>26&&rect.x>0&&rect.x+rect.width<=light.x);
    const seat=[rect.x+rect.width/2,rect.y+rect.height/2];
    const previous=await page.evaluate(()=>window.gosterOptions.read(false).couch);
    await click(...seat);
    await page.waitForFunction(value=>window.gosterOptions.read(false).couch!==value,previous);
    assert.equal(await couch.getAttribute('aria-pressed'),String(!previous));
    await click(...seat);
    await page.waitForFunction(value=>window.gosterOptions.read(false).couch===value,previous);
  }
  const lamp=[light.x+light.width/2,light.y+light.height/2];
  await event('down',...lamp);await event('up',1,1);
  assert.equal(await page.evaluate(()=>messages.includes('work:on')),false);
  await click(...lamp);
  await page.waitForFunction(()=>messages.includes('work:on'));
  assert.equal(await toggle.getAttribute('aria-pressed'),'false');
  await page.evaluate(()=>host({type:'work',enabled:true}));
  assert.equal(await toggle.getAttribute('aria-pressed'),'true');
  await click(...lamp);await page.waitForFunction(()=>messages.includes('work:off'));
  await page.evaluate(()=>host({type:'work',enabled:false}));
  assert.equal(await toggle.getAttribute('aria-pressed'),'false');
  await page.evaluate(()=>host({type:'screen',number:1,left:true,work:false,panel:false,hz:60}));
  assert.equal(await toggle.isVisible(),false);
  await option('Wallpapers');
  const [a,b,r]=await coord();
  const [x,y,w,h]=(await read('grip')).split(',').map(Number);
  assert.ok(a-r>x&&a+r<x+w&&b+r<y+h&&b>y);
  await event('wheel',12,12,1);
  await scroll(1);await option('Movies');
  await scroll(2);await option('Music');
  await scroll(-3);await option('Wallpapers');
  await hit();
  await page.waitForFunction(()=>document.querySelector('#deck').dataset.classic==='papers');
  await scroll(1);await option('Test 1');
  await hit(0,.77);
  await page.waitForFunction(()=>messages.some(m=>m.op==='star'));
  assert.equal((await recorded('star')).on,true);
  assert.equal(await count('background'),0,'browsing and saving should never apply');
  await hit();
  await page.waitForFunction(()=>messages.some(m=>m.op==='background'));
  assert.deepEqual(await recorded('background'),{op:'background',side:'wide',id:'1'.repeat(64)});
  if(ride){
    // Calibrated position on the physical LCD in the left-hand scene.
    async function lcd(u,v){
      const [cx,cy,z]=await coord(),xx=(u/320-.5)*2.05,yy=1.901+(.5-v/240)*1.5375;
      await click(cx+z*(xx*.99782-yy*.06595)/.829,cy-z*(yy*.99782+xx*.06595)/.829);
    }
    await lcd(42,20);await option('Listening seat');
    await lcd(286,20);await option('Test 1');
    await scroll(1);await hit();
    await page.waitForFunction(()=>messages.some(m=>m.op==='background'&&m.side==='seat'));
    assert.equal((await recorded('background')).id,'1'.repeat(64));
    await lcd(286,20);await lcd(286,20);await option('Test 2');
    await lcd(286,20);await option('Test 3');
    await hit();
    await lcd(286,20);await option('Test 4');
    await lcd(286,20);await option('Test 1');
    assert.equal((await recorded('background')).id,'3'.repeat(64));
    await hit(0,-.76);await option('Wallpapers');
    await lcd(59,116);
    await page.waitForFunction(()=>document.body.classList.contains('inside'));
    assert.equal(await page.locator('button[data-library=games]').getAttribute('aria-pressed'),'true');
    await page.click('#back');await page.waitForFunction(()=>!document.body.classList.contains('returning'));
  }else await hit(0,-.76);
  await hit(0,-.76);await option('Wallpapers');
  const [cx,cy,rad]=await coord();
  for(let i=0;i<=16;i++){
    const arc=.05*i;
    await event(i===0?'down':'move',cx+rad*.78*Math.sin(arc),cy-rad*.78*Math.cos(arc));
  }
  await event('up',cx+rad*.78*Math.sin(.8),cy-rad*.78*Math.cos(.8));
  await option('Games');
  await event('down',cx,cy);await event('cancel',cx,cy);
  await event('up',cx,cy);
  assert.equal(await read('classic'),'home');
  await scroll(3);await option('Settings');await hit();
  await page.waitForSelector('#settings');
  await page.click('#extras');
  await page.waitForFunction(()=>document.querySelector('[data-option=dock]').textContent==='On');
  await page.click('#done');
  assert.equal(await count('open'),0);
  assert.equal(await count('change'),0);
  const token='a'.repeat(32);
  await page.evaluate(token=>host({type:'background',id:'b'.repeat(64),token,mode:'video',
    url:'https://other.invalid/'+token+'/'}),token);
  await page.waitForFunction(t=>messages.includes('media:'+t+':0'),token);
  if(ride){
    // A rotated secondary screen must drop the player's input area.
    // The main desk's coffee, ticket and shutter are tested separately.
    await page.evaluate(()=>host({type:'screen',number:1,panel:false,hz:60}));
    await page.setViewportSize({width:1600,height:900});
    await page.waitForSelector('#deck[data-rendered=room]');
    for(const id of ['gear','portals','touch','format','calendar'])assert.equal(await page.locator('#'+id).isVisible(),false);
    await page.waitForFunction(()=>messages.includes('rail:on')&&messages.filter(m=>typeof m==='string'&&m.startsWith('area:')).at(-1)==='area:');
    assert.equal(await page.locator('#trainTools').isVisible(),false);
  }
  assert.deepEqual(other,[]);
  assert.deepEqual(errors,[]);
  console.log('Native wheel, batched scrolling, cancel, circular drag, favorites, apply, settings and URL boundaries passed.');
  if(ride)console.log('LCD taps, device targets, all filters, failure recovery, game shelf and clear wide display passed.');
}finally{await browser?.close();await fixture?.close();await rm(folder,{recursive:true,force:true,maxRetries:3});}
