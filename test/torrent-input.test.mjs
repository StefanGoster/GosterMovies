import { test } from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { Readable } from 'node:stream';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { setTimeout as delay } from 'node:timers/promises';
import { fetchTorrent, forEngine, magnetHash, maxTorrent, parseTorrent, publicAddress, safePath } from '../server/torrent-input.mjs';
import { exactVideo, torrentShelf } from '../server/torrents.mjs';

const str = text => Buffer.byteLength(text)+':'+text;
const enc = x => typeof x === 'number' ? 'i'+x+'e' : typeof x === 'string' ? str(x)
  : Array.isArray(x) ? 'l'+x.map(enc).join('')+'e'
    : 'd'+Object.keys(x).sort().map(k=>str(k)+enc(x[k])).join('')+'e';
const info = {name:'Reel', files:[
  {length:53,path:['10.mp4']},{length:44,path:['2.mp4']},{length:8,path:['art.png']},
], 'piece length':16384, pieces:'p'.repeat(20)};
const file = (data=info)=>Buffer.from(enc({info:data,announce:'https://unused.invalid/secret','url-list':['https://unused.invalid/seed']}));
const bad = {code:'TORRENT',status:422};
const hash = 'a'.repeat(40);
const signal = () => new AbortController().signal;
const dir = t => {
  const path=mkdtempSync(join(tmpdir(),'gm-import-'));
  t.after(()=>rmSync(path,{recursive:true,force:true}));
  return path;
};
test('magnet input reads a single v1 hash and never uses trackers, display names or web seeds',()=>{
  assert.equal(magnetHash('magnet:?xt=urn%3Abtih%3A'+hash+'&tr=http://example.invalid&dn=ignored&ws=http://localhost'),hash);
  assert.equal(magnetHash(hash.toUpperCase()),hash);
  assert.equal(magnetHash('A'.repeat(32)),'0'.repeat(40));
  for(const text of ['','https://example.org','magnet:?xt=urn:btmh:zzz',null,'#'.repeat(16400),
    'magnet:?xt=urn:btih:'+hash+'&xt=urn:btih:'+hash])assert.throws(()=>magnetHash(text),bad);
});
test('only the original v1 info dictionary and approved trackers reach the player',()=>{
  const {raw,files,hash}=parseTorrent(file());
  assert.equal(raw.toString(),enc(info));assert.equal(files[1].path,'Reel/2.mp4');
  const clean=forEngine(raw,hash,['udp://test.invalid:1234/announce']);
  assert.equal(parseTorrent(clean).hash,hash);
  assert.doesNotMatch(clean.toString(),/unused|secret|seed/);
  assert.match(clean.toString(),/test\.invalid/);
  assert.throws(()=>forEngine(raw,'1'.repeat(40),[]),bad);
});
test('malformed metainfo, unsafe paths, private trackers and ambiguous file trees are rejected',()=>{
  for(const path of ['../a.mkv','b//c','a/.','a/..','a\\x','C:/film','\u202e.exe','a\n.mp4','/one'])assert.equal(safePath(path),false);
  for(const invalid of [
    {private:1},{'meta version':2},{'file tree':{}},{length:1},{pieces:'tiny'},{'piece length':0},
    {files:[{length:8,path:['..','2.mp4']}]},{files:[{length:8,path:['sub/2.mp4']}]},
    {files:[{length:8,attr:'l',path:['one.mp4']}]},{files:[info.files[1],info.files[1]]},
    {'name.utf-8':'..'},{name:'..','name.utf-8':'Reel'},{files:[]}
  ])assert.throws(()=>parseTorrent(file({...info,...invalid})),bad);
  for(const bytes of [file().subarray(0,-1),Buffer.alloc(maxTorrent+1),Buffer.from('d4:infode4:infodee'),
    Buffer.from('l'.repeat(40)+'e'.repeat(40)),Buffer.from('d4:infoi00ee'),Buffer.concat([file(),Buffer.from('z')])])
    assert.throws(()=>parseTorrent(bytes),bad);
});
test('public HTTPS metainfo uses a pinned host, bounded response and no redirects or private networks',async()=>{
  for(const ip of ['0.0.0.0','::1','100.90.0.12','127.0.0.1','10.0.1.2','192.168.2.4','169.254.169.254','172.31.1.3',
    '198.18.1.4','239.3.3.2','192.0.2.1','198.51.100.1','203.0.113.2'])assert.equal(publicAddress(ip),false);
  const link='https://samples.example/cut.torrent',allowed='93.184.216.34';
  const resolve=async host=>{assert.equal(host,'samples.example.');return [{address:allowed}]};
  let calls=0;
  const fake=(statusCode,headers={},bytes=file())=>(url,options,response)=>{
    calls++;
    assert.equal(url.href,link);assert.equal(options.agent,false);assert.equal(options.headers.Cookie,undefined);
    options.lookup('samples.example',{},(error,ip,family)=>{assert.equal(ip,allowed);assert.equal(family,4)});
    const stream=Object.assign(Readable.from([bytes]),{statusCode,headers});
    queueMicrotask(()=>response(stream));return new EventEmitter();
  };
  for(const url of ['http://samples.example/cut.torrent','https://localhost/a.torrent','https://a.local/a.torrent',
    'https://u:p@samples.example/a.torrent','https://samples.example:444/a.torrent','https://samples.example/x.mp4',
    'https://127.1/a.torrent','https://[::1]/a.torrent',link+'#secret'])
    await assert.rejects(fetchTorrent(url,signal(),resolve,fake(200)),bad);
  await assert.rejects(fetchTorrent(link,signal(),async()=>[{address:allowed},{address:'127.0.0.1'}],fake(200)),bad);
  assert.equal(calls,0);
  for(const req of [fake(302,{location:link}),fake(200,{'content-encoding':'gzip'}),fake(200,{'content-length':maxTorrent+1}),
    fake(200,{},Buffer.alloc(maxTorrent+1))])await assert.rejects(fetchTorrent(link,signal(),resolve,req),bad);
  assert.deepEqual(await fetchTorrent(link,signal(),resolve,fake(200)),file());
});
test('exact imported choices stay private across host restarts and cannot be reassigned to another file',async t=>{
  const directory=dir(t),s=torrentShelf(directory,()=>assert.fail('metadata file needs no engine'));
  t.after(()=>s.close());
  const command=body=>s.command(body,signal());
  const {ticket,videos}=await command({action:'inspect',file:file().toString('base64')});
  assert.deepEqual(videos.map(v=>v.name),['2.mp4','10.mp4']);assert.equal(videos[0].hash,undefined);
  const id=videos[0].id;
  assert.throws(()=>s.media({id}),bad);
  await assert.rejects(command({action:'choose',id,ticket:'other'}),bad);
  await command({action:'choose',id,ticket});
  assert.doesNotMatch(readFileSync(join(directory,'torrent-shelf.json'),'utf8'),/https|secret|10\.mp4|torrentFile/);
  const media=s.media({id}),fileRef={id:4,path:'Reel/2.mp4',length:44};
  assert.throws(()=>s.media({id,episode:1}),bad);
  assert.equal(exactVideo(media,media.candidate,[fileRef]),fileRef);
  for(const files of [[{...fileRef,length:43}],[{...fileRef,path:'Reel/10.mp4'}],[fileRef,fileRef],[fileRef,{...fileRef,path:'string'}]])
    assert.throws(()=>exactVideo(media,media.candidate,files));
  assert.ok(s.claim(media).raw);assert.equal(s.claim(media),undefined);
  await s.close();
  const again=torrentShelf(directory,()=>{});t.after(()=>again.close());
  assert.equal(again.media({id}).candidate.key,media.candidate.key);
  await again.command({action:'forget',id},signal());
  assert.throws(()=>again.media({id}),bad);
});
test('unclaimed magnets stop on dismissal, expiry or close, with exactly one engine handoff',async t=>{
  let stops=0;
  const s=torrentShelf(dir(t),()=>({open:async()=>[{path:'Demo.mkv',length:400}],stop:async()=>{stops++}}),{ttl:55});
  t.after(()=>s.close());
  const inspect=()=>s.command({action:'inspect',link:hash},signal());
  const a=await inspect();assert.ok(s.busy);
  await s.command({action:'dismiss',ticket:a.ticket},signal());assert.equal(stops,1);
  await inspect();await delay(129);assert.equal(stops,2);assert.equal(s.busy,false);
  const b=await inspect();const id=b.videos[0].id;
  await s.command({action:'choose',ticket:b.ticket,id},signal());
  const one=s.claim(s.media({id}));assert.ok(one.engine);assert.equal(s.claim(s.media({id})),undefined);
  await one.engine.stop();await inspect();await s.close();assert.equal(stops,4);
});
test('a damaged private shortcut file is never silently overwritten',async t=>{
  const d=dir(t),path=join(d,'torrent-shelf.json');
  writeFileSync(path,'broken');
  const s=torrentShelf(d,()=>{});t.after(()=>s.close());
  await assert.rejects(s.command({action:'list'},signal()),bad);
  assert.equal(readFileSync(path,'utf8'),'broken');
});

