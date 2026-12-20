import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import * as THREE from 'three';

const window={GosterStoreMaterials:{body:()=>new THREE.MeshStandardMaterial()}};
vm.runInNewContext(readFileSync(new URL('../dist/cedar-motors.js',import.meta.url),'utf8'),{window});

// A single high window swatch selects the generated cabin. This keeps the
// visibility regression independent of private GLBs and the graphics driver.
function fit(name,u,light){
  const model=new THREE.Group();
  const glass=new THREE.PlaneGeometry(1,.1).translate(0,1.2,.5);
  for(let i=0;i<4;i++)glass.attributes.uv.setXY(i,u,0);
  const material=new THREE.MeshStandardMaterial();
  material.name=name==='porsche'?'window':'parts';
  model.add(new THREE.Mesh(glass,material));
  const motors=window.GosterMotors.create({THREE,own:x=>x,texture:()=>new THREE.Texture(),
    light,reflections:{showers:{value:0}}});
  const {seat,belt,top,track}=motors.fit(model,name);
  const eye=new THREE.Vector3(seat+.153,Math.min(top-.115,belt+.18),-track);
  model.updateMatrixWorld(true);
  return {model,eye};
}

test('every gauge hand clears the rim and stalks from the driver’s eye',()=>{
  const ray=new THREE.Raycaster();
  for(const light of [true,false]){
    for(const [name,u] of [['volvo240',.25],['porsche',0],['lexus',.25],['bmw',107/512],['taxi',.75]]){
      const {model,eye}=fit(name,u,light);
      const dials=model.getObjectByName('Dials and radio');
      const {position:p,uv}=dials.geometry.attributes;
      const checked=new Set();
      for(let i=0;i<p.count;i++){
        const x=uv.getX(i)*2048,y=2304*(1-uv.getY(i));
        const j=(x-140)/280;
        if(!Number.isInteger(j)||j<0||j>4||Math.abs(y%288-144)>.01||y>2016)continue;
        const row=Math.floor(y/288);
        const angle=j===1||j===2?-2.22:1.66*(2*(j===0?.35+.07*(row%5):j===3?.13:.09)-1);
        const centre=new THREE.Vector3().fromBufferAttribute(p,i);
        const length=Math.abs(p.getZ(i+1)-centre.z)*101/137;
        for(const f of [0,.5,1]){
          const hand=centre.clone().addScaledVector(new THREE.Vector3(0,Math.cos(angle),Math.sin(angle)),length*f);
          ray.set(eye,hand.sub(eye).normalize());
          const hit=ray.intersectObject(model,true)[0];
          assert.ok(hit?.object===dials,name+' gauge '+j+' occluded at '+f);
        }
        checked.add(j);
      }
      assert.equal(checked.size,5,name);
    }
  }
});
