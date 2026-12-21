import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import * as THREE from 'three';

const window={};
for(const file of ['cases','props'])vm.runInNewContext(
  readFileSync(new URL('../dist/store-'+file+'.js',import.meta.url),'utf8'),{window});
const own=x=>x,texture=()=>new THREE.Texture(),aged=color=>new THREE.MeshStandardMaterial({color});

test('the stationery rests on one mat and every writing point seats inside the rolled lip',()=>{
  const scene=new THREE.Scene();
  const set=window.GosterStoreProps.stationery({THREE,scene,own,texture});
  scene.updateMatrixWorld();
  const bounds=name=>new THREE.Box3().setFromObject(scene.getObjectByName(name),true);
  const pad=bounds('Writing mat'),cup=bounds('Pencil cup');
  assert.ok(Math.abs(pad.min.y-1.183)<1e-6&&Math.abs(pad.max.y-cup.min.y)<1e-6);
  const prev=[];
  for(const name of ['HB pencil','No. 2 pencil','Ballpoint']){
    const pen=scene.getObjectByName(name);
    const radius=name==='Ballpoint'?.0046:.004;
    let max=0;
    pen.traverse(part=>{
      if(!part.isMesh)return;
      const vertices=part.geometry.attributes.position;
      for(let j=0;j<vertices.count;j++){
        const p=set.worldToLocal(part.localToWorld(new THREE.Vector3().fromBufferAttribute(vertices,j)));
        assert.ok(p.y>=.004999);
        if(p.y<=.095)assert.ok(Math.hypot(p.x,p.z)<.0361);
        max=Math.max(max,p.y);
      }
    });
    assert.ok(max>.14&&Math.abs(pen.position.y-.005)<1e-6);
    const axis=new THREE.Vector3(0,1,0).applyQuaternion(pen.quaternion);
    const edge=pen.position.clone().addScaledVector(axis,.09/axis.y);
    const reach=Math.hypot(edge.x,edge.z)+radius/axis.y;
    assert.ok(Math.abs(reach-.03582)<1e-6);
    for(const foot of prev)assert.ok(foot.distanceTo(pen.position)>.009);
    prev.push(pen.position);
  }
});

test('the folded counter sign meets at a single crease with both feet on the laminate',()=>{
  const scene=new THREE.Scene();
  window.GosterStoreCases.desk({THREE,scene,own,texture,aged});
  scene.updateMatrixWorld();
  const [a,b]=scene.getObjectByName('Rewind tent card').children;
  const vertex=(part,i)=>part.localToWorld(new THREE.Vector3().fromBufferAttribute(part.geometry.attributes.position,i));
  for(let i=0;i<2;i++){
    assert.ok(vertex(a,i).distanceTo(vertex(b,1-i))<1e-6);
    for(const p of [a,b])assert.ok(Math.abs(vertex(p,i+2).y-1.183)<1e-6);
  }
});

test('the Food Mart tender, drawer and thermal feed share the cashier clock and reset on interruption',()=>{
  vm.runInNewContext(readFileSync(new URL('../dist/cedar-market.js',import.meta.url),'utf8'),{window});
  const scene=new THREE.Scene(),words=[];
  const ctx={fillText:v=>words.push(v),fillRect(){},beginPath(){},arc(){},fill(){},moveTo(){},lineTo(){},createLinearGradient:()=>({addColorStop(){}})};
  const market=window.GosterMarket.build({THREE,scene,own,
    texture:(w,h,draw)=>{
      if(w===768&&h===512||w===320&&h===448)draw(ctx,w,h);
      return new THREE.Texture();
    },
    shown:map=>new THREE.MeshBasicMaterial({map}),sign:()=>({}),
    quad(){},frame:()=>({box(){},wall(){},at:(u,y,d)=>[-d,y,u]})});
  const drawer=scene.getObjectByName('Food Mart cash drawer'),slip=scene.getObjectByName('Food Mart thermal slip');
  const start=drawer.position.x;
  const run=(t,still=false)=>market.update(t*1000,{x:34,z:.8},still,null,t);
  assert.ok(words.some(s=>/^TOTAL\s+\$1.59$/.test(s)));
  for(const [time,value,action] of [[3,'0.59','COFFEE'],[3.8,'1.00','2 CANS'],[4.3,'1.59','TOTAL'],[4.8,'2.00','CASH'],[5.3,'0.41','CHANGE']]){
    run(time);assert.deepEqual(words.slice(-2),[value,action]);
    if(time<4.6)assert.equal(drawer.position.x,start);
  }
  assert.ok(drawer.position.x<start-.15&&slip.visible);
  const partial=slip.geometry.attributes.position.getY(0);
  run(6.1);assert.ok(partial>0&&partial<slip.geometry.attributes.position.getY(0));
  run(6.72);assert.ok(slip.visible&&drawer.position.x===start);
  run(7.4);assert.equal(slip.visible,false);
  run(5.8,true);assert.ok(slip.visible&&drawer.position.x<start-.15);
  run(0);assert.ok(!slip.visible&&drawer.position.x===start);
  assert.deepEqual(words.slice(-2),['0.00','READY']);
});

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
