import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { createHash, randomBytes } from 'node:crypto';
import http from 'node:http';
import { gunzipSync } from 'node:zlib';
import { startHost } from '../server/main.mjs';
import { privateDevices } from '../server/tailscale.mjs';

const host = 'screen.example.ts.net', owner = 'owner@example.invalid';
const settings = {
  host, ownerHash: createHash('sha256').update(owner).digest('hex'),
  pc: 'nTestPC', password: randomBytes(25).toString('hex')
};
const address = '100.88.0.2';
const status = async () => ({
  BackendState:'Running',
  Self:{ UserID:10, ID:settings.pc, DNSName:host + '.', TailscaleIPs:['100.88.0.1'] },
  Peer:{
    phone:{UserID:10,ID:'nPhone',TailscaleIPs:[address,'fd7a:115c:a1e0::2']},
    other:{UserID:20,ID:'nGuest',TailscaleIPs:['100.88.0.3']},
    tagged:{UserID:10,ID:'nService',Tags:['tag:server'],TailscaleIPs:['100.88.0.4']}
  }
});
const forwarded = {
  host, 'x-forwarded-host':host, 'x-forwarded-proto':'https', 'x-forwarded-for':address, 'tailscale-user-login':owner
};
function directory(t) {
  const dir=mkdtempSync(join(tmpdir(),'gm-pair-'));
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  return dir;
}
test('private device gate fails closed on wrong owner, public forwarding, tagged client and expired pairing', async t=>{
  let time=1;
  const gate=privateDevices(directory(t),settings,status,()=>time);
  const check=(headers={},ip='127.0.0.1')=>gate.authorize({headers:{...forwarded,...headers},socket:{remoteAddress:ip},url:'/',method:'GET'});
  assert.equal((await check()).needsPairing,true);
  gate.command({action:'pair'});
  for(const h of [{'tailscale-user-login':'other'}, {'tailscale-funnel-request':'1'}, {'x-forwarded-host':'other'},
    {'x-forwarded-proto':'http'}, {'x-forwarded-for':'100.88.0.3'}, {'x-forwarded-for':'100.88.0.4'},
    {'x-forwarded-for':'100.88.0.2, 100.88.0.1'}]) assert.equal(await check(h),undefined);
  assert.equal(await check({},'192.168.1.10'),undefined);
  const pending=await check();
  time+=600001;
  assert.throws(()=>pending.pair());
  assert.equal((await check()).needsPairing,true);
});
test('Serve handoff enforces Basic, origin, browser session, durable pairing and PC-only controls', async t=>{
  const dir=directory(t);
  writeFileSync(join(dir,'tailscale-device.json'),JSON.stringify(settings));
  const figure=Buffer.from('synthetic room fixture');
  writeFileSync(join(dir,'clerk.glb'),figure);
  // This listener also runs on loopback. Enabling the PC side must never
  // grant game or Windows media controls to a paired remote browser.
  const desktopBridge={command:async()=>({games:[]}),art:async()=>({bytes:figure,type:'image/jpeg'})};
  const options={directory:dir,port:0,config:{},testing:{tailStatus:status,desktop:desktopBridge}};
  let app=await startHost(options);
  t.after(()=>app.close());
  const response=(path,headers={},body)=>new Promise((resolve,reject)=>{
    const req=http.request({host:'127.0.0.1',port:app.testProxyPort,path,headers:{...forwarded,...headers},method:body?'POST':'GET'},res=>{
      const chunks = [];
      res.on('data', chunk => chunks.push(chunk));
      res.on('end', () => resolve({code:res.statusCode,headers:res.headers,cookie:res.headers['set-cookie']?.[0],bytes:Buffer.concat(chunks)}));
    });
    req.on('error',reject);
    req.end(body?JSON.stringify(body):undefined);
  });
  assert.equal((await response('/clerk.glb')).code,403);
  const forged=await fetch(app.origin,{headers:{'x-forwarded-for':address}});
  assert.equal(forged.status,403);
  const cookie=(await fetch(app.origin)).headers.get('set-cookie').split(';')[0];
  const desktop=action=>fetch(app.origin+'/api/devices',{method:'POST',headers:{
    origin:app.origin,cookie,'x-gostermovies':'1','content-type':'application/json'
  },body:JSON.stringify({action})});
  assert.equal((await response('/')).code,403);
  assert.equal((await (await desktop('pair')).json()).tailscale,true);
  assert.equal((await response('/')).code,401);
  await desktop('hide');
  assert.equal((await response('/')).code,403);
  await desktop('pair');
  const authorization='Basic '+Buffer.from('goster:'+settings.password).toString('base64');
  const login=await response('/',{authorization});
  assert.equal(login.code,200);
  assert.match(login.cookie,/HttpOnly; SameSite=Strict; Path=\/; Secure/);
  const api={authorization,origin:'https://'+host,cookie:login.cookie.split(';')[0],'x-gostermovies':'1','content-type':'application/json'};
  const zip = { ...api, 'accept-encoding': 'br, gzip, deflate' };
  for (const path of ['/', '/playback.js', '/vendor/shaka.js', '/styles.css']) {
    const plain = await response(path, { ...api, 'accept-encoding': 'gzip;q=0, identity' });
    const packed = await response(path, zip);
    assert.equal(packed.code, 200);
    assert.equal(packed.headers['content-encoding'], 'gzip');
    assert.equal(packed.headers.vary, 'Accept-Encoding');
    assert.equal(plain.headers['content-encoding'], undefined);
    assert.deepEqual(gunzipSync(packed.bytes), plain.bytes);
    assert.ok(packed.bytes.length < plain.bytes.length / 2);
  }
  assert.equal((await response('/api/archive', zip)).headers['content-encoding'], undefined);
  assert.equal((await response('/vendor/shaka.js', { 'accept-encoding': 'gzip' })).code, 401);
  assert.equal((await response('/clerk.glb',{authorization})).code,401);
  const model=await response('/clerk.glb',api);
  assert.equal(model.code,200);
  assert.equal(model.headers['content-type'],'model/gltf-binary');
  assert.equal(Number(model.headers['content-length']),figure.length);
  assert.match(model.headers['cache-control'],/no-store/);
  assert.equal((await response('/clerk.glb?copy',api)).code,404);
  assert.equal((await response('/.runtime/clerk.glb',api)).code,404);
  assert.equal((await response('/clerk.glb',{...api,origin:'https://other.invalid'})).code,403);
  assert.equal((await response('/api/archive',api)).code,200);
  assert.equal((await response('/api/archive',{...api,cookie})).code,401);
  assert.equal((await response('/pc-art/'+'a'.repeat(64),api)).code,403);
  assert.equal((await response('/api/desktop',api,{action:'sessions'})).code,403);
  for(const name of ['devices','updates','sync-downloads','cache','desktop'])
    assert.equal((await response('/api/'+name,api,{action:'downloads'})).code,403);
  const pick={id:(await import('../server/library.mjs')).movies.find(m => m.year === 1999 && m.type !== 'series').id,field:'watchlist'};
  assert.equal((await response('/api/store-pick',{...api,origin:'https://other.invalid'},pick)).code,403);
  assert.equal((await response('/api/store-pick',api,pick)).code,200);
  await desktop('hide');
  await app.close();
  app=await startHost(options);
  assert.equal((await response('/',{authorization,'x-forwarded-for':'fd7a:115c:a1e0::2'})).code,200);
  assert.equal((await response('/api/archive',api)).code,401);
});
