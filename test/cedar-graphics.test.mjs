import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import * as THREE from 'three';

const graphics = createRequire(import.meta.url)('../dist/store-graphics.js');

test('preset budgets cap large panels while small displays can supersample',()=>{
  let last=0;
  for (const preset of ['Low','Medium','High','Ultra','Cinematic']){
    const p=graphics.profile({preset},false);
    const ratio=graphics.ratio(p,1280,720,1,8192);
    assert.ok(ratio>last);last=ratio;
    const ultrawide=graphics.ratio(p,7680,1920,2,4096);
    assert.ok(ultrawide*7680<=4096);
    assert.ok(ultrawide**2*7680*1920<=p.pixels+.01);
    assert.deepEqual(graphics.profile({preset},false,2),p);
  }
  assert.ok(last>1);
  assert.ok(graphics.profile({preset:'Cinematic'},true).pixels<=2600000);
});

test('independent adjustments accept only known values including zero',()=>{
  const caps=graphics.profile({preset:'High',filter:1024,scale:Infinity,reflections:0,samples:0,
    shadow:512,trees:'Cinematic',light:'Off',exposure:125,foreign:'abc'},false);
  assert.equal(caps.scale,100);assert.equal(caps.filter,8);
  assert.equal(caps.reflections,0);assert.equal(caps.samples,0);
  assert.equal(caps.shadow,512);assert.equal(caps.forest,4);
  assert.equal(caps.light,'Off');assert.equal(caps.exposure,125);
  assert.equal(caps.foreign,undefined);
  assert.deepEqual(graphics.clean(null),{preset:'Auto'});
});

test('Auto ignores a short hitch, pauses and tab switches, and returns to full quality',()=>{
  for(const mobile of [false,true]){
    const g=graphics.governor(mobile);
    let now=200;
    function frames(n,delta){ for(let i=0;i<n;i++)g.tick(now+=delta); }
    frames(80,16); frames(14,58); frames(70,16);
    g.pause();frames(60,2000);assert.equal(g.step,0);
    frames(360,50);assert.equal(g.step,mobile?1:2);
    assert.equal(graphics.profile({},mobile,g.step).filter,graphics.profile({},mobile).filter);
    frames(650,12);assert.equal(g.step,0);
    frames(240,40);g.restart();assert.equal(g.step,0);
  }
});

test('baked relief tiles wrap both axes, use linear data and align with their colour map',()=>{
  const pixels=Uint8Array.from([10,40,160,10,40,160,10,40,160].flatMap(x=>[x,x,x,255]));
  const document={createElement:()=>({getContext:()=>({drawImage(){},getImageData:()=>({data:pixels})})})};
  const window={};
  vm.runInNewContext(readFileSync(new URL('../dist/store-materials.js',import.meta.url),'utf8'),{document,window});
  const map=new THREE.Texture({width:3,height:3});
  map.repeat.set(2,3);map.wrapS=map.wrapT=THREE.RepeatWrapping;
  const maps=window.GosterStoreMaterials.relief(THREE,x=>x,map,1);
  for(const tex of Object.values(maps)){
    assert.equal(tex.colorSpace,THREE.NoColorSpace);
    assert.equal(tex.wrapT,map.wrapT);assert.equal(tex.flipY,map.flipY);
    assert.equal(tex.generateMipmaps,true);
    assert.deepEqual(tex.repeat.toArray(),[2,3]);
  }
  const n=maps.normalMap.image.data,r=maps.roughnessMap.image.data;
  assert.ok(n[0]>128 && n[4]<128);
  assert.equal(n[1],128);assert.ok(n[2]>218);
  assert.ok(r[1]>r[9]);
});
