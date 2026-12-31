import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import * as THREE from 'three';

// Load our three local scene scripts once in the same JS environment as
// Three.js. Each visit calls them with its own simulated browser window,
// so poses, clocks and the in-memory save never leak to another visit.
const scripts=['returns','story','river'].map(name=>{
  const filename='cedar-'+name+'.js';
  const script=readFileSync(new URL('../dist/'+filename,import.meta.url),'utf8');
  return vm.compileFunction(script,['window'],{filename});
});
export function loadStreet(window){
  for(const install of scripts)install(window);
}

export function buildVisit() {
  const poses=new Map(),window={GosterPeople:{create:()=>({
    begin(){poses.clear();},end(){},
    person(id,x,y,z,heading,distance,pace,rain,scale,time,drive,door,browse,context){
      poses.set(id,{x,y,z,heading,pace,drive,door,context});return true;
    }
  })}};
  loadStreet(window);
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
