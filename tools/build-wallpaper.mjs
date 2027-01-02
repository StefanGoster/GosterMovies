// Build a separate offline web wallpaper from an explicit, non-personal
// file list. Never point the Wallpaper Engine importer at the checkout.
import { mkdirSync,copyFileSync,existsSync,writeFileSync,readFileSync,lstatSync,readdirSync,constants } from 'node:fs';
import {createHash} from 'node:crypto';
import { join,resolve } from 'node:path';
import { pathToFileURL,fileURLToPath } from 'node:url';
import { chromium } from '../test/browser.mjs';
import { studioMaterial,textures } from '../server/materials.mjs';
import { coachFiles,landscapeCredits } from './coach/pack.mjs';
import { withoutPads } from '../test/no-pad.mjs';

const root=fileURLToPath(new URL('../',import.meta.url));
const template=join(root,'tools/wallpaper');
export const output=join(root,'.runtime/GosterHomeWallpaper');
const panel=['preferences.html','preferences.css','preferences.js','credits.json','hero.html','hero.js','hero-pcm.js','hero.css'];
const files=['index.html','wallpaper.js','project.json','scenes.js','still.jpg','preview.jpg','Three-LICENSE.txt'];

// file: module imports in ordinary browsers require an HTTP origin. Supply
// the finite dependency graph in memory so offline preview works as well.
function scenes(pack,models,coach,native,folder){
  const modules=[
    ['./three.core.min.js','node_modules/three/build/three.core.min.js'],
    ['./vendor/three.module.js','node_modules/three/build/three.module.min.js'],
    ...['set-art','release-scene','studio-light','room-layout','feature-rail','studio-sets','player-motion','listening-room','record','classic-face','classic-player','desktop-deck'].map(n=>['./'+n+'.js','dist/'+n+'.js']),
    ...(models.length||coach?[['./rounded.js','node_modules/three/examples/jsm/geometries/RoundedBoxGeometry.js']]:[]),
    ...(native?[['./projection.js','tools/wallpaper/projection.js'],['./coach-data.js','tools/wallpaper/coach-data.js']]:[]),
    ...(coach?['journey','weather','scenery','tree-data','woodland','excursions','landmarks','vistas','plateau','balloons','rock-profiles','outcrops','coast','timepiece','linen','window-controls','table-motion','carriage','seating','hearth','hero-rig','hero-marks','hero-steps','hero-tricks','hero-board','hero-ride','hero-rod','hero-props','hero-action','hero-seat','table-objects','passage'].map(n=>['./'+n+'.js','tools/wallpaper/'+n+'.js']):[]),
    ...(models.length?[
      ['./geometry.js','node_modules/three/examples/jsm/utils/BufferGeometryUtils.js'],
      ['./recess.js','tools/wallpaper/recess.js'],
      ['./alcove.js','tools/wallpaper/alcove.js'],
      ['./loader.js','node_modules/three/examples/jsm/loaders/GLTFLoader.js'],
      ['./dualsense.js','tools/wallpaper/dualsense.js'],
      ['./equipment.js','tools/wallpaper/equipment.js'],
      ['./objects.js','tools/wallpaper/objects.js'],
    ]:[]),
    ['./placement.js','tools/wallpaper/placement.js'],
    ['./library.js','tools/wallpaper/library.js'],
  ].map(([key,path])=>[key,readFileSync(join(root,path),'utf8')
    .replaceAll("from 'three';","from './vendor/three.module.js';")
    .replaceAll("../utils/BufferGeometryUtils.js","./geometry.js")]);
  if(native){
    // WebView2 serves local modules from one origin. Keep images out of
    // the JS parser and let the browser request only materials it needs.
    for(const [name,source] of modules){
      const file=name.split('/').at(-1);
      writeFileSync(join(folder,'res',file),source.replaceAll('./vendor/three.module.js','./three.module.js'),{flag:'wx'});
    }
    const load=(name,as)=>'import("./res/'+name+'.js").then(m=>window.'+as+'=m)';
    const imports=['import("./res/desktop-deck.js")','import("./res/library.js")',load('projection','gosterProjection')];
    if(coach)imports.push(load('passage','gosterRide'));
    if(models.length)imports.push(load('objects','gosterObjects'));
    return 'window.gosterMaterials='+JSON.stringify(pack)+';\nwindow.gosterModels='+JSON.stringify(models)+';\n'+
      'window.gosterScene=Promise.all(['+imports.join(',')+']).then(([deck,library])=>({...deck,...library}));\n';
  }
  return 'window.gosterMaterials='+JSON.stringify(pack)+';\nwindow.gosterModels='+JSON.stringify(models)+';\nwindow.gosterScene=(async()=>{\n'+
    '  const modules='+JSON.stringify(modules)+';\n'+
    '  const links=new Map();\n'+
    '  try {\n'+
    '    for(let [name,source] of modules){\n'+
    '      for(const [key,url] of links)source=source.replaceAll(key,url);\n'+
    '      links.set(name,URL.createObjectURL(new Blob([source],{type:"text/javascript"})));\n'+
    '    }\n'+
    '    if(links.has("./projection.js"))window.gosterProjection=await import(links.get("./projection.js"));\n'+
    '    if(links.has("./passage.js"))window.gosterRide=await import(links.get("./passage.js"));\n'+
    '    if(links.has("./objects.js"))window.gosterObjects=await import(links.get("./objects.js"));\n'+
    '    return {...await import(links.get("./desktop-deck.js")),...await import(links.get("./library.js"))};\n'+
    '  } finally {for(const url of links.values())URL.revokeObjectURL(url);}\n'+
    '})();\n';
}

