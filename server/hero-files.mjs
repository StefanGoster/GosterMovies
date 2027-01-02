// The installed desktop has one private, owner-provisioned manifest. No path
// or executable can be submitted by the wallpaper, chat or an online source.
import {readFileSync,lstatSync,writeFileSync,renameSync,mkdirSync,unlinkSync} from 'node:fs';
import {readFile,lstat} from 'node:fs/promises';
import {isAbsolute,join,basename,resolve} from 'node:path';
import {createHash,randomUUID} from 'node:crypto';

export function heroRoot(base=process.env.LOCALAPPDATA){
  return base&&isAbsolute(base)?join(base,'GosterHome','Hero'):undefined;
}
export const digest=bytes=>createHash('sha256').update(bytes).digest('hex');
export function readText(path,limit=128*1024){
  try{
    const f=lstatSync(path);
    if(f.isFile()&&f.size<=limit)return readFileSync(path,'utf8').replace(/^\uFEFF/,'');
  }catch{}
  return '';
}
export function loadJSON(path,limit){
  try{return JSON.parse(readText(path,limit));}catch{}
}
export function saveFile(path,data,once=false){
  const temp=path+'.'+randomUUID()+'.new';
  if(once){writeFileSync(path,data,{flag:'wx',mode:0o600,flush:true});return;}
  try{
    writeFileSync(temp,data,{flag:'wx',mode:0o600,flush:true});
    renameSync(temp,path);
  }finally{try{unlinkSync(temp);}catch{}}
}
export function saveJSON(path,data,once=false){
  saveFile(path,JSON.stringify(data,null,2)+'\n',once);
}
// These IDs come from the owner's Downline 1.3 collection. A look selects
// an existing private map. It can never supply its own path or model.
export const looks=Object.freeze({
  cap:'Cinema 16 · Beanie',
  hero101:'Spine 29 · 101',
  hero:'Graphite',
  herostack:'Goster',
  herowhite:'Winter White',
  hero101bred:'101 Bred',
  herogosterolive:'Goster Olive',
  herojade:'Jade',
  heronight:'Night',
  herooxblood:'Oxblood',
  herobone:'Bone',
  heroindigo:'Indigo',
  hero8ball:'8 Ball',
  heroserpent:'Serpent',
  herocamo:'Orbit Camo',
  heroheat:'Heat',
  herocobalt:'Cobalt',
  herosplit:'Split',
  herosteps:'Steps',
  heroacid:'Acid'
});
export const fabrics=Object.freeze(Object.keys(looks).filter(id=>id!=='cap'));
const types={cap:'cap.pack',spine:'spine.pack',
  ...Object.fromEntries(fabrics.map(id=>[id,id+'.webp'])),
  board:'aperture.pack',rides:'rides.pack',tackle:'tackle.pack',engine:'llama-completion.exe',
  whisper:'sherpa-onnx-offline.exe',python:'python.exe',wheel:'.whl',filter:'ffmpeg.exe',
  gemma:'.gguf',muse:'.gguf',encoder:'.onnx',decoder:'.onnx',tokens:'.txt',voice:'.safetensors'};

