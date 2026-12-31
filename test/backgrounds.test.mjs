// All fixture files are synthetic and private to this test process.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {tmpdir} from 'node:os';
import {join,dirname} from 'node:path';
import {mkdir,mkdtemp,rm,readFile,writeFile,rename} from 'node:fs/promises';
import {scanBackgrounds,backgrounds,thumbnail} from '../server/backgrounds.mjs';
import {archiveIndex,sceneSource,textureHeader,webSource} from '../server/scene-source.mjs';
import {decodeBlock} from '../tools/wallpaper/projection.js';

const video=Buffer.concat([Buffer.from('\0\0\0\u0018ftypisom'),Buffer.alloc(52)]);
const jpg=Buffer.from('ffd8ffe000010101ffd9','hex');
const screens=[{portrait:false},{portrait:true}];
const asBytes=v=>Buffer.isBuffer(v)?v:Buffer.from(typeof v==='string'?v:JSON.stringify(v));
async function put(folder,name,value){
  const f=join(folder,name);
  await mkdir(dirname(f),{recursive:true});
  await writeFile(f,asBytes(value));
  return f;
}
async function steam(t){
  const root=await mkdtemp(join(tmpdir(),'home-test-'));
  t.after(()=>rm(root,{recursive:true,force:true,maxRetries:3}));
  const workshop=join(root,'steamapps/workshop/content/431960');
  const project=async (id,manifest,files={})=>{
    const dir=join(workshop,String(id));
    await put(dir,'project.json',manifest);
    for(const [k,v] of Object.entries(files))await put(dir,k,v);
    return dir;
  };
  const scan=()=>scanBackgrounds(root);
  const film=id=>project(id,{title:'Test '+id,type:'video',file:'clip.mp4',preview:'still.jpg'},
    {'clip.mp4':video,'still.jpg':jpg});
  return {root,project,scan,film};
}

function u(n){const b=Buffer.alloc(4);b.writeUInt32LE(n);return b;}
function pack(files){
  const entries=[],payload=[];
  let pos=0;
  for(const [name,data] of Object.entries(files)){
    const b=asBytes(data),key=Buffer.from(name);
    entries.push(u(key.length),key,u(pos),u(b.length));payload.push(b);pos+=b.length;
  }
  return Buffer.concat([u(8),Buffer.from('PKGV0001'),u(payload.length),...entries,...payload]);
}
function tex({data=Buffer.alloc(64),flags=0,pixel=0,format=-1,lz=0}={}){
  const h=Buffer.alloc(87);
  h.write('TEXV0005\0TEXI0001\0',0);
  h.write('TEXB0003\0',46);
  h.writeUInt32LE(pixel,18);h.writeUInt32LE(flags,22);
  for(const off of [26,30,34,38,67,71])h.writeUInt32LE(4,off);
  h.writeInt32LE(format,59);h.writeUInt32LE(1,55);h.writeUInt32LE(1,63);
  h.writeUInt32LE(lz?1:0,75);h.writeUInt32LE(lz,79);
  h.writeUInt32LE(data.length,83);
  return Buffer.concat([h,data]);
}
const range=h=>textureHeader(h,{path:'sample.tex',size:h.length,offset:11});
const row=(library,title)=>[...library.maps.values()].find(s=>s.title===title);

