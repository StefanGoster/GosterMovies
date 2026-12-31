import {test} from 'node:test';
import assert from 'node:assert/strict';
import {setImmediate} from 'node:timers/promises';
import {readFile,mkdir,mkdtemp,writeFile,rm} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import vm from 'node:vm';
import {png} from '../tools/coach/raster.mjs';
import {coachFiles,landscapeCredits} from '../tools/coach/pack.mjs';
import {profiles,section} from '../tools/wallpaper/rock-profiles.js';
import {locations,complete,itinerary,travel,openRelief} from '../tools/wallpaper/journey.js';

const json=async n=>JSON.parse(await readFile(new URL('../tools/coach/'+n+'.json',import.meta.url)));
const fieldSize=513*193*2;
const old='teton,fuji,giza,picchu,amalfi,matterhorn';

test('only the original all-stops preset expands and only on the first upgrade',async()=>{
  const config=await readFile(new URL('../tools/wallpaper/home-config.js',import.meta.url),'utf8');
  const run=world=>{
    const window={gosterFeatures:{world}};
    vm.runInNewContext(config,{window});
    return window.gosterOptions;
  };
  const {normalize,defaults}=run(true);
  assert.equal(defaults.route,complete);
  assert.equal(normalize({route:old}).route,complete);
  assert.equal(normalize({expanded:true,route:old}).route,old);
  assert.equal(normalize({route:'fuji'}).route,'fuji');
  const selected='amalfi,fuji,giza,picchu,matterhorn,teton';
  const existing=normalize({route:selected,windowShelf:true,speed:'120',dwell:'72'});
  assert.equal(existing.route,selected);
  assert.equal(existing.speed,'120');
  assert.equal(existing.dwell,'72');
  assert.ok(existing.windowShelf&&existing.expanded);
  assert.equal(run(false).normalize({route:complete}).route,old);
  assert.deepEqual(itinerary(complete).sort(),[...locations].sort());
});

test('place data, landmarks and image rights travel together without any local identifiers',async()=>{
  const views=await json('views'),faces=await json('rock');
  const front=landscapeCredits(true,false,true),side=landscapeCredits(true,true);
  assert.deepEqual(Object.keys(front),[...locations]);
  assert.equal(Object.keys(side).length,6);
  assert.equal(Object.keys(landscapeCredits(false)).length,6);
  assert.ok(JSON.stringify(front).length<32768);
  const check=(item,info)=>{
    assert.equal(new URL(item.source).host,'commons.wikimedia.org');
    assert.equal(new URL(item.url).host,'upload.wikimedia.org');
    assert.equal(new URL(item.href).host,'creativecommons.org');
    assert.ok(item.creator&&item.license&&item.size<64000000);
    assert.match(item.sha256,/^[0-9a-f]{64}$/);
    for(const token of [item.creator,item.source,item.license,item.href])assert.ok(info.includes(token));
    assert.ok(info.length<2400);
  };
  for(const [id,item] of Object.entries(views)){
    const key=id.replace(/^side-/,'');
    assert.ok(locations.includes(key));
    check(item,(key===id?front:side)[key]);
    assert.ok(item.limit<item.cap&&item.sky>=0&&item.foot<=1&&item.foot>item.sky);
    for(const line of [item.crest,item.edge,...(item.contour||[])].filter(Boolean)){
      let prev=-1;
      for(const [x,y]of line){
        assert.ok(x>=0&&x<=1&&x>prev&&y>=0&&y<=1,id+' contour');
        prev=x;
      }
    }
  }
  for(const item of Object.values(faces))check(item,front[item.place]);
  for(const profile of profiles){
    assert.ok(faces[profile.id]);
    let last=profile.h;
    for(let j=0;j<=256;j++){
      const [y,x0,x1]=section(profile,j/256);
      assert.ok(y>=0&&y<last&&x0>=0&&x0<x1&&x1<profile.w);
      last=y;
    }
  }
});

