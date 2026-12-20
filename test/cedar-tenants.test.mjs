import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';

const window={};
for (const f of ['river','dining','workshops','tenants','market','props']) {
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

// Use the actual dispenser geometry and interaction clock without requiring
// a WebGL canvas. Only the lettering and static box batches are skipped.
function dispensers(light) {
  const scene=new THREE.Scene();
  const ctx={createLinearGradient:()=>({addColorStop(){}}),fillRect(){},fillText(){}};
  const machines=window.GosterCedarProps.vending({
    T:THREE,scene,own:x=>x,light,reflections:{map:{value:null},strength:{value:0}},
    texture:()=>new THREE.Texture({getContext:()=>ctx}),
    strip:{at:(u,y,d)=>[3-u,y,27.4-d],box(){}},quad(){},
    shown:()=>new THREE.MeshBasicMaterial(),pictured:()=>new THREE.Texture(),
    inner:(color,roughness,glow,props)=>new THREE.MeshStandardMaterial({color,roughness,...props}),
    gum:.62,ice:17.9,vend:-2.32,chromed:new THREE.MeshStandardMaterial()
  });
  return {machines,get:name=>scene.getObjectByName('Vending • '+name)};
}

test('drink selection follows the physical buttons from either end of the sidewalk',()=>{
  for(const light of [false,true]){
    const {machines,get}=dispensers(light);
    const names=['PEPSI','Diet Pepsi','WILD CHERRY','Mountain Dew','ROOT BEER','ORANGE','LEMON LIME','SPRING WATER'];
    for(const x of [4.4,5.5])for(const [i,name] of names.entries()){
      const from=new THREE.Vector3(x,1.724,25.36);
      const button=new THREE.Vector3(4.983,1.343-i*.082,26.537);
      machines.select(new THREE.Ray(from,button.sub(from).normalize()));
      assert.equal(machines.drink,name);
      assert.equal(machines.use('soda',2,false),name);
      assert.equal(get('can').visible,false);
      machines.update(2.28,false);
      const can=get('can'),drop=can.position.y;
      assert.equal(can.visible,true);
      machines.update(3,false);
      assert.ok(can.position.y<drop && Math.abs(can.position.y-.294)<.001);
      assert.ok(can.position.z<26.5 && can.position.z>26.4);
    }
    machines.reset();
    assert.equal(get('can').visible,false);
    machines.use('soda',4,true);
    assert.equal(get('can').visible,true);
  }
});

test('both gumball machines return the coin, handle reduced motion and clear on rewind',()=>{
  const {machines,get}=dispensers(false);
  machines.use('gum',1,false,0,0);
  machines.update(1.23,false);
  assert.notEqual(get('crank 0').rotation.z,get('crank 1').rotation.z);
  assert.equal(get('quarter 0').visible,false);
  machines.update(1.97,false);
  assert.equal(get('candy 0').visible,true);
  assert.equal(get('quarter 0').visible,true);
  assert.equal(get('candy 1').visible,false);
  machines.use('gum',2,true,1,1);
  assert.equal(get('candy 1').visible,true);
  assert.equal(get('quarter 1').visible,true);
  assert.notEqual(get('candy 1').material.color.getHex(),get('candy 0').material.color.getHex());
  machines.reset();
  for(const bay of [0,1]){
    assert.equal(get('quarter '+bay).visible,false);
    assert.equal(get('candy '+bay).visible,false);
    assert.equal(get('crank '+bay).rotation.z,Math.PI/2);
  }
  assert.equal(window.GosterCedarRiver.bounds(-15.4,26.7),false);
});
