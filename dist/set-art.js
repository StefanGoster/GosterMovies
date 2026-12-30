// The light and the hard-surface detail are painted once per room. Separate
// camera planes, physical cases and weather remain live as the viewer moves.
export const tones = {
  reading: ['#181210', '#544031', '#ffc684', '#ffe6c8'],
  kowloon: ['#070f1b', '#0c4057', '#61effb', '#ff426c'],
  punchline: ['#180a10', '#6b1327', '#ffcc7a', '#fff5c6'],
  dossier: ['#091811', '#445238', '#eacd89', '#ef6551'],
  north: ['#091520', '#145260', '#91ffe1', '#a2ccff'],
  cirrus: ['#11132c', '#674387', '#ffd5c4', '#ddbbff'],
};
export function rng(seed) {
  return () => ((seed = Math.imul(1664525, seed) + 1013904223 >>> 0) / 4294967296);
}
export function sheet(w,h) {
  const canvas=document.createElement('canvas');
  canvas.width=w; canvas.height=h;
  return canvas.getContext('2d');
}
function paint(c) {
  const rect = (x,y,w,h,ink) => { c.fillStyle=ink; c.fillRect(x,y,w,h); };
  function fade(x,y,w,h,stops,across=false) {
    const g=c.createLinearGradient(x,y,across?x+w:x,across?y:y+h);
    stops.forEach((s,i)=>g.addColorStop(i/(stops.length-1),s));
    rect(x,y,w,h,g);
  }
  function glow(x,y,w,h,...stops) {
    c.save(); c.translate(x,y); c.scale(w,h);
    const g=c.createRadialGradient(0,0,0,0,0,1);
    stops.forEach((s,i)=>g.addColorStop(i/(stops.length-1),s));
    rect(-1,-1,2,2,g); c.restore();
  }
  function dot(x,y,r,ink) {c.fillStyle=ink; c.beginPath(); c.arc(x,y,r,0,Math.PI*2); c.fill();}
  function shape(points, ink, stroke=0) {
    c.beginPath();points.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));
    if(stroke) {c.strokeStyle=ink;c.lineWidth=stroke;c.stroke();}
    else { c.fillStyle=ink; c.fill(); }
  }
  function text(str,x,y,font,ink,width) {
    c.save(); c.font=font; c.fillStyle=ink; c.textAlign='center'; c.textBaseline='middle';
    c.fillText(str,x,y,width); c.restore();
  }
  return {rect,fade,glow,dot,shape,text};
}
function city(c,rand,w,h,rows,neon) {
  const {rect,fade,glow,dot}=paint(c);
  for(let k=0;k<rows;k++) {
    const col=neon?['#37577a','#163951','#09192c','#070d1b']:['#242637','#141c2a','#111421','#0a0e18'];
    for(let x=-20;x<w;){
      const width=14+rand()*32+28*k, top=h*(.15+k*.16+rand()*.34);
      fade(x,top,width,h,[col[k], '#080e1b']);
      rect(x,top,2,h,neon?'#4ccdea40':'#ffdca921');
      if(rand()>.46) {
        rect(x+width*.4,top-38,1.8,38,col[k]); dot(x+width*.4,top-38,1.5,'#ff5f4a');
        glow(x+width*.4,top-38,6,6,'#ff564b88','#ff664400');
      }
      const pitch=5+k*2,win=rand()>.4?'#ffc493':'#8edfff';
      for(let y=top+6;y<h;y+=pitch)
        for(let a=x+5;a<x+width-5;a+=pitch) if(rand()>.68) {
          rect(a,y,pitch*.5,pitch*.33, win+(rand()>.74?'ac':'42'));
          if(rand()>.95)glow(a,y,15,9,win+'70',win+'00');
        }
      x+=width+rand()*13;
    }
  }
}
export function grain(c,rand,w,h,opacity=10) {
  // Fine, repeatable film grain, independent of device pixel density.
  const tile=sheet(128,128), data=tile.createImageData(128,128);
  for(let k=0;k<data.data.length;k+=4){
    const value=rand()>.5?255:0;
    data.data[k]=data.data[k+1]=data.data[k+2]=value;
    data.data[k+3]=Math.round(rand()*opacity);
  }
  tile.putImageData(data,0,0);
  c.fillStyle=c.createPattern(tile.canvas,'repeat'); c.fillRect(0,0,w,h);
}
function wall(c,r) {
  const {rect,fade,shape,dot,glow,text}=paint(c);
  fade(0,0,1920,1080,['#422c28','#261e20','#14141a']);
  glow(1020,290,1000,780,'#ba7952','#87513b','#281d1b00');
  for(let i=0;i<11;i++){
    const x=i*192;
    rect(x,693,192,400,'#251a1b');
    rect(x+10,716,171,354,'#4d3327');
    fade(x+12,719,167,350,['#120b0d','#392822','#19161d'],true);
    fade(x+17,724,154,340,['#191417','#261e20','#161117']);
  }
  for(const y of [63,674]) {
    fade(0,y,1920,23,['#100e14','#a06847','#4b3022','#321c15','#68473b','#181219']);
    fade(0,y+23,1920,64,['#100a0a91','#0b090900']);
  }
  // Sash window, city lights and their cool spill on the wall.
  glow(315,357,380,581,'#839fff99','#5674a000');
  const x=142,y=147,w=337,h=527;
  rect(x-25,y-27,w+50,h+58,'#160e14');
  rect(x-20,y-20,w+40,h+40,'#55382a');
  rect(x-18,y-17,w+36,h+36,'#20151b');
  c.save();c.translate(x,y);c.beginPath();c.rect(0,0,w,h);c.clip();
  fade(0,0,w,h,['#050d20','#172046','#474d77','#df846b']);
  for(let i=0;i<84;i++)dot(r()*w,r()*315,r()*1.3,'#ffffff88');
  glow(219,123,121,121,'#f9fcff99','#94bdff31','#bcc7f200');
  dot(219,123,29,'#fbfbff');dot(209,115,28,'#29335b');
  c.save();c.translate(0,224);city(c,r,w,320,4,false);c.restore();
  for(let i=0;i<190;i++){
    const px=r()*w,py=r()*h;
    shape([[px,py],[px-2,py+r()*32]],'#cddeff20',r()*1.5);
    if(i%4===0)dot(px,py,1.65,'#bacaff51');
  }
  fade(0,0,w,h,['#0008','#0000','#8ed3ff09','#0007'],true);
  for(const dy of [184,357])rect(0,dy,w,8,'#17151d');
  rect(156,0,12,h,'#17131b'); rect(168,0,1.4,h,'#a38a74');
  c.restore();
  fade(x-39,y+h+23,w+78,26,['#65412f','#25171a','#140f14']);
  // Inset analogue clock and a brass picture frame, away from the type.
  const cx=1604,cy=242;
  glow(cx+16,cy+23,108,110,'#170c08cc','#170c0800');
  for(const [size,col] of [[83,'#160e0c'],[79,'#8f6043'],[77,'#40281c'],[70,'#d9b890'],[68,'#e8d2af']])dot(cx,cy,size,col);
  for(let j=0;j<60;j++){
    const t=Math.PI*2*j/60,tip=j%5===0?53:61;
    shape([[cx+tip*Math.sin(t),cy+tip*Math.cos(t)],[cx+64*Math.sin(t),cy+64*Math.cos(t)]],'#583120',j%5?1:3);
  }
  shape([[cx-28,cy-23],[cx,cy],[cx+45,cy-21]],'#241918',4);
  shape([[cx-15,cy-15],[cx+34,cy+38]],'#b14121',1.5);dot(cx,cy,4,'#32211b');
  rect(1505,392,210,258,'#201518');rect(1508,395,204,252,'#94623a');rect(1511,398,198,246,'#17110f');
  rect(1520,407,180,228,'#d5b793');fade(1537,425,146,165,['#232337','#c0633b']);
  dot(1610,482,30,'#f6cd8a');
  for(let i=0;i<4;i++)shape([[1537,531+i*10],[1590,488+i*23],[1626,532+i*6],[1661,473+i*22],[1683,546+i*9],[1683,590],[1537,590]],['#824538','#552d2e','#34202b','#241c23'][i]);
  text('F I L M    S O C I E T Y',1610,611,'bold 10px Georgia','#381f15');
  glow(1060,98,410,423,'#ffe5abc0','#ffb36452','#ca7f3f00');
}
function district(c,r) {
  const {rect,fade,shape,dot,glow,text}=paint(c);
  fade(0,0,1920,1080,['#060e26','#16648a','#0c344e','#061023']);
  glow(906,515,1024,670,'#fe9989a6','#02aeff50','#00345300');
  c.save(); c.translate(0,80);city(c,r,1920,630,4,true); c.restore();
  for(let a=0;a<3;a++){
    const side=a===1?-1:1;
    c.save();c.translate(a===1?1875:a===2?1495:140,0);c.scale(side,1);
    const y=54+a*40,ink=['#ff4162','#ffd58f','#5df2f0'][a];
    for(const py of [y+62,y+310]){
      rect(-170,py,252,7,'#030b18');shape([[-152,py-80],[36,py]],'#0a1224',5);
    }
    rect(-8,y-8,106,382,'#030611');rect(-3,y-3,96,372,'#421939');rect(0,y,90,366,'#0e152b');
    c.shadowColor=ink;c.shadowBlur=16;
    c.strokeStyle=ink;c.lineWidth=3;c.strokeRect(4,y+5,82,356);
    for (const [i,ch] of [...['午夜電影','通宵放映','影畫戲院'][a]].entries())text(ch,45,y+60+82*i,'bold 58px Microsoft JhengHei, sans-serif',ink,64);
    c.shadowBlur=0;
    glow(43,y+181,194,358,ink+'35',ink+'00');c.restore();
  }
  for(let k=0;k<4;k++){
    c.beginPath(); c.moveTo(0,k*28); c.quadraticCurveTo(720,215+k*36,1920,42+k*12);
    c.strokeStyle='#070b17';c.lineWidth=2;c.stroke();
  }
  // Wet quay, layered reflections and a line of sodium lamps.
  fade(0,710,1920,370,['#07192b','#103c52','#120e22','#080818']);
  for(let i=0;i<28;i++) {
    const x=r()*1920,ink=['#00cbe9','#f44163','#91e7ff','#ff9d79'][i%4];
    glow(x,727,46+r()*104,330,ink+'70',ink+'00');
    dot(x,687,2+r()*4,ink); glow(x,687,65,44,ink+'77',ink+'00');
    for(let j=0;j<50;j++)rect(x-r()*98,720+r()*330,r()*81,1.8+r()*2,ink+'27');
  }
  for(let i=0;i<500;i++)rect(r()*1920,r()*362+710,17+r()*170,1+r()*3,'#0f142875');
}
function theatre(c,r) {
  const {rect,fade,shape,glow,dot}=paint(c);
  fade(0,0,1920,1080,['#180c0f','#790e2e','#460918','#12090c']);
  for(let x=0;x<1920;){
    const wd=30+r()*80;
    fade(x,0,wd+.5,891,['#270818','#6c0920','#c3343d','#910d2a','#250419'],true);
    x+=wd;
  }
  fade(0,0,1920,907,['#14020dc2','#57061809','#1e000b77','#150208c4']);
  for(const x of [432,1488]) {
    const offset=x>900?-330:330;
    shape([[x-19,0],[x+19,0],[x+offset+300,907],[x+offset-300,907]],'#ffcf7a18');
    glow(x+offset,640,385,570,'#ffbb5966','#ffa14e00');
    glow(x,50,160,170,'#ffefbcbb','#ffe7aa00');
  }
  // Curved proscenium with two staggered rows of chasing lights.
  for(const j of [0,1]){
    const a=824+j*74,b=549+j*65;
    c.beginPath();c.ellipse(960,691,a,b,0,Math.PI,2*Math.PI);
    c.lineWidth=32;c.strokeStyle='#361412';c.stroke();
    c.lineWidth=21;c.strokeStyle='#a05924';c.stroke();
    c.lineWidth=15;c.strokeStyle='#68361a';c.stroke();
    for(let n=0;n<58;n++){
      const t=(n+j*.5)*Math.PI/58,x=960+a*Math.cos(t),y=691-b*Math.sin(t);
      glow(x,y,41,42,'#ffd580ac','#ffab4000');dot(x,y,7.4,'#fff3b9');dot(x-1,y-1,4,'#fffdec');
    }
  }
  fade(0,849,1920,231,['#1d0f16','#74263c','#180f1a']);
  for (let i=-14;i<14;i++)shape([[960+i*91,849],[959+(i+1)*91,849],[959+(i+1)*162,1080],[960+i*162,1080]],i%2?'#ffc37618':'#2a091f12');
  rect(0,849,1920,3,'#ffac52');glow(960,867,780,165,'#ffcb6966','#ffcb6900');
}
function board(c,r) {
  const {rect,fade,glow,shape,dot,text}=paint(c);
  fade(0,0,1920,1080,['#253933','#4f5744','#0d1c19']);
  glow(1184,372,862,811,'#eac88961','#040b0855');
  rect(222,79,1465,909,'#041211');
  rect(242,93,1427,883,'#876642');
  rect(249,102,1411,865,'#140d09');
  fade(256,110,1397,850,['#866347','#965f3a','#4f3221']);
  for(let k=0;k<12350;k++)rect(257+r()*1382,111+r()*833,r()*10,1+r()*4,k%2?'#24190828':'#ffc57520');
  const pins=[];
  for(let i=0;i<12;i++){
    const px=367+(i%6)*209+r()*90,py=205+Math.floor(i/6)*386+r()*127;
    pins.push([px,py]);c.save();c.translate(px,py);c.rotate((r()-.5)*.54);
    rect(-93,-10,205,255,'#150d0866');rect(-97,-17,201,253,i%3?'#d4bc8a':'#e3d4bc');
    if(i%2===0){
      fade(-84,-3,178,170,['#484638','#968a6c','#352f2b']);
      for(let j=0;j<16;j++){
        const h=r()*61;rect(-84+j*11,129-h,12,38+h,'#242320');
        for(let k=0;k<5;k++)if(r()>.5)rect(-81+j*11,134-h+k*6,4,2,'#c5ab76');
      }
      text('EXHIBIT   '+(i+1).toString().padStart(2,'0'),0,200,'bold 15px Consolas','#4b2c25');
    }else{
      text('FIELD NOTES',0,21,'bold 20px Georgia','#43291f');
      for(let j=0;j<16;j++)rect(-76,45+j*10,58+r()*88,3,'#5a4739a1');
      c.rotate(-.12);c.strokeStyle='#992e24';c.lineWidth=3;c.strokeRect(-69,135,110,30);
      text('RESTRICTED',-14,149,'bold 15px Consolas','#a13229');
    }
    c.restore();
  }
  for(let i=0;i<pins.length;i++){
    const start=pins[i],end=pins[(i+5)%pins.length];
    shape([start,end],'#a5291b',4);shape([start,end],'#ed5244',1);
    dot(start[0]+2,start[1]+5,10,'#14090888');dot(...start,9,'#9c3121');dot(start[0]-3,start[1]-3,3,'#ffb481');
  }
  c.save();c.rotate(-.18);
  for(let i=0;i<18;i++)rect(-220,76*i,2450,33,'#04100b58');
  c.restore();
  glow(1403,183,1230,930,'#f6de9444','#0715106e','#05130fb0');
}
function highlands(c,r) {
  const {rect,fade,glow,shape,dot}=paint(c);
  fade(0,0,1920,1080,['#051326','#084459','#81bdba','#132f46','#0b2336']);
  for(let j=0;j<760;j++)dot(r()*1920,r()*505,r()*1.4,'#e9fffee0');
  for(let k=0;k<2;k++)for(let i=-10;i<1930;i+=3){
    const y=212+99*k+65*Math.sin(i*.004+k*3)+59*Math.sin(i*.008+k);
    const h=126+68*r()+104*Math.cos(i*.008)**2;
    fade(i,y-h*.7,4,h,['#a4d5ff00',k?'#73ffdb30':'#a4ffc344',k?'#5ceebc00':'#78c4d100']);
  }
  glow(1229,335,763,323,'#60ffd045','#70ffca00');
  dot(458,212,38,'#e6f6ff');glow(458,212,171,171,'#d1e9ffa8','#cae5ff00');
  for(let k=0;k<3;k++) {
    for(let i=-200;i<2090;i+=170+r()*125) {
      const x=i+103,y=253+r()*212+92*k;
      const left=[x-430,726],right=[x+389,726],peak=[x,y];
      shape([left,peak,right],['#305e71','#1e4258','#112b42'][k]);
      shape([[x,y],[x+49,y+128],[x+39,y+145],[x+132,726],right],['#234758','#102d47','#0d2137'][k]);
      const l=61+r()*53, z=l*(726-y)/430;
      shape([[x-l,y+z],[x,y],[x+49,y+128],[x+14,y+68],[x+2,y+83],[x-12,y+47],[x-34,y+94],[x-38,y+52]],k>1?'#6e95a8':'#9ccbd3');
    }
  }
  fade(0,717,1920,363,['#82c9ca','#326175','#142c42','#081323']);
  for(let i=0;i<1800;i++)rect(r()*1916,721+r()*353,9+r()*94,1+r()*2,i%2?'#b7fff722':'#08192f4c');
  for(let k=0;k<2;k++)for(let i=0;i<100;i++){
    const x=k?1920-r()*672:r()*595,y=745+Math.abs(960-x)*.12;
    const h=(Math.abs(960-x)/960)**4*(230+r()*380);
    for(let j=0;j<5;j++)shape([[x,y-h+j*h*.169],[x-h*(.062+j*.022),y-h*.62+j*h*.16],[x+h*(.062+j*.022),y-h*.62+j*h*.16]],'#051725');
  }
}
function mist(c,r) {
  const {fade,dot,glow}=paint(c);
  fade(0,0,1920,1080,['#272452','#685795','#ffa47f','#de7c96','#212250']);
  for(let i=0;i<250;i++)dot(r()*1920,r()*353,r()*1.55,'#fff9ebad');
  glow(1340,484,605,605,'#ffe8ade3','#ff9d6891','#ea7b6700');dot(1340,484,176,'#fff5cf');
  for(let i=0;i<6;i++){
    c.save(); c.translate(1340,484); c.rotate(-.32);
    c.beginPath(); c.ellipse(0,0,493+i*15,97+i*8,0,Math.PI*.12,Math.PI*1.94);
    c.strokeStyle=i===0?'#fff0d090':'#ffe8dc41';c.lineWidth=i===0?5:1.7;c.stroke();c.restore();
  }
  for(let j=0;j<4;j++){
    for(let i=0;i<110;i++) {
      const x=r()*2070-76,y=484+r()*106+122*j+124*Math.sin(x*.003)**2;
      const d=50+r()*164;
      glow(x,y,d*1.65,d,'#fee5da','#ffdecf84','#efbbbb00');
      glow(x-4,y+31,d*1.82,d*1.07,['#c189a4','#9e7bb2','#7165a6','#423a73'][j],'#8c749fb3','#8e8cb000');
    }
  }
}
const paintings = {reading:wall,kowloon:district,punchline:theatre,dossier:board,north:highlands,cirrus:mist};
export function plate(name) {
  const c=sheet(1920,1080), r=rng(6252), {glow,fade}=paint(c);
  paintings[name](c,r);
  glow(955,463,1187,818,'#00000000','#09091311','#0505139e');
  fade(0,767,1920,313,['#08081300','#080813ac']);
  grain(c,r,1920,1080,12);
  return c.canvas;
}
export function walnut() {
  const c=sheet(1024,256), r=rng(112), {fade,shape}=paint(c);
  fade(0,0,1024,256,['#64361f','#9c6140','#754024','#543123']);
  for(let i=0;i<925;i++){
    const start=r()*330-150,s=r()*1180+46,a=r()*10,y=r()*280-12;
    const path=[];
    for(let j=0;j<=24;j++)path.push([start+s*j/24,y+Math.sin(j*.13+a)*a+r()*.4]);
    shape(path,r()>.45?'#19080226':'#fba77c1a',.4+r()*2);
  }
  fade(0,0,1024,256,['#090300aa','#2a0e0015','#39140000','#1e060066'],true);
  grain(c,r,1024,256,15);
  return c.canvas;
}
export function lightMap(color='#ffffff',shadow=false) {
  const c=sheet(256,256);
  paint(c).glow(128,128,128,128,color+(shadow?'c4':'ab'),color+(shadow?'80':'43'),color+'18',color+'00');
  return c.canvas;
}
