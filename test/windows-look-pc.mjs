// Exercise the packaged Windows controls in a fresh, isolated browser. Only
// simulated messages cross the bridge. No user registry or real apps touched.
import {chromium} from './browser.mjs';
import {desktopHost} from './desktop-host.mjs';
import {screenBuild} from '../tools/build-screen.mjs';
import assert from 'node:assert/strict';
import {join} from 'node:path';
import {mkdir} from 'node:fs/promises';
const {dir,id}=await screenBuild();
const server=await desktopHost(join(dir,'scene'));
let browser;
try{
  const channel=process.env.GOSTER_EDGE==='1'?'msedge':'chrome';
  browser=await chromium.launch({channel,headless:true,args:[...server.args,'--mute-audio','--disable-background-networking']});
  const page=await browser.newPage({viewport:{width:1192,height:838},reducedMotion:'reduce'});
  page.setDefaultTimeout(5200);
  const failures=[];
  page.on('pageerror',e=>failures.push(e.message));
  page.on('request',e=>{if(!e.url().startsWith(server.origin+'/'))failures.push('External request');});
  await page.addInitScript(()=>{
    let receive;
    const start={size:0,available:true,glass:false,recent:true,all:true,pins:true,finish:'custom',running:true,canRestore:false};
    const opts={dock:true,bar:false,hideMissing:false,wide:true,seat:true};
    const live=window.appearance={...start};
    const events=window.events=[];
    window.sendStub=data=>receive({data});
    function simulate(raw){
      if(!raw.startsWith('{')){events.push(raw);return;}
      const {seq,data}=JSON.parse(raw);
      let result;
      if(data.op==='windows'){
        const name=data.name;
        events.push(name);
        if(window.failOnce){window.failOnce=false;window.sendStub({seq,error:true});return;}
        if(name==='minimal')Object.assign(live,{size:1,recent:false,all:false,pins:true,finish:'clear',glass:true});
        if(name==='revert')Object.assign(live,start,{rule:'free'});
        if(name==='release')Object.assign(live,{rule:'free',all:true});
        if(name==='enforce'||name==='minimal-rule')Object.assign(live,{rule:'owned',all:false});
        if(name==='minimal-rule')Object.assign(live,{size:1,recent:false,finish:'clear'});
        if(name==='glass'||name==='accent')live.glass=name==='glass';
        if(name==='clear'||name==='normal')live.finish=name;
        if(['compact','auto','large'].includes(name))live.size={auto:0,compact:1,large:2}[name];
        if(name==='recent'||name==='no-recent')live.recent=name==='recent';
        if(name==='list'||name==='no-list')live.all=name==='list';
        if(name!=='view')live.canRestore=name!=='revert';
        result={...live,changed:name!=='view'};
      }else if(data.op==='change'||data.op==='options'){
        if(data.op==='change')opts[data.name]=data.value;
        result={...opts,all:live.all};
      }else throw Error('Unexpected settings message');
      window.sendStub({seq,result});
    }
    Object.defineProperty(window.chrome,'webview',{value:{
      addEventListener:(event,fn)=>{receive=fn;},postMessage:raw=>queueMicrotask(()=>simulate(raw))}});
  });
  await page.goto(server.origin+'/preferences.html');
  const init=()=>page.evaluate(()=>window.sendStub({type:'init',page:'apps',seat:{width:1080,height:1920,hz:120},wide:{width:3840,height:2160,hz:120}}));
  const hit=id=>page.locator('#set-'+id).click();
  const pressed=(id,v)=>page.locator('#set-'+id+'[aria-pressed='+v+']').waitFor();
  const fit=async()=>{
    const bad=await page.evaluate(()=>[...document.querySelectorAll('button,h2,select')].filter(node=>{
      const r=node.getBoundingClientRect();
      return r.width>0&&(r.left<0||r.right>innerWidth+1||node.scrollWidth>node.clientWidth+2);
    }).map(n=>n.id||n.textContent));
    assert.deepEqual(bad,[],'Clipped controls at '+page.viewportSize().width);
    assert.equal(await page.evaluate(()=>document.querySelector('main').scrollWidth>document.querySelector('main').clientWidth+1),false);
  };
  const capture=async name=>{
    if(process.env.GOSTER_PANEL_PREVIEW!=='1')return;
    await mkdir('scratch',{recursive:true});
    await page.screenshot({path:'scratch/appearance-'+name+'.png'});
  };
  await page.evaluate(()=>window.sendStub({type:'acrylic'}));
  await page.waitForSelector('html.acrylic');
  await init();await pressed('all',true);await pressed('recent',true);
  await hit('minimal');await pressed('minimal',true);
  for(const target of [['size-compact',true],['all',false],['recent',false],['clear',true],['glass',true],['dock',true],['bar',false]])await pressed(...target);
  assert.equal(await page.locator('.shell-menu.compact .shell-all,.shell-menu.compact .shell-recent').count(),0);
  for(const [width,height] of [[1192,838],[930,675],[760,554],[820,630],[1024,740],[710,552],[1450,980]]){
    await page.setViewportSize({width,height});await fit();
    await capture(width);
  }
  await page.setViewportSize({width:1192,height:838});
  await hit('glass');await pressed('glass',false);
  await hit('glass');await pressed('glass',true);
  await hit('recent');await pressed('recent',true);
  await hit('all');await pressed('all',true);
  await hit('clear');await pressed('clear',false);
  await hit('size-large');await pressed('size-large',true);
  await hit('size-auto');await pressed('size-auto',true);
  await hit('bar');await pressed('bar',true);
  await hit('hideMissing');await pressed('hideMissing',true);
  await hit('revert');assert.equal(await page.locator('#set-revert').innerText(),'Confirm restore');
  assert.equal(await page.evaluate(()=>events.includes('revert')),false);
  await hit('revert');await pressed('all',true);await pressed('recent',true);await pressed('bar',true);
  await capture('original');
  await page.evaluate(()=>{window.failOnce=true;});
  await hit('minimal');await pressed('recent',true);
  assert.equal(await page.evaluate(()=>events.at(-1)),'view');
  await page.evaluate(()=>{appearance.running=false;appearance.finish=null;window.dispatchEvent(new Event('focus'));});
  await page.waitForSelector('#set-clear:disabled');
  await hit('size-compact');await pressed('size-compact',true);
  await page.evaluate(()=>{appearance.available=false;appearance.finish='normal';appearance.running=false;window.dispatchEvent(new Event('focus'));});
  await page.waitForSelector('#set-minimal:disabled');
  await fit();
  await page.keyboard.press('Escape');
  await page.waitForFunction(()=>events.includes('close'));
  assert.equal(await page.evaluate(()=>events.includes('exit')),false);
  await page.evaluate(()=>{
    Object.assign(appearance,{available:true,glass:true,pendingLayout:true,rule:'owned',size:1,all:false,recent:false,finish:'clear',running:true,canRestore:true});
    window.dispatchEvent(new Event('focus'));
  });
  await pressed('minimal',true);await hit('bar');await pressed('bar',false);await hit('hideMissing');await pressed('hideMissing',false);
  await capture('windows');
  await page.evaluate(()=>{appearance.styles={height:672,frost:true,single:true,active:true,changed:true};window.dispatchEvent(new Event('focus'));});
  await pressed('fit-five',true);await pressed('tray',true);await pressed('folders-frost',true);
  await page.setViewportSize({width:1192,height:838});await fit();await capture('integrated');
  await hit('reapply');await page.waitForFunction(()=>events.includes('reapply'));
  for(const [id,name] of [['fit-four','fit-four'],['folders-acrylic','acrylic-folders'],['folders-solid','solid'],['tray','all-icons'],['styles-off','styles-off']]){
    await hit(id);await page.waitForFunction(n=>events.includes(n),name);
  }
  await page.setViewportSize({width:760,height:554});await fit();
  await page.evaluate(()=>{delete appearance.styles;window.dispatchEvent(new Event('focus'));});
  await page.waitForSelector('#set-tray',{state:'detached'});
  await page.evaluate(()=>{
    window.sendStub({type:'init',page:'apps',seat:{},standalone:true});
  });
  await pressed('minimal',true);
  for(const id of ['wide','seat','library','exit','reset'])assert.equal(await page.locator('#'+id).isVisible(),false);
  assert.equal(await page.locator('#set-size-compact').count(),0);
  assert.equal(await page.locator('#set-all').innerText(),'Show…');
  await page.setViewportSize({width:1192,height:838});await fit();await capture('standalone');
  await hit('all');assert.equal(await page.locator('#set-all').innerText(),'Confirm show');
  await page.keyboard.press('Escape');assert.equal(await page.evaluate(()=>events.includes('release')),false);
  await hit('all');await hit('all');await page.waitForFunction(()=>events.includes('release'));
  await hit('minimal');await page.waitForSelector('#set-minimal:text("Confirm hide")');
  await page.setViewportSize({width:760,height:554});await fit();
  await hit('minimal');await page.waitForFunction(()=>appearance.rule==='owned');
  await hit('revert');await fit();await page.keyboard.press('Escape');
  await page.evaluate(()=>{appearance.rule='hidden';window.dispatchEvent(new Event('focus'));});
  await page.waitForSelector('#set-all:disabled');await page.waitForSelector('#set-minimal:disabled');
  await page.locator('#done').click();
  await page.waitForFunction(()=>events.filter(name=>name==='close').length===2);
  assert.equal(await page.evaluate(()=>events.includes('exit')),false);
  assert.deepEqual(failures,[]);
  console.log(channel,id,'passed 7 layouts, native setting messages, switches, restore, offline, focus, recovery, policy confirmation and controls-only close');
}finally{await browser?.close();server.close();}
