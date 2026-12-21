import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import * as T from 'three';

const window={};
for(const name of ['tenants','coffee','staff'])vm.runInNewContext(
  readFileSync(new URL('../dist/cedar-'+name+'.js',import.meta.url),'utf8'),{window});
const visits=[
  [19.5,42.41],[13.51,42.42],[7.8,42.71],[-.68,29.2],[-7.2,41.83],
  [-10.2,29.1],[14.35,13.69],[34.24,.86],[-5.33,4.08]
];
function shop(){
  const cast=[],scene=new T.Scene();
  const staff=window.GosterStaff.create({T,scene,own:x=>x,plane:new T.PlaneGeometry(),shade:new T.MeshBasicMaterial()});
  function go([x,z],seconds=0,hour=12){
    cast.length=0;
    staff.update({person(...args){cast.push(args);return true;}},{x,z},seconds,hour,.1,false);
    return cast;
  }
  return {staff,go};
}
test('nine workers can be greeted at their station with a clear path from the counter',()=>{
  const names=new Set(),costumes=new Set(),lines=new Set();
  for(const [i,pos] of visits.entries()){
    const {staff,go}=shop();
    const actor=()=>go(pos).find(a=>a.at(-1).costume===i+5);
    const [,x,y,z,,,,,scale,,,,,context]=actor();
    names.add(context.slot);costumes.add(context.costume);
    assert.equal(staff.blocked(x,z),true);
    assert.equal(staff.blocked(...pos),false);
    const eye=new T.Vector3(pos[0],1.59,pos[1]);
    const ray=new T.Ray(eye,new T.Vector3(x,y+1.676*scale,z).sub(eye).normalize());
    const id=staff.hit(ray,2.48);
    assert.equal(id,'staff'+i);assert.equal(staff.hit(ray,.45),'');
    assert.match(staff.prompt(id),/Talk to/);
    const [,reply]=staff.act(id,1,false);
    assert.ok(context.speech&&reply.includes(context.speech));
    go(pos,1.2);
    assert.equal(context.talking,true);
    lines.add(reply);lines.add(staff.act(id,2,false)[1]);
    staff.rewind();go(pos,3);
    lines.add(staff.act(id,3,true)[1]);
  }
  assert.deepEqual([names.size,costumes.size,lines.size],[9,9,27]);
});
test('shifts follow store hours, do not materialize on a player or converse through a wall',()=>{
  const {go,staff}=shop();
  assert.equal(go(visits[0],0,3).length,0);
  assert.equal(go([19.49,44.156],1,12).length,0);
  assert.equal(go(visits[0],2,12).length,1);
  assert.equal(go(visits[0],3,23.1).length,1);
  assert.equal(go([19.49,33.1],4,23.1).length,0);
  assert.equal(go(visits[3],5,3).length,1);
  assert.equal(go(visits[6],6,4).length,0);
  go(visits[6],7,12);
  assert.equal(staff.hit(new T.Ray(new T.Vector3(17.99,1.61,13.49),new T.Vector3(-1,0,0)),2.48),'');
});
test('clerks use the work surface within reach and break off to talk',()=>{
  for(const [i,pos] of visits.entries()){
    if(i===6)continue;
    const {go,staff}=shop();
    let touched=false;
    for(let frame=0;frame<=87;frame++){
      const actor=go(pos,frame/10).find(a=>a.at(-1).costume===i+5);
      const [,x,y,z]=actor,work=actor[12],context=actor[13];
      if(work>2.72&&work<4.65){
        const [tx,ty,tz]=context.target;
        assert.ok(Math.hypot(x-tx,z-tz)<.731&&ty>y+.88&&ty<y+1.39);
        touched=true;
      }
    }
    assert.ok(touched);
    staff.act('staff'+i,9,false);
    assert.equal(go(pos,9.2).find(a=>a.at(-1).costume===i+5)[12],0);
  }
});
