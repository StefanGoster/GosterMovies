import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import * as T from 'three';

// Bind-frame landmarks only, independent of installed art or a GPU.
function fixture(){
  const group=new T.Group(),scene=new T.Scene(),camera=new T.PerspectiveCamera();
  const bones={};
  function bone(id,parent,x,y,z){
    const b=bones[id]=new T.Bone();
    b.name=id;b.position.set(x,y,z);(bones[parent]||group).add(b);
  }
  bone('hips','',0,.905,-.014);bone('spine','hips',0,.085,-.011);
  bone('spine2','spine',0,.13,0);bone('spine3','spine2',0,.15,0);bone('chest','spine3',0,.13,0);bone('neck','chest',0,.112,0);bone('head','neck',0,.051,0);
  for(const side of ['L','R']){
    const s=side==='L'?1:-1;
    bone('thigh'+side,'hips',s*.094,.02,0);
    bone('shin'+side,'thigh'+side,s*.036,-.4073,.0107);
    bone('foot'+side,'shin'+side,s*.0402,-.3883,.0088);
    bone('toe'+side,'foot'+side,s*.0022,-.0883,.1496);
    bone('arm'+side,'chest',s*.182,.045,0);
    bone('fore'+side,'arm'+side,s*.0818,-.179,.0028);
    bone('hand'+side,'fore'+side,s*.1747,-.2428,.1005);
    for(const [digit,x,y,z] of [['thumb',.026,-.081,.081],['index',.057,-.1,.053],
      ['middle',.049,-.099,.079],['ring',.046,-.099,.031],['small',.031,-.098,.014]]){
      bone(digit+'1'+side,'hand'+side,s*x,y,z);
      bone(digit+'2'+side,digit+'1'+side,.002*s,digit==='thumb'?-.006:-.046,.018);
      bone(digit+'3'+side,digit+'2'+side,-.002*s,-.031,.001);
    }
  }
  const mesh=()=>new T.Mesh(new T.SphereGeometry(.08,12,9),new T.MeshStandardMaterial());
  const head=mesh(),body=mesh();
  body.skeleton=new T.Skeleton(Object.values(bones));
  head.geometry.morphAttributes.position=['blink','brows','corners','cheeks','jaw','press','pucker','lower','upper']
    .map(name=>Object.assign(head.geometry.attributes.position.clone(),{name}));
  group.userData={body,head,bones};
  const ctx=new Proxy({},{get:()=>()=>ctx});
  const window={},document={createElement:()=>({getContext:()=>ctx})};
  for(const file of ['people','motors','cabin','returns','story','river'])
    runInNewContext(readFileSync(new URL('../dist/cedar-'+file+'.js',import.meta.url),'utf8'),{window,document});
  const own=x=>x,texture=()=>new T.Texture();
  const cast=window.GosterPeople.create({THREE:T,scene,own,group,camera});
  const say=(id,t,context={})=>{
    camera.position.set(0,1.61,14);cast.begin(camera.position,.75);
    cast.person(id,0,0,13,0,0,0,false,1,t,0,-1,0,context);
    cast.end();scene.updateMatrixWorld(true);
    return scene.getObjectByName('Cedar pedestrian '+id);
  };
  return {scene,say,window,group,own,texture,camera};
}

test('vowel nuclei hold, punctuation breathes and an interrupted sentence releases over several frames',()=>{
  const {say}=fixture();
  const jaw=(i,active=true)=>say(1,i/60,{talking:active,speech:'Oh. Oh.',remaining:3-i/60})
    .children.find(p=>p.morphTargetDictionary?.jaw!==undefined).morphTargetInfluences[4];
  const frames=Array.from({length:100},(_,i)=>jaw(i));
  assert.ok(frames[12]>.38 && frames[60]<.01 && frames[97]>.35);
  const first=jaw(100,false);
  assert.ok(first>0&&first<frames[99]);
  assert.ok(jaw(101,false)<first);
  for(let i=102;i<125;i++)jaw(i,false);
  assert.equal(jaw(125,false),0);
});

