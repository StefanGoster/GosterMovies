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
export function cameraPose(m){
  const up=m.lift/.37;
  return {x:.447-.318*up,y:.858+m.lift,z:.323+.365*up,
    yaw:-1.03-1.883*m.tilt,pitch:.045*m.tilt,
    roll:.092*Math.sin(m.tilt*Math.PI)+.032*m.lever};
}
export function cupPose(m){
  return {x:.187-.023*m.height/.093,y:.858+m.height,z:.246+.087*m.height/.093};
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
