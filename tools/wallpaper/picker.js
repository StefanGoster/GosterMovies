// A local browser on the Classic's LCD. Images are read on demand, only
// the highlighted project can be applied, and changing focus is free.
(()=>{
  const link=window.wallDesk;
  if(!link)return;
  window.gosterPicker=wake=>{
    const filters={all:'All',star:'Saved',video:'Videos',scene:'Scenes',web:'Web',preset:'Presets'};
    const names={native:'Built in',video:'Video',scene:'Scene',web:'Web',preset:'Preset'};
    let state={rows:[],stars:[]},side='wide',filter='all',rows=[],index=0;
    let loading=false,applying=false,notice='',slide=0,timer,redraw=true;
    let previousFrame=0,session=0,arrows=0,inFlight=0,waiting=[],active=false;
    const modeNames={poster:'Preview only',scene:'Local layers',video:'Video',web:'Offline web',native:'Built in'};
    const images=new Map(),failed=new Set();
    const mark=()=>{redraw=true;wake();};
    const entry=()=>rows[index];
    const on=()=>entry()?.id===state[side];
    const saved=()=>state.stars.includes(entry()?.id);
    const target=()=>side==='wide'?'Main':'Left';
    const hint=s=>{
      clearTimeout(timer);notice=s;mark();
      timer=setTimeout(()=>{notice='';mark();},2200);
    };
    const clear=()=>{
      waiting=[];
      for(const im of images.values())if(im)im.src='';
      images.clear();
    };
    const wrap=(x,n)=>(x%n+n)%n;
    const local=()=>({id:'local',type:'native',title:side==='wide'?'Coast train':'Listening seat'});
    let sampleKey='',thumbnail;
    link.on('backdropState',current=>{
      if(active&&state[side]&&state[side]!=='local'&&current[side]==='local')hint('Source offline');
      Object.assign(state,current);
      mark();
    });
    function sample(){
      const id=state[side]||'local',key=side+id;
      if(key!==sampleKey){
        sampleKey=key;thumbnail=null;
        const load=src=>{
          if(sampleKey!==key||!src)return;
          const im=new Image();
          im.onload=()=>{if(sampleKey===key){thumbnail=im;mark();}};
          im.src=src;
        };
        if(id!=='local')link.request({op:'preview',id}).then(r=>load(r.image)).catch(()=>{});
        else if(window.gosterRide)load('coach/'+(side==='wide'?'train':'seat')+'.jpg');
      }
      return thumbnail;
    }
    const requests=new Set();
    function loadNext(){
      while(inFlight<3&&waiting.length&&active){
        const id=waiting.shift();
        if(images.has(id)||requests.has(id)||failed.has(id))continue;
        inFlight++;requests.add(id);
        poster(id,session).finally(()=>{
          inFlight--;requests.delete(id);loadNext();
        });
      }
    }
    async function poster(id,gen){
      const relevant=()=>active&&gen===session&&rows.length&&[0,1,-1,2,-2].some(k=>rows[wrap(index+k,rows.length)].id===id);
      try{
        const src=id==='local'?(window.gosterRide?'coach/'+(side==='seat'?'seat':'train')+'.jpg':window.gosterMaterials?.['reading.png']):
          (await link.request({op:'preview',id})).image;
        if(!relevant())return;
        if(!src)throw Error('Missing preview');
        const im=new Image();
        im.src=src;await im.decode();
        if(!relevant()){im.src='';return;}
        images.set(id,im);mark();
      }catch{
        if(relevant()){failed.add(id);mark();}
      }finally{
        if(gen!==session&&active&&rows.length&&[0,1,-1,2,-2].some(k=>rows[wrap(index+k,rows.length)].id===id))waiting.push(id);
      }
    }
    function neighbors(){
      const keep=new Set();
      for(const i of [0,1,-1,2,-2]){
        if(!rows.length)break;
        keep.add(rows[wrap(index+i,rows.length)].id);
      }
      for(const [id,img] of images)if(!keep.has(id)){
        if(img)img.src='';
        images.delete(id);
      }
      waiting=[...keep];loadNext();
    }
    function arrange(selected){
      const allowed=state.rows;
      rows=filter==='all'?[local(),...allowed]:allowed.filter(s=>s.type===filter||filter==='star'&&state.stars.includes(s.id));
      index=Math.max(0,rows.findIndex(s=>s.id===(selected||state[side])));
      slide=0;neighbors();mark();
    }
    async function open(){
      if(active)return;
      const gen=++session;
      rows=[];index=0;slide=0;
      active=true;loading=true;notice='';arrows=0;failed.clear();mark();
      try{
        const next=await link.request({op:'backdrops'});
        if(gen!==session||!active)return;
        state=next;
        if(!state.left)side='wide';
        arrange();
      }catch{if(gen===session)hint('Press center to retry');}
      finally{if(gen===session){loading=false;mark();if(arrows)turn(arrows);}}
    }
    function turn(steps){
      if(applying)return;
      if(loading){arrows+=steps;return;}
      if(!rows.length)return;
      // One physical wheel notch always advances exactly one item.
      const delta=Math.trunc(steps);
      index=wrap(index+delta,rows.length);
      slide=Math.max(-1,Math.min(1,slide+delta));
      neighbors();notice='';mark();
    }
    async function select(){
      if(loading||applying)return;
      const item=entry();
      if(!item){
        if(filter!=='all'){filter='all';arrange();}
        else {active=false;open();}
        return;
      }
      const gen=session;
      applying=true;notice='';mark();
      try{
        const result=await link.request({op:'background',side,id:item.id});
        Object.assign(state,result);
        if(active&&gen===session)hint(result.modes?.[side]==='poster'?'Preview only':target()+' screen updated');
      }catch{if(active&&gen===session)hint('Unavailable. Try another.');}
      finally{applying=false;mark();}
    }
    async function star(){
      if(applying||loading||!entry()||entry().id==='local')return;
      const id=entry().id,adding=!saved(),gen=session;
      try{
        Object.assign(state,await link.request({op:'star',id,on:adding}));
        if(gen!==session||!active)return;
        if(filter==='star')arrange(id);
        hint(adding?'Saved':'Removed from saved');
      }catch{if(active&&gen===session)hint('Couldn’t update saved');}
    }
    function tap(key){
      if(key==='next'||key==='previous')turn(key==='next'?1:-1);
      else if(key==='center')select();
      else if(key==='play')star();
    }
    function press(x,y){
      if(applying||loading)return;
      if(y<40){
        if(x<103&&state.left){
          session++;clear();failed.clear();
          side=side==='wide'?'seat':'wide';filter='all';arrange();
        }else if(x>216){
          const modes=Object.keys(filters);
          filter=modes[(modes.indexOf(filter)+1)%modes.length];arrange();
        }
      }else if(y>185&&x>=264)star();
      else if(x<47)turn(-1);
      else if(x>273)turn(1);
      else select();
    }
    function drawImage(c,img,x,y,w,h){
      const iw=img.naturalWidth,ih=img.naturalHeight;
      if(!iw||!ih)return;
      const k=Math.max(w/iw,h/ih);
      c.drawImage(img,(iw-w/k)/2,(ih-h/k)/2,w/k,h/k,x,y,w,h);
    }
    function draw(c,t,dt,still){
      const gif=images.get(entry()?.id)?.src.startsWith('data:image/gif');
      if(!redraw&&!slide&&!(applying&&t-previousFrame>40)&&!(gif&&t-previousFrame>100))return false;
      previousFrame=t;
      redraw=false;
      if(still||Math.abs(slide)<.001)slide=0;else slide*=Math.exp(-17*dt);
      c.save();
      const text=(value,x,y,size,color,align='left',max=284)=>{
        c.font='600 '+size+'px "Segoe UI Variable Display","Segoe UI",sans-serif';
        c.fillStyle=color;c.textAlign=align;
        let label=String(value);
        if(c.measureText(label).width>max){
          while(label.length&&c.measureText(label+'…').width>max)label=label.slice(0,-1);
          label+='…';
        }
        c.fillText(label,x,y);
      };
      const bg=c.createLinearGradient(0,0,0,240);
      bg.addColorStop(0,'#46362b');bg.addColorStop(1,'#171310');
      c.fillStyle=bg;c.fillRect(0,0,320,240);
      const paper='#f8f1e4',dim='#d4baa4';
      text(target()+(state.left?'  ▾':''),13,23,15,paper);
      text(filters[filter]+'  ▾',307,23,15,paper,'right');
      text(rows.length?String(index+1)+' / '+rows.length:'',160,23,13,dim,'center');
      const item=entry();
      if(loading||!item){
        const empty=filter==='star'?'Star a wallpaper to save it':filter!=='all'?'No '+filters[filter].toLowerCase():'Press center to retry';
        text(loading?'Reading library…':notice||empty,160,125,15,paper,'center');
        if(!loading&&filter!=='all')text('Center to show all',160,153,14,dim,'center');
      }else{
        // Render the installed previews at LCD resolution. Do not try to
        // instantiate a web wallpaper or unpack a scene inside this view.
        for(const slot of [-2,2,-1,1,0]){
          if(rows.length<=1&&slot!==0)continue;
          const other=rows[wrap(index+slot,rows.length)];
          const u=slot+slide,x=160+u*239,a=Math.min(1,Math.abs(u));
          const w=233-32*a,h=137-21*a,y=108-h*.5;
          if(x+w/2<=0||x-w/2>320)continue;
          const im=images.get(other.id);
          c.save();c.shadowColor='#090505b0';c.shadowBlur=16;c.shadowOffsetY=7;
          c.beginPath();c.roundRect(x-w/2,y,w,h,8);c.fillStyle='#584435';c.fill();c.clip();
          c.shadowColor='transparent';
          if(im)drawImage(c,im,x-w/2,y,w,h);
          else text(failed.has(other.id)?other.title:'…',x,112,15,paper,'center',w-14);
          c.fillStyle='rgba(16,9,4,'+a*.55+')';c.fillRect(x-w/2,y,w,h);c.restore();
        }
        text(item.title,14,204,17,paper,'left',242);
        if(item.id!=='local')text(saved()?'★':'☆',301,208,28,saved()?'#ffb34a':dim,'right');
        const detail=modeNames[state.modes?.[side]];
        const activeLabel=['poster','scene','web'].includes(state.modes?.[side])?detail:'Active';
        text(notice||(applying?'Applying…':on()?'✓  '+activeLabel:'Apply  ·  '+names[item.type]),14,227,14,dim);
        if(applying){
          c.fillStyle='#e89354';c.fillRect(0,236,320*(.5+.5*Math.sin(t*.009)),4);
        }
      }
      c.restore();return true;
    }
    return {open,turn,tap,press,draw,sample,get label(){return entry()?.title||'Wallpapers';},
      close(){session++;active=loading=false;clearTimeout(timer);clear();notice='';},get menu(){return {target:side,filter,index};}};
  };
})();
