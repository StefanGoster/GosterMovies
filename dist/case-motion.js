// Cabinet units. The face of the highest trim is z = .246. A slot is
// narrower than a rotating case, so it must finish travelling before yaw.
export const slot=.393, deck=-1.495, rail=.51;
const clamp=(n,l,h)=>Math.max(l,Math.min(n,h));
const mix=(a,b,t)=>a+(b-a)*t;
const smooth=t=>(t=clamp(t,0,1),t*t*(3-2*t));
export const ease=smooth;
export const lane=(index,count)=>-.34+slot*(index-(count-1)/2);

export function advanceCases(cases,active,mode,chosen,hovered,dt,still){
  let moving=false,dirty=false;
  // Capture the lock once per frame, independent of the order of the list.
  // Reversing an input can interrupt any step, but never bypass a clearance.
  const blocked=cases.some((c,i)=>i!==active&&c.pull>0);
  function step(value,to,seconds){
    if(value===to)return value;
    dirty=true;
    if(still||Math.abs(to-value)<=dt/seconds)return to;
    moving=true;
    return value+Math.sign(to-value)*dt/seconds;
  }
  for(let i=0;i<cases.length;i++){
    const c=cases[i],want=i===active&&mode;
    if(still){
      c.pull=+!!want;c.open=+(want==='open');c.turn=+(want==='back');dirty=true;
    }else{
      const open=want==='open'&&c.pull===1&&!c.turn;
      const flip=want==='back'&&c.pull===1&&!c.open;
      c.open=step(c.open,+open,open?.385:.231);
      c.turn=step(c.turn,+flip,.302);
      c.pull=step(c.pull,+!!(c.open||c.turn||want&&!blocked),want?.486:.36);
      if((want&&blocked)||(want==='open'&&!open)||(want==='back'&&!flip))moving=true;
    }
    c.lift=step(c.lift,!mode&&chosen===i?(hovered>=0?1:.49):0,.245);
  }
  return {moving,dirty};
}

export function casePose(c,i,count,range,pan,x,y,held){
  const {pull}=c,lift=smooth(c.lift),open=smooth(c.open),flip=smooth(c.turn);
  const sweep=smooth((pull-rail)/(1-rail)),extend=smooth(pull/rail);
  const scale=.963+.017*Math.sin((i+range)*42.8);
  const base=-1.105+.028*Math.sin(8.7*i);
  const z=mix(mix(base+.408*lift,1.77,extend),3.04,sweep);
  // The first few millimetres are lifted over the lip before translation.
  const rise=.052*smooth((z-base)/.062);
  const center=lane(i,count);
  return {
    scale,sweep,open,flip,lift,
    x:mix(center,pan+.985*scale*open,sweep),
    y:mix(deck+1.531*scale+rise,.112,sweep)+.094*Math.sin(Math.PI*sweep),z,
    rx:sweep*(-.035-y*.06),
    ry:Math.PI/2*(1-sweep)+sweep*(Math.PI*flip+(.055+.151*x+.54*held)*(1-.81*open)),
    rz:-.013*sweep*x,
  };
}

// Use a dolly for portrait inspection. A case never shrinks on the way out.
// The extra travel during a turn accounts for the closest corner of the lid.
export function cameraPose({a,pan,x,y,light,opening,flip,held,arrive,idle}){
  const slim=a<.96;
  const start=(slim?10.5:a<1.42?11.62:10.67)+arrive*1.12;
  const hinge=Math.sin(Math.PI*opening);
  const span=4.22+3.01*smooth(opening/.8);
  const end=3.04+Math.max(7.79,span/Math.max(.22,a))+1.86*hinge+
    .97*Math.sin(Math.PI*flip)+.47*Math.abs(held);
  const focus=slim?-.05:.064;
  const dx=(slim?-.36:-2.68)+(slim?.49:1.53)*x+idle-arrive*1.05;
  const dy=.756+.821*y+arrive*.31;
  return {x:pan+dx*(1-light*.977),y:focus+dy*(1-light*.861),z:mix(start,end,light),focus};
}
