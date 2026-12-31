// A queue belongs to one open desk. Only a file chosen or dropped by the
// listener can be loaded. No uploaded bytes, account or native helper.
const supported=/\.(?:mp3|m4a|aac|wav|ogg|opus|flac|weba)$/i;
const limit=256;
function describe(file){
  const stem=file.name.replace(supported,'').trim();
  const pieces=stem.split(/\s+[-–—]\s+/);
  const artist=pieces.length>1?pieces.shift():'';
  return {file,title:pieces.join(' – ')||'Local track',artist};
}
export function queue(changed,notice){
  let files=[],index=0,source,url,token=0,live=0;
  function release(){
    const old=source;
    source=undefined;
    if(!old)return;
    old.pause();old.removeAttribute('src');old.load();
    URL.revokeObjectURL(url);url=undefined;
  }
  function close(){release();files=[];index=0;}
  function report(){
    if(!source)return;
    const {title,artist}=files[index];
    changed({title,artist,player:'Local audio',album:(index+1)+' of '+files.length,
      seconds:source.currentTime||0,duration:Number.isFinite(source.duration)?source.duration:0,
      playing:!source.paused&&!source.ended,id:'local-'+live,toggle:true,local:true,
      previous:files.length>1,next:files.length>1,index});
  }
  function play(){
    const audio=source;
    audio.play().catch(error=>{
      if(source!==audio||error.name==='AbortError')return;
      if(error.name==='NotSupportedError'){reject(audio);return;}
      notice('Press Play to start this track.');report();
    });
  }
  function reject(audio){
    if(source!==audio)return;
    release();files.splice(index,1);
    if(files.length){
      notice('Skipped an unreadable track.');select(index%files.length);
    }else{
      notice('No playable files in this selection. Try MP3, WAV or FLAC.');changed(null);
    }
  }
  function select(i){
    if(!files.length)return;
    release();index=(i+files.length)%files.length;
    live=++token;
    const audio=source=new Audio();
    audio.preload='metadata';
    for(const event of ['durationchange','playing','seeked','pause']){
      audio.addEventListener(event,()=>{if(audio===source)report();});
    }
    audio.onerror=()=>reject(audio);
    audio.onended=()=>{
      if(audio!==source)return;
      if(index+1<files.length)select(index+1);else report();
    };
    url=URL.createObjectURL(files[index].file);audio.src=url;
    play();report();
  }
  function load(chosen){
    const list=Array.from(chosen).filter(f=>f instanceof File&&f.size&&supported.test(f.name));
    if(!list.length){notice('Pick an audio file such as MP3, WAV, M4A, Ogg or FLAC.');return;}
    files=list.slice(0,limit).map(describe);
    if(list.length>limit)notice('Playing the first '+limit+' tracks.');
    select(0);
  }
  function command(name,by=0){
    if(!source)return false;
    if(name==='previous')select(index-1);
    else if(name==='next')select(index+1);
    else if(name==='toggle'){
      if(source.paused){if(source.ended)source.currentTime=0;play();}else source.pause();
    }else if(name==='seek'){
      if(Number.isFinite(source.duration))source.currentTime=Math.max(0,Math.min(source.duration,by));
      report();
    }else return false;
    return true;
  }
  return {load,select,command,close,report,pause:()=>source?.pause(),
    get active(){return !!source;},get position(){return source?.currentTime||0;},
    get labels(){return files.map(f=>[f.artist,f.title].filter(Boolean).join(' – '));}};
}
