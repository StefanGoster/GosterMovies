// Keep optional stops independent of the carriage. No time advances during
// sleep, and a missing terrain texture never replaces a working window.
export const locations=Object.freeze(['teton','fuji','matterhorn','giza','picchu','amalfi','bled','milford','goreme','valley','halong','reine']);
export const complete='teton,fuji,giza,picchu,amalfi,matterhorn,bled,milford,goreme,valley,halong,reine';
// Measure the portrait screen in the other window's image plane. The
// common projection makes an object leave one glass edge and enter the
// other instead of appearing twice. Keep the horizon inside the opening
// even on tilted or stacked displays with an unusual vertical alignment.
export function leftAperture(display,aspect){
  const height=Math.min(1.41,Math.max(.91,Number(display?.relativeHeight)||1.33333));
  const width=Math.min(.51,Math.max(.245,aspect*height*9/16));
  const top=Number(display?.offsetTop)||0;
  const horizon=Math.min(.321,Math.max(.225,(.369-top)/height));
  return [width,-width,height,.369-height*horizon];
}
export function itinerary(value,available=true){
  if(!available||typeof value!=='string'||value.length>110)return ['teton'];
  const stops=[...new Set(value.split(',').filter(key=>locations.includes(key)))];
  return stops.length?stops:['teton'];
}
export function timetable(time,stops,interval=144){
  const duration=[24,72,144,288].includes(+interval)?+interval:144;
  const clock=Math.max(time,0)+4;
  const i=Math.floor(clock/duration)%stops.length;
  const phase=clock%duration;
  // Change vistas at the exact midpoint of the tunnel. Even if a
  // frame is dropped the entire opening is covered for over a second.
  return {duration,sector:Math.floor(clock/duration),key:stops[i],next:stops[(i+1)%stops.length],
    gate:stops.length===1?1000:phase<duration/2?phase:phase-duration,
    left:duration-phase};
}

// A portrait exposure is optional. Treat the colour and corresponding
// depth as one unit. A failure must never pair an image with unrelated
// relief, abandon a live bitmap or kick the other display off this stop.
export async function openRelief(key,side,{image,field,release,signal}){
  if(!locations.includes(key))throw Error('Unknown landscape');
  for(const adjacent of side?[true,false]:[false]){
    signal?.throwIfAborted();
    const name=(adjacent?'vista-side-':'vista-')+key;
    const [photo,grid]=await Promise.allSettled([
      Promise.resolve().then(()=>image(name)),
      Promise.resolve().then(()=>field(name+'.bin'))
    ]);
    if(!signal?.aborted&&photo.value&&grid.value?.byteLength===513*193*2){
      photo.value.userData.field=new Uint16Array(grid.value);
      photo.value.userData.side=adjacent;
      return photo.value;
    }
    if(photo.value)release(photo.value);
    signal?.throwIfAborted();
  }
  throw Error('Incomplete landscape');
}

