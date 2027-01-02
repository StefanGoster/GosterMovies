// Optional acceptance test with the locally provisioned character. No
// account, personal preferences, microphone, voice, or desktop control.
import {chromium} from './browser.mjs';
import {withoutPads} from './no-pad.mjs';
import {desktopHost} from './desktop-host.mjs';
import {screenBuild} from '../tools/build-screen.mjs';
import {heroDesk} from '../server/hero.mjs';
import {memoryAt} from '../server/hero-memory.mjs';
import {installation} from '../server/hero-files.mjs';
import {mkdtemp,rm} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import assert from 'node:assert/strict';

export async function checkFigure({cover,shot=async()=>{},long=false}={}){
  const privateFiles=installation();
  assert.ok(privateFiles?.available('cap','spine','hero101','herooxblood'),'Install both local rigs and the Downline wardrobe first.');
  const build=await screenBuild();
  const host=await desktopHost(join(build.dir,'scene'));
  const root=await mkdtemp(join(tmpdir(),'gm-guest-'));
  let browser,actor,ended=false;
  try{
    const memory=memoryAt(root);
    memory.configure('speech','off');memory.configure('online',false);
    const errors=[],outbound=[],answers=[],figures=[],looks=[],maps=[],modes=[];
    let now=1e9,clicked=0;
    browser=withoutPads(await chromium.launch({channel:'chrome',headless:true,args:[
      ...host.args,'--mute-audio','--enable-unsafe-swiftshader']}));
    const page=await browser.newPage({viewport:{width:1600,height:900},reducedMotion:'no-preference'});
    page.setDefaultTimeout(25000);
    page.on('request',request=>{
      const u=new URL(request.url());
      if(u.origin!==host.origin&&!['blob:','data:'].includes(u.protocol))outbound.push(u.origin);
    });
    page.on('pageerror',e=>errors.push(e.message));
    page.on('console',m=>{
      if(/texSubImage|CONTEXT_LOST|INVALID_VALUE|shader error|computed .*NaN|passage load failed/i.test(m.text()))
        errors.push(m.text().slice(0,120));
    });
    const send=d=>page.evaluate(data=>window.host(data),d);
    const example={id:'fixture',year:2003,title:'Fixture',genres:['Comedy']};
    actor=heroDesk({install:{...privateFiles,root,portrait:undefined},schedule:false,memory,now:()=>now,
      random:()=>0,media:async()=>false,library:{choices:async()=>({entries:[example],history:{},progress:[]}),
        cover:async()=>cover||page.evaluate(()=>{const c=document.createElement('canvas');c.width=320;c.height=480;
          const g=c.getContext('2d');g.fillStyle='#ff5600';g.fillRect(0,0,320,480);return c.toDataURL();})},
      send(packet){
        if(packet.cmd==='friend')answers.push(JSON.parse(packet.json));
        if(packet.cmd==='send')send(JSON.parse(packet.json)).catch(e=>{if(!ended)errors.push(String(e));});
        assert.notEqual(packet.cmd,'speak');
      }});
    const mounts=()=>actor.config().present;
    actor.presence('',true);
    await page.exposeFunction('receive',async raw=>{
      if(raw==='hero:open'){clicked++;return;}
      if(!raw.startsWith('{'))return;
      const {seq,data}=JSON.parse(raw);
      let result={};
      if(data.op==='hero'){
        if(data.name==='asset')looks.push(data.look);
        if(data.name==='fabric')maps.push(data.look);
        if(data.name==='problem')errors.push('Character did not load.');
        result=await actor.desk(0,data);
      }
      if(data.op==='list')result={movies:[],games:[]};
      if(data.op==='media')result={available:true};
      if(data.op==='climate')result={angle:6,source:'live',stamp:Date.now(),values:[.23,0,0,.15],wind:.18,celsius:13};
      if(data.op==='status'&&data.stats.figure)figures.push(data.stats);
      return {seq,result};
    });
    await page.addInitScript(()=>{
      let receive;
      window.host=data=>receive({data});
      window.trace=[];
      window.poses=[];
      new MutationObserver(()=>{const p=document.body?.dataset.pose;if(p&&poses.at(-1)!==p)poses.push(p);})
        .observe(document,{attributes:true,attributeFilter:['data-pose'],subtree:true});
      Object.defineProperty(window.chrome,'webview',{value:{
        addEventListener:(name,fn)=>{receive=fn;},postMessage:async raw=>{
          if(raw.startsWith('area:'))trace.push(raw);
          if(raw==='ready'||raw==='failed')trace.push(raw);
          const response=await window.receive(raw);
          if(response)window.host(response);
        }
      }});
    });
    const wait=async look=>{
      await page.waitForFunction(name=>document.body.dataset.guest===name&&
        !document.getElementById('guest').hidden&&trace.some(x=>x.startsWith('area:')&&x.split(';').length>=4),look);
      await page.waitForTimeout(270);
      assert.ok(mounts());
    };
    const click=async name=>{
      const hits=await page.evaluate(id=>{
        const b=document.getElementById(id),r=b.getBoundingClientRect();
        const x=r.x+.5*r.width,y=r.y+.5*r.height;
        const inside=trace.findLast(x=>x.startsWith('area:')).slice(5).split(';')
          .map(s=>s.split(',').map(Number)).some(([a,b,w,h])=>x>=a&&x<a+w&&y>=b&&y<b+h);
        const top=document.elementFromPoint(x,y)?.closest('button')?.id;
        for(const phase of ['move','down','up','leave'])host({type:'mouse',phase,x,y});
        return {inside,top};
      },name);
      assert.deepEqual(hits,{inside:true,top:name});
    };
    const pose=async name=>{
      await page.waitForFunction(n=>document.body.dataset.arrived===n,name);
      modes.push(name);
    };
    const change=(name,value)=>actor.panel({op:'heroChange',name,value});
    await page.goto(host.origin+'/index.html');
    await send({type:'screen',panel:true,number:0,hz:120});
    await page.waitForFunction(()=>trace.includes('ready')||trace.includes('failed'));
    assert.ok(!await page.evaluate(()=>trace.includes('failed')));
    actor.attach();actor.attach();await wait('cap');
    await click('guest');
    now+=500000;
    await actor.ambient();
    await page.locator('#remark').waitFor({state:'visible'});
    await shot(page,'bubble');
    await click('remark');
    await actor.chat({op:'ready'});
    await actor.chat({op:'reply',id:'film'});
    await pose('dvd');
    await page.waitForTimeout(1200);
    await shot(page,'dvd');
    assert.ok(answers.some(item=>item.cover?.startsWith('data:image/')));
    await actor.chat({op:'closed'});
    assert.equal(clicked,2);
    change('look','hero101');actor.attach();await wait('hero101');
    change('look','hero101');assert.ok(mounts());
    const before=await page.evaluate(()=>document.body.dataset.pose);
    change('look','herooxblood');await wait('herooxblood');
    assert.equal(await page.evaluate(()=>document.body.dataset.pose),before);
    change('look','hero101');await wait('hero101');
    assert.deepEqual(maps,['herooxblood','hero101']);
    await page.setViewportSize({width:1920,height:1080});
    await page.waitForTimeout(740);
    await click('guest');
    await actor.chat({op:'ready'});
    for(const [name,ms] of [['fish',2120],['push',3430],['skate',1680],['smoke',3200]]){
      await actor.chat({op:'reply',id:name});
      await pose(name);await page.waitForTimeout(ms);await shot(page,name);
    }
    change('smoke',false);
    await page.waitForFunction(()=>document.body.dataset.pose!=='smoke');
    await actor.chat({op:'closed'});
    if(long){
      await page.waitForTimeout(68500);
      assert.ok((await page.evaluate(()=>poses.length))>=9);
    }
    change('enabled',false);
    await page.waitForFunction(()=>!document.body.dataset.guest&&document.getElementById('guest').hidden);
    assert.equal(mounts(),false);
    change('enabled',true);await wait('hero101');
    change('look','cap');await wait('cap');
    assert.deepEqual(looks,['cap','hero101','hero101','cap']);
    assert.deepEqual(outbound,[]);assert.deepEqual(errors,[]);
    assert.ok(figures.length);
    const history=await page.evaluate(()=>poses);
    return {build:build.id,looks,clicked,history,heartbeat:figures.length,outbound:outbound.length,errors:errors.length};
  }finally{
    ended=true;actor?.close();await browser?.close();host.close();
    await rm(root,{recursive:true,force:true});
  }
}
if(process.argv.includes('--installed'))console.log(await checkFigure({long:process.argv.includes('--long')}));
