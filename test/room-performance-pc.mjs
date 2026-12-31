// Measurements are indicative, not minimum hardware requirements. Use a
// clean host with a synthetic library, no external requests, no input from
// physical controllers and no playback. --studio also uses the optional
// local set of verified materials and the fixed public jacket pack.
import assert from 'node:assert/strict';
import {mkdtempSync,mkdirSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {chromium} from './browser.mjs';
import {withoutPads} from './no-pad.mjs';
import {startHost} from '../server/main.mjs';
import {textures,studioMaterial} from '../server/materials.mjs';
import {editions} from '../tools/cache-sleeves.mjs';
import {sleeve} from '../server/sleeves.mjs';

const directory=mkdtempSync(join(tmpdir(),'gm-frame-test-'));
const studio=process.argv.includes('--studio');
const runtime=fileURLToPath(new URL('../.runtime',import.meta.url));
let browser,host;
const errors=[];
const rounded=ms=>Math.round(ms*10)/10;
function describe(name,stamps){
  const gaps=stamps.slice(1).map((t,i)=>t-stamps[i]).sort((a,b)=>a-b);
  assert.ok(gaps.length>=2,'Insufficient frames for '+name);
  console.log(name,{frames:stamps.length,averageFps:rounded(gaps.length*1000/(stamps.at(-1)-stamps[0])),
    medianMs:rounded(gaps[Math.floor(.5*gaps.length)]),p95Ms:rounded(gaps[Math.floor(.95*gaps.length)]),
    maxMs:rounded(gaps.at(-1)),over50ms:gaps.filter(n=>n>50).length});
}
try{
  if(studio){
    for(const [folder,keys,read,suffix] of [
      ['HomeMaterials',textures,studioMaterial,''],['CaseSleeves',Object.keys(editions),sleeve,'.jpg']
    ]){
      const path=join(directory,folder);mkdirSync(path);
      let count=0;
      for(const key of keys){
        const data=await read(runtime,key);
        if(data){writeFileSync(join(path,key+suffix),data);count++;}
      }
      console.log(folder,count);
    }
  }
  host=await startHost({directory,port:0,config:{sources:[]},testing:{
    desktop:{command:async({action})=>action==='games'?{games:[]}:{available:false,sessions:[]}},
    catalogFetch:async()=>Response.json({}),
  }});
  browser=withoutPads(await chromium.launch({channel:'chrome',headless:true,args:['--mute-audio','--enable-unsafe-swiftshader']}));
  const page=await browser.newPage({viewport:{width:2560,height:1440},reducedMotion:'no-preference'});
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if(/INVALID_(OPERATION|VALUE)|shader error/i.test(m.text()))errors.push(m.text().slice(0,100));});
  await page.route('**/*',r=>{
    const req=r.request(),u=new URL(req.url());
    if(u.origin===host.origin&&!/^\/(covers|artwork)\//.test(u.pathname))return r.continue();
    if(req.resourceType()!=='image')return r.abort();
    return r.fulfill({contentType:'image/svg+xml',headers:{'Access-Control-Allow-Origin':'*'},
      body:'<svg xmlns="http://www.w3.org/2000/svg" width="600" height="900"><rect width="600" height="900" fill="#583624"/></svg>'});
  });
  await page.goto(host.origin);
  await page.waitForFunction(()=>window.gmSynced&&document.getElementById('homeShelf'));
  // Record the actual published canvas frames. A timer or animation
  // callback in isolation would also count frames when the canvas froze.
  await page.evaluate(()=>{
    window.watch=(canvas,attr)=>{
      window.frames=[];
      const observer=new MutationObserver(()=>window.frames.push(performance.now()));
      observer.observe(canvas,{attributes:true,attributeFilter:[attr]});
      return observer;
    };
    window.begin=performance.now();document.getElementById('homeShelf').click();
  });
  await page.waitForSelector('#cabinet canvas');
  await page.evaluate(()=>{
    const target=document.querySelector('#cabinet canvas');
    window.observer=window.watch(target,'data-pose');
    if(target.dataset.ready)window.frames.push(performance.now());
  });
  await page.waitForFunction(()=>window.frames.length>1);
  console.log('Shelf submitted after click (ms)',await page.evaluate(()=>Math.round(window.frames[0]-window.begin)));
  // The camera move takes 950 ms. Include the first frame to reach the
  // rest position, even when one long gap straddles that boundary. The
  // renderer intentionally slows down at rest, so measure that separately.
  await page.waitForFunction(()=>window.frames.at(-1)-window.frames[0]>=950);
  const arrival=await page.evaluate(()=>window.frames);
  const end=arrival.findIndex(t=>t-arrival[0]>=950);
  describe('Camera arrival',arrival.slice(0,end+1));
  await page.waitForTimeout(450);
  await page.evaluate(()=>{window.frames=[];});
  await page.waitForTimeout(1150);
  describe('Shelf idle',await page.evaluate(()=>window.frames));
  for(const [label,operation,expected] of [['Pan',null,'shelf'],['Open','case','open'],['Return','put','shelf'],
    ['Open again','case','open'],['Turn','turn','back'],['Return from back','put','shelf']]){
    await page.evaluate(op=>{
      window.frames=[];
      if(op)document.querySelector('#cabinet [data-op="'+op+'"]').click();
    },operation);
    if(!operation)await page.mouse.move(1314,565);
    await page.waitForFunction(pose=>window.frames.length>2&&document.querySelector('#cabinet canvas').dataset.pose===pose,expected);
    await page.waitForTimeout(operation?60:750);
    describe(label,await page.evaluate(()=>window.frames));
  }
  // A single pointer move exercises the camera but misses selection
  // changes, artwork refinement and the journey between two open cases.
  await page.evaluate(()=>{window.frames=[];document.getElementById('shelfInspect').focus();});
  for(let key=0;key<7;key++){
    await page.keyboard.press('ArrowRight');
    await page.waitForTimeout(160);
  }
  await page.waitForTimeout(520);
  assert.equal(await page.locator('#cabinet').getAttribute('data-position'),'7');
  describe('Browse seven cases',await page.evaluate(()=>window.frames));
  await page.keyboard.press('Enter');
  await page.waitForFunction(()=>document.querySelector('#cabinet canvas[data-pose="open"]')!==null);
  await page.evaluate(()=>{window.frames=[performance.now()];});
  await page.keyboard.press('ArrowRight');
  await page.waitForFunction(()=>document.querySelector('#cabinet canvas[data-pose="moving"]')!==null);
  await page.waitForFunction(()=>document.querySelector('#cabinet canvas[data-pose="open"][data-focused="8"]')!==null);
  describe('Change open case',await page.evaluate(()=>window.frames));
  await page.keyboard.press('Escape');
  await page.waitForFunction(()=>document.querySelector('#cabinet canvas[data-pose="shelf"]')!==null);
  // Include input to first paint. A page can look perfectly smooth after
  // a large blocking gap if the first timestamp comes from the new page.
  for(const key of ['PageDown','PageUp','PageDown','PageUp']){
    await page.evaluate(()=>{window.frames=[performance.now()];});
    await page.keyboard.press(key);
    const start=key==='PageDown'?14:0;
    await page.waitForFunction(index=>{
      const {focused,ready}=document.querySelector('#cabinet canvas').dataset;
      return ready==='true'&&Number(focused)===index;
    },start);
    await page.waitForTimeout(590);
    const at=await page.evaluate(()=>window.frames);
    console.log(key,'input to first submission (ms)',rounded(at[1]-at[0]));
    describe(key+' including input',at);
    if(start===0)await page.waitForSelector('#cabinet canvas[data-posters="14"]');
  }
  await page.evaluate(()=>{window.bay=document.querySelector('#cabinet canvas');});
  for(let visit=0;visit<3;visit++){
    await page.click('#cabinet [data-op="close"]');
    await page.waitForSelector('#cabinet',{state:'detached'});
    assert.deepEqual(await page.evaluate(()=>[bay.width,bay.height,bay.dataset.jacket||'',bay.dataset.posters||'']),[1,1,'','']);
    await page.waitForTimeout(320);
    await page.evaluate(()=>{
      window.observer.disconnect();
      window.observer=window.watch(window.bay,'data-pose');
      window.begin=performance.now();document.getElementById('homeShelf').click();
    });
    await page.waitForSelector('#cabinet canvas[data-ready=true]');
    assert.ok(await page.evaluate(()=>window.bay===document.querySelector('#cabinet canvas')));
    await page.waitForFunction(()=>window.frames.length>1);
    console.log('Return to shelf (ms)',await page.evaluate(()=>Math.round(window.frames[0]-window.begin)));
    await page.waitForTimeout(630);
  }
  await page.click('#cabinet [data-op="close"]');
  await page.waitForSelector('#cabinet',{state:'detached'});
  // Opening a playback surface retires the GPU context even before expiry.
  await page.evaluate(()=>document.getElementById('playerDialog').showModal());
  await page.waitForFunction(()=>window.bay.getContext('webgl2').isContextLost());
  await page.evaluate(()=>{document.getElementById('playerDialog').close();delete window.bay;});
  await page.evaluate(()=>{window.observer.disconnect();window.begin=performance.now();location.hash='desktop';});
  await page.waitForSelector('#hDeck[data-rendered="classic"]');
  console.log('Desk visible after opening (ms)',await page.evaluate(()=>Math.round(performance.now()-window.begin)));
  await page.waitForTimeout(950);
  await page.evaluate(()=>{
    window.observer=window.watch(document.getElementById('hDeck'),'data-rendered');
    document.getElementById('hFlip').click();
  });
  await page.waitForTimeout(1030);
  describe('Classic flip',await page.evaluate(()=>window.frames));
  await page.waitForTimeout(4200);
  await page.evaluate(()=>{window.frames=[];});
  await page.waitForTimeout(1500);
  describe('Desk idle',await page.evaluate(()=>window.frames));
  await page.close();
  assert.deepEqual(errors,[]);
}finally{
  await browser?.close();await host?.close();rmSync(directory,{recursive:true,force:true,maxRetries:3});
}
