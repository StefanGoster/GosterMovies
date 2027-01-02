const clamp=x=>Math.min(1,Math.max(0,x));
const mix=(a,b,t)=>a+(b-a)*t;
const curve=(x,a,b)=>{const t=clamp((x-a)/(b-a));return t*t*(3-2*t);};
const preset={clear:[.03,0,0,.055],cloud:[.94,0,0,.12],fog:[.8,0,0,.88],
  rain:[.84,.55,0,.21],shower:[.99,.94,0,.43],snow:[.91,0,.75,.43]};
const fixed={noon:43,dusk:4,night:-19};
export function roomTone(angle,values,timber){
  const [cloud,rain,snow,haze]=values;
  return [curve(angle,-8,3),curve(angle,5,33),clamp(cloud*.66+rain*.3+snow*.32+haze*.28),
    timber==='oak'?0:timber==='smoke'?2:1];
}
// Update at the speed of a weather report. Rendering and the changing
// light do not depend on a network call, including during tunnel exits.
export function climate(room,rain,link,wake){
  let closed=false,current='',air=[.1,0,0,.1],angle=4,wind=.12,last=0,next=0,revision=0,active=false;
  const set=room.value,wet=rain.value;
  const offline=()=>39*Math.sin((new Date().getHours()+new Date().getMinutes()/60-6)*Math.PI/12);
  const settings=document.body.dataset;
  let tone=roomTone(4,air,settings.timber),previous='';
  function aim(){
    tone=roomTone(angle,air,settings.timber);
  }
  function observe(now,place,light,sky){
    const id=++revision;
    next=now+60000;
    if(!link?.request||fixed[light]!==undefined&&preset[sky])return;
    const mode=sky==='home'||sky==='route';
    link.request({op:'climate',place,light,sky}).then(sample=>{
      if(closed||id!==revision||!Number.isFinite(sample?.angle)||sample.values?.length!==4||
        !sample.values.every(x=>Number.isFinite(x)&&x>=0&&x<=1))return;
      angle=sample.angle;
      air=sample.values;wind=sample.wind||.16;aim();
      const hint=[sample.source,sky,light,place,sample.celsius??'',sample.stamp??0].join('|');
      if(hint!==settings.forecast){
        settings.forecast=hint;
        if(link.primary&&mode)try{localStorage.setItem('goster-observation',hint);}catch{}
      }
      wake();
    }).catch(()=>{
      if(id!==revision||closed)return;
      settings.forecast='offline';next=Date.now()+30000;
    });
  }
  return {update(stop,still){
    const now=Date.now();
    const sky=settings.sky||'clear',light=settings.daylight||'dusk';
    const which=light+'|'+sky+'|'+(sky==='route'||light==='local'?stop.key:'home');
    const changed=current!==which;
    if(changed||now>=next||now+62000<next){
      if(changed){
        current=which;angle=fixed[light]??offline();air=preset[sky]||[.22,0,0,.12];
        wind=sky==='shower'?.79:.31;aim();
      }
      observe(now,stop.key,light,sky);
    }
    if(previous!==settings.timber){previous=settings.timber;aim();}
    const dt=performance.now();
    const f=still||!active||dt-last>3200||changed&&Math.abs(stop.gate)<1?1:
      1-Math.exp(-Math.min(.17,Math.max(0,dt-last)/1000)*1.55);
    active=true;last=dt;
    set.set(mix(set.x,tone[0],f),mix(set.y,tone[1],f),mix(set.z,tone[2],f),mix(set.w,tone[3],f));
    wet.set(mix(wet.x,air[1],f),mix(wet.y,air[2],f),mix(wet.z,air[3],f),mix(wet.w,wind,f));
  },close(){closed=true;revision++;}};
}

