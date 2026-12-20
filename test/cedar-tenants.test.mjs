import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';

const window={};
for (const f of ['river','dining','workshops','tenants','market']) {
  vm.runInNewContext(readFileSync(new URL('../dist/cedar-'+f+'.js',import.meta.url),'utf8'),{window});
}
const {centre,names,build}=window.GosterTenants;
const fixture=()=>build({THREE,scene:new THREE.Scene(),own:x=>x,texture:()=>new THREE.Texture(),
  materials:{},riverHour:{value:2},sun:{value:0},light:true});

test('all six storefronts open from both sides at night and stop at the jambs',()=>{
  const shops=fixture();
  for(let i=0;i<6;i++){
    const x=centre(i)+.7625;
    shops.update(10,{x,z:23},true);
    assert.ok(!shops.allows(x,27.24));
    shops.update(50,{x,z:26.54},true);
    for(let z=27.11;z<28.78;z+=.05)assert.ok(shops.allows(x,z),names[i]+' entry at '+z);
    assert.ok(!shops.allows(x+.53,27.27));
    assert.ok(!shops.allows(x-.53,27.27));
    shops.update(80,{x,z:30},true);
    assert.equal(shops.current,names[i]);
    assert.ok(!shops.allows(x,27.32));
    assert.ok(!shops.allows(x,33.28));
    shops.update(100,{x,z:28.4},true);
    assert.ok(shops.allows(x,27.32));
  }
});

test('a real-time door cannot be entered before the leaf clears, and customers operate the sensor',()=>{
  const shops=fixture(),x=centre(2)+.7625,p={x,z:26.47};
  shops.update(0,p,false);
  shops.update(90,p,false);
  assert.ok(!shops.allows(x,27.19));
  for(let t=180;t<420;t+=90)shops.update(t,p,false);
  assert.ok(shops.allows(x,27.19));
  shops.update(500,{x,z:21},true);
  assert.ok(!shops.allows(x,27.19));
  shops.update(600,{x,z:21},true,null,[{...p,next:-1}]);
  assert.ok(shops.allows(x,27.19));
});

test('each circuit is reachable from the floor, repeat finds count once and the first shop matters',()=>{
  const shops=fixture();
  const stops=[
    [2,'acetate',.683,1.37,1.64,-.715,1.3],[0,'arcade',2.37,1.49,3.17,.82,3.17],
    [1,'order27',-.92,1.31,4.07,-.84,3],[3,'cycle',0,1.368,4.96,0,3.55],
    [4,'minilab',1.64,1.471,4.858,1.29,2.98],[5,'fuse',-.382,1.543,5.597,-.381,4.4]
  ];
  let result;
  for(const [i,id,x,y,z,fromX,fromZ] of stops){
    const from=new THREE.Vector3(centre(i)-fromX,1.62,27.4+fromZ);
    const target=new THREE.Vector3(centre(i)-x,y,27.4+z);
    const ray=new THREE.Ray(from,target.sub(from).normalize());
    assert.ok(shops.allows(from.x,from.z),id);
    assert.equal(shops.hit(ray,.2),'');
    assert.equal(shops.hit(ray,2.62),id);
    result=shops.inspect(id,null,true);
    const count=shops.collected;
    shops.inspect(id,null,true);
    assert.equal(shops.collected,count);
  }
  assert.equal(shops.collected,6);
  assert.match(result[0],/borrowed light/);
  assert.match(result[1],/Tower Records/);
  assert.equal(shops.inspect('photo'),undefined);
  assert.equal(shops.power,false);
  shops.update(500,{x:-12,z:31.6},true);
  assert.equal(shops.power,true);
  shops.rewind();
  assert.equal(shops.collected,0);
  assert.equal(shops.power,false);
  assert.doesNotMatch(shops.inspect('fuse',null,true)[0],/borrowed light/);
});

test('the forecourt reaches the cooler without crossing a pump or passing through glass',()=>{
  const {allows}=window.GosterMarket;
  for(let x=18.36;x<19.45;x+=.025)assert.ok(window.GosterCedarRiver.bounds(x,11));
  for(let x=19.46;x<29.6;x+=.025)assert.ok(allows(x,11));
  for(let z=11;z>3.5;z-=.025)assert.ok(allows(29.6,z));
  for(let x=29.6;x<34.25;x+=.025)assert.ok(allows(x,3.5));
  for(const [x,z] of [[27.3,5.8],[27.3,7.8],[23.6,3.4],[31.65,5.6],[34.5,3.5],[33.1,6.1]])assert.ok(!allows(x,z));
});
