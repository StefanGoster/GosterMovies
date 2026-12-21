import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import vm from 'node:vm';

const window={GosterStoreStock:createRequire(import.meta.url)('../dist/store-stock.js')};
for(const f of ['river','story']) vm.runInNewContext(readFileSync(new URL('../dist/cedar-'+f+'.js',import.meta.url),'utf8'),{window});
const {weather,journey,bounds}=window.GosterCedarRiver;

test('the late call starts at ten and ends at six independently of retail hours',()=>{
  const {phoneHours}=window.GosterCedarRiver;
  for(const h of [6,6.5,12,21.5,21+59/60])assert.equal(phoneHours(h),false);
  for(const h of [22,23.5,0,5+59/60,24.5])assert.equal(phoneHours(h),true);
});
test('daylight, rain and the quiet hours wrap without a midnight flash',()=>{
  const noon=weather(12), night=weather(23.5);
  assert.ok(noon.open && !night.open && noon.day>night.day && night.wet>noon.wet);
  for (let k=0;k<24*60;k++) {
    const a=weather(k/60),b=weather(((k+1)%1440)/60);
    for (const key of ['day','rim','wet']) {
      assert.ok(a[key]>=0&&a[key]<=1);
      assert.ok(Math.abs(a[key]-b[key])<.02);
    }
  }
});
test('Volvo travels continuously, rests, reverses, then pulls forward without pivoting',()=>{
  let prev=journey(0),back=0;
  for(let k=1;k<64*60;k++) {
    const p=journey(k/60);
    const dx=p.x-prev.x,dz=p.z-prev.z, ds=Math.hypot(dx,dz);
    assert.ok(ds<.18,'one frame at 60 Hz');
    assert.ok(Math.abs(p.yaw-prev.yaw)<.022,'steering follows the bend');
    if (ds>.00001) {
      const facing=(dx*Math.cos(p.yaw)-dz*Math.sin(p.yaw))/ds;
      assert.ok((p.reverse?-facing:facing)>.997,'velocity follows the car at '+k);
    }
    if (p.reverse) back+=ds;
    if (p.parked && prev.parked) assert.equal(ds,0);
    prev=p;
  }
  assert.ok(back>6 && back<7);
  assert.equal(journey(64),null);
});
test('the bend hides both ends of the drive, with separate lanes and clear shoulders',()=>{
  const {road}=window.GosterCedarRiver;
  for(let i=0;i<64*60;i++){
    const t=i/60,p=journey(t);
    if(p.x<35)continue;
    const offset=road.offset(p.x,p.z);
    assert.ok(Math.abs(offset-(t<14?-1.61:1.61))<.001);
    for(const along of [-2.5,2.5])for(const side of [-1.01,1.01]){
      const x=p.x+Math.cos(p.yaw)*along+Math.sin(p.yaw)*side;
      const z=p.z-Math.sin(p.yaw)*along+Math.cos(p.yaw)*side;
      assert.ok(Math.abs(road.offset(x,z))<3.27,'curb clearance at '+t);
    }
  }
  for(const t of [0,63.99]){
    const p=journey(t);
    assert.ok(p.z>road.middle+road.radius+3);
  }
  assert.ok(journey(1.42).steer>0 && journey(62).steer<0);
});
test('crossing landings slope to street level clear of the hydrant',()=>{
  const {crossing}=window.GosterCedarRiver;
  for(const x of [3.65,4.43,5.18]){
    for(let i=0;i<=100;i++){
      const u=i/100;
      for(const [z,y] of [[9.96-.92*u,-.101+.097*u],[24.65+1.33*u,-.101+.205*u]]){
        assert.ok(bounds(x,z));
        assert.ok(Math.abs(crossing(x,z)-y)<.001);
      }
    }
  }
  assert.equal(bounds(6.04,9.62),false);
  assert.equal(crossing(4.4,15.5),null);
});
test('props are solid and each shop has a clear approach',()=>{
  for (const p of [[-11.4,18.6],[-8.18,10.51],[15.2,14.47],[-3.3,26.7],[5.32,26.4],[17.89,15.7]]) assert.equal(bounds(...p),false);
  for (const p of [[6.6,16.28],[0,8.65],[4.05,16.75],[-3.3,25.95],[5.32,25.7],[-6.34,25.95],[11.25,23.98+1.92],[17.95,26.1]]) assert.equal(bounds(...p),true);
});
test('the return prompt follows the front and end chutes and rejects the back of the counter',()=>{
  const look=(x,y,z,a,b,c,reach=2.6)=>{
    const len=Math.hypot(a-x,b-y,c-z);
    return window.GosterCedarRiver.returnFace({origin:{x,y,z},direction:{
      x:(a-x)/len,y:(b-y)/len,z:(c-z)/len
    }},reach);
  };
  for(const y of [.74,.94]){
    assert.equal(look(3.51,1.62,5.99,3.55,y,4.87),'front');
    assert.equal(look(3.51,1.62,2.97,3.55,y,4.87),'');
  }
  for(const y of [.68,.87]){
    assert.equal(look(1.9,1.6,4.42,2.935,y,4.39),'side');
    assert.equal(look(4.8,1.62,4.42,2.935,y,4.39),'');
  }
  assert.equal(look(3.6,1.62,6.1,3.55,.74,4.87,1.4),'');
  assert.equal(look(2.1,1.62,5.41,3.99,.74,4.87),'');
  assert.equal(look(2.1,1.62,5.41,2.935,.68,3.96),'');
});

