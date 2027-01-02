// Every executable in these fixtures is inert. Nothing starts a Windows app.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { epicEntry, steamEntry, scanGames, windowsHome, publicSessions, mediaBridge } from '../server/desktop.mjs';
import { startHost } from '../server/main.mjs';
import { validWrap,sleeve } from '../server/sleeves.mjs';
import { studioMaterial,textures } from '../server/materials.mjs';

function temp(t) {
  const dir = mkdtempSync(join(tmpdir(),'gm-home-'));
  t.after(()=>rmSync(dir,{recursive:true,force:true,maxRetries:4}));
  return dir;
}
const acf = '"appid" "13" "name" "Night 13" "StateFlags" "4" "installdir" "G13"';
const epic = { CatalogNamespace:'Studio_A',CatalogItemId:'showcase',AppName:'demo-3',DisplayName:'Demo',
  LaunchCommand:'--ignored',LaunchExecutable:'ignore.exe' };
const token = 'f'.repeat(64);
const track = { id:token,title:'Fixture',artist:'Studio',player:'Chrome',next:true,previous:false,playing:true,toggle:true };
const game = steamEntry(acf,'13');

test('store metadata only builds constrained launcher identities',()=>{
  assert.equal(game.uri,'steam://rungameid/13');
  assert.equal(steamEntry(acf,'15'),undefined);
  assert.equal(steamEntry(acf.replace('"4"','"2"'),'13'),undefined);
  assert.equal(steamEntry(acf.replace('G13','../windows'),'13'),undefined);
  assert.equal(steamEntry(acf.replace('Night 13','Steamworks Common Redistributables'),'13'),undefined);
  assert.equal(epicEntry(epic).uri,'com.epicgames.launcher://apps/Studio_A%3Ashowcase%3Ademo-3?action=launch&silent=true');
  for(const patch of [{AppName:'a?run=file'}, {CatalogItemId:'a%25'}, {AppName:'../level'},
    {bIsApplication:false},{bIsPlugin:true},{bIsDLC:true},{bIsIncompleteInstall:true},{MainGameAppName:'other'}])
    assert.equal(epicEntry({...epic,...patch}),undefined);
});

test('installed folders, nested Steam capsules and image type checks stay on the PC',async t=>{
  const dir=temp(t),steam=join(dir,'steam'),apps=join(steam,'steamapps');
  const cache=join(steam,'appcache/librarycache/13','a'.repeat(40));
  mkdirSync(cache,{recursive:true});mkdirSync(join(apps,'common/G13'),{recursive:true});
  writeFileSync(join(apps,'appmanifest_13.acf'),acf);
  writeFileSync(join(apps,'appmanifest_14.acf'),acf.replaceAll('13','14'));
  const file=join(cache,'library_capsule.jpg');
  const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+X2RAAAAAASUVORK5CYII=','base64');
  writeFileSync(file,png);
  const home=windowsHome(dir,{scan:()=>scanGames({steam,epic:dir})});
  const data=await home.command({action:'games'});
  assert.deepEqual(data.games,[{id:game.id,title:game.title,store:'Steam',portrait:true,cover:'pc-art/'+game.id}]);
  assert.deepEqual(await home.art(game.id),{bytes:png,type:'image/png'});
  assert.equal(await home.art('../other'),null);
  writeFileSync(file,'<svg></svg>');
  assert.equal(await home.art(game.id),undefined);
  writeFileSync(file,png);
  writeFileSync(join(cache,'library_hero.jpg'),png);
  writeFileSync(join(cache,'logo.png'),png);
  const other=windowsHome(dir,{scan:()=>scanGames({steam,epic:dir})});
  const cards=(await other.command({action:'games'})).games;
  assert.deepEqual(cards,[{...data.games[0],reverse:'pc-art/'+game.id+'/reverse',logo:'pc-art/'+game.id+'/logo'}]);
  const host=await startHost({directory:dir,port:0,config:{},testing:{desktop:other}});
  t.after(()=>host.close());
  const {origin}=host,homePage=await fetch(origin),cookie=homePage.headers.get('set-cookie').split(';')[0];
  for(const item of [cards[0].cover,cards[0].reverse,cards[0].logo]){
    const url=origin+'/'+item;
    assert.equal((await fetch(url)).status,401);
    const image=await fetch(url,{headers:{cookie}});
    assert.equal(image.headers.get('content-type'),'image/png');
    assert.deepEqual(Buffer.from(await image.arrayBuffer()),png);
    assert.equal((await fetch(url+'?extra',{headers:{cookie}})).status,404);
  }
  writeFileSync(join(cache,'library_hero.jpg'),'<svg></svg>');
  assert.equal(await other.art(game.id,'reverse'),undefined);
  assert.deepEqual(await other.art(game.id,'logo'),{bytes:png,type:'image/png'});
});

