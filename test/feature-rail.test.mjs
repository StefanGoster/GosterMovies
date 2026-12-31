import test from 'node:test';
import assert from 'node:assert/strict';
import {opening,pane,windowProjection} from '../dist/room-layout.js';
import {featurePose,rail,librarySizes,bindings} from '../dist/feature-rail.js';

// For Three's XYZ rotations with zero pitch, roll into yaw. Use the
// extreme corners of all three solids, including the projecting pin.
function bounds(name,p){
  const parts=[[0,0,0,1.037,1.545,.165]];
  if(name==='dossier')parts.push([0,-.06,.143,1.09,1.675,.015],[.08,1.507,.227,.085,.085,.085]);
  let left=Infinity,bottom=Infinity,back=Infinity,right=-Infinity,top=-Infinity,front=-Infinity;
  const c=Math.cos(p.roll),s=Math.sin(p.roll),u=Math.cos(p.yaw),v=Math.sin(p.yaw);
  for(const [x,y,z,w,h,t] of parts){
    const midX=p.cx+((x*c-y*s)*u+z*v)*p.scale;
    const midY=p.cy+(x*s+y*c)*p.scale;
    const midZ=p.cz+((y*s-x*c)*v+z*u)*p.scale;
    const rad=(w*Math.abs(c)+h*Math.abs(s));
    const dx=(rad*Math.abs(u)+t*Math.abs(v))*p.scale;
    const dy=(w*Math.abs(s)+h*Math.abs(c))*p.scale;
    const dz=(rad*Math.abs(v)+t*Math.abs(u))*p.scale;
    left=Math.min(left,midX-dx);right=Math.max(right,midX+dx);
    bottom=Math.min(bottom,midY-dy);top=Math.max(top,midY+dy);
    back=Math.min(back,midZ-dz);front=Math.max(front,midZ+dz);
  }
  return {left,right,bottom,top,back,front};
}

for(const name of ['reading','punchline','kowloon','north','cirrus','dossier']){
  test('Featured '+name+' jackets clear the entire set during a turn',()=>{
    const limits={post:Infinity,floor:Infinity,top:Infinity,rear:Infinity,front:Infinity,gap:Infinity};
    for(const count of [1,2,3,4,6]){
      for(let step=-36;step<=count*96+36;step++){
        const cursor=step/96;
        for(const x of [-1,0,1]){
          const set=[];
          for(let i=0;i<count;i++){
            const p=featurePose(name,i,count,cursor,{x,time:.29*step,raise:i===(step+count*40)%count?1:0});
            if(p.visible)set.push(bounds(name,p));
          }
          assert.ok(set.length>=Math.min(count,2));
          set.sort((a,b)=>a.left-b.left);
          for(const [i,b] of set.entries()){
            if(name==='reading'){
              limits.post=Math.min(limits.post,b.left+rail.post,rail.post-b.right);
              const {lampY,lampScale}=librarySizes();
              limits.top=Math.min(limits.top,lampY-.172*lampScale-b.top);
              limits.rear=Math.min(limits.rear,b.back-bindings.front);
              limits.front=Math.min(limits.front,rail.tip-b.front);
            }
            if(name==='kowloon')limits.rear=Math.min(limits.rear,b.back+.9725);
            if(name==='dossier')limits.rear=Math.min(limits.rear,b.back+.92);
            if(name==='punchline')limits.front=Math.min(limits.front,1.099-b.front);
            if(name==='dossier')limits.front=Math.min(limits.front,1.444-b.front);
            if(name!=='dossier'&&name!=='cirrus')limits.floor=Math.min(limits.floor,b.bottom-rail.deck);
            if(i>0)limits.gap=Math.min(limits.gap,b.left-set[i-1].right);
          }
        }
      }
    }
    for(const [boundary,clearance] of Object.entries(limits)){
      assert.ok(clearance>=(boundary==='floor'?-1e-7:.004),boundary+' clearance '+clearance);
    }
  });
}
test('A full cycle puts the selected face forward even when swiping backwards',()=>{
  for(let n=1;n<8;n++)for(let i=0;i<n;i++){
    for(let loop=-2;loop<3;loop++){
      const p=featurePose('reading',i,n,i+loop*n,{raise:1,reduced:true});
      assert.equal(p.focus,1);
      assert.equal(p.cx,0);
      assert.ok(Math.abs(p.cy-p.scale*1.545-rail.deck)<1e-7);
    }
  }
});

test('Both corners of the home window stay inside the exterior through the full parallax range',()=>{
  for(const aspect of [.46,.5625,1,16/9,32/9]){
    const eye=9,width=Math.max(16/9,aspect)*10.6;
    for(const x of [-1,1])for(const y of [-1,1]){
      const p=windowProjection(width,-x*.12,y*.11+.06,eye,x,y);
      const depth=(eye+10.5)/(eye+6);
      assert.ok(Math.abs(p.sx*pane.w-opening.width*width/1920)<1e-7);
      assert.ok(Math.abs(p.sy*pane.h-opening.height*width/1920)<1e-7);
      for(const dir of [-1,1]){
        assert.ok(Math.abs((p.cx+dir*pane.w*.5*p.sx)*depth-p.skyX)<p.skyW*.5);
        assert.ok(Math.abs((p.cy+dir*pane.h*.5*p.sy)*depth-p.skyY)<p.skyH*.5);
      }
    }
  }
});

test('Reading room woodwork supports the books, posts and light fittings',()=>{
  const box=librarySizes();
  assert.ok(Math.abs(rail.ceiling-box.ceiling)<1e-7);
  assert.ok(bindings.back>=box.wall&&bindings.front<=rail.tip);
  assert.ok(box.centre-box.depth/2<=bindings.back);
  assert.ok(box.first-.126>=-box.post);
  assert.ok(box.first+(box.n-1)*bindings.pitch+.126<=box.post);
  assert.ok(box.lampY+.41*box.lampScale<box.ceiling);
  assert.ok(box.lampY-.172*box.lampScale>rail.deck+2*1.545*1.202+.058);
});
