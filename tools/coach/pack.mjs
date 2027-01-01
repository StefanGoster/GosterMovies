// Only these fixed image files can enter the optional, private scene bundle.
import {join} from 'node:path';
import {verifyCamera} from './camera.mjs';
import {verifyController} from './controller.mjs';
import {validatePng} from './raster.mjs';
import {locations} from '../wallpaper/journey.js';
import {unpack} from '../wallpaper/tree-data.js';
import {copyFileSync,existsSync,lstatSync,mkdirSync,readFileSync} from 'node:fs';

const art=['window-sun','window-shade','seat-sun','seat-shade','horizon','grove-sun'].map(n=>n+'.png').concat('teton.bin');

// The camera carries the credit for the exposure used when the shutter
// fired, even if the route has moved on by the time Save is pressed.
function credit(item,edits){
  const label=decodeURIComponent(item.source.split('File:').at(-1)).replaceAll('_',' ');
  return [label+' by '+item.creator,item.source,edits,
    'Source and adapted terrain under '+item.license+' '+item.href].join('\n');
}
export function landscapeCredits(world,side=false,withFaces=false){
  const book=world?JSON.parse(readFileSync(new URL('./views.json',import.meta.url),'utf8')):{};
  const list={};
  for(const key of world?locations:locations.slice(0,6)){
    const item=book[(side?'side-':'')+key];
    if(side&&!item)continue;
    if(item){
      list[key]=credit(item,'Terrain adapted for Goster Home. Cropped, depth mapped, separated, relit and animated.');
    }else if(key==='teton')list[key]='Grand Teton. USGS 3DEP elevation via Mapzen terrain tiles. Goster Home scenic interpretation.';
    else if(key==='giza'&&world)list[key]='Giza. Goster Home illustration of the Old Kingdom plateau and river channel.';
    else list[key]='Goster Home landscape illustration. Elevation via Mapzen terrain tiles.';
  }
  if(world&&withFaces&&!side){
    const rock=JSON.parse(readFileSync(new URL('./rock.json',import.meta.url),'utf8'));
    for(const item of Object.values(rock))list[item.place]+='\n\n'+
      credit(item,'Rock face cropped, unwrapped, modeled and relit for Goster Home.');
  }
  return list;
}

export function coachFiles(cache,target){
  const folder=join(cache,'HomeStudio');
  if(!existsSync(folder))return [];
  if(!lstatSync(folder).isDirectory())throw Error('Unexpected light bake folder');
  if(!art.every(n=>existsSync(join(folder,n))))return [];
  const ledge=['ledge-sun.png','ledge-shade.png','ledge-reverse.png'];
  const layers=['linen-sun.png','linen-shade.png'];
  const sky=['skies','window-reverse','linen-reverse'].map(k=>k+'.png');
  const legacy=['fuji','matterhorn','giza','picchu','amalfi'].map(k=>k+'.png');
  const cards=['train','seat',...locations.map(k=>'stop-'+k),'view-window','view-shelf','view-table','view-room'].map(n=>n+'.jpg');
  const table=['camera.bin','table-sun.png','table-shade.png','table-reverse.png'];
  const optional=['basalt.png','salon-sun.png','woodland.bin','dualsense.glb'];
  const present=n=>existsSync(join(folder,n));
  const world=locations.filter(k=>k!=='teton'&&k!=='giza').flatMap(k=>['vista-'+k+'.bin','vista-'+k+'.png']);
  // Keep the six-stop fallback on disk but never copy its obsolete
  // landscape images into a complete world installation.
  const route=world.every(present)?world:legacy.every(present)?legacy:[];
  if(route===world&&present('faces.png'))route.push('faces.png');
  if(route===world&&ledge.every(present)){
    for(const key of Object.keys(landscapeCredits(true,true))){
      const pair=['vista-side-'+key+'.bin','vista-side-'+key+'.png'];
      if(pair.every(present))route.push(...pair);
    }
  }
  const names=[...art,...optional.filter(present),...(route.length&&sky.every(present)?[...sky,...route]:[]),
    ...(ledge.every(present)?ledge:[]),...(layers.every(present)?layers:[]),...cards.filter(present),
    ...(table.every(present)?table:[])];
  const out=target&&join(target,'coach');
  if(out){
    if(!existsSync(out))mkdirSync(out);
    if(!lstatSync(out).isDirectory())throw Error('Unexpected coach destination');
  }
  for(const n of names){
    const src=join(folder,n),stat=lstatSync(src);
    if(!stat.isFile()||stat.size>35000000||stat.size<66)throw Error('Bad light bake');
    const b=readFileSync(src);
    if(n==='dualsense.glb')verifyController(b);
    else if(n==='camera.bin')verifyCamera(b);
    else if(n==='woodland.bin'){
      unpack(b.buffer.slice(b.byteOffset,b.byteOffset+b.length));
    }else if(n.startsWith('vista-')&&n.endsWith('.bin')){
      if(b.length!==513*193*2)throw Error('Bad terrain field');
    }else if(n==='teton.bin'){
      if(b.length!==1024*1280*3)throw Error('Bad elevation data');
    }else if(n.endsWith('.jpg')){
      if(b.length>1400000||b[0]!==255||b[1]!==216||b[2]!==255)throw Error('Bad thumbnail');
    }else{
      validatePng(b);
      if(n.startsWith('table-')&&(b.readUInt32BE(16)!==2520||b.readUInt32BE(20)!==540))
        throw Error('Unexpected tabletop crop');
    }
    if(out){
      const path=join(out,n);
      if(existsSync(path)&&!lstatSync(path).isFile())throw Error('Unexpected coach file');
      copyFileSync(src,path);
    }
  }
  return names;
}
