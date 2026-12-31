import {test} from 'node:test';
import assert from 'node:assert/strict';
import {registerHooks} from 'node:module';
import {Scene,MeshBasicMaterial,DoubleSide,Raycaster,Vector3} from 'three';
import {stations} from '../tools/wallpaper/excursions.js';
import {sights} from '../tools/wallpaper/landmarks.js';

// Use the same Three version as the desktop bundle. The runtime ships it
// beside the wallpaper under vendor, which a checkout need not contain.
const three=import.meta.resolve('three');
const resolver=registerHooks({resolve(specifier,context,next){
  if(specifier==='./vendor/three.module.js')return {url:three,shortCircuit:true};
  return next(specifier,context);
}});
const [{district,sequence},{outcrops},{balloons}]=await Promise.all([
  import('../tools/wallpaper/coast.js'),import('../tools/wallpaper/outcrops.js'),import('../tools/wallpaper/balloons.js')
]).finally(()=>resolver.deregister());

const scene=new Scene(),rocks=new Scene(),fleet=new Scene();
const run=sights(scene,new MeshBasicMaterial(),()=>district(()=>{}),sequence,true);
const pass=outcrops(rocks,null,null,null,null,sequence);
balloons(fleet,null,sequence);
const water=-18;
const wrap=x=>x-1800*Math.floor(x/1800+.5);
function bounds(mesh){
  if(!mesh.geometry.boundingBox)mesh.geometry.computeBoundingBox();
  const box=mesh.geometry.boundingBox;
  assert.ok([box.min,box.max].every(p=>p.toArray().every(Number.isFinite)));
  return box.clone().translate(mesh.position);
}

test('all hulls, piers, palm banks and cable pylons stay in the water at high heave',()=>{
  function check(mesh,place,heave){
    const box=bounds(mesh);
    assert.ok(box.min.y+heave<=water+.00001&&box.max.y-heave>water,
      'Exposed base in region '+place+' at depth '+(-mesh.position.z)+' m and height '+box.min.y);
  }
  const counts=[];
  for(const place of [0,1,2,5]){
    const objects=new Set();
    for(let tick=0;tick<288;tick++){
      run(place,12.5*tick/2,tick/2,0);
      for(const m of scene.children)if(m.visible){
        const box=bounds(m);
        if(box.min.y>0)continue; // gondolas and cables
        check(m,place,0);objects.add(m);
      }
    }
    counts.push(objects.size);
  }
  assert.deepEqual(counts,[3,5,12,4]);
  // Use the maximum excursion, even for sections hidden by the frame.
  const registry={};
  const rng=sequence(21251);
  stations((place,x,z,make,span,speed,heave)=>{
    const b=district(()=>{});
    make(b,rng);
    const m=b.build();
    m.position.set(x,0,-z);
    check(m,place,heave);
    registry[place]=(registry[place]||0)+1;
  });
  assert.deepEqual(registry,{3:22,6:7,7:4,10:8,11:10});
});

// Compare the extrema of the actual indexed meshes in a common coordinate
// system, including the wrap from 1800 back to 0, in both viewing directions.
function track(place){
  const objects=new Map();
  for(let local=0;local<144;local+=3){
    run(place,12.5*local,local,0);
    pass({local,place});
    for(const set of [scene,rocks])for(const m of set.children)if(m.visible&&!objects.has(m)){
      const box=bounds(m);
      const x=(box.max.x+box.min.x)*.5,z=(box.max.z+box.min.z)*.5;
      objects.set(m,{rock:set===rocks,x:wrap(x+12.5*local),z,w:box.max.x-x,d:box.max.z-z});
    }
  }
  return [...objects.values()];
}
test('the Ha Long boats pass clear of every cliff and each other',()=>{
  const objects=track(10);
  assert.equal(objects.length,15);
  for(const [i,a] of objects.entries())for(const b of objects.slice(i+1)){
    if(a.rock&&b.rock)continue;
    const dx=Math.abs(wrap(a.x-b.x))-a.w-b.w,dz=Math.abs(a.z-b.z)-a.d-b.d;
    assert.ok(Math.max(dx,dz)>1,'Overlapping boat course at '+[a.x,a.z,b.x,b.z]);
  }
});
test('the balloon envelopes, baskets and their wind excursions clear the tuff spires',()=>{
  const rocks=track(8);
  assert.equal(rocks.length,6);
  const flight=[];
  for(const m of fleet.children){
    const p=m.geometry.attributes.position,instances=m.geometry.attributes.positionOnRoute;
    // The shader applies a turn, up to .032 radians of roll and a 5.5 m
    // drift. Conservatively include the roll across the full flight.
    let radius=0;
    for(let i=0;i<p.count;i++){
      radius=Math.max(radius,Math.hypot(p.getX(i),p.getZ(i))+.032*Math.abs(p.getY(i)));
    }
    for(let j=0;j<instances.count;j++){
      const x=instances.getX(j),z=-instances.getZ(j),r=radius*instances.getW(j);
      for(const a of rocks){
        const dx=Math.max(0,Math.abs(wrap(a.x-x))-a.w-5.5),dz=Math.max(0,Math.abs(a.z-z)-a.d);
        assert.ok(Math.hypot(dx,dz)>r,'Balloon close to tuff');
      }
      for(const a of flight){
        const dx=Math.max(0,Math.abs(wrap(a.x-x))-11);
        assert.ok(Math.hypot(dx,a.z-z)>r+a.r,'Overlapping flights');
      }
      flight.push({x,z,r});
    }
  }
  assert.ok(flight.length>=40);
});

test('trees on lake islands meet the actual triangles of their shoreline',()=>{
  const above=new Vector3(),ray=new Raycaster(above,new Vector3(0,-1,0));
  const material=new MeshBasicMaterial({side:DoubleSide});
  const missing=[];
  let total=0;
  const build=()=>district((mesh,plants)=>{
    const attrs=mesh.geometry.attributes.position;
    for(const {x,y,z} of plants){
      total++;
      above.set(x,60,z);
      const top=ray.intersectObject(mesh,false)[0]?.point.y;
      if(top==null||top<y-.01)missing.push([attrs.count,x,y,z,top].map(n=>n?.toFixed(2)));
    }
  });
  sights(new Scene(),material,build,sequence,true);
  assert.ok(total>300);
  assert.deepEqual(missing,[]);
});
