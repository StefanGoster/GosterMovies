import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import * as THREE from 'three';

function build() {
  const poses=new Map(),window={GosterPeople:{create:()=>({
    begin(){poses.clear();},end(){},
    person(id,x,y,z,heading,distance,pace,rain,scale,time,drive,door,browse,context){
      poses.set(id,{x,y,z,heading,pace,drive,door,context});return true;
    }
  })}};
  for(const name of ['returns','story','river'])
    vm.runInNewContext(readFileSync(new URL('../dist/cedar-'+name+'.js',import.meta.url),'utf8'),{window});
  const scene=new THREE.Scene();
  scene.fog=new THREE.FogExp2(0,.01);

  const river=window.GosterCedarRiver.create({scene,THREE,own:x=>x,
    texture:()=>new THREE.Texture(),
    sun:{value:1},light:false,air:{color:new THREE.Color()},warm:{color:new THREE.Color()},
    shapes:{wagon:[]},halo:{},spill:{},pool:{},showers:{},traffic:{value:new THREE.Vector4()},
    cars:[],finishes:[],shiny:[],duskLight:{},ground:-.108});
  river.dress(new THREE.Group(),new THREE.PerspectiveCamera());
  const pos=new THREE.Vector3(3,1.6,5);
  const at=t=>river.update(t*1000,pos,false,null);
  return {river,pos,at,poses,doorPose:window.GosterCedarRiver.doorPose};
}


test('a blocked spawn waypoint retires and the next customer can leave',()=>{
  for(const hz of [30,60,120]){
    const {river,pos,at}=build();
    for(let i=0;i<=65*hz;i++){
      const t=i/hz;
      if(t>=15&&t<25)pos.set(-17.14,1.6,25.81);else pos.set(3,1.6,5);
      at(t);
    }
    for(const n of river.customers) assert.ok(n.next>65,n.name+' stuck at '+n.goal);
  }
});

test('Sam acknowledges from the far edge of his interaction radius',()=>{
  const {river,poses,pos,at}=build();
  pos.set(-3.3,1.62,22.86);
  for(let i=0;i<=30*30;i++)at(i/30);
  const sam=river.customers[2];
  assert.equal(river.hit(new THREE.Ray(pos,new THREE.Vector3(sam.x,1.55,sam.z).sub(pos).normalize()),3.7),'runner');
  river.act('runner',false,null);
  for(let i=1;i<=198;i++){
    at(30+i/30);
    assert.ok(poses.get(3).context.talking);
  }
});

test('waiting driver sets the raised foot down and walks away after the obstruction',()=>{
  const {pos,poses,at,river}=build();
  pos.set(-4.52,1.60,9.6);
  for(let i=0;i<=32*30;i++)at(i/30);
  const stopped=river.state.route;
  assert.ok(stopped>20&&stopped<23);
  assert.equal(poses.get(0).pace,0);
  pos.set(4,1.6,5);
  for(let i=1;i<=15;i++)at(32+i/30);
  assert.ok(river.state.route>stopped+.44);
});

test('the latch is still closed before the hand arrives on the return',()=>{
  const {doorPose,river,at,poses}=build();
  for(const t of [41,41.4,41.53,42.24,42.98,43.72]){
    river.filming(t,false);at(t);
    const {door}=poses.get(0);
    if(t<41.54||t>=43.72)assert.ok(Math.abs(doorPose(door))<1e-8);
    else assert.ok(Math.abs(doorPose(door)+.817)<1e-6);
  }
});

test('crossing at speed causes early braking with no single-frame position hold',()=>{
  const {river,pos,at}=build();
  let previous,sawBrake=false;
  for(let i=0;i<=60*8;i++){
    const t=i/60;
    pos.set(40,1.6,18.5-Math.min(7,Math.max(0,t-4)*3.68));at(t);
    const {car}=river.state;
    if(car.braking&&t<4.35)sawBrake=true;
    if(previous)assert.ok((previous.speed-car.speed)*60<10);
    if(Math.abs(pos.z-car.z)<1.15)assert.ok(car.x-pos.x>2.61);
    previous=car;
  }
  assert.ok(sawBrake&&previous.x<34);
});

test('stop lights follow deceleration on the way in and out',()=>{
  const {river,at}=build();
  for(let i=0;i<=1020;i++){
    at(i/20);
    if([144,280,990].includes(i))assert.ok(river.state.car.braking);
    if([30,400,1019].includes(i))assert.ok(!river.state.car.braking);
  }
});