test('a full sleeve is PC only, validates its bounds and cannot name arbitrary files',async t=>{
  const directory=temp(t),id='tt0111111',dir=join(directory,'CaseSleeves');
  mkdirSync(dir);
  // Synthetic JPEG frame header. No artwork files are required for the route.
  function header(w,h){
    const b=Buffer.alloc(82);
    b.writeUInt16BE(0xffd8);b.writeUInt16BE(0xffe0,2);b.writeUInt16BE(8,4);
    b.writeUInt16BE(0xffc0,12);b.writeUInt16BE(17,14);b[16]=8;
    b.writeUInt16BE(h,17);b.writeUInt16BE(w,19);b.writeUInt16BE(0xffd9,80);return b;
  }
  const ok=header(1700,1050);assert.equal(validWrap(ok),true);
  for(const bytes of [Buffer.alloc(0),ok.subarray(0,79),header(440,295),header(800,1150),
    header(1000,1000),header(2950,490),header(6000,3500)])assert.equal(validWrap(bytes),false);
  writeFileSync(join(dir,id+'.jpg'),ok);
  assert.deepEqual(await sleeve(directory,id),ok);
  assert.equal(await sleeve(directory,'../'+id),undefined);
  for(const enabled of [true,false]){
    const host=await startHost({directory,port:0,config:{},testing:enabled?{desktop:{art:async()=>null}}:{}});
    try{
      const page=await fetch(host.origin),headers={cookie:page.headers.get('set-cookie').split(';')[0]};
      const url=host.origin+'/sleeves/'+id+'.jpg';
      assert.equal((await fetch(url)).status,401);
      const response=await fetch(url,{headers});
      assert.equal(response.status,enabled?200:404);
      if(enabled)assert.deepEqual(Buffer.from(await response.arrayBuffer()),ok);
      assert.equal((await fetch(url+'?extra',{headers})).status,404);
      assert.equal((await fetch(host.origin+'/pc-art/'+game.id+'/logo',{headers})).status,enabled?404:403);
    }finally{await host.close();}
  }
  writeFileSync(join(dir,id+'.jpg'),header(500,500));
  assert.equal(await sleeve(directory,id),undefined);
});

test('studio only serves known, unmodified textures',async t=>{
  const directory=temp(t),dir=join(directory,'HomeMaterials');
  mkdirSync(dir);assert.equal(textures.length,12);
  for(const name of ['walnut.jpg','reading.png','unknown.jpg']){
    writeFileSync(join(dir,name),'bad data');
    assert.equal(await studioMaterial(directory,name),undefined);
  }
  assert.equal(await studioMaterial(directory,'../walnut.jpg'),undefined);
});

