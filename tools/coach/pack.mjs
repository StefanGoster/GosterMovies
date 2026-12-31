// Only these fixed image files can enter the optional, private scene bundle.
import {join} from 'node:path';
import {verifyController} from './controller.mjs';
import {unpack} from '../wallpaper/tree-data.js';
import {copyFileSync,existsSync,lstatSync,mkdirSync,readFileSync} from 'node:fs';

const art=['window-sun','window-shade','seat-sun','seat-shade','horizon','grove-sun'].map(n=>n+'.png').concat('teton.bin');

export function coachFiles(cache,target){
  const folder=join(cache,'HomeStudio');
  if(!existsSync(folder))return [];
  if(!lstatSync(folder).isDirectory())throw Error('Unexpected light bake folder');
  if(!art.every(n=>existsSync(join(folder,n))))return [];
  const ledge=['ledge-sun.png','ledge-shade.png','ledge-reverse.png'];
  const layers=['linen-sun.png','linen-shade.png'];
  const trip=['skies','fuji','matterhorn','giza','picchu','amalfi','window-reverse','linen-reverse'].map(k=>k+'.png');
  const cards=['train','seat','stop-teton','stop-fuji','stop-matterhorn','stop-amalfi','stop-picchu','stop-giza','view-window','view-shelf','view-table','view-room'].map(n=>n+'.jpg');
  const optional=['basalt.png','salon-sun.png','woodland.bin','dualsense.glb'];
  const present=n=>existsSync(join(folder,n));
  const names=[...art,...optional.filter(present),...(trip.every(present)?trip:[]),
    ...(ledge.every(present)?ledge:[]),...(layers.every(present)?layers:[]),...cards.filter(present)];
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
    else if(n==='woodland.bin'){
      unpack(b.buffer.slice(b.byteOffset,b.byteOffset+b.length));
    }else if(n==='teton.bin'){
      if(b.length!==1024*1280*3)throw Error('Bad elevation data');
    }else if(n.endsWith('.jpg')){
      if(b.length>1400000||b[0]!==255||b[1]!==216||b[2]!==255)throw Error('Bad thumbnail');
    }else if(b.readBigUInt64BE()!==0x89504e470d0a1a0an||b.readUInt32BE(16)*b.readUInt32BE(20)>16777216)throw Error('Expected a bounded PNG');
    if(out){
      const path=join(out,n);
      if(existsSync(path)&&!lstatSync(path).isFile())throw Error('Unexpected coach file');
      copyFileSync(src,path);
    }
  }
  return names;
}
