import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import * as THREE from 'three';

const window={};
for(const name of ['returns','story','workshops','dining','tenants','river'])
  vm.runInNewContext(readFileSync(new URL('../dist/cedar-'+name+'.js',import.meta.url),'utf8'),{window});
const {journey,bounds,create}=window.GosterCedarRiver;

test('the Volvo clears both curbs, the detour sign and the espresso deck on approach and departure',()=>{
  // Separating axes of two oriented rectangles. 4.80 × 1.80 encloses
  // the complete car including mirrors in both local GLBs.
  const structures=[[20.4,21.2,.75,2.5,0],[10.9,12.8,.75,2.5,0],
    [16.5,13.4,2.4,1.8,-Math.PI/2],[17.967,15.498,.456,.09,.24]];
  const {cos,sin,abs}=Math;
  for(let i=0;i<64*120;i++){
    const t=i/120,{x,z,yaw}=journey(t);
    if(x<7||x>35)continue;
    const a=journey(t-1/120),b=journey(t+1/120);
    const lateral=((a.x+b.x-2*x)*Math.sin(yaw)+(a.z+b.z-2*z)*Math.cos(yaw))*120**2;
    assert.ok(Math.abs(lateral)<4.5,'side acceleration through the plaza at '+t);
    for(const [ox,oz,w,h,angle] of structures){
      const dx=x-ox,dz=z-oz,c=abs(cos(yaw-angle)),s=abs(sin(yaw-angle));
      const gap=Math.max(abs(dx*cos(yaw)-dz*sin(yaw))-2.4-w*c-h*s,
        abs(dx*sin(yaw)+dz*cos(yaw))-.90-w*s-h*c,
        abs(dx*cos(angle)-dz*sin(angle))-w-2.4*c-.90*s,
        abs(dx*sin(angle)+dz*cos(angle))-h-2.4*s-.90*c);
      assert.ok(gap>.35,'body margin at '+t+' against '+ox);
    }
    for(const u of [1.43372,-1.18324])for(const v of [-.68098,.67678]){
      const a=x+cos(yaw)*u+sin(yaw)*v,b=z-sin(yaw)*u+cos(yaw)*v;
      assert.ok(Math.hypot(Math.max(0,abs(a-20.4)-.75),Math.max(0,abs(b-21.2)-2.5))>.4);
    }
  }
});

test('directory posts and the open breaker box leave a usable service path',()=>{
  for(const p of [[-10,19.15],[-12.72,17.56],[42.97,1.63]])assert.equal(bounds(...p),false);
  for(const side of [-1,1])for(const a of [-.43,.43])for(const b of [-.43,.43]){
    const u=side*1.3+a;
    assert.equal(bounds(-11.4+u*Math.cos(2.62)+b*Math.sin(2.62),18.6-u*Math.sin(2.62)+b*Math.cos(2.62)),false);
  }
  for(let z=-2;z<9;z+=.05)assert.equal(bounds(43.4,z),true);
  assert.equal(bounds(-10.1,18),true);
});

test('shop boundaries, the moving shell, and both physical dryer targets use the live interaction ray',()=>{
  const scene=new THREE.Scene(),options={scene,THREE,own:x=>x,texture:()=>new THREE.Texture(),
    materials:{},riverHour:{value:12},sun:{value:1},light:true};
  scene.fog=new THREE.FogExp2(0,.01);
  const shops=window.GosterTenants.build(options);
  const key=scene.getObjectByName('Third dryer start');
  const river=create({...options,air:{color:new THREE.Color()},warm:{color:new THREE.Color()},shapes:{wagon:[]},
    halo:{},spill:{},pool:{},showers:{},traffic:{value:new THREE.Vector4()},cars:[],finishes:[],shiny:[],duskLight:{},ground:-.108});
  const aim=(from,to)=>{const o=new THREE.Vector3(...from);
    return river.hit(new THREE.Ray(o,new THREE.Vector3(...to).sub(o).normalize()),3.7);};
  const freezer=[41.81,1.26,3.5],receipt=[33.37,1.03,1.02],porsche=[1.42,1,12.95];
  assert.equal(aim([43.3,1.53,3.5],freezer),'');
  assert.equal(aim([33.37,1.53,-2.2],receipt),'');
  assert.equal(aim([40.37,1.53,3.5],freezer),'freezer');
  assert.equal(aim([33.37,1.53,2.8],receipt),'roadSlip');
  const west=[-2.8,1.53,12.95];
  assert.equal(aim(west,porsche),'car');
  river.filming(24,false);
  river.update(1000,new THREE.Vector3(...west),true,null);
  assert.notEqual(aim(west,porsche),'car');
  assert.equal(aim([3.1,1.53,12.95],porsche),'car');
  river.filming(15.05,false);
  river.update(1200,new THREE.Vector3(...west),false,null);
  assert.notEqual(aim([-.06,1.53,12.95],[-1.80,.754,12.94]),'rider');
  river.filming(16.5,false);
  river.update(1400,new THREE.Vector3(...west),false,null);
  assert.equal(aim([-2.74,1.53,14.8],[-2.74,1.13,13.48]),'rider');
  const rest=key.position.x;
  assert.equal(aim([.85,1.45,31.4],[2.05,.76,31.37]),'laundry');
  assert.equal(aim([.85,1.45,31.4],key.position.toArray()),'laundry');
  river.act('laundry',false,null,{});
  const step=ms=>shops.update(ms,{x:.85,z:31.4},false,null);
  step(0);step(120);
  assert.ok(key.position.x>rest);
  step(250);step(370);step(480);
  assert.equal(key.position.x,rest);
  assert.equal(aim([-.15,1.53,25.4],[-.15,1.42,27.3]),'laundry');
});