export function travel({get,release,wake,stage,available,initial,world=false}){
  const cache=new Map(),missing=new Set();
  let panoramaStart=0,resuming=false;
  let line=initial.route,stops=itinerary(line,available),start=0,last='teton',closed=false,leg=-1,missed=false,interval=initial.dwell;
  if(stops.length>1&&+interval<144&&stops[0]==='teton')panoramaStart=-72;
  const resident=key=>key==='teton'||world&&key==='giza';
  function load(key){
    if(resident(key)||missing.has(key)||closed)return;
    if(cache.has(key))return cache.get(key).ready;
    const entry={};
    cache.set(key,entry);
    entry.ready=Promise.resolve().then(()=>get(key)).then(texture=>{
      if(closed||cache.get(key)!==entry){release(texture);return;}
      entry.texture=texture;wake();
    }).catch(()=>{
      if(cache.get(key)===entry){missing.add(key);cache.delete(key);wake();}
    });
    return entry.ready;
  }
  function cancel(entry){
    if(entry?.transfer){release(entry.transfer.buffer);entry.transfer=null;}
  }
  function prepare(renderer,entry){
    if(!entry?.texture||entry.warm)return;
    if(stage){
      try{
        entry.transfer??=stage(renderer,entry.texture);
        if(!entry.transfer.advance())return;
        release(entry.texture);
        entry.texture=entry.transfer.buffer;
        entry.transfer=null;entry.warm=true;
        return;
      }catch{cancel(entry);}
    }
    renderer.initTexture(entry.texture);
    entry.warm=true;
  }
  function trim(except){
    for(const [k,v]of cache)if(!except.includes(k)){
      cancel(v);
      if(v.texture)release(v.texture);
      cache.delete(k);
    }
  }
  const ready=Promise.resolve(load(stops[0]));
  return {ready,sample(time,settings,renderer,tripTime,approach=0){
    if(settings.route!==line||settings.dwell!==interval){
      const sameRoute=line===settings.route;
      if(!sameRoute)missing.clear();
      line=settings.route;interval=settings.dwell;leg=-1;missed=false;
      stops=itinerary(line,available);
      const index=sameRoute?Math.max(0,stops.indexOf(last)):0;
      start=time-index*timetable(0,stops,interval).duration;
    }
    const synced=Number.isFinite(tripTime);
    const position=synced?tripTime:time-start;
    const {duration,key,next,gate,left,sector}=timetable(position,stops,settings.dwell);
    // Start the next large landscape early enough to decode even under
    // contention. There is never a library of route textures in GPU memory.
    const upcoming=left<=Math.min(28,duration-8)&&next!==key;
    const entering=leg!==sector;
    if(entering){
      // Retry a failed exposure on its next circuit, never per frame.
      // Keep a failed preload suppressed throughout its own leg.
      for(const stop of missing)if(stop!==key)missing.delete(stop);
      // A returning screen may join a leg already visible on the other
      // display. Let that first decode finish even well past the tunnel.
      resuming=synced&&(leg<0||Math.abs(leg-sector)>1||gate>.61||gate<0);
      leg=sector;missed=false;
    }
    // A late decode is useful only until the tunnel exit. Once sunlight
    // returns, carry the current view through to the next covered switch.
    // The first stop is an explicit user selection and can arrive at rest.
    if(!entering&&!resuming&&sector>0&&key!==last&&gate>.61)missed=true;
    if(!missed){
      load(key);
      if(key!==last&&(resident(key)||cache.get(key)?.texture)){
        // Start the local landmarks at the window for each new stop.
        // The tracks, foreground and carriage keep a continuous clock.
        panoramaStart=time-position+sector*duration-(key==='teton'&&duration<144&&stops.length>1?72:0);
        // An explicit selection can arrive before the staged upload
        // completes. Use the intact decoded image in that case.
        cancel(cache.get(key));
        last=key;
      }
    }
    if(upcoming)load(next);
    trim([last,...(!missed&&key!==last?[key]:[]),...(upcoming?[next]:[])]);
    if(upcoming&&next!==last){
      try{prepare(renderer,cache.get(next));}
      catch{
        missing.add(next);
        trim([last,key]);
      }
    }
    // A skip schedules the tunnel for four seconds from now. Advance the
    // preloader and tunnel on that clock but preserve the departing boat,
    // relief and landmarks until the covered switch. A late-joining screen
    // uses the identical displacement from the native clock packet.
    const pending=gate<0&&left<=5&&approach>0&&approach<duration?approach:0;
    const phase=synced&&key===last?position-pending-(stops.length>1?sector*duration:0)
      +(key==='teton'&&duration<144&&stops.length>1?72:0):time-panoramaStart;
    const local=(phase%144+144)%144;
    // A through journey moves in one direction until the tunnel. A
    // single view follows a wide bend with equal position and velocity
    // at the loop seam. The same world offset feeds both cameras.
    const ride=stops.length>1?.5-(left+pending)/duration:.5*Math.sin(local*Math.PI/72);
    return {place:locations.indexOf(last),key:last,ride,next,left,duration,local,range:cache.get(last)?.texture,gate,unavailable:missing.has(key)||missed};
  },dispose(){
    closed=true;trim([]);
  }};
}
