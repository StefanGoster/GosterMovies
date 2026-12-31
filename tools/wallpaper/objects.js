// Optional Poly Haven props. All geometry and PBR textures are verified
// and served by the local WebView virtual host. This module cannot choose
// arbitrary URLs or see programs, credentials or the movie host.
import * as T from './vendor/three.module.js';
import {GLTFLoader} from './loader.js';
import {studioLight} from './studio-light.js';
import {releases} from './release-scene.js';
import {sheet} from './set-art.js';
import {alcove} from './alcove.js';

const specs=[
  {name:'filmstrip_projector_8mm',rot:[.46,1.12,-.044],size:1.09},
  {name:'gamepad',rot:[1.14,-.04,.12],size:1.36},
  {name:'boombox',rot:[.48,-.36,-.048],size:1.30},
];
const centre=new T.Vector3(),span=new T.Vector3();
// The source controller includes a separate, very long loose cable and
// plug. Keep the body and every button in their authored positions.
// Reject entire disconnected parts, never cut through the controller.
function gamepad(mesh){
  const g=mesh.geometry;
  const pos=g.getAttribute('position'),index=g.index.array;
  const ids=Array.from({length:pos.count},(_,i)=>i),seen=new Map();
  const root=i=>{
    while(ids[i]!==i){ids[i]=ids[ids[i]];i=ids[i];}
    return i;
  };
  for(let i=0;i<ids.length;i++){
    const p=[pos.getX(i),pos.getY(i),pos.getZ(i)].map(v=>Math.round(v*100000)).join('/');
    if(seen.has(p))ids[i]=root(seen.get(p));else seen.set(p,i);
  }
  for(let i=0;i<index.length;i+=3){
    ids[root(index[i])]=root(index[i+1]);ids[root(index[i+2])]=root(index[i+1]);
  }
  const min=new Map();
  for(let i=0;i<ids.length;i++)min.set(root(i),Math.min(min.get(root(i))??1,pos.getZ(i)));
  g.setIndex(Array.from(index).filter(i=>min.get(root(i))>.15));
  // Repack to discard the now-unused cable vertices from the bounds.
  const packed=g.toNonIndexed();packed.computeBoundingBox();packed.computeBoundingSphere();
  mesh.geometry=packed;g.dispose();
}
async function geometry(name){
  if(!window.gosterModels.includes(name))throw Error('No prop');
  const loader=new GLTFLoader(),url=new URL('objects/'+name+'/'+name+'_1k.gltf',location.href);
  const {scene}=await loader.loadAsync(url.href);
  const skip=[];
  scene.traverse(object=>{
    if(!object.isMesh)return;
    if(name==='filmstrip_projector_8mm'&&/_(schuko|cable|connector)/.test(object.name)){skip.push(object);return;}
    if(name==='gamepad')gamepad(object);
    object.castShadow=object.receiveShadow=true;
    for(const m of [object.material].flat()){
      if(m.map)m.map.anisotropy=8;
      if(name==='boombox'){m.color.multiplyScalar(1.75);m.roughness=Math.max(.43,m.roughness);}
      if(m.alphaTest>0){m.alphaToCoverage=true;m.side=T.DoubleSide;}
      else if(!m.transparent)m.side=T.FrontSide;
      m.envMapIntensity=.65;
    }
  });
  for(const mesh of skip){mesh.removeFromParent();mesh.geometry.dispose();}
  return scene;
}
function fixture(asset,spec){
  const anchor=new T.Group(),pose=new T.Group(),reels=[];
  pose.add(asset);anchor.add(pose);
  asset.rotation.set(...spec.rot,'XYZ');
  asset.traverse(o=>{if(/spool_(takeup|feed)$/.test(o.name))reels.push(o);});
  const box=new T.Box3().setFromObject(asset,true);
  box.getCenter(centre);box.getSize(span);
  asset.position.sub(centre);
  const size=1/Math.max(span.x,span.y);
  pose.scale.setScalar(size);
  const depth=span.z*size;
  return {anchor,pose,reels,depth,inverse:asset.quaternion.clone().invert()};
}
function contact(scene){
  const c=sheet(256,128),brush=c.createRadialGradient(128,64,1,128,64,126);
  brush.addColorStop(0,'#130600f3');brush.addColorStop(.48,'#1b0801a5');brush.addColorStop(1,'#17090000');
  c.scale(1,.5);c.fillStyle=brush;c.translate(0,64);c.fillRect(0,-64,256,256);
  const map=new T.CanvasTexture(c.canvas);map.colorSpace=T.SRGBColorSpace;
  const obj=new T.Mesh(new T.PlaneGeometry(1,1),new T.MeshBasicMaterial({map,transparent:true,depthWrite:false}));
  scene.add(obj);return obj;
}
export function tabletop(wake){
  const group=new T.Scene(),light=studioLight(group,'reading');
  const key=new T.DirectionalLight('#fff1db',2.68),rim=new T.DirectionalLight('#ffdfb0',2.65);
  key.position.set(-1.85,2.12,5);rim.position.set(3,2,-1);
  group.add(key,rim,new T.HemisphereLight('#ffeed3','#765236',1.46));
  key.castShadow=true;
  Object.assign(key.shadow.camera,{left:-2.75,right:2.75,top:2.25,bottom:-2.25,near:.2,far:12});
  key.shadow.camera.updateProjectionMatrix();
  key.shadow.mapSize.set(1536,1536);
  key.shadow.bias=-.00023;key.shadow.normalBias=.002;
  key.shadow.radius=5.2;key.shadow.autoUpdate=false;
  const matte=new T.Mesh(new T.PlaneGeometry(12,9),new T.ShadowMaterial({opacity:.46,color:0x2b1004,transparent:true,depthWrite:false}));
  matte.receiveShadow=true;matte.renderOrder=-30;group.add(matte);
  const parts=[],shadows=specs.map(()=>contact(group));
  const inside=alcove(wake);
  let plant,live=true,stale=true,last=-1,count=0,angle=0,hadMotion=false,enabled=false;
  for(const [i,s] of specs.entries())geometry(s.name).then(asset=>{
    if(!live){releases(asset);return;}
    const model=fixture(asset,s);parts[i]=model;
    group.add(model.anchor);count++;stale=true;wake();
  }).catch(()=>{});
  geometry('potted_plant_02').then(asset=>{
    if(!live){releases(asset);return;}
    plant=fixture(asset,{rot:[1.42,1.29,.15]});
    group.add(plant.anchor);stale=true;wake();
  }).catch(()=>{});
  return {
    get ready(){return count===specs.length;},
    room(renderer,view,state){
      if(document.body.dataset.space==='alcove')return inside.frame(renderer,view,state,parts,plant);
      inside.hide();
      for(const part of [...parts,plant]){
        if(!part||part.anchor.parent===group)continue;
        group.add(part.anchor);part.pose.rotation.set(0,0,0);stale=true;
      }
    },
    draw(renderer,camera,{aspect,spots,moves,hover,chosen,q,dt,still,device}){
      if(!live||count!==specs.length)return;
      if(!enabled){
        renderer.shadowMap.enabled=true;
        renderer.shadowMap.type=T.PCFShadowMap;enabled=true;
      }
      const slender=aspect<1;
      let animated=q>0||hover>=0;
      if(plant){
        plant.anchor.visible=!slender&&device;
        if(!slender){
          // A fixed pot to the left of the clock, with foliage catching
          // the light. Its contact point stays locked to this desk.
          const scale=Math.min(1.15,aspect*.657);
          plant.anchor.scale.setScalar(scale);
          plant.anchor.position.set(-aspect*.845,.95,scale*plant.depth*.515);
        }
      }
      if(!still)angle+=dt*(moves[0]*2.34+(chosen===0?q*3:0));
      const fade=T.MathUtils.smoothstep(q,.025,.61);
      for(let i=0;i<3;i++){
        const {pose,anchor,depth,reels}=parts[i];
        const a=spots[i],lift=moves[i],selected=i===chosen;
        const focus=selected?Math.sin(Math.PI*T.MathUtils.clamp(q/.65,0,1)):0;
        anchor.visible=shadows[i].visible=q<.61;
        if(!anchor.visible)continue;
        if(lift>.001)animated=true;
        const factor=slender?.83:1;
        const base=a.height*specs[i].size*factor*(i===2?1.16:1);
        const size=base*(1+lift*.07+focus*.27)*(1-fade*.61);
        const z=size*(depth*.55+lift*.25+.025)+focus*.23;
        const expand=1-z/3;
        const px=a.x*expand,py=(a.y+.009+lift*.023+focus*.083)*expand;
        anchor.position.set(px,py,z);anchor.scale.setScalar(size);
        // Each object has a physical pivot. The desktop never follows
        // the pointer or breathes as a background image.
        pose.rotation.set(lift*.12+focus*.45,(i===1?-.21:.36)*lift+focus*.54,
          (i===0?.047:i===1?-.057:-.034)*lift,'YXZ');
        for(const reel of reels)reel.rotation.x=-angle;
        const spot=shadows[i];
        spot.position.set(px+.019,py-(i===1?.086:.24)*size,.001);
        spot.scale.set(size*1.51,size*(i===1?.62:.73),1);
        spot.material.opacity=(.95-.31*lift)*(1-fade);
      }
      if(stale||aspect!==last||animated||hadMotion){
        key.shadow.needsUpdate=true;stale=false;last=aspect;
      }
      hadMotion=animated;
      matte.material.opacity=.32*(1-fade);
      renderer.clearDepth();renderer.render(group,camera);
    },
    dispose(){live=false;inside.dispose();key.shadow.dispose();light();releases(group);}
  };
}