test('walk both service lanes, the crosswalk and three wash bays without going through walls',()=>{
  const check=(x,z)=>assert.ok(bounds(x,z),'unexpected obstruction at '+x+', '+z);
  for(let z=10.3;z<24.6;z+=.05)check(4.25,z);
  for(let x=-17.88;x<24.5;x+=.1)check(x,47.5);
  for(let z=25;z<47.5;z+=.1){
    check(-17.88,z);
    // Pass between the Civic and the building, then go round the power pole.
    check(22.97+Math.min(1,Math.max(0,z-42)),z);
  }
  for(let x=-14;x<27.8;x+=.1)check(x,-12.25);
  for(let z=-12;z<8.44;z+=.1)check(-11.9,z);
  // Bay 03's car and operator are checked by the live scene, so the
  // architectural floor plan stays walkable before either model loads.
  for(const x of [13,18,23]){
    for(let z=-11;z> -23.84;z-=.05)check(x,z);
    assert.equal(bounds(x,-24.16),false);
    for(const side of [-1,1]){
      check(x+1.91*side,-20.51);
      assert.equal(bounds(x+2.17*side,-20.51),false);
      assert.equal(bounds(x+1.89*side,-18.43),false);
    }
  }
  for(const [x,z] of [[23,46.22],[15.5,-19.2],[20.5,-18.3],[2.8,46],[-6,23],[8.72,23],[15.22,23],[25.84,28],[1,-2],[4,44.9]])assert.equal(bounds(x,z),false);
});
test('the same last decision reads differently after different journeys, and every recommendation is stocked',()=>{
  const paths={reach:['car','phone'],watch:['press','car','phone'],stay:['rider','car','phone']};
  const films=new Set();
  for(const [trace,stops] of Object.entries(paths)) for (const ending of ['warn','send','stay','leave']) {
    const run=window.GosterCedarStory.visit();
    stops.forEach(run.notice);
    assert.equal(run.remember(),trace);
    assert.ok(Number.isFinite(run.decide(ending)));
    run.decide('other');
    const draft=run.receipt(false);
    assert.equal(run.read,false);
    assert.ok(draft.film?.imdbId,draft.title);
    assert.ok(draft.film.year<=1999);
    assert.equal(run.receipt().line,draft.line);
    assert.equal(run.read,true);
    films.add(draft.film.title);
  }
  assert.equal(films.size,12);
});

test('wagon yields before contact, holds its wheels and accelerates away in both directions',()=>{
  const {instruments,approachRate}=window.GosterCedarRiver;
  for(const [start,sign] of [[3.44,-1],[56,1]])for(const hz of [12,30,60,120]){
    let t=start, rate=1;
    const stopX=journey(t+1.33).x;
    const stop=p=>sign*(p.x-stopX)>=0;
    for(let i=0;i<hz*4;i++){
      const next=approachRate(t,rate,1/hz,stop);
      assert.ok(next>=0&&next<=1&&Math.abs(rate-next)<1/hz);
      t+=(rate+next)*.5/hz;
      rate=next;
      assert.ok(!stop(journey(t)));
    }
    assert.equal(rate,0);
    for(let i=0;i<hz*3;i++){
      const next=approachRate(t,rate,1/hz,()=>false);
      assert.ok(next>=rate && next-rate<.55/hz);
      t+=next/hz; rate=next;
    }
    assert.equal(rate,1);
  }
  assert.equal(instruments(20),0);
  assert.ok(Math.abs(instruments(4)-10.35)<.05);
  assert.ok(instruments(12)<instruments(10));
});
