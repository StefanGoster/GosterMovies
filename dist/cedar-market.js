/* Chevron forecourt and all-night mini-mart. Units are metres, u runs
   along the windows, d points in from the street. */
(() => {
  'use strict';
  const front=31.64, middle=3.5, extension=7.2, length=3.61+extension;
  // Collision and the moving pair share one eased stroke. Account for
  // the near edge of each 48 mm stile and the walker's shoulders.
  const leafCentre=t=>.417+t*t*(3-2*t)*.829;
  const leafTrack=front-.152;
  const doorway=(x,z,t)=>Math.hypot(
    Math.max(0,Math.abs(x-leafTrack)-.0265),
    Math.max(0,Math.abs(Math.abs(z-middle)-leafCentre(t))-.395-.024)
  )>=.247;
  // One footprint for the shelving, the contact shadows and the walking path.
  const gondolas=[[2.456,3.28],[-2.26,3.62],[2.29,6.84],[-2.26,6.84]];
  // Art's four key presses. The pump ticket on the counter is a clue
  // from a different sale. These prices come from today's flyers.
  const coffee=59,cans=100,cash=200,due=coffee+cans;
  const amount=cents=>(cents/100).toFixed(2);
  function sale(t,still){
    const stroke=(a,b)=>{
      if(still)return Number(t>=(a+b)/2);
      const k=Math.max(0,Math.min(1,(t-a)/(b-a)));return k*k*(3-2*k);
    };
    const phase=t<2.72?0:t<3.37?1:t<4.02?2:t<4.67?3:t<5.18?4:5;
    return {label:['READY','COFFEE','2 CANS','TOTAL','CASH','CHANGE'][phase],
      value:amount([0,coffee,cans,due,cash,cash-due][phase]),
      drawer:stroke(4.69,5.08)-stroke(6.21,6.68),
      paper:stroke(4.89,5.94),tear:stroke(6.84,7.26)};
  }
  function allows(x,z){
    if(x<19.45 && z>8.38)return null;
    if(z<=-1.67||z>14.05||x<19.45||x>front+length)return false;
    if(x>26.52&&x<28.49&&Math.abs(Math.abs(z-middle)-3.3)<2.02)return false;
    if(x>22.48&&x<25.32&&Math.abs(z-middle)<2.88)return false;
    const u=z-middle,d=x-front;
    if(d<-.31)return true;
    if(Math.abs(u)>4.47 || (d<.32 && Math.abs(u)>.56) || d>extension+2.53)return false;
    if(u<-1.32 && u>-4.26 && d>.95 && d<2.21)return false;
    if(u< -4.13&&d<1.424)return false;
    if(gondolas.some(([a,b])=>Math.hypot(Math.max(Math.abs(u-a)-.955,0),Math.max(Math.abs(d-b)-.36,0))<.28))return false;
    return true;
  }
  function build({frame,quad,shown,own,texture,scene,THREE:T,metal,dark,cloth,blue,red,ink,chromed,teal,white,warm,curb,sign}) {
    const near=frame(front,middle,-Math.PI/2);
    const box=(u,y,d,w,h,l,m)=>near.box(u,y,-d,w,h,l,m);
    const at=(u,y,d)=>near.at(u,y,-d);
    const wall=(u,y,d,w,h,m)=>near.wall(u-w*.5,y-h*.5,u+w*.5,y+h*.5,-d,m);
    const uv=[[0,0],[1,0],[1,1],[0,1]];
    const paper='#f7edcb',navy='#142d4c';
    const tiles=shown(texture(1280,1440,(c,w,h)=>{
      let a=29415;
      const toss=()=>((a=Math.imul(a,1664525)+1013904223>>>0)/4294967296);
      c.fillStyle='#8c8470';c.fillRect(0,0,w,h);
      for(let k=0;k<20;k++)for(let j=0;j<22;j++){
        const x=k*w/20,y=j*h/22,base=((k+j)%2?199:184)+Math.floor(toss()*19);
        c.fillStyle='rgb('+base+','+(base-6)+','+(base-19)+')';c.fillRect(x,y,w/20-1.4,h/22-1.4);
        c.fillStyle='#fffcf34b';c.fillRect(x+1,y+1,w/20-2,1.3);
        if(toss()<.16){
          c.strokeStyle='#36291e38';c.lineWidth=.7+toss()*1.5;
          c.beginPath();c.moveTo(x+21,y+23);c.lineTo(x+32+37*toss(),y+toss()*58);c.stroke();
        }
      }
      for(let i=0;i<83000;i++){c.fillStyle=toss()>.42?'#35261118':'#fff9db37';c.fillRect(toss()*w,toss()*h,toss()*3,1.4);}
      const shadow=(u,d,width,depth)=>{
        c.save();
        for(const [blur,strength] of [[47,.32],[16,.42],[4,.42]]){
          c.shadowColor='rgba(19,13,11,'+strength+')';c.shadowBlur=blur;c.fillStyle='#4b4437';
          c.fillRect((.5+(u-width/2)/9.66)*w,(1-(d+depth/2)/length)*h,width*w/9.66,depth*h/length);
        }
        c.restore();
      };
      for(const [u,d] of gondolas)shadow(u,d,1.86,.65);
      shadow(-4.57,.67,.39,1.08);
      shadow(0,length-.31,9.6,.6);shadow(-2.787,1.577,2.32,.632);
      shadow(0,-.056,9.7,.18);
      for(const s of [-1,1])shadow(4.85*s,length/2,.18,length);
      // Soft cool spill, interrupted by each refrigerator mullion. Bake
      // it into the tiles so the wall stays bright on mobile as well.
      const sill=(1-(extension+2.957)/length)*h;
      for(let j=0;j<10;j++){
        const x=(j+.5)*w/10;
        const g=c.createRadialGradient(x,sill,0,x,sill,201);
        g.addColorStop(0,'#d4f7ff80');g.addColorStop(.3,'#afdfff45');g.addColorStop(1,'#81d8ff00');
        c.fillStyle=g;c.fillRect(x-201,sill,402,201);
      }
      const base=c.createLinearGradient(0,sill,0,sill+59);
      base.addColorStop(0,'#08101baf');base.addColorStop(.35,'#15192837');base.addColorStop(1,'#161b2600');
      c.fillStyle=base;c.fillRect(0,sill,w,59);
      // Wheel marks in the queue, dried mop arcs and a worn path from the mat.
      for(let j=0;j<238;j++){
        c.save();c.translate(153+toss()*658,h-165-toss()*460);c.rotate(toss()*Math.PI);
        c.strokeStyle=j%4?'#564d3f24':'#e6ecec51';c.lineWidth=.6+toss()*1.4;
        c.beginPath();c.arc(0,0,12+toss()*64,0,.16+toss()*.74);c.stroke();c.restore();
      }
      for(const d of [1.35,4.05,6.75,9.45])for(const u of [-3.382,-1.083,1.083,3.382]){
        c.save();c.translate((.5+u/9.66)*w,(1-d/length)*h);c.scale(1,.58);
        const g=c.createRadialGradient(0,0,0,0,0,218);
        g.addColorStop(0,'#fff7c952');g.addColorStop(1,'#fff5c000');c.fillStyle=g;
        c.fillRect(-218,-218,436,436);c.restore();
      }
      c.fillStyle='#414348';c.fillRect(w/2-127,h-127,254,126);
      for(let j=0;j<34;j++){c.fillStyle='#12171286';c.fillRect(w/2-124,h-j*3.6-5,248,1.2);}
      c.fillStyle='#dddace';c.textAlign='center';c.font='bold 32px Arial';c.fillText('WELCOME',w/2,h-49);
    }),.76);
    box(0,-.052,1.46+extension/2,9.977,.212,4.42+extension,curb);
    const ceramic=own(new T.MeshStandardMaterial({map:tiles.map,roughness:.61,
      color:'#c6c6c4',emissiveMap:tiles.map,emissive:'#a9ada5',envMapIntensity:.17,
      bumpMap:tiles.map,bumpScale:.0019}));
    quad([at(-4.83,.059,0),at(4.83,.059,0),at(4.83,.059,length),at(-4.83,.059,length)],uv,ceramic,false);
    box(0,1.56,3.64+extension,9.91,3.22,.154,cloth);
    box(0,3.33,1.633+extension/2,10,.55,4.19+extension,white);
    box(0,3.088,1.666+extension/2,9.96,.079,4.208+extension,metal);
    const ceiling=shown(texture(512,512,(c,w,h)=>{
      c.fillStyle='#a9a99f';c.fillRect(0,0,w,h);
      for(let j=0;j<4;j++)for(let i=0;i<4;i++){
        c.fillStyle=['#e4e1d7','#dad9d1','#e1e1da'][(i*5+j*3+j*i)%3];c.fillRect(i*128+1,j*128+1,125,125);
      }
      for(let k=1;k<12288;k++){c.fillStyle='#6c5d463d';c.fillRect(k*17.25%512,k*k*17.003%512,1.15,1.76);}
    }),.74);
    for(let i=0;i<4;i++)for(let j=0;j<4;j++){
      const x=-4.8+2.4*i,d=j*length/4;
      quad([at(x+2.4,3.042,d),at(x,3.042,d),at(x,3.042,d+length/4),at(x+2.4,3.042,d+length/4)],uv,ceiling,false);
    }
    box(0,3.19,-.448,10.08,.55,.134,blue);box(0,2.937,-.518,10.02,.053,.052,red);
    wall(0,3.24,-.529,3.26,.418,sign('FOOD MART','#ffedd5',640,96));
    const glass=own(new T.MeshStandardMaterial({color:0x789aa5,roughness:.11,opacity:.17,transparent:true,depthWrite:false,side:T.DoubleSide}));
    const bulbs=own(new T.MeshBasicMaterial({color:'#fffde5'}));
    for(const s of [-1,1]){
      box(s*4.88,1.48,1.776+extension/2,.187,3.13,3.68+extension,cloth);
      box(s*2.862,.282,0,4.018,.506,.174,blue);
      box(s*2.862,2.662,0,4.018,.71,.178,white);
      wall(s*2.862,1.399,-.01,4.006,1.846,glass);
      for(const a of [.855,2.18,3.49,4.832])box(s*a,1.45,-.023,.086,2.9,.126,metal);
      for(const z of [1.35,4.05,6.75,9.45])for (const a of [1.083,3.382]){
        box(a*s,3.018,z,1.58,.095,.462,metal);
        for(const t of [-.118,0,.118])box(a*s,2.953,z+t,1.431,.04,.083,bulbs);
      }
      for(const n of [.528,2.299])box(s*2.867,n,-.06,4.03,.074,.103,metal);
    }
    box(0,2.608,0,1.676,.676,.181,cloth);
    // The service wall seen beyond the pumps. The exterior is painted
    // concrete block. Keep its colour separate from the lit inside wall.
    const masonry=own(new T.MeshStandardMaterial({roughness:.86,map:texture(768,640,(c,w,h)=>{
      let state=939;
      const rnd=()=>((state=Math.imul(1664525,state)+1013904223>>>0)/4294967296);
      c.fillStyle='#625c59';c.fillRect(0,0,w,h);
      for(let j=0;j<15;j++)for(let i=-1;i<10;i++){
        const x=i*85.3+(j%2)*42.65, y=j*42.7;
        const a=164+Math.floor(rnd()*12);
        c.fillStyle='rgb('+a+','+(a-3)+','+(a-12)+')';
        c.fillRect(x+.85,y+1.35,84.1,41.4);
        c.fillStyle='#f9f6ef77';c.fillRect(x+1,y+1,83.1,1.2);
      }
      const stain=c.createLinearGradient(0,0,0,h);
      stain.addColorStop(0,'#160d08af');stain.addColorStop(.21,'#150a0600');
      stain.addColorStop(.77,'#12060611');stain.addColorStop(1,'#20130cbe');
      c.fillStyle=stain;c.fillRect(0,0,w,h);
      for(let j=0;j<270;j++){
        c.fillStyle='#3d2a1910';c.fillRect(rnd()*w,0,rnd()*5,24+Math.pow(rnd(),3)*h);
      }
      for(let i=0;i<23000;i++){
        c.fillStyle=rnd()<.56?'#2116102b':'#f8f8f022';
        c.fillRect(rnd()*w,rnd()*h,1+rnd()*2,1.85);
      }
    })}));
    for(const s of [-1,1]){
      const edge=s*4.982;
      for(let j=0;j<3;j++){
        const start=-.071+(j+(s<0?1:0))*3.66, end=start+3.66*s;
        quad([at(edge,.018,start),at(edge,.018,end),at(edge,3.081,end),at(edge,3.081,start)],uv,masonry);
      }
      box(s*4.774,.476,5.35,.032,.83,10.7,blue);
      box(s*4.746,.14,5.35,.038,.165,10.7,dark);
      box(s*4.752,.902,5.35,.042,.051,10.7,metal);
      box(s*4.761,2.62,5.35,.045,.35,10.7,blue);
      box(s*4.733,2.425,5.35,.038,.035,10.7,red);
      box(s*4.993,.14,1.816+extension/2,.062,.267,3.845+extension,blue);
      box(s*4.994,2.95,1.64+extension/2,.095,.116,4.22+extension,red);
      box(s*5.003,3.211,1.642+extension/2,.071,.407,4.196+extension,blue);
      box(s*4.996,3.562,1.642+extension/2,.089,.104,4.19+extension,metal);
      for(const d of [-.074,3.65+extension])box(s*5.006,1.532,d,.093,3.054,.082,metal);
      box(s*5.066,1.553,3.256+extension,.096,3.118,.116,metal);
      for(const y of [.32,1.47,2.83])box(s*5.062,y,3.256+extension,.141,.052,.139,dark);
      box(s*5.004,2.041,1.351,.101,.771,1.214,dark);
      for(let j=0;j<10;j++)box(s*5.084,1.723+j*.071,1.351,.086,.033,1.121,metal);
      box(s*5.063,1.317,2.553,.172,.592,.483,metal);
      box(s*5.155,1.319,2.553,.024,.52,.424,dark);
      box(s*5.178,1.319,2.553,.028,.49,.405,metal);
      box(s*5.023,1.472,2.523,.051,2.937,.044,metal);
      for(const y of [.42,1.84,2.6])box(s*5.03,y,2.523,.066,.04,.088,dark);
    }
    // Sliding pair under a motion sensor.
    const doors=[];
    for(const s of [-1,1]){
      const leaf=new T.Group();
      const unit=own(new T.BoxGeometry(1,1,1));
      const add=(w,h,d,u,y,m)=>{
        const part=new T.Mesh(unit,m);part.scale.set(w,h,d);part.position.set(0,y,u);leaf.add(part);
      };
      add(.015,2.118,.77,0,1.15,glass);
      for(const u of [-.395,.395])add(.053,2.175,.048,u,1.159,metal);
      for(const y of [.152,1.043,2.201])add(.053,y===.152?.154:.064,.784,0,y,metal);
      leaf.position.set(leafTrack,0,middle+s*leafCentre(0));scene.add(leaf);doors.push(leaf);
    }
    box(0,2.28,-.144,1.847,.12,.171,metal);
    box(0,2.241,-.235,.194,.079,.044,ink);
    wall(0,2.584,-.133,1.33,.266,sign('OPEN 24 HOURS','#222d44',512,92));
    const label=(w,h,draw)=>shown(texture(w,h,c=>{
      const r=(x,y,dx,dy,c0)=>{c.fillStyle=c0;c.fillRect(x,y,dx,dy)};
      const t=(text,x,y,width,size,color=paper,font='Arial')=>{
        c.font='900 '+size+'px '+font;c.fillStyle=color;c.textBaseline='middle';c.textAlign='center';c.fillText(text,x,y,width);
      };
      draw(r,t,c);
      for(let j=0;j<2000;j++)r(j*173.7%w,j*j*7.59%h,j%4,2,'#28140010');
    }),.85);
    // The stock and door seals share a sheet. UV bands continue over
    // shoulders and necks, so each front row has depth even from an angle.
    let seed=23171;
    const rnd=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
    const tau=Math.PI*2;
    const crop=(x,y,w,h,W,H)=>uv.map(([a,b])=>[(x+w*a)/W,1-(y+h*(1-b))/H]);
    const face=(x,y,z,w,h,mat,coords=uv)=>
      quad([at(x-w/2,y-h/2,z),at(x+w/2,y-h/2,z),at(x+w/2,y+h/2,z),at(x-w/2,y+h/2,z)],coords,mat,false);
    function blend(c,x,y,w,h,colors,vertical=false){
      const g=c.createLinearGradient(x,y,x+(vertical?0:w),y+(vertical?h:0));
      colors.forEach((s,j)=>g.addColorStop(j/(colors.length-1),s));
      c.fillStyle=g;c.fillRect(x,y,w,h);
    }
    function spot(c,x,y,r,s){
      c.fillStyle=s;c.beginPath();c.arc(x,y,r,0,tau);c.fill();
    }
    const drinks=[
      ['Coca-Cola','CLASSIC','#a01414','#ed3025'],['Diet Coke','COLA','#b6c3ca','#eff1eb'],
      ['PEPSI','COLA','#08275f','#155dac'],['Sprite','LEMON LIME','#0f553a','#459742'],
      ['A&W','ROOT BEER','#351b16','#892f0e'],['BRISK','ICED TEA','#4b1c0f','#c78c2b'],
      ['Gatorade','FRUIT PUNCH','#721739','#c93145'],['Sunkist','ORANGE SODA','#bf4e09','#fb9522'],
      ['Arrowhead','SPRING WATER','#6c9cbb','#d5e6ed'],['Aquafina','PURE WATER','#567884','#c6e7eb'],
      ['2% MILK','CEDAR DAIRY','#dfebe7','#17557e'],['Choco','LOW FAT MILK','#915235','#4c2422'],
      ['SUNRISE','ORANGE JUICE','#e97c09','#f9b833'],['Orchard','APPLE JUICE','#9e3c0a','#ffb338'],
      ['VOLT','SPORT DRINK','#132865','#3450b9'],['JAVA','ICED MOCHA','#452413','#a06b49']
    ];
    const stock=label(1536,1536,(r,t,c)=>{
      drinks.forEach(([name,kind,base,bright],k)=>{
        c.save();c.translate(k%4*384,Math.floor(k/4)*384);
        c.beginPath();c.rect(0,0,384,384);c.clip();
        const can=k<5||k===14,water=k===8||k===9,milk=k===10||k===11;
        const hue=k===1?'#981c28':paper;
        const mid=can?185:239;
        r(0,0,384,384,base);
        if(!can){
          for(let n=0;n<4;n++){
            r(0,122+n*12,384,4,'#eefaff7b');r(0,119+n*12,384,4,'#182c4050');
          }
          r(0,164,384,167,bright);
          r(0,164,384,4,'#f1e5c2');r(0,328,384,4,'#f1e5c2');
          r(0,0,384,47,water?'#1b69b2':milk?'#175da2':'#dedad2');
          for(let x=0;x<384;x+=7)r(x,3,3,37,'#1320334b');
          r(0,46,384,6,'#081723be');r(0,53,384,4,'#e8edf4');
        }
        if(can){
          for(const y of [0,362]){
            r(0,y,384,22,'#96a5b1');r(0,y+4,384,4,'#ecf2ed');r(0,y+10,384,3,'#464e52');
          }
          for(let j=0;j<43;j++)spot(c,rnd()*371,24+rnd()*310,rnd()*12+2,'#fafac120');
          c.fillStyle=bright;c.beginPath();c.moveTo(-2,59);
          c.bezierCurveTo(122,251,237,-15,391,116);c.lineTo(390,212);c.bezierCurveTo(215,131,137,351,-2,253);c.fill();
          c.strokeStyle=paper;c.lineWidth=12;c.stroke();
          if(k===2){
            spot(c,192,112,68,paper);spot(c,192,112,61,'#104888');
            c.fillStyle='#e53232';c.beginPath();c.arc(192,112,61,Math.PI,2*Math.PI);c.fill();
            c.strokeStyle=paper;c.lineWidth=22;
            c.beginPath();c.moveTo(133,122);c.bezierCurveTo(187,137,199,90,251,102);c.stroke();
          }else if(k>2){spot(c,192,mid,97,'#132739');spot(c,192,mid,90,bright);}
          t('12 FL OZ  •  355 mL',192,328,179,18,k===1?navy:paper);
          if(k!==2)t('REFRIGERATE AFTER OPENING',192,54,214,13,k===1?navy:paper);
        }else if(water){
          c.fillStyle='#194568';c.beginPath();c.moveTo(0,232);
          for(let n=0;n<=24;n++)c.lineTo(n*16,189+rnd()*42);c.lineTo(384,328);c.lineTo(0,328);c.fill();
          for(let n=0;n<6;n++)r(0,300+n*5,384,1,'#bee1e8');
        }else{
          spot(c,192,237,63,'#eed6a3');
          spot(c,192,237,55,k===13?'#9a2516':k===12?'#f7931e':base);
          if(k===12||k===13)spot(c,214,183,16,'#366c31');
        }
        c.save();c.translate(192,mid+(k===2?32:0));c.rotate(can?-.159:-.069);
        const font=k%3===0||k===1?'Georgia':'Arial',size=can?87:51;
        c.transform(1,0,-.14,1,0,0);
        t(name,3,3,can?261:243,size,'#1c1919',font);t(name,0,0,can?261:243,size,hue,font);
        c.restore();
        r(60,mid+(can?61:38),264,28,k===1?base:'#172134ac');
        t(kind,192,mid+(can?77:52),206,19,k===1?navy:paper);
        for(let n=0;n<16;n++)r(13+n*2,246,1,46+rnd()*6,'#151e24');
        for(let n=0;n<12;n++)r(339,191+n*8,16+rnd()*27,2,'#fffddd8c');
        for(let n=0;n<120;n++)spot(c,rnd()*384,rnd()*384,rnd()*2+.5,'#d9faff31');
        blend(c,0,0,384,384,['#05121bd9','#10162152','#d8f0ff31','#fffeff2d','#ffffec07','#18202022','#07091647','#c8ebff28','#05121bdb']);
        blend(c,0,0,384,384,['#392f421f','#fffef518','#06233104','#080d200e','#0b071535','#060917a6'],true);
        r(83,4,9,367,'#e4fbff47');r(299,4,3,372,'#e6f5ff48');
        c.restore();
      });
    });
    stock.side=T.DoubleSide;
    const rails=label(1024,512,(r,t,c)=>{
      blend(c,0,0,1024,128,['#d3dee2','#6a7681','#272d36','#454f57','#171b21'],true);
      for(let n=0;n<46;n++)r(n*23,18,3,11,'#2e343c');
      ['99¢','89¢','$1.29','$1.49'].forEach((s,j)=>{
        const x=10+254*j;
        r(x,137,236,105,j%2?paper:'#ffd24d');
        t('FOOD MART',x+71,163,114,14,navy);
        t(s,x+147,201,137,64,'#731619');
        for(let n=0;n<21;n++)r(x+8+n*3,181,1+rnd()*2,39,navy);
      });
      // Cooler headers use a dedicated full-width strip below.
      blend(c,0,362,1024,146,['#606972','#3c454c','#151d26'],true);
      for(let i=0;i<7;i++)for(let k=0;k<4;k++)r(k*256+4,368+i*20,248,12,'#071018');
    });
    // Same SKU and unit on every facing, even at the split shelf runs.
    const tags=label(1024,400,(r,t,c)=>{
      const prices=['79¢','79¢','79¢','79¢','79¢','99¢','99¢','99¢',
        '89¢','89¢','$1.29','$1.49','$1.29','$1.29','99¢','$1.69'];
      drinks.forEach(([name],k)=>{
        const x=k%4*256,y=(k>>2)*100;
        const size=k<5||k===14?'12 OZ':k===10||k===11?'1 QT':k===15?'9.5 OZ':'20 OZ';
        r(x,y,256,100,'#525557');r(x+3,y+3,250,94,k<5?'#f5d46c':paper);
        t(name.toUpperCase()+'  /  '+size,x+128,y+22,220,22,navy);
        r(x+12,y+36,232,2,navy);
        for(let n=0;n<21;n++)r(x+13+n*3.7,y+46,1.25+(n*7+k)%3*.9,41,navy);
        t(prices[k],x+166,y+66,136,53,'#7b1723');
      });
    });
    const cabinet=label(512,512,(r,t,c)=>{
      blend(c,0,0,512,512,['#4f6971','#112337','#151e25','#0e1a25','#0b1221','#2f474c']);
      for(let i=0;i<21;i++)for(let k=0;k<23;k++)r(12+i*24,8+k*22,7,3,'#0108148a');
      for(let j=0;j<5;j++){
        const y=14+j*99;blend(c,0,y,512,93,['#02040b8b','#aadef018','#b5f0ff08','#000618d2'],true);
      }
    });
    const mist=shown(texture(512,1024,(c,w,h)=>{
      blend(c,0,0,w,h,['#a8e5ff66','#97cce530','#82c7dc08','#aeccd915','#edfffe15','#bfdbe938','#82b5c95d']);
      blend(c,0,0,w,h,['#e1f7fc44','#edffff00','#95cdff03','#c7ecff00','#9cd3e969'],true);
      for(let j=0;j<2900;j++){
        const x=rnd()*w,y=rnd()*h,rad=.44+Math.pow(rnd(),5)*3;
        if(Math.abs(x-265)<174&&y<878&&rnd()<.86)continue;
        spot(c,x,y,rad,'#0b2b4d5c');spot(c,x-rad*.25,y+rad*.25,rad*.7,'#c9edf75b');
        spot(c,x-rad*.27,y-rad*.5,rad*.27,'#fffefbe5');
        if(rad>3.12){c.fillStyle='#c3ddf526';c.fillRect(x,y-7-rnd()*38,1.8,34)}
      }
      c.fillStyle='#dae9f80f';c.beginPath();c.moveTo(306,0);c.lineTo(475,0);c.lineTo(124,1024);c.lineTo(-51,1024);c.fill();
    }),.92,{transparent:true,depthWrite:false,opacity:.81});
    const black=own(new T.MeshBasicMaterial({color:'#11161b'}));
    const types=[[0,0,1,2,3,4],[2,4,5,7,14,6],[10,11,15,10,11,15],[8,9,8,9,8,8],[12,13,7,6,12,13]];
    function star(c,x,y,size,color){
      c.save();c.translate(x,y);c.scale(size,size);c.lineJoin='round';c.lineCap='round';c.strokeStyle=color;c.lineWidth=.118;
      c.beginPath();c.moveTo(-.6,.84);c.lineTo(.12,-1);c.lineTo(.67,.68);c.lineTo(-1,-.33);c.lineTo(1,-.4);c.lineTo(-.76,.95);c.stroke();
      c.restore();
    }
    const titles=label(1024,480,(r,t,c)=>{
      ['SOFT DRINKS','TEA  &  SODA','FRESH DAIRY','SPRING WATER','FRUIT JUICE'].forEach((title,j)=>{
        const y=96*j;
        blend(c,0,y,1024,96,['#0b284f','#205e95','#133a5e'],true);
        r(0,y+3,1024,2,'#ccedff55');r(0,y+87,1024,6,'#df3b30');
        t(title,512,y+46,859,60,'#101d3b');t(title,512,y+43,859,60);
        if(j===0)star(c,923,45,33,'#ffd964');
        for(const x of [14,1010])spot(c,x,y+45,4,'#819dbb');
      });
    });
    const shelfHeights=[.264,.609,.954,1.299,1.644];
    // One draw for the small contact patches, including the stock placed
    // on the laminate sales counter. Keep the cooler light on its own shelf.
    const patch=shown(texture(96,96,(c,w,h)=>{
      const g=c.createRadialGradient(48,48,0,48,48,48);
      g.addColorStop(0,'#0e1013df');g.addColorStop(.51,'#100f14af');g.addColorStop(.71,'#10121d41');g.addColorStop(1,'#07121b00');
      c.fillStyle=g;c.fillRect(0,0,w,h);
    }),1,{transparent:true,depthWrite:false});
    const top=(u,y,d,w,l,m,coords=uv)=>quad([
      at(u-w/2,y,d-l/2),at(u+w/2,y,d-l/2),at(u+w/2,y,d+l/2),at(u-w/2,y,d+l/2)
    ],coords,m,false);
    const shelf=shown(texture(384,96,(c,w,h)=>{
      blend(c,0,0,w,h,['#c1e7ee','#8797aa','#646b77','#8da8be','#c7e7f1']);
      blend(c,0,0,w,h,['#2c385288','#61788710','#14233054','#11111cb1'],true);
      for(let j=0;j<3;j++)for(let k=0;k<36;k++){
        c.fillStyle='#101e263d';c.fillRect(6+10.5*k,14+31*j,5,2);
      }
    }),.84);
    const canFoil=own(new T.MeshStandardMaterial({map:stock.map,roughness:.34,metalness:.21,
      emissiveMap:stock.map,emissive:'#969690',side:T.DoubleSide}));
    function drink(x,y,d,R,H,k,back,full=false){
      const can=k<5||k===14;
      const parts=full?12:back?3:6;
      top(x,y+.001,d,3.15*R,3.12*R,patch);
      const rings=back?(can?[[0,1],[1,.93]]:[[0,1],[.74,1],[.875,.41],[1,.41]]):can?[[0,.84],[.074,1],[.894,1],[.957,.86],[1,.895]]:
        [[0,.87],[.055,1],[.63,1],[.798,.88],[.87,.409],[1,.41]];
      const point=(a,v,radius)=>at(x+R*radius*Math.sin(a),y+v*H,d-R*radius*Math.cos(a));
      const turn=(rnd()-.5)*.15;
      // Keep both arcs closed at oblique angles through the doors.
      // Use fewer slices on the obscured side of the chiller stock.
      const rear=full?parts:back?3:4;
      for(let j=0;j<parts+rear;j++){
        const u=j<parts?j:j-parts,n=j<parts?parts:rear;
        const a=(u/n+(j<parts?-.5:.5))*Math.PI,b=a+Math.PI/n;
        const st=(u,v)=>[(k%4+.012+.976*Math.min(1,Math.max(0,u+turn)))/4,(3-Math.floor(k/4)+.008+.984*v)/4];
        for(let i=1;i<rings.length;i++){
          const [v,p]=rings[i-1],[w,q]=rings[i];
          quad([point(a,v,p),point(b,v,p),point(b,w,q),point(a,w,q)],
            [st(u/n,v),st((u+1)/n,v),st((u+1)/n,w),st(u/n,w)],full?canFoil:stock,false);
        }
        {
          const radius=can?(back?.93:.895):.41;
          if(full){
            const inset=(t,r,lift)=>at(x+R*r*Math.sin(t),y+H+lift,d-R*r*Math.cos(t));
            quad([point(a,1,radius),point(b,1,radius),inset(b,.823,.0018),inset(a,.823,.0018)],uv,chromed,false);
            quad([inset(a,.823,.0018),inset(b,.823,.0018),inset(b,.79,-.002),inset(a,.79,-.002)],uv,metal,false);
            quad([inset(a,.79,-.002),inset(b,.79,-.002),at(x,y+H-.002,d),at(x,y+H-.002,d)],uv,chromed,false);
          }else quad([point(a,1,radius),point(b,1,radius),at(x,y+H,d),at(x,y+H,d)],uv,can?chromed:k===8||k===10||k===11?blue:cloth,false);
        }
      }
      if(full){
        box(x,y+H-.0009,d-.008,.012,.002,.027,metal);
        box(x,y+H+.0004,d-.013,.006,.001,.008,dark);
        box(x,y+H+.0006,d+.002,.004,.001,.004,chromed);
      }
    }
    for(let j=0;j<5;j++){
      const x=-3.808+j*1.904;
      box(x,1.115,extension+3.52,1.897,2.18,.072,dark);
      face(x,1.112,extension+3.468,1.869,1.912,cabinet);
      face(x,.149,extension+2.957,1.89,.16,rails,crop(0,364,1023,145,1024,512));
      box(x,.149,extension+3.214,1.894,.166,.49,black);
      box(x,2.091,extension+3.222,1.899,.208,.515,black);
      face(x,2.085,extension+2.958,1.842,.162,titles,crop(1,96*j+1,1022,94,1024,480));
      for(const s of [-1,1]){
        const center=x+s*.464;
        box(x+s*.924,1.137,extension+3.218,.04,1.971,.512,black);
        box(x+s*.88,1.125,extension+3.013,.021,1.79,.034,bulbs);
        box(x+s*.018,1.121,extension+2.975,.037,1.816,.048,metal);
        face(center,1.116,extension+2.941,.882,1.791,mist);
        const handle=x+s*.081;
        for(const y of [.787,1.531])box(handle,y,extension+2.903,.057,.073,.11,metal);
        box(handle,1.159,extension+2.848,.049,.786,.036,ink);
        box(handle+s*.019,1.159,extension+2.828,.007,.779,.007,chromed);
        for(const y of [.386,1.815])box(x+s*.915,y,extension+2.937,.053,.128,.046,chromed);
      }
      for(let row=0;row<5;row++){
        const y=shelfHeights[row];
        box(x,y-.021,extension+3.254,1.823,.04,.422,metal);
        top(x,y-.00045,extension+3.254,1.817,.415,shelf);
        face(x,y-.02,extension+3.037,1.822,.045,rails,crop(0,0,1024,128,1024,512));
        for(const s of [-1,1]){
          const center=x+s*.463;
          const k=types[j][(row+(s>0?2:0))%6];
          const can=k<5||k===14,n=can?7:6,step=.805/n;
          const variation=.984+.028*rnd();
          const last=row%2?types[j][(row+3)%6]:k,split=last===k?n:n-2;
          for(let col=0;col<n;col++){
            const u=center+(col-(n-1)/2)*step+(rnd()-.5)*.006;
            const kind=col>=split?last:k;
            // A substitution is an actual different product, not just
            // another label painted onto the previous bottle or can.
            const soda=kind<5||kind===14, dairy=kind===10||kind===11;
            const R=soda?.034:dairy?.049:kind===15?.038:.042;
            const H=(soda?.125:dairy?.266:kind===15?.181:.237)*variation;
            const sold=rnd()<(row===0?.26:.143);
            if(!sold||rnd()>.56)drink(u,y,extension+(sold?3.326:3.146+rnd()*.058),R,H*(.981+rnd()*.028),kind,false);
            if(!sold&&col%2===0)drink(u,y,extension+3.37,R,H,kind,true);
          }
          for(const [kind,start,end] of [[k,0,split],[last,split,n]]){
            const nudge=(rnd()-.5)*.013;
            if(start===end)continue;
            const u=center+((start+end-n)*.5)*step+nudge;
            face(u,y-.024,extension+3.029,.164,.064,tags,crop(256*(kind%4)+1,100*(kind>>2)+1,254,98,1024,400));
          }
        }
      }
    }
    const directions=label(1600,138,(r,t)=>{
      r(0,0,1600,138,'#143777');r(0,129,1600,9,'#cb3537');t('SOFT DRINKS    /    DAIRY    /    WATER    /    JUICE',800,65,1492,71);
    });
    wall(0,2.566,extension+3.486,9.504,.72,directions);
    // Stock faces sit on separate shelves. Gaps reveal the products behind.
    const snacks=label(1536,864,(r,t,c)=>{
      const palette=['#b4291e','#efae19','#c93a1b','#44316c','#155092','#ee7025','#154997','#db253b'];
      for(let k=0;k<8;k++){
        c.save();c.translate(k%4*384,Math.floor(k/4)*432);c.beginPath();c.rect(0,0,384,432);c.clip();
        r(0,0,384,432,palette[k]);
        for(let j=0;j<22;j++){
          const angle=j*tau/22;
          c.fillStyle='#fff0af1e';c.beginPath();c.moveTo(196,165);
          for(const v of [angle,angle+.124])c.lineTo(196+370*Math.cos(v),165+370*Math.sin(v));
          c.fill();
        }
        for(let j=0;j<17;j++){
          const x=111+rnd()*160,y=258+rnd()*69;
          c.save();c.translate(x,y);c.rotate(rnd()*Math.PI);
          c.scale(k<6?1:.62,k===6?.75:.58);
          spot(c,0,4,41,'#652e16');
          spot(c,0,0,40,k===6?'#ac7448':k===7?['#4f9c4c','#f0db52','#2766a9'][j%3]:'#eb9b33');
          spot(c,-4,-5,35,k===6?'#bc8c55':k===7?'#fffae034':'#f9c754');
          for(let n=0;n<16;n++)spot(c,rnd()*48-23,rnd()*37-18,k===6?4:1.9,'#52290f83');
          c.restore();
        }
        if(k===2){
          c.beginPath();c.moveTo(49,64);c.lineTo(314,81);c.lineTo(122,225);c.closePath();
          c.lineWidth=11;c.strokeStyle='#efc227';c.stroke();c.fillStyle='#17121d';c.fill();
        }else spot(c,192,150,95,k===1?'#ba2218':'#1d3050');
        c.save();c.translate(192,145);c.rotate(-.103);
        const name=['Fritos','Lay’s','Doritos','Funyuns','SunChips','Cheetos','Chips Ahoy!','Skittles'][k];
        t(name,5,5,311,84,'#231f25','Georgia');t(name,0,0,307,82,paper,'Georgia');c.restore();
        t('99¢',328,63,74,31,'#fff2ab');
        t(['CORN CHIPS','CLASSIC','NACHO CHEESE','ONION','ORIGINAL','CRUNCHY','COOKIES','ORIGINAL'][k],192,213,238,23,paper);
        t('NET WT 3 OZ  •  85 g',192,386,208,18);
        for(let j=0;j<28;j++)r(j*14,24,rnd()*7,362,j%3?'#13111812':'#ffffff1c');
        for(const y of [5,411]){
          r(0,y,384,16,'#2b0c0a66');
          for(let j=0;j<64;j++)r(j*6,y,2,16,'#f5f1e25c');
        }
        blend(c,0,0,384,432,['#181512a3','#fff5ee19','#ffffff07','#0b071400','#fffcfa14','#0b0714b1']);
        blend(c,0,0,384,432,['#00033145','#fff8e925','#05001007','#13201d18','#0a0a18a1'],true);
        c.restore();
      }
    });
    snacks.side=T.DoubleSide;
    const bagBack=label(384,432,(r,t,c)=>{
      r(0,0,384,432,'#cfbd96');
      r(14,48,151,282,'#eee8cf');r(24,86,131,8,navy);
      t('Nutrition Facts',89,68,131,22,navy);
      ['Serving size  1 oz','Calories      150','Total Fat      8g','Sodium      160mg','Carbohydrate  16g','Protein        2g'].forEach((v,i)=>{
        t(v,89,111+i*32,126,14,navy,'Courier New');
        r(24,124+i*32,131,i===1?6:1,navy);
      });
      t('FRESH',292,70,127,32,'#733322','Georgia');
      t('BEST BY NOV 18 99',292,97,134,12,navy);
      for(let j=0;j<20;j++)r(232,125+j*7,95+(j*31%41),3,navy);
      r(222,281,147,98,paper);
      for(let j=0;j<31;j++)r(230+j*4.2,289,1+(j*13%7)*.42,58,navy);
      t('0  91023  10405  2',295,359,136,12,navy,'Courier New');
      for(let j=0;j<22;j++)r(j*18,12,8+(j*37%9),408,j%3?'#24130b17':'#fffffe15');
      blend(c,168,0,46,432,['#4a372f50','#2c221ab4','#eee9c7','#927d68','#f4e7b7','#ad9a76']);
      for(const y of [4,409])for(let j=0;j<96;j++)r(j*4,y,2,19,'#2019116b');
      blend(c,0,0,384,432,['#280f04a6','#0000000f','#ffefd405','#ffe9c116','#301d128e']);
    });
    bagBack.side=T.DoubleSide;
    const foil=own(new T.MeshStandardMaterial({map:snacks.map,emissiveMap:snacks.map,
      emissive:'#98968f',roughness:.405,metalness:.13,side:T.DoubleSide}));
    function bag(x,y,d,h,w,k,s,close=false){
      top(x,y+.0006,d,1.35*w,.14,patch);
      const skew=(rnd()-.5)*(close?.033:.016),tilt=(rnd()-.54)*(close?.061:.035);
      // Both sheets close on a serrated heat seal. The gussets widen
      // towards the base, pinching the artwork down to a 1 mm foil edge.
      const n=close?16:6,rows=close?[0,.036,.054,.12,.24,.38,.58,.74,.86,.921,.956,.972,1]:
        [0,.048,.18,.55,.84,.946,1];
      const point=(i,j,side)=>{
        const v=rows[j],a=2*i/n-1,fold=Math.abs(a);
        const crimp=Math.min(1,Math.max(0,(v-.044)*7.5),Math.max(0,(.956-v)*6.4));
        const fill=Math.sqrt(crimp*(1-.98*fold**3))*(1.11-.32*v);
        const wrinkle=Math.sin(i*1.831+v*(9.1+k)+k)*Math.cos(12*v-4*a)*.006;
        const depth=.00055+fill*(.053+wrinkle);
        const u=x-s*a*w*(.539-.082*crimp)+v*skew;
        const lean=h*v+.006*a*v*Math.sin(k+2)+(v===1&&i%2?-.002:0);
        return at(u,y+lean,d+s*(depth*side+tilt*v+.008*Math.sin(k+a*2)*v));
      };
      const uvAt=(i,j)=>[(k%4+.02+.96*i/n)/4,(1-Math.floor(k/4)+.007+.986*rows[j])/2];
      for(let j=0;j<rows.length-1;j++)for(let i=0;i<n;i++){
        const loop=[[i,j],[i+1,j],[i+1,j+1],[i,j+1]];
        quad(loop.map(([a,b])=>point(a,b,1)),loop.map(([a,b])=>uvAt(a,b)),close?foil:snacks,false);
        loop.reverse();
        quad(loop.map(([a,b])=>point(a,b,-1)),loop.map(([a,b])=>[1-a/n,rows[b]]),bagBack,false);
      }
      for(const i of [0,n])for(let j=0;j<rows.length-1;j++){
        quad([point(i,j,-1),point(i,j,1),point(i,j+1,1),point(i,j+1,-1)],
          [uvAt(i,j),uvAt(i===0?1:n-1,j),uvAt(i===0?1:n-1,j+1),uvAt(i,j+1)],snacks,false);
      }
    }
    function edge(x,y,d,w,h,m,coords=uv){
      quad([at(x,y-h/2,d+w/2),at(x,y-h/2,d-w/2),at(x,y+h/2,d-w/2),at(x,y+h/2,d+w/2)],coords,m,false);
    }
    for(let j=0;j<4;j++){
      const y=.246+.316*j;
      box(2.456,y,gondolas[0][1],1.881,.047,.687,cloth);
      for(const s of [-1,1]){
        const lip=(x,y,w,h,coords,z)=>quad(
          [[-1,-1],[1,-1],[1,1],[-1,1]].map(([a,b])=>at(x-s*a*w*.5,y+b*h*.5,gondolas[0][1]+s*z)),coords,rails,false);
        lip(2.456,y,1.864,.047,crop(0,0,1024,128,1024,512),.347);
        for(let k=0;k<9;k++){
          const x=1.666+k*.194;
          const id=(j*3+Math.floor(k/2)+(s>0?3:0))%8;
          if(k%2===0)lip(x,y,.132,.054,crop(12+254*(id%4),139,231,100,1024,512),.351);
          if((j+k*5)%17===10)continue;
          if(rnd()>.23)bag(x,y+.024,gondolas[0][1]+s*.057,.221+rnd()*.05,.16,id,s);
          if(k===0||rnd()>.14)bag(x,y+.024,gondolas[0][1]+s*(.211+rnd()*.027),.232+rnd()*.048,.163+rnd()*.014,id,s);
        }
      }
    }
    for(const s of [-1,1])box(2.456+s*.924,.747,gondolas[0][1],.045,1.39,.684,metal);
    const promo=label(448,640,(r,t,c)=>{
      r(0,0,448,640,'#d9c7a1');r(11,10,426,620,'#233550');r(16,15,416,610,'#943526');
      t('FOOD MART',224,77,346,54,'#ffd674');
      r(16,123,416,386,paper);t('TWO BAGS',224,192,371,73,navy);
      t('$1.49',224,333,380,165,'#992113','Georgia');
      t('ANY FLAVOR   •   3 OZ',224,462,371,34,navy);
      t('OCTOBER SPECIAL',224,570,381,41);
    });
    edge(1.505,.925,gondolas[0][1],.571,.804,promo);
    for(const y of [.161,.213,1.417])box(1.504,y,gondolas[0][1],.021,.036,.672,chromed);
    const rear=(x,y,z,w,h,m,coords=uv)=>quad([at(x+w/2,y-h/2,z),at(x-w/2,y-h/2,z),at(x-w/2,y+h/2,z),at(x+w/2,y+h/2,z)],coords,m,false);
    // Three low, double-sided runs keep the sight line to the cold wall.
    // One atlas serves the outer cartons, their folds and the aisle markers.
    const grocery=label(1536,1536,(r,t,c)=>{
      const brands=['OATS','HONEY','WHEAT','BRAN','FIRS','ORCAS','CIDER','MOCHA','FUSE','H4','WAX','WIPES'];
      const lines=['OLD FASHIONED','TOASTED CORN','SHREDDED','RAISIN','DARK ROAST','TEA  •  24 BAGS','SPICED APPLE','HOT CHOCOLATE','BLADE TYPE','HEADLIGHT','CARNAUBA','DASH CARE'];
      const palette=['#994226','#db9b27','#2c6381','#73314c','#285141','#22354f','#b34824','#5d3523','#0f406e','#ce4121','#b49433','#197774'];
      for(let k=0;k<12;k++){
        const col=palette[k];
        c.save();c.translate(k%4*384,Math.floor(k/4)*416);
        r(0,0,384,416,col);r(4,4,376,5,'#f6eed360');
        r(263,1,5,414,'#180e1460');
        if(k<8){
          spot(c,133,253,90,'#f5c67a');spot(c,133,253,79,k<4?'#e5daab':'#563828');
          if(k<4)for(let i=1;i<75;i++)spot(c,132+Math.cos(i*3.6)*8*Math.sqrt(i),254+Math.sin(i*3.6)*8*Math.sqrt(i),6+i%5,['#dc963b','#af5b1e','#f9b544','#fce2a2'][i%4]);
          else {r(55,222,140,68,paper);r(41,289,167,9,'#ddd7c2');r(188,233,33,31,paper);r(195,239,17,16,col);t('C R',124,259,63,27,col,'Georgia');}
        }else{
          r(0,181,259,107,'#1d2337');
          t(['15A','12V','PRO','20'][k-8],131,239,221,84,paper,'Courier New');
        }
        t(k<8?'C E D A R   R I V E R':'A U T O   •   9 9',132,41,214,17,'#f0d994');
        t(brands[k],134,98,237,68,'#1e1a21','Georgia');
        t(brands[k],132,95,237,68,paper,'Georgia');
        r(9,134,244,31,paper);t(lines[k],132,150,234,22,navy);
        t(k<8?'NET WT  12 OZ   (340 g)':'SEE BACK FOR DETAILS',134,377,226,16,paper);
        r(280,67,91,286,paper);t(k<8?'Nutrition':'Directions',325,89,79,17,navy);
        for(let j=0;j<14;j++)r(288,108+j*11,58+rnd()*19,j%4?3:5,navy);
        for(let j=0;j<23;j++)r(289+3*j,290,1+rnd(),44,navy);
        blend(c,0,0,384,416,['#110e144f','#fff3d314','#0e080719','#0d09143d']);
        r(0,398,384,18,'#25161223');c.restore();
      }
      for(let i=0;i<4;i++){
        r(i*384,1248,384,288,navy);r(i*384+6,1254,372,276,paper);r(i*384+16,1264,352,78,'#b52626');
        t('0'+(i+1),i*384+192,1303,135,65);
        t(['SNACKS','BREAKFAST','COFFEE','AUTO'][i],i*384+192,1401,311,52,navy);
        t(['CHIPS  •  CANDY','CEREAL  •  OATS','TEA  •  COCOA','CAR CARE'][i],i*384+192,1471,312,27,navy);
      }
    });
    grocery.side=T.DoubleSide;
    const endCap=(u,y,d,w,h,side,coords)=>quad(
      [[-1,-1],[1,-1],[1,1],[-1,1]].map(([a,b])=>at(u,y+b*h/2,d+a*w*side/2)),coords,grocery,false);
    for(const [i,[a,b]] of gondolas.entries()){
      box(a,.14,b,1.857,.162,.624,ink);
      box(a,.84,b,1.806,1.241,.036,metal);
      for(const s of [-1,1]){
        const end=a+s*.924;
        if(i)box(end,.75,b,.045,1.394,.689,cloth);
        if(i || s>0)endCap(end+s*.024,.994,b,.566,.434,s,crop(384*i+1,1249,382,285,1536,1536));
        for(const z of [-.324,.324])box(end,.757,b+z,.054,1.422,.044,metal);
      }
      if(!i)continue;
      for(let row=0;row<4;row++){
        const y=.246+.316*row;
        box(a,y,b,1.855,.047,.687,cloth);
        for(const side of [-1,1]){
          const frontSide=side<0?face:rear;
          frontSide(a,y,b+side*.346,1.8,.045,rails,crop(0,0,1024,128,1024,512));
          for(let j=0;j<10;j++){
            const u=a+(j-4.5)*.175;
            const k=(i-1)*4+(row+(side>0?2:0)+Math.floor(j/4))%4;
            const x=k%4*384,t=Math.floor(k/4)*416;
            if(j%3===1)frontSide(u,y,b+side*.35,.129,.051,rails,crop(12+254*(k%4),139,231,100,1024,512));
            if(rnd()<.083)continue;
            const h=k===9?.115:(i===1?.262:i===2?.219:.186)+.008*(k%4),w=k===9?.099:.161;
            const d=b+side*(.304-rnd()*.042-(rnd()<.12?.096:0)),base=y+.024;
            if(k!==8)top(u,base+.0006,d-side*.054,k===9?.146:.203,.155,patch);
            if(k===8){
              // Hook and slotted backing with two push-in 15A blade fuses.
              const v=base+.165;
              box(u,v+.077,(d+b)*.5,.006,.006,Math.abs(d-b)+.025,chromed);
              box(u,v+.082,d+side*.013,.006,.015,.006,chromed);
              box(u,v,d,.116,.182,.003,cloth);
              frontSide(u,v,d+side*.002,.116,.182,grocery,crop(x+1,t+2,262,412,1536,1536));
              box(u,v+.078,d+side*.003,.029,.006,.001,dark);
              for(const delta of [-.022,.022]){
                box(u+delta,v-.046,d+side*.007,.028,.023,.009,blue);
                for(const q of [-1,1])box(u+delta+q*.009,v-.064,d+side*.008,.005,.013,.002,chromed);
              }
              box(u,v-.029,d+side*.013,.091,.002,.002,metal);
              continue;
            }
            if(k===10){
              const z=d-side*.068;
              const p=(j,r,v)=>at(u-side*r*Math.sin(j*Math.PI/8),base+v,z+side*r*Math.cos(j*Math.PI/8));
              for(let q=0;q<16;q++){
                const n=(q+4)%8;
                quad([p(q,.066,0),p(q+1,.066,0),p(q+1,.066,.056),p(q,.066,.056)],
                  crop(x+1+32*n,t+29,32,124,1536,1536),grocery,false);
                quad([p(q,.067,.055),p(q+1,.067,.055),p(q+1,.067,.061),p(q,.067,.061)],uv,chromed,false);
                const cap=[q,q+1,null,null];
                quad(cap.map(j=>j===null?at(u,base+.061,z):p(j,.067,.061)),cap.map(j=>[
                  (x+132+(j===null?0:128*Math.sin(j*Math.PI/8)))/1536,
                  1-(t+208+(j===null?0:199*Math.cos(j*Math.PI/8)))/1536]),grocery,false);
              }
              continue;
            }
            frontSide(u,base+h*.5,d,w,h,grocery,crop(x+1,t+2,262,412,1536,1536));
            for(const e of [-1,1])endCap(u+e*w/2,base+h*.5,d-side*.054,.108,h,e,crop(x+269,t+1,113,414,1536,1536));
            quad([at(u-w/2,base+h,d),at(u+w/2,base+h,d),at(u+w/2,base+h,d-side*.108),at(u-w/2,base+h,d-side*.108)],
              crop(x+4,t+5,254,29,1536,1536),grocery,false);
            (side<0?rear:face)(u,base+h*.5,d-side*.108,w,h,grocery,crop(x+269,t+1,113,414,1536,1536));
          }
        }
      }
    }
    const travel=label(768,512,(r,t,c)=>{
      blend(c,0,0,768,512,['#e8b087','#fac693','#c08c79','#183a53'],true);
      spot(c,473,222,92,'#fae7b2');
      for(let j=0;j<4;j++){
        c.fillStyle=['#998880','#466176','#34465d','#152d3a'][j];
        c.beginPath();c.moveTo(0,512);
        for(let q=0;q<50;q++)c.lineTo(q*16,215+42*j+rnd()*17+44*Math.sin(q*.2+j));
        c.lineTo(768,512);c.fill();
      }
      for(let j=0;j<50;j++){
        const x=rnd()*768,y=407+rnd()*30,h=rnd()*172+34;
        c.beginPath();c.moveTo(x,y-h);c.lineTo(x+18,y);c.lineTo(x-18,y);c.fill();
      }
      t('Drive the Cascades',384,84,668,78,navy,'Georgia');
      t('W A S H I N G T O N   •   1 9 9 9',384,465,564,33,paper);
    });
    box(4.759,1.716,1.614,.033,1.307,1.934,dark);
    edge(4.741,1.716,1.614,1.851,1.237,travel);
    // A 1.2 m staff lane behind the register. Keep the receipt and
    // display fixed to the same movable counter as the drawer and keypad.
    function checkout(offset){
      const box=(u,y,d,...args)=>near.box(u,y,-d-offset,...args);
      const back=(u,y,d,...args)=>rear(u,y,d+offset,...args);
      const point=(u,y,d)=>at(u,y,d+offset);
      // Moulded ABS housings with a rolled shoulder and a real parting
      // line. Share the plaza's material batches, including the small vents.
      const matte=(color,roughness)=>own(new T.MeshStandardMaterial({color,roughness,
        side:T.DoubleSide,emissive:new T.Color(color).multiplyScalar(.16)}));
      const abs=matte('#c8bd9f',.66),lip=matte('#898273',.49),rubber=matte('#252627',.78);
      function housing(u,d,w,l,r,levels,m){
        const ring=([y,inset,shift=0])=>{
          const loop=[];
          for(let k=0;k<4;k++)for(let j=0;j<=4;j++){
            const a=(k+j/4)*Math.PI/2,b=(k+.5)*Math.PI/2;
            loop.push(point(u+Math.sign(Math.cos(b))*(w/2-r-inset)+r*Math.cos(a),y,
              d+shift+Math.sign(Math.sin(b))*(l/2-r-inset)+r*Math.sin(a)));
          }
          return loop;
        };
        const loops=levels.map(ring),last=loops.at(-1);
        for(let i=0;i<last.length;i++){
          const j=(i+1)%last.length;
          for(let n=1;n<loops.length;n++)quad([loops[n-1][i],loops[n-1][j],loops[n][j],loops[n][i]],uv,m,false);
          quad([last[i],last[j],last[0],last[0]],uv,m,false);
        }
      }
      const slab=texture(1536,480,(c,w,h)=>{
        let state=2313;const fleck=()=>((state=Math.imul(state,1664525)+1013904223>>>0)/4294967296);
        blend(c,0,0,w,h,['#898778','#c9bea7','#c7bfae','#beb8a7','#a49785'],true);
        for(let i=0;i<92035;i++){
          c.fillStyle=['#51473372','#f7f5d889','#746858a1','#3129216a','#fffaf170'][i%5];
          c.fillRect(w*fleck(),h*fleck(),.49+fleck()**4*4,.4+1.9*fleck());
        }
        for(let i=0;i<235;i++){
          const x=120+1270*fleck(),y=10+460*fleck();
          c.lineWidth=.6+fleck();c.strokeStyle=i%5?'#40322622':'#fff0ce54';c.beginPath();
          c.moveTo(x,y);c.lineTo(x+94*fleck()-43,y+44*fleck()-21);c.stroke();
        }
        for(const [x,y,w,h] of [[493,139,301,286],[1165,190,257,213],[776,28,109,58]]){
          c.shadowBlur=22;c.shadowColor='#2c2018e3';c.fillStyle='#3f312676';c.fillRect(x,y,w,h);
        }
        c.shadowBlur=0;
        for(let j=0;j<23;j++){
          c.lineWidth=1.4;c.strokeStyle='#63423143';c.beginPath();
          c.arc(248+fleck()*4,305+fleck()*4,28+fleck()*4,2.2*fleck(),5.78*fleck());c.stroke();
        }
      });
      const laminate=own(new T.MeshStandardMaterial({map:slab,bumpMap:slab,bumpScale:.00051,
        emissiveMap:slab,emissive:'#898479',roughness:.55}));
      box(-2.787,.496,.577,2.32,.926,.632,dark);
      box(-2.787,.966,.577,2.444,.069,.763,lip);
      top(-2.787,1.001,offset+.577,2.442,.762,laminate);
      box(-2.787,.971,.959,2.439,.037,.005,metal);
      box(-2.787,.941,.959,2.442,.012,.004,rubber);
      for(let i=0;i<4;i++){
        const x=-3.655+i*.579;
        box(x,.542,.898,.57,.721,.027,blue);
        box(x,.526,.915,.522,.617,.009,metal);
        box(x,.526,.921,.517,.611,.009,blue);
        for(const side of [-1,1])box(x+side*.256,.826,.919,.008,.008,.006,chromed);
      }
      // Offset clips keep today's insert above the plinth. No screws
      // or printed signs in the customer's standing area.
      const flyers=label(1152,426,(r,t,c)=>{
        for(const [i,[name,tag,sub,col]] of [
          ['HOT COFFEE','59¢','FRESH POT EVERY HOUR','#442f25'],
          ['TAKE THE FERRY','DETOUR','RIVER BRIDGE CLOSED','#ab4622'],
          ['12 OZ CANS','2 / $1','THROUGH OCT 31, 1999','#09407c']
        ].entries()){
          c.save();c.translate(i*384,0);
          r(0,0,384,426,col);r(10,10,364,406,'#efe5c0');r(16,16,352,394,col);
          t(name,192,81,328,49,paper,'Georgia');r(38,127,308,4,'#ebbb52');
          t(tag,192,227,325,146,'#fff2b7');r(38,319,308,3,'#ebbb52');
          t(sub,192,361,314,23,paper);
          blend(c,0,0,384,426,['#160d0759','#ffffff08','#fffac12e','#10090039']);
          c.restore();
        }
      });
      for(let i=0;i<3;i++){
        const u=-3.368+i*.58;
        box(u,.54,.929,.414,.469,.014,rubber);
        back(u,.54,.937,.406,.452,flyers,crop(i*384+2,2,380,422,1152,426));
        for(const y of [.305,.776])box(u,y,.94,.421,.015,.023,metal);
      }
      // A faded ivory till, dot-matrix paper and the customer's LED display.
      let display='READY',paintDisplay;
      const register=label(768,512,(r,t,c)=>{
        paintDisplay=({label,value})=>{
          blend(c,0,0,768,192,['#3c4340','#151921','#242728'],true);
          r(12,12,744,168,'#0b231e');
          t(value,502,104,409,124,'#80e2a8','Courier New');
          t(label,145,115,215,47,'#71ce96','Courier New');
          for(let n=0;n<25;n++)r(12,12+n*7,744,1,'#021112aa');
        };
        paintDisplay(sale(0));
        blend(c,0,194,768,318,['#a5977e','#c8bfa5','#d1c6a8','#afa28c'],true);
        t('N C R',104,262,121,42,navy);
        r(445,232,286,129,'#958769');r(451,238,275,117,'#615746');
        r(45,389,273,62,'#716f67');r(58,411,245,21,navy);
        t('THANK YOU',573,425,255,31,navy);
      });
      top(-2.99,1.002,offset+.518,.792,.703,patch);
      housing(-2.99,.518,.492,.471,.009,[[1.002,.009],[1.009,0],[1.119,0],[1.127,.004]],rubber);
      box(-2.99,1.127,.518,.485,.005,.456,lip);
      const drawer=new T.Group(),unit=own(new T.BoxGeometry(1,1,1));
      drawer.name='Food Mart cash drawer';scene.add(drawer);
      const closed=point(-2.99,1.063,.278);
      function tray(u,h,d,w,l,b,m){
        const p=new T.Mesh(unit,m);p.position.set(d,h,u);p.scale.set(b,l,w);drawer.add(p);
      }
      tray(0,0,0,.467,.095,.014,dark);
      for(const s of [-1,1]){
        tray(s*.074,.001,-.019,.014,.024,.028,metal);
        tray(s*.226,-.006,.107,.008,.064,.202,metal);
      }
      tray(0,.001,-.031,.166,.019,.014,chromed);
      tray(.167,0,-.009,.025,.025,.009,chromed);
      tray(.167,0,-.015,.004,.015,.004,ink);
      tray(0,-.035,.107,.45,.009,.203,rubber);
      for(let k=0;k<5;k++){
        const x=(k-2)*.088;
        if(k)tray(x-.044,-.007,.106,.005,.049,.196,lip);
        tray(x,-.024,.104,.067,.013,.154,teal);
        tray(x,-.014,.099,.008,.008,.139,metal);
      }
      housing(-2.99,.51,.475,.435,.014,[[1.13,.003],[1.14,0],[1.181,0],[1.193,.007],[1.196,.016]],abs);
      housing(-2.99,.599,.441,.218,.017,[[1.19,0],[1.216,0],[1.329,.007,.006],[1.348,.014,.006],[1.355,.028,.006]],abs);
      box(-2.99,1.254,.709,.394,.142,.008,lip);
      back(-2.99,1.254,.714,.385,.133,register,crop(2,195,764,314,768,512));
      for(let i=0;i<18;i++)box(-3.02-i*.008,1.272,.715,.0034,.054,.003,rubber);
      for(const sign of [-1,1]){
        const u=-2.99+sign*.213;
        for(let j=0;j<14;j++)box(u,1.24,.534+j*.009,.007,.047,.004,rubber);
        box(-2.99+sign*.176,1.199,.714,.01,.01,.004,metal);
      }
      box(-3.131,1.356,.599,.087,.017,.071,lip);
      box(-3.131,1.403,.599,.056,.018,.054,metal);
      box(-3.131,1.376,.599,.049,.189,.047,black);
      housing(-3.131,.589,.319,.082,.009,[[1.446,.008],[1.452,0],[1.542,0],[1.55,.008]],rubber);
      for(const y of [1.457,1.539])box(-3.131,y,.635,.296,.007,.009,metal);
      back(-3.131,1.498,.632,.294,.075,register,crop(1,1,766,189,768,512));
      const controls=label(800,320,(r,t,c)=>{
        const rows=[
          ['VOID','P1','P2','7','8','9','PLU','FUEL','RCPT','CRDT'],
          ['RF','P3','P4','4','5','6','QTY','TAX','FILL','DEBT'],
          ['CLR','REG','PLUS','1','2','3','×','SUB','AMT','CHK'],
          ['ESC','SUP','AUTH','0','00','.','+','FEED','TOTAL','CASH']
        ];
        rows.forEach((row,j)=>row.forEach((s,k)=>{
          const x=k*80,y=j*80,cap=k===0?'#922c21':k===9?'#264d72':k<3?'#597e82':k>5?'#494545':'#e9dabd';
          r(x,y,80,80,cap);
          blend(c,x,y,80,80,['#ffffff53','#ffffff06','#18141520','#100d0d42'],true);
          r(x+5,y+5,70,3,'#ffffff46');r(x+5,y+72,70,3,'#00000038');
          t(s,x+40,y+41,65,s.length===1?43:26,k>2&&k<6?navy:paper);
          if(j===3||k===5)for(let q=0;q<74;q++)r(x+17+(q*17.11)%48,y+23+(q*7.25)%35,2,3,'#e9e5bf33');
        }));
      });
      for(let n=0;n<4;n++)for(let k=0;k<10;k++){
        const x=-3.178+k*.042,d=.337+n*.043;
        box(x,1.203,d,.036,.018,.035,k===0?red:k===9?blue:n===3?black:metal);
        top(x,1.2126,d+offset,.035,.034,controls,crop(k*80+1,(3-n)*80+1,78,78,800,320));
      }
      // A removable printer hood with a recessed metal throat. Trap the
      // lower edge of the paper under the serrated cutter bar.
      housing(-2.875,.592,.164,.137,.012,[[1.35,.001],[1.361,.005],[1.367,.012]],abs);
      box(-2.867,1.368,.569,.129,.006,.042,metal);
      box(-2.867,1.371,.569,.097,.004,.015,ink);
      for(let k=0;k<18;k++)box(-2.909+k*.005,1.374,.576,.0028,.007,.004,chromed);
      const strip=label(320,448,(r,t)=>{
        r(0,0,320,448,'#f9edcf');t('FOOD MART',160,39,271,43,navy,'Courier New');
        t('REG 02   OCT 31 1999',160,83,264,21,navy,'Courier New');
        for(const [k,[title,cents]] of [['COFFEE',coffee],['2 CANS',cans],['TOTAL',due],['CASH',cash],['CHANGE',cash-due]].entries())
          t(title.padEnd(10)+'$'+amount(cents),160,133+k*48,278,27,navy,'Courier New');
        for(let i=0;i<20;i++)r(19+i*14,203,8,2,navy);
        t('THANK YOU',160,386,218,26,navy,'Courier New');
      });
      const ribbon=own(new T.PlaneGeometry(.079,.109,1,12)),paperSlip=new T.Mesh(ribbon,strip);
      paperSlip.name='Food Mart thermal slip';scene.add(paperSlip);
      // The printed face points towards the customer (+X). Plain paper
      // faces Art so he never sees a mirror image of the sale.
      paperSlip.add(new T.Mesh(ribbon,own(new T.MeshBasicMaterial({color:'#e9dbbb',side:T.BackSide}))));
      const mouth=point(-2.867,1.372,.568);
      let feed=-1;
      function ring(t,still){
        const result=sale(t,still);
        if(result.label!==display){
          display=result.label;paintDisplay?.(result);
          if(register.map)register.map.needsUpdate=true;
        }
        drawer.position.fromArray(closed);drawer.position.x-=result.drawer*.153;
        paperSlip.visible=result.paper>0&&result.tear<1;
        if(!paperSlip.visible)return;
        paperSlip.position.fromArray(mouth);
        paperSlip.position.y+=result.tear*.041;paperSlip.position.x-=result.tear*.036;
        paperSlip.rotation.z=result.tear*.47;
        if(feed===result.paper)return;
        // Unroll from the leading edge, exposing more lines at the cutter.
        feed=result.paper;
        const {position,uv}=ribbon.attributes;
        for(let i=0;i<position.count;i++){
          const v=(1-Math.floor(i/2)/12)*feed;
          position.setXYZ(i,-.035*v*v,.119*v-.022*v*v,(.5-i%2)*.079);
          uv.setY(i,1-feed+v);
        }
        uv.needsUpdate=position.needsUpdate=true;ribbon.computeBoundingSphere();
      }
      box(-2.99,1.272,.493,.398,.112,.013,dark);
      face(-2.99,1.272,offset+.485,.366,.088,register,crop(1,1,766,189,768,512));
      box(-2.787,.855,.904,2.281,.061,.054,chromed);
      box(-2.787,.153,.908,2.288,.113,.047,black);
      for(let j=0;j<3;j++){
        const x=-3.68+j*.099;
        drink(x,1.002,offset+[.622,.657,.572][j],.034,.125,j,false,true);
      }
      // Open carton with a die-cut lip. Keep a hand-width of counter
      // between this display and the customer's receipt.
      const cx=-1.941;
      top(cx,1.002,offset+.487,.565,.516,patch);
      box(cx,1.016,.48,.418,.028,.354,teal);
      box(cx,1.152,.307,.419,.264,.012,teal);
      for(const s of [-1,1]){
        box(cx+.204*s,1.096,.478,.012,.164,.352,teal);
        box(cx+.204*s,1.23,.37,.012,.105,.139,teal);
        box(cx+s*.169,1.10,.655,.082,.152,.014,teal);
      }
      box(cx,1.055,.655,.421,.091,.014,teal);
      back(cx,1.056,.663,.247,.082,promo,crop(22,134,404,285,448,640));
      for(const [j,k] of [3,1,2,0].entries())
        bag(cx+(j%2?1:-1)*.091,1.030,offset+(j<2?.37:.527),.249+.013*(j%3),.153,k,1,true);
      const receipt=label(320,416,(r,t,c)=>{
        r(0,0,320,416,paper);t('FOOD MART',139,47,235,41,navy);star(c,286,45,23,'#214486');
        for(const [k,l] of ['911 RIVER RD','10/31/99   11:58 PM','PUMP 03   8.992 GAL','FUEL         $12.40','CARD      .... 0911','CHANGE         0.00','ODOMETER    000027','KEEP THIS RECEIPT'].entries())
          t(l,160,96+k*40,281,25,navy,'Courier New');
      });
      // The last inch of the thermal paper still holds the curve of the roll.
      top(-2.47,1.002,offset+.726,.169,.273,patch);
      const paperAt=(u,v)=>point(-2.47+(.5-u)*.111+.013*(v-.5),
        1.0031+.013*Math.max(0,1-6*v)**2,.832-.211*v+.007*(.5-u));
      const edges=[0,.04,.09,.17,1];
      for(let j=1;j<edges.length;j++){
        const lo=edges[j-1],hi=edges[j];
        const tex=[[0,lo],[1,lo],[1,hi],[0,hi]];
        quad(tex.map(([u,v])=>paperAt(u,v)),tex,receipt,false);
      }
      // A leave-a-penny dish, nicked edges, three actual pennies. The
      // position lines up with the faded rectangle in the laminate.
      const copper=matte('#ab6236',.36);
      const change=label(384,96,(r,t)=>{r(0,0,384,96,'#923022');t('TAKE A PENNY',192,49,345,44);});
      housing(-2.688,.862,.19,.101,.013,[[1.002,.009],[1.016,0]],rubber);
      box(-2.688,1.016,.862,.174,.006,.077,lip);
      for(const s of [-1,1]){
        box(-2.688,1.021,.862+.048*s,.188,.018,.007,rubber);
        box(-2.688+.09*s,1.021,.862,.008,.018,.092,rubber);
      }
      back(-2.688,1.021,.914,.085,.016,change);
      for(const [u,d] of [[-2.745,.875],[-2.72,.867],[-2.65,.854]]){
        for(let j=0;j<16;j++){
          const penny=(k,y)=>point(u+.00952*Math.cos(k*tau/16),y,d+.00952*Math.sin(k*tau/16));
          const a=penny(j,1.021),b=penny(j+1,1.021);
          quad([a,b,point(u,1.021,d),point(u,1.021,d)],uv,copper,false);
          quad([penny(j,1.019),penny(j+1,1.019),b,a],uv,copper,false);
        }
      }
      ring(0,false);
      return ring;
    }
    const ring=checkout(1);
    const stamp=label(512,256,(r,t)=>{r(0,0,512,256,'#1b334c');r(9,9,494,238,'#ece1b2');t('HOT COFFEE',256,62,471,65,navy);t('59¢',256,164,363,129,'#b42b1d');});
    wall(-3.106,1.487,-.135,1.249,.678,stamp);
    wall(2.882,1.467,-.146,1.61,.503,sign('TWO FOR $1.49','#f9be53',512,128));
    // A notice board opposite the delivery exit. The two dates disagree on purpose.
    const notices=label(1024,768,(r,t,c)=>{
      r(0,0,1024,560,'#985e35');
      for(let i=0;i<26000;i++)r(rnd()*1024,rnd()*560,rnd()*5,2,rnd()>.51?'#ffe59b46':'#3a1c0f52');
      r(9,8,1006,64,navy);t('C E D A R   R I V E R    /    C O M M U N I T Y',512,42,944,32);
      function pin(x,y,w,h,angle,color,draw){
        c.save();c.translate(x,y);c.rotate(angle);
        r(4,6,w,h,'#210d06a0');r(0,0,w,h,color);draw();
        spot(c,w/2+2,12,7,'#653424');spot(c,w/2,10,6,'#bd2823');spot(c,w/2-2,8,2,paper);c.restore();
      }
      pin(38,116,265,360,-.054,'#f3e790',()=>{
        t('FOR SALE',132,54,233,41,navy);r(14,86,237,4,navy);
        t('’85 WAGON',132,129,231,34,navy,'Georgia');t('Runs great. Needs radio.',132,174,244,22,navy);
        t('$850  OBO',132,221,235,42,navy);t('ASK INSIDE',132,266,221,25,navy);
        for(let i=1;i<8;i++)r(i*33,295,2,66,'#7c532e');
      });
      pin(346,88,360,424,.039,'#ebb780',()=>{
        r(19,26,322,82,'#25211e');t('ROAD CLOSED',180,69,302,44);
        t('CEDAR RIVER',180,150,316,43,'#25211e');t('BRIDGE',180,214,311,76,'#25211e');
        r(27,264,306,6,'#25211e');t('OCT 31   •   1999',180,305,304,35,'#25211e','Courier New');
        t('DETOUR VIA THE FERRY',180,368,318,28,'#25211e');
      });
      pin(753,95,224,185,.034,'#eff1d6',()=>{
        t('NIGHT SHIFT',112,47,206,31,navy);t('Help wanted',112,96,197,33,navy,'Georgia');t('11 PM  –  7 AM',112,147,199,22,navy);
      });
      // Contact darkening under the curled toll slip.
      c.save();c.translate(723,339);c.rotate(-.115);
      c.shadowColor='#1a0910de';c.shadowBlur=9;r(6,9,266,153,'#391510c9');c.restore();
      r(0,568,1024,200,navy);r(6,574,1012,188,paper);r(13,581,998,174,navy);
      t('DELIVERIES   /   STAFF ONLY',512,669,929,84);
    });
    notices.side=T.DoubleSide;
    const sidePrint=(u,y,d,w,h,material,coords=uv)=>
      quad(uv.map(([a,b])=>at(u,y+(b-.5)*h,d-Math.sign(u)*(a-.5)*w)),coords,material,false);
    box(4.757,1.65,6.4,.074,1.213,2.159,dark);
    box(4.717,1.65,6.4,.023,1.193,2.14,chromed);
    sidePrint(4.7,1.65,6.4,2.08,1.14,notices,crop(1,1,1022,556,1024,768));
    const toll=label(532,306,(r,t,c)=>{
      c.scale(2,2);
      r(0,0,266,153,'#cadfdf');
      t('BRIDGE TOLL',133,42,229,30,navy,'Courier New');t('TRE 911      $2.00',133,81,241,26,navy,'Courier New');
      t('10/31/26    23:58',133,120,236,24,navy,'Courier New');
      blend(c,0,0,266,153,['#00000008','#00000000','#5637251c','#ffffff34'],true);
    });
    toll.side=T.DoubleSide;
    const leaf=(s,v)=>{
      const x=s*266,y=(1-v)*153;
      return [4.696-.039*Math.max(0,s-v-.37)**2/.3969,
        1.65-(339+y*.9934-x*.11475-279)*1.14/556,6.4-(723+x*.9934+y*.11475-512)*2.08/1022];
    };
    for(let j=0;j<6;j++)for(let k=0;k<5;k++){
      const st=uv.map(([s,t])=>[(j+s)/6,(k+t)/5]);
      quad(st.map(q=>at(...leaf(...q))),st,toll,false);
    }
    const [,py,pd]=leaf(.5,.93);
    box(4.687,py,pd,.021,.007,.007,chromed);
    for(let j=0;j<12;j++) {
      const pin=(a,r,u)=>at(u,py+r*Math.cos(a*Math.PI/6),pd+r*Math.sin(a*Math.PI/6));
      quad([pin(j,.013,4.683),pin(j+1,.013,4.683),pin(j+1,.011,4.671),pin(j,.011,4.671)],uv,red,false);
      quad([pin(j,.011,4.671),pin(j+1,.011,4.671),pin(0,0,4.668),pin(0,0,4.668)],uv,red,false);
    }
    box(4.667,py+.004,pd+.004,.001,.003,.004,white);
    box(-4.746,1.174,7.7,.107,2.234,1.253,metal);
    box(-4.689,1.152,7.7,.018,2.173,1.141,ink);
    box(-4.673,1.154,7.7,.019,2.133,1.11,cloth);
    box(-4.658,.282,7.7,.015,.36,1.064,metal);
    for(const d of [7.28,8.12])box(-4.618,1.042,d,.103,.155,.088,dark);
    box(-4.572,1.043,7.7,.055,.079,.822,chromed);
    for(const y of [.29,1.14,1.97])box(-4.658,y,7.144,.023,.122,.038,metal);
    box(-4.629,2.111,7.356,.091,.113,.307,metal);
    sidePrint(-4.655,1.635,7.7,.687,.135,notices,crop(1,569,1022,198,1024,768));
    // The 59-cent sign belongs over an actual coffee service. Its end
    // panel stops short of the walkable line along the licence plates.
    box(-4.775,1.94,.788,.06,.561,1.125,metal);
    sidePrint(-4.739,1.94,.788,1.083,.527,stamp);
    box(-4.584,.481,.663,.349,.846,.984,dark);
    box(-4.58,.92,.663,.386,.045,1.021,metal);
    for(const d of [.42,.91]){
      box(-4.397,.515,d,.019,.691,.474,blue);
      box(-4.383,.761,d,.022,.022,.135,chromed);
    }
    const steelSkin=label(512,512,(r,t,c)=>{
      blend(c,0,0,512,512,['#736b62','#9da2a1','#343b3d','#a7a49d','#f7ece0','#aaa599','#545251',
        '#c5c7c5','#f4f0e8','#817870','#47433c','#adadb0','#6e6964']);
      for(let j=0;j<1520;j++)r(rnd()*512,rnd()*512,15+rnd()*245,.8,j%2?'#3018081f':'#ffffff21');
      blend(c,0,0,512,512,['#100f1b90','#ffedd508','#130e0551'],true);
    });
    const pot=own(new T.MeshStandardMaterial({map:steelSkin.map,metalness:.41,roughness:.31,
      emissiveMap:steelSkin.map,emissive:'#b2afa9',side:T.DoubleSide}));
    const cupStock=label(768,180,(r,t,c)=>{
      r(0,0,768,180,'#f3e2bd');
      for(const y of [8,155])r(0,y,768,8,navy);
      r(0,36,768,103,'#ac3323');t('COFFEE',384,86,192,59,paper,'Georgia');
      for(const x of [241,528])star(c,x,88,17,'#edc455');
      blend(c,0,0,768,180,['#18293880','#fffde311','#26140d6c']);
    });
    cupStock.side=T.DoubleSide;
    function vessel(d,base,profile,m){
      for(let j=0;j<24;j++){
        const v=(k,[y,r])=>at(-4.566+r*Math.cos(k*tau/24),base+y,d+r*Math.sin(k*tau/24));
          for(let i=1;i<profile.length;i++){
            const coords=(m===pot||m===cupStock)?uv.map(([a,b])=>[
              ((j+12)%24+a)/24,(profile[i-1+b][0]-profile[0][0])/(profile.at(-1)[0]-profile[0][0])
            ]):uv;
            quad([v(j,profile[i-1]),v(j+1,profile[i-1]),v(j+1,profile[i]),v(j,profile[i])],coords,m,false);
          }
      }
    }
    const roast=label(512,160,(r,t)=>{
      r(0,0,512,80,'#242127');r(0,80,512,80,'#ae491c');
      t('REGULAR',256,40,450,66);t('DECAF',256,120,432,65);
    });
    for(const [i,d] of [.354,.625].entries()){
      box(-4.572,.954,d,.344,.022,.249,dark);
      for(let j=0;j<7;j++)box(-4.437,.968,d+(j-3)*.028,.066,.006,.009,metal);
      vessel(d,.965,[[0,.106],[.016,.111],[.034,.105],[.081,.096],[.088,.112],[.416,.111],[.44,.103]],pot);
      vessel(d,.965,[[.417,.114],[.456,.114],[.47,.094],[.48,.021],[.498,.021],[.5,0]],dark);
      box(-4.444,1.124,d,.053,.044,.046,dark);box(-4.423,1.092,d,.019,.044,.021,metal);
      box(-4.409,1.148,d,.037,.017,.063,i?red:ink);
      box(-4.454,1.291,d,.018,.063,.134,metal);
      sidePrint(-4.444,1.291,d,.127,.053,roast,crop(0,i*80,512,80,512,160));
    }
    for(const [i,d] of [.854,.996].entries()){
      top(-4.566,.944,d,.163,.168,patch);
      const count=9-i*3;
      vessel(d,.945,[[0,.034],[.013,.034],[.111,.0515]],cupStock);
      for(let k=0;k<count;k++){
        const y=1.056+k*.012;
        if(k)vessel(d,y-.012,[[0,.049],[.012,.0515]],cloth);
        vessel(d,y,[[0,.051],[.002,.053],[.005,.053],[.007,.049]],cloth);
      }
      vessel(d,1.062+(count-1)*.012,[[0,.049],[-.102,.034],[-.102,0]],cloth);
    }
    const local=label(512,448,(r,t,c)=>{
      r(0,0,512,448,'#785434');r(12,11,488,423,'#cdb08b');
      for(let i=0;i<2900;i++)r(rnd()*490+12,rnd()*423+10,2,1,'#62433069');
      r(26,29,462,72,navy);t('CEDAR RIVER  •  WA',256,65,420,39);
      c.save();c.translate(37,133);c.rotate(-.04);r(4,6,225,259,'#241c188a');r(0,0,225,259,paper);
      t('FOUND',113,58,184,44,'#9b2b2a');t('SUPER 8 FILM',113,121,192,23,navy);
      t('AT THE BRIDGE',113,157,188,19,navy);t('ASK ART',113,208,169,25,navy);c.restore();
      c.save();c.translate(305,145);c.rotate(.062);r(4,5,177,201,'#241c188a');r(0,0,177,201,'#fffec1');
      t('SUN 31',88,58,140,32,navy);t('FALL BACK',88,112,145,21,navy);t('ONE HOUR',88,149,139,21,navy);c.restore();
      spot(c,148,139,7,'#a62920');spot(c,393,163,7,'#a62920');
    });
    box(-4.767,1.614,2.044,.049,.846,.98,dark);
    sidePrint(-4.74,1.614,2.044,.957,.833,local);
    // Match the service door on the outside of the masonry shell.
    box(-5.008,1.174,7.7,.081,2.234,1.253,metal);
    box(-5.057,1.152,7.7,.025,2.152,1.142,dark);
    box(-5.076,1.152,7.7,.025,2.125,1.107,metal);
    box(-5.105,1.03,8.132,.062,.159,.086,chromed);
    box(-5.137,1.037,8.08,.03,.037,.159,dark);
    box(-5.14,2.314,7.7,.38,.045,1.504,metal);
    let slide=0,last;
    return {update(now,p,still,sound,work=0){
      ring(work,still);
      const want=Math.abs(p.x-front)<2.136&&Math.abs(p.z-middle)<1.267;
      const dt=Math.min(.123,(now-(last??now))/1000);last=now;
      if(want&&!slide)sound?.slide();
      slide=still?Number(want):Math.max(0,Math.min(1,slide+dt*(want?3.26:-1.52)));
      doors.forEach((leaf,j)=>leaf.position.z=middle+(2*j-1)*leafCentre(slide));
    },allows:(x,z)=>allows(x,z)&&doorway(x,z,slide)};
  }
  // The dispensers are visible from both approaches. Hoses follow a
  // hanging loop below the nozzle, with end collars aligned to the swivel.
  function forecourt({T,own,texture,shown,fuel,board,quad,scene,white,blue,red,metal,dark,curb,chromed,yellow}){
    const {box,at}=fuel;
    const hoseColor=own(new T.MeshStandardMaterial({color:'#242229',roughness:.66}));
    const lamp=own(new T.MeshBasicMaterial({color:new T.Color('#deefff').multiplyScalar(2.45)}));
    const enamel=own(new T.MeshStandardMaterial({color:'#bdbdb3',roughness:.4,metalness:.18,emissive:'#22231f'}));
    const panel=(u,y,d,w,h,m,side=1,uv=[[0,0],[1,0],[1,1],[0,1]])=>{
      const a=w*side/2,b=h/2;
      quad([at(u-a,y-b,d),at(u+a,y-b,d),at(u+a,y+b,d),at(u-a,y+b,d)],uv,m);
    };
    const atlas=shown(texture(1024,1024,c=>{
      const rect=(x,y,w,h,v)=>{c.fillStyle=v;c.fillRect(x,y,w,h)};
      const type=(v,x,y,h,w,col='#f4eee0',font='Arial')=>{
        c.fillStyle=col;c.font='bold '+h+'px '+font;c.textAlign='center';c.textBaseline='middle';c.fillText(v,x,y,w);
      };
      for(let i=0;i<4;i++){
        c.save();c.translate(i%2*512,Math.floor(i/2)*512);
        const navy='#0c305a', black='#171e23',red='#af2121';
        rect(0,0,512,512,'#d7d6c9');rect(0,0,512,67,navy);
        type('0'+(i+1),58,36,53,80);type('SELF  SERVICE',304,33,33,322);
        rect(11,78,490,160,black);rect(28,89,440,63,'#85977e');rect(28,162,440,63,'#85977e');
        type('SALE   $',100,121,28,119,black);type('GALLONS',100,195,24,119,black);
        type(['18.04','6.50','12.40','0.00'][i],319,123,64,265,black,'Courier New');
        type(['15.046','5.004','8.992','0.000'][i],319,197,63,268,black,'Courier New');
        rect(14,248,237,146,black);rect(27,260,211,90,'#486258');
        type(i===2?'THANK YOU':'INSERT CARD',133,292,24,190,'#d9ffad','Courier New');type(i===2?'TAKE RECEIPT':'OR PAY INSIDE',133,322,21,187,'#d9ffad','Courier New');
        type('CREDIT    /    DEBIT',132,374,17,179);rect(266,249,230,145,'#87837b');
        for(let n=0;n<12;n++){
          const x=277+(n%3)*44,y=258+Math.floor(n/3)*33;
          rect(x,y,40,30,'#20232b');type('123456789*0#'[n],x+20,y+15,23,29);
        }
        rect(421,255,64,134,black);rect(448,263,8,106,'#737d7d');
        rect(0,405,512,107,navy);
        for(let g=0;g<3;g++){
          const x=9+g*168;
          rect(x,417,155,80,[navy,'#196851',red][g]);
          type(['Regular','Plus','Supreme'][g],x+78,440,29,143);
          type(['1.199','1.299','1.379'][g],x+78,478,37,152,i===2&&g===2?'#fffaaf':'#e1e7db','Courier New');
          if(i===2){
            if(g!==2)rect(x,417,155,80,'#0a162492');
            else {rect(x,498,155,5,'#ffef77');rect(x+4,414,147,4,'#ffef77');}
          }
        }
        for(let k=0;k<4200;k++)rect(k*97.082%511,k*67.731%509,1.2,1.6,k%3?'#0d0e0e26':'#ffefcb30');
        c.restore();
      }
    }),.91);
    const ratings=shown(texture(480,112,c=>{
      for(let g=0;g<3;g++){
        const x=g*160;
        c.fillStyle='#171415';c.fillRect(x,0,160,112);c.fillStyle='#ffcd25';c.fillRect(x+7,6,146,99);
        c.textAlign='center';c.fillStyle='#171415';c.font='bold 14px Arial';c.fillText('MINIMUM OCTANE',x+80,24,134);
        c.font='900 72px Arial';c.fillText([87,89,92][g],x+80,91);
      }
    }),1.04);
    const notice=shown(texture(384,256,c=>{
      c.fillStyle='#f5edd7';c.fillRect(0,0,384,256);c.textAlign='center';
      c.fillStyle='#952122';c.fillRect(8,8,368,70);c.fillStyle='#fff';c.font='900 46px Arial';c.fillText('WARNING',192,61);
      c.fillStyle='#181924';c.font='bold 29px Arial';
      ['STOP ENGINE','NO SMOKING','PREPAY AFTER DARK'].forEach((s,i)=>c.fillText(s,192,129+48*i,344));
    }),.91);
    // Dust left around a missing 4x6 print. Only the fourth cradle
    // carries this evidence. The rubbed paint shows inside the rectangle.
    const ghost=shown(texture(288,256,c=>{
      let seed=1916;
      const r=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
      c.clearRect(0,0,288,256);
      // The cobalt panel protected by the picture keeps its original
      // paint. Only the dusty strip around the edges and tape residue
      // sit above the enamel, so the middle still catches the same light.
      c.fillStyle='#d0aa7387';c.shadowColor='#cdad77bf';c.shadowBlur=16;
      c.fillRect(25,52,232,157);c.shadowBlur=0;
      c.clearRect(30,57,222,147);
      c.fillStyle='#154c9c63';c.fillRect(30,57,222,147);
      for(let k=0;k<9000;k++){
        const x=r()*288,y=r()*256,d=Math.max(Math.abs(x-141)-111,Math.abs(y-131)-74);
        if(d< -2||r()*36>34-d)continue;
        c.fillStyle=k%3?'#46382e79':'#f2dfb9a6';c.fillRect(x,y,1+r()*3,1+r()*2);
      }
      for(const [x,y] of [[95,46],[117,193]]){
        c.fillStyle='#ddbf837c';c.fillRect(x,y,61,19);
        for(let k=0;k<450;k++){
          c.fillStyle=k%2?'#eece9b55':'#271d1241';c.fillRect(x+r()*61,y+r()*19,r()*6,.83);
        }
      }
    }),.84,{transparent:true,depthWrite:false});
    box(0,4.75,0,11,.75,7.4,white);
    box(0,4.62,0,11.06,.16,7.46,red);box(0,4.98,0,11.06,.12,7.46,blue);
    box(0,5.151,0,11.12,.058,7.54,metal);
    // Standing seams, drip edges and lapped flashing on the pump canopy.
    for(let i=-10;i<=10;i++){
      box(i*.514,5.199,0,.034,.044,7.46,chromed);
      box(i*.514-.022,5.184,0,.024,.009,7.46,dark);
    }
    for(const side of [-1,1]){
      box(side*5.527,5.208,0,.072,.074,7.56,dark);
      box(0,5.208,side*3.739,11.056,.074,.072,dark);
      for(let j=-2;j<=2;j++)box(j*2.32,5.236,side*3.739,.067,.045,.084,metal);
    }
    board(fuel,'chevron','CHEVRON','#8fc0ff',0,4.79,4.8,.6,3.75,1024,128);
    for(let i=-10;i<=10;i++)box(i*.511,4.363,0,.018,.029,7.34,metal);
    for(const d of [-3.65,-1.15,1.15,3.65])box(0,4.341,d,10.97,.051,.029,metal);
    for(const u of [-3.6,0,3.6])for(const d of [-2.22,0,2.22]){
      if(d===0 && u!==0)continue;
      box(u,4.32,d,1.356,.093,.589,metal);
      for(const q of [-.18,-.06,.06,.18])box(u,4.267,d+q,1.276,.036,.102,lamp);
      for(let i=-3;i<=3;i++)box(u+.163*i,4.241,d,.014,.017,.516,chromed);
    }
    const rubber=[];
    for(const u of [-3.3,3.3]){
      box(u,2.199,0,.32,4.52,.32,enamel);
      box(u,4.212,0,.479,.168,.48,metal);
      box(u,1.995,0,.336,.191,.337,blue);box(u,1.873,0,.34,.041,.342,red);
      box(u,.02,0,3.45,.208,1.36,curb);box(u,.132,0,3.455,.024,1.364,metal);
      for(const side of [-1,1]){
        panel(u,1.54,side*.164,.284,.19,notice,side);
        box(u,2.922,.184*side,.074,2.414,.047,metal);
      }
      for(const e of [-1,1]){
        const x=u+e, i=(u>0?2:0)+(e>0?1:0);
        box(x,.946,0,.678,1.591,.512,enamel);
        box(x,.321,0,.704,.354,.541,dark);
        box(x,.558,0,.68,.108,.539,blue);box(x,.636,0,.684,.023,.542,red);
        box(x,1.662,0,.717,.179,.575,blue);
        box(x,1.775,0,.738,.063,.619,metal);
        box(x,1.569,0,.678,.021,.556,red);
        const a=i%2/2,v=.5-Math.floor(i/2)*.5;
        for(const s of [-1,1]){
          box(x,1.187,s*.27,.605,.712,.052,dark);
          panel(x,1.194,s*.3,.561,.663,atlas,s,[[a,v],[a+.5,v],[a+.5,v+.5],[a,v+.5]]);
          box(x,.768,s*.272,.6,.144,.079,dark);
          panel(x,.772,s*.315,.566,.115,ratings,s);
          // The reader occupies the recessed strip on the right of the keypad.
          box(x+.215*s,1.108,s*.313,.05,.149,.041,dark);
          box(x+.215*s,1.108,s*.335,.019,.128,.006,metal);
          box(x+.215*s,1.108,s*.339,.009,.116,.005,dark);
          box(x+.215*s,1.182,s*.335,.013,.005,.003,i===2?lamp:yellow);
          for(const p of [-1,1])box(x+p*.295,1.178,s*.284,.019,.69,.066,chromed);
        }
        for(const s of [-1,1]){
          for(let k=0;k<6;k++)box(x,.211+k*.037,s*.274,.484,.012,.01,metal);
          // Inspection cover and keyed latch on either flank of the housing.
          box(x+s*.34,1.196,0,.012,.641,.428,metal);
          box(x+s*.347,1.196,0,.014,.622,.412,enamel);
          box(x+s*.357,1.424,0,.013,.034,.046,chromed);
          for(let k=0;k<5;k++)box(x+s*.357,1.307-k*.027,0,.022,.013,.317,metal);
        }
        const cradle=x-e*.393;
        if(i===3)panel(x-.235,.558,.2706,.192,.170,ghost);
        box(cradle,1.021,.032,.104,.415,.259,dark);
        // Open throat between the rubber pistol grip and the trigger guard.
        const jacket=i===2?red:dark;
        box(cradle,1.099,.204,.055,.158,.062,metal);
        box(cradle,1.028,.247,.089,.071,.082,jacket);
        box(cradle,.892,.243,.066,.035,.057,jacket);
        box(cradle-e*.023,.951,.247,.035,.104,.053,jacket);
        box(cradle+e*.039,.95,.245,.011,.107,.023,metal);
        box(cradle+e*.019,.971,.246,.009,.047,.018,chromed);
        box(cradle+e*.011,.943,.247,.016,.014,.019,metal);
        for(let j=0;j<6;j++)box(cradle-e*.025,.923+.012*j,.274,.03,.004,.003,dark);
        box(cradle,.872,.205,.084,.054,.126,blue);
        const points=[[cradle,.877,.225],[cradle-e*.036,.564,.26],[cradle-e*.138,.315,.26],
          [cradle-e*.283,.393,.23],[cradle-e*.345,1.058,.135],[cradle-e*.268,1.631,.054],
          [cradle-e*.147,1.76,.017],[cradle,1.73,.008],[x-e*.31,1.67,.01]];
        const path=new T.CatmullRomCurve3(points.map(p=>new T.Vector3(...at(...p))));
        const hose=new T.TubeGeometry(path,36,.018,7,false);
        for(const index of hose.index.array){
          const v=hose.attributes.position;rubber.push(v.getX(index),v.getY(index),v.getZ(index));
        }
        hose.dispose();
        for(const end of [0,1]){
          const dir=end?-1:1;
          const pivot=path.getPointAt(end);
          const next=path.getPointAt(end+dir*.06);
          const normal=next.clone().sub(pivot).normalize();
          const tangent=new T.Vector3(0,0,1).cross(normal).normalize(),cross=normal.clone().cross(tangent);
          const profiles=end?[[.018,.024],[.065,.028],[.068,.037],[.082,.037],[.088,.029],[.121,.026],[.124,.021]]:
            [[.014,.028],[.04,.03],[.047,.039],[.06,.039],[.07,.026],[.102,.028],[.106,.031],[.115,.031],[.12,.026],[.141,.026],[.143,.019]];
          const pt=(v,j)=>path.getPointAt(end+dir*v[0]/path.getLength())
            .addScaledVector(tangent,v[1]*Math.cos(j*Math.PI/5)).addScaledVector(cross,v[1]*Math.sin(j*Math.PI/5)).toArray();
          for(let j=0;j<10;j++)for(let k=1;k<profiles.length;k++){
            const a=profiles[k-1],b=profiles[k];
            quad([pt(a,j),pt(a,j+1),pt(b,j+1),pt(b,j)],[[0,0],[1,0],[1,1],[0,1]],k===4?dark:k%2?metal:chromed,false);
          }
        }
        for(const side of [-1,1]){
          box(u+1.55*e,.463,.48*side,.114,.637,.114,yellow);
          box(u+1.55*e,.721,.48*side,.117,.052,.117,white);
        }
      }
    }
    const geometry=own(new T.BufferGeometry());
    geometry.setAttribute('position',new T.Float32BufferAttribute(rubber,3));
    geometry.computeVertexNormals();scene.add(new T.Mesh(geometry,hoseColor));
  }
  window.GosterMarket={build,allows,forecourt,receipt:front+1.73,cooler:front+extension+2.97};
})();
