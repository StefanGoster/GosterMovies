// Foreground sets share the carriage's metres, river level and directional
// movement. Repeated details are assembled once and reuse the same geometry.
const water=-18,tau=2*Math.PI;
const dye=(c,m)=>c.map(k=>k*m);
const dark=[.079,.061,.055],wood=[.353,.164,.066],brass=[.909,.549,.151],ivory=[.928,.85,.667];
function cable(b,a,z,w,c=dark){
  const dx=z[0]-a[0],dy=z[1]-a[1],e=w/Math.max(.0001,Math.hypot(dx,dy));
  const p=(u,t)=>[u[0]+dy*e*t,u[1]-dx*e*t,u[2]];
  b.face(p(a,-1),p(a,1),p(z,1),p(z,-1),c);
}

// Swept sheer line with individually shaded strakes and a dark gunwale.
// Every hull extends below the waterline to allow a little heave.
function hull(b,w,d,h,c,up=.22,mid=0,transom=false){
  function rail(i,level,s){
    const t=i/16;
    const beam=transom?(1-((t+1)*.5)**3.56)**.682:(1-Math.pow(Math.abs(t),3.1))**.56;
    return [mid+t*w*(.446+.054*level),water-.21+(h+.21)*level+up*h*level*t**4,
      s*d*.5*beam*Math.sqrt(.4+.6*level)];
  }
  for(let i=-16;i<16;i++){
    for(const s of [-1,1])for(let j=0;j<5;j++){
      const pt=(x,y)=>rail(i+x,(j+y)*.2,s);
      b.face(pt(0,0),pt(1,0),pt(1,1),pt(0,1),dye(j===4?dark:c,.73+.097*j+.11*Math.cos(i*.24)));
    }
    b.face(rail(i,1,-1),rail(i+1,1,-1),rail(i+1,1,1),rail(i,1,1),dye(wood,.81));
  }
  if(transom)b.face(rail(-16,0,-1),rail(-16,0,1),rail(-16,1,1),rail(-16,1,-1),c);
  for(let s=0;s<4;s++){
    const t=(.399+s*.211)*w,z=d*(.526+.286*s);
    b.tri([mid-.36*w,water+.012,z*.53],[mid-t,water+.012,z],[mid-.92*t,water+.022,z+.244],dye(ivory,.81-s*.114));
  }
}
// The working envelope is based on the published dimensions of a
// Beneteau Oceanis 34.1. Use a broad transom, a narrower waterline,
// a real keel and two curved sails. The motion is shared by the whole rig.
export function sail(b,rng){
  const stripe=rng()<.4?[.614,.181,.096]:[.096,.162,.175];
  const deck=water+1.16,mast=.74,peak=water+15.57;
  hull(b,10.77,3.57,1.16,ivory,.14,0,true);
  b.beam(-.17,water-.79,0,1.81,1.42,.37,dark);
  b.beam(-.46,deck+.269,0,4.48,.61,2.51,ivory);
  b.beam(-.662,deck+.577,0,3.85,.086,2.647,ivory);
  for(const side of [-1,1]){
    for(const x of [-1.934,-.727,.377])b.beam(x,deck+.377,1.264*side,.878,.256,.046,dark);
    for(let i=0;i<16;i++){
      const x=i/16;
      const pt=(u,v)=>[(u-.5)*10.77,deck+.09+.088*u*u+v,side*1.761*(1-u**3.56)**.682];
      cable(b,pt(x,.59),pt(x+.0625,.59),.016,dark);
      if(!(i%3))cable(b,pt(x,0),pt(x,.59),.024,ivory);
    }
    cable(b,[mast,peak-.981,0],[-.72,deck+.134,side*1.612],.013,dark);
  }
  b.beam(mast,(deck+peak)*.5,0,.119,peak-deck,.117,ivory);
  b.beam(mast-2.309,deck+1.777,.055,4.618,.118,.134,wood);
  cable(b,[mast,peak-.256,0],[-5.31,deck+.18,0],.013,dark);
  cable(b,[mast,peak-.791,0],[5.342,deck+.17,0],.019,dark);
  for(const main of [true,false]){
    const cloth=(i,j)=>{
      const t=i/13,v=j/17;
      const width=(1-v)*4.535+.025,belly=Math.sin(t*Math.PI)*width*.144;
      const x=main?mast-.051-width*t:mast+.069+width*(1-t*.982);
      const y=main?deck+1.851+v*12.234+.08*t*(1-v):
        deck+.371+v*13.086+.99*t*(1-v);
      return [x,y,.073+(main?.082:.128)*width*t+belly];
    };
    for(let j=0;j<17;j++)for(let i=0;i<13;i++){
      const seam=j===13&&!main||j===1&&main;
      const tone=.939+.081*Math.sin(i*.28)+.038*Math.cos(j*2.3)-(main?0:.13);
      b.face(cloth(i,j),cloth(i+1,j),cloth(i+1,j+1),cloth(i,j+1),dye(seam?stripe:ivory,tone));
    }
  }
  b.tri([mast,peak-.29,0],[mast,peak-.766,0],[mast-1.246,peak-.46,.222],stripe);
}