export async function bundle(folder=output,{materials=false,native=false}={}){
  mkdirSync(folder,{recursive:true});
  if(!lstatSync(folder).isDirectory()||readdirSync(folder).some(n=>native&&['objects','coach'].includes(n)?
    !lstatSync(join(folder,n)).isDirectory():(!files.includes(n)&&!(native&&panel.includes(n)))||!lstatSync(join(folder,n)).isFile()))
    throw Error('The wallpaper build folder contains unrelated files. Keep them separate.');
  for(const name of ['index.html','project.json'])copyFileSync(join(template,name),join(folder,name));
  writeFileSync(join(folder,'wallpaper.js'),['home-config.js','link.js','picker.js','wallpaper.js'].map(f=>readFileSync(join(template,f),'utf8')).join('\n;\n'));
  copyFileSync(join(root,'node_modules/three/LICENSE'),join(folder,'Three-LICENSE.txt'));
  // Chromium assigns distinct origins to sibling file: URLs. Decode the
  // verified assets in the document origin so WebGL can upload them.
  const pack={};
  if(native)mkdirSync(join(folder,'res'));
  if(materials)for(const key of textures){
    if(key.startsWith('wall-')||key==='wall.jpg')continue;
    const bytes=await studioMaterial(join(root,'.runtime'),key);
    if(!bytes)continue;
    if(native){
      pack[key]='res/'+key;
      writeFileSync(join(folder,'res',key),bytes,{flag:'wx'});
    }else pack[key]='data:image/'+(key.endsWith('.png')?'png':'jpeg')+';base64,'+bytes.toString('base64');
  }
  const models=native?await (await import('./cache-props.mjs')).homeModels({folder}):[];
  const plates=native?coachFiles(join(root,'.runtime'),folder):[];
  const coach=plates.length>0;
  const sums={};
  for(const name of plates)if(!name.endsWith('.jpg')){
    sums[name]=createHash('sha256').update(readFileSync(join(folder,'coach',name))).digest('base64');
  }
  if(native){
    for(const n of panel.filter(n=>n!=='credits.json'&&n!=='preferences.js'))copyFileSync(join(template,n),join(folder,n));
    const world=plates.includes('vista-picchu.png');
    const credits=landscapeCredits(world,false,plates.includes('faces.png'));
    const sideCredits=Object.fromEntries(Object.entries(landscapeCredits(world,true))
      .filter(([k])=>plates.includes('vista-side-'+k+'.bin')));
    writeFileSync(join(folder,'credits.json'),JSON.stringify(credits,null,2));
    const caps={coach,world,credits,sideCredits,ledge:plates.includes('ledge-sun.png')&&models.length>0,dualsense:plates.includes('dualsense.glb'),models:models.length>0,trip:plates.includes('skies.png'),linen:plates.includes('linen-sun.png'),
      cards:plates.filter(s=>s.endsWith('.jpg'))};
    writeFileSync(join(folder,'preferences.js'),'window.gosterFeatures='+JSON.stringify(caps)+';\n'+
      ['home-config.js','preferences.js'].map(f=>readFileSync(join(template,f),'utf8')).join('\n;\n'));
    const html=join(folder,'index.html');
    const fallback=plates.includes('train.jpg')?'coach/train.jpg':pack['reading.png'];
    writeFileSync(html,readFileSync(html,'utf8')
      .replace('url(still.jpg) 50% 50%/cover',fallback?'url('+fallback+') 50% 50%/cover':'')
      .replace("script-src 'self' blob:","script-src 'self'")
      .replace("img-src 'self' data: blob:","img-src 'self' data: blob: https://loop.goster.invalid")
      .replace("connect-src 'none'","connect-src 'self' blob: https://loop.goster.invalid; media-src https://loop.goster.invalid; frame-src https://loop.goster.invalid"));
  }
  writeFileSync(join(folder,'scenes.js'),(native?'window.gosterFiles='+JSON.stringify(sums)+';':'')+'window.gosterLedge='+plates.includes('ledge-sun.png')+';window.gosterController='+plates.includes('dualsense.glb')+';window.gosterRock='+plates.includes('basalt.png')+';window.gosterForest='+plates.includes('woodland.bin')+';window.gosterWorld='+plates.includes('vista-picchu.png')+';window.gosterTrip='+plates.includes('skies.png')+';window.gosterLinen='+plates.includes('linen-sun.png')+';\n'+scenes(pack,models,coach,native,folder));
  return pack;
}
export async function build(folder=output,{materials=false}={}){
  const pack=await bundle(folder,{materials});
  const browser=withoutPads(await chromium.launch({channel:'chrome',headless:true,args:['--mute-audio','--enable-unsafe-swiftshader']}));
  try{
    const page=await browser.newPage({viewport:{width:1920,height:1080},reducedMotion:'reduce'});
    await page.clock.setFixedTime(new Date(2024,0,6,21,41,0));
    const unexpected=[];
    page.on('pageerror',e=>unexpected.push(e.message));
    page.on('console',m=>{if(/texSubImage|tainted|GL_INVALID|shader error|securityerror|cross-origin/i.test(m.text()))unexpected.push(m.text().slice(0,122));});
    await page.route('**/*',r=>{
      if(new URL(r.request().url()).protocol==='file:')return r.continue();
      unexpected.push('The wallpaper attempted an external request.');return r.abort();
    });
    await page.goto(pathToFileURL(join(folder,'index.html')).href);
    await page.waitForSelector('#deck[data-rendered=classic]',{timeout:12000});
    await page.waitForFunction(()=>document.querySelector('#deck').dataset.pack!=='waiting');
    if(Object.keys(pack).length===9&&await page.locator('#deck').getAttribute('data-pack')!=='studio')throw Error('The local wallpaper materials could not be read.');
    if(unexpected.length)throw Error(unexpected.join('\n'));
    await page.evaluate(()=>document.querySelector('main').hidden=true);
    await page.screenshot({path:join(folder,'still.jpg'),quality:90});
    await page.setViewportSize({width:640,height:360});
    await page.waitForFunction(()=>document.querySelector('canvas').width===640);
    await page.evaluate(()=>{
      document.querySelector('main').hidden=false;
      window.wallpaperPropertyListener.setPaused(true);
      document.getElementById('time').textContent='9:41';
      document.getElementById('date').textContent='Saturday night';
      document.getElementById('ampm').textContent='PM';
    });
    await page.screenshot({path:join(folder,'preview.jpg'),quality:91});
    if(unexpected.length)throw Error(unexpected.join('\n'));
  }finally{await browser.close();}
  return folder;
}

