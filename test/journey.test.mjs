import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFile} from 'node:fs/promises';
import {runInNewContext} from 'node:vm';
import {setImmediate} from 'node:timers/promises';
import {panelAction} from '../server/wallpaper.mjs';
import {trainTime} from '../tools/wallpaper/window-controls.js';
import {leftAperture,itinerary,complete,timetable,travel} from '../tools/wallpaper/journey.js';

test('single and combined rides count only selected stops and loop inside the tunnel',()=>{
  assert.deepEqual(itinerary('../untrusted,fuji,fuji,picchu'),['fuji','picchu']);
  assert.deepEqual(itinerary(complete,false),['teton']);
  assert.deepEqual(itinerary(''),['teton']);
  assert.equal(timetable(140,['fuji']).gate,1000);
  const ride=itinerary(complete);
  assert.equal(ride.length,12);
  for(const leg of [24,72,144,288]){
    for(let index=0;index<ride.length;index++){
      const pivot=leg*(index+1)-4;
      const left=timetable(pivot-1/120,ride,leg),right=timetable(pivot,ride,leg);
      assert.equal(left.key,ride[index]);
      assert.equal(left.next,right.key);
      assert.ok(left.gate<0&&Math.abs(left.gate)<.01);
      assert.equal(right.gate,0);
    }
    assert.equal(timetable(ride.length*leg,ride,leg).key,'teton');
  }
});

