import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import * as THREE from 'three';

// Compile only the local scene scripts, once per test process in the same
// JS environment as Three.js. A visit gets fresh browser globals and a
// fresh run of each script, including its poses and in-memory save.
const scripts=new Map();
export function loadScene(window,names,{document,performance}={}){
  for(const name of names){
    if(!/^[a-z-]+$/.test(name))throw new Error('Invalid scene name');
    let install=scripts.get(name);
    if(!install){
      const filename='cedar-'+name+'.js';
      const source=readFileSync(new URL('../dist/'+filename,import.meta.url),'utf8');
      install=vm.compileFunction(source,['window','document','performance'],{filename});
      scripts.set(name,install);
    }
    install(window,document,performance);
  }
}
export function loadStreet(window){
  loadScene(window,['returns','story','river']);
}

// The cast paints thousands of individual hairs on each texture. Give
// each canvas stable methods, as in a browser. A misspelled method should
// also fail the test instead of being silently supplied by a catch-all.
export function castDocument(){
  return {createElement(tag){
    if(tag!=='canvas')throw new Error('Unexpected element '+tag);
    const ctx={
      save(){},restore(){},translate(){},scale(){},setLineDash(){},
      clearRect(){},fillRect(){},strokeRect(){},beginPath(){},arc(){},
      moveTo(){},lineTo(){},quadraticCurveTo(){},bezierCurveTo(){},
      fill(){},stroke(){},fillText(){},measureText(){return {width:30};}
    };
    return {getContext:kind=>kind==='2d'?ctx:null};
  }};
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
