import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import * as T from 'three';
import {deskDefaults} from '../tools/wallpaper/table-motion.js';

// Load the exact browser module with the development copy of Three.
async function moduleAt(name){
  const src=await readFile(new URL('../tools/wallpaper/'+name+'.js',import.meta.url),'utf8');
  const linked=src.replace('./vendor/three.module.js',import.meta.resolve('three'));
  return import('data:text/javascript;base64,'+Buffer.from(linked).toString('base64'));
}
test('Couch seats the camera lower, makes Hero readable, and returns to the same lens and viewport',async()=>{
  const {seating}=await moduleAt('seating');
  const camera=new T.PerspectiveCamera(360/Math.PI*Math.atan(36*9/32/21.35),16/9,.02,4);
  camera.position.set(.031,1.284,1.111);camera.lookAt(.071,1.146,0);camera.updateMatrixWorld();
  let count=0,time=0;
  const desk={sync(){count++;},layout:deskDefaults()};
  const view=seating(camera,desk);
  const head=new T.Vector3(.49,1.028,.348),foot=new T.Vector3(.49,.877,.348);
  const pixels=()=>Math.abs(head.clone().project(camera).y-foot.clone().project(camera).y)*540;
  const size=pixels(),start=camera.matrixWorld.clone();
  const step=(active,n=1)=>{while(n--)view.update(active,head,false,time+=1000/120);};
  step(false);step(true,180);
  assert.equal(view.close,1);assert.ok(camera.position.y<1.1);
  assert.ok(pixels()>size*1.85);assert.ok(count<31);
  let v=new T.Vector4(3,2,3840,2160);
  const original=v.clone();
  const renderer={getViewport:r=>r.copy(v),setViewport:r=>v.copy(r),render(){throw Error('frame interrupted');}};
  assert.throws(()=>view.landscape(renderer,{},camera),/frame interrupted/);
  assert.ok(v.equals(original));
  const eye=camera.position.clone();
  desk.dragging='camera';head.x=-.194;step(true,60);
  assert.ok(camera.position.equals(eye));
  desk.dragging='';step(true,240);
  assert.ok(Math.abs(head.clone().project(camera).x)<.41);
  head.x=.49;step(false,120);assert.equal(view.close,0);
  assert.ok(camera.matrixWorld.equals(start));assert.ok(Math.abs(size-pixels())<10);
});
test('wax moves, loops without a seam, and settings release its light and silhouette together',async()=>{
  const {lamp}=await moduleAt('hearth');
  const room={hearth:{value:new T.Vector4()},value:new T.Vector4(0,0,0,1)};
  const phase={value:0},scene=new T.Scene(),parts=[];
  const add=(base,g,m)=>{const item=new T.Mesh(g,m);parts.push(item);base.add(item);return item;};
  const lampSet=lamp(scene,add,room,phase);
  const d=deskDefaults();
  function wax(t){
    phase.value=t;lampSet.update(true,d);
    return parts.find(p=>p.renderOrder===4).material.uniforms.motion.value.map(x=>x.clone());
  }
  const a=wax(0),b=wax(.43),c=wax(2*Math.PI);
  const night=room.hearth.value.w;
  assert.ok(a.some((v,i)=>Math.abs(v.y-b[i].y)>.039));
  assert.ok(a.every((v,i)=>v.clone().sub(c[i]).length()<.000001));
  room.value.x=1;wax(0);assert.ok(room.hearth.value.w<night*.6);
  const corner=lampSet.root.position.clone();
  d.ticket={x:corner.x+.09,z:corner.z+.03};wax(0);
  assert.ok(corner.distanceTo(lampSet.root.position)>.3);
  lampSet.update(false,d);assert.ok(!lampSet.root.visible);assert.equal(room.hearth.value.w,0);
  for(const p of parts){p.material.dispose();p.geometry.dispose();}
});
