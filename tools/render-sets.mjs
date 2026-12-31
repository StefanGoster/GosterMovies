// Render gallery thumbnails directly from the real scene geometry with
// original, synthetic covers. No network or private library is needed.
import { chromium } from '../test/browser.mjs';
import { withoutPads } from '../test/no-pad.mjs';
import { readFileSync, writeFileSync } from 'node:fs';
const browser = withoutPads(await chromium.launch({ channel: 'chrome', headless: true, args:['--mute-audio','--enable-unsafe-swiftshader'] }));
try {
  const page = await browser.newPage();
  const scripts = ['studio-sets.js','studio-light.js','room-layout.js','feature-rail.js','set-art.js','parallax-art.js','vendor/three.module.js','vendor/three.core.js'];
  await page.route('**/*', r => {
    const key = new URL(r.request().url()).pathname.slice(1);
    if (!key) return r.fulfill({contentType:'text/html',body:'<!doctype html><title>Studio</title>'});
    if (!scripts.includes(key)) return r.abort();
    const path = key.startsWith('vendor/') ? '../node_modules/three/build/' + key.slice(7) : '../dist/' + key;
    return r.fulfill({contentType:'text/javascript',body:readFileSync(new URL(path,import.meta.url))});
  });
  await page.goto('http://localhost/');
  const gallery = await page.evaluate(async () => {
    window.gosterMaterials={};
    const T=await import('/vendor/three.module.js');
    const {stage,texture}=await import('/studio-sets.js');
    const {tones}=await import('/set-art.js');
    const {collectionPrint}=await import('/parallax-art.js');
    const renderer=new T.WebGLRenderer({antialias:true,preserveDrawingBuffer:true});
    renderer.setSize(640,360); renderer.autoClear=false;
    const result={};
    for(const name of Object.keys(tones)){
      const cam=new T.PerspectiveCamera(36.87,16/9,.05,100); cam.position.z=9;
      const sky=new T.Scene(),scene=new T.Scene();
      const items=['Moonrise','Wild Violet','The Light','Seventeen'].map((title,index)=>({
        title,index,year:String(1996+index),map:texture(collectionPrint(title,String(1996+index),index)),
      }));
      const set=stage(name);
      const env=set.environment({scene:sky,camera:cam});
      const pose=set.createScene({scene,camera:cam,items});
      const state={aspect:16/9,cursor:0,x:.35,y:.1,time:3.34,hover:-1};
      env(state);pose(state);
      renderer.clear();
      renderer.render(sky,cam);renderer.clearDepth();renderer.render(scene,cam);
      result[name]=renderer.domElement.toDataURL('image/webp',.91).split(',')[1];
    }
    renderer.dispose();
    return result;
  });
  for(const [key,data] of Object.entries(gallery)) {
    writeFileSync(new URL('../dist/set-'+key+'.webp',import.meta.url), Buffer.from(data,'base64'));
    console.log(key, Buffer.byteLength(data, 'base64'));
  }
} finally {await browser.close();}
