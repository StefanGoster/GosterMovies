import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {unpack,treeShape} from '../tools/wallpaper/tree-data.js';
import {coachFiles} from '../tools/coach/pack.mjs';
import {png,verified,pngChecksum,validatePng} from '../tools/coach/raster.mjs';

test('a corrupt terrain PNG is rejected even if its file digest matches the local copy',()=>{
  const good=png(14,16,Buffer.alloc(14*16*4,255));
  assert.equal(pngChecksum(Buffer.from('IEND')),0xae426082);
  assert.doesNotThrow(()=>validatePng(good));
  const bad=Buffer.from(good);
  bad[bad.length-15]^=1;
  assert.throws(()=>validatePng(bad),/checksum/);
  assert.throws(()=>validatePng(good.subarray(0,-5)),/Incomplete/);
  assert.throws(()=>validatePng(Buffer.concat([good,good])),/Incomplete/);
});

test('shoreline clusters and far crowns retain volume, height and valid indices',()=>{
  const v=[],colors=[];
  for(let tier=0;tier<14;tier++)for(let i=0;i<144;i++){
    const r=(1-tier/15)*.342;
    v.push(Math.cos(i*.382)*r,tier/15+.037,Math.sin(i*.382)*r);
    colors.push(.86,.82);
  }
  const near=treeShape({v,colors},false),far=treeShape({v,colors},false,true);
  assert.ok(near.indices.length>far.indices.length&&far.indices.length<=360);
  for(const tree of [near,far]){
    assert.ok(tree.v.every(Number.isFinite)&&tree.colors.every(Number.isFinite));
    assert.equal(tree.v.length*2,tree.colors.length*3);
    assert.ok(tree.indices.every(i=>i<tree.v.length/3));
    for(const axis of [0,1,2]){
      const points=tree.v.filter((_,i)=>i%3===axis);
      assert.ok(Math.max(...points)-Math.min(...points)>(axis===1?.87:.34));
    }
  }
});

function forest(){
  const bytes=new ArrayBuffer(4+3*(8+3*8+3*4));
  const b=new DataView(bytes);
  b.setUint32(0,0x47485431);
  for(let base=4;base<bytes.byteLength;base+=44){
    b.setUint32(base,3,true);b.setUint32(base+4,3,true);
    b.setInt16(base+10,30100,true);
    b.setInt16(base+16,-15050,true);
    b.setInt16(base+24,15050,true);
    b.setUint8(base+14,225);b.setUint8(base+15,240);
    b.setUint32(base+36,1,true);b.setUint32(base+40,2,true);
  }
  return bytes;
}
test('a bounded forest decodes the three mesh variants and rejects unsafe GPU indices',()=>{
  const models=unpack(forest());
  assert.equal(models.length,3);
  for(const model of models){
    assert.deepEqual([...model.v],[0,1,0,-.5,0,0,.5,0,0]);
    assert.deepEqual([...model.indices],[0,1,2]);
    assert.deepEqual([...model.colors].slice(0,2),[1,1]);
  }
  for(const [offset,bad] of [[0,0],[4,160001],[8,4],[44,3],[88,4],[132,3]]){
    const bytes=forest();
    new DataView(bytes).setUint32(offset,bad,true);
    assert.throws(()=>unpack(bytes),/woodland|tree|branch/i);
  }
  assert.throws(()=>unpack(forest().slice(0,-1)));
  assert.throws(()=>unpack(new Uint8Array([...new Uint8Array(forest()),0]).buffer));
  assert.throws(()=>unpack(new ArrayBuffer(12000001)));
});
test('art builds reject unrelated inputs and preserve legacy packs without extra assets',async t=>{
  const path=await mkdtemp(join(tmpdir(),'gst-trees-'));
  t.after(()=>rm(path,{recursive:true,force:true}));
  const dir=join(path,'HomeStudio');await mkdir(dir);
  const tile=png(16,16,Buffer.alloc(16*16*4,255));
  const hash=createHash('sha256').update(tile).digest('hex');
  for(const name of ['window-sun','window-shade','seat-sun','seat-shade','horizon','grove-sun'])
    await writeFile(join(dir,name+'.png'),tile);
  assert.throws(()=>png(4,5,Buffer.alloc(32)));
  const file=join(dir,'horizon.png');
  await assert.rejects(()=>verified(file,{size:tile.length,sha256:'unrecognized'}));
  assert.deepEqual(await verified(file,{size:tile.length,sha256:hash}),tile);
  await writeFile(join(dir,'teton.bin'),Buffer.alloc(1024*1280*3));
  assert.equal(coachFiles(path).length,7);
  const invalid=Buffer.from(tile);invalid[invalid.length-16]^=2;
  await writeFile(file,invalid);
  assert.throws(()=>coachFiles(path),/checksum/);
  await writeFile(file,tile);
  await writeFile(join(dir,'woodland.bin'),new Uint8Array(forest()));
  for(const name of ['basalt.png','salon-sun.png','unrelated.png'])await writeFile(join(dir,name),tile);
  const allowed=coachFiles(path);
  assert.equal(allowed.length,9);
  assert.ok(!allowed.includes('salon-sun.png'),'an old static reflection cannot ship');
  assert.ok(allowed.includes('woodland.bin')&&!allowed.includes('unrelated.png'));
  await writeFile(join(dir,'camera.bin'),Buffer.alloc(128));
  await writeFile(join(dir,'table-sun.png'),tile);
  assert.deepEqual(coachFiles(path),allowed,'an incomplete optical set uses the original plate');
  await writeFile(join(dir,'table-shade.png'),tile);
  await writeFile(join(dir,'table-reverse.png'),tile);
  assert.throws(()=>coachFiles(path),/camera/);
  await rm(join(dir,'camera.bin'));
  await writeFile(join(dir,'dualsense.glb'),Buffer.alloc(6244172));
  assert.throws(()=>coachFiles(path),/controller/);
  await rm(join(dir,'dualsense.glb'));
  await writeFile(join(dir,'woodland.bin'),new Uint8Array(forest().slice(0,-4)));
  assert.throws(()=>coachFiles(path),/tree/);
});
