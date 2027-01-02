// Place numbers follow locations in journey.js, with the Tetons at zero.
// Air, specular colour, cloud movement and the tunnel are evaluated along
// the viewing ray, including the rays reflected in the lake.
export const lights=[
  [.307,.146,1],[-.363,.163,1],[.432,.209,1],[-.413,.222,1],[-.31,.372,1],[.403,.273,1],
  [.365,.191,1],[-.193,.289,1],[-.318,.127,1],[.418,.119,1],[-.341,.168,1],[.42,.186,1]
];
export const surfaces=`
uniform sampler2D skies,pane,basalt;
uniform vec4 room;
uniform bool hasPane,hasRock;
uniform vec3 sunDir;
uniform float place,gate;
uniform bool weather,relief;
// Layered vertical emissions. Angular coordinates keep the folds and
// pinprick stars continuous across both panes and their lake reflection.
float smoothField(vec2 p){
  vec2 f=fract(p);
  return noise(floor(p)+f*f*(3.-2.*f)+.5);
}
vec3 northern(float a,float el,vec3 lit){
  vec2 pos=vec2(a+.018*sin(turn),el);
  vec2 field=pos*81.28;
  vec2 cell=floor(field);
  vec2 loc=vec2(noise(cell+.5),noise(cell+19.5));
  float power=noise(cell+77.5);
  float radius=.045+.088*power*power;
  float star=(1.-smoothstep(.0,radius,length(fract(field)-(.154+.692*loc))))*smoothstep(.78,1.,power);
  star*=smoothstep(.018,.19,el)*.789;
  vec3 c=mix(lit*vec3(.126,.146,.209),vec3(.763,.34,.191),.75*exp(-el*11.));
  c+=vec3(.86,.806,.715)*star;
  vec2 drift=vec2(cos(turn),sin(turn));
  for(int i=0;i<3;i++){
    float j=float(i);
    float axis=a+.029*sin(turn*3.+j*2.1)+el*(.189+.088*sin(a*4.+turn));
    float curl=smoothField(vec2(6.1*axis+j*16.,1.57*j)+1.13*drift);
    float fine=smoothField(vec2(22.1*axis+curl*1.6,1.47*j+.49)+2.608*drift);
    float trail=.126+.082*j+.094*cos(axis*5.9+turn+j)+.091*(curl-.5)+.022*fine;
    float thread=noise(vec2(axis*119.+4.12*curl+5.36*fine,j*7.62)+3.9*drift);
    float e=el-trail;
    float beam=exp(-abs(e)*(7.+3.*j))*smoothstep(-.025-.016*j,.013,e);
    beam*=.26+.317*thread+.416*fine+.38*curl;
    vec3 hue=mix(vec3(.141,.833,.543),vec3(.617,.221,.485),smoothstep(.001,.166,e));
    c+=hue*beam*(.491-j*.069)*smoothstep(.005,.069,el);
  }
  return c;
}
vec3 skylight(vec3 ray){
  float a=atan(ray.x,ray.z),el=max(0.,asin(ray.y));
  float x=.5+(a-atan(sunDir.x,1.))/2.35619;
  x+=.047*sin(turn)+.011*sin(turn*2.+el*6.);
  float y=clamp(el*1.63+.034+.012*sin(turn*2.+a*3.),.012,.989);
  float band=place<5.5?place:place==6.?5.:place==7.?4.:place==8.?1.:place==9.?3.:2.;
  vec3 lit=texture2D(skies,vec2(clamp(abs(x),.002,.998),1.-.2*band+y*.2)).rgb;
  float d=length(ray-normalize(sunDir));
  float focus=exp(-d*4.2),low=exp(-el*6.);
  vec3 c=lit;
  float disc=1.;
  if(place==11.){
    c=northern(a,el,lit);
    disc=0.;
  }else if(place==10.){
    c=mix(lit*vec3(.963,.615,.673),vec3(1.1,.463,.267),low*.94);
  }else if(place==7.){
    c=mix(lit*vec3(.841,.796,.78),vec3(.982,.802,.612),low*.715);
    disc=.18;
  }else if(band<1.5){
    c=pow(lit,vec3(1.18,1.67,1.72))*vec3(1.12,.914,.867);
    c=mix(c,vec3(1.,.516,.394),low*.42);
  }else if(band<2.5){
    c=pow(lit,vec3(1.27,1.5,1.23))*vec3(.704,.638,.73);
    c=mix(c,vec3(.96,.53,.53),low*.74);
    disc=.76;
  }else if(band<3.5){
    c=pow(lit,vec3(1.13,2.03,3.09))*vec3(1.12,.939,.76);
    c=mix(c,vec3(.992,.616,.236),.26+low*.29);
  }else if(band<4.5){
    c=mix(lit,vec3(.994,.813,.602),.162+low*.46);
    disc=0.;
  }else{
    c=lit*vec3(1.13,.979,.974);
    c=mix(c,vec3(.99,.669,.422),.09+low*.43);
  }
  if(place!=11.)c+=vec3(1.,.678,.437)*(.227*focus+.275*exp(-d*17.)+.186*exp(-d*41.));
  return mix(c,vec3(1.37,1.21,1.),disc*(1.-smoothstep(.019,.021,d)));
}
// Two wind fields cross the HDR cloud layer. Their high wisps advect
// independently of the slow front, including in the reflected sky.
vec3 skyWind(vec3 light,vec3 ray){
  if(!weather||ray.y<.007||place==11.)return light;
  vec2 angular=ray.xy/(ray.z+.25);
  vec2 polar=vec2(sin(turn),cos(turn));
  vec2 p=angular*vec2(4.7,18.);
  vec2 drift=p+vec2(1.22,.526)*polar;
  float n=noise(drift);
  float thread=noise(p*vec2(2.28,3.46)+vec2(sin(turn*2.),cos(turn))*1.614+vec2(n,n*.64));
  float thin=noise(p*vec2(5.33,8.44)+vec2(sin(turn*3.),cos(turn*2.))*1.92+vec2(0.,thread));
  float edge=smoothstep(.488,.894,n*.5+thread*.358+thin*.142);
  float rim=exp(-length(ray-normalize(sunDir))*5.);
  vec3 bank=mix(light*vec3(.678,.627,.62),vec3(1.321,1.023,.699),.16+.79*rim);
  return mix(light,bank,smoothstep(.018,.129,ray.y)*edge*.417);
}
vec4 distant(vec2 uv){
  if(relief)return vec4(0.);
  // Nearer valleys move slightly more than very distant peaks on a bend.
  // The same camera ray is used on both sides of the water line.
  float bend=place==3.?.012:place==4.?.023:place==5.?.026:.0198;
  uv.x+=bend*(sin(turn+.7)+.26*sin(turn*2.));
  if(place<.5&&aperture.x<1.)uv.x=(uv.x-aperture.y+.037)/(aperture.x+.074);
  else if(uv.x<0.)uv.x=abs(uv.x);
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
  if(place==11.)return color;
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
// A side window sees the bore in cross-section. The eye, cable trough,
// voussoirs, recessed lining and distant rock cut pass at different speeds.
// Distances are in metres along a 53 m tunnel, speed is 45 km/h.
float repeatAt(float x,float w){return mod(x+w*.5,w)-w*.5;}
float bar(float x,float halfWidth,float soft){
  return 1.-smoothstep(halfWidth-soft,halfWidth+soft,abs(x));
}
float eroded(vec2 uv,float fallback){
  if(!hasRock)return fallback;
  vec3 rock=texture2D(basalt,uv).rgb;
  vec2 normal=rock.gb*2.-1.;
  return rock.r*mix(1.25,2.87,clamp(.48+dot(vec2(-.54,.79),normal),0.,1.));
}

// The near and far faces of laminated glass are separated by a few
// millimetres. Glare fades with the scene's luminance and angle to the eye.
vec3 interior(vec3 transmitted,vec3 ray,float enclosed){
  if(printing||!hasPane)return transmitted;
  float lowLight=max(enclosed,(1.-room.x)*.46);
  if(lowLight<.009)return transmitted;
  vec2 uv=vec2(1.-vUv.x,vUv.y);
  vec2 offset=(vUv-.5)*vec2(.005,.0028)+vec2(.00034,-.00093);
  vec3 sharp=texture2D(pane,uv).rgb;
  vec3 ghost=texture2D(pane,uv+offset).rgb;
  float fresnel=.057+.17*pow(1.-abs(ray.z),2.);
  float level=dot(transmitted,vec3(.215,.7,.085));
  float visible=lowLight*(fresnel+.26*enclosed+.108*lowLight)*(1.-smoothstep(.055,.68,level));
  return transmitted+(sharp*.792+ghost*.208)*visible;
}
vec3 tunnel(vec3 exterior,vec3 ray){
  vec2 slope=ray.xy/ray.z;
  float eye=gate*12.5;
  float z=4.55*inversesqrt(1.+slope.y*slope.y);
  vec2 wall=vec2(eye+slope.x*z,atan(slope.y)*4.55);
  float h=wall.y;
  float edge=26.5-abs(wall.x);
  float atMouth=26.5-abs(eye);
  float under=bar(eye+1.2*slope.x,26.5,6.4);
  float spill=exp(-abs(atMouth)*.325);
  float bloom=exp(-abs(edge)*.92);
  // The embankment occupies the approach before the polished stone lip.
  // Recessed grade, irregular summit and a projecting belt at the portal.
  if(abs(eye)>20.7){
    vec2 cut=vec2(eye+15.75*slope.x,15.75*slope.y);
    float n=noise(cut*vec2(.49,.27));
    float m=noise(cut*vec2(1.45,1.13)+n);
    float fine=noise(cut*vec2(6.,4.)+m);
    float crest=30.4-abs(cut.x)+n*2.6+m+fine*.43;
    float ridge=smoothstep(-.13,.16,crest-.84*cut.y);
    float rough=eroded(cut*.094+vec2(.053,.07)*n,.53+.67*n+.49*m+.19*fine);
    rough*=.59+.61*n+.31*m;
    vec3 crag=mix(vec3(.319,.207,.136),vec3(.149,.146,.064),
      smoothstep(.26,.75,n*.85+.31*m+.047*cut.y))*rough;
    crag+=vec3(.27,.161,.066)*exp(-.916*abs(crest-.84*cut.y))*rough;
    exterior=mix(exterior,crag,ridge);
    vec2 face=vec2(eye+7.66*slope.x,7.66*slope.y);
    float stepIn=28.32-abs(face.x)-.19*face.y;
    float casing=smoothstep(-.097,.16,stepIn);
    float rock=eroded(face*.232,noise(face*vec2(3.3,2.2)+m*.1));
    vec3 lead=vec3(.247,.199,.146)*(.35+.512*rock+.126*fine+.18*n);
    lead*=1.-.29*bar(repeatAt(face.y+.04,.505),.012,.018);
    lead*=1.-.19*bar(repeatAt(face.x+.576*floor((face.y+.293)/.505),1.152),.022,.032);
    lead+=vec3(.21,.126,.063)*exp(-abs(stepIn)*4.6);
    exterior=mix(exterior,lead,casing);
    exterior=exterior*(1.+.416*spill)+vec3(.211,.132,.066)*spill;
  }
  float x=wall.x;
  float u=repeatAt(x+6.625,13.25);
  float v=repeatAt(x,3.3125);
  float relief=noise(wall*vec2(1.15,3.8))*.43+noise(wall*vec2(9.,18.))*.26+
    noise(wall*vec2(.46,1.66))*.31;
  float moist=noise(wall*vec2(3.1,.78)+relief*.31);
  float pool=exp(-max(0.,edge)*.43);
  vec2 lens=vec2(u+.38*slope.x,h-.416);
  float wash=exp(-length(vec2(.74*lens.x,1.14*lens.y)));
  float arch=1.-smoothstep(.345,2.79,abs(h+.48));
  vec3 shade=vec3(.022,.018,.022)+vec3(.034,.032,.031)*arch;
  shade+=vec3(.275,.211,.145)*pool+vec3(.267,.143,.062)*wash;
  shade*=.58+.69*relief+.108*moist;
  // Thick rings are closer to the carriage than the lining they shadow.
  float flange=repeatAt(x-.32*slope.x,3.3125);
  shade*=1.-.62*bar(v,.162,.093);
  shade=mix(shade,shade*.27+.008,bar(flange,.096,.058));
  shade+=vec3(.085,.056,.026)*(.24+pool+wash)*bar(abs(flange)-.123,.031,.058);
  float rim=26.5-abs(x-.341*slope.x);
  shade+=vec3(.308,.221,.141)*bar(rim-.43,.266,.088)*(.39+relief);
  shade+=vec3(.189,.159,.097)*bar(rim-.273,.044,.055);
  shade*=1.-.68*bar(rim-.901,.045,.055);
  // Two bundled conduits have separate highlights, clips and shadows.
  float trough=abs(h+1.15);
  float pipe=abs(trough-.088);
  shade*=1.-.73*bar(h+1.199,.192,.019);
  shade+=vec3(.31,.21,.125)*(.039+.96*wash+.455*pool)*bar(pipe-.047,.011,.016);
  shade+=vec3(.133,.095,.066)*(.23+wash+pool)*bar(flange,.077,.043)*bar(trough,.178,.013);
  shade+=vec3(.286,.171,.063)*(.126+pool+wash)*bar(h+1.786,.036,.018);
  // A finite exposure at track speed, including the elongated glare
  // from safety glass. The light itself is recessed inside a dark housing.
  float casework=bar(lens.x,.737,.097)*bar(lens.y,.175,.021);
  float lamp=bar(lens.x,.564,.131)*bar(lens.y,.066,.021);
  shade=mix(shade,vec3(.041,.037,.034),casework);
  shade+=vec3(1.,.835,.573)*lamp*1.12;
  shade+=vec3(.882,.433,.099)*exp(-length(vec2(max(0.,abs(lens.x)-.398),lens.y))*4.76)*.86;
  shade+=vec3(.294,.116,.036)*exp(-length(lens*vec2(.421,8.553)));
  shade+=vec3(.21,.096,.025)*wash*moist*moist*exp(-abs(lens.y+.377)*2.);
  float mask=smoothstep(-.118,.166,edge);
  // Let the sun overexpose the reveal briefly, without a full-screen flash.
  vec3 result=mix(exterior,shade,mask)+vec3(.13,.076,.038)*bloom;
  return interior(mix(result,exterior,smoothstep(48.,51.,abs(eye))),ray,under);
}
`;
