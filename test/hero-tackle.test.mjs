import {test} from 'node:test';
import assert from 'node:assert/strict';
import {registerHooks} from 'node:module';
import {mkdtempSync,rmSync,writeFileSync,lstatSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import * as T from 'three';
import {digest,installation} from '../server/hero-files.mjs';
import {scale} from '../tools/wallpaper/hero-marks.js';

const loader=registerHooks({resolve(id,ctx,next){
  if(id==='./rounded.js')return {url:import.meta.resolve('three/examples/jsm/geometries/RoundedBoxGeometry.js'),shortCircuit:true};
  if(id==='./vendor/three.module.js')return {url:import.meta.resolve('three'),shortCircuit:true};
  return next(id,ctx);
}});
const [{casting,tackle},{props}]=await Promise.all([
  import('../tools/wallpaper/hero-rod.js'),import('../tools/wallpaper/hero-props.js')
]).finally(()=>loader.deregister());

function fixture(pack){
  const kit=new T.Group();
  const draw=(parent,g,material,x=0,y=0,z=0)=>{
    const item=new T.Mesh(g,typeof material==='number'?new T.MeshBasicMaterial({color:material}):material);
    item.position.set(x,y,z);parent.add(item);return item;
  };
  const rod=tackle(kit,draw,{value:null},{value:null},pack);
  return {kit,rod};
}
const fill=(values,Type)=>Buffer.from(new Type(values).buffer).toString('base64');
const part={p:fill([0,0,0,15,0,0,0,15,0],Int16Array),n:fill([0,0,127,0,0,127,0,0,127],Int8Array),
  c:fill(new Array(12).fill(82),Uint8Array),i:fill([0,1,2],Uint16Array)};
const parts={version:1,parts:[part,part,part]};
test('Reel bearings rotate about separate axes. The line visits every moving guide and stays attached to the float',()=>{
  const {kit,rod}=fixture(parts);
  const pos=rod.thread.geometry.getAttribute('position'),point=new T.Vector3(),tip=new T.Vector3();
  const basis=new T.Vector3(.082,.949,.222),target=new T.Vector3(.188,.9181,.236);
  let max=0,min=1,old,wet=0;
  for(let i=0;i<=1024;i++){
    const t=i/60,state=casting(t);
    const fit=rod.fishing(basis,target,state,t,1);
    kit.updateMatrixWorld(true);
    const expected=rod.catching.children[0].localToWorld(point.set(0,.08,0));
    const last=new T.Vector3().fromBufferAttribute(pos,pos.count-1);
    assert.ok(expected.distanceTo(last)<1e-6);
    assert.ok(pos.array.every(Number.isFinite));
    assert.ok(fit.winding.distanceTo(rod.crank.localToWorld(point.set(.035,-.071,-.037)))<1e-6);
    assert.equal(rod.bail.rotation.z,-5*rod.crank.rotation.x);
    assert.ok(fit.water.w>=0&&fit.water.x===target.x&&fit.water.y===target.z);
    tip.fromBufferAttribute(pos,7);
    assert.ok(tip.y>target.y+.006);
    assert.ok(tip.distanceTo(basis)<1.3*scale);
    if(old)assert.ok(old.distanceTo(tip)<.010);
    old=tip.clone();
    const y=rod.catching.position.y;
    max=Math.max(max,y);min=Math.min(min,y);
    if(y<target.y+.001)wet++;
  }
  assert.ok(max>target.y+.051&&min>target.y-.004&&wet>300);
  assert.equal(kit.children.length,3);
  rod.fishing(basis,target,casting(0),0,0);
  assert.ok(kit.children.every(item=>!item.visible));
  assert.equal(rod.water.w,0);
  rod.dispose();
});

test('Broken optional geometry does not disable the hand and line or leave half a reel',()=>{
  for(const data of [null,{version:2},{version:1,parts:[part,{...part,i:'////'},part]}]){
    const {rod}=fixture(data);
    const marks=rod.fishing(new T.Vector3(0,.9,0),new T.Vector3(.14,.918,.12),casting(1.2),1.2,1);
    assert.ok(!marks.reel&&!rod.bail&&!rod.crank);
    assert.ok(rod.thread.geometry.getAttribute('position').array.every(Number.isFinite));
    rod.dispose();
  }
});

test('Only the known local reel may load and any change is checked on read',async t=>{
  const root=mkdtempSync(join(tmpdir(),'goster-prop-'));
  t.after(()=>rmSync(root,{force:true,recursive:true}));
  const path=join(root,'tackle.pack'),raw=Buffer.from(JSON.stringify(parts));
  writeFileSync(path,raw);
  const tackle={path,size:raw.length,sha:digest(raw),mtime:lstatSync(path).mtimeMs};
  writeFileSync(join(root,'install.json'),JSON.stringify({version:1,files:{tackle}}));
  const local=installation(root);
  assert.equal(await local.prop('../tackle.pack'),null);
  assert.equal(await local.prop('voice'),null);
  assert.deepEqual(await local.prop('tackle'),parts);
  writeFileSync(path,Buffer.alloc(raw.length));
  assert.equal(await local.prop('tackle'),null);
});

test('The whole kit mounts, stows all its pieces and detaches cleanly with either outfit',()=>{
  for(const pack of [parts,undefined]){
    const scene=new T.Scene();
    const kit=props(scene,{value:null},{value:null},null,pack);
    assert.equal(scene.children.length,1);
    kit.fishing(new T.Vector3(.06,.95,.22),new T.Vector3(.187,.918,.24),casting(5),5,1);
    assert.ok(kit.angling.rod.visible);
    kit.hide();
    assert.ok(kit.kit.children.every(n=>!n.visible));
    kit.dispose();assert.equal(scene.children.length,0);
  }
});
