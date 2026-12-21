import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

// A small joint fixture in metres. Exercises the same solver without loading
// a real customer's installation or depending on GPU support in CI.
function rig(driver=false) {
  const group = new T.Group(), scene = new T.Scene(), camera = new T.PerspectiveCamera();
  const bones = {};
  function joint(name,parent,x=0,y=0,z=0) {
    const b=new T.Bone();
    b.position.set(x,y,z);
    b.name=name;
    bones[name]=b;
    (bones[parent] || group).add(b);
  }
  joint('hips','',0,.905,-.014);
  let parent='hips';
  for(const [name,h] of [['spine',.085],['spine2',.13],['spine3',.15],['chest',.13],['neck',.112],['head',.051]]){
    joint(name,parent,0,h,name==='spine'?-.011:0);
    parent=name;
  }
  for (const side of ['L','R']) {
    const s=side==='L'?1:-1;
    joint('thigh'+side,'hips',s*.094,.02,0);
    joint('shin'+side,'thigh'+side,s*.036,-.4073,.0107);
    joint('foot'+side,'shin'+side,s*.0402,-.3883,.0088);
    joint('toe'+side,'foot'+side,s*.0022,-.0883,.1496);
    joint('arm'+side,'chest',s*.182,.045,0);
    joint('fore'+side,'arm'+side,s*.0818,-.179,.0028);
    joint('hand'+side,'fore'+side,s*.1747,-.2428,.1005);
    for(const name of ['index','middle','ring','small','thumb']){
      joint(name+'1'+side,'hand'+side,s*.057,-.0997,.0526);
      joint(name+'2'+side,name+'1'+side,s*.0021,-.0464,.0183);
      joint(name+'3'+side,name+'2'+side,-s*.0025,-.0311,.0012);
    }
  }
  const skeleton=new T.Skeleton(Object.values(bones));
  const mesh=()=>new T.Mesh(new T.SphereGeometry(.08,12,9),new T.MeshStandardMaterial());
  const body=mesh(),head=mesh(),mouth=mesh();
  body.skeleton=skeleton;
  for(const [part,names] of [[head,['blink','brows','corners','cheeks','jaw','press','pucker','lower','upper']],[mouth,['jaw','jawWide']]]){
    part.geometry.morphAttributes.position=names.map(name=>{
      const a=part.geometry.attributes.position.clone();a.name=name;return a;
    });
  }
  group.userData={bones,body,head,mouth};
  const ctx=new Proxy({},{get:(_,key)=>key==='measureText'?()=>({width:30}):()=>ctx});
  const window={},document={createElement:()=>({getContext:()=>ctx})};
  runInNewContext(readFileSync(new URL('../dist/cedar-people.js',import.meta.url),'utf8'),{window,document});
  if(driver){
    for(const name of ['returns','story','river']){
      runInNewContext(readFileSync(new URL('../dist/cedar-'+name+'.js',import.meta.url),'utf8'),{window});
    }
    scene.fog=new T.FogExp2(0,.01);
    const river=window.GosterCedarRiver.create({scene,THREE:T,own:x=>x,
      texture:()=>new T.Texture(),sun:{value:1},light:false,
      air:{color:new T.Color()},warm:{color:new T.Color()},shapes:{wagon:[]},
      halo:{},spill:{},pool:{},showers:{},traffic:{value:new T.Vector4()},
      cars:[],finishes:[],shiny:[],duskLight:{},ground:-.108});
    river.dress(group,camera);
    return {scene,river};
  }
  const cast=window.GosterPeople.create({THREE:T,scene,own:x=>x,group,camera});
  const act=(id,frame,context={},browse=0,distance=2,steer=0,motion={})=>{
    camera.position.set(0,1.61,distance);
    cast.begin();
    const ok=cast.person(id,0,0,motion.z||0,motion.turn||0,motion.phase||0,motion.speed||0,motion.rain??id===3,1,frame/60,steer,-1,browse,context);
    cast.end();
    assert.ok(ok);
    scene.updateMatrixWorld(true);
    return scene.getObjectByName('Cedar pedestrian '+id);
  };
  return act;
}

