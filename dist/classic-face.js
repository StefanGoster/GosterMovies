// A 320 x 240 logical display drawn at three times resolution. The same
// small state machine handles click-wheel, keyboard and gamepad navigation.
import {sheet,tones,rng} from './set-art.js';
import {studioImage,resident} from './studio-light.js';
const rooms={reading:'After Hours',kowloon:'Kowloon',north:'Northern Lights',cirrus:'Cloud Nine',punchline:'Laugh Track',dossier:'Case Files'};
const keys=Object.keys(rooms);
const timer=seconds=>Math.floor(seconds/60)+':'+String(Math.floor(seconds%60)).padStart(2,'0');
const clock=now=>(now.getHours()%12||12)+':'+String(now.getMinutes()).padStart(2,'0');
const editions=new Map();
function record(key,refresh){
  if(editions.has(key))return editions.get(key);
  const [black,bg,main,tint]=tones[key],c=sheet(410,410),random=rng(key.length*257);
  const g=c.createLinearGradient(0,0,410,410);
  g.addColorStop(0,bg);g.addColorStop(.71,black);g.addColorStop(1,bg);c.fillStyle=g;c.fillRect(0,0,410,410);
  const path=key+'.png',photo=resident(path);
  if(!photo){
    c.save();c.translate(206,221);c.rotate(-.1*key.length);
    for(let i=0;i<41;i++){
      c.lineWidth=3;c.strokeStyle=i<19?main:tint;
      c.beginPath();c.ellipse(-41+i*2,0,63+i,165,.074*i,0,Math.PI*2);c.stroke();
    }
    c.restore();
    studioImage(path).then(image=>{
      if(image){editions.delete(key);refresh();}
    });
  }else{
    square(c,photo,0,0,410);
    const shade=c.createLinearGradient(0,0,0,410);
    shade.addColorStop(0,'#190c0485');shade.addColorStop(.33,'#25160b06');shade.addColorStop(1,'#130807ae');
    c.fillStyle=shade;c.fillRect(0,0,410,410);
  }
  for(let i=0;i<3200;i++){c.fillStyle=random()>.5?'#fff1':'#0001';c.fillRect(random()*410,random()*410,2,2);}
  c.fillStyle='#fff6e2';c.font='bold 18px Consolas';c.fillText('G O S T E R   R E C O R D S',19,35);
  c.fillText('0'+(keys.indexOf(key)+1),366,35);
  c.fillRect(18,49,374,2);
  c.font='bold 51px "Segoe UI"';c.fillText(rooms[key],15,380,378);
  editions.set(key,c.canvas);return c.canvas;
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
  let until=0,slide=0;
  const album=key=>record(key,()=>{printed='';wake();});
  function list(){
    if(page==='rooms')return keys.map(k=>[k,rooms[k]]);
    if(page==='player')return [['classic','Classic'],['deck','Tape deck'],['vinyl','Turntable']];
    if(page==='finish')return [['silver','Silver'],['black','Black']];
    if(page==='music')return [['now','Now Playing'],['lists','Playlists'],['open','YouTube Music'],['library','Library'],['local','On this PC']];
    if(page==='home')return wallpaper?
      [['rooms','Cover Flow'],['now','Now Playing'],['date','Date & Time'],['player','Players'],['finish','Finish'],['about','Controls']]:
      [['music','Music'],['rooms','Cover Flow'],['movies','Movies'],['games','Games'],['finish','Settings'],['now','Now Playing']];
    return [];
  }
  const heading=()=>({home:'Classic',rooms:'Cover Flow',music:'Music',now:'Now Playing',date:'Date & Time',player:'Players',finish:'Finish',about:'Controls'})[page];
  const label=()=>list()[row]?.[1]||heading();
  function speak(){announce(heading(),label());}
  function enter(key){
    if(page==='home')origin=row;
    page=key;row=key==='rooms'?keys.indexOf(room):key==='finish'?+(finish==='black'):0;
    slide=0;speak();
  }
  function back(){
    if(page==='home')return false;
    page='home';row=origin;slide=0;speak();return true;
  }
  function turn(delta){
    if(page==='now'&&!wallpaper&&action('seek',delta))return;
    const rows=list();
    if(!rows.length){back();return;}
    const old=row;
    row=page==='rooms'?(row+delta%rows.length+rows.length)%rows.length:Math.max(0,Math.min(rows.length-1,row+delta));
    if(page==='rooms'&&row!==old)slide=Math.min(1.25,Math.max(-1.25,slide+Math.sign(delta)));
    speak();
  }
  function tap(key){
    if(key==='menu'){if(!back())enter('now');return;}
    if(key==='play'){
      if(wallpaper){if(page==='now')back();else enter('now');}
      else action('toggle');
      return;
    }
    if(key==='previous'||key==='next'){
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
    }else if(['movies','games','lists','open','library','local'].includes(selected))action(selected);
    else enter(selected);
  }
  function gradient(y,h,...stops){
    const g=c.createLinearGradient(0,y,0,y+h);
    stops.forEach((s,i)=>g.addColorStop(i/(stops.length-1),s));return g;
  }
  function text(t,x,y,size=16,weight=600,color='#15161b',align='left',w=320){
    c.font=weight+' '+size+'px Arial, sans-serif';c.fillStyle=color;c.textAlign=align;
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
    text(heading(),160,19,17,700,'#17171a','center',215);
    c.fillStyle='#b56126';
    if(track.title&&track.playing){c.beginPath();c.moveTo(11,6);c.lineTo(22,13);c.lineTo(11,20);c.fill();}
    else if(track.title){c.fillRect(10,7,4,12);c.fillRect(17,7,4,12);}
    text('PC',287,18,12,700,'#424751','right');
    c.fillStyle='#596265';c.beginPath();c.roundRect(290,7,23,12,2);c.fill();c.fillRect(313,10,2,6);
    c.fillStyle=gradient(7,11,'#baff8e','#74cf49','#378e16');c.fillRect(291.5,8.25,20,9.5);
    c.fillStyle='#fff';c.beginPath();c.moveTo(300,13);c.lineTo(304,8.25);c.lineTo(302,12);c.lineTo(305,12);
    c.lineTo(300,18);c.lineTo(302,13);c.fill();
  }
  function selection(){
    const rows=list(),h=35.5;
    const image=rows[row]?.[0]==='rooms'?album(room):cover||album(room);
    c.fillStyle=gradient(27,213,'#fffdfa','#f0e9dc','#baac98');c.fillRect(172,27,148,213);
    c.save();c.beginPath();c.rect(172,27,148,213);c.clip();
    c.translate(187,66);c.transform(1,-.071,0,1,0,0);
    reflect(c,image,0,0,137);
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
      reflect(c,album(at(i)),-w*.5,0,w);
      c.restore();
    }
    c.fillStyle=gradient(180,60,'#0000','#0f0906');c.fillRect(0,180,320,60);
    text(rooms[at(0)],160,207,18,700,'#fff','center',300);
    text('Select room',160,228,13,600,'#dac5a9','center',300);
  }
  function nowPlaying(){
    c.fillStyle=gradient(27,213,'#fff','#f6f6f6','#dfdfe2');c.fillRect(0,27,320,213);
    reflect(c,cover||album(room),12,55,119);
    text(track.title||'No track',143,88,18,700,'#101015','left',167);
    text(track.artist||rooms[room],143,113,16,500,'#292930','left',167);
    text(track.title?(track.playing?'Playing':'Paused'):wallpaper?'Media display':'Windows audio',143,137,14,500,'#685643','left',167);
    c.fillStyle='#efe9e0';c.fillRect(0,188,320,52);
    c.fillStyle=gradient(192,12,'#77797b','#c8c4bc','#fafbfe');c.fillRect(12,192,296,12);
    c.fillStyle=gradient(192,12,'#e89331','#b94e1c','#ecac6e');c.fillRect(12,192,296*(track.progress||0),12);
    const sec=(track.duration||0)*(track.progress||0);
    text(track.duration?timer(sec):'—',12,223,14,600,'#47464e');
    text(track.duration?'−'+timer(track.duration-sec):'—',308,223,14,600,'#47464e','right');
  }
  function paint(t,still,dt){
    const d=new Date(),seconds=Math.floor((track.progress||0)*(track.duration||0));
    if(t>=until&&badge)badge='';
    const stamp=[page,row,room,finish,track.title,track.artist,track.playing,Math.round(296*track.progress),seconds,
      clock(d),cover?.naturalWidth,slide.toFixed(2),badge].join('|');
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
  return {canvas:c.canvas,paint,turn,tap,back,get page(){return page;},get finish(){return finish;},label,
    update(data,art,key){track=data;room=Object.hasOwn(rooms,key)?key:'reading';if(cover!==art){cover=art;printed='';}},
    message(text){badge=text;until=performance.now()+2100;}
  };
}
