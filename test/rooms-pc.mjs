// Synthetic art and local profiles only. All actions use the app's actual
// keyboard and gamepad polling paths, including the TV safe areas.
import assert from 'node:assert/strict';
import { mkdtempSync,rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium } from './browser.mjs';
import { withoutPads, pad } from './no-pad.mjs';
import { startHost } from '../server/main.mjs';

const directory=mkdtempSync(join(tmpdir(),'gm-cabinet-'));
const host=await startHost({directory,port:0,config:{sources:[]},testing:{catalogFetch:async()=>Response.json({})}});
const browser=withoutPads(await chromium.launch({channel:'chrome',headless:true,args:['--mute-audio','--enable-unsafe-swiftshader']}));
const errors=[];
async function open(viewport,{webgl=true,tv=true}={}){
  const page=await browser.newPage({viewport,reducedMotion:'reduce'});
  page.setDefaultTimeout(12000);
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if(/INVALID_(OPERATION|VALUE)|shader error/i.test(m.text()))errors.push(m.text().slice(0,124));});
  await page.route('**/*',route=>{
    const req=route.request(),url=new URL(req.url());
    if(url.origin===host.origin&&!/^\/(artwork|covers)\//.test(url.pathname))return route.continue();
    if(req.resourceType()!=='image')return route.abort();
    return route.fulfill({headers:{'Access-Control-Allow-Origin':'*'},contentType:'image/svg+xml',body:'<svg xmlns="http://www.w3.org/2000/svg" width="280" height="420"><rect width="280" height="420" fill="#123345"/><circle cx="137" cy="210" r="81" fill="#ffb371"/></svg>'});
  });
  await page.addInitScript(({tv,webgl})=>{
    localStorage.setItem('gostermovies:display:v1',JSON.stringify({version:1,tv}));
    if(!webgl){
      const context=HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext=function(type,...args){
        return type==='webgl2'?null:context.call(this,type,...args);
      };
    }
  },{tv,webgl});
  await page.goto(host.origin);await page.waitForFunction(()=>window.gmSynced&&document.getElementById('homeShelf'));
  return page;
}
async function safe(page){
  await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
  const info=await page.evaluate(()=>{
    const p=document.activeElement.closest('.home-card')?.getBoundingClientRect();
    const bar=document.querySelector('.topbar').getBoundingClientRect(),hint=document.querySelector('.tv-control-help');
    return p?[p.left,p.right-innerWidth,p.top-bar.bottom,innerHeight-(hint?.offsetHeight||0)-p.bottom]:[];
  });
  assert.ok(info.length&&info[0]>=0&&info[1]<=0&&info[2]>=-1&&info[3]>=-1,'TV case bounds '+JSON.stringify(info));
}
async function covers(page){
  await page.waitForSelector('#cabinet .cab-tray button:visible');
  assert.ok(await page.evaluate(()=>{
    const tile=document.querySelector('.cab-tray'),buttons=[...tile.children];
    const columns=getComputedStyle(tile).gridTemplateColumns.split(' ').length;
    return buttons.every((b,i)=>{
      const cover=b.firstElementChild.getBoundingClientRect(),r=b.getBoundingClientRect();
      return cover.height>80&&cover.bottom<=r.bottom+.5&&cover.left>=r.left-.5&&
        (!buttons[i+columns]||buttons[i+columns].getBoundingClientRect().top>=r.bottom-1);
    });
  }),'Whole poster and caption fit each cover row');
}
try {
  const page=await open({width:1280,height:720});
  await page.click('[data-shelf=comedy]');
  const ids=await page.locator('.home-card').evaluateAll(cards=>cards.map(c=>c.dataset.movieId));
  assert.ok(ids.length>=150);assert.equal(new Set(ids).size,ids.length);
  assert.match(await page.locator('.home-hero h1').innerText(),/Scary Movie/);
  await page.getByRole('button',{name:'Jackie Chan',exact:true}).click();
  await safe(page);
  const pulse=await pad(page);
  await pulse(15);
  const selected=await page.evaluate(()=>document.activeElement.dataset.movieId);
  await pulse(11);
  await page.waitForSelector('#cabinet canvas[data-real=true]');
  assert.match(await page.locator('.cab-copy h2').innerText(),/Rush Hour/);
  await pulse(15,15,14);
  const at=await page.locator('#cabinet').getAttribute('data-position');
  assert.equal(at,'2');
  await pulse(3);await covers(page);
  await pulse(1);
  assert.equal(await page.locator('#cabinet').getAttribute('data-position'),at);
  const title=await page.locator('.cab-copy h2').textContent();
  await pulse(0);await page.waitForSelector('#cabinet canvas[data-pose=open]');
  await pulse(0);await page.waitForSelector('#filmDialog[open]');
  assert.equal(await page.locator('#filmTitle').textContent(),title);
  await pulse(1);await page.waitForSelector('#shelfInspect:focus');
  await pulse(1);await page.waitForSelector('#cabinet canvas[data-pose=shelf]');
  await pulse(5);
  assert.equal(await page.locator('#cabinet').getAttribute('data-position'),'0');
  await pulse(4,11);await page.waitForSelector('.cab-pop .is-rooms');
  await pulse(14,0);await page.waitForSelector('#cabinet[data-room=kowloon]');
  await pulse(1);await page.waitForSelector('#cabinet',{state:'detached'});
  assert.equal(await page.evaluate(()=>document.activeElement.dataset.movieId),selected);
  console.log('Comedy first picks, controller R3, spines, Y grid, A details, B back, bumpers, room selection and return passed');
  for(const [width,height] of [[1280,720],[1920,1080],[3840,2160]]){
    await page.setViewportSize({width,height});
    await page.locator('[data-action="comedy-row"]').first().click();
    for(let i=0;i<12;i++){await page.keyboard.press('ArrowRight');await safe(page);}
    await page.keyboard.press('ArrowDown');await safe(page);
  }
  console.log('TV controls keep whole cases on screen at 720p, 1080p and 4K');
  await page.setViewportSize({width:1440,height:900});
  await page.click('#homeShelf');
  await page.waitForSelector('#cabinet canvas[data-real=true]');
  await pulse(7);assert.equal(await page.locator('#cabinet').getAttribute('data-page'),'1');
  await pulse(6);assert.equal(await page.locator('#cabinet').getAttribute('data-page'),'0');
  // Reduced motion has no idle animation to drain an artwork queue.
  // Repeated trigger presses must discard any jobs for the abandoned row.
  await pulse(7,6);
  await page.waitForSelector('#cabinet canvas[data-focused="0"][data-real="true"][data-posters="14"]');
  await pulse(1);
  await page.click('.studio-shortcuts [data-action=rooms]');
  await page.click('#lookFollow');
  for(const [tab,name] of [['comedy','punchline'],['home','reading'],['all','kowloon'],['watchlist','north'],['inspo','cirrus'],['watched','dossier']]) {
    if(tab==='watched')await page.click('[data-shelf=all]');
    await page.click('[data-shelf='+tab+']');
    await page.waitForSelector('html[data-look='+name+'] .world-screen[data-world='+name+']');
    if(tab==='home'||tab==='comedy')await page.waitForSelector('.collection-stage[data-posters="4"]');
  }
  await page.reload();
  await page.waitForSelector('html[data-look=reading] #homeShelf');
  await page.close();
  console.log('All six matching rooms, trigger pagination, selected room after reload and 4 real texture slots passed');
  for(const webgl of [true,false]){
    const phone=await open({width:390,height:844},{webgl,tv:false});
    await phone.click('#homeShelf');
    if(webgl){
      await phone.waitForSelector('#cabinet canvas[data-real=true]');
      await phone.click('#cabinet [data-op=right]');
      await phone.click('#cabinet [data-op=layout]');
    }
    await covers(phone);
    assert.ok(await phone.evaluate(()=>[...document.querySelectorAll('#cabinet header button,#cabinet footer button')].every(b=>b.getBoundingClientRect().left>=0&&b.getBoundingClientRect().right<=innerWidth)));
    await phone.click('#cabinet [data-op=close]');await phone.close();
  }
  console.log('Phone viewport, WebGL fallback, visible touch targets and intact cover grid passed');
  assert.deepEqual(errors,[]);
} finally{
  await browser.close();await host.close();rmSync(directory,{recursive:true,force:true,maxRetries:3});
}
