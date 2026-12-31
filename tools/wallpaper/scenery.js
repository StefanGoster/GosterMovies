// Place numbers follow locations in journey.js, with the Tetons at zero.
// Air, specular colour, cloud movement and the tunnel are evaluated along
// the viewing ray, including the rays reflected in the lake.
export const lights=[
  [.307,.146,1],[-.363,.163,1],[.432,.209,1],[-.087,.253,1],[-.31,.372,1],[.403,.273,1]
];
export const surfaces=`
uniform sampler2D skies;
uniform vec3 sunDir;
uniform float place,gate;
uniform bool weather;
vec3 skylight(vec3 ray){
  float a=atan(ray.x,ray.z),el=max(0.,asin(ray.y));
  float x=.5+(a-atan(sunDir.x,1.))/2.35619;
  x+=.012*cos(turn)+.004*sin(turn*2.+el*8.);
  float y=clamp(el*1.63+.034+.007*sin(turn*2.+a*4.),.012,.989);
  vec3 lit=texture2D(skies,vec2(clamp(x,.002,.998),1.-.2*place+y*.2)).rgb;
  float d=length(ray-normalize(sunDir));
  float focus=exp(-d*4.2),low=exp(-el*6.);
  vec3 c=lit;
  float disc=1.;
  if(place<1.5){
    c=pow(lit,vec3(1.18,1.67,1.72))*vec3(1.12,.914,.867);
    c=mix(c,vec3(1.,.516,.394),low*.42);
  }else if(place<2.5){
    c=pow(lit,vec3(1.27,1.5,1.23))*vec3(.704,.638,.73);
    c=mix(c,vec3(.96,.53,.53),low*.74);
    disc=.76;
  }else if(place<3.5){
    c=pow(lit,vec3(1.13,2.03,3.09))*vec3(1.12,.939,.76);
    c=mix(c,vec3(.992,.616,.236),.26+low*.29);
  }else if(place<4.5){
    c=mix(lit,vec3(.994,.813,.602),.162+low*.46);
    disc=0.;
  }else{
    c=lit*vec3(1.13,.979,.974);
    c=mix(c,vec3(.99,.669,.422),.09+low*.43);
  }
  c+=vec3(1.,.678,.437)*(.227*focus+.275*exp(-d*17.)+.186*exp(-d*41.));
  return mix(c,vec3(1.37,1.21,1.),disc*(1.-smoothstep(.019,.021,d)));
}
vec4 distant(vec2 uv){
  // Nearer valleys move slightly more than very distant peaks on a bend.
  // The same camera ray is used on both sides of the water line.
  float bend=place==3.?.012:place==4.?.023:place==5.?.018:.0054;
  uv.x+=bend*(sin(turn+.7)+.26*sin(turn*2.));
  vec4 p=texture2D(ranges,clamp(uv,.001,.999));
  if(place<.5)return p;
  // PNG samples are straight, the in-memory range framebuffer is premultiplied.
  if(place<1.5){
    p.rgb=pow(p.rgb,vec3(1.049,.956,.811))*vec3(1.,.992,1.);
  }else if(place<2.5){
    p.rgb=pow(p.rgb,vec3(.91,.905,.848))*vec3(.973,1.,1.015);
  }else if(place<3.5){
    p.rgb=p.rgb*vec3(.999,.963,.915)+vec3(.134,.071,.011)*smoothstep(.62,.77,uv.y);
  }else if(place<4.5){
    p.rgb=pow(p.rgb,vec3(1.21,1.03,1.03))*vec3(.99,1.028,1.013);
  }else{
    p.rgb=pow(p.rgb,vec3(1.151,.998,.948));
  }
  return vec4(p.rgb*p.a,p.a);
}
vec3 drifting(vec3 color,vec3 ray){
  // Depth layers of humid air. Their world periods close at 144 seconds.
  vec2 p=vec2(ray.x,ray.y);
  vec3 outColor=color;
  if(place>3.5&&place<4.5){
    float a=noise(p*vec2(4.,22.)+vec2(4.*sin(turn),cos(turn*2.)));
    float b=noise(p*vec2(11.,57.)+vec2(8.*sin(turn),cos(turn*3.)+a));
    float n=noise(p*vec2(25.,103.)+vec2(13.*sin(turn),b*2.));
    float bank=smoothstep(.36,.885,.66*a+.26*b+.138*n);
    float fog=bank*(.43*exp(-abs(ray.y-.091)*6.)+.88*exp(-abs(ray.y+.256)*9.));
    outColor=mix(color,vec3(.956,.875,.688),fog);
  }else{
  float haze=noise(p*vec2(6.,38.)+vec2(3.*sin(turn),.75*cos(turn)));
  float fall=exp(-abs(ray.y-.023)*(place==3.?12.:20.));
  vec3 tint=place==3.?vec3(.979,.654,.366):vec3(.982,.729,.549);
  outColor=mix(color,tint,fall*(.032+.175*haze)*(place==0.?.284:1.));
  if(place==3.){
    float dust=noise(p*vec2(4.,33.)+vec2(9.*sin(turn),haze*1.5));
    float stream=noise(p*vec2(9.,67.)+vec2(14.*sin(turn),dust*.781));
    float air=exp(-abs(ray.y+.122+sin(2.*ray.x+turn)*.029)*13.5);
    outColor=mix(outColor,vec3(1.,.739,.454),.26*air*smoothstep(.32,.821,dust*.58+stream*.42));
  }
  }
  return outColor;
}
vec3 dunes(vec3 ray,vec4 rock){
  float k=1./max(.00001,-ray.y);
  vec2 p=ray.xz*k*13.43;
  p.x+=clock*256./144.;
  float drift=noise(p*vec2(.026,.089)*3.+vec2(2.*sin(turn),.0)-vec2(clock*256./144.*.078,0.));
  float slope=noise(p*vec2(1.,4.));
  float grit=noise(p*vec2(4.,18.));
  float cut=sin(p.y*.176+drift*6.+slope*.55);
  vec3 desert=mix(vec3(.693,.376,.155),vec3(.977,.699,.394),.55+.3*drift+.071*slope+.033*cut);
  desert*=.883+.154*grit+.028*cut;
  float rim=smoothstep(-.112,-.024,ray.y);
  return mix(desert,rock.rgb,rock.a*(.18+.82*rim));
}
// The camera travels past a masonry gallery. The wall is close enough
// to fill the entire window before a different relief is substituted.
vec3 gallery(vec3 color,vec3 ray){
  vec2 p=ray.xy/ray.z*9.4+vec2(gate*12.5,1.84);
  float dist=abs(p.x)-18.6+max(0.,p.y-2.67)*.285;
  if(dist>.6)return color;
  float lamp=mod(p.x+5.75,11.5)-5.75;
  vec2 brick=vec2(p.x*1.177,p.y*2.31);
  brick.x+=.5*mod(floor(brick.y),2.);
  vec2 joints=abs(fract(brick)-.5);
  float grout=smoothstep(.449,.487,max(joints.x,joints.y));
  float grainA=noise(p*vec2(3.,8.));
  float grainB=noise(p*vec2(17.,32.));
  float rib=abs(mod(p.x+2.875,5.75)-2.875);
  vec2 uv=vec2(abs(lamp),abs(p.y-2.12));
  float units=noise((floor(brick)+.5)*7.);
  float mortar=.721+.294*grainA+.204*grainB-.31*grout+.125*units;
  mortar*=.61+.39*smoothstep(.115,.288,rib);
  float edge=exp(min(0.,dist)*.586);
  float halo=exp(-length(vec2(lamp*.491,(p.y-2.12)*.747)));
  vec3 stone=vec3(.123,.099,.082)*mortar;
  stone+=vec3(.596,.34,.155)*mortar*(edge*.815+.785*halo);
  stone+=vec3(1.,.497,.14)*.32*exp(-length(vec2(lamp,p.y-2.12))*2.77);
  // Riveted piers, two conduits, guards around the warm carriage lights.
  // Fixed-width soft edges account for the exposure at 45 km/h.
  float cap=1.-smoothstep(.031,.077,abs(rib-.238));
  stone*=1.-cap*.45;
  stone+=vec3(.19,.097,.045)*cap*exp(-uv.y*1.3);
  float bands=abs(abs(p.y-.019)-.136);
  stone=mix(stone,vec3(.079,.057,.044)+.103*halo,1.-smoothstep(.041,.066,bands));
  stone+=vec3(.26,.154,.064)*halo*(1.-smoothstep(.0,.025,abs(bands-.023)));
  float clip=(1.-smoothstep(.062,.114,rib))*(1.-smoothstep(.249,.272,abs(p.y)));
  stone=mix(stone,vec3(.126,.083,.061),clip*.91);
  float bolts=length(vec2((rib-.197)*.286,mod(p.y+.337,.674)-.337));
  stone+=vec3(.227,.133,.062)*(1.-smoothstep(.01,.042,bolts))*(.31+halo);
  float box=max(uv.x-.746,uv.y-.194);
  stone=mix(stone,vec3(.116,.066,.037),1.-smoothstep(-.014,.049,box));
  float glass=(1.-smoothstep(.068,.149,uv.y))*(1.-smoothstep(.513,.691,uv.x));
  float ribs=smoothstep(.007,.079,abs(mod(lamp+.155,.31)-.155));
  stone+=vec3(1.,.679,.319)*glass*(.802+.37*ribs);
  stone+=vec3(.694,.267,.082)*exp(-length(uv*vec2(1.8,4.)));
  stone*=1.-smoothstep(3.,6.1,p.y)*.54;
  return mix(stone,color,smoothstep(-.27,.27,dist));
}
`;