test('reflected accessories follow the head and cuffs blend forearm and wrist',()=>{
  const {scene,say}=fixture();
  for(const [id,part] of ['visor','spectacles','headphones'].entries()){
    const actor=say(id,0),mirror=scene.getObjectByName('Pavement reflection '+id);
    const name='Cedar '+part;
    assert.ok(mirror.getObjectByName(name).matrix.equals(actor.getObjectByName(name).matrixWorld));
    const cuff=actor.getObjectByName('Cedar knit cuff L');
    const weights=cuff.geometry.attributes.skinWeight;
    assert.ok(cuff.isSkinnedMesh&&weights.array.some(n=>n>0&&n<1));
    for(let i=0;i<weights.count;i++)assert.ok(Math.abs(weights.getX(i)+weights.getY(i)-1)<1e-6);
  }
});

test('the first step, return to the inner pull and cap stay below the old speed spikes',()=>{
  const {scene,group,own,texture,camera,window}=fixture();
  scene.fog=new T.FogExp2(0,.01);
  const river=window.GosterCedarRiver.create({scene,THREE:T,own,texture,sun:{value:1},light:false,
    air:{color:new T.Color()},warm:{color:new T.Color()},shapes:{wagon:[]},halo:{},spill:{},pool:{},
    showers:{},traffic:{value:new T.Vector4()},cars:[],finishes:[],shiny:[],duskLight:{},ground:-.108});
  camera.position.set(-3.75,1.5,13.76);river.dress(group,camera);
  for(const [begin,end,part,offset,limit] of [[17.1,17.52,'footL',[],3.3],
    [42.1,43.42,'handL',[.043,-.077,.046],2],[42.1,43.42,'head',[0,.277,.01],2.85]]){
    let previous;
    for(let t=begin;t<end;t+=1/120){
      river.filming(t,false);river.update(t*1000,camera.position,true,null);
      const actor=scene.getObjectByName('Cedar pedestrian 0');
      const mark=actor.getObjectByName(part).localToWorld(new T.Vector3(...offset));
      if(previous)assert.ok(mark.distanceTo(previous)*120<limit,part+' at '+t);
      previous=mark;
    }
  }
  const paper=scene.getObjectByName('The River Record').geometry.attributes.position;
  assert.ok(paper.count>100);
  assert.ok(new Set(Array.from({length:paper.count},(_,i)=>paper.getZ(i))).size>10);
});


test('a shoulder turn moves the upper belt while both pillar and buckle stay fixed',()=>{
  const {window,texture,own}=fixture();
  window.GosterStoreMaterials={body:()=>new T.MeshStandardMaterial()};
  const group=new T.Group(),g=new T.BufferGeometry(),motors=window.GosterMotors;
  g.setAttribute('position',new T.Float32BufferAttribute([-.36,1,.79,.23,1,.79,.22,1.18,.71],3));
  g.setAttribute('uv',new T.Float32BufferAttribute([.25,.5,.25,.5,.25,.5],2));
  g.setIndex([0,1,2]);g.computeVertexNormals();
  const material=new T.MeshStandardMaterial();material.name='parts';
  group.add(new T.Mesh(g,material));
  motors.create({THREE:T,own,texture,light:false,reflections:{showers:{value:0}}}).fit(group,'volvo240',true);
  const car={};motors.fitDriver(group)(45.4,null,true,car);
  const web=group.getObjectByName('Driver three-point webbing').geometry.attributes.position;
  const point=i=>new T.Vector3().fromBufferAttribute(web,i);
  const anchor=point(3),tongue=point(web.count-4),shoulder=point(59);
  motors.guideFor(car)(.159,1.062,-.524);
  assert.ok(shoulder.distanceTo(point(59))>.05);
  assert.equal(anchor.distanceTo(point(3)),0);
  assert.equal(tongue.distanceTo(point(web.count-4)),0);
  const carpet=group.getObjectByName('Passenger compartment');
  for(const z of [-.58,-.35,-.19,.31,.57]){
    const ray=new T.Raycaster(new T.Vector3(.687,.147,z),new T.Vector3(0,-1,0));
    const hit=ray.intersectObject(carpet)[0];
    assert.ok(hit&&hit.distance<.07,'missing firewall overlap at '+z);
  }
});
