import {test} from 'node:test';
import assert from 'node:assert/strict';
import {homeIcon,sizes} from '../tools/home-icon.mjs';

for(const kind of ['vista','library','restore'])test(kind+' has independent Windows icon frames at all desktop scales',()=>{
  const ico=homeIcon(kind);
  assert.equal(ico.readUInt32LE(),65536);
  assert.equal(ico.readUInt16LE(4),sizes.length);
  let at=6+16*sizes.length;
  for(const [i,size] of sizes.entries()){
    const p=6+16*i,n=ico.readUInt32LE(p+8);
    assert.equal(ico[p]||256,size);assert.equal(ico[p+1]||256,size);
    assert.equal(ico.readUInt16LE(p+6),32);
    assert.equal(ico.readUInt32LE(p+12),at);
    if(size<128){
      assert.equal(ico.readUInt32LE(at+4),size);
      assert.equal(ico.readUInt32LE(at+8),2*size);
      assert.equal(ico[at+43],0);
      assert.equal(ico[at+43+4*(size/2+size*size/2)],255);
      assert.equal(n,40+4*size*(size+Math.ceil(size/32)));
    }else{
      assert.equal(ico.readBigUInt64BE(at),0x89504e470d0a1a0an);
      assert.equal(ico.readUInt32BE(at+16),size);
    }
    at+=n;
  }
  assert.equal(at,ico.length);
  assert.deepEqual(ico,homeIcon(kind));
});
test('Wallpaper, Library and Restore remain distinct at taskbar scale',()=>{
  const small=['vista','library','restore'].map(kind=>{
    const data=homeIcon(kind);
    assert.equal(data[6],16);
    return data.subarray(data.readUInt32LE(18),data.readUInt32LE(34)).toString('base64');
  });
  assert.equal(new Set(small).size,3);
  assert.throws(()=>homeIcon('other'));
});
