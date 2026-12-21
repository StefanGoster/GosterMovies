import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import * as THREE from 'three';

function showroom(light=false){
  let now=17000;
  const window={GosterStoreMaterials:{body:()=>new THREE.MeshStandardMaterial()}};
  vm.runInNewContext(readFileSync(new URL('../dist/cedar-motors.js',import.meta.url),'utf8'),
    {window,performance:{now:()=>now}});
  const print=[];
  const ctx=new Proxy({
    createLinearGradient:()=>({addColorStop(){}}),fillText:s=>print.push(s)
  },{get:(target,key)=>target[key]||(()=>{})});
  const trim=window.GosterMotors.create({THREE,own:x=>x,
    texture:(w,h,paint)=>{paint(ctx,w,h);return new THREE.Texture()},
    light,reflections:{showers:{value:0}}});
  function car(name){
    const model=new THREE.Group();
    const glass=new THREE.PlaneGeometry(.4,.1).translate(.1,1.2,.5);
    const [u]=window.GosterMotors.cabins[name];
    for(let i=0;i<4;i++)glass.attributes.uv.setXY(i,u,0);
    const body=new THREE.MeshStandardMaterial();
    body.name=name==='porsche'?'window':'parts';
    model.add(new THREE.Mesh(glass,body));
    const cabin=trim.fit(model,name);
    const panel=model.getObjectByName('Dials and radio');
    const {position,uv,color}=panel.geometry.attributes;
    const station=Array.from({length:uv.count},(_,i)=>i).find(i=>uv.getX(i)===1411/2048);
    assert.ok(station!==undefined);
    assert.equal(position.count,color.count);
    for(const a of [position,uv,color])assert.ok(a.array.every(Number.isFinite),name);
    return {model,cabin,panel,station,color,uv};
  }
  return {car,trim,print,api:window.GosterMotors,tick:ms=>now+=ms};
}

test('accessory power follows the selected vehicle without dimming neighbouring radios',()=>{
  const {car,print,api}=showroom();
  assert.ok(print.includes('000 027'));
  for(const route of ['NORTH  /  06:15','SOUTH  /  08:40','NORTH  /  23:27'])assert.ok(print.includes(route));
  for(const name of Object.keys(api.cabins)){
    const first=car(name),other=car(name);
    const idle=first.color.getX(first.station);
    assert.equal(first.panel.material,other.panel.material);
    first.cabin.accessory(true);
    assert.ok(first.color.getX(first.station)>idle,name);
    assert.equal(other.color.getX(other.station),idle,name);
    first.cabin.accessory(false);
    assert.equal(first.color.getX(first.station),idle,name);
    for(const side of ['left','right']){
      const door=first.model.getObjectByName('Front door '+side);
      door.geometry.computeBoundingBox();
      const box=door.geometry.boundingBox;
      assert.ok(side==='left'?box.max.z<0:box.min.z>0,name);
      assert.ok(box.max.y-box.min.y>.44,name);
    }
  }
});

test('meter transmission switches to RX and restores 04 when the voice ends or a render is skipped',()=>{
  const {api,car,tick,trim,print}=showroom(true);
  const {panel,station,color,uv}=car('taxi');
  const dispatch=uv.getX(station),idle=color.getX(station);
  const meter=()=>panel.onBeforeRender();
  api.receive();meter();
  assert.notEqual(uv.getX(station),dispatch);
  const pulse=color.getX(station);
  tick(180);meter();assert.ok(color.getX(station)<pulse);
  tick(6500);meter();
  assert.equal(uv.getX(station),dispatch);
  assert.equal(color.getX(station),idle);
  const lamps=new THREE.Group();
  trim.plateFor(lamps,'taxi',8.72,false);
  const plates=lamps.children.filter(p=>p.name==='Washington plate');
  assert.equal(plates.length,2);
  assert.ok(plates[0].position.x*plates[1].position.x<0);
  assert.ok(print.includes('YEL 420'));
});

test('hinge islands use welded boundaries and honour either door sign',()=>{
  const {api}=showroom();
  const mesh=new THREE.BufferGeometry();
  // Separate vertex indices, one welded corner with the off-panel triangle.
  mesh.setAttribute('position',new THREE.Float32BufferAttribute([
    0,.45,-.65, .5,.45,-.65, .5,.95,-.65,
    0,.45,.65, .5,.45,.65, .5,.95,.65,
    .5,.95,.65, 1,1,.65, .65,.5,.65
  ],3));
  mesh.setIndex([0,1,2,3,4,5,6,7,8]);
  const left=api.doorIndices(mesh),right=api.doorIndices(mesh,1);
  assert.equal(left(0),true);
  assert.equal(right(0),false);
  assert.equal(right(3),false);
  assert.equal(api.doorIndices(mesh,1,-.4,1.1)(3),true);
});

test('the opening places the listener on each shot without triggering gameplay door sounds',()=>{
  const document={}, window={GosterCabin:{create:()=>({group:new THREE.Group(),update(){}})}};
  for(const name of ['cedar-river','cedar-opening'])
    vm.runInNewContext(readFileSync(new URL('../dist/'+name+'.js',import.meta.url),'utf8'),{window,document});
  const buttons={}, actions=[], cuts=[], soundEvents=[];
  const element=(tag,className)=>({className,append(){},setAttribute(){},classList:{toggle(){},add(){},remove(){}},style:{setProperty(){}}});
  const film=window.GosterOpening.build({
    THREE,scene:new THREE.Scene(),own:x=>x,texture:()=>new THREE.Texture(),element,shell:element(),
    sound:{soften(){},place:(...args)=>cuts.push(args),street:name=>soundEvents.push(name)},
    river:{ready:true,wet:1,filming(){}},
    listen:(target,type,fn)=>{if(type==='click')buttons[target.className]=fn;},
    skip:()=>actions.push('arrival'),browse:()=>actions.push('browse')
  });
  buttons['cedar-cut']();buttons['cedar-browse']();
  assert.deepEqual(actions,['arrival','browse']);
  film.start();
  const segment=[];
  for(let i=0;i<254;i++){
    const lens=film.shoot(500+i*100,16/9);
    const [x,z,yaw,cabin,quiet]=cuts.at(-1);
    assert.equal(cuts.length,i+1);
    assert.equal(x,lens.position.x);assert.equal(z,lens.position.z);
    const forward=lens.getWorldDirection(new THREE.Vector3());
    assert.equal(yaw,Math.atan2(-forward.x,-forward.z));
    assert.equal(quiet,true);
    if(segment.at(-1)!==cabin)segment.push(cabin);
  }
  assert.deepEqual(segment,[false,true,false,true,false]);
  assert.ok(!soundEvents.includes('door'));
  film.stop();
  film.start();
  for(let i=0;i<50;i++)film.shoot(30000+i*100,16/9);
  assert.equal(cuts.at(-1)[3],true);
  film.stop();
  assert.deepEqual(cuts.at(-1).slice(3),[false,true]);
});
