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
    assert.ok(!shops.allows(x,45.28));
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

// A clear spot near a clue is not sufficient if a new fixture closes its
// aisle. Start at the open door, stepping 10 cm without cutting corners.
function connectedToDoor(shops,i,from){
  const middle=centre(i);
  shops.update(100+i,{x:middle+.7625,z:27.31},true);
  const todo=[[8,0]],seen=new Set();
  for(let k=0;k<todo.length;k++){
    const [a,b]=todo[k];
    if(Math.abs(a)>31||b<0||b>180)continue;
    const cell=b*64+a;
    if(seen.has(cell))continue;
    seen.add(cell);
    const x=middle+a/10,z=27.4+b/10;
    if(!shops.allows(x,z))continue;
    if(Math.hypot(from.x-x,from.z-z)<.08)return true;
    todo.push([a-1,b],[a+1,b],[a,b-1],[a,b+1]);
  }
  return false;
}

test('each circuit is reachable from the floor, repeat finds count once and the first shop matters',()=>{
  const shops=fixture();
  const stops=[
    [2,'sleeve',.683,1.37,7.64,-.715,7.3],[0,'arcade',2.37,1.49,9.17,.82,9.17],
    [1,'order27',-.92,1.31,16.07,-.84,15],[3,'cycle',0,1.368,10.96,0,9.55],
    [4,'minilab',1.64,1.471,16.858,1.29,14.98],[5,'fuse',-.382,1.543,17.597,-.381,16.4]
  ];
  let result;
  for(const [i,id,x,y,z,fromX,fromZ] of stops){
    const from=new THREE.Vector3(centre(i)-fromX,1.62,27.4+fromZ);
    const target=new THREE.Vector3(centre(i)-x,y,27.4+z);
    const ray=new THREE.Ray(from,target.sub(from).normalize());
    assert.ok(shops.allows(from.x,from.z),id);
    assert.ok(connectedToDoor(shops,i,from),names[i]+' aisle to '+id);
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

test('a washer only offers its controls on the service side of the island',()=>{
  const shops=fixture();
  for(const [y,id] of [[1.368,'cycle'],[.79,'laundry']]){
    for(const [x,z,front] of [[-.15,39.93,false],[1.69,39.56,false],[-.15,37.19,true]]){
      const from=new THREE.Vector3(x,1.62,z);
      assert.ok(shops.allows(x,z));
      const ray=new THREE.Ray(from,new THREE.Vector3(-.15,y,38.36).sub(from).normalize());
      assert.equal(shops.hit(ray,2.62),front?id:'');
    }
  }
});

test('the sleeve and turntable move independently and rewind clears the entire circuit',()=>{
  const scene=new THREE.Scene(),scores=[],circuit={value:0};
  const shops=build({THREE,scene,own:x=>x,texture:(w,h)=>{
    const map=new THREE.Texture();
    if(w===480&&h===640)scores.push(map);
    return map;
  },materials:{},riverHour:{value:12},circuit,sun:{value:1},light:false});
  const get=name=>scene.getObjectByName(name);
  const score=scores.find(map=>map.repeat.y===.25);
  const sleeve=get('Test pressing sleeve'),disc=get('Tower test pressing'),pilot=get('CROSSING pilot');
  const origin=sleeve.position.clone(),off=pilot.material.color.getHex();
  let time=0;
  const advance=(x,count)=>{for(let i=0;i<count;i++)shops.update(time+=100,{x,z:38},false);};
  const use=(x,z,target,id)=>{
    const eye=new THREE.Vector3(x,1.62,z);
    assert.ok(shops.allows(x,z));
    const ray=new THREE.Ray(eye,target.clone().sub(eye).normalize());
    assert.equal(shops.hit(ray,2.62),id);
    shops.inspect(id);
  };
  advance(6,1);
  use(6.865,34.70,new THREE.Vector3(5.467,1.37,35.04),'sleeve');
  advance(6,21);
  assert.ok(sleeve.position.y>origin.y+.12);
  assert.equal(disc.rotation.x,0);
  use(5.945,42.38,disc.position,'acetate');
  advance(6,21);
  assert.equal(disc.rotation.x,Math.PI);
  advance(6,21);
  assert.ok(sleeve.position.equals(origin));
  assert.equal(shops.collected,1);
  shops.inspect('arcade');shops.inspect('order27');advance(18,4);
  assert.equal(score.offset.y,.25);
  shops.inspect('portrait');advance(-6,26);
  assert.ok(get('Passport proof 2').visible);
  shops.inspect('cycle');shops.inspect('fuse');
  advance(-12,18);
  assert.equal(pilot.material.color.getHex(),off);
  advance(-12,7);
  assert.notEqual(pilot.material.color.getHex(),off);
  assert.equal(circuit.value,1);
  assert.match(shops.inspect('fuse')[1],/pizza box/);
  shops.rewind();
  assert.equal(pilot.material.color.getHex(),off);
  assert.equal(circuit.value,0);
  assert.equal(shops.collected,0);
  assert.equal(disc.rotation.x,0);
  assert.equal(score.offset.y,.75);
  assert.equal(get('Passport proof 1').visible,false);
  assert.equal(get('Passport proof 2').visible,false);
  assert.ok(Math.abs(get('03 red sock').rotation.z)<1e-6);
  advance(6,20);
  assert.equal(disc.rotation.x,0);
});

test('the market leaves clear both shoulders before the gap permits passage',()=>{
  const scene=new THREE.Scene();
  const market=window.GosterMarket.build({
    THREE,scene,own:x=>x,texture:()=>new THREE.Texture(),shown:()=>({}),sign:()=>({}),
    quad(){},frame:()=>({box(){},wall(){},at:(u,y,d)=>[-d,y,u]})
  });
  const sensor={x:30.7,z:3.5},leaf=scene.children.find(o=>o.isGroup);
  const x=leaf.position.x;
  market.update(0,sensor,false);
  assert.equal(market.allows(x,3.5),false);
  assert.equal(market.allows(x-.2,3.5),false);
  for(let ms=10;ms<=330;ms+=10){
    market.update(ms,sensor,false);
    const stile=leaf.children.find(o=>o.position.z>0);
    const half=3.5-leaf.position.z-stile.position.z-stile.scale.z/2;
    for(const offset of [0,.14,.36,.53,.55])for(const s of [-1,1])
      assert.equal(market.allows(x,3.5+s*offset),half>=.247+offset,'gap at '+ms+' ms, offset '+s*offset);
  }
  assert.ok(market.allows(x,4.05));
  assert.ok(!market.allows(x,4.1));
  market.update(390,{x:41,z:3.5},true);
  assert.equal(market.allows(x,3.5),false);
});

test('the forecourt reaches the cooler without crossing a pump or passing through glass',()=>{
  const {allows}=window.GosterMarket;
  for(let x=18.36;x<19.45;x+=.025)assert.ok(window.GosterCedarRiver.bounds(x,11));
  for(let x=19.46;x<29.6;x+=.025)assert.ok(allows(x,11));
  for(let z=11;z>3.5;z-=.025)assert.ok(allows(29.6,z));
  for(let x=29.6;x<41.35;x+=.025)assert.ok(allows(x,3.5));
  // Walk the perimeter, both cross aisles and the full length of the shop.
  for(const z of [-.91,3.5,7.52])for(let x=33.1;x<=41.31;x+=.05)assert.ok(allows(x,z));
  for(const x of [32.32,34.22,36.82,40.96])for(let z=-.5;z<7.52;z+=.05)assert.ok(allows(x,z));
  for(const [x,z] of [[33.19,.72],[27.3,5.8],[27.3,7.8],[23.6,3.4],[31.65,5.6],[41.61,3.5],[34.92,6.1],[35.25,1.22],[38.48,1.24],[38.48,5.79]])assert.ok(!allows(x,z));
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
      const other=new THREE.Vector3(4.983,1.343-((i+1)%names.length)*.082,26.537);
      machines.select(new THREE.Ray(from,other.sub(from).normalize()));
      assert.equal(machines.busy,true);
      assert.equal(machines.use('soda',2.29,false),name);
      assert.equal(machines.take(),false);
      assert.equal(can.visible,true);
      machines.update(3,false);
      assert.ok(can.position.y<drop && Math.abs(can.position.y-.294)<.001);
      assert.ok(can.position.z<26.5 && can.position.z>26.4);
      assert.equal(machines.busy,true);
      assert.equal(machines.drink,name);
      assert.equal(machines.take(),true);
      assert.equal(machines.busy,false);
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

test('the tray can be emptied once and each turn depletes only one pellet',()=>{
  for(const light of [false,true]){
    const {get,machines}=dispensers(light);
    machines.use('soda',1,false);
    machines.update(1.4,false);assert.ok(!machines.take());
    machines.update(2,false);
    const eye=new THREE.Vector3(5.2,1.45,25.3), ray=new THREE.Ray(eye,get('can').position.clone().sub(eye).normalize());
    assert.ok(machines.inTray(ray,3.7));assert.ok(machines.take());assert.ok(!machines.take());
    assert.ok(!get('can').visible&&!machines.inTray(ray,3.7));
    const pellets=get('reserve'), matrix=new THREE.Matrix4();
    const count=()=>{let total=0;for(let i=0;i<pellets.count;i++){
      pellets.getMatrixAt(i,matrix);if(matrix.elements[0]>0)total++;
    }return total};
    const full=count();
    for(let turn=0;turn<16;turn++){
      machines.use('gum',turn+1,turn%3===0,turn%2,turn%3);machines.update(turn+2,false);
      assert.equal(count(),full-turn-1);
    }
    machines.reset();assert.equal(count(),full);
  }
});