// Local registration only. Never start Steam, apply a wallpaper, or replace
// a project someone already edited in Wallpaper Engine.
export function install(folder,engine,project='goster-home'){
  if(!existsSync(join(engine,'wallpaper64.exe'))&&!existsSync(join(engine,'wallpaper32.exe')))
    throw Error('Select the installed Wallpaper Engine directory.');
  if(project!=='goster-home'&&!/^goster-home-stereo-[0-9a-f]{12}$/.test(project))throw Error('Unsupported project name.');
  const target=join(engine,'projects/myprojects',project);
  if(existsSync(target))throw Error('Goster Home is already present. The current project has been preserved.');
  mkdirSync(target);
  for(const name of files){
    if(!lstatSync(join(folder,name)).isFile())throw Error('The wallpaper contains an unexpected file.');
    copyFileSync(join(folder,name),join(target,name),constants.COPYFILE_EXCL);
  }
  for(const name of files)if(!readFileSync(join(folder,name)).equals(readFileSync(join(target,name))))
    throw Error('Wallpaper verification failed.');
  return target;
}
if(resolve(process.argv[1]||'.')===fileURLToPath(import.meta.url)){
  const folder=await build();
  console.log('Built and previewed the offline wallpaper.');
  if(process.argv[2]==='--install'){
    const engine=process.argv[3]||join(process.env['ProgramFiles(x86)'],'Steam/steamapps/common/wallpaper_engine');
    install(folder,engine);
    console.log('Goster Home is available in local projects. Active wallpaper unchanged.');
  }
}
