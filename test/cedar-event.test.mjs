import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import * as THREE from 'three';

function build(saved) {
  const window={localStorage:{getItem:()=>saved||null}};
  for(const name of ['returns','story','river'])
    vm.runInNewContext(readFileSync(new URL('../dist/cedar-'+name+'.js',import.meta.url),'utf8'),{window});
  const scene=new THREE.Scene();
  scene.fog=new THREE.FogExp2(0,.01);
  const words=[];
  const brush={fillRect(){},fillText(line){words.push(line);},save(){},restore(){}};
  const river=window.GosterCedarRiver.create({scene,THREE,own:x=>x,
    texture:()=>new THREE.Texture({getContext:()=>brush,width:896,height:504}),
    sun:{value:1},light:false,air:{color:new THREE.Color()},warm:{color:new THREE.Color()},
    shapes:{wagon:[]},halo:{},spill:{},pool:{},showers:{},traffic:{value:new THREE.Vector4()},
    cars:[],finishes:[],shiny:[],duskLight:{},ground:-.108});
  const step=ms=>river.update(ms,new THREE.Vector3(4,1.52,16),true,null);
  return {river,step,scene,words};
}

test('the directory follows the actual phone hours, print pickup and return to Gost',()=>{
  const {river}=build();
  const read=id=>river.act(id,true,null)[1];
  assert.match(read('tower'),/10 pm and 6 am/);
  read('car');river.wait(true);read('phone');
  assert.match(read('tower'),/Pickup any hour/);
  river.wait(true);river.wait(true);
  assert.equal(river.hour,12);
  read('photo');
  assert.match(read('tower'),/Show Gost/);
});

test('the lid clue has a reachable answer on the running projector at both screenings',()=>{
  for(const c of ['0000000000','00000000000','00000000011']){
    const {river,step,scene,words}=build(JSON.stringify({v:1,ending:'send',previous:'',c,open:false,night:{ending:'send',trace:'watch'}}));
    step(0);
    const box=scene.getObjectByName('Projector case').getWorldPosition(new THREE.Vector3());
    const eye=new THREE.Vector3(22.72,1.52,14.86);
    assert.equal(river.atScreen(eye.x,eye.z),false);
    const ray=new THREE.Ray(eye,box.sub(eye).normalize());
    assert.equal(river.hit(ray,1.65),'projector');
    assert.equal(river.hit(ray,.5),'');
    const knock=()=>river.act('projector',true,null);
    if(c.length===10){
      assert.match(knock()[1],/Wait for the reels/);
      continue;
    }
    assert.equal(knock()[0],'One knock');
    for(let i=1;i<=90;i++)step(i*100);
    assert.equal(knock()[0],'One knock');
    step(9600);
    assert.match(knock()[0],/Two knocks/);
    step(9700);
    assert.ok(words.some(line=>line.includes('made it home')));
    assert.equal(river.trail.completed,11);
  }
});

test('reduced motion still advances schedules, including after a manual wait',()=>{
  const {river,step}=build();
  step(0);
  for(let i=0;i<3;i++)river.wait(true);
  assert.equal(river.hour,12);
  const start=river.hour;
  for(let i=1;i<=40;i++)step(i*100);
  assert.ok(river.hour>start);
  assert.ok(river.state.seconds>3.99);
  assert.ok(river.customers[1].next<0);
});

test('the choice at the papers changes the screening in the world and reserves only its footprint',()=>{
  for (const c of ['000000000','00000000000','00000000011']) {
    const {river,step,scene}=build(JSON.stringify({v:1,ending:'send',previous:'',c,open:false,night:{ending:'send',trace:'watch'}}));
    step(0);
    const rig=scene.getObjectByName('Side B • detour screening');
    assert.equal(!!rig,c.length>9);
    assert.equal(river.atScreen(22.4,10.75),!!rig);
    assert.equal(river.atScreen(22.4,16),false);
    if(rig){
      assert.equal(river.screening.invited,c[9]==='1');
      assert.equal(river.screening.operator,c[10]==='1'?'player':'kit');
      assert.equal(river.atScreen(22.4,12.42),!river.screening.invited);
      assert.equal(river.atScreen(22.72,13.88),true);
    }
  }
});
