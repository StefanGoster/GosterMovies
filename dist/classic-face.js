// A 320 x 240 logical display drawn at three times resolution. The same
// small state machine handles click-wheel, keyboard and gamepad navigation.
import {sheet,tones} from './set-art.js';
import {studioImage,resident} from './studio-light.js';
const rooms={reading:'After Hours',kowloon:'Kowloon',north:'Northern Lights',cirrus:'Cloud Nine',punchline:'Laugh Track',dossier:'Case Files'};
const keys=Object.keys(rooms);
const timer=seconds=>Math.floor(seconds/60)+':'+String(Math.floor(seconds%60)).padStart(2,'0');
const clock=now=>(document.body.dataset.ledge==='yes'&&document.body.dataset.clock==='24'?String(now.getHours()).padStart(2,'0'):now.getHours()%12||12)+':'+String(now.getMinutes()).padStart(2,'0');
// Material swatches belong exclusively to the appearance picker.
const swatches=new Map();
function roomPhoto(key,refresh){
  const path=key+'.png',photo=resident(path);
  if(photo)return photo;
  if(!swatches.has(key)){
    const c=sheet(160,160);
    tones[key].forEach((color,i)=>{c.fillStyle=color;c.fillRect(i*40,0,40,160);});
    swatches.set(key,c.canvas);
    studioImage(path).then(image=>{if(image)refresh();});
  }
  return swatches.get(key);
}
function square(c,image,x,y,w){
  const a=image.naturalWidth||image.width,b=image.naturalHeight||image.height,size=Math.min(a,b);
  c.drawImage(image,(a-size)*.5,(b-size)*.5,size,size,x,y,w,w);
}
function reflect(c,image,x,y,w){
  c.save();
  c.translate(x,y);c.shadowOffsetY=2;c.shadowColor='#0004';c.shadowBlur=7;
  square(c,image,0,0,w);
  c.shadowColor='transparent';
  c.translate(0,2*w+1);c.scale(1,-1);c.globalAlpha*=.25;
  square(c,image,0,0,w);
  c.restore();
}