test('saved pack reopens without peers, honors a metadata cap and rejects damaged local copies',async t=>{
  const directory=dir(t),metadata=join(directory,'torrent-meta');
  const noPeer=()=>assert.fail('The saved pack should not ask for metadata again');
  const make=()=>torrentShelf(directory,noPeer,{metaBytes:parseTorrent(file()).raw.length+3});
  const host=make();
  const choose=async source=>{
    const list=await host.command({action:'inspect',file:source.toString('base64')},signal());
    const id=list.videos[0].id;
    await host.command({action:'choose',ticket:list.ticket,id},signal());
    return id;
  };
  const a=await choose(file()),b=await choose(file({...info,name:'Work'}));
  await host.close();
  const app=make();t.after(()=>app.close());
  assert.equal(app.storedInfo(app.media({id:a})),undefined);
  assert.ok(app.storedInfo(app.media({id:b})));
  const pack=await app.command({action:'inspect',id:b},signal());
  assert.equal(pack.videos.length,2);
  assert.equal(readdirSync(metadata).length,1);
  const path=join(metadata,readdirSync(metadata)[0]);
  assert.doesNotMatch(readFileSync(path,'utf8'),/unused|secret|seed/);
  writeFileSync(path,parseTorrent(file()).raw);
  assert.equal(app.storedInfo(app.media({id:b})),undefined);
  await app.command({action:'forget',id:b},signal());
  assert.deepEqual(readdirSync(metadata),[]);
  assert.equal((await app.command({action:'list'},signal())).items[0].id,a);
});