function barge(b){
  hull(b,20.5,4,1.22,wood,1.04);
  const y=water+1.21;
  for(const s of [-1,1]){
    cable(b,[s*9.8,y+1.,0],[s*10.485,y+2.83,0],.117,wood);
    cable(b,[s*10.41,y+2.8,0],[s*9.57,y+3.4,0],.142,brass);
    cable(b,[s*7.,y,0],[1.,y+13.1,0],.037);
    cable(b,[s*7.1,y,1.1],[s*10.3,y-1.31,1.67],.119,wood);
  }
  b.beam(-4.61,y+1.06,0,4.64,2.24,2.78,[.574,.373,.146]);
  b.beam(-4.61,y+2.27,0,5.47,.22,3.13,ivory);
  for(let i=0;i<5;i++)b.beam(-6.34+i*.851,y+.984,1.408,.57,1.35,.083,dark);
  b.beam(1,y+6.86,0,.177,13.716,.175,wood);
  b.beam(1,y+13.14,0,11.8,.144,.136,wood);
  b.beam(1,y+3,0,14.648,.161,.145,wood);
  for(const side of [-1,1]){
    for(const i of [-1,1]){
      cable(b,[1+side*5.87,y+13.12,0],[1,y+13.66,0],.031,wood);
      cable(b,[side*7.25+1,y+3,0],[side*8.82,y+.62,i*.7],.034,wood);
      cable(b,[1,y+13.01,0],[side*8.24,y+.388,i*1.16],.032,wood);
    }
    b.beam(side*6.19,y+.26,1.67,3.6,.076,.078,brass);
    for(let i=0;i<7;i++)b.beam(side*(4.59+i*.557),y+.072,1.665,.082,.44,.081,dark);
  }
  const cloth=(i,j)=>{
    const u=i/24,v=j/9,wind=Math.sin(v*Math.PI);
    return [1+(u-.5)*(14.51-v*2.96)-1.493*wind,y+3+10.14*v+.34*Math.sin(u*3.142)*wind,
      .166+wind*(2.52-2.9*(u-.54)**2)];
  };
  for(let i=0;i<24;i++)for(let j=0;j<9;j++){
    const k=dye(ivory,(.752+.082*Math.sin(i*1.57+.5)+j*.024)*(i%8===0?.736:1));
    b.face(cloth(i,j),cloth(i+1,j),cloth(i+1,j+1),cloth(i,j+1),k);
  }
}

