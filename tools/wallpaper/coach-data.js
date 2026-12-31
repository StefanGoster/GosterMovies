// Private local file assets only. An incomplete model must never reach
// the GPU. Verify once per load, not per frame. Limit concurrent copies
// during a restart so two monitors do not decode the entire car at once.
const queue=[];
let active=0;
async function read(name,decode,signal){
  if(signal?.aborted)throw signal.reason;
  const expected=globalThis.gosterFiles?.[name];
  if(!/^[a-z0-9-]+\.(png|bin|glb)$/.test(name)||globalThis.gosterFiles&&!expected)
    throw Error('Unexpected scene resource');
  for(let pass=0;pass<3;pass++){
    if(signal?.aborted)throw signal.reason;
    try{
      const res=await fetch('coach/'+name+(pass?'?decode='+pass:''),{
        cache:pass?'reload':'default',credentials:'omit',redirect:'error',signal
      });
      if(!res.ok)throw Error('Missing asset');
      const data=await res.arrayBuffer();
      if(data.byteLength<64||data.byteLength>35000000)throw Error('Unexpected asset length');
      if(expected){
        const sum=new Uint8Array(await crypto.subtle.digest('SHA-256',data));
        if(btoa(String.fromCharCode(...sum))!==expected)throw Error('Incomplete scene asset');
      }
      if(signal?.aborted)throw signal.reason;
      return await decode(data);
    }catch(e){
      if(pass===2||signal?.aborted)throw e;
      await new Promise(ok=>setTimeout(ok,70*(pass+1)));
    }
  }
}
function advance(){
  while(active<4&&queue.length){
    const {name,decode,signal,resolve,reject}=queue.shift();
    active++;
    read(name,decode,signal).then(resolve,reject).finally(()=>{active--;advance();});
  }
}
export function coachData(name,decode=data=>data,signal){
  return new Promise((resolve,reject)=>{
    queue.push({name,decode,signal,resolve,reject});
    advance();
  });
}
export function bitmap(data){
  return createImageBitmap(new Blob([data],{type:'image/png'}),{
    imageOrientation:'flipY',premultiplyAlpha:'none',colorSpaceConversion:'none'
  });
}