// Weather stays outside the coach. Drifting flakes follow moving air and
// the view's ray. Close droplets follow the pane instead of the mountains.
export const atmosphere=`
uniform vec4 wet;
float curveCover(float x){return smoothstep(.31,.906,x);}
float shineOf(vec3 c){return dot(c,vec3(.2126,.7152,.0722));}
vec3 daylightSky(vec3 skyColor,vec3 dir){
  float noon=room.y,day=room.x;
  float l=shineOf(skyColor);
  float e=max(0.,dir.y),glow=exp(-e*8.);
  float d=length(dir-normalize(sunDir));
  float haze=room.z;
  vec3 horizon=mix(vec3(.344,.509,.596),vec3(.84,.829,.753),glow);
  vec3 dayCloud=vec3(.979,.94,.87)*(.286+min(1.12,l));
  float bright=smoothstep(.29,.78,l-.095*glow);
  vec3 natural=mix(skyColor,mix(horizon*(.79+.55*l),dayCloud,bright*.79),noon*.945);
  if(place==11.)natural=mix(vec3(.47,.531,.568)*(.635+.604*l)+glow*vec3(.081,.077,.055),natural,.27);
  natural+=vec3(1.,.865,.6)*smoothstep(.97,1.18,l)*noon*.34;
  vec3 c=natural;
  if(day<.999){
    float farSide=abs(dir.x-.07);
    vec3 midnight=vec3(.046,.048,.082)+vec3(.133,.124,.151)*clamp(l,.0,.84);
    midnight+=vec3(.212,.098,.04)*glow*(1.-.27*farSide);
    if(place==11.)midnight=mix(midnight,skyColor,.84);
    float moon=1.-smoothstep(.0147,.0158,d);
    vec2 pos=dir.xy/dir.z;
    vec2 stars=pos*81.24;
    vec2 star=floor(stars);
    float rnd=noise(star+.5);
    float inside=length(fract(stars)-(.178+.644*vec2(noise(star+31.5),noise(star+89.5))));
    float starLight=(1.-smoothstep(.006,.084,inside))*smoothstep(.907,1.,rnd)*smoothstep(.031,.31,e);
    midnight+=vec3(.788,.745,.654)*starLight*(.72+.25*sin(rnd*196.+turn*13.));
    float marble=.365+.29*noise(pos*427.)+.184*noise(pos*101.);
    midnight+=vec3(1.,.868,.654)*(.186*exp(-d*16.)+.136*exp(-d*64.)+moon*marble);
    c=mix(midnight,c,day);
  }
  float cover=curveCover(haze);
  if(cover>.002){
    vec2 drift=dir.xy/(dir.z+.36)*vec2(5.6,13.);
    vec2 offset=vec2(sin(turn),cos(turn));
    float band=smoothField(drift+offset);
    float n=smoothField(drift*2.63+vec2(band*2.,offset.y));
    float wisp=noise(drift*vec2(4.91,7.4)-2.*offset+n*1.9);
    vec3 mist=mix(vec3(.096,.092,.129),vec3(.582,.587,.593),day);
    float clouds=.123*band+.183*n+.067*wisp+.048*noise(drift*23.+wisp+offset);
    // Keep the measured cloud texture as high frequency detail. The
    // high-altitude light scatters even when the sun vanishes.
    c=mix(c,mist*(.518+clouds+.463*min(.96,l)+glow*.21),cover);
  }
  return c;
}
float flurry(vec2 p,float size,float density,float lengthY,float rate){
  vec2 field=fract(p);
  vec2 cell=mod(floor(p),256.);
  float rand=noise(cell+.5);
  float chosen=smoothstep(1.-density,1.-density+.04,rand);
  vec2 delta=field-.5+.73*(vec2(noise(cell+7.5),noise(cell+91.5))-.5);
  delta.x+=min(.066,.074*rate)*sin(turn*117.+rand*836.);
  vec2 d=vec2(delta.x,delta.y*lengthY);
  return chosen*(1.-smoothstep(size*.13,size,length(d)))*(.43+.54*noise(cell+58.5));
}
vec3 precipitation(vec3 color,vec2 p,vec3 ray){
  float drops=wet.x,flakes=wet.y;
  float outside=smoothstep(1.67,2.45,abs(gate));
  if((drops+flakes)<.001||outside<.001)return color;
  p.x*=1.777778;
  float pace=clock/144.;
  float night=1.-room.x;
  float field=0.;
  if(flakes>.004){
    // Whole 256-cell turns close at the train loop. Different depths
    // have different apparent velocities and circles of confusion.
    vec2 air=vec2(.12*sin(turn*29.+p.y),.28*cos(turn*15.+p.x))*(.36+wet.w);
    vec2 s=p*vec2(52.,55.)+vec2(3.,2.)*256.*pace;
    field=flurry(s+air,.067,flakes*.41,.86,1.)*.52;
    s=p*vec2(20.,26.)+vec2(5.,3.)*256.*pace;
    field+=flurry(s+air*1.3,.052,flakes*.69,.8,1.)*.79;
    s=p*vec2(11.,14.)+vec2(7.,4.)*256.*pace;
    field+=flurry(s+air*1.7,.073,flakes*.48,.86,1.)*.48;
    color=mix(color,mix(vec3(.976,.948,.885),vec3(.802,.735,.628),night),min(.87,outside*field));
  }
  if(drops>.004){
    vec2 q=vec2(p.x-p.y*1.68,p.y);
    float streaks=flurry(q*vec2(29.,14.)+vec2(0.,23.)*256.*pace,.029,.27*drops,.136,0.)*drops;
    streaks+=flurry(q*vec2(72.,33.)+vec2(0.,31.)*256.*pace,.043,.481*drops,.155,0.)*.65;
    color+=vec3(.319,.323,.284)*streaks*outside;
  }
  return color;
}
vec4 beads(vec2 uv){
  if(wet.x<.003||printing)return vec4(0.);
  vec2 p=uv*vec2(1.77778,1.);
  p.y-=p.x*.213;
  vec2 field=p*vec2(43.,21.);
  vec2 cell=floor(field);
  vec2 f=fract(field)-.5;
  float r=noise(cell+.5),s=noise(cell+58.5);
  float shape=noise(cell+79.5);
  float age=fract(turn*1.1140846+s);
  float cycle=smoothstep(.02,.19,age)*(1.-smoothstep(.78,.988,age));
  float glide=age*age*age*age*(.028+.46*smoothstep(.337,.98,shape));
  float height=(noise(cell+189.5)-.5)*(.643-.426*shape);
  vec2 d=f+vec2(.294*sin(96.*r+glide*2.5)+glide*.117,glide-.231*shape+height);
  float radius=.028+shape*shape*.112;
  vec2 lens=vec2(d.x,d.y*1.91);
  float dis=length(lens);
  float border=1.-smoothstep(radius*.63,radius+.016,dis);
  float cluster=noise(cell*.131+vec2(0.,.57));
  float strength=wet.x*cycle*smoothstep(.12,.517,r+.27*cluster-.1);
  float rim=1.-smoothstep(.0,.037,abs(dis-radius*.78));
  float glint=1.-smoothstep(.0,.012+radius*.49,length(lens+vec2(-.29,.43)*radius));
  float streak=(1.-smoothstep(.0,.026,abs(d.x)))*smoothstep(.007,.036,d.y)*(1.-smoothstep(.074,.237,d.y))*glide;
  vec2 offset=lens*vec2(-.105,-.185)*border*strength;
  return vec4(offset,strength*(border*.291+rim*.132+streak*.331),
    strength*(glint*.779+.192*rim*step(lens.y,0.)+.098*streak));
}
vec3 glassWater(vec3 light,vec4 bead){
  vec3 tint=mix(vec3(.704,.64,.568),vec3(.926,.87,.817),room.x);
  return light*(1.-bead.z)+tint*bead.w;
}
vec3 throughAir(vec3 c,float z,vec3 ray,float foreground){
  float light=room.x,zenith=room.y;
  float sun=shineOf(c);
  vec3 day=mix(c,vec3(sun),room.z*.51+zenith*.14);
  day*=mix(vec3(1.),vec3(.95,1.132,1.29),zenith);
  vec3 skyFill=vec3(.43,.54,.611)*(.17+.73*sun);
  day=mix(day,skyFill,zenith*smoothstep(62.,500.,z)*.29);
  vec3 night=mix(vec3(.018,.014,.025),vec3(.177,.17,.202),min(1.,sun*1.31));
  night+=c*vec3(.098,.086,.105);
  float windows=smoothstep(.548,.911,c.r)*smoothstep(.221,.477,c.r-c.b);
  night+=vec3(.95,.563,.162)*windows*foreground;
  float depthFog=smoothstep(6.,286.,z);
  vec3 fogColor=mix(vec3(.148,.127,.146),vec3(.756,.707,.643),light);
  float cloud=curveCover(room.z);
  vec3 color=mix(night,day,light);
  float mask=(.42+.55*max(0.,1.-abs(ray.y)*2.))*wet.z;
  color=mix(color,fogColor,min(.83,mask*depthFog)+.06*cloud);
  return color;
}
`;
