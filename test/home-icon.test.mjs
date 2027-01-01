import {test} from 'node:test';
import assert from 'node:assert/strict';
import {homeIcon,sizes} from '../tools/home-icon.mjs';

// Two landmarks and a patch of background on a 16-pixel grid. Check
// actual Windows bitmap pixels, including the smallest notification icon.
const landmarks={
  vista:[[10,4],[10,10],[10,8]],  // sun, reflection and a dark ridge
  library:[[4,7],[10,7],[5,7]],   // upright and leaning cases, and their gap
  restore:[[4,5],[11,8],[8,8]],   // arrowhead and arc around the open center
};
function checkDetails(kind,ico,at,size){
  const [first,second,base]=landmarks[kind].map(([x,y])=>{
    const column=Math.floor((x+.5)*size/16),row=Math.floor((y+.5)*size/16);
    const p=at+40+4*((size-1-row)*size+column); // bottom-up BGRA
    assert.equal(ico[p+3],255);
    return .2126*ico[p+2]+.7152*ico[p+1]+.0722*ico[p];
  });
  assert.ok(Math.min(first,second)-base>90,kind+' lost contrast at '+size+'px');
}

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
      checkDetails(kind,ico,at,size);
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