test('the real driver path lifts both shoes across the sill without snapping a joint',()=>{
  const {scene,river}=rig(true);
  const eye=new T.Vector3(-3.58,1.6,13.5), vertex=new T.Vector3();
  for(const start of [15,41.02]){
    const previous=new Map();
    let crossings=0;
    for(let i=0;i<=309;i++){
      const t=start+i/120;
      river.filming(t,false);river.update(t*1000,eye,false,null);
      scene.updateMatrixWorld(true);
      const actor=scene.getObjectByName('Cedar pedestrian 0');
      for(const side of ['L','R']){
        const ankle=actor.getObjectByName('foot'+side);
        const position=ankle.getWorldPosition(new T.Vector3());
        if(previous.has(side))assert.ok(position.distanceTo(previous.get(side))*120<4.3,'ankle speed at '+t);
        previous.set(side,position);
        for(const x of [-.055,.055])for(const z of [-.062,0,.13,.21]){
          vertex.set(x,-.1294,z).applyMatrix4(ankle.matrixWorld);
          if(vertex.x< -2.128&&vertex.x> -2.292&&vertex.z>12.25&&vertex.z<13.39){
            assert.ok(vertex.y>.232,'sill at '+t);
            crossings++;
          }
        }
        assert.ok(position.y>.001,'ankle below grade at '+t);
      }
    }
    assert.ok(crossings>0);
  }
});

test('independent terrain heights, roll and a continuous far silhouette',()=>{
  const act=rig(),ground=(x,z)=>x*.12+z*.07;
  const actor=act(0,0,{ground});
  const feet=['L','R'].map(side=>actor.getObjectByName('foot'+side));
  const heights=feet.map(foot=>foot.getWorldPosition(new T.Vector3()).y);
  assert.ok(heights[0]-heights[1]>.038);
  for(const foot of feet){
    const normal=new T.Vector3(0,1,0).transformDirection(foot.matrixWorld);
    assert.ok(normal.x<-.09&&normal.z<-.05);
  }
  assert.equal(act(0,1,{},0,24),actor);
  assert.ok(actor.visible);
});

test('shopper answers only in view and returns to a closed mouth',()=>{
  const act=rig();
  const face=a=>a.children.find(c=>c.morphTargetDictionary?.blink!==undefined);
  const chat={speech:'oooooo',talking:true};
  let peak=0;
  for(let i=0;i<160;i++){
    const actor=act(1,i,{...chat,remaining:2.5-i/60,visible:i>=30});
    const jaw=face(actor).morphTargetInfluences[4];
    if(i<30||i>=150)assert.equal(jaw,0);
    peak=Math.max(peak,jaw);
  }
  assert.ok(peak>.4);
});

test('driver turns both wrists with the rack and reverses the input',()=>{
  const act=rig();
  const positions=angle=>{
    const actor=act(0,1,{steering:angle},0,2,1);
    return ['L','R'].map(side=>actor.getObjectByName('hand'+side).getWorldPosition(new T.Vector3()).y);
  };
  const left=positions(-.26),right=positions(.26);
  assert.ok((left[0]-right[0])*(left[1]-right[1])<-.001);
});

test('the operating fingertip meets the dryer while the wrist stays articulated',()=>{
  const act=rig(),target=[-.03,1.23,.47];
  let actor;
  for(let i=0;i<225;i++)actor=act(1,i,{target},i/60);
  const finger=actor.getObjectByName('middle3R').localToWorld(new T.Vector3(0,-.024,0));
  assert.ok(finger.distanceTo(new T.Vector3(...target))<.015);
});

test('both feet finish a stop and pivot without releasing a contact in a single frame',()=>{
  const act=rig();
  for(let trial=0;trial<5;trial++){
    let z=0,last,worst=0;
    for(let i=0;i<120;i++){
      const t=i/60,speed=Math.min(1,Math.max(0,1-(t-.36)*3));
      z+=speed/60;
      const turn=Math.PI*Math.max(0,Math.min(1,(t-1.02)/.74));
      const actor=act(1,trial*180+i,{talking:t>1},0,2,0,{z,phase:z+.1235*trial,speed,turn});
      const feet=['L','R'].map(side=>actor.getObjectByName('foot'+side).localToWorld(new T.Vector3(0,-.1294,0)));
      if(last&&t>.38)worst=Math.max(worst,...feet.map((v,j)=>v.distanceTo(last[j])));
      last=feet;
    }
    assert.ok(worst<.06,'ankle changed by '+worst+' metres');
  }
});

test('the umbrella handle keeps its diameter through the opening and closing motion',()=>{
  const act=rig();
  let first;
  for(let i=0;i<155;i++){
    const actor=act(3,i,{},0,2,0,{rain:i>0&&i<94});
    const frame=actor.children.find(g=>g.userData.panels);
    if(i===0)continue;
    assert.equal(frame.scale.x,1);
    assert.equal(frame.scale.z,1);
    if(i===3)first=frame.userData.panels.scale.x;
    if(i===63)assert.ok(frame.userData.panels.scale.x>first*8);
    if(i===154)assert.equal(frame.visible,false);
  }
});
