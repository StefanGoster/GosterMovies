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
  // A visit loads all three scripts into the same page. Keep its global
  // objects together, and create a fresh page for the next simulation.
  const page=vm.createContext(vm.constants.DONT_CONTEXTIFY);
  page.window=window;
  for(const name of ['returns','story','river']){
    const filename='cedar-'+name+'.js';
    vm.runInContext(readFileSync(new URL('../dist/'+filename,import.meta.url),'utf8'),page,{filename});
  }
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


test('a spectator at the sill delays the transfer until the landing is clear',()=>{
  for(const hz of [24,60,120]){
    const {river,at,pos}=build();
    for(let i=0;i<=17*hz;i++){
      if(i===13*hz)pos.set(-3.01,1.56,13.56);
      at(i/hz);
    }
    assert.ok(river.state.route>=14&&river.state.route<14.06,river.state.route);
    pos.set(-4.3,1.56,14.7);
    for(let i=1;i<=hz;i++)at(17+i/hz);
    assert.ok(river.blocked(-3.01,13.56));
    for(let i=hz+1;i<=4*hz;i++)at(17+i/hz);
    assert.ok(river.state.route>17.68);
  }
});

test('the driver picks up his paper once and the side lane keeps its walkers',()=>{
  const {river,poses,at}=build();
  let carrying=false;
  for(let i=0;i<=140*24;i++){
    at(i/24);
    if(poses.get(0)?.context.edition?.lift>.97)carrying=true;
    if(i===65*24)for(const p of river.customers){
      assert.ok(p.resting);
      assert.ok(poses.has(p.id),p.name);
    }
  }
  assert.ok(carrying);
  assert.ok(river.state.route>130);
  assert.equal(poses.has(0),false);
});

test('Sam blocks reaching through to the arcade phone',()=>{
  const {river,pos,at}=build();
  pos.set(-4.02,1.512,24.56);
  for(let i=0;i<=31*30;i++)at(i/30);
  const ray=new THREE.Ray(pos,new THREE.Vector3(-3.07,1.17,27.07).sub(pos).normalize());
  assert.notEqual(river.hit(ray,3.7),'phone');
});
