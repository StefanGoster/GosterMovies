import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import * as THREE from 'three';

const window={GosterStoreMaterials:{body:()=>new THREE.MeshStandardMaterial()}};
for(const file of ['motors','coffee','river'])vm.runInNewContext(
  readFileSync(new URL('../dist/cedar-'+file+'.js',import.meta.url),'utf8'),{window});
const {controls}=window.GosterMotors;
const fixtures={THREE,own:x=>x,texture:()=>new THREE.Texture(),light:false,reflections:{showers:{value:0}}};

function shell(name,moving=false){
  const group=new THREE.Group(),motors=window.GosterMotors.create(fixtures);
  const [swatch,belt]=window.GosterMotors.cabins[name];
  // A sill triangle, the top of the side glass and a separate mirror.
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute([
    -.36,belt+.022,.794,.23,belt+.024,.792,.22,belt+.202,.71,
    .39,belt+.051,.88,.44,belt+.06,.965,.41,belt+.12,.927
  ],3));
  g.setIndex([0,1,2,3,4,5]);
  g.setAttribute('uv',new THREE.Float32BufferAttribute(Array(6).fill([swatch,.5]).flat(),2));
  g.computeVertexNormals();
  const original=new THREE.Mesh(g,new THREE.MeshStandardMaterial());
  original.material.name=name==='porsche'?'window':'parts';
  group.add(original);
  motors.fit(group,name,moving);
  return {group,original};
}

test('the lower coupe window stays transparent without turning the side mirror into glass',()=>{
  const {group,original}=shell('lexus');
  assert.deepEqual([...group.getObjectByName('Cabin glass').geometry.index.array],[0,1,2]);
  assert.deepEqual([...original.geometry.index.array],[3,4,5]);
});

test('the rear shelf blocks the boot, leaving the whole rear seat clear of a transverse panel',()=>{
  const ray=new THREE.Raycaster();
  for(const name of ['lexus','volvo240','taxi','bmw','porsche']){
    const {group}=shell(name);
    const [,belt,,,back,,track]=window.GosterMotors.cabins[name];
    const seat=group.getObjectByName('Passenger compartment');
    for(const z of [0,track,-track]){
      ray.set(new THREE.Vector3(back-.22,belt+.07,z),new THREE.Vector3(0,-1,0));
      const hit=ray.intersectObject(seat)[0];
      assert.ok(hit&&hit.distance<.114,name+' boot gap at '+z);
      ray.set(new THREE.Vector3(back+.29,belt+.04,z),new THREE.Vector3(0,-1,0));
      const cushion=ray.intersectObject(seat)[0];
      assert.ok(cushion&&cushion.distance>.195,name+' shelf crosses seat at '+z);
    }
  }
});

test('worn belt, selector, clutch and brake use the same contacts as the driver and reflection',()=>{
  const {group}=shell('volvo240',true),rig=window.GosterMotors.fitDriver(group);
  const body=group.clone(),mirror={body,driver:body.getObjectByName('Driver at wheel'),hinge:body.getObjectByName('Left front hinge')};
  const geometry=group.getObjectByName('Driver three-point webbing').geometry;
  for(const t of [5.2,7.16,13.5,14.13,14.35,15.08,41.9,43.82,44.78,45.23,50.28,51.17]){
    const emergency=t===5.2;
    const c=controls(t,emergency);
    rig(t,mirror,true,{braking:emergency});
    for(const [id,p] of [['Sliding latch plate',c.tongue],['Suspended brake',c.brake],['Suspended clutch',c.clutch],['Suspended throttle',c.throttle]]){
      const part=group.getObjectByName(id);
      assert.ok(part.position.distanceTo(new THREE.Vector3(...p))<1e-5);
      assert.ok(body.getObjectByName(id).position.equals(part.position));
    }
    const knob=new THREE.Vector3(0,.108,0);
    const lever=group.getObjectByName('Manual selector');
    assert.ok(knob.applyQuaternion(lever.quaternion).add(lever.position).distanceTo(new THREE.Vector3(...c.knob))<1e-6);
    const p=geometry.attributes.position,tip=new THREE.Vector3().fromBufferAttribute(p,p.count-4);
    assert.ok(tip.distanceTo(new THREE.Vector3(...c.tongue))<1e-6);
    assert.ok([...geometry.attributes.normal.array].every(Number.isFinite));
    if(emergency){assert.equal(c.press,1);assert.equal(c.gas,0)}
  }
  assert.equal(controls(14).belt,1);
  assert.equal(controls(14.65).belt,0);
  assert.equal(controls(44.23).belt,1);
  assert.ok(controls(45).knob[2]<controls(50.8).knob[2]);
  for(const t of [7.1,13.48,44.79,50.54]){
    assert.equal(controls(t).shifting,1);
    assert.equal(controls(t).clutching,1);
  }
});

test('the hatch queue and landing have continuous access, with solid door, wall, light and sign',()=>{
  const empty=()=>{},scene=new THREE.Scene();
  const shop=window.GosterCoffee.build({...fixtures,scene,quad:empty,facing:empty,board:empty,shown:()=>({}),
    frame:(x,z)=>({at:(u,y,d)=>[x-d,y,z+u],along:[0,0,1],out:[-1,0,0],wall:empty,end:empty,box:empty,slope:empty})});
  const free=(x,z)=>shop.allows(x,z)??window.GosterCedarRiver.bounds(x,z);
  for(let i=0;i<82;i++)for(const x of [12.13,13.18,14.23])assert.ok(free(x,8.2+i*.1));
  for(let i=0;i<=32;i++)assert.ok(free(16.5,16.18-i*.1));
  for(const p of [[17.95,15.43],[11.22,8.2],[17.11,15.26],[15.54,13.2]])assert.equal(free(...p),false);
  assert.equal(shop.deck(16.5,15.51),.08);
  assert.equal(shop.deck(16.5,13.2),.102);
  assert.equal(shop.deck(13.18,13.2),null);
  assert.ok(scene.getObjectByName('Hatch bell plunger').position.distanceTo(new THREE.Vector3(15.307,1.216,13.221))<1e-5);
});