function fixture(route,get=async key=>({key}),dwell='144',stage){
  const prefs={route,dwell},freed=[],requests=[],warm=[];
  const view=travel({get:key=>{requests.push(key);return get(key);},wake:()=>{},
    initial:prefs,stage,release:t=>freed.push(t.key),available:true});
  const read=t=>view.sample(t,prefs,{initTexture:t=>warm.push(t.key)});
  return {prefs,view,read,requests,freed,warm};
}
test('only the current and upcoming textures are kept, pause is idempotent and early upload happens once',async()=>{
  const {view,read,requests,freed,warm,prefs}=fixture('giza,fuji,amalfi');
  await view.ready;
  assert.equal(read(1).key,'giza');
  assert.equal(read(111).key,'giza');
  await setImmediate();
  assert.deepEqual(requests,['giza']);
  assert.equal(read(112).key,'giza');
  await setImmediate();
  assert.deepEqual(requests,['giza','fuji']);
  assert.equal(read(129).key,'giza');
  await setImmediate();
  for(let i=0;i<12;i++)read(129);
  assert.deepEqual(requests,['giza','fuji']);assert.deepEqual(warm,['fuji']);
  assert.equal(read(140).key,'fuji');assert.deepEqual(freed,['giza']);
  prefs.route='picchu';
  assert.equal(read(153).key,'fuji');
  await setImmediate();
  assert.equal(read(153).key,'picchu');assert.equal(read(154).gate,1000);
  view.dispose();
  assert.deepEqual(freed,['giza','fuji','picchu']);
});
test('quick tour centres the local landmarks and a rate change stays at this stop',async()=>{
  const {view,prefs,read}=fixture(complete,undefined,'24');
  await view.ready;
  read(0);
  for(const [i,stop] of itinerary(complete).entries()){
    const here=read(i*24+5);
    assert.equal(here.key,stop);
    assert.equal(here.local,i===0?77:5);
    await setImmediate();read(i*24+20);
  }
  assert.equal(read(288).local,72);
  read(294);await setImmediate();read(308);assert.equal(read(310).key,'fuji');
  prefs.dwell='288';
  assert.equal(read(311).key,'fuji');
  assert.equal(read(313).local,1);
  view.dispose();
});
test('missing or late textures do not cover a working view or switch outside the tunnel',async()=>{
  for(const fail of [true,false]){
    let resolve;
    const {view,read,freed}=fixture('teton,fuji,giza',key=>key!=='fuji'?{key}:fail?
      Promise.reject(Error('missing')):new Promise(ok=>{resolve=ok;}));
    await view.ready;
    read(129);await setImmediate();read(140);
    if(!fail)resolve({key:'fuji'});
    await setImmediate();
    const later=read(141);
    assert.equal(later.unavailable,true);assert.equal(later.key,'teton');
    if(!fail)assert.deepEqual(freed,['fuji']);
    assert.equal(read(274).key,'teton');await setImmediate();
    assert.equal(read(284).key,'giza');
    view.dispose();
  }
});
test('partial uploads never reach the window and release on completion, cancellation and transfer failure',async()=>{
  for(const mode of ['finish','cancel','fallback','leave']){
    let count=0;
    const stage=()=>({buffer:{key:'buffer'},advance(){
      if(mode==='fallback')throw Error('lost upload');
      return ++count===3;
    }});
    const {view,read,freed,prefs,warm}=fixture('teton,fuji',undefined,'144',stage);
    await view.ready;
    read(115);await setImmediate();
    assert.equal(read(116).range,undefined);
    if(mode==='leave'){
      view.dispose();assert.deepEqual(freed,['buffer','fuji']);continue;
    }
    if(mode==='cancel')prefs.route='fuji';
    else{read(117);read(118);}
    const active=read(140);
    assert.equal(active.range.key,mode==='finish'?'buffer':'fuji');
    assert.deepEqual(warm,mode==='fallback'?['fuji']:[]);
    view.dispose();
    assert.deepEqual(freed.sort(),['buffer','fuji']);
  }
});
test('an image arriving after the user leaves the train is released immediately',async()=>{
  let finish;
  const {view,read,freed}=fixture('teton,picchu',key=>new Promise(ok=>{finish=()=>ok({key});}));
  await view.ready;read(130);await setImmediate();view.dispose();finish();await setImmediate();
  assert.deepEqual(freed,['picchu']);
});
test('the preference editor keeps portrait, wide and existing profiles separate',async()=>{
  const src=await readFile(new URL('../tools/wallpaper/home-config.js',import.meta.url),'utf8');
  const state=new Map(),window={gosterWorld:true};
  runInNewContext(src,{window,localStorage:{getItem:key=>state.get(key),setItem:(key,v)=>state.set(key,v)}});
  const cfg=window.gosterOptions;
  state.set(cfg.key(true),JSON.stringify({speed:'60',showmedia:true,room:'north',layout:'vinyl'}));
  assert.equal(cfg.read(false).route,complete);
  cfg.save(false,{route:'giza,giza,fuji',dwell:'72',wires:false,speed:'120'});
  assert.equal(cfg.read(false).route,'giza,fuji');
  const p=cfg.save(true,{font:'__proto__',dwell:'0',layout:'deck'});
  assert.equal(p.showmedia,true);assert.equal(p.room,'north');assert.equal(p.dwell,'144');
  assert.equal(p.font,'Segoe Display');assert.equal(p.speed,'60');
  assert.equal(cfg.read(false).speed,'120');
  assert.equal(cfg.read(false).wires,false);
});
test('Settings can only operate known add-ons and switch a display back to local',async()=>{
  const seen=[],state={wide:'secret',stars:['secret'],seat:'local'};
  const prefs=async data=>{seen.push(data);return {all:null,dock:true,bar:false};};
  const gallery={snapshot:()=>({i:1,state}),action:async(i,d)=>{seen.push({i,...d});return {...state,wide:'local'};}};
  const send=d=>panelAction(d,prefs,gallery);
  assert.deepEqual(await send({op:'options'}),{wide:false,seat:true,dock:true,bar:false,all:null,hideMissing:false});
  assert.deepEqual(await send({op:'background',side:'wide'}),{side:'wide',local:true});
  assert.deepEqual(seen.at(-1),{i:1,op:'background',side:'wide',id:'local'});
  for(const bad of [null,{op:'open'},{op:'options',url:'extra'},{op:'change',name:'bar',value:1},
    {op:'change',name:'other',value:true},{op:'background',side:'wide',id:'external'}])await assert.rejects(send(bad));
  assert.equal(seen.length,2);
});

