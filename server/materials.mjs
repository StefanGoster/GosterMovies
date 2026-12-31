import {join} from 'node:path';
import {lstat,readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';

// Also used by the offline wallpaper exporter. Only these twelve public
// materials may cross that boundary. Never copy the rest of a runtime.
const expected={
  'cirrus.png':'57880987d4255d89c523620b6b87c09eb40bfc28417cffe7b034e727a01ab9fb',
  'dossier.png':'66afb8ac462f0106c44e1245fd65518cdfd24d55b0ef71935b2593136c79ba95',
  'kowloon.png':'14d6df9d9bf679cabe8389a19874678714ab1060177f1b98fc457626195c16a5',
  'north.png':'f8854aaaffb51fc3d26c3a6da9ba1f475506d14440526580263fbdd279cd801d',
  'punchline.png':'afafb1374041cb47fcc9e6cc005c9c1a9d76d85dae34a4bf9e05ac3afd4e8a76',
  'reading.png':'1dcede4aca58f67d197688cfd8478b57cce1bee10299fbc0e4e6d7f5dc072c56',
  'wall-finish.jpg':'0d8cc6216ac3dc9dc4339cb17a08d249f7341961f432ae1451c35cdff222869b',
  'wall-grain.jpg':'9d0eb5299f797c07eb841737eb7164755a2c8a2363540e175a76188a2aa5a2dc',
  'wall.jpg':'e78df7d6e762fe767634278e14316564e0d4510031986239458994ec9fc5410d',
  'walnut-finish.jpg':'ca3ee4961085c842250600b1a13978f2537d3410f00f1ff44e8523c419422fb6',
  'walnut-grain.jpg':'34c8eb00bfbe8fcac0535f20c0150165be0212bb08715e9f556aec9f34795e1e',
  'walnut.jpg':'fb123dbccd477791ff911511f1483d0fa87b424f05da852d4c75b3dc19c92b45',
};
export const textures=Object.freeze(Object.keys(expected));
export async function studioMaterial(runtime,name){
  if(!textures.includes(name))return;
  try{
    const dir=join(runtime,'HomeMaterials'),file=join(dir,name);
    if(!(await lstat(dir)).isDirectory())return;
    const info=await lstat(file);
    if(!info.isFile()||info.size>4*1024**2)return;
    const data=await readFile(file);
    if(createHash('sha256').update(data).digest('hex')===expected[name])return data;
  }catch{/* A missing pack uses procedural room materials. */}
}