test('game launch requires a scanned identity, origin-independent input cannot add arguments',async t=>{
  const dir=temp(t),log=[];
  const home=windowsHome(dir,{scan:async()=>[game],run:async g=>log.push(g.uri),send:async()=>({cancelled:true})});
  const invalid=[{},null,[],{action:'choose',id:token},{action:'games',file:'test.exe'},
    {action:'launch',id:'steam://rungameid/13'},{action:'launch',id:game.id},{action:'launch',id:token},
    {action:'launch',id:game.id,args:'extra'},{action:'toggle',id:token}];
  for(const body of invalid)await assert.rejects(home.command(body),{status:422});
  await home.command({action:'games'});
  await assert.rejects(home.command({action:'unlink',id:game.id}),{status:422});
  assert.equal((await home.command({action:'choose'})).games.length,1);
  assert.deepEqual(await home.command({action:'launch',id:game.id}),{requested:true});
  await assert.rejects(home.command({action:'launch',id:game.id}),{status:422});
  assert.deepEqual(log,[game.uri]);
});

test('native choice is private, survives a reopen and cannot launch a replaced executable',
  {skip:process.platform!=='win32'},async t=>{
  const dir=temp(t),file=join(dir,'test.exe');
  writeFileSync(file,'not a program');
  const base={scan:async()=>[],send:async()=>({file,title:'Rally'})};
  const home=windowsHome(dir,base);
  const list=await home.command({action:'choose'});
  assert.equal(list.games[0].store,'Linked');
  assert.doesNotMatch(JSON.stringify(list),/exe|file|[/\\]/i);
  const reopened=windowsHome(dir,base);
  assert.deepEqual(await reopened.command({action:'games'}),list);
  const id=list.games[0].id;
  writeFileSync(file,'a changed, inert sample');
  await assert.rejects(reopened.command({action:'launch',id}),/changed/);
  assert.equal((await home.command({action:'unlink',id})).games.length,0);
  assert.equal(readFileSync(file,'utf8'),'a changed, inert sample');
});

test('a damaged game list is retained and a second Windows picker is blocked',async t=>{
  const dir=temp(t),path=join(dir,'home-games.json');
  const opts={scan:async()=>[]};
  let done;
  const home=windowsHome(dir,{...opts,send:()=>new Promise(r=>{done=r;})});
  const choice=home.command({action:'choose'});
  assert.equal(home.busy,true);
  await assert.rejects(home.command({action:'choose'}),{status:422});
  while(!done)await new Promise(r=>setImmediate(r));
  done({cancelled:true});await choice;
  assert.equal(home.busy,false);
  writeFileSync(path,'unreadable');
  await assert.rejects(home.command({action:'choose'}),/original/);
  assert.equal(readFileSync(path,'utf8'),'unreadable');
});

test('transport uses only reported buttons on the same Windows session and retries stale metadata',async t=>{
  const dir=temp(t),calls=[];
  let time=5000,live=true;
  const windows={available:true,sessions:[{...track,title:'A\nB',executable:'sensitive.exe',source:'private'}, {title:'bad id'},null,
    {...track,title:' \r\n\u202e  '},{...track,title:{}}]};
  const home=windowsHome(dir,{now:()=>time,send:async (action,id)=>{
    calls.push([action,id]);
    return action==='sessions'?windows:{ok:live};
  }});
  assert.deepEqual(publicSessions({}),{available:false,sessions:[]});
  const get=()=>home.command({action:'sessions'});
  const [r]=await Promise.all([get(),get()]);await get();
  assert.equal(calls.length,1);
  assert.equal(r.sessions.length,1);
  assert.equal(r.sessions[0].title,'A B');
  assert.doesNotMatch(JSON.stringify(r),/sensitive|private|executable/);
  await assert.rejects(home.command({action:'previous',id:token}),{status:422});
  await assert.rejects(home.command({action:'toggle',id:'a'.repeat(64)}),{status:422});
  assert.deepEqual(await home.command({action:'toggle',id:token}),{ok:true});
  await assert.rejects(home.command({action:'next',id:token}),{status:422});
  live=false;time+=300;
  await assert.rejects(home.command({action:'next',id:token}),/player/);
  await get();assert.equal(calls.length,4);
  const muted=windowsHome(dir,{send:async()=>{throw Error('no bridge');}});
  assert.deepEqual(await muted.command({action:'sessions'}),{available:false,sessions:[]});
});