function palm(b,rng,x,y,z,h){
  const distant=h>16.8||y<water;
  const bend=rng()*2.63-1.315,phase=tau*rng();
  const stem=(t,a)=>{
    const theta=a*tau/7,r=(.32-.134*t)*(.96+.086*Math.cos(28*t));
    return [x+bend*t*t+r*Math.cos(theta),y+t*h,z+.379*t*t+r*Math.sin(theta)];
  };
  for(let j=0;j<18;j++)for(let i=0;i<7;i++){
    const low=j/18,high=(j+1)/18;
    b.face(stem(low,i),stem(low,i+1),stem(high,i+1),stem(high,i),dye(wood,.688-.4*Math.cos(i*tau/7)+.193*rng()),y);
  }
  for(let f=0;f<19;f+=(distant?2:1)){
    const a=phase+f*2.39996,dx=Math.cos(a),dz=Math.sin(a);
    const length=(3.86+rng()*1.891)*Math.pow(1-f/20,.474);
    const arch=2.76+f*.12,drop=6.1-.302*f;
    const tint=dye(f<4?[.35,.235,.074]:[.198,.23,.059],(.728+rng()*.755)*(1-.258*dx));
    const pt=(t,side,feather=0)=>{
      const spread=(.56+.106*feather)*Math.pow(Math.max(0,Math.sin(Math.PI*t)),.726);
      const r=length*t+Math.abs(side)*(.24+.098*feather);
      return [x+bend+r*dx-side*dz*spread,y+h+t*arch-t*t*drop-Math.abs(side)*(.197+.17*feather),
        z+.379+r*dz+side*dx*spread];
    };
    for(let j=0;j<12;j++){
      const t=j/12,u=(j+1)/12;
      for(const side of [-1,1]){
        b.face(pt(t,0),pt(t,side*.368),pt(u,side*.392),pt(u,0),tint,y);
        b.tri(pt(t,0),pt(u,0),pt(u,side,.29+.641*rng()),dye(tint,side>0?.781:1.067),y);
      }
    }
  }
}
function bar(b,rng){
  const c=[.381,.252,.121],top=water+1.891;
  const sand=(i,j)=>{
    const a=i*tau/63,r=1+.058*Math.sin(a*7)+.071*Math.cos(a*3);
    const width=[43.1,39.5,34.61,28,0][j],z=[15,13.54,10.19,7.83,0][j];
    return [width*r*Math.cos(a),[water-.023,water+.431,water+1.217,top,top][j],z*r*Math.sin(a)];
  };
  for(let i=0;i<63;i++)for(let j=0;j<4;j++)
    b.face(sand(i,j),sand(i+1,j),sand(i+1,j+1),sand(i,j+1),dye(c,.686+.134*j+.17*rng()));
  for(let i=0;i<7;i++){
    const x=i*5.61-19+rng()*5.26,z=rng()*6-3.;
    palm(b,rng,x,top-.214,z,8+9*rng());
    b.tri([x-.68,top+.039,z],[x+.461,top+.036,z],[x+7.81,top+.04,z+4.6],[.183,.111,.038]);
  }
  for(let i=0;i<242;i++){
    const x=rng()*52-26,z=rng()*6-2.46;
    const y=top-.71;
    const k=dye([.247,.236,.072],.607+.647*rng());
    const h=.81+2.673*rng();
    for(let j=-2;j<=2;j++)b.tri([x-.441,y,z],[x+.396,y,z],[x+j*.39,y+h-.187*Math.abs(j),z+.41],k);
  }
}

function palmGrove(b,rng){
  for(let j=0;j<10;j++){
    const tx=rng()*96-48;
    palm(b,rng,tx,water-.8,rng()*14-7,9+rng()*12.1);
  }
  for(let i=0;i<189;i++){
    const x=rng()*116-58,z=rng()*12-7,h=3.4+rng()*3.64;
    const tint=dye([.19,.197,.038],.77+rng()*.62);
    for(let j=0;j<7;j++){
      const top=[x+(rng()-.5)*4,water+h*rng(),z+2.3*rng()];
      b.tri([x-1.281,water-.2,z],[x+1.516,water-.2,z],top,tint);
    }
  }
}

