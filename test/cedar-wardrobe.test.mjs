import {test} from 'node:test';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import assert from 'node:assert/strict';
import * as T from 'three';

// Synthetic landmarks in the installed rig's material islands. No artwork
// or private data is required. All dimensions are in actor bind space.
function castFixture(){
  const scene=new T.Scene(),group=new T.Group(),bones={};
  for(const key of ['hips','spine','chest','neck','head',...['L','R'].flatMap(s=>
    ['thigh','shin','foot','toe','arm','fore','hand','thumb1'].map(n=>n+s))]){
    const b=bones[key]=new T.Bone();
    b.name=key;(key==='head'?bones.neck:key==='neck'?bones.chest:group).add(b);
  }
  bones.head.position.set(0,1.563,-.026);
  group.updateMatrixWorld(true);
  const body=new T.Mesh(new T.BufferGeometry(),new T.MeshStandardMaterial());
  const head=new T.Mesh(new T.SphereGeometry(.08,14,10),new T.MeshStandardMaterial());
  const count=38175;
  body.skeleton=new T.Skeleton(Object.values(bones));
  for(const [name,width] of [['position',3],['normal',3],['uv',2]]){
    body.geometry.setAttribute(name,new T.BufferAttribute(new Float32Array(count*width),width));
  }
  body.geometry.setIndex(Array.from({length:306},(_,i)=>i));
  const p=body.geometry.attributes.position;
  p.setXYZ(9475,.18,0,.13);p.setXYZ(9476,.219,.042,.239);
  p.setXYZ(15538,.24,.126,.066);
  const q=head.geometry.attributes.position;
  const field=new T.BufferAttribute(new Float32Array(q.count*3),3),lids=field.clone();
  for(const i of [0,1]){
    q.setXYZ(i,i?.032:-.032,1.696,.087);
    field.setXYZ(i,0,0,1);lids.setXYZ(i,4,-3,1);
  }
  head.geometry.setAttribute('eyeAt',field);head.geometry.setAttribute('eyeLids',lids);
  head.geometry.morphAttributes.position=['blink','brows','corners','cheeks','jaw','press','pucker','lower','upper'].map(name=>
    Object.assign(new T.BufferAttribute(new Float32Array(q.count*3),3),{name}));
  group.userData={body,head,bones,eyes:{iris:{value:new T.Texture()}}};
  const ctx=new Proxy({},{get:()=>()=>ctx});
  const window={},document={createElement:()=>({getContext:()=>ctx})};
  runInNewContext(readFileSync(new URL('../dist/cedar-people.js',import.meta.url),'utf8'),{window,document});
  const camera=new T.PerspectiveCamera();
  const cast=window.GosterPeople.create({THREE:T,scene,own:x=>x,group,camera});
  return {p,q,act(id,seconds,x=0,z=1){
    camera.position.set(x,1.68,z);cast.begin();
    cast.person(id,0,0,0,0,0,0,false,1,seconds,0,-1,0,{talking:true});
    cast.end();
    return scene.getObjectByName('Cedar pedestrian '+id);
  }};
}

test('footwear and cuff geometry change independently and leave the sole anchored',()=>{
  const {act,p}=castFixture();
  const cuts=[1,2,3].map(id=>{
    const actor=act(id,0),geo=actor.children.find(m=>m.geometry?.attributes.wardrobe).geometry;
    const v=geo.attributes.position;
    assert.equal(v.getY(9475),0);
    return [v.getZ(9476),v.getX(9476),v.getY(15538),v.getX(15538)];
  });
  for(let i=0;i<4;i++)assert.equal(new Set(cuts.map(v=>v[i])).size,3);
  assert.ok(Math.abs(p.getY(15538)-.126)<1e-6);
});

test('eyes rotate behind fitted lids, close on a blink and retire at distance',()=>{
  const {act,q}=castFixture();
  const actor=act(1,0),left=actor.getObjectByName('Cedar eye L'),right=actor.getObjectByName('Cedar eye R');
  const skin=actor.children.find(m=>m.geometry?.attributes.faceRest).geometry;
  const rest=skin.attributes.position.getZ(1),front=left.position.z-.026+left.geometry.parameters.radius;
  assert.ok(rest<front);
  assert.ok(rest+.85*skin.morphAttributes.position[0].getZ(1)>front);
  assert.ok(Math.abs(q.getZ(1)-.087)<1e-6);
  const uv=left.geometry.attributes.uv.array.slice();
  for(let i=1;i<60;i++)act(1,i/60,-1.3);
  assert.ok(left.rotation.y<-.15&&left.rotation.y<right.rotation.y);
  for(let i=60;i<120;i++)act(1,i/60,1.3);
  assert.ok(right.rotation.y>.15&&right.rotation.y<=.46);
  assert.deepEqual(left.geometry.attributes.uv.array,uv);
  act(1,2,0,16);assert.equal(left.visible,false);
  act(1,2.05);assert.equal(left.visible,true);
});
