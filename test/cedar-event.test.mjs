import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import * as THREE from 'three';

function build(saved) {
  const window={localStorage:{getItem:()=>saved||null,setItem:(key,value)=>{saved=value;}}};
  for(const name of ['returns','story','river'])
    vm.runInNewContext(readFileSync(new URL('../dist/cedar-'+name+'.js',import.meta.url),'utf8'),{window});
  const scene=new THREE.Scene();
  scene.fog=new THREE.FogExp2(0,.01);
  const words=[];
  const brush={fillRect(){},fillText(line){words.push(line);},save(){},restore(){}};
  const river=window.GosterCedarRiver.create({scene,THREE,own:x=>x,
    texture:()=>new THREE.Texture({getContext:()=>brush,width:896,height:504}),
    sun:{value:1},light:false,air:{color:new THREE.Color()},warm:{color:new THREE.Color()},
    shapes:{wagon:[]},halo:{},spill:{},pool:{},showers:{},traffic:{value:new THREE.Vector4()},
    cars:[],finishes:[],shiny:[],duskLight:{},ground:-.108});
  const step=(ms,x=4,z=16)=>river.update(ms,new THREE.Vector3(x,1.52,z),true,null);
  const cast=[];
  function dress(){
    window.GosterPeople={create:()=>({begin(){cast.length=0;},end(){},person(...args){cast.push(args);return true;}})};
    river.dress();
  }
  return {river,step,scene,words,dress,cast,save:()=>saved};
}

test('the directory follows the actual phone hours, print pickup and return to Gost',()=>{
  const {river}=build();
  const read=id=>river.act(id,true,null)[1];
  assert.match(read('tower'),/10 pm and 6 am/);
  read('car');river.wait(true);read('phone');
  assert.match(read('tower'),/Pickup any hour/);
  river.wait(true);river.wait(true);
  assert.equal(river.hour,12);
  read('photo');
  assert.match(read('tower'),/Show Gost/);
});

test('the lid clue has a reachable answer on the running projector at both screenings',()=>{
  for(const c of ['0000000000','00000000000','00000000011']){
    const {river,step,scene,words}=build(JSON.stringify({v:1,ending:'send',previous:'',c,open:false,night:{ending:'send',trace:'watch'}}));
    step(0);
    const box=scene.getObjectByName('Projector case').getWorldPosition(new THREE.Vector3());
    const eye=new THREE.Vector3(22.72,1.52,14.86);
    assert.equal(river.atScreen(eye.x,eye.z),false);
    const ray=new THREE.Ray(eye,box.sub(eye).normalize());
    assert.equal(river.hit(ray,1.65),'projector');
    assert.equal(river.hit(ray,.5),'');
    const knock=()=>river.act('projector',true,null);
    if(c.length===10){
      assert.match(knock()[1],/Wait for the reels/);
      continue;
    }
    if(c[10]==='0'){
      assert.match(knock()[0],/Kit/);
      for(let i=1;i<=54;i++)step(i*100,22.72,14.86);
    }else{
      assert.match(river.prompt('projector'),/Start/);
      assert.match(knock()[0],/Motor/);
      assert.match(river.prompt('projector'),/Focus/);
      assert.match(knock()[0],/focus/);
    }
    assert.equal(knock()[0],'One knock');
    for(let i=55;i<=145;i++)step(i*100);
    assert.equal(knock()[0],'One knock');
    step(14600);
    assert.match(knock()[0],/Two knocks/);
    step(14700);
    assert.ok(words.some(line=>line.includes('made it home')));
    assert.equal(river.trail.completed,11);
  }
});

test('reduced motion still advances schedules, including after a manual wait',()=>{
  const {river,step}=build();
  step(0);
  for(let i=0;i<3;i++)river.wait(true);
  assert.equal(river.hour,12);
  const start=river.hour;
  for(let i=1;i<=40;i++)step(i*100);
  assert.ok(river.hour>start);
  assert.ok(river.state.seconds>3.99);
  assert.ok(river.customers[1].next<0);
});

