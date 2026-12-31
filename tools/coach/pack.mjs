// Only these fixed image files can enter the optional, private scene bundle.
import {join} from 'node:path';
import {copyFileSync,existsSync,lstatSync,mkdirSync,readFileSync} from 'node:fs';

const art=['window-sun','window-shade','seat-sun','seat-shade','horizon','grove-sun'].map(n=>n+'.png').concat('teton.bin');

export function coachFiles(cache,target){
  const folder=join(cache,'HomeStudio');
  if(!existsSync(folder))return [];
  if(!lstatSync(folder).isDirectory())throw Error('Unexpected light bake folder');
  if(!art.every(n=>existsSync(join(folder,n))))return [];
  const names=[...art,...['train.jpg','seat.jpg'].filter(n=>existsSync(join(folder,n)))];
  const out=target&&join(target,'coach');
  if(out){
    if(!existsSync(out))mkdirSync(out);
    if(!lstatSync(out).isDirectory())throw Error('Unexpected coach destination');
  }
  for(const n of names){
    const src=join(folder,n),stat=lstatSync(src);
    if(!stat.isFile()||stat.size>35000000||stat.size<66)throw Error('Bad light bake');
    const b=readFileSync(src);
    if(n==='teton.bin'){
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