test('the album sleeve is limited to a known Windows track with a bounded, inline JPEG',async t=>{
  const dir=temp(t);
  let image='https://other.example/art';
  const home=windowsHome(dir,{send:async action=>action==='sessions'?{available:true,sessions:[track]}:{image}});
  const sleeve=()=>home.command({action:'sleeve',id:track.id});
  await assert.rejects(sleeve(),{status:422});
  await home.command({action:'sessions'});
  assert.equal((await sleeve()).image,'');
  image='/9j/'+'A'.repeat(214001);
  assert.equal((await sleeve()).image,'');
  image='/9j/AA==';
  assert.equal((await sleeve()).image,'data:image/jpeg;base64,'+image);
});

test('desktop surface requires capability, exact URL, local session, POST, origin and request header',async t=>{
  const dir=temp(t),desktop=windowsHome(dir,{scan:async()=>[game]});
  const host=await startHost({directory:dir,port:0,config:{},testing:{desktop}});
  t.after(()=>host.close());
  const {origin}=host;
  const response=await fetch(origin);
  const cookie=response.headers.get('set-cookie').split(';')[0];
  assert.match(await response.text(),/name="goster-desktop"/);
  const body=JSON.stringify({action:'games'});
  const headers={cookie,origin,'X-GosterMovies':'1','Content-Type':'application/json'};
  const request=(change={},path='/api/desktop',content=body)=>fetch(origin+path,{method:'POST',headers:{...headers,...change},body:content});
  assert.equal((await request({cookie:''})).status,401);
  assert.equal((await request({origin:'https://other.example'})).status,403);
  assert.equal((await request({'X-GosterMovies':''})).status,403);
  assert.equal((await request({'x-forwarded-host':'other.example'})).status,403);
  assert.equal((await request({},'/api/desktop?extra')).status,400);
  assert.equal((await request({},undefined,' '.repeat(520)+body)).status,400);
  assert.equal((await fetch(origin+'/api/desktop',{headers})).status,405);
  const response2=await request();
  assert.match(response2.headers.get('cache-control'),/no-store/);
  assert.equal((await response2.json()).games.length,1);
  assert.equal((await fetch(origin+'/pc-art/'+game.id)).status,401);
  assert.equal((await fetch(origin+'/pc-art/'+game.id+'?x',{headers})).status,404);
  const base=await startHost({directory:temp(t),port:0,config:{},testing:{}});
  t.after(()=>base.close());
  const landing=await fetch(base.origin);
  assert.doesNotMatch(await landing.text(),/name="goster-desktop"/);
  const disabled=await fetch(base.origin+'/api/desktop',{method:'POST',body,headers:{...headers,origin:base.origin,
    cookie:landing.headers.get('set-cookie').split(';')[0]}});
  assert.equal(disabled.status,403);
});

test('media pipe accepts only enumerated transport operations and no instructions after close',async()=>{
  let calls=0;
  const media=mediaBridge({build:async()=>{calls++;throw new Error('unexpected');}});
  for(const [command,id] of [['next','a'],['seek',token],['sessions',token],['toggle',token+'\nnext']]){
    await assert.rejects(media.send(command,id),{status:422});
  }
  media.close();
  await assert.rejects(media.send('sessions'),{status:422});
  assert.equal(calls,0);
});

test('only the private desk may read a Chrome fallback, never the controller or public list',async t=>{
  const commands=[];
  const home=windowsHome(temp(t),{send:async action=>{
    commands.push(action);
    return action==='caption'?{id:token,title:' Evening\ntrain ',extra:'secret'}:{available:false};
  }});
  assert.deepEqual(await home.musicCaption(),{id:token,title:'Evening train',artist:'YouTube Music',
    player:'Chrome',playing:true,caption:true});
  await assert.rejects(home.command({action:'caption'}));
  assert.deepEqual(await home.command({action:'sessions'}),{available:false,sessions:[]});
  for(const action of ['previous','toggle','next','sleeve'])await assert.rejects(home.command({action,id:token}));
  assert.deepEqual(commands,['caption','sessions']);
});
