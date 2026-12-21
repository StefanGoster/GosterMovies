import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import * as T from 'three';

const window={};
for(const file of ['river','opening','cabin']){
  vm.runInNewContext(readFileSync(new URL('../dist/cedar-'+file+'.js',import.meta.url),'utf8'),{window,document:{}});
}
const {journey}=window.GosterCedarRiver,{routeAt}=window.GosterOpening;
const {steering,create}=window.GosterCabin;
const own=x=>x,texture=()=>new T.Texture();

test('the camera and the instrument needles use the same travelled distance',()=>{
  for(const aspect of [16/9,390/844]){
    let mph=0,route=0;
    const saved=window.GosterCabin;
    window.GosterCabin={create:()=>({group:new T.Group(),update:(_,speed)=>{mph=speed*2.237;}})};
    const element=()=>({style:{setProperty(){}},classList:{add(){},toggle(){},remove(){}},append(){},setAttribute(){}});
    const movie=window.GosterOpening.build({
      THREE:T,scene:new T.Scene(),own,texture,element,shell:element(),listen(){},
      river:{ready:true,wet:.1,filming:t=>{route=t;}}
    });
    movie.start();
    try{
      const face=new T.Vector3();
      for(let tick=0;tick<1800;tick++){
        const lens=movie.shoot(1000+tick*10,aspect),t=movie.at;
        if(t>4.1&&t<7.55||t>11.23&&t<17.95){
          const a=journey(routeAt(t-.01)),b=journey(routeAt(t+.01));
          assert.ok(Math.abs(mph-Math.hypot(b.x-a.x,b.z-a.z)*2.237/.02)<.2);
        }
        if(t>=7.85&&t<10.68){
          const {x,z,yaw}=journey(route);
          const c=Math.cos(yaw),s=Math.sin(yaw);
          face.set(x+.15*c-.37*s,1.14,z-.15*s-.37*c).project(lens);
          assert.ok(Math.abs(face.x)<.56&&Math.abs(face.y)<.56);
        }
      }
      for(const t of [14.41,14.5]){
        const delta=routeAt(t-.001)-2*routeAt(t)+routeAt(t+.001);
        assert.ok(Math.abs(delta)<.000002);
      }
    }finally{movie.stop();window.GosterCabin=saved;}
  }
});

test('one hand stays planted through a full left-to-right steering sweep',()=>{
  const cabin=create({THREE:T,own,texture,light:true});
  const rim=cabin.group.getObjectByName('Wagon steering wheel');
  const previous=[0,0];
  for(let i=-550;i<=550;i++){
    const steer=i/1000;
    cabin.update(1,4,steer,undefined,.1);
    const left=steering(steer,-1),right=steering(steer,1);
    assert.equal(rim.rotation.z,left.angle);
    assert.ok(Math.min(left.release,right.release)<1e-10);
    for(const [index,hand] of [left,right].entries()){
      const mount=cabin.group.getObjectByName((index?'Right':'Left')+' steering grip');
      assert.equal(mount.rotation.z,hand.grip);
      if(i>-550)assert.ok(Math.abs(hand.grip-previous[index])<.04);
      if(hand.release<1e-10)assert.ok(Math.abs(Math.abs(mount.children[0].position.x)-.162)<1e-10);
      previous[index]=hand.grip;
    }
  }
});

test('windscreen clears in dry weather and both wipers park after their last pass',()=>{
  const cabin=create({THREE:T,own,texture});
  let rain;
  cabin.group.traverse(o=>{if(o.material?.uniforms?.rainfall)rain=o.material.uniforms;});
  for(let n=0;n<=20;n++)cabin.update(n*.05,4,0,undefined,.1);
  assert.equal(rain.rainfall.value,0);
  assert.equal(rain.sweep.value,0);
  for(let n=21;n<=30;n++)cabin.update(n*.05,4,0,undefined,.95);
  assert.equal(rain.rainfall.value,1);
  assert.ok(rain.sweep.value>0);
  for(let n=31;n<=140;n++)cabin.update(n*.05,4,0,undefined,.1);
  assert.equal(rain.rainfall.value,0);
  assert.equal(rain.sweep.value,0);
});