export function classicFace({wallpaper,action,announce,wake}){
  const c=sheet(960,720);c.scale(3,3);
  let page='home',row=0,origin=0,track={},room='reading',cover,printed='',finish='silver',badge='';
  let until=0,slide=0,menuUntil=0;
  const browsing=()=>{menuUntil=performance.now()+25000;};
  const picker=wallpaper?window.gosterPicker?.(wake):null;
  const preview=key=>roomPhoto(key,()=>{printed='';wake();});
  function list(){
    if(page==='rooms')return keys.map(k=>[k,rooms[k]]);
    if(page==='player')return [['classic','Classic'],['deck','Tape deck'],['vinyl','Turntable']];
    if(page==='finish')return [['silver','Silver'],['black','Black']];
    if(page==='music')return [['now','Now Playing'],['lists','Playlists'],['open','YouTube Music'],['library','Library'],['local','On this PC']];
    if(page==='home')return wallpaper?
      window.wallDesk?.connected?
        (picker?[['papers','Wallpapers'],['movies','Movies'],['games','Games'],['library','Music'],['now','Now Playing'],['settings','Settings']]:
        [['rooms','Rooms'],['movies','Movies'],['games','Games'],['library','Music'],['now','Now Playing'],['finish','Finish']]):
        [['rooms','Rooms'],['now','Now Playing'],['date','Date & Time'],['player','Players'],['finish','Finish'],['about','Controls']]:
      [['music','Music'],['rooms','Rooms'],['movies','Movies'],['games','Games'],['finish','Settings'],['now','Now Playing']];
    return [];
  }
  const heading=()=>({home:'Classic',papers:'Wallpapers',rooms:'Rooms',music:'Music',now:'Now Playing',date:'Date & Time',player:'Players',finish:'Finish',about:'Controls'})[page];
  const label=()=>page==='papers'?picker.label:list()[row]?.[1]||heading();
  function speak(){announce(heading(),label());}
  function enter(key){
    if(key==='papers'){picker?.open();printed='';}
    if(page==='home')origin=row;
    page=key;row=key==='rooms'?keys.indexOf(room):key==='finish'?+(finish==='black'):0;
    slide=0;speak();
    if(picker&&page==='now')action('refreshMedia');
  }
  function back(){
    if(page==='home')return false;
    if(picker)browsing();
    if(page==='papers')picker?.close();
    printed='';
    page='home';row=origin;slide=0;speak();return true;
  }
  function turn(delta){
    if(picker){
      browsing();
      // Momentum after a click should never dismiss the transport page.
      if(page==='now')return;
    }
    if(page==='papers'){picker.turn(delta);return;}
    if(page==='now'&&!wallpaper&&action('seek',delta))return;
    const rows=list();
    if(!rows.length){back();return;}
    const old=row;
    row=page==='rooms'?(row+delta%rows.length+rows.length)%rows.length:Math.max(0,Math.min(rows.length-1,row+delta));
    if(page==='rooms'&&row!==old)slide=Math.min(1.25,Math.max(-1.25,slide+Math.sign(delta)));
    speak();
  }
  function tap(key){
    if(picker)browsing();
    if(key==='menu'){
      if(!back()){if(picker){row=0;speak();}else enter('now');}
      return;
    }
    if(page==='papers'){picker.tap(key);return;}
    if(picker&&page==='now'&&['play','previous','next','center'].includes(key)){
      if(track.status==='off'){if(key==='center')action('enableMedia');return;}
      if(!track.title||track.status==='syncing'){action('refreshMedia');return;}
      action(key==='center'||key==='play'?'toggle':key,track.id);return;
    }
    if(key==='play'){
      if(wallpaper){if(page==='now')back();else enter('now');}
      else action('toggle');
      return;
    }
    if(key==='previous'||key==='next'){
      if(picker){enter('papers');picker.tap(key);return;}
      if(wallpaper||page==='rooms'){
        if(page!=='rooms')enter('rooms');turn(key==='previous'?-1:1);
      }else action(key);
      return;
    }
    const selected=list()[row]?.[0];
    if(!selected){
      if(page==='now'&&!wallpaper)action('toggle');
      else back();
    }else if(page==='rooms'){
      action('room',selected);back();
    }else if(page==='finish'){
      finish=selected;back();
    }else if(page==='player'){
      back();action('instrument',selected);
    }else if(['movies','games','lists','open','library','local','settings'].includes(selected))action(selected);
    else enter(selected);
  }
  function gradient(y,h,...stops){
    const g=c.createLinearGradient(0,y,0,y+h);
    stops.forEach((s,i)=>g.addColorStop(i/(stops.length-1),s));return g;
  }
  function text(t,x,y,size=16,weight=600,color='#15161b',align='left',w=320){
    c.font=weight+' '+size+'px "Segoe UI Variable Display","Segoe UI",Arial,sans-serif';c.fillStyle=color;c.textAlign=align;
    let str=String(t||'');
    if(c.measureText(str).width>w){
      while(str.length&&c.measureText(str+'…').width>w)str=str.slice(0,-1);
      str+='…';
    }
    c.fillText(str,x,y);
  }
  function header(){
    c.fillStyle=gradient(0,26,'#fff','#f1eadf','#bfb7ae');c.fillRect(0,0,320,27);
    c.fillStyle='#796856';c.fillRect(0,26,320,1);
    const docked=wallpaper&&document.body.dataset.ledge==='yes'&&document.body.dataset.clock!=='off';
    text(docked&&page==='home'?clock(new Date()):heading(),160,19,docked&&page==='home'?19:17,700,'#17171a','center',215);
    c.fillStyle='#b56126';
    if(!picker&&track.title&&track.playing){c.beginPath();c.moveTo(11,6);c.lineTo(22,13);c.lineTo(11,20);c.fill();}
    else if(!picker&&track.title){c.fillRect(10,7,4,12);c.fillRect(17,7,4,12);}
    if(picker){
      if(page!=='home'){
        text('‹',11,20,22,700,'#54361e');
        if(docked)text(clock(new Date()),310,19,14,700,'#312a21','right');
      }
      else if(track.title)text(track.playing?'▶':'Ⅱ',297,18,13,700,'#805231','right');
      return;
    }
    text('PC',287,18,12,700,'#424751','right');
    c.fillStyle='#596265';c.beginPath();c.roundRect(290,7,23,12,2);c.fill();c.fillRect(313,10,2,6);
    c.fillStyle=gradient(7,11,'#baff8e','#74cf49','#378e16');c.fillRect(291.5,8.25,20,9.5);
    c.fillStyle='#fff';c.beginPath();c.moveTo(300,13);c.lineTo(304,8.25);c.lineTo(302,12);c.lineTo(305,12);
    c.lineTo(300,18);c.lineTo(302,13);c.fill();
  }
  let previewed;
  function pickerIcon(key){
    // A simple engraved function glyph when there's no real media cover.
    c.save();c.translate(247,128);c.lineWidth=6;c.lineJoin=c.lineCap='round';
    c.strokeStyle='#705442';c.fillStyle='#705442';
    c.beginPath();
    if(key==='settings'){
      for(const [y,x] of [[-22,16],[0,-15],[22,8]]){
        c.moveTo(-28,y);c.lineTo(x-9,y);c.moveTo(x+9,y);c.lineTo(28,y);
        c.moveTo(x+7,y);c.arc(x,y,7,0,Math.PI*2);
      }
    }else if(key==='papers'){
      c.roundRect(-33,-24,66,48,5);
      c.moveTo(-32,11);c.lineTo(-11,-6);c.lineTo(1,3);c.lineTo(11,-5);c.lineTo(32,12);
      c.moveTo(23,-14);c.arc(19,-14,4,0,Math.PI*2);
    }else if(key==='movies'){
      c.roundRect(-29,-24,58,48,4);
      for(const x of [-19,19]){c.moveTo(x,-23);c.lineTo(x,23);}
      c.moveTo(-27,0);c.lineTo(27,0);
    }else if(key==='games'){
      c.moveTo(-12,-21);c.bezierCurveTo(-32,-27,-42,36,-26,26);
      c.lineTo(-13,13);c.lineTo(13,13);c.lineTo(26,26);
      c.bezierCurveTo(42,36,32,-27,12,-21);c.closePath();
      c.moveTo(-14,-9);c.lineTo(-14,3);c.moveTo(-20,-3);c.lineTo(-8,-3);
      for(const [x,y] of [[10,0],[19,-7]]){c.moveTo(x,y);c.lineTo(x+.1,y);}
    }else{
      c.moveTo(-15,16);c.lineTo(-15,-19);c.lineTo(21,-26);c.lineTo(21,10);
      for(const x of [-23,13]){c.moveTo(x+9,x<0?19:12);c.ellipse(x,x<0?19:12,9,7,-.31,0,Math.PI*2);}
    }
    c.stroke();c.restore();
  }
  function selection(){
    const rows=list(),h=35.5;
    const key=rows[row]?.[0];
    const image=picker?previewed:key==='rooms'?preview(room):cover;
    c.fillStyle=gradient(27,213,'#fffdfa','#f0e9dc','#baac98');c.fillRect(172,27,148,213);
    c.save();c.beginPath();c.rect(172,27,148,213);c.clip();
    if(image&&picker&&(key==='games'||key==='movies')){
      c.translate(192,46);c.transform(1,-.05,0,1,0,0);
      c.shadowColor='#1c120b70';c.shadowBlur=12;c.shadowOffsetY=9;
      c.drawImage(image,0,0,116,168);
    }else if(image){
      c.translate(187,66);c.transform(1,-.071,0,1,0,0);
      reflect(c,image,0,0,137);
    }else if(picker)pickerIcon(key);
    else {
      const now=new Date();
      text(clock(now),245,128,40,600,'#382d24','center',134);
      text(now.toLocaleDateString(undefined,{month:'short',day:'numeric'}),245,155,16,600,'#654d35','center',138);
    }
    c.restore();
    c.fillStyle='#fffcf5';c.fillRect(0,27,173,213);
    c.fillStyle='#92979b';c.fillRect(172,27,1,213);
    rows.forEach(([key,line],i)=>{
      const y=27+i*h,selected=i===row;
      if(selected){
        c.fillStyle=gradient(y,h,'#efb36d','#dc833e','#ae491c');c.fillRect(0,y,172,h);
        c.fillStyle='#853510';c.fillRect(0,y+h-1,172,1);
      }
      text(line,8,y+24,18,700,selected?'#fff':'#202126','left',147);
      if(page!=='finish'||key===finish){
        c.lineWidth=2.8;c.strokeStyle=selected?'white':'#898b8c';c.beginPath();
        if(page==='finish'){c.moveTo(149,y+18);c.lineTo(154,y+23);c.lineTo(163,y+12);}
        else {c.moveTo(157,y+12);c.lineTo(163,y+18);c.lineTo(157,y+24);}
        c.stroke();
      }
    });
  }
  function flow(){
    c.fillStyle='#191410';c.fillRect(0,27,320,213);
    const at=i=>keys[(row+i+keys.length)%keys.length];
    // Back-to-front order changes continuously as cards cross the spine.
    for(const i of [-2,-1,0,1,2].sort((a,b)=>Math.abs(b+slide)-Math.abs(a+slide))){
      const d=i+slide,tilt=Math.min(1,Math.abs(d)),w=134-29*tilt;
      c.save();c.translate(160+70*d,46+tilt*14);
      c.transform(1-.54*tilt,-.155*tilt*Math.sign(d),0,1,0,0);
      reflect(c,preview(at(i)),-w*.5,0,w);
      c.restore();
    }
    c.fillStyle=gradient(180,60,'#0000','#0f0906');c.fillRect(0,180,320,60);
    text(rooms[at(0)],160,207,18,700,'#fff','center',300);
    text('Select room',160,228,13,600,'#dac5a9','center',300);
  }
  function nowPlaying(){
    c.fillStyle=gradient(27,213,'#fff','#f6f6f6','#dfdfe2');c.fillRect(0,27,320,213);
    if(!track.title){
      const [heading,hint]=({
        off:['Current music is off','Press Center to turn it on'],
        checking:['Checking Windows…','Waiting for your player'],
        offline:['Waiting for Windows','Checking again automatically'],
        empty:['Nothing playing','Start music, then press Center']
      })[track.status]||['Nothing playing','Start a track on this PC'];
      text(heading,160,117,23,700,'#25221e','center',302);
      text(hint,160,148,16,500,'#66574b','center',302);
      return;
    }
    const x=cover?144:17,width=306-x,size=cover?18:23;
    if(cover)reflect(c,cover,12,53,119);
    c.font='700 '+size+'px "Segoe UI Variable Display","Segoe UI",Arial,sans-serif';
    const letters=Array.from(track.title);
    let split=letters.length;
    if(c.measureText(track.title).width>width){
      while(split>1&&c.measureText(letters.slice(0,split).join('')).width>width)split--;
      const space=letters.lastIndexOf(' ',split);
      if(space>split*.48)split=space;
    }
    const other=letters.slice(split).join('').trim();
    text(letters.slice(0,split).join(''),x,other?74:87,size,700,'#101015','left',width);
    if(other)text(other,x,74+size+4,size,700,'#101015','left',width);
    text(track.artist,x,other?128:117,cover?16:18,500,'#292930','left',width);
    text(track.status==='caption'?'Playing in Chrome':track.status==='syncing'?'Reconnecting…':track.playing?'Playing':'Paused',x,156,15,600,'#805231','left',width);
    if(!track.duration)return;
    c.fillStyle='#efe9e0';c.fillRect(0,188,320,52);
    c.fillStyle=gradient(192,12,'#77797b','#c8c4bc','#fafbfe');c.fillRect(12,192,296,12);
    c.fillStyle=gradient(192,12,'#e89331','#b94e1c','#ecac6e');c.fillRect(12,192,296*(track.progress||0),12);
    const sec=(track.duration||0)*(track.progress||0);
    text(track.duration?timer(sec):'—',12,223,14,600,'#47464e');
    text(track.duration?'−'+timer(track.duration-sec):'—',308,223,14,600,'#47464e','right');
  }
  function paint(t,still,dt){
    // On the native train layouts the hardware display is the only track
    // label. Return to it when idle, never while navigating a submenu.
    if(picker&&page==='home'&&track.playing&&track.title&&t>=menuUntil)enter('now');
    if(page==='papers')return picker.draw(c,t,dt,still);
    if(picker&&page==='home'){
      const key=list()[row]?.[0];
      const next=key==='papers'?picker.sample():key==='settings'?null:
        ['movies','games'].includes(key)?track.poster?.(key):cover;
      if(next!==previewed){previewed=next;printed='';}
    }
    const d=new Date(),seconds=Math.floor((track.progress||0)*(track.duration||0));
    if(t>=until&&badge)badge='';
    const stamp=[page,row,room,finish,track.status,track.title,track.artist,track.playing,Math.round(296*track.progress),seconds,
      wallpaper&&window.wallDesk?.connected,document.body.dataset.ledge,document.body.dataset.clock,clock(d),cover?.naturalWidth,slide.toFixed(2),badge].join('|');
    if(stamp===printed&&!slide)return false;
    printed=stamp;c.fillStyle='#faf7f2';c.fillRect(0,0,320,240);
    if(page==='rooms'){
      slide=still?0:Math.abs(slide)<.01?0:slide*Math.exp(-dt*13);flow();
    }else if(page==='now')nowPlaying();
    else if(page==='date'){
      text(clock(d),160,123,67,700,'#15171a','center');
      text(d.toLocaleDateString('en-US',{weekday:'short',month:'long',day:'numeric'}),160,164,20,600,'#383d46','center');
    }else if(page==='about'){
      ['Turn to scroll','Center to select','Menu goes back','‹‹  ››   Browse rooms','▶Ⅱ   Now Playing'].forEach((s,i)=>text(s,20,61+36*i,18,600));
    }else selection();
    header();
    if(badge){c.fillStyle='#12131bce';c.fillRect(0,208,320,32);text(badge,160,229,15,700,'#fff','center',305);}
    return true;
  }
  function press(x,y){
    if(page==='papers'){picker.press(x,y);return;}
    if(y<27){tap('menu');return;}
    const index=Math.floor((y-27)/35.5);
    if(x<174&&index>=0&&index<list().length)row=index;
    tap('center');
  }
  return {canvas:c.canvas,paint,turn,tap,back,press,get page(){return page;},get finish(){return finish;},label,
    update(data,art,key){if(picker&&document.body.dataset.finish)finish=document.body.dataset.finish;track=data;room=Object.hasOwn(rooms,key)?key:'reading';if(cover!==art){cover=art;printed='';}},
    message(text){badge=text;until=performance.now()+2100;}
  };
}