test('Scan restricts file formats and roots and sends only safe titles and opaque keys',async t=>{
  const {root,project,film,scan}=await steam(t);
  await film(2);await film(10);
  await project(3,{type:'video',title:'[HD]\u202e Wind',file:'ok.MP4',preview:'../private.jpg'},{'ok.MP4':video});
  await project(4,{type:'application',file:'app.exe'},{'app.exe':'inert'});
  await project(5,{type:'video',file:'bad.mp4'},{'bad.mp4':'wrong format'});
  await project(6,{type:'web',file:'../4/evil.html'});
  await project(7,{type:'video',file:'C:\\other.mp4'});
  await project(8,{preset:{},dependency:999});
  await project('invalid',{type:'video',file:'v.mp4'},{'v.mp4':video});
  await project(9,'{');
  const original=await scan();
  assert.equal(original.maps.size,3);
  const item=row(original,'Test 2');
  assert.match((await thumbnail(item)).image,/^data:image\/jpeg;base64,/);
  assert.deepEqual(await thumbnail(row(original,'Wind')),{});
  await put(item.path,'still.jpg','wrong bytes');
  assert.deepEqual(await thumbnail(item),{});
  const app=backgrounds({directory:root,send:()=>assert.fail(),scan});
  t.after(()=>app.close());
  await app.start(screens);
  const list=await app.action(1,{op:'backdrops'});
  assert.deepEqual(list.rows.map(s=>s.title),['Test 2','Test 10','Wind']);
  assert.ok(list.left&&list.wide==='local'&&list.seat==='local');
  for(const choice of list.rows){
    assert.match(choice.id,/^[a-f0-9]{64}$/);
    assert.deepEqual(Object.keys(choice).sort(),['id','source','title','type']);
  }
  await assert.rejects(app.action(0,{op:'backdrops'}));
  for(const bad of [{op:'star',on:'yes',id:item.id},{op:'preview',id:'..'},
    {op:'preview',id:item.id,path:'file'},{op:'background',id:'local',side:'unknown'},
    {op:'background',side:'seat',id:'0'.repeat(64)}])await assert.rejects(app.action(1,bad));
});

test('Each screen commits only after matching decode and favorites survive a missing drive',async t=>{
  const {root,film,scan}=await steam(t);
  await film(1);await film(2);
  const list=await scan(),a=row(list,'Test 1').id,b=row(list,'Test 2').id;
  const stateFile=join(root,'home-backgrounds.json');
  let app,offline=false,denied=false;
  const calls=[];
  async function boot(){
    app=backgrounds({directory:root,scan:async()=>offline?{maps:new Map()}:scan(),
      send:m=>{
        calls.push(m);
        if(m.mode==='native')return;
        app.decoded(1-m.i,m.id,true,m.token);
        app.decoded(m.i,m.id,true,'wrong');
        app.decoded(m.i,'wrong',true,m.token);
        app.decoded(m.i,m.id,!(denied&&m.id===b),m.token);
      }});
    await app.start(screens);
  }
  const choose=(side,id)=>app.action(1,{op:'background',side,id});
  t.after(()=>app?.close());
  await boot();
  const pending=choose('wide',a);
  await assert.rejects(choose('wide',b));
  assert.equal((await pending).wide,a);
  assert.equal(calls[0].i,0);
  assert.equal(calls[0].mode,'video');
  assert.equal(calls[0].parts[0].length,video.length);
  assert.equal(app.report(0),'video');
  assert.equal(app.report(1),'native');
  denied=true;
  await assert.rejects(choose('wide',b));
  assert.deepEqual(calls.map(m=>m.id),[a,b,a]);
  denied=false;
  await choose('seat',b);
  assert.equal(calls.at(-1).i,1);
  await app.action(1,{op:'star',id:b,on:true});
  await app.action(1,{op:'star',id:b,on:true});
  const stored=await readFile(stateFile,'utf8');
  assert.deepEqual(JSON.parse(stored),{wide:a,seat:b,stars:[b]});
  await app.close();offline=true;await boot();
  assert.equal((await app.action(1,{op:'backdrops'})).seat,'local');
  await app.close();
  assert.equal(await readFile(stateFile,'utf8'),stored);
  offline=false;await boot();
  assert.deepEqual(calls.slice(-2).map(m=>[m.i,m.id]),[[0,a],[1,b]]);
  await choose('seat','local');
  assert.equal(app.report(1),'native');
  assert.equal(app.report(0),'video');
  await app.action(1,{op:'star',id:b,on:false});
  assert.deepEqual(JSON.parse(await readFile(stateFile,'utf8')),{wide:a,seat:'local',stars:[]});
});

