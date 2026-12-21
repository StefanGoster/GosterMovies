import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import * as THREE from 'three';

const window={};
for(const file of ['cases','props'])vm.runInNewContext(
  readFileSync(new URL('../dist/store-'+file+'.js',import.meta.url),'utf8'),{window});
const own=x=>x,texture=()=>new THREE.Texture(),aged=color=>new THREE.MeshStandardMaterial({color});

test('receipt emerges from the cutter and both the printer and application sit on the laminate',()=>{
  const scene=new THREE.Scene();
  window.GosterStoreCases.desk({THREE,scene,own,texture,aged});
  scene.updateMatrixWorld();
  const printer=scene.getObjectByName('Counter receipt printer');
  const form=scene.getObjectByName('Membership application');
  for(const obj of [printer,form]){
    const bounds=new THREE.Box3().setFromObject(obj,true);
    assert.ok(Math.abs(bounds.min.y-1.183)<1e-5);
  }
  const strip=printer.children.find(o=>o.material?.map&&o.material.side===THREE.DoubleSide);
  strip.geometry.computeBoundingBox();
  const {min,max}=strip.geometry.boundingBox;
  assert.ok(Math.abs(min.y)<1e-6&&max.y>.13&&min.z<-.077);
  assert.ok(strip.position.y>=.116&&strip.position.y<.12&&Math.abs(strip.position.z-.061)<.003);
});

test('popcorn stand has a cut profile and a fluted back even with all images removed',()=>{
  const scene=new THREE.Scene(),box=()=>{},sheet=()=>{},paint={dice:()=>()=>0};
  window.GosterStoreProps.display({THREE,scene,own,texture,paint,box,sheet});
  scene.updateMatrixWorld();
  const frame=scene.getObjectByName('Friday night end display');
  const board=frame.children.find(o=>o.geometry.type==='ExtrudeGeometry');
  const ray=new THREE.Raycaster();
  function depth(x,y){
    const origin=frame.localToWorld(new THREE.Vector3(x,y,.1));
    const direction=new THREE.Vector3(0,0,-1).applyQuaternion(frame.quaternion);
    ray.set(origin,direction);
    return ray.intersectObject(board).length;
  }
  assert.ok(depth(.31,.13)&&depth(.48,1.32)&&depth(.01,1.67));
  assert.equal(depth(.41,.13)+depth(.49,1.67),0);
  assert.equal(frame.children.filter(o=>o.geometry.type==='ExtrudeGeometry').length,3);
});