test('packaging requires a complete route, only includes paired portrait files and ignores unrelated media',async t=>{
  const dir=await mkdtemp(join(tmpdir(),'carriage-'));
  t.after(()=>rm(dir,{recursive:true,force:true}));
  const root=join(dir,'HomeStudio');await mkdir(root);
  const tile=png(16,16,Buffer.alloc(1024,219));
  const put=(name,file=tile)=>writeFile(join(root,name),file);
  for(const key of ['window-sun','window-shade','seat-sun','seat-shade','horizon','grove-sun',
    'skies','window-reverse','linen-reverse','ledge-sun','ledge-shade','ledge-reverse',
    'fuji','giza','amalfi','picchu','matterhorn','faces','vista-side-unknown'])await put(key+'.png');
  await put('teton.bin',Buffer.alloc(1024*1280*3));
  const pair=async key=>{
    await put('vista-'+key+'.png');await put('vista-'+key+'.bin',Buffer.alloc(fieldSize));
  };
  for(const key of locations)if(!['teton','giza','reine'].includes(key))await pair(key);
  await pair('side-picchu');
  await put('vista-side-reine.png');
  let names=coachFiles(dir);
  assert.ok(names.includes('fuji.png'));
  assert.equal(names.some(n=>n.startsWith('vista-')||n==='faces.png'),false);
  await pair('reine');
  names=coachFiles(dir);
  for(const good of ['vista-fuji.bin','vista-reine.png','vista-side-picchu.bin','vista-side-picchu.png','faces.png'])
    assert.ok(names.includes(good));
  for(const bad of ['fuji.png','giza.png','vista-side-reine.png','vista-side-unknown.png'])assert.ok(!names.includes(bad));
  await put('vista-side-picchu.bin',Buffer.alloc(211));
  assert.throws(()=>coachFiles(dir),/terrain field/);
});

test('a missing portrait field releases the image then falls back to the matching front pair',async()=>{
  for(const broken of ['field','image','short']){
    const images=[],freed=[];
    const mark=new Uint16Array(fieldSize/2);mark[1]=42532;
    const pane=await openRelief('amalfi',true,{
      image:name=>{
        images.push(name);
        if(broken==='image'&&name.includes('side'))throw Error('image');
        return {name,userData:{}};
      },
      field:name=>{
        if(name.includes('side')){
          if(broken==='field')throw Error('field');
          return new ArrayBuffer(17);
        }
        return mark.buffer;
      },
      release:t=>freed.push(t.name)
    });
    assert.deepEqual(images,['vista-side-amalfi','vista-amalfi']);
    assert.equal(pane.userData.field[1],42532);
    assert.equal(pane.userData.side,false);
    assert.deepEqual(freed,broken==='image'?[]:['vista-side-amalfi']);
  }
  await assert.rejects(openRelief('../outside',false,{}),/Unknown/);
});

test('closing while relief loads cannot start a fallback download or leak the bitmap',async()=>{
  const cancel=new AbortController();
  let loads=0,freed=0;
  await assert.rejects(openRelief('goreme',true,{
    signal:cancel.signal,image:()=>{loads++;return {userData:{}};},
    field:()=>{cancel.abort();return new ArrayBuffer(fieldSize);},release:()=>freed++
  }),{name:'AbortError'});
  assert.equal(loads,1);assert.equal(freed,1);
});

test('a bad preload holds the last stop and gets one fresh attempt on the next circuit',async()=>{
  for(const fail of ['transfer','fetch']){
    const settings={route:'giza,reine,teton',dwell:'24'};
    let calls=0,freed=0;
    const trip=travel({initial:settings,available:true,world:true,wake(){},get:key=>{
      assert.equal(key,'reine');calls++;
      if(calls===1&&fail==='fetch')throw Error('unavailable');
      return {key};
    },release:()=>freed++});
    const renderer={initTexture(){if(fail==='transfer'&&calls===1)throw Error('bad upload');}};
    const read=t=>trip.sample(t,settings,renderer);
    await trip.ready;
    assert.equal(read(0).key,'giza');
    assert.equal(calls,0);
    read(4);await setImmediate();read(5);
    for(let i=6;i<44;i++){
      assert.equal(read(i).key,'giza');
      await setImmediate();
    }
    assert.equal(calls,1);
    assert.equal(read(44).key,'teton');
    read(70);assert.equal(read(76).key,'giza');
    await setImmediate();read(77);
    assert.equal(calls,2);assert.equal(read(92).key,'reine');
    trip.dispose();
    assert.equal(freed,fail==='fetch'?1:2);
  }
});
