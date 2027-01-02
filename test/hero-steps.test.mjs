import {test} from 'node:test';
import assert from 'node:assert/strict';
import {marks,scale} from '../tools/wallpaper/hero-marks.js';
import {promenade,stoop,apart,obstacles} from '../tools/wallpaper/hero-steps.js';
import {deskDefaults,slide} from '../tools/wallpaper/table-motion.js';

function checkRoute(layout,from,to){
  const route=promenade(from,to,layout);
  if(!route)return false;
  const {at,along,heading,length,count,feet}=route;
  assert.ok(apart(at(0),from)<1e-8);
  assert.ok(apart(at(length),to)<1e-8);
  assert.ok(length+1e-7>=apart(from,to));
  const solid=obstacles(layout);
  let last=0;
  for(let i=0;i<=100;i++){
    const x=along(count*i/100);
    assert.ok(x>=last-1e-7&&x<=length+1e-7);
    assert.ok(Number.isFinite(heading(x)));
    last=x;
    const p=at(x);
    for(const obj of solid){
      assert.ok(apart(p,obj)>=Math.min(obj.r-.018,apart(from,obj),apart(to,obj))-1e-6);
    }
  }
  for(let i=0;i<count;i++){
    const foot=feet[i%2];
    assert.ok(apart(foot[i],foot[i+2])<scale*1.47);
    assert.ok(along(i+1)-along(i)<scale*.66);
    if(i+1<count){
      const support=feet[(i+1)%2][i+1];
      assert.ok(apart(support,at(along(i+.5)))<scale*.13);
    }
  }
  return true;
}

test('Moving between the camera, cup and mat uses the table and a split first and last stride',()=>{
  const layout=deskDefaults(),p=marks(layout),seat={x:layout.camera.x+.037,z:layout.camera.z+.0326};
  const step=stoop(layout,p.fish,seat);
  assert.ok(step.z>layout.camera.z);
  assert.ok(step.x<layout.camera.x);
  assert.ok(apart(step,layout.camera)>.115);
  const route=promenade(step,p.fish,layout);
  assert.ok(route.count>=6);
  assert.ok(route.path.length>2);
  assert.ok(route.duration>1.3&&route.duration<5);
  assert.ok(checkRoute(layout,step,p.fish));
  assert.ok(checkRoute(layout,p.fish,p.mat));
  assert.ok(checkRoute(layout,p.stand,p.fish));
  const same=promenade(step,step,layout);
  assert.equal(same.duration,0);assert.equal(same.count,0);
  assert.ok(checkRoute(layout,step,step));
});

test('Clear routes after moving objects keep both endpoint poses reachable',()=>{
  const layout=deskDefaults();
  let checked=0;
  for(let i=1;i<104;i++){
    slide(layout,['cup','camera','ticket'][i%3],
      .097+.41*Math.sin(i*4.287),.24+.194*Math.cos(i*2.291));
    const p=marks(layout);
    const seat={x:layout.camera.x+.037,z:layout.camera.z+.0326};
    const step=stoop(layout,p.stand,seat);
    if(!step)continue;
    assert.ok(apart(step,layout.camera)>.115);
    assert.ok(apart(step,layout.cup)>.115);
    for(const q of [p.stand,p.fish,p.mat]){
      if(q&&checkRoute(layout,step,q))checked++;
    }
  }
  assert.ok(checked>250);
});

test('A relaxed crossing starts and ends with both shoes together and time for the heel to roll',()=>{
  const layout=deskDefaults(),p=marks(layout);
  for(const [from,to] of [[p.fish,p.stand],[p.stand,p.mat],[p.hop,p.mat]]){
    const route=promenade(from,to,layout);
    const {count,length,duration,step,feet,reach}=route;
    assert.ok(60/step>=108&&60/step<=126);
    assert.ok(length/scale/duration<1.43);
    assert.ok(reach>0&&reach<=1);
    for(const track of feet){
      assert.deepEqual(track[0],track[1]);
      assert.deepEqual(track[count],track[count+1]);
    }
    for(const k of [0,count]){
      const center={x:(feet[0][k].x+feet[1][k].x)/2,z:(feet[0][k].z+feet[1][k].z)/2};
      assert.ok(apart(center,k?to:from)<1e-6);
    }
  }
});
