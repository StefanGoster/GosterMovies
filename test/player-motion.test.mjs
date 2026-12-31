import assert from 'node:assert/strict';
import {test} from 'node:test';
import {CatmullRomCurve3,Matrix4,Object3D,Vector3} from 'three';
import {cue,groove,tonearm,leadPath,placePortable,hardware,jacketTop} from '../dist/player-motion.js';

test('the needle touches only playable grooves and clears the label, spindle and rest',()=>{
  const {pivotX,pivotY,stylusX,stylusY,rest}=tonearm;
  const radius=angle=>Math.hypot(pivotX+stylusX*Math.cos(angle)-stylusY*Math.sin(angle),
    pivotY+stylusX*Math.sin(angle)+stylusY*Math.cos(angle));
  assert.ok(radius(rest)>2.08);
  for(let i=0;i<=200;i++){
    const r=radius(groove(i/200));
    assert.ok(r>.75&&r<1.818);
    assert.ok(Math.abs(r-(1.801-1.036*i/200))<1e-7);
  }
  const tone={angle:rest,raise:1};
  for(const [playing,time] of [[true,0],[true,.96],[true,.23],[false,.23],[true,.36]]){
    for(let frame=0;frame<126;frame++){
      const {angle}=tone;
      cue(tone,playing,time,1/60,false);
      if(tone.angle!==angle)assert.equal(tone.raise,1);
    }
    assert.equal(tone.angle,playing?groove(time):rest);
    assert.equal(tone.raise,playing?0:1);
  }
});

test('rotating players clear the album, the phone controls and the headphone lead',()=>{
  const device=new Object3D(),world=new Vector3(),local=new Vector3(),inv=new Matrix4();
  let table=Infinity,shell=Infinity,limits=0;
  for(const [key,spec] of Object.entries(hardware)){
    for(const aspect of [.37,.5625,.76,1,4/3,16/9,2.38])for(const paper of [false,true]){
      const portrait=aspect<1;
      const [hx,hy,hz]=spec.half;
      for(let turn=0;turn<=48;turn++){
        const angle=turn*Math.PI/24;
        const tape=key==='deck';
        device.rotation.set(tape?.316:.158,angle,tape?-.229:-.135,'YXZ');
        placePortable(device,key,paper?1.08:.916,portrait?0:aspect*1.21,portrait?1.135:paper?.109:.352,aspect,portrait,paper);
        inv.copy(device.matrixWorld).invert();
        for(let i=0;i<8;i++){
          world.set(i&1?hx:-hx,i&2?hy:-hy,i&4?hz:-hz).applyMatrix4(device.matrixWorld);
          table=Math.min(table,world.z-jacketTop);
          const x=3*world.x/(9-world.z)/aspect,y=3*world.y/(9-world.z);
          limits=Math.max(limits,Math.abs(x));
          if(!paper)assert.ok(y<.79&&y>(portrait?-.05:-.523));
        }
        if(!spec.jack)continue;
        const path=new CatmullRomCurve3(leadPath(spec,device.matrixWorld).map(v=>new Vector3(...v)));
        for(let i=0;i<=160;i++){
          path.getPoint(i/160,world);
          table=Math.min(table,world.z-jacketTop-spec.radius*device.scale.x);
          local.copy(world).applyMatrix4(inv);
          shell=Math.min(shell,Math.max(Math.abs(local.x)-hx,Math.abs(local.y)-hy,Math.abs(local.z)-hz)-spec.radius);
        }
      }
    }
  }
  assert.ok(table>.001&&shell>.008&&limits<.945,JSON.stringify({table,shell,limits}));
});
