// Metres. Camera-to-table and subject coordinates match the Cycles set.
// Quieter moments repeat at the same phase as the 144 s carriage loop.
const tau=Math.PI*2;
export const clamp=x=>Math.max(0,Math.min(1,x));
const ease=x=>clamp(x)*clamp(x)*(3-2*clamp(x));
const hit=(t,up,hold,end)=>ease(t/up)*(1-ease((t-hold)/(end-hold)));
const pulse=(t,seconds,phase,duration)=>{
  const v=(t/seconds+phase)%1*seconds;
  return v>=duration?0:Math.sin(Math.PI*v/duration)**2;
};
export function deskMotion(t,release,charge,punch,focus,still=false){
  if(still)return {lift:0,tilt:0,lens:0,height:0,ripple:0,curve:0,flap:0,glint:0,wind:0,lever:0};
  const raise=hit(release,.57,.92,1.72);
  // Finish lifting before aiming. Complete the turn before touching the wood.
  const tilt=hit(release-.115,.49,.69,1.43);
  const snap=hit(release-.59,.038,.052,.172);
  const lever=hit(release-.79,.155,.17,.43);
  const settle=release>1.72&&release<2.02?.0017*Math.sin(Math.PI*(release-1.72)/.3)**2:0;
  const burst=hit(charge,.15,.25,2.2);
  const wind=pulse(t,14.4,.68,2.9);
  const dip=hit(punch,.25,.37,1.08);
  return {
    lift:.37*raise+settle,
    tilt,
    lens:.0057*focus.camera+.0052*tilt-.0035*snap,
    height:.093*hit(charge,.38,.52,1.2),
    ripple:Math.min(1,.14+.23*focus.cup+.22*pulse(t,4.8,.13,1.1)+.75*burst),
    curve:.002+.0035*wind+.012*focus.ticket+.083*dip,
    flap:(.0012+.003*wind)*Math.sin(t*tau*43/144)+.022*hit(punch-.085,.13,.23,.68),
    glint:pulse(t,4.8,.19,1.04)*.26+pulse(t,72,.53,6.8)*.95+snap,
    lever,wind
  };
}
export function cameraPose(m,layout){
  const {x,z}=layout?.camera||{x:.447,z:.323};
  // In a custom arrangement the cup can be between the body and the
  // viewer. Lift past the rim of a raised cup before crossing the table.
  const custom=layout&&(x!==.447||z!==.323||layout.cup.x!==.187||layout.cup.z!==.246||layout.ticket.x!==-.012||layout.ticket.z!==.346);
  const up=custom?ease((m.lift-.181)/.189):m.lift/.37;
  return {x:x+(.129-x)*up,y:.858+m.lift,z:z+(.688-z)*up,
    yaw:-1.03-1.883*m.tilt,pitch:.045*m.tilt,
    roll:.092*Math.sin(m.tilt*Math.PI)+.032*m.lever};
}
export function cupPose(m,layout){
  const {x,z}=layout?.cup||{x:.187,z:.246};
  const factor=layout?Math.min(1,...['ticket','camera'].map(k=>{
    const other=layout[k];
    return clamp((Math.hypot(x-other.x,z-other.z)-(k==='ticket'?.162:.169))/.09);
  })):1;
  return {x:x-.023*m.height/.093*factor,y:.858+m.height,z:z+.087*m.height/.093*factor};
}
// Roll a ticket from its short edge, with a neutral strip down the
// centre of the paper. Integrate a tangent, keeping arc length constant.
export function curlTicket(positions,source,cols,rows,curve,flap){
  const step=.184/cols;
  for(let y=0;y<=rows;y++){
    const row=y*(cols+1);
    let u=-.092,h=.00083;
    for(let i=0;i<=cols;i++){
      const index=(row+i)*3;
      if(i){
        const s=(i-.5)/cols,tip=Math.max(0,(s-.7)/.3);
        const tilt=curve*15*s**2+flap*23*tip**2;
        u+=step*Math.cos(tilt);h+=step*Math.sin(tilt);
      }
      positions[index]=u;positions[index+1]=Math.max(.00067,h);
      positions[index+2]=source[index+2];
    }
  }
}
// World coordinates in metres, shared by collision checks, hit regions,
// contact shadows, the pane reflection and the travelling companion.
export const deskDefaults=()=>({camera:{x:.447,z:.323},cup:{x:.187,z:.246},ticket:{x:-.012,z:.346}});
const footprint=Object.freeze({camera:[.085,.092],cup:[.077,.077],ticket:[.101,.059]});
const names=Object.keys(footprint);
const finite=Number.isFinite;
const limit=(n,a,b)=>Math.max(a,Math.min(b,n));
function safeX(z){
  // The left drape and the outside frame cut into the usable trapezoid.
  return [-.39+.39*(z-.13),.718-.56*(z-.13)];
}
export function slides(layout,k,x,z){
  if(!names.includes(k)||!finite(x)||!finite(z))return false;
  const [w,d]=footprint[k];
  const [left,right]=safeX(z);
  if(z<.061+d||z>.423-d||x<left+w||x>right-w)return false;
  return !names.some(key=>{
    if(k===key)return false;
    const p=layout[key],[u,v]=footprint[key];
    return Math.abs(p.x-x)<w+u+.009&&Math.abs(p.z-z)<v+d+.008;
  });
}
export function readArrangement(value){
  const result=deskDefaults();
  for(const k of names){
    const p=value?.[k];
    if(!finite(p?.x)||!finite(p?.z))return deskDefaults();
    result[k]={x:p.x,z:p.z};
  }
  return names.every(k=>slides(result,k,result[k].x,result[k].z))?result:deskDefaults();
}
export function slide(layout,key,targetX,targetZ){
  const p=layout[key];
  if(!p||!finite(targetX)||!finite(targetZ)||!names.includes(key))return false;
  const [w,d]=footprint[key],z=limit(targetZ,.061+d,.423-d);
  const [left,right]=safeX(z),x=limit(targetX,left+w,right-w);
  // Sweep in sub-centimetre steps. A fast mouse move cannot tunnel through
  // another object, and travelling along a blocked axis still feels natural.
  const dx=x-p.x,dz=z-p.z,n=Math.ceil(Math.max(Math.abs(dx),Math.abs(dz))/.006);
  if(!n||n>240)return false;
  const a=p.x,b=p.z;
  for(let i=1;i<=n;i++){
    const tx=a+dx*i/n,tz=b+dz*i/n;
    if(slides(layout,key,tx,tz)){p.x=tx;p.z=tz;}
    else if(slides(layout,key,tx,p.z))p.x=tx;
    else if(slides(layout,key,p.x,tz))p.z=tz;
  }
  return a!==p.x||b!==p.z;
}
