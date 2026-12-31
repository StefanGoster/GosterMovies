// Optional personal wrap scans stay in this browser. Game data never
// leaves the device. The PC may also have explicitly installed public
// scans, addressed by the same film identity as the artwork cache.
const key=item=>(item.store?'game:':'film:')+item.id;
let library;
function openLibrary(){
  // Share one connection across the row of spines. A connection per case
  // delays the last cover behind all the preceding database opens.
  return library??=new Promise((resolve,reject)=>{
    const db=indexedDB.open('goster-jackets',1);
    db.onupgradeneeded=()=>db.result.createObjectStore('jackets');
    db.onerror=()=>reject(db.error);
    db.onsuccess=()=>{
      const connection=db.result;
      connection.onversionchange=()=>{connection.close();library=null;};
      connection.onclose=()=>{library=null;};
      resolve(connection);
    };
  }).catch(error=>{library=null;throw error;});
}
async function interact(id,write){
  const store=await openLibrary();
  return new Promise((resolve,reject)=>{
    const tx=store.transaction('jackets',write===undefined?'readonly':'readwrite');
    const all=tx.objectStore('jackets');
    const req=write===undefined?all.get(id):write?all.put(write,id):all.delete(id);
    tx.oncomplete=()=>resolve(req.result);
    tx.onabort=()=>reject(tx.error);
  });
}

export async function saveWrap(item,file){
  if(!file)return interact(key(item),null);
  if(!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>12*1024*1024)
    throw Error('Choose a JPEG, PNG or WebP sleeve up to 12 MB.');
  const img=await createImageBitmap(file);
  try{
    const ratio=img.width/img.height;
    if(img.width<750||ratio<1.32||ratio>1.9||img.width*img.height>18000000)
      throw Error('Use a full wrap at least 750 px wide, with the back on the left, spine in the middle and front on the right.');
    // Re-encode to discard file metadata, filenames and oversized originals.
    const c=document.createElement('canvas');c.width=Math.min(2600,img.width);c.height=Math.round(c.width/ratio);
    c.getContext('2d').drawImage(img,0,0,c.width,c.height);
    const blob=await new Promise(resolve=>c.toBlob(resolve,'image/jpeg',.96));
    if(!blob)throw Error('Could not read this sleeve.');
    await interact(key(item),blob);
  }finally{img.close();}
}
const cache=new Map();
export function loadWrap(item,show,fallback){
  let live=true,img;
  const id=window.GosterArtwork.entries?.[item.id]?.imdbId||item.imdbId||String(item.id).replace(/^imdb-/,'');
  const device=!!document.querySelector('meta[name="goster-desktop"]');
  const fromPC=device&&!item.store&&/^tt\d{7,10}$/.test(id);
  let reported=false;
  const display=(image,kind)=>{show(image,.051,kind);reported=true;};
  // A local jacket normally wins before a second poster needs fetching.
  // A blocked database or an unusually slow scan cannot stall the shelf.
  const timer=setTimeout(()=>{if(live&&!reported)fallback();},360);
  (async()=>{
    const copy=await interact(key(item)).catch(()=>null);
    if(!live)return;
    if(copy){
      const bitmap=await createImageBitmap(copy);
      try{if(live)display(bitmap,'personal');}finally{bitmap.close();}
      return;
    }
    if(!fromPC)return;
    if(cache.has(id)){
      const src=cache.get(id);if(src)display(src,'scan');return;
    }
    img=new Image();img.decoding='async';
    img.src='/sleeves/'+id+'.jpg';
    try{
      await img.decode();
      if(!live)return;
      cache.set(id,img);if(cache.size>8)cache.delete(cache.keys().next().value);
      display(img,'scan');
    }catch{
      if(live&&cache.size<12)cache.set(id,null);
    }
  })().catch(()=>{}).finally(()=>{clearTimeout(timer);if(live&&!reported)fallback();});
  return ()=>{live=false;clearTimeout(timer);if(img&&!img.complete)img.removeAttribute('src');};
}