test('A late read error affects only its own active clip, retaining the choice for next sign-in',async t=>{
  const {root,film,scan}=await steam(t);
  await film(1);
  const calls=[];
  const app=backgrounds({directory:root,scan,send:m=>{
    calls.push(m);
    if(m.mode==='video')app.decoded(m.i,m.id,true,m.token);
  }});
  t.after(()=>app.close());await app.start(screens);
  const {rows:[{id}]}=await app.action(1,{op:'backdrops'});
  for(const side of ['wide','seat','wide'])await app.action(1,{op:'background',side,id});
  await app.decoded(0,id,false,calls[0].token);
  assert.equal(calls.length,3);
  await app.decoded(0,id,false,calls[2].token);
  assert.equal(app.report(0),'native');
  assert.equal(app.report(1),'video');
  assert.equal(calls.at(-1).i,1);
  assert.equal(JSON.parse(calls.at(-1).json).state.wide,'local');
  assert.equal(JSON.parse(await readFile(join(root,'home-backgrounds.json'))).wide,id);
});

test('A timed-out, replaced or canceled file never becomes the saved background',async t=>{
  const {film,root,scan}=await steam(t);
  const dir=await film(1);
  const sent=[];
  const app=backgrounds({directory:root,scan,timeout:60,send:m=>sent.push(m)});
  await app.start([screens[0]]);
  const {rows:[{id}]}=await app.action(0,{op:'backdrops'});
  const select=side=>app.action(0,{op:'background',side,id});
  await assert.rejects(select('seat'));
  await assert.rejects(select('wide'));
  assert.deepEqual(sent.map(m=>m.mode),['video','native']);
  app.decoded(0,id,true,sent[0].token);
  assert.equal(app.report(0),'native');
  await rename(join(dir,'clip.mp4'),join(dir,'moved.mp4'));
  await assert.rejects(select('wide'));
  assert.equal(sent.at(-1).mode,'native');
  await app.close();
  await assert.rejects(select('wide'));
  await assert.rejects(readFile(join(root,'home-backgrounds.json')),{code:'ENOENT'});
});

test('Only valid package slices, texture formats and complete LZ4 blocks enter the renderer',()=>{
  const bytes=pack({'scene.json':{},'../secret.json':'bad','other.exe':'file','materials/test.tex':tex()});
  const index=archiveIndex(bytes,bytes.length);
  assert.deepEqual([...index.keys()],['scene.json','materials/test.tex']);
  const part=index.get('materials/test.tex');
  assert.equal(part.offset+part.size,bytes.length);
  assert.throws(()=>archiveIndex(bytes,bytes.length-1));
  assert.throws(()=>archiveIndex(bytes.subarray(0,22),bytes.length));
  assert.throws(()=>archiveIndex(Buffer.alloc(16),16));
  assert.equal(range(tex()).info.codec,'rgba');
  for(const [pixel,size,codec] of [[4,16,'bc3'],[6,16,'bc2'],[7,8,'bc1'],[8,32,'rg'],[9,16,'r']])
    assert.equal(range(tex({pixel,data:Buffer.alloc(size)})).info.codec,codec);
  assert.equal(range(tex({format:13})).info.codec,'png');
  assert.equal(range(tex({format:2})).info.codec,'jpeg');
  assert.equal(range(tex({flags:32,data:video})).range.offset,98);
  assert.throws(()=>range(tex({flags:32})));
  assert.throws(()=>range(tex({pixel:20})));
  assert.throws(()=>range(tex({lz:1024})));
  assert.throws(()=>range(tex().subarray(0,99)));
  assert.equal(Buffer.from(decodeBlock(Uint8Array.of(0x24,65,66,2,0,0x10,67),11)).toString(),'ABABABABABC');
  assert.deepEqual(decodeBlock(Uint8Array.of(0x10,7,1,0),5),new Uint8Array(5).fill(7));
  for(const bytes of [[0x11,1,0,0],[0x10,1,2,0],[0xf0],[0x60,1],[0x1f,65,1,0,255]])
    assert.throws(()=>decodeBlock(Uint8Array.from(bytes),5));
  assert.throws(()=>decodeBlock(Uint8Array.of(0),101*1024**2));
});

