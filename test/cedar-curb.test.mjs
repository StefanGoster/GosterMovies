import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const window={};
for(const name of ['cedar-river','store-doors','store-plaza']){
  runInNewContext(readFileSync(new URL('../dist/'+name+'.js',import.meta.url),'utf8'),{window});
}
const {entryClear,slide}=window.GosterStoreDoors;
const {road,bounds}=window.GosterCedarRiver;
const {vergeGap}=window.GosterStorePlaza;
const clear=(x,z)=>entryClear(x,z)&&bounds(x,z);

test('bollards and bumper stops leave a walkable curb strip on both sides',()=>{
  for(const side of [-1,1]){
    assert.equal(clear(1.6*side,9.7),false);
    assert.equal(clear(.93*side,8.75),false);
    for(let x=0;x<3.1;x+=.012){
      for(const z of [10.045,10.18,10.32])assert.ok(clear(side*x,z),x+' / '+z);
    }
  }
  for(const p of [[1.42,12.95],[1.42,10.71],[-4.12,13.15]])assert.equal(clear(...p),false);
});

test('sliding around a bollard is reversible without passing through the steel',()=>{
  for(const fps of [20,30,60,120])for(const speed of [2.1,3.5]){
    for(const side of [-1,1])for(const dir of [-1,1])for(const z of [9.38,9.49,9.68,9.7,9.9,10.16]){
      const pos={x:side*(dir===1?0:3.1),z};
      for(let i=0;i<5*fps/speed;i++){
        const a=pos.x,b=pos.z;
        slide(pos,side*dir*speed/fps,0,clear);
        assert.ok(Math.hypot(pos.x-a,pos.z-b)<speed/fps+.001);
        assert.ok(clear(pos.x,pos.z));
      }
      assert.ok(dir===1?side*pos.x>2.9:side*pos.x<.12,[fps,speed,side,dir,z,pos.x,pos.z].join(' '));
    }
  }
});

test('low frame rate movement cannot skip shelf walls or collide with a car',()=>{
  const pos={x:1.21,z:10.16};
  slide(pos,0,1.68,clear);
  assert.ok(pos.z<10.42&&pos.z>10.34);
  const cross={x:-1,z:0};
  slide(cross,2,.72,(x,z)=>x<=0||x>=.06);
  assert.ok(cross.x<=0&&cross.z>.71);
});

test('all curb extensions and the full highway bend exclude foliage roots',()=>{
  for(const [x,z] of [[26.95,48.85],[-18,33],[44.83,-4],[39,10.8],[25.6,-24.6],[31,32]]){
    assert.ok(vergeGap(x,z,road)<0);
  }
  for(let s=36;s<88;s+=.1)for(const lane of [-3.35,0,3.35]){
    const {x,z}=road.at(s,lane);
    assert.ok(vergeGap(x,z,road)<0);
  }
  assert.ok(vergeGap(10,51,road)>1);
});