function pletna(b,rng){
  hull(b,8.17,2.01,.91,[.522,.281,.123],.17);
  const stripe=rng()<.58?[.765,.192,.067]:[.139,.364,.244];
  const bend=(x,t)=>[x,water+2.473+.392*(1-t*t),1.108*t];
  for(const s of [-1,1]){
    for(const x of [-2.16,2.24]){
      b.beam(x,water+1.611,s*.841,.077,1.823,.07,wood);
      cable(b,[x,water+2.077,s*.84],[x-.388*Math.sign(x),water+2.521,s*.88],.038,wood);
    }
    cable(b,[-1.7,water+1.82,0],[-3.722,water+.055,s*2.422],.041,wood);
    cable(b,[-3.381,water+.339,s*2.186],[-3.942,water-.082,s*2.64],.097,wood);
    b.beam(.13,water+1.317,.649*s,4.91,.222,.596,wood);
    b.beam(.046,water+.906,.961*s,5.402,.094,.083,brass);
  }
  for(let i=0;i<18;i++){
    const x=-2.596+i*.294,c=i%3?stripe:ivory;
    for(let j=-4;j<4;j++)b.face(bend(x,j/4),bend(x+.294,j/4),bend(x+.294,(j+1)/4),bend(x,(j+1)/4),dye(c,1.32-.096*j));
    b.face(bend(x,1),bend(x+.294,1),[x+.294,water+2.292,1.108],[x,water+2.292,1.108],dye(c,.769));
  }
}
function cruise(b){
  hull(b,35.84,7.81,2.12,[.394,.347,.32],.517);
  for(let i=0;i<3;i++){
    const len=[28.586,24.782,9.62][i],y=water+2.07+i*2.446,x=i===2?5:-1.187;
    b.beam(x,y+1.193,0,len,2.395,6.63,ivory);
    b.beam(x,y+2.432,0,len+1.318,.208,7.176,ivory);
    for(let j=1;j<len/1.508-1;j++)b.beam(x-len*.5+j*1.508,y+1.244,3.332,1.36,1.628,.128,dark);
    for(let j=0;j<len;j+=.944)b.beam(x-len*.5+j,y+2.979,3.54,.07,.97,.081,ivory);
    b.beam(x,y+3.475,3.54,len,.071,.083,ivory);
  }
  for(const sign of [-1,1]){
    b.beam(-4.1,water+7.742,sign*2,3.372,1.813,1.02,[.782,.178,.069]);
    b.beam(-4.1,water+8.713,sign*2,3.581,.31,1.162,dark);
    for(let i=0;i<8;i++){
      const x=-8.1+i*.813;
      b.beam(x,water+5.684,sign*3.367,.762,.47,.646,ivory);
    }
  }
  b.beam(5.23,water+11.18,0,.131,5.442,.141,ivory);
  for(let j=0;j<3;j++)b.beam(5.23,water+10.846+.99*j,0,3.5-j*.62,.131,.14,ivory);
}
function junk(b){
  hull(b,26.6,5.3,1.93,[.32,.107,.038],.72);
  for(const s of [-1,1]){
    b.beam(0,water+1.536,s*2.69,16,.136,.08,brass);
    for(let j=0;j<26;j++)b.beam(j*.789-10.1,water+2.236,s*2.244,.097,.987,.117,dark);
    b.beam(.011,water+2.774,s*2.244,20.686,.122,.169,wood);
  }
  b.beam(-4.3,water+3.219,.147,10.6,2.378,4.062,wood);
  b.beam(-4.3,water+4.534,.147,11.916,.341,4.878,dark);
  for(let i=0;i<8;i++){
    const x=-8.73+i*1.277;
    b.beam(x,water+3.37,2.23,1.022,1.267,.177,i%3===1?brass:dark);
    b.beam(x,water+3.36,2.372,.097,1.311,.122,wood);
  }
  for(const [mast,height,spread,n] of [[-7,15,7.84,7],[1.56,24,10.1,10],[9,13,6,6]]){
    b.beam(mast,water+height*.5,0,.201,height,.217,wood);
    const pt=(i,j)=>{
      const u=i/8,t=j/n;
      const width=spread*(1.013-.37*t*t);
      const x=mast+1.05-(1-u)*width+(.65-1.31*t)*Math.sin(t*Math.PI);
      return [x,water+5.54+(height-6.21)*t+(.667+.171*height)*(1-u)*(.321+t*.752),
        .181+Math.sin(Math.PI*u)*1.419+.121*Math.sin(j*tau)];
    };
    for(let i=0;i<8;i++)for(let j=0;j<n;j++){
      const c=dye([.854,.29,.091],.77+.278*Math.sin(i*.461)+.271*j/n);
      b.face(pt(i,j),pt(i+1,j),pt(i+1,j+1),pt(i,j+1),c);
      cable(b,pt(i,j),pt(i+1,j),.078,dark);
      if(j===n-1)cable(b,pt(i,n),pt(i+1,n),.086,dark);
    }
    cable(b,pt(0,0),[mast-1,water+2.15,0],.043,wood);
    cable(b,pt(0,n),[mast-2,water+2.6,-1.35],.027,wood);
    cable(b,pt(8,n),[mast+2,water+1.667,0],.026,dark);
  }
}
function rorbu(b,rng){
  const trim=[.749,.68,.53],light=[1.502,.807,.317];
  function cabin(x,z,w,h,bright){
    const y=water+2.513,red=dye(rng()<.124?[.747,.413,.189]:[.504,.106,.056],.769+.482*rng());
    for(const s of [-1,1]){
      for(let i=0;i<=5;i++)b.beam(x+s*w*.922,water+.978,z-4.5+i*2.64,.33,3.31,.333,dark);
      b.beam(x+s*w*.922,water+2.328,z+2,.363,.36,13.822,wood);
    }
    b.beam(x,y,z+1.325,2*w+.846,.313,14.438,dye(wood,.65));
    b.beam(x,y+h*.5,z,2*w,h,11.216,red);
    const roof=y+h+.791*w,front=z+5.613;
    b.tri([x-w,y+h,front],[x+w,y+h,front],[x,roof,front],red);
    for(const s of [-1,1]){
      const edge=x+s*(w+.568);
      b.face([x,roof,z-6.12],[x,roof,z+6.312],[edge,y+h-.436,z+6.312],[edge,y+h-.436,z-6.12],dye(dark,1.71));
      cable(b,[x,roof,z+6.319],[edge,y+h-.436,z+6.319],.115,trim);
      b.beam(x+s*w,y+h*.5,front,.19,h,.224,trim);
    }
    for(let i=-12;i<=12;i++){
      const dy=h+.748*w*(1-Math.abs(i/12));
      b.beam(x+w*i/12,y+.5*dy,front+.033,.067,dy,.068,dye(red,.584+.233*rng()));
    }
    for(const j of [-1,0,1]){
      const ux=x+j*w*.6,uy=y+(j===0?h+.43:1.99);
      b.beam(ux,uy,front+.103,1.307,1.514,.111,trim);
      b.beam(ux,uy,front+.189,1.079,1.327,.097,bright||j<1?dye(light,.678+rng()*.297):dark);
      b.beam(ux,uy,front+.252,.066,1.391,.061,wood);
      b.beam(ux,uy+.114,front+.275,1.102,.074,.062,wood);
    }
    b.beam(x,y+1.323,front+.17,1.316,2.646,.129,dark);
    b.beam(x+w*.5,roof-.47,z-.46,.825,2.53,.799,wood);
    b.beam(x+w*.5,roof+.85,z-.46,.971,.169,1.021,dark);
  }
  const span=rng()<.51?2:1;
  for(let i=-span;i<=2;i++){
    const z=.58*rng()-.39;
    cabin(i*10.33,z,3.416+.785*rng(),3.837+1.313*rng(),i%2===0);
  }
  for(let i=0;i<32;i++){
    const x=i*1.62-25;
    b.beam(x,water+2.429,9.8,1.605,.312,4.431,wood);
    if(i%2===0)b.beam(x,water+1.289,11.431,.392,3.416,.39,dark);
  }
  for(const x of [-23,13]){
    b.beam(x,water+5.22,10,.126,5.92,.126,dark);
    b.beam(x,water+8.25,10,.526,.764,.436,light);
    b.beam(x,water+8.74,10,.775,.106,.59,dark);
  }
}

