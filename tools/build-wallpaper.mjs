// Build a separate offline web wallpaper from an explicit, non-personal
// file list. Never point the Wallpaper Engine importer at the checkout.
import { mkdirSync,copyFileSync,existsSync,writeFileSync,readFileSync,lstatSync,readdirSync,constants } from 'node:fs';
import { join,resolve } from 'node:path';
import { pathToFileURL,fileURLToPath } from 'node:url';
import { chromium } from '../test/browser.mjs';
import { withoutPads } from '../test/no-pad.mjs';

const root=fileURLToPath(new URL('../',import.meta.url));
const template=join(root,'tools/wallpaper');
export const output=join(root,'.runtime/GosterHomeWallpaper');
const files=['index.html','wallpaper.js','project.json','scenes.js','still.jpg','preview.jpg','Three-LICENSE.txt'];

// file: module imports in ordinary browsers require an HTTP origin. Supply
// the finite dependency graph in memory so offline preview works as well.
function scenes(){
  const modules=[
    ['./three.core.min.js','node_modules/three/build/three.core.min.js'],
    ['./vendor/three.module.js','node_modules/three/build/three.module.min.js'],
    ...['set-art','release-scene','studio-sets','desktop-deck'].map(n=>['./'+n+'.js','dist/'+n+'.js']),
  ].map(([key,path])=>[key,readFileSync(join(root,path),'utf8')]);
  return 'window.gosterScene=(async()=>{\n'+
    '  const modules='+JSON.stringify(modules)+';\n'+
    '  const links=new Map();\n'+
    '  try {\n'+
    '    for(let [name,source] of modules){\n'+
    '      for(const [key,url] of links)source=source.replaceAll(key,url);\n'+
    '      links.set(name,URL.createObjectURL(new Blob([source],{type:"text/javascript"})));\n'+
    '    }\n'+
    '    return await import(links.get("./desktop-deck.js"));\n'+
    '  } finally {for(const url of links.values())URL.revokeObjectURL(url);}\n'+
    '})();\n';
}

export async function build(folder=output){
  mkdirSync(folder,{recursive:true});
  if(!lstatSync(folder).isDirectory()||readdirSync(folder).some(n=>!files.includes(n)||!lstatSync(join(folder,n)).isFile()))
    throw Error('The wallpaper build folder contains unrelated files. Keep them separate.');
  for(const name of ['index.html','wallpaper.js','project.json'])copyFileSync(join(template,name),join(folder,name));
  copyFileSync(join(root,'node_modules/three/LICENSE'),join(folder,'Three-LICENSE.txt'));
  writeFileSync(join(folder,'scenes.js'),scenes());
  const browser=withoutPads(await chromium.launch({channel:'chrome',headless:true,args:['--mute-audio','--enable-unsafe-swiftshader']}));
  try{
    const page=await browser.newPage({viewport:{width:1920,height:1080},reducedMotion:'reduce'});
    await page.clock.setFixedTime(new Date(2024,0,6,21,41,0));
    const unexpected=[];
    page.on('pageerror',e=>unexpected.push(e.message));
    await page.route('**/*',r=>{
      if(new URL(r.request().url()).protocol==='file:')return r.continue();
      unexpected.push('The wallpaper attempted an external request.');return r.abort();
    });
    await page.goto(pathToFileURL(join(folder,'index.html')).href);
    await page.waitForSelector('#deck[data-rendered=deck]',{timeout:12000});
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
  }finally{await browser.close();}
  return folder;
}

// Local registration only. Never start Steam, apply a wallpaper, or replace
// a project someone already edited in Wallpaper Engine.
export function install(folder,engine){
  if(!existsSync(join(engine,'wallpaper64.exe'))&&!existsSync(join(engine,'wallpaper32.exe')))
    throw Error('Select the installed Wallpaper Engine directory.');
  const target=join(engine,'projects/myprojects/goster-home');
  if(existsSync(target))throw Error('Goster Home is already present. The current project has been preserved.');
  mkdirSync(target);
  for(const name of files)copyFileSync(join(folder,name),join(target,name),constants.COPYFILE_EXCL);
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