test('the two windows share local travel after a pause or a late join',async()=>{
  const wide=fixture('teton,fuji,picchu'),small=fixture('teton,fuji,picchu');
  await Promise.all([wide.view.ready,small.view.ready]);
  const read=(f,t,pos)=>f.view.sample(t,f.prefs,{initTexture(){}},pos);
  read(wide,0,0);
  read(wide,18,135);await setImmediate();
  read(wide,25,142);
  read(small,27,144);await setImmediate();
  for(const elapsed of [27,32,44]){
    const a=read(wide,elapsed,elapsed+117),b=read(small,elapsed,elapsed+117);
    assert.equal(a.key,'fuji');assert.equal(a.key,b.key);
    assert.equal(a.gate,b.gate);assert.equal(a.local,b.local);
  }
  wide.view.dispose();small.view.dispose();
});

test('a ticket keeps the departing relief and every landmark on the uncut path, including a late join',async()=>{
  for(const length of [24,72,144,288]){
    const prefs={route:'fuji,amalfi',dwell:String(length)};
    const wide=fixture(prefs.route,undefined,prefs.dwell);
    const seat=fixture(prefs.route,undefined,prefs.dwell);
    await Promise.all([wide.view.ready,seat.view.ready]);
    let publish;
    const clock=trainTime({rail(){},on(name,fn){publish=fn;}},()=>{},false);
    const t=length*.25,skip=length-8-t,renderer={initTexture(){}};
    const natural=wide.view.sample(t,prefs,renderer,t);
    for(const elapsed of [0,1/120,1/60,.58,1.99,3.88]){
      const time=t+elapsed;
      publish({time,shift:skip,active:false,skip,skippedAt:t,sent:Date.now()});
      const stamp=clock.sample({time,still:false},prefs);
      const a=wide.view.sample(time,prefs,renderer,stamp.position,stamp.approach);
      const b=seat.view.sample(time,prefs,renderer,stamp.position,stamp.approach);
      assert.ok(Math.abs(a.ride-natural.ride-elapsed/length)<1e-9);
      assert.ok(Math.abs(a.local-natural.local-elapsed)<1e-9);
      assert.ok(Math.abs(a.gate+4-elapsed)<1e-9);
      assert.equal(a.local,b.local);assert.equal(a.ride,b.ride);
      await setImmediate();
    }
    const under=wide.view.sample(t+4,prefs,renderer,t+4+skip,skip);
    assert.equal(under.key,'amalfi');assert.equal(under.gate,0);
    assert.equal(under.local,140);assert.equal(under.ride,-.5);
    wide.view.dispose();seat.view.dispose();clock.dispose();
  }
});

test('a ticket jump never leaks into a new itinerary even without clock acknowledgments',()=>{
  const commands=[],link={on(){},rail:s=>commands.push(s)},ride=trainTime(link,()=>{},true);
  const settings={route:'teton,fuji',dwell:'144'};
  const sample=time=>ride.sample({time,still:false},settings);
  assert.equal(sample(11).time,11);ride.toggle();
  assert.equal(sample(13).time,11.64);
  assert.equal(ride.advance({left:120,gate:24}),true);
  assert.equal(sample(14).position,128.64);assert.equal(sample(14).approach,116);
  settings.route='fuji,giza';
  assert.equal(sample(15).position,0);assert.equal(sample(17).position,2);assert.equal(sample(17).approach,0);
  ride.dispose();
  assert.deepEqual(commands,['on','pace','next,116000','off']);
});

test('an off-axis portrait frustum adjoins the main glass across DPI and height changes',()=>{
  for(const [relativeHeight,offsetTop] of [[1.333,.042],[.911,-.13],[3.2,1],[0,-1]]){
    const [span,x,height,top]=leftAperture({relativeHeight,offsetTop},9/16);
    assert.equal(x+span,0);
    assert.ok(span>=.245&&span<=.51);
    const horizon=(.369-top)/height;
    assert.ok(horizon>.224&&horizon<.322);
    // Estimating a ray to the right edge must give the same angle as
    // the main view at its left edge for the same physical height.
    const ray=(u,v)=>[(2*(u*span+x)-1)*.843091,((1-v)*height+top)*.948478];
    assert.equal(ray(1,1-horizon)[0],-.843091);
    assert.ok(Math.abs(ray(1,1-horizon)[1]-.369*.948478)<1e-6);
  }
});
