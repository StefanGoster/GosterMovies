import assert from 'node:assert/strict';
import test from 'node:test';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
const window={};
vm.runInNewContext(readFileSync(new URL('../dist/cedar-service.js',import.meta.url),'utf8'),{window});
const {program,nearCar}=window.GosterCedarService;
for(const hz of [24,60,120])test('two complete customer turns at '+hz+' Hz',()=>{
  let speed=0;
  for(let i=0;i<84*hz;i++){
    let n=0;
    for(let id=0;id<2;id++){
      const t=i/hz,p=program(t,id),q=program(t+1/hz,id);
      const other=program(t,1-id);
      const v=hz*Math.hypot(p.x-q.x,p.z-q.z);
      assert.ok(v<3.09);
      assert.ok(p.y>=-.108 && p.y<.069);
      assert.ok(Math.abs(p.pitch)<.07);
      speed=Math.max(v,speed);
      if(p.z<-15.5){
        assert.ok(p.x>22.82&&p.x<22.84);
        n++;
      }
      assert.ok(!nearCar(p,24.54,-17.66));
      assert.ok(!nearCar(p,14.99,-5.32));
      assert.ok(!nearCar(p,other.x,other.z,1.7));
      if(t%42<17.36 && (Math.floor(t/42)%2===id))assert.equal(p.z,-20.53);
    }
    assert.ok(n<=1);
  }
  assert.ok(speed>2.5);
});
test('the bay is available during the changeover',()=>{
  for(let s=29;s<=31;s+=.125)for(const id of [0,1])assert.equal(nearCar(program(s,id),22.83,-20.53),false);
});
