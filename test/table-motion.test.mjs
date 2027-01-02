import {test} from 'node:test';
import assert from 'node:assert/strict';
import {deskMotion,cameraPose,cupPose,curlTicket,deskDefaults,readArrangement,slide,slides} from '../tools/wallpaper/table-motion.js';

const rest={camera:0,cup:0,ticket:0},hot={camera:1,cup:1,ticket:1};
const frames=120;
test('carriage idle motion closes on the same light, page, and lens phase',()=>{
  const a=t=>deskMotion(t,10,10,10,rest);
  for(const t of [0,.1,.5,1,14.4,49,77.738,124.4,143.997]){
    const before=a(t),after=a(t+144);
    for(const key of Object.keys(before))
      assert.ok(Math.abs(before[key]-after[key])<1e-10,key+' phase');
  }
  assert.ok(a(4.02).glint>0||a(4.6).glint>0);
  assert.ok(a(6).wind>.65);
  for(const dt of [.13,.24,.5,.7,1.2,1.6]){
    const frozen=deskMotion(6,dt,dt,dt,hot,true);
    assert.ok(Object.values(frozen).every(n=>n===0));
  }
});

test('the camera turns clear of the table and passes over the saucer, even during a sip',()=>{
  const pressed=t=>deskMotion(t,t,t,t,hot);
  const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
  const down=cameraPose(pressed(0));
  let last=down;
  for(let i=0;i<=frames*3;i++){
    const motion=pressed(i/frames),body=cameraPose(motion);
    // Camera 01 is 147.4 mm wide and 88.9 mm deep. Bound the
    // underside through the turn, including the extended focusing ring.
    const min=body.y-.074*Math.abs(Math.sin(body.roll))-.059*Math.abs(Math.sin(body.pitch));
    assert.ok(min>=.858-1e-8,'body meets the surface at rest');
    assert.ok(Math.hypot(body.y-last.y,body.x-last.x,body.z-last.z)<.016);
    if(min<.858+.093+.073){
      for(let j=0;j<=frames*1.2;j+=3){
        const cup=cupPose(pressed(j/frames));
        assert.ok(cup.y>=.858&&cup.y<=.951001);
        assert.ok(distance(cup,body)>.074+.094,'cup and camera clearance');
      }
    }
    assert.ok(distance(body,{x:-.012,z:.346})>.19,'ticket clearance');
    last=body;
  }
  assert.deepEqual(last,down);
  assert.equal(pressed(.65).tilt,1);
  assert.ok(pressed(.65).lift>.36);
  assert.ok(pressed(.63).lens<pressed(.80).lens);
});

test('the raised ticket keeps its width, clears the wood, and rests flat again',()=>{
  const rows=1,columns=48;
  const grid=new Float32Array((rows+1)*(columns+1)*3);
  let peak=0,final=0;
  for(let frame=0;frame<frames*3;frame++){
    const t=frame/frames;
    const m=deskMotion(t,8,8,t,rest);
    curlTicket(grid,grid,columns,rows,m.curve,m.flap);
    let length=0;
    for(let i=1;i<=columns;i++){
      const j=i*3;
      assert.ok(grid[j+1]>0);
      length+=Math.hypot(grid[j]-grid[j-3],grid[j+1]-grid[j-2]);
    }
    assert.ok(Math.abs(length-.184)<.0002,'paper length '+length);
    final=grid[columns*3+1];peak=Math.max(peak,final);
  }
  assert.ok(peak>.058&&final<.007);
});

test('Fast swipes stop at objects, while the back of the table leaves a path around them',()=>{
  const desk=deskDefaults();
  assert.deepEqual(readArrangement(desk),desk);
  slide(desk,'cup',30,desk.cup.z);
  assert.ok(desk.cup.x<desk.camera.x-.169);
  slide(desk,'cup',desk.cup.x,-10);
  slide(desk,'cup',.51,.14);
  assert.ok(desk.cup.x>desk.camera.x);
  assert.deepEqual(readArrangement(desk),desk);
  assert.deepEqual(readArrangement({...desk,cup:desk.ticket}),deskDefaults());
  assert.deepEqual(readArrangement({...desk,camera:{x:NaN,z:.15}}),deskDefaults());
  assert.equal(slide(desk,'camera',NaN,10),false);
});
test('Custom arrangements keep every footprint on the table through drags, sips and camera lifts',()=>{
  const desk=deskDefaults(),keys=['camera','cup','ticket'];
  for(let i=0;i<800;i++){
    slide(desk,keys[i%3],Math.sin(i*2.511),Math.cos(i*17.71)*.31+.259);
    assert.ok(keys.every(k=>slides(desk,k,desk[k].x,desk[k].z)));
    const cup=cupPose(deskMotion(0,0,.414,0,hot),desk);
    for(let j=0;j<10;j++){
      const motion=deskMotion(0,j*.035,0,0,hot);
      const camera=cameraPose(motion,desk);
      if(motion.lift<.171)
        assert.ok(Math.hypot(cup.x-camera.x,cup.z-camera.z)>.166);
    }
  }
});