function screeningSave(c){return JSON.stringify({v:1,ending:'send',previous:'',c,open:false,night:{ending:'send',trace:'watch'}});}
test('ten reel ports stay open through both beveled flanges, including mid-spin',()=>{
  const {scene,step,river}=build(screeningSave('00000000111'));
  step(0);river.act('projector',false,null);
  river.update(100,new THREE.Vector3(22.5,1.512,14.73),false,null);
  scene.updateMatrixWorld(true);
  const plates=scene.getObjectsByProperty('name','Projector reel flange');
  assert.equal(plates.length,4);
  for(const axle of new Set(plates.map(p=>p.parent))){
    assert.ok(axle.rotation.x>0);
    const through=(a,r)=>{
      const origin=axle.localToWorld(new THREE.Vector3(-.08,r*Math.sin(a),-r*Math.cos(a)));
      return new THREE.Raycaster(origin,new THREE.Vector3(1,0,0),0,.16).intersectObject(axle).length;
    };
    for(let j=0;j<5;j++){
      assert.equal(through(j*2*Math.PI/5,.095),0);
      assert.ok(through(j*2*Math.PI/5,.148)>=2);
    }
  }
});
test('the moving lens projects the visitor only between the film and machine',()=>{
  const {scene,step,river}=build(screeningSave('00000000111'));
  step(0);river.act('projector',true,null);
  const mask=scene.getObjectByName('Projector silhouettes');
  const centroid=()=>{
    assert.ok(mask.visible);
    const {width,data}=mask.material.map.image;
    let weight=0,x=0;
    for(let i=0;i<data.length;i+=4){weight+=data[i+3];x+=data[i+3]*((i/4)%width);}
    return x/weight;
  };
  step(100,22.3,11.8);const left=centroid();
  step(200,22.95,11.8);assert.ok(centroid()>left+42);
  for(const [x,z] of [[22.72,14.8],[22.72,10.3],[20.1,12.1]]){
    step(300,x,z);assert.equal(mask.visible,false);
  }
});
test('the crowd clips only the outer edge of the lit fabric and clears on rewind',()=>{
  const {scene,step,river,dress}=build(screeningSave('00000000111'));
  dress();step(0);
  const mask=scene.getObjectByName('Projector silhouettes');
  assert.equal(mask.visible,false);
  river.act('projector',true,null);
  step(100,22.66,15.28);
  assert.equal(mask.visible,true);
  const {width,data}=mask.material.map.image;
  const ink=[];
  for(let i=0;i<data.length;i+=4)if(data[i+3])ink.push((i/4)%width);
  assert.ok(ink.length>0&&Math.min(...ink)>.88*width);
  river.act('car',true,null);
  step(200,22.66,15.28);
  assert.equal(mask.parent.visible,false);
});
test('either saved seat can be selected on a private or public night from a clear approach',()=>{
  for(const cut of ['00000000000','00000000111']){
    const {river,step,dress}=build(screeningSave(cut));dress();step(0);
    for(const [i,x,z] of [[0,21.89,12.44],[1,22.91,12.46]]){
      const from=new THREE.Vector3(x,1.512,z-.854);
      const ray=new THREE.Ray(from,new THREE.Vector3(x,.35,z).sub(from).normalize());
      assert.equal(river.atScreen(from.x,from.z),false);
      assert.equal(river.hit(ray,.7),'');
      const id=river.hit(ray,2.2);
      assert.equal(id,'seat'+i);assert.match(river.prompt(id),/Sit in/);
      const {eye,target}=river.screenSeat(id);
      assert.ok(eye.y<1.2&&Math.abs(eye.x-x)<1e-5&&eye.z>z&&target.z<11);
    }
    river.act('car',true,null);step(100);assert.equal(river.screenSeat('seat0'),null);
  }
});
test('Kit arrives for a private show, waits for a clear path and operates the switch',()=>{
  const {river,step,cast,dress}=build(screeningSave('00000000000'));
  dress();step(0);
  const actor=()=>cast.find(a=>a.at(-1).slot==='screening Kit');
  const start=actor()[1];
  for(let i=1;i<=55;i++)step(i*100,21.44,14.16);
  assert.ok(actor()[1]>start&&actor()[1]<21);
  assert.match(river.prompt('projector'),/Kit/);
  for(let i=56;i<=112;i++)step(i*100,22.72,14.86);
  assert.equal(cast.filter(a=>a.at(-1).slot?.startsWith('screening')).length,1);
  assert.ok(actor()[12]>2&&actor()[12]<5);
  assert.ok(Math.abs(actor()[13].target[0]-22.547)<.0001);
  assert.equal(river.needsPrint,true);
  assert.equal(river.act('projector',false,null)[0],'One knock');
});
test('each watcher has a separate costume, solid silhouette, glance and story response',()=>{
  const {river,step,dress,cast}=build(screeningSave('00000000011'));
  dress();step(0);
  const people=cast.filter(a=>a.at(-1).costume);
  assert.equal(new Set(people.map(a=>a.at(-1).costume)).size,4);
  const lines=new Set();
  for(const [,x,y,z,,,,,s,,,,,context] of people){
    const eye=new THREE.Vector3(x,1.52,z-.85);
    const ray=new THREE.Ray(eye,new THREE.Vector3(x,y+1.68*s,z).sub(eye).normalize());
    const id=river.hit(ray,1.75);
    assert.match(river.prompt(id),/Whisper/);
    assert.equal(river.atScreen(x,z),true);
    lines.add(river.act(id,true,null)[1]);
    step(100,x,z-.85);
    assert.equal(cast.find(a=>a.at(-1).slot===context.slot).at(-1).talking,true);
  }
  assert.equal(lines.size,4);
});
test('focus survives reload and the same full cut plays with or without a live negative',()=>{
  const fresh=build(screeningSave('00000000111'));
  fresh.step(0);
  const press=()=>fresh.river.act('projector',true,null);
  press();fresh.step(0);
  assert.ok(fresh.words.includes('TURN LENS TO FOCUS'));
  press();
  const resumed=build(fresh.save());
  for(const {step,words,river} of [fresh,resumed]){
    words.length=0;
    for(let i=0;i<=250;i++)step(i*100);
    assert.equal(words.filter(s=>s==='The other side').length,2);
    assert.ok(words.includes('The phone rang twice.'));
    assert.ok(words.includes('His coat went around me.'));
    assert.ok(words.includes('He kept the light on.'));
    assert.equal(river.trail.completed,11);
    river.act('car',true,null);step(25100);
    assert.equal(river.atScreen(22.72,13.88),false);
  }
  assert.deepEqual(fresh.words,resumed.words);
});

test('the choice at the papers changes the screening in the world and reserves only its footprint',()=>{
  for (const c of ['000000000','00000000000','00000000011']) {
    const {river,step,scene}=build(JSON.stringify({v:1,ending:'send',previous:'',c,open:false,night:{ending:'send',trace:'watch'}}));
    step(0);
    const rig=scene.getObjectByName('Side B • detour screening');
    assert.equal(!!rig,c.length>9);
    assert.equal(river.atScreen(22.4,10.75),!!rig);
    assert.equal(river.atScreen(22.4,16),false);
    if(rig){
      assert.equal(river.screening.invited,c[9]==='1');
      assert.equal(river.screening.operator,c[10]==='1'?'player':'kit');
      assert.equal(river.atScreen(22.4,12.42),!river.screening.invited);
      assert.equal(river.atScreen(22.72,13.88),true);
    }
  }
});