test('Loose and packed projects keep layer order, preset visibility, masks and embedded video offsets',async t=>{
  const {project,scan}=await steam(t);
  const files={
    'scene.json':{general:{orthogonalprojection:{width:640,height:480}},objects:[
      {image:'models/sky.json',origin:'320 240',size:'640 480',
        effects:[{file:'effects/waterwaves/effect.json',passes:[{textures:['rainmask'],constantshadervalues:{speed:4}}]}]},
      {image:'models/sky.json',visible:{user:'show',value:true},size:'100 50',alpha:.45},
      {particle:'particles/snow.json'},{image:'../../private.json'},{script:'throw Error()'}]},
    'models/sky.json':{material:'materials/sky.json'},
    'materials/sky.json':{passes:[{textures:['sky']}]},
    'materials/sky.tex':tex(),
    'materials/rainmask.tex':tex({data:Buffer.alloc(16),pixel:9})
  };
  const manifest={title:'Loose',type:'scene',file:'scene.json',general:{properties:{show:{value:true}}}};
  await project(1,manifest,files);
  await project(2,{...manifest,title:'Packed'},{'scene.pkg':pack(files)});
  await project(3,{title:'Preset',dependency:2,preset:{show:false}});
  const mp4=pack({...files,'materials/sky.tex':tex({flags:32,data:video})});
  await project(4,{...manifest,title:'Clip'},{'scene.pkg':mp4});
  const library=await scan();
  const loose=await sceneSource(row(library,'Loose'));
  const packed=await sceneSource(row(library,'Packed'));
  assert.equal(packed.mode,'scene');
  assert.deepEqual(packed.plan,loose.plan);
  assert.equal(packed.plan.layers.length,2);
  assert.equal(packed.plan.layers[1].alpha,.45);
  assert.deepEqual(packed.plan.particles,['snow']);
  assert.deepEqual(packed.plan.layers[0].effects,[{kind:'waves',mask:1,speed:2,strength:1}]);
  assert.equal(packed.parts.length,2);
  assert.ok(!JSON.stringify(packed.plan).includes('sky'));
  const preset=await sceneSource(row(library,'Preset'));
  assert.equal(preset.plan.layers.length,1);
  const embedded=await sceneSource(row(library,'Clip'));
  assert.equal(embedded.mode,'video');
  const [{offset,length}]=embedded.parts;
  assert.deepEqual(mp4.subarray(offset,offset+length),video);
});

test('Unsupported 3D projects explicitly use preview only, and web manifests stay local and bounded',async t=>{
  const {root,project,scan}=await steam(t);
  await project(1,{title:'Rig',file:'scene.json',type:'scene',preview:'preview.jpg'},
    {'scene.json':{objects:[{model:'custom'}]},'preview.jpg':jpg});
  await project(2,{title:'Web',file:'home test.html',type:'web',general:{properties:{
    brightness:{value:.3},network:{value:'https://example.invalid'},path:{value:'C:\\private'},constructor:{value:2}}}},
    {'home test.html':'<div>Test</div>','ui/scripts.js':'void 0','font.woff':'font','file.exe':'inert','.private/data.json':{}});
  const library=await scan(),config=await webSource(row(library,'Web'));
  assert.equal(config.mode,'web');
  assert.equal(config.plan.page,'home%20test.html');
  assert.deepEqual(config.plan.properties,{brightness:{value:.3}});
  assert.deepEqual(config.parts.map(p=>p.key).sort(),['font.woff','home%20test.html','ui/scripts.js']);
  const app=backgrounds({directory:root,scan,send:m=>app.decoded(m.i,m.id,true,m.token)});
  t.after(()=>app.close());
  await app.start(screens);
  const result=await app.action(1,{op:'background',side:'wide',id:row(library,'Rig').id});
  assert.equal(result.modes.wide,'poster');
});