export function installation(root=heroRoot()){
  if(!root)return;
  const config=loadJSON(join(root,'install.json'),24576);
  if(config?.version!==1||!config.files||!lstatSync(root).isDirectory())return;
  const known=new Map();
  for(const [name,suffix] of Object.entries(types)){
    const f=config.files[name];
    if(!f||typeof f.path!=='string'||!isAbsolute(f.path)||/^[/\\]{2}/.test(f.path)||
       !/^[a-f0-9]{64}$/.test(f.sha)||!(f.size>0))continue;
    const base=basename(f.path).toLowerCase();
    if(suffix.startsWith('.')?!base.endsWith(suffix):base!==suffix)continue;
    if(suffix.endsWith('.pack')&&(f.size>9*1024*1024||resolve(f.path)!==resolve(root,suffix)))continue;
    if(fabrics.includes(name)&&(f.size>1600*1024||resolve(f.path)!==resolve(root,suffix)))continue;
    try{
      const st=lstatSync(f.path);
      if(st.isFile()&&st.size===f.size&&st.mtimeMs===f.mtime)known.set(name,f);
    }catch{}
  }
  const available=(...keys)=>keys.every(k=>known.has(k)&&(!fabrics.includes(k)||known.has('spine')));
  const checked=new Map();
  async function file(name){
    const f=known.get(name);
    if(!f)throw Error('Missing local file');
    const st=await lstat(f.path);
    if(!st.isFile()||st.size!==f.size||st.mtimeMs!==f.mtime)throw Error('Local file changed');
    // Large models were hashed at provisioning. Check their fingerprints
    // again without paging many gigabytes off disk before every answer.
    if(!checked.has(name)&&!['muse','gemma','voice'].includes(name)){
      if(f.size>320*1024*1024||digest(await readFile(f.path))!==f.sha)throw Error('Verify the local installation');
      checked.set(name,true);
    }
    return f.path;
  }
  const cache=join(root,'Voice');
  if(available('python','voice')){
    mkdirSync(cache,{recursive:true});
    if(!lstatSync(cache).isDirectory())throw Error('Unexpected voice folder');
  }
  async function cloth(id){
    if(!fabrics.includes(id)||!available(id))throw Error('Unknown outfit');
    const map=await readFile(await file(id));
    if(digest(map)!==known.get(id).sha||map.toString('ascii',8,12)!=='WEBP')throw Error('Check this outfit');
    return map.toString('base64');
  }
  return {root,cache,available,file,cloth,collection:config.collection,torch:config.torch,
    portrait(look,wide=false){
      if(!Object.hasOwn(looks,look))return;
      const path=join(root,(wide?'hello-':'face-')+look+'.webp');
      try{
        const st=lstatSync(path);
        if(st.isFile()&&st.size<(wide?220000:44000))return 'data:image/webp;base64,'+readFileSync(path).toString('base64');
      }catch{}
    },
    async prop(id){
      // Local, explicitly named scene pieces only. Large meshes travel
      // separately from the rig and never enter the chat or profile.
      if(id!=='tackle'||!available(id)||known.get(id).size>640*1024)return null;
      try{
        const raw=await readFile(await file(id));
        if(digest(raw)!==known.get(id).sha)return null;
        const pack=JSON.parse(raw);
        return pack?.version===1&&pack.parts?.length===3?pack:null;
      }catch{return null;}
    },
    async outfit(look){
      if(!Object.hasOwn(looks,look)||!available(look))throw Error('Unknown look');
      const model=look==='cap'?'cap':'spine';
      const bytes=await readFile(await file(model));
      if(digest(bytes)!==known.get(model).sha)throw Error('Verify this look');
      const data=JSON.parse(bytes);
      if(data.version!==1||data.look!==model)throw Error('Unknown character format');
      if(model==='spine'){
        data.look=look;
        data.images.fabric=await cloth(look);
      }
      // The film board is provisioned separately. Outfits still work if
      // that optional pack is absent, incomplete or needs re-verification.
      delete data.board;
      if(available('board')&&known.get('board').size<=2*1024*1024){
        try{
          const raw=await readFile(await file('board'));
          if(digest(raw)===known.get('board').sha){
            const board=JSON.parse(raw);
            if(board?.version===1&&board?.parts?.length===5)data.board=board;
            if(data.board&&available('rides')&&known.get('rides').size<=1024*1024){
              const shots=await readFile(await file('rides'));
              if(digest(shots)===known.get('rides').sha){
                const takes=JSON.parse(shots);
                if(takes?.version===1)data.board.clips=takes.clips;
              }
            }
          }
        }catch{}
      }
      return data;
    }};
}
