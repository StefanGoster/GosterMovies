import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import * as T from 'three';

const window={};
for(const id of ['wheels','river'])vm.runInNewContext(readFileSync(new URL('../dist/cedar-'+id+'.js',import.meta.url),'utf8'),{window});
const {journey,powertrain,rearTravel,instruments}=window.GosterCedarRiver;
const own=x=>x;

function panelArea(geometry){
  const {position,uv}=geometry.attributes;
  const index=geometry.index.array;
  const a=new T.Vector3(),b=new T.Vector3(),c=new T.Vector3();
  assert.ok(uv.array.every(u=>u>=0&&u<=1));
  assert.equal(position.count,uv.count);
  let sum=0;
  for(let k=0;k<index.length;k+=3){
    a.fromBufferAttribute(position,index[k]);
    b.fromBufferAttribute(position,index[k+1]);
    c.fromBufferAttribute(position,index[k+2]);
    sum+=b.sub(a).cross(c.sub(a)).length()/2;
  }
  return sum;
}

test('left and right panel cuts preserve surface area, UVs and shared parked geometry',()=>{
  for(const sign of [-1,1]){
    const model=new T.Group();
    const source=new T.PlaneGeometry(3,1.1,5,3).translate(0,.75,.84*sign);
    const leaf=new T.Mesh(source,new T.MeshBasicMaterial());
    model.add(leaf);
    const original=source.index.array.slice();
    const doorFor=window.GosterAxles.doors(T,own,model,{name:'porsche',belt:.84,track:.329,dash:.52,seat:-.41});
    const total=panelArea(source);
    const door=doorFor(sign);
    const panel=door.hinge.children[0].children[0];
    const area=panelArea(panel.geometry);
    assert.ok(area>.65&&area<1.1);
    assert.ok(Math.abs(area+panelArea(leaf.geometry)-total)<.00001);
    assert.deepEqual(source.index.array,original);
    assert.equal(doorFor(sign),door);
    const latch=new T.Vector3(door.tail,.68,sign*door.depth);
    door.set(1);
    assert.ok(sign*door.hinge.children[0].localToWorld(latch.clone()).z>1.55);
    door.set(0);
    assert.ok(door.hinge.children[0].localToWorld(latch.clone()).distanceTo(latch)<1e-6);
  }
});

test('steering changes sign on the approach and rear axle travel agrees with the transformed contact path',()=>{
  const axle=p=>[p.x-1.18324*Math.cos(p.yaw),p.z+1.18324*Math.sin(p.yaw)];
  const turns=[];
  for(let i=1;i<64*120;i++){
    const a=journey((i-1)/120),b=journey(i/120),[x,z]=axle(a),[xx,zz]=axle(b);
    const delta=rearTravel(a,b);
    assert.ok(Math.abs(Math.abs(delta)-Math.hypot(xx-x,zz-z))<1e-9);
    if(b.x>12&&b.x<23&&i<9*120)turns.push(b.steer);
    if(b.reverse)assert.ok(delta<=0);
    if(i>14*120&&i<45*120)assert.equal(delta,0);
  }
  assert.ok(Math.min(...turns)<-.15 && Math.max(...turns)>.07);
  for(let i=1;i<turns.length;i++)assert.ok(Math.abs(turns[i]-turns[i-1])<.022);
});

test('the downshift lifts revs while the car slows, then settles to idle',()=>{
  const sample=t=>powertrain(t,instruments(t));
  assert.ok(instruments(7.25)<instruments(7));
  assert.ok(sample(7.25).rpm>sample(7).rpm+.5);
  assert.ok(sample(7.25).load>sample(7.9).load);
  assert.equal(sample(15).rpm,.84);
});
