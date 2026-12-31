// Metres, with +Y up. The 1.8 km ring is laid out once. Each local group
// wraps beyond the camera frustum, including the reflected image.
import {stations,sail} from './excursions.js';
const tau=2*Math.PI,water=-18;
const color=(c,v)=>c.map(x=>x*v);
const stone=[.425,.327,.258],umber=[.194,.104,.062],tile=[.572,.178,.086],milk=[.826,.761,.621],
  soot=[.088,.071,.061],gilt=[.897,.539,.159],lacquer=[.646,.122,.037],glass=[.138,.146,.128];
function lathe(b,x,z,profile,c,n=14,decor){
  for(let i=0;i<n;i++){
    const angle=i*tau/n,a=Math.cos(angle),d=Math.sin(angle);
    const u=Math.cos(angle+tau/n),v=Math.sin(angle+tau/n);
    for(let j=1;j<profile.length;j++){
      const [y0,r0]=profile[j-1],[y1,r1]=profile[j];
      const t=decor?.(i,j)??c;
      b.face([x+r0*a,y0,z+r0*d],[x+r0*u,y0,z+r0*v],[x+r1*u,y1,z+r1*v],[x+r1*a,y1,z+r1*d],
        color(t,.78+.251*a+.09*d));
    }
  }
}
function ribbon(b,p,q,size,c){
  const [x,y,z]=p,[u,v,w]=q,l=size/Math.max(.00001,Math.hypot(u-x,v-y));
  const dx=(v-y)*l,dy=(x-u)*l;
  b.face([x+dx,y+dy,z],[u+dx,v+dy,w],[u-dx,v-dy,w],[x-dx,y-dy,z],c);
}
function land(b,x,z,width,thick,h,rng,c=stone){
  const n=82,phase=rng()*tau,ring=[];
  let last,first;
  for(let i=0;i<=n;i++){
    const a=i*tau/n;
    const R=1+.138*Math.sin(3*a+phase)+.097*Math.sin(5*a+.4)+.054*Math.sin(11*a)+.019*Math.sin(23*a);
    const r=width*.5*R*Math.cos(a),q=thick*.5*R*Math.sin(a);
    const p=i===n?first:[[x+r,water,z+q],[x+r*.943,water+.27+rng()*.4,z+q*.961],
      [x+.816*r,water+h*(.39+rng()*.242),z+.792*q],[x+.741*r,water+h,z+.719*q],[x,water+h,z]];
    ring.push(p);
    if(!i)first=p;
    if(last)for(let j=0;j<4;j++)b.face(last[j],p[j],p[j+1],last[j+1],color(j>1?[.127,.159,.078]:c,
      .586+.11*Math.cos(a)+rng()*.206+.042*j));
    if(i<n){
      for(let j=0;j<4;j++){
        const d=.66+.304*rng(),s=width*.0075*(.252+1.71*rng());
        // Anchor stones and roots on the same interpolated strip as the
        // shoreline. An approximate radial slope left gaps under trees.
        const j0=d<.804?3:d<.952?2:1;
        const radius=[1,.952,.804,.73];
        const blend=Math.min(1,Math.max(0,(d-radius[j0])/(radius[j0-1]-radius[j0])));
        const [X,Y,Z]=p[j0].map((v,k)=>v+(p[j0-1][k]-v)*blend);
        const f=color(c,.48+.388*rng());
        const bot=[X-s,Y-.94,Z],l=[X-s*.767,Y+.47*s,Z-s],m=[X+.564*s,Y+.852*s,Z+.236*s],t=[X+1.52*s,Y-.77,Z-.4*s];
        b.tri(bot,l,m,f);b.tri(m,t,bot,color(f,.61));
        b.tri(l,[X+1.32*s,Y-.55,Z-.527*s],m,color(f,1.29));
        if(d<.91&&Z>z){
          const rise=.72+s*(1.69+rng()*2.54),spread=.796+rng()*.71;
          if((i+j)%3===0)b.tree(X,Y-.135,Z,rise,4+(j+i)%4,1.17,spread*.818);
        }
      }
    }
    last=p;
  }
  // Root a row on the back slope by interpolating the exact two
  // triangles emitted by district.face. A circular estimate can put a
  // tree over empty water where the eroded shore curves inwards.
  function rear(xRatio,rise){
    const side=n*(1-Math.acos(xRatio)/tau),i=Math.floor(side),u=side-i;
    const a=ring[i],b=ring[i+1],v=rise;
    const root=a[2].map((x,k)=>x*(1-Math.max(u,v))+b[2][k]*Math.max(0,u-v)+
      b[3][k]*Math.min(u,v)+a[3][k]*Math.max(0,v-u));
    root[1]-=.18;
    return root;
  }
  return {y:water+h,rear};
}
function shrine(b){
  const red=[.739,.145,.046],slate=[.106,.125,.105];
  const d=-.07;
  for(let side of [-1,1]){
    const x=side*4.66;
    lathe(b,x,d,[[-18,.61],[-16.6,.6],[-16.55,.44],[-5.59,.359],[-5.43,.645],[-5.19,.645]],red,18,
      (_,j)=>j<3||j>3?soot:red);
    lathe(b,x,d,[[-15.86,.461],[-15.65,.461]],gilt);
  }
  b.beam(0,-7.76,d,12.48,.483,.635,red);
  b.beam(0,-6.44,d,1.123,1.98,.373,gilt);
  b.beam(0,-6.44,.177,.87,1.721,.122,soot);
  for(const [h,c,w]of [[-5.212,red,.311],[-4.759,slate,.172]]){
    for(let i=-16;i<16;i++){
      const end=s=>[s*.476,h+.737*(s/16)**4,.461];
      const l=end(i),r=end(i+1);
      ribbon(b,l,r,w,c);
      b.face([l[0],l[1]+w,l[2]],[r[0],r[1]+w,r[2]],[r[0],r[1]+w,-.64],[l[0],l[1]+w,-.64],color(c,1.14));
    }
  }
  for(let i=-12;i<12;i++){
    const point=s=>[s*.35,-8.32-.65*(1-(s/12)**2),.039];
    ribbon(b,point(i),point(i+1),.042,stone);
    if(i%3===0){
      const p=point(i);
      ribbon(b,p,[p[0]+.144,p[1]-.54,p[2]],.091,milk);
    }
  }
}
function pagoda(b,rng){
  const {y,rear}=land(b,0,0,68,52,4,rng);
  b.beam(0,y+.77,0,16,1.54,15,stone);
  for(let k=0;k<5;k++){
    const p=y+1.55+k*4.97,a=6.18-.53*k;
    b.beam(0,p+2.14,0,a*1.62,4.28,a*1.62,milk);
    for(let i=-3;i<=3;i++){
      const x=i*a*.27;
      b.beam(x,p+1.85,a*.81,.19,3.7,.28,lacquer);
      b.beam(a*.81,p+1.85,x,.28,3.7,.19,lacquer);
      if(i<3)b.beam(x+a*.135,p+1.67,a*.826,a*.18,1.54,.093,glass);
      b.beam(x,p+.63,a,.112,1.26,.112,lacquer);
    }
    b.beam(0,p+.20,0,2*a,.36,2*a,lacquer);
    for(const v of [.64,1.17])b.beam(0,p+v,a,2*a,.13,.157,lacquer);
    // Four hip roofs with lifted eaves and a separate copper drip edge.
    for(let f=0;f<4;f++){
      const q=(x,l,d)=>[x*Math.cos(f*tau/4)-d*Math.sin(f*tau/4),l,x*Math.sin(f*tau/4)+d*Math.cos(f*tau/4)];
      const proj=(i,j)=>{
        const t=i/10,h=j/4,r=a*(1.256-.686*h);
        return q(t*r,p+3.032+1.94*h*h+.648*t**6*(1-h),r);
      };
      for(let i=-10;i<10;i++){
        for(let j=0;j<4;j++)b.face(proj(i,j),proj(i+1,j),proj(i+1,j+1),proj(i,j+1),
          color([.172,.188,.164],(1+j*.083)*(.73+.23*Math.cos(f*tau/4))));
        ribbon(b,proj(i,0),proj(i+1,0),.111,gilt);
      }
    }
  }
  const p=y+1.55+5*4.97;
  lathe(b,0,0,[[p-1.,1.82],[p+.2,.42],[p+5.74,.109],[p+6.36,0]],gilt);
  for(let i=0;i<8;i++)lathe(b,0,0,[[p+i*.61,.371],[p+i*.61+.14,.813],[p+i*.61+.31,.391]],gilt,10);
  for(let i=0;i<28;i++){
    const at=(i%2?1:-1)*(.32+.56*(Math.floor(i/2)+.73*rng())/14);
    b.tree(...rear(at,.13+.8*rng()),6+8*rng(),4+i%4,1.79,.634);
  }
}
function palms(b,rng){
  const bark=[.229,.109,.063],leaf=[.133,.137,.046],sand=[.642,.367,.18];
  for(let j=0;j<6;j++){
    const tx=j*.19+rng()*23-11,z=rng()*9-4;
    const base=-8.-rng()*1.6;
    const h=7.5+rng()*10.,bend=(rng()-.5)*2.36;
    const x=tx+bend,top=base+h;
    // The foot rests on a small sand hummock. Project a low sun shadow
    // toward the observer along the same slope.
    for(let i=0;i<16;i++){
      const path=k=>[tx+3.2*Math.sin(k*tau/16),base-.362,z+2.47*Math.cos(k*tau/16)];
      b.tri([tx,base+.22,z],path(i),path(i+1),color(sand,.792+.103*Math.cos(i*tau/16)));
    }
    b.face([tx-.503,base+.123,z],[tx+.453,base+.14,z],[x+4.06,base+.068,z+4.99],[x+3.42,base+.068,z+4.99],color(sand,.651));
    for(let i=0;i<15;i++){
      const q=tx+rng()*6-3;
      b.tri([q-.244,base,z+.35],[q+.241,base,z+.35],[q+(rng()-.5)*2.36,base+rng()*.9,z+.85],color(bark,.812+rng()*.783));
    }
    for(let k=0;k<12;k++){
      const part=u=>[tx+bend*u*u,base+h*u,z];
      ribbon(b,part(k/12),part((k+1)/12),.281-.129*k/12,color(bark,.67+rng()*.358));
    }
    for(let i=0;i<20;i++){
      const a=tau*i/20,dx=Math.cos(a),dz=Math.sin(a);
      const r=2.68+rng()*2,dy=1.21+rng()*2.64,fall=i%2?4.8:1.99;
      const mid=t=>[x+r*t*dx,top+dy*t-fall*t*t,z+r*t*dz];
      const f=color(leaf,.635+rng()*.758);
      for(let k=0;k<8;k++){
        const u=k/8,p=mid(u),q=mid(u+.125),a=.36*Math.sin(u*3.142);
        const side=s=>[q[0]+.21*dx+a*s*dz,q[1]-.381-.12*rng(),q[2]+.21*dz-a*s*dx];
        ribbon(b,p,q,.041,umber);
        b.tri(p,q,side(-1),f);b.tri(p,q,side(1),color(f,.73));
      }
    }
  }
}
function temple(b,rng){
  const c=[.632,.381,.198];
  for(let i=-4;i<=4;i++){
    const h=i<1?7.84:rng()*5+1,x=i*5;
    lathe(b,x,2,[[-10.,1.027],[-9.53,1.16],[-9.23,.8],[-9.14+h,.724],[-8.375+h,.973],
      [-8.15+h,1.18],[-7.97+h,1.19],[-7.92+h,.01]],c,16);
    b.beam(x,-9.9,2.18,3.796,.67,3.66,stone);
    for(let j=0;j<6;j++){
      const span=.642+rng()*1.71;
      b.beam(x+rng()*8-4,-10.52,2+rng()*5,span,.416+rng()*1.8,span*.689,color(c,.61+rng()*.4));
    }
  }
  b.beam(-10,.45,2,22.19,1.06,2.37,[.751,.533,.319]);
}
function belfry(b,x,y,z){
  const wall=[.848,.713,.517];
  b.beam(x,y+7.6,z,13.86,15.21,14.22,wall);
  for(let row=0;row<3;row++)for(let col=-1;col<=1;col++)
    b.beam(x+col*4.17,y+2.56+4*row,z+7.151,1.56,3,.14,row===1?gilt:soot);
  for(let i=0;i<4;i++)b.beam(x-6.32+i*4.21,y+7.31,z+7.157,.61,14.6,.397,milk);
  lathe(b,x,z,[[y+15,7.34],[y+15.65,7.34],[y+15.75,6.7],[y+18.7,6.7],[y+18.97,7.28]],milk,36);
  const shell=[];
  for(let i=0;i<=16;i++){
    const a=i*Math.PI/32;
    shell.push([y+18.97+Math.sin(a)*7.415,Math.cos(a)*6.87]);
  }
  lathe(b,x,z,shell,gilt,60,(i,j)=>i%6===0?milk:(j+i%3)%6<2?gilt:[.228,.39,.243]);
  lathe(b,x,z,[[y+26,1.18],[y+27.68,1.18],[y+29,0]],milk);
  b.beam(x,y+29.581,z,.208,2.1,.21,soot);
  b.beam(x,y+29.995,z,1.21,.152,.213,soot);
  b.beam(x+11,y+10.14,z,5.21,20.31,6.02,wall);
  b.beam(x+11,y+20.26,z,6.04,.79,6.83,milk);
  for(const sx of [-1,1])for(const sz of [-1,1])
    b.beam(x+11+sx*2.2,y+22.97,z+sz*2.57,.95,4.62,.93,wall);
  b.beam(x+11,y+25.28,z,5.83,.68,6.61,milk);
  lathe(b,x+11,z,[[y+25.54,3.094],[y+26.81,2.76],[y+28.42,1.74],[y+29.12,.281]],tile,16);
}
function coast(b,rng,church){
  const slab=[.431,.328,.244];
  const palette=[milk,[.93,.714,.485],[.759,.47,.355],[.443,.487,.369],[.766,.711,.656]];
  land(b,0,0,176,71,4.88,rng);
  const row=(level,start,count,z)=>{
    for(let i=0;i<count;i++){
      const x=start+i*9.74,h=8.2+3.4*Math.floor(rng()*5)+level+3.44*Math.sin(x*.118);
      const c=color(palette[Math.floor(rng()*5)],.55+rng()*.301);
      b.beam(x,-17+h/2,z,9.38,h,8.52,c);
      b.beam(x,h-17,z,9.63,.41,8.85,rng()>.36?tile:milk);
      for(let j=-1;j<2;j++)for(let s=0;s<3;s++){
        const y=h-19.1-3.35*s;
        if(y<-13.252)continue;
        b.beam(x+j*2.684,y,z+4.3,1.19,1.86,.2,j===1&&i%3===0?gilt:glass);
        if(s===0)b.beam(x+j*2.684,y-1.,z+4.55,1.79,.155,.876,milk);
      }
      if(rng()>.35)b.beam(x+2,h-15.418,z,2.16,3,3.37,slab);
    }
  };
  row(13,-45.62,10,-11.73);
  for(let k=0;k<61;k++)b.tree(122*rng()-61,-16.,-15-rng()*9,11.+rng()*23.,6,1.14,.314);
  if(church){
    row(2,-35,3,1.2);row(1,22,2,2);
    belfry(b,-2,-13.37,1.31);
  }else row(1,-33,8,1.18);
  b.beam(0,-15.72,23.31,83.,4.63,5.87,slab);
  for(let i=-5;i<=5;i++){
    const x=i*7.72;
    b.beam(x,-15.79,26.32,5.48,1.85,.334,soot);
    for(let j=-4;j<4;j++){
      const p=n=>[x+2.76*Math.sin(n*.392699),-14.95+1.23*Math.cos(n*.392699),26.57];
      b.tri([x,-15,26.55],p(j),p(j+1),soot);
    }
  }
  for(const s of [-1,1])for(let i=0;i<5;i++){
    const x=s*(42+i*1.52);
    b.tree(x,-16.46,rng()*14-6,7.7+rng()*12.6,1,.85,.192);
  }
}
function chalet(b,rng){
  const {y,rear}=land(b,0,0,99,43,3.59,rng,[.504,.456,.42]);
  const snow=[.848,.809,.847];
  for(const [i,x] of [-16,-1,13].entries()){
    const z=-4.61+rng()*7.42,w=3.56+rng()*1.61,e=y+4.816+rng()*2.407,top=e+3.648;
    const wood=color(umber,.896+rng()*.381);
    b.beam(x,y+1.217,z,2*w,3.18,7.18,milk);
    b.beam(x,(e+y+2.76)/2,z,2*w,e-y-2.76,7.214,wood);
    b.tri([x-w,e,z+3.62],[x+w,e,z+3.62],[x,top,z+3.62],wood);
    for(const s of [-1,1]){
      const end=x+s*(w+.91);
      b.face([x,top,z-4.66],[end,e-.441,z-4.66],[end,e-.441,z+4.92],[x,top,z+4.92],snow);
      ribbon(b,[x,top,z+4.92],[end,e-.441,z+4.92],.182,soot);
      b.beam(x+s*w*.94,(e+y)*.5,z+4.453,.199,e-y,.209,stone);
      for(let j=0;j<2;j++){
        const a=x+s*w*.644,h=y+1.85+j*3.213;
        b.beam(a,h,z+3.65,1.57,1.78,.167,soot);
        b.beam(a,h,z+3.761,1.34,1.58,.093,i===1||j===1?gilt:glass);
        b.beam(a,h,z+3.832,.126,1.634,.065,wood);
        b.beam(a,h,z+3.851,1.365,.121,.064,wood);
      }
    }
    b.beam(x,y+1.38,z+3.6,1.713,2.76,.207,umber);
    b.beam(x,y+3.96,z+4.69,2*w,.18,.341,stone);
    b.beam(x,y+2.886,z+4.31,2.13*w,.34,1.59,umber);
    for(let j=-7;j<=7;j++)b.beam(x+j*w/7,y+3.537,z+4.67,.111,1.154,.164,wood);
    b.beam(x-w*.581,top-.414,z+.96,.78,4.196,.79,stone);
    b.beam(x-w*.581,top+1.756,z+.96,1.022,.293,.988,snow);
    for(let j=0;j<3;j++)b.beam(x,y+.23-j*.228,z+4.28+j*.366,1.93,.291,.44,stone);
  }
  for(let i=0;i<42;i++){
    b.tree(...rear((i/41-.5)*1.836,.47+.36*Math.sin(i*1.829)),7+rng()*12,i&3,1.34,.452);
  }
}
function piers(b,rng){
  for(let i=0;i<9;i++){
    const x=-22+i*5.5;
    b.beam(x,-18,1,2,21,3.72,stone);
    b.beam(x,-7.4,1,3.2,1.13,3.96,stone);
    b.beam(x,-6.91,1,5.5,.71,4.14,stone);
    // Continuous parapets and a steel handrail, with the anchors in
    // the rockwork below the lower edge of the carriage window.
    for(const z of [2.89,-.89]){
      b.beam(x,-6.08,z,.118,1.064,.149,soot);
      b.beam(x,-5.58,z,5.5,.097,.122,soot);
    }
    for(let j=0;j<5;j++)b.tree(x+rng()*4,-17.32,-5-rng()*5,7+rng()*10,4+(i+j)%4,1.4,.879);
  }
}
function pylon(b){
  b.beam(0,-3.61,0,.68,26.54,.65,glass);
  // Carriages clamp to the underside of each cable. The crossarm is
  // above the moving hangers and ends just inside the cable guides.
  b.beam(0,9.57,0,1.45,.39,5.98,soot);
  for(const z of [-2.5,2.5])b.beam(0,9.26,z,.823,.328,.24,glass);
  b.beam(0,9.866,0,1.82,.241,2.5,glass);
  b.beam(0,-17.4,0,2.92,1.56,3.05,stone);
}
function lift(b){
  b.beam(0,7.43,0,.112,3.18,.17,soot);
  b.beam(0,8.96,0,.67,.167,.247,soot);
  b.beam(0,5.77,0,3.074,.345,2.14,soot);
  b.beam(0,4.92,0,2.918,1.47,1.91,glass);
  b.beam(0,3.717,0,2.96,.99,1.992,lacquer);
  b.beam(0,3.172,0,2.44,.153,1.76,soot);
  for(let j=-1;j<=1;j++)b.beam(j*1.409,4.92,.964,.083,1.45,.095,stone);
}
function lighthouse(b,rng){
  const {y}=land(b,0,0,31,32,3.55,rng);
  lathe(b,0,0,[[y,3.56],[y+4,3.17],[y+6.32,3.032],[y+14.3,2.45],
    [y+17.55,2.14],[y+18,3.15],[y+18.34,3.18],[y+18.66,1.95],[y+21.34,1.95],[y+21.49,2.61],
    [y+23.45,.081]],milk,20,(_,i)=>i===3?tile:i===8?[1,.741,.298]:i>4?soot:milk);
  for(let i=-1;i<2;i++)b.beam(0,y+10.6+i*4,2.69,.63,1.11,.941,glass);
  b.house(-6.9,y-1.57,-1,5.5,5.35,milk,true);
}
export function sights(scene,material,district,sequence,world=window.gosterWorld){
  const rng=sequence(21251);
  const places=Array.from({length:12},()=>[]);
  const prototypes=new Map();
  function add(place,pan,range,make,span,speed=1,height=0,mirror=true,name){
    let piece=prototypes.get(name)?.clone();
    if(!piece){
      const b=district();
      make(b,rng);
      piece=b.build(material);
      if(name)prototypes.set(name,piece);
    }
    piece.visible=false;
    scene.add(piece);
    if(mirror)piece.layers.enable(1);
    places[place].push({pan,range,piece,span,speed,height});
  }
  add(0,974,279,lighthouse,21);
  for(const [p,pan,z] of [[0,371,124],[0,1381,105],[5,76,97],[5,680,171],[5,1090,127],[5,1550,86]])
    add(p,pan,z,sail,12,1,.136);
  add(1,97,204,pagoda,45);
  for(const pan of [333,795,1402])add(1,pan,123,shrine,14);
  add(1,1041,231,pagoda,45);
  for(const pan of [92,843,1420])add(2,pan,236,chalet,66);
  for(let i=0;i<9;i++){
    const t=i*200;
    add(2,t+44,163,pylon,8);
    add(2,t+144,160.5,lift,8,2/3);
    add(2,t-15,165.5,lift,8,4/3);
  }
  add(2,0,160.5,b=>{for(const z of [0,-5])b.beam(0,9,z,716,.086,.085,soot);},300,0);
  if(!world){
    for(let i=0;i<12;i++)add(3,75+i*150,62+67*rng(),palms,41,1,0,false);
    for(let i=0;i<4;i++)add(3,190+i*450,198,temple,48,1,0,false);
  }
  if(!world)for(const pan of [136,525,1070,1660])add(4,pan,62,piers,41,1,0,false);
  if(!world)for(const pan of [108,651,1195,1640])add(5,pan,259,(b,rng)=>coast(b,rng,pan===108||pan===1195),82);
  if(world)stations(add);
  let old=-1;
  return (place,distance,time,ride)=>{
    if(place!==old){
      if(old>=0)for(const {piece} of places[old])piece.visible=false;
      old=place;
    }
    for(const {piece,pan,range,span,speed,height} of places[place]){
      const x=pan-speed*distance;
      const shore=place===3&&speed===0;
      piece.position.set(shore?pan-337*ride:x-1800*Math.floor(x/1800+.5),height*Math.sin(23*tau*time/144+pan),-range);
      piece.visible=piece.position.x<range*.975+span&&piece.position.x>-(range*1.91+span);
    }
  };
}
