// A real WebGL pair and a separate settings page sharing the same blank
// profile. No installed preferences, apps, media or user input are used.
import {chromium} from './browser.mjs';
import {withoutPads} from './no-pad.mjs';
import {sample} from './seed.mjs';
import {bundle} from '../tools/build-wallpaper.mjs';
import {join} from 'node:path';
import {desktopHost} from './desktop-host.mjs';
import {mkdtemp,rm,writeFile,readFile,readdir} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import assert from 'node:assert/strict';

const folder=await mkdtemp(join(tmpdir(),'gm-displays-'));
let browser,fixture;
try{
  const pack=await bundle(folder,{materials:true,native:true});
  const bootstrap=await readFile(join(folder,'scenes.js'),'utf8');
  const modules=await readdir(join(folder,'res'));
  assert.ok(bootstrap.length<8192&&!bootstrap.includes('data:image/')&&!bootstrap.includes('createObjectURL'));
  assert.ok(modules.includes('desktop-deck.js')&&modules.includes('three.module.js'));
  for(const [key,value] of Object.entries(pack)){
    assert.equal(value,'res/'+key);
    assert.ok(modules.includes(key));
  }
  const errors=[],other=[];
  const token='3'.repeat(32),clipUrl='https://loop.goster.invalid/'+token+'/';
  const clip=await sample({container:'mp4',width:384,height:216,duration:3,tracks:[]});
  fixture=await desktopHost(folder);
  const {origin}=fixture;
  browser=withoutPads(await chromium.launch({channel:'chrome',headless:true,args:['--mute-audio','--enable-unsafe-swiftshader',...fixture.args]}));
  const profile=await browser.newContext({reducedMotion:'no-preference'});
  await profile.route(clipUrl+'0',r=>r.fulfill({contentType:'video/mp4',body:clip}));
  profile.on('request',request=>{
    const u=new URL(request.url());
    if(u.origin!==origin&&u.href!==clipUrl+'0'&&!['blob:','data:'].includes(u.protocol))other.push(u.origin);
  });
  await profile.addInitScript(()=>{
    let receive;
    const events=window.events=[],options={seat:true,wide:true,dock:true,hideMissing:false,bar:false,all:false};
    const send=window.host=data=>receive({data});
    function handle(raw){
      if(raw.startsWith('print:')){
        const valid=/^print:(teton|picchu):\/9j\//.test(raw)&&raw.length>30000&&raw.length<=5600023;
        if(valid)events.push('exposed-'+raw.slice(6,raw.indexOf(':',6)));
        events.push(valid?'photo-valid':'photo-invalid');
        send({type:'printed',ok:valid});return;
      }
      if(!raw.startsWith('{')){events.push(raw);return;}
      const {seq,data}=JSON.parse(raw);
      if(data.op!=='status')events.push(data.op);
      let result={};
      if(data.op==='list')result={movies:[],games:[]};
      if(data.op==='climate')result={angle:4,source:'live',stamp:Date.now(),values:[.35,.1,0,.21],wind:.18,celsius:14};
      if(data.op==='options')result=options;
      if(data.op==='windows')result={available:true,pins:true,recent:false,all:false,size:1,glass:true,finish:'clear',running:true,canRestore:true};
      if(data.op==='change'){options[data.name]=data.value;result=options;}
      if(data.op==='media'){
        const sleeve=document.createElement('canvas');
        sleeve.width=sleeve.height=512;
        const ctx=sleeve.getContext('2d');
        ctx.fillStyle='#ff00eb';ctx.fillRect(0,0,512,512);
        result={available:true,image:sleeve.toDataURL(),track:{title:'Studio test',artist:'Fixture',id:'e'.repeat(64),playing:false,seconds:12,duration:181}};
        if(window.mediaTest){
          const {state,image=false}=window.mediaTest;
          if(state==='empty'||state==='offline')result={available:state==='empty'};
          else{
            if(!image||(!data.needsArt&&data.id===result.track.id))delete result.image;
            result.track.playing=state==='playing';
            result.track.title='Late evening train';
          }
        }
      }
      if(data.op==='transport'){events.push('button-'+data.key);result={ok:true};}
      send({seq,result:structuredClone(result)});
    }
    Object.defineProperty(window.chrome,'webview',{value:{
      addEventListener:(name,fn)=>{receive=fn;},postMessage:raw=>queueMicrotask(()=>handle(raw))
    }});
  });
  async function view(width,height,panel=false){
    const page=await profile.newPage();
    page.setDefaultTimeout(19900);
    page.on('pageerror',e=>errors.push(e.message));
    page.on('console',m=>{
      if(/texSubImage|CONTEXT_LOST|INVALID_VALUE|shader error|computed .*NaN|passage load failed/i.test(m.text()))
        errors.push(m.text().slice(0,160));
    });
    await page.setViewportSize({width,height});
    await page.goto(origin+(panel?'/preferences.html':'/index.html'));
    if(panel)await page.evaluate(()=>host({type:'init',page:'wide',version:'0123abcd',seat:{width:1080,height:1920,hz:60},wide:{width:3840,height:2160,hz:120}}));
    else{
      await page.evaluate(()=>host({type:'screen',panel:true,number:innerHeight>innerWidth?1:0,hz:innerHeight>innerWidth?60:120}));
      await page.waitForFunction(()=>events.includes('ready')||events.includes('failed'));
      assert.ok(await page.evaluate(()=>events.includes('ready')&&!events.includes('failed')),errors.join(' '));
    }
    return page;
  }
  const wide=await view(1136,639),seat=await view(540,960),panel=await view(1192,838,true);
  const caps=await panel.evaluate(()=>window.gosterFeatures);
  const hit=id=>panel.locator('#'+id).click();
  const capture=async(page,name)=>{
    if(process.env.GOSTER_PANEL_PREVIEW!=='1')return;
    await page.waitForTimeout(550);
    await page.screenshot({path:'scratch/panel-'+name+'.png'});
  };
  const expectDisplay=async(id,space)=>{
    await seat.waitForFunction(([id,space])=>document.querySelector('#deck').dataset.rendered===id&&document.body.dataset.space===space,[id,space]);
  };
  const checkFit=async()=>{
    const bad=await panel.evaluate(()=>Array.from(document.querySelectorAll('button:not([hidden]),select,h2')).filter(n=>{
      const r=n.getBoundingClientRect();return r.width>0&&(r.left<0||r.right>innerWidth+1||n.scrollWidth>n.clientWidth+2);
    }).map(n=>n.id||n.tagName));
    assert.deepEqual(bad,[]);
  };
  assert.equal(await wide.locator('#gear').isVisible(),false);
  assert.equal(await wide.locator('#portals').isVisible(),false);
  assert.equal(await wide.locator('#clock').isVisible(),false);
  assert.match(await panel.locator('#live').innerText(),/120 Hz/);
  await checkFit();await capture(panel,'ride');
  if(caps.trip){
    const visit=async id=>{
      await wide.evaluate(id=>{
        const button=document.querySelector('#'+id),b=button.getBoundingClientRect();
        const x=b.x+b.width/2,y=b.y+b.height/2;
        for(const phase of ['move','down','up'])host({type:'mouse',phase,x,y});
        if(!button.hasAttribute('data-hot'))throw Error('Blocked '+id);
      },id);
    };
    await wide.waitForFunction(()=>events.includes('rail:on')&&events.some(e=>e.startsWith('area:')&&e.split(';').length===3));
    if(bootstrap.includes('"camera.bin"')){
      await wide.waitForSelector('body[data-table="live"]');
      assert.equal(await seat.evaluate(()=>document.body.dataset.table),undefined);
      assert.ok(await seat.evaluate(()=>!performance.getEntriesByType('resource')
        .some(r=>/\/coach\/(camera\.bin|table-)/.test(r.name))),'The portrait screen should not load the tabletop');
    }
    const areas=await wide.evaluate(()=>{
      const actual=events.filter(e=>e.startsWith('area:')).at(-1).slice(5);
      const expected=['takeTime','boarding','camera'].map(id=>{
        const rect=document.getElementById(id).getBoundingClientRect();
        const x=Math.floor(rect.x),y=Math.floor(rect.y);
        return [x,y,Math.ceil(rect.right)-x,Math.ceil(rect.bottom)-y].join(',');
      }).join(';');
      return {actual,expected};
    });
    assert.equal(areas.actual,areas.expected,'Only the three table objects should capture a click');
    if(bootstrap.includes('"camera.bin"')){
      await panel.waitForFunction(()=>document.querySelector('#forecast')?.textContent.includes('14 °C'));
      for(const [name,value] of [['daylight','night'],['sky','rain'],['timber','smoke']]){
        await panel.selectOption('#set-'+name,value);
        await wide.waitForFunction(([name,value])=>document.body.dataset[name]===value,[name,value]);
      }
      await checkFit();
      const offset=await wide.evaluate(()=>{
        const center=()=>document.querySelector('#boarding').getBoundingClientRect();
        const b=center(),x=b.x+b.width/2,y=b.y+b.height/2;
        for(const [phase,dx] of [['move',0],['down',0],['move',-40],['move',-76],['up',-76]])
          host({type:'mouse',phase,x:x+dx,y});
        if(events.some(m=>m.startsWith('rail:next,')))throw Error('Drag turned the ticket over');
        return center().x-b.x;
      });
      assert.ok(offset< -30,'The held ticket should slide with the pointer');
      await hit('set-table-reset');
      await wide.waitForFunction(before=>events.filter(e=>e.startsWith('area:')).at(-1)==='area:'+before,areas.actual);
      for(const [name,value] of [['daylight','here'],['sky','home'],['timber','walnut']])
        await panel.selectOption('#set-'+name,value);
    }
    await visit('takeTime');
    await wide.waitForSelector('#takeTime[aria-pressed=true]');
    await visit('takeTime');
    await wide.waitForSelector('#takeTime[aria-pressed=false]');
    await visit('camera');
    await wide.waitForSelector('#print.ready');
    assert.equal(await wide.locator('#photoLocation').innerText(),'Grand Teton');
    assert.equal(await wide.evaluate(()=>events.filter(e=>e.startsWith('area:')).at(-1).split(';').length),2);
    const scene=await wide.evaluate(()=>{
      const frame=document.querySelector('#photo');
      const c=document.createElement('canvas');c.width=160;c.height=90;
      const ctx=c.getContext('2d');ctx.drawImage(frame,0,0,160,90);
      const pixels=ctx.getImageData(0,0,160,90).data;
      return [frame.naturalWidth,frame.naturalHeight,new Set(pixels).size];
    });
    assert.deepEqual(scene.slice(0,2),[2560,1440]);assert.ok(scene[2]>110);
    await capture(wide,'postcard');
    if(process.env.GOSTER_PANEL_PREVIEW==='1'){
      const picture=await wide.evaluate(()=>new Promise(ok=>{
        const c=document.createElement('canvas');c.width=2560;c.height=1440;
        c.getContext('2d').drawImage(document.querySelector('#photo'),0,0);
        ok(c.toDataURL('image/png').split(',')[1]);
      }));
      await writeFile('scratch/panel-photo.png',Buffer.from(picture,'base64'));
    }
    await visit('savePhoto');
    await wide.waitForFunction(()=>document.querySelector('#savePhoto').textContent==='Saved in Pictures');
    await visit('closePhoto');await wide.waitForSelector('#print',{state:'hidden'});
    await visit('boarding');
    await wide.waitForFunction(()=>events.some(m=>m.startsWith('rail:next,')));
    assert.equal(await wide.evaluate(()=>events.filter(m=>m==='photo-valid').length),1);
    assert.equal(await wide.evaluate(()=>events.filter(m=>m==='rail:pace').length),2);
    assert.equal(await panel.locator('.stop').count(),caps.world?12:6);
    if(caps.world){
      assert.equal(await panel.evaluate(()=>[...document.querySelectorAll('.journey .stop img')]
        .every(img=>img.naturalWidth>0)),true);
      assert.equal(await panel.evaluate(()=>document.querySelector('#set-stop-reine').getBoundingClientRect()
        .bottom<=document.querySelector('main').getBoundingClientRect().bottom),true);
      assert.match(await panel.locator('details.credits').textContent(),/commons\.wikimedia\.org/);
    }
    await hit('set-play-one');
    await hit('set-stop-picchu');
    await wide.waitForFunction(()=>document.body.dataset.stop==='picchu');
    if(caps.world){
      await visit('camera');
      await wide.waitForSelector('#print.ready');
      await hit('set-stop-reine');
      await wide.waitForFunction(()=>document.body.dataset.stop==='reine');
      assert.equal(await wide.locator('#photoLocation').innerText(),'Machu Picchu');
      await visit('savePhoto');
      await wide.waitForFunction(()=>events.includes('exposed-picchu'));
      await visit('closePhoto');
      await wide.waitForSelector('#print',{state:'hidden'});
      assert.deepEqual(await wide.evaluate(()=>events.filter(s=>s.startsWith('exposed-'))),
        ['exposed-teton','exposed-picchu']);
      await hit('set-stop-picchu');
      await wide.waitForFunction(()=>document.body.dataset.stop==='picchu');
    }
    await hit('set-play-tour');await hit('set-stop-fuji');await hit('set-stop-amalfi');
    await hit('set-dwell-72');await hit('set-wires');await hit('set-curtain');await hit('set-weather');
    await wide.waitForFunction(()=>{
      const d=document.body.dataset;
      return d.route==='picchu,fuji,amalfi'&&d.dwell==='72'&&d.wires==='off'&&d.curtain==='off'&&d.weather==='off';
    });
    await capture(panel,'route');
    await hit('set-play-one');await hit('set-stop-teton');
    await panel.reload();
    await panel.evaluate(()=>host({type:'init',page:'wide',version:'0123abcd',seat:{width:1080,height:1920,hz:60},wide:{width:3840,height:2160,hz:120}}));
    await panel.waitForSelector('#set-play-tour');
    await hit('set-play-tour');
    await wide.waitForFunction(()=>document.body.dataset.route==='picchu,fuji,amalfi');
    await hit('set-all-stops');await hit('set-saved-route');
    await wide.waitForFunction(()=>document.body.dataset.route==='picchu,fuji,amalfi');
    await hit('set-new-route');assert.equal(await panel.locator('.journey .stop[aria-pressed=true],.gallery:not(.journey) .stop[aria-pressed=true]').count(),1);
    await hit('set-saved-route');
    await wide.waitForFunction(()=>document.body.dataset.route==='picchu,fuji,amalfi');
    await hit('set-all-stops');await hit('set-speed-120');
    await wide.waitForFunction(()=>document.body.dataset.route.split(',').length===window.gosterOptions.itinerary.length&&document.body.dataset.stop==='teton');
    await wide.reload();await wide.evaluate(()=>host({type:'screen',hz:120,panel:true}));
    await wide.waitForFunction(()=>events.includes('ready')&&document.body.dataset.wires==='off');
    await wide.evaluate(({url,token})=>host({type:'background',mode:'video',url,token,id:'c'.repeat(64)}),{url:clipUrl,token});
    await wide.waitForFunction(()=>document.body.dataset.video==='wide'&&document.querySelector('#backdrop').currentTime>.1);
    await wide.waitForSelector('#trainTools',{state:'hidden'});
    await wide.waitForFunction(()=>events.includes('rail:off')&&events.filter(e=>e.startsWith('area:')).at(-1)==='area:');
    const holding=await wide.evaluate(()=>{
      const video=document.querySelector('#backdrop'),deck=document.querySelector('#deck');
      deck.addEventListener('desk-drawn',()=>window.restored=true,{once:true});
      host({type:'background',mode:'native'});
      return video.paused&&!video.hidden&&deck.dataset.hold==='video';
    });
    assert.equal(holding,true);
    await wide.waitForFunction(()=>window.restored);
    await wide.waitForSelector('#trainTools',{state:'visible'});
    assert.equal(await wide.evaluate(()=>document.querySelector('#backdrop').hasAttribute('src')),false);
  }
  await hit('seat');await checkFit();await capture(panel,'left');
  if(caps.cards.includes('view-shelf.jpg')){
    assert.equal(await panel.locator('.views .stop').count(),caps.ledge?5:4);
    await panel.waitForFunction(()=>[...document.querySelectorAll('.views img')].every(pic=>pic.complete&&pic.naturalWidth>0));
  }
  await panel.locator('#set-speed-120').hover();
  assert.match(await panel.locator('#help').textContent(),/60 fps/);
  await hit('set-speed-120');await hit('set-speed-still');
  await hit('set-view-room');await expectDisplay('room','table');
  for(const id of ['#portals','#clock','#calendar','#touch'])assert.equal(await seat.locator(id).isVisible(),false);
  await capture(seat,'room');
  await hit('set-view-table');await hit('set-layout-deck');
  await expectDisplay('deck','table');
  // The wood behind the date must be identical when a session switches
  // artwork. Clip the real composited scene and exclude only the UI.
  const wood=()=>seat.screenshot({clip:{x:69,y:515,width:395,height:143},style:'main,#portals,#shade{visibility:hidden!important}'});
  for(const type of ['classic','deck']){
    await hit('set-layout-'+type);await expectDisplay(type,'table');
    await seat.waitForTimeout(580);
    const plain=await wood();
    await hit('set-showmedia');await seat.waitForSelector('#deck[data-art=true]');
    await seat.waitForTimeout(240);
    assert.ok(plain.equals(await wood()),'Sleeve changed the tabletop beneath '+type);
    await capture(seat,'music-'+type);
    await hit('set-showmedia');await seat.waitForSelector('#deck[data-art=false]');
  }
  await hit('set-speed-smooth');
  await checkFit();await capture(seat,'table');
  if(caps.coach){
    // Reproduce a switch while the outgoing view still has texture work.
    // The cancelled load must not flag its replacement as a broken scene.
    await seat.evaluate(()=>{
      const real=window.fetch;
      window.fetch=function(url,options){
        if(!String(url).endsWith('/seat-sun.png'))return real.call(this,url,options);
        window.fetch=real;
        window.pendingSeat=true;
        return new Promise((resolve,reject)=>options.signal.addEventListener('abort',()=>{
          window.cancelledSeat=true;reject(options.signal.reason);
        },{once:true}));
      };
    });
    await hit('set-view-seat');
    await seat.waitForFunction(()=>window.pendingSeat);
    await hit('set-view-table');await hit('set-layout-deck');
    await seat.waitForFunction(()=>window.cancelledSeat);
    await expectDisplay('deck','table');
    assert.equal(await seat.locator('#deck').getAttribute('data-load-error'),null);
    assert.equal(await seat.evaluate(()=>document.body.dataset.routeError),undefined);
  }
  if(caps.models){
    await hit('set-view-shelf');await expectDisplay('deck','alcove');
    if(caps.dualsense)await seat.waitForFunction(()=>document.body.dataset.pad==='dual');
    await seat.waitForTimeout(780);await capture(seat,'shelf');
    await hit('set-showmedia');
    await seat.waitForFunction(()=>document.querySelector('#track').textContent==='Studio test');
    await seat.waitForTimeout(380);
    const [x,y,w,h]=(await seat.locator('#deck').getAttribute('data-grip')).split(',').map(Number);
    for(const [i,key]of ['previous','play','next','pause'].entries()){
      await seat.mouse.click(x+w*(.188+i*.208),y+h*.714);
      await seat.waitForTimeout(170);
      assert.equal(await seat.evaluate(key=>events.includes('button-'+key),key),true,'Cassette '+key);
    }
    await hit('set-showmedia');
    await hit('set-layout-vinyl');await hit('set-view-room');await expectDisplay('room','table');
    await hit('set-view-shelf');await expectDisplay('classic','alcove');
    await hit('set-models-false');await hit('set-shortcuts');await hit('set-shortcuts');await hit('set-models-true');
  }
  if(caps.ledge){
    await hit('set-view-window');await expectDisplay('classic','alcove');
    await seat.waitForFunction(()=>document.body.dataset.ledge==='yes'&&!!document.body.dataset.inscription&&events.includes('rail:on'));
    await seat.waitForSelector('#portals');await seat.waitForSelector('#clock',{state:'hidden'});
    await seat.waitForSelector('#trainTools',{state:'hidden'});
    await checkFit();await capture(seat,'window');
    // No title overlay on the train. Read the actual player and interact
    // with the projected click wheel, including momentum after selection.
    const music=state=>seat.waitForFunction(s=>document.querySelector('#deck').dataset.music===s,state);
    const lcd=page=>seat.waitForSelector('#deck[data-classic='+page+']');
    const press=async (dx,dy)=>{
      const [x,y,r]=(await seat.locator('#deck').getAttribute('data-wheel')).split(',').map(Number);
      await seat.mouse.click(x+r*dx,y+r*dy);
    };
    const simulate=(state,image=false)=>seat.evaluate(({state,image})=>window.mediaTest={state,image},{state,image});
    await simulate('playing');await hit('set-showmedia');
    await music('playing');await lcd('now');
    assert.notEqual(await seat.locator('#deck').getAttribute('data-art'),'true');
    const [wx,wy]=(await seat.locator('#deck').getAttribute('data-wheel')).split(',').map(Number);
    await seat.mouse.move(wx,wy);await seat.mouse.wheel(0,120);await seat.waitForTimeout(190);
    assert.equal(await seat.locator('#deck').getAttribute('data-classic'),'now');
    await capture(seat,'now-title');
    await simulate('playing',true);await seat.waitForSelector('#deck[data-art=true]');
    await capture(seat,'now-cover');
    const count=()=>seat.evaluate(()=>events.filter(e=>e==='transport').length);
    const before=await count();
    await simulate('offline');await music('syncing');
    assert.equal(await seat.locator('#track').textContent(),'Late evening train');
    await press(.72,0);await seat.waitForTimeout(180);
    assert.equal(await count(),before);
    await simulate('playing',true);await press(0,0);await music('playing');
    assert.equal(await count(),before);
    await press(.72,0);await seat.waitForFunction(n=>events.filter(e=>e==='transport').length===n,before+1);
    await press(0,-.72);await lcd('home');
    await seat.waitForTimeout(2200);await lcd('home');
    await press(0,.72);await lcd('now');
    await seat.evaluate(()=>host({type:'quiet',value:'covered'}));
    const reads=()=>seat.evaluate(()=>events.filter(e=>e==='media').length);
    const asleep=await reads();await seat.waitForTimeout(2250);assert.equal(await reads(),asleep);
    await simulate('empty');await seat.evaluate(()=>host({type:'quiet',value:''}));
    await music('empty');assert.equal(await seat.locator('#track').textContent(),'');
    await press(-.72,0);await lcd('now');assert.equal(await count(),before+1);
    await hit('set-showmedia');await music('off');
    await simulate('playing',true);await press(0,0);await music('playing');await lcd('now');
    await hit('set-view-seat');await expectDisplay('classic','passage');await lcd('now');
    await capture(seat,'now-seat');
    await hit('set-view-window');await expectDisplay('classic','alcove');await lcd('now');
    await hit('set-showmedia');await music('off');
    assert.equal(await seat.locator('#track').textContent(),'');
    await seat.waitForSelector('#deck[data-art=false]');await press(0,-.72);await lcd('home');
    console.log('Both train players passed delayed covers, momentum, missed sessions, wake, expiry, controls and opt-in.');
    await hit('set-clock-off');
    await seat.waitForFunction(()=>document.body.dataset.inscription==='');
    await hit('set-clock-24');
    await seat.waitForFunction(()=>document.body.dataset.clock==='24'&&!!document.body.dataset.inscription);
    await hit('wide');await hit('set-play-one');await hit('set-stop-fuji');
    await Promise.all([seat,wide].map(page=>page.waitForFunction(()=>document.body.dataset.stop==='fuji')));
    if(caps.world){
      for(const key of ['reine','amalfi','picchu','milford','valley','goreme']){
        await hit('set-stop-'+key);
        await Promise.all([seat,wide].map(page=>page.waitForFunction(k=>
          document.body.dataset.stop===k&&!document.body.dataset.routeError,key)));
      }
    }
    await hit('set-play-tour');await hit('set-all-stops');
    await Promise.all([seat,wide].map(page=>page.waitForFunction(()=>document.body.dataset.stop==='teton')));
    await hit('seat');await checkFit();
    await hit('set-view-seat');await seat.waitForFunction(()=>events.includes('rail:off'));
  }
  if(caps.coach){await hit('set-view-seat');await expectDisplay('classic','passage');}
  await seat.locator('#gear').click();
  assert.equal(await seat.evaluate(()=>events.includes('preferences:seat')),true);
  await hit('apps');await hit('set-hideMissing');
  await panel.waitForSelector('#set-hideMissing[aria-pressed=true]');await hit('set-bar');
  await panel.waitForSelector('#set-bar[aria-pressed=true]');await checkFit();await capture(panel,'apps');
  for(const [width,height] of [[760,554],[940,708],[1192,838]]){
    await panel.setViewportSize({width,height});
    for(const id of ['wide','apps','seat']){await hit(id);await checkFit();}
  }
  assert.equal(await panel.title(),'Goster Home Settings');
  await hit('library');await panel.keyboard.press('ArrowDown');
  assert.equal(await panel.evaluate(()=>document.activeElement.dataset.page),'movies');
  await panel.keyboard.press('Escape');
  assert.equal(await panel.locator('#libraryList').isVisible(),false);
  assert.equal(await panel.locator('#version').innerText(),'Build 0123abcd');
  await hit('done');
  await panel.keyboard.press('Escape');
  await panel.waitForFunction(()=>events.filter(e=>e==='close').length===2);
  assert.equal(await panel.evaluate(()=>events.includes('exit')),false);
  await panel.locator('#exit').hover();
  assert.match(await panel.locator('#help').innerText(),/sign in again/);
  await hit('exit');
  await panel.waitForFunction(()=>events.filter(e=>e==='exit').length===1);
  assert.equal(await seat.evaluate(()=>events.includes('open')||events.includes('failed')),false);
  assert.equal(await wide.evaluate(()=>events.includes('failed')),false);
  assert.deepEqual(errors,[]);assert.deepEqual(other,[]);
  console.log('Panel, help, view changes, monitor isolation, clock, shelf, gear, switcher and hot reload passed.',caps.trip?'Checked route with '+(caps.world?12:6)+' previews.':'No optional route pack.');
}finally{
  await browser?.close();fixture?.close();
  await rm(folder,{recursive:true,force:true,maxRetries:3});
}
