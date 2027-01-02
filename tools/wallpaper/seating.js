// The train was photographed through a 21.35 mm lens. The close seat
// moves the eye in metres. Reproject the far compartment at the plane of
// the window, leaving all nearby objects, contact points and reflections 3D.
import * as T from './vendor/three.module.js';

const limit=(number,low,high)=>Math.min(high,Math.max(low,number));
const mix=(a,b,t)=>a+(b-a)*t;
const smooth=u=>u*u*u*(10+u*(6*u-15));

export function seating(camera,desk){
  const wide=camera.clone(),normal=camera.position.clone();
  const initial=new T.Vector3(.071,1.146,0),aim=new T.Vector3();
  const old=new T.Vector4(),box=new T.Vector4(),windowPoint=new T.Vector3();
  const crop=new T.Vector3(0,0,1);
  let phase=0,previous=-1,anchor=.16,rest=.98,target=0;
  let updateAt=-100,stillSince=0,pan=0,tilt=0;
  const rewind=()=>{
    camera.position.copy(normal);camera.quaternion.copy(wide.quaternion);
    camera.fov=wide.fov;camera.updateProjectionMatrix();camera.updateMatrixWorld();
    crop.set(0,0,1);
  };
  function update(active,focus,still,now){
    const dt=previous<0?0:Math.min(.065,Math.max(0,(now-previous)*.001));
    const start=previous<0;
    previous=now;
    if(desk.dragging)return;
    if(!active&&!phase){target=0;return;}
    const before=phase,x=anchor,y=rest;
    phase=still||start?Number(active):limit(phase+dt*(active?1.1:-1.32),0,1);
    const h=focus||desk.layout.camera;
    // A small, sliding dead band suppresses breathing. Follow a running
    // subject with a critically damped spring, even at uneven refresh rates.
    const mark=limit(h.x-.06,-.309,.553);
    const high=.978+Math.max(0,(h.y||1)-1.051)*.84;
    if(still||start||!before){anchor=target=mark;rest=high;pan=tilt=0;}
    else{
      target=limit(target,mark-.008,mark+.008);
      const dx=anchor-target,speed=pan+dx*14,k=Math.exp(-14*dt);
      anchor=target+(dx+speed*dt)*k;
      pan=(pan-14*speed*dt)*k;
      if(Math.abs(dx)<.00004&&Math.abs(pan)<.0001){anchor=target;pan=0;}
      const dy=rest-high,f=high>rest?18:12,v=tilt+dy*f,g=Math.exp(-f*dt);
      rest=high+(dy+v*dt)*g;
      tilt=(tilt-f*v*dt)*g;
      if(Math.abs(dy)<.00004&&Math.abs(tilt)<.0001){rest=high;tilt=0;}
    }
    if(phase===before&&x===anchor&&y===rest&&!start&&stillSince)return;
    stillSince=phase===before&&x===anchor&&y===rest;
    if(!phase)rewind();
    else{
      const k=smooth(phase);
      const azimuth=limit((anchor-.105)*.184,-.09,.093);
      const eyeX=anchor-.67*azimuth,eyeY=1.067,eyeZ=.969;
      camera.position.set(mix(normal.x,eyeX,k),mix(normal.y,eyeY,k),mix(normal.z,eyeZ,k));
      aim.set(mix(initial.x,eyeX+eyeZ*azimuth,k),
        mix(initial.y,eyeY+(rest-eyeY)*eyeZ/.68,k),0);
      camera.fov=mix(wide.fov,28,k);
      camera.lookAt(aim);camera.updateProjectionMatrix();camera.updateMatrixWorld();
      const gain=(normal.z/camera.position.z)*camera.projectionMatrix.elements[5]/wide.projectionMatrix.elements[5];
      // Keep the window sill aligned with the far edge of the wood throughout
      // the dolly. A viewport crop costs no additional 4K render targets.
      windowPoint.set(aim.x,.858,.04).project(wide);
      const u=(1+windowPoint.x)*.5,v=(1+windowPoint.y)*.5;
      windowPoint.set(aim.x,.858,.04).project(camera);
      crop.set(limit((1+windowPoint.x)*.5-gain*u,1-gain,0),
        limit((1+windowPoint.y)*.5-gain*v,1-gain,0),gain);
    }
    if(now-updateAt>44||!phase||still||stillSince){
      desk.sync();updateAt=now;
    }
    return true;
  }
  function landscape(renderer,scene,eye){
    if(!phase)return renderer.render(scene,eye);
    renderer.getViewport(old);
    box.set(old.x+old.z*crop.x,old.y+old.w*crop.y,old.z*crop.z,old.w*crop.z);
    try{renderer.setViewport(box);renderer.render(scene,eye);}
    finally{renderer.setViewport(old);}
  }
  return {update,landscape,crop,get close(){return phase;}};
}