export function stations(add){
  for(const [i,x] of [52,337,572,864,1237,1454,1693].entries())add(6,x,i%2?144:99,pletna,11,1,.045,true,'pletna'+i%2);
  for(const [i,x] of [89,619,1172,1571].entries())add(7,x,i%2?272:163,cruise,37,1,.103,true,'ferry');
  for(const [i,x] of [96,391,786,1336,1621].entries())add(10,x,[123,238,93,167,296][i],junk,29,1,.118,true,'junk');
  for(const [i,x] of [368,908,1474].entries())add(10,x,377-i*50,junk,32,1,.127,true,'junk');
  for(const [i,x] of [108,450,742,1052,1431,1614].entries())add(11,x,i%2?178:104,rorbu,36,1,0,true,'cabins'+i%3);
  for(const [i,x] of [159,580,980,1514].entries())add(11,x,i%2?92:63,b=>hull(b,8.14,2.27,1.16,wood,.41),10,1,.063,true,'skiff');
  for(const [j,x] of [-874,-786,-691,-530,-352,-265,-90,18,226,328,404,575].entries())
    add(3,x,301+j%3*8,palmGrove,67,0,0,true,'grove'+j%4);
  for(const [i,x] of [12,342,633,922,1296,1541].entries())add(3,x,i%3===2?116:168,bar,56,1,0,true,'bank'+i%3);
  for(const [i,x] of [106,503,978,1372].entries())add(3,x,i%2?132:89,barge,26,1,.074,true,'barge');
}
