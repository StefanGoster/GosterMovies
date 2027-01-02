// +X follows the track, +Y is up, -Z looks out to sea. The eye stays
// still. A full revolution is 1.8 km, shared by every moving object.
import * as T from './vendor/three.module.js';
import {leftAperture} from './journey.js';
import {verge} from './woodland.js';
import {balloons} from './balloons.js';
import {plateau} from './plateau.js';
import {vistas} from './vistas.js';
import {outcrops} from './outcrops.js';
import {sights} from './landmarks.js';
import {lights,surfaces} from './scenery.js';
import {atmosphere} from './weather.js';

export const period=144,travel=1800,pace=travel/period;
export const tangent=36/21.35*9/32;
const tau=Math.PI*2;
const fract=n=>n-Math.floor(n);
export function sequence(seed){
  let s=seed>>>0;
  return ()=>((s=Math.imul(s,1664525)+1013904223>>>0)>>>0)/4294967296;
}
export function field(){
  const random=sequence(419),d=new Uint8Array(256*256);
  for(let i=0;i<d.length;i++)d[i]=Math.floor(random()*256);
  const t=new T.DataTexture(d,256,256,T.RedFormat);
  t.wrapS=t.wrapT=T.RepeatWrapping;
  t.magFilter=T.LinearFilter;t.minFilter=T.LinearMipMapLinearFilter;
  t.generateMipmaps=true;t.needsUpdate=true;
  return t;
}
const flat=`
  varying vec2 vUv;
  void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}
`;
export function layer(scene,uniforms,fragmentShader,transparent=false){
  const mat=new T.ShaderMaterial({vertexShader:flat,fragmentShader,uniforms,transparent,
    depthTest:false,depthWrite:false});
  const quad=new T.Mesh(new T.PlaneGeometry(2,2),mat);
  quad.frustumCulled=false;quad.renderOrder=transparent?100:-100;
  scene.add(quad);
  return quad;
}
const bay=`
varying vec2 vUv;
uniform sampler2D sky,grain,ranges,nearby,shore,eyeDepth;
uniform bool printing;
uniform vec4 aperture;
uniform float clock,turn;




float noise(vec2 p){return texture2D(grain,p/256.).r;}
${surfaces}
${atmosphere}
vec3 clouds(vec3 dir){
  vec3 c=vec3(0.);
  if(place>.5)c=skylight(dir);
  else{
  float phi=atan(dir.x,dir.z),el=asin(dir.y);
  vec2 p=vec2(.5156+(phi-.298)/2.35619,.012+el*.86);
  p+=vec2(.049*sin(turn)+.009*cos(turn*2.+el*8.),.005*sin(turn*2.+phi*4.));
  p.x=abs(p.x);
  vec3 skyColor=texture2D(sky,clamp(p,.001,.999)).rgb;
  skyColor=pow(skyColor,vec3(1.54,1.55,1.52))*vec3(1.08,.998,.905);
  vec3 ray=normalize(sunDir);
  float d=length(dir-ray);
  float nearLight=exp(-d*4.);
  float air=exp(-abs(el)*6.);
  c=mix(skyColor,vec3(1.,.585,.27),air*.26);
  c*=vec3(.98,.925,.91)+.105*air;
  c+=vec3(1.,.63,.36)*(.316*nearLight+.24*exp(-d*13.)+.25*exp(-d*34.));
  c=mix(c,vec3(1.45,1.27,.97),1.-smoothstep(.0217,.024,d));
  }
  return daylightSky(skyWind(c,dir),dir);
}
void main(){
  vec2 nearUV=vec2(vUv.x,(vUv.y-1.)*aperture.z+1.-aperture.w);
  if(aperture.x!=1.&&(vUv.y<.388||nearUV.y<.0||nearUV.y>1.))discard;
  // Bend all depth layers together at a wet pane, including the tunnel.
  vec4 droplet=beads(vUv);
  nearUV+=droplet.xy;
  vec2 worldUV=vec2(aperture.y+nearUV.x*aperture.x,nearUV.y);
  vec2 q=(worldUV*2.-1.)*vec2(.843091,.474239);
  vec3 ray=normalize(vec3(q.x,q.y*.99237-.12327,.99237+q.y*.12327));
  vec3 color=vec3(0.);
  if(abs(gate)<1.61){
    gl_FragColor=vec4(glassWater(tunnel(vec3(.05),ray),droplet),1.);return;
  }
  vec4 rock=distant(worldUV);
  float skyShare=0.;
  if(ray.y>=-.0001||place==4.||place==8.||place==9.){
    skyShare=1.-rock.a;
    color=rock.a>.999?rock.rgb:clouds(ray)*(1.-rock.a)+rock.rgb;
  }else if(place==3.&&!relief){
    color=dunes(ray,rock);
  }else{
    // Ray intersection with the level of the bay. Successive capillary
    // waves filter to the right scale as they reach the horizon.
    vec2 xz=ray.xz*(-18./ray.y);
    vec2 flow=vec2(cos(turn*3.),sin(turn*3.));
    vec2 p=xz*vec2(.568888889,2.3);
    p.x+=clock*1024./144.;
    float wave=noise(p+flow*1.6);
    float cut=noise(p*3.+flow*4.+vec2(1.5,wave)*2.);
    float chop=noise(p*11.-flow*3.);
    // Long swells survive the mip filter at a grazing angle. Combine
    // their slope with shorter ripples projected at the same rail speed.
    // Each x frequency advances a whole number of texture widths per lap.
    vec2 undertow=vec2(cos(turn*4.),sin(turn*4.));
    float swell=noise(p*vec2(.25,.073)+flow*.82)-.5;
    float crosswind=noise(p*vec2(.5,.181)-undertow*1.57+vec2(0.,swell))-.5;
    float n=(wave-.5)*.68+(cut-.5)*.54+(chop-.5)*.26+crosswind*.52+swell*.39;
    float roll=smoothstep(.008,.132,-ray.y);
    vec3 normal=normalize(vec3((cut+wave-1.)*.078+swell*.041,1.,.147*n));
    vec3 ref=reflect(ray,normal);
    float spec=dot(ref,normalize(sunDir));
    float shine=exp(-max(0.,1.-spec)*2600.);
    float ring=exp(-max(0.,1.-spec)*270.);
    float horiz=exp(ray.y*4.);
    float column=exp(-abs(ray.x-sunDir.x*ray.z)*5.7);
    vec3 deep=place==11.?vec3(.04,.049,.06):place==5.?vec3(.071,.163,.142):vec3(.046,.052,.057);
    vec3 warm=place==11.?vec3(.17,.197,.213):place==1.?vec3(.66,.369,.278):place==2.?vec3(.437,.362,.463):
      place==5.?vec3(.667,.542,.403):vec3(.696,.438,.289);
    if(place==6.||place==7.){
      deep=vec3(.056,.116,.104);warm=mix(vec3(.321,.372,.264),warm,.251);
    }
    vec3 base=mix(deep,warm,horiz*.95);
    color=base+vec3(.277,.223,.194)*n+vec3(.401,.278,.145)*column*(.39+wave*.51)*(place==11.?0.:1.);
    float ripple=n*.061*(1.-horiz*.632);
    // Reflect the sight line, then reproject with the same camera tilt.
    // A linear flip in screen coordinates bent the distant shoreline.
    vec3 r=vec3(ray.x,-ray.y,ray.z);
    float f=max(.01,r.z*.99237-r.y*.12327);
    vec2 uv=.5+.5*vec2(r.x/.843091,(r.y*.99237+r.z*.12327)/.474239)/f;
    // The far bank and the sky share a rough reflection lobe. Filtering
    // only the rock mask cut a sharp triangular hole in the reflected sky.
    float footprint=.0038+(1.-horiz)*.021;
    vec2 reflected=uv+vec2(.024*n,ripple*1.41);
    vec2 taps=vec2(footprint*.305,footprint);
    vec4 ridge=distant(reflected)*.44+(distant(reflected+taps)+distant(reflected-taps))*.28;
    vec3 bounce=clouds(normalize(r+vec3(.013*n,ripple*.77,.0)));
    vec3 reflectedSky=mix(color,bounce*.857+.082*n,place==11.?.824:.528);
    vec3 muted=ridge.rgb*.686+ridge.a*(color*.195+.119*n);
    vec3 glint=muted+(1.-ridge.a)*reflectedSky;
    float reflectivity=(1.-smoothstep(.063,.416,-ray.y))*(place==1.?.868:.923);
    color=mix(color,glint,reflectivity);
    // The relief is rendered by a second camera below the water. Its
    // edges are premultiplied, including the transparent sky behind a
    // ridge. Filter both parts of the reflected view with one soft lobe.
    float rippleLight=smoothstep(.021,.316,-ray.y);
    vec2 slope=vec2((.026*n+.014*swell)/aperture.x,ripple*1.06+.009*crosswind);
    vec2 specular=vec2(nearUV.x,1.-nearUV.y)+slope*(.18+.82*roll);
    vec2 offset=vec2((.002+.006*abs(swell))/aperture.x,.006+.016*rippleLight)*(.1+.9*roll);
    vec2 second=offset*vec2(-2.6,.52);
    vec4 islands=.28*texture2D(shore,specular)+
      .22*(texture2D(shore,specular+offset)+texture2D(shore,specular-offset))+
      .14*(texture2D(shore,specular+second)+texture2D(shore,specular-second));
    float fresnel=(.85-.42*smoothstep(.037,.326,-ray.y));
    vec3 reflectedLand=islands.rgb*(.84+.126*n-.081*rippleLight)+islands.a*vec3(.085,.077,.062)*n;
    color=color*(1.-islands.a*fresnel)+reflectedLand*fresnel;
    float visible=(1.-.893*ridge.a)*(1.-islands.a)*(place==11.?0.:1.);
    color+=vec3(1.,.808,.462)*(shine*2.23+ring*.493)*visible*(1.-.974*curveCover(room.z));
    if(place>0.){
      rock*=smoothstep(-.035,-.005,ray.y);
    }
    color=color*(1.-rock.a)+rock.rgb;
  }
  if(weather)color=mix(color,drifting(color,ray),room.x);
  vec3 horizonLayer=throughAir(color,900.,ray,0.);
  if(ray.y<0.&&skyShare==0.){
    float reflection=smoothstep(.607,1.25,shineOf(color));
    horizonLayer+=vec3(.378,.302,.224)*reflection*(1.-room.x)*(1.-room.z);
  }
  color=mix(horizonLayer,color,skyShare);
  // A short exposure along the path of fast foreground details reduces
  // retinal judder. Keep the distant island and skyline detail intact.
  vec4 train=texture2D(nearby,nearUV);
  float depth=1.3/max(.00003,1.-texture2D(eyeDepth,nearUV).x);
  if(!printing&&depth<78.){
    vec2 smear=vec2(.00119*min(1.,15./depth)*(1.-smoothstep(40.,78.,depth)),0.)/aperture.x;
    train*=.32;
    train+=.235*(texture2D(nearby,nearUV+smear)+texture2D(nearby,nearUV-smear));
    train+=.105*(texture2D(nearby,nearUV+2.*smear)+texture2D(nearby,nearUV-2.*smear));
  }
  if(train.a>.002)train.rgb=throughAir(train.rgb/max(.001,train.a),depth,ray,1.)*train.a;
  color=color*(1.-train.a)+train.rgb;
  color=precipitation(color,worldUV,ray);
  if(abs(gate)<4.)color=mix(tunnel(color,ray),interior(color,ray,0.),smoothstep(3.62,4.,abs(gate)));
  else color=interior(color,ray,0.);
  color=glassWater(color,droplet);
  float grainValue=noise(gl_FragCoord.xy)-.5;
  gl_FragColor=vec4(color*(1.-.16*min(1.,dot(q,q)))+grainValue*.012,1.);
}`;
// Project the USGS grid into metres relative to the fixed railcar eye.
// This layer is rendered once. Nearer islands continue to move through it.
const mountainVertex=`
attribute float lit;
varying vec3 surface,axis;
varying float luma;
void main(){
  surface=position;
  axis=normal;
  luma=lit;
  gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
}`;
const mountainFrag=`
uniform sampler2D grain;
varying vec3 surface,axis;
varying float luma;
float grit(vec2 p){return texture2D(grain,p/256.).r-.5;}
void main(){
  if(surface.y< -18.||-surface.z<3450.)discard;
  vec3 v=normalize(surface);
  float d=length(surface);
  vec2 uv=(surface.xy+surface.z*vec2(.24,-.16))/47.;
  float noise=grit(uv)*.55+grit(uv*3.03)*.33+grit(uv*9.1)*.28+grit(uv*23.9)*.2;
  vec3 n=normalize(axis+vec3(.12*grit(uv*3.),noise*.19,grit(uv*.93)*.16));
  vec3 sunbeam=normalize(vec3(.307,.146,-1.));
  float toSun=distance(v,sunbeam);
  float glare=exp(-toSun*3.);
  float sky=max(0.,n.y);
  float face=max(0.,dot(n,sunbeam));
  float trees=1.-smoothstep(680.,1075.,surface.y+190.*noise-158.*n.y);
  float snow=smoothstep(1230.,1480.,surface.y+noise*220.+n.y*290.+n.x*150.)*smoothstep(.43,.89,n.y);
  vec3 rock=mix(vec3(.257,.191,.178),vec3(.14,.128,.092),trees);
  rock=mix(rock,vec3(.72,.622,.585),snow*.98);
  vec3 ambient=vec3(.237,.23,.284)+sky*vec3(.674,.635,.748);
  vec3 direct=vec3(2.85,1.995,1.17)*face*luma;
  vec3 c=rock*(ambient+direct)*(.836+.13*noise+.136*sky);
  // Long sightlines lose contrast. The lower layer of air is illuminated
  // by the same low sun as the upper ridges.
  float low=exp(-max(0.,surface.y)*.00289);
  float air=(1.-exp(-d*(.000041+.000065*low)));
  vec3 scattered=mix(vec3(.566,.367,.321),vec3(1.11,.702,.365),glare);
  c=mix(c,scattered,air);
  c+=(.84+noise*.45)*vec3(.205,.128,.062)*glare+vec3(.46,.322,.141)*exp(-toSun*16.);
  gl_FragColor=vec4(c,1.);
}`;
function ranges(scene,grain,terrain,left){
  const cols=1024,rows=1280,n=cols*rows;
  if(terrain.byteLength!==3*n)throw Error('Bad terrain data');
  const heights=new Uint16Array(terrain,0,n);
  const lit=new Uint8Array(terrain,n*2,n);
  const points=new Float32Array(n*3),triangles=new Uint32Array((cols-1)*(rows-1)*6);
  const yaw=.174,c=Math.cos(yaw),s=Math.sin(yaw);
  let used=0;
  for(let row=0;row<rows;row++){
    const north=(665.607-row)*27.61552;
    for(let col=0;col<cols;col++){
      const i=col+row*cols,west=(925.83-col)*27.61552;
      const x=north*c-west*s,z=-west*c-north*s;
      points[3*i]=x;
      points[3*i+1]=(heights[i]*.1-2083)*.937-18;
      points[3*i+2]=z;
      if(col===cols-1||row===rows-1||z>-1260||x>(left?.12:.927)*-z+143||x<(left?1.95:.927)*z-143)continue;
      triangles[used++]=i;triangles[used++]=i+cols;triangles[used++]=i+1;
      triangles[used++]=i+cols;triangles[used++]=i+1+cols;triangles[used++]=i+1;
    }
  }
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.BufferAttribute(points,3));
  geometry.setAttribute('lit',new T.BufferAttribute(lit,1,true));
  geometry.setIndex(new T.BufferAttribute(triangles.subarray(0,used),1));
  geometry.computeVertexNormals();
  const mountain=new T.Mesh(geometry,new T.ShaderMaterial({vertexShader:mountainVertex,fragmentShader:mountainFrag,
    side:T.DoubleSide,uniforms:{grain:{value:grain}}}));
  mountain.frustumCulled=false;scene.add(mountain);
}

// Needles and branches come from the eight measured plant views.
const trunkVert=`
uniform float gust;
varying vec3 point,local;
varying vec3 paint;
varying vec2 leaf;
void main(){
  paint=color;
  vec4 p=modelMatrix*vec4(position,1.);
  if(uv.x< -1.5){
    float t=smoothstep(3.,15.,position.y-uv.y);
    p.x+=t*(.136*sin(17.*gust+.428*position.x)+.091*sin(41.*gust+position.z));
    p.y+=t*.067*sin(32.*gust+position.x*1.311);
  }
  point=p.xyz;local=position;leaf=uv;
  gl_Position=projectionMatrix*viewMatrix*p;
}`;
const trunkFrag=`
uniform sampler2D trees,grain,aggregate;
uniform float zone;
varying vec3 point,paint,local;
varying vec2 leaf;
void main(){
  vec3 col=paint;
  vec3 facing=cross(dFdx(point),dFdy(point));
  vec3 N=facing/max(length(facing),.00001);
  // The lake is composited after both passes. Clip submerged geometry
  // here so the observer and the mirror meet at the same waterline.
  if(point.y< -18.&&zone!=4.&&zone!=8.&&zone!=9.)discard;
  if(leaf.x>=0.){
    vec4 pine=texture2D(trees,leaf);
    if(pine.a<.36)discard;
    col*=pine.rgb*vec3(1.21,1.,.872);
    if(zone==1.&&leaf.y<.5){
      float red=.57+.39*sin(leaf.x*16.+point.z*.037+leaf.y*5.);
      col*=mix(vec3(2.02,1.49,.87),vec3(3.378,1.013,.525),red);
    }else if(zone==2.){
      float snow=smoothstep(.055,.419,pine.g)*.878;
      col=mix(col*vec3(.941,1.006,1.114),vec3(.814,.715,.704),snow);
    }else if(zone==4.)col*=vec3(1.06,2.67,1.18);
    else if(zone==5.)col*=vec3(1.37,2.13,1.377);
  }else if(point.z> -9.32){
    // Work in the stone's coordinates so the grain moves with it.
    // Both periods divide each 60 m section at the loop seam.
    float xx=local.x;
    float weather=texture2D(grain,vec2(xx*.05,local.z*.164)).r;
    float base=1.-smoothstep(-3.12,-2.49,local.y);
    float along=abs(mod(xx,3.)-1.5);
    if(local.z< -8.143){
      if(leaf.y>.5){
        vec3 map=texture2D(aggregate,local.xz*1.7).rgb;
        col=paint*(.56+.88*map.r+.274*map.g);
      }else{
        if(zone==2.||zone==11.)col=mix(col,vec3(.632,.562,.46),.402);
        else if(zone==1.||zone==3.||zone==8.||zone==9.)col*=vec3(1.23,.904,.693);
        col*=.79+.39*smoothstep(-3.44,-2.86,local.y);
      }
    }else if(local.y< -3.119){
      vec3 map=texture2D(aggregate,local.xz*.65+vec2(0.,.11*local.y)).rgb;
      float cap=smoothstep(.135,.917,abs(N.y));
      float rib=.8+.171*map.g+.327*map.r+.135*weather;
      float joint=smoothstep(.0,.024,1.5-along);
      float toe=length(vec2(max(0.,along-.175),max(0.,abs(local.z+7.75)-.14)));
      float contact=.429+.571*smoothstep(0.,.165,toe);
      col*=rib*contact*(.8+.2*joint)*(.653+.347*cap);
      if(zone==2.)col=mix(col,vec3(.581,.484,.474)*contact,cap*.292);
    }else{
      float glimmer=pow(max(0.,N.y),5.);
      col*=.718+.32*weather+.58*glimmer;
      col+=vec3(.067,.049,.028)*glimmer;
    }
    if(zone==7.||zone==10.)col*=.718;
    else if(zone==11.)col*=.424;
    col*=1.-.08*base;
  }else if(point.z< -26.){
    vec2 p=vec2(local.x-local.z*.638,local.y+local.z*.461)/256.;
    float grit=texture2D(grain,p*4.128).r-.5;
    float stain=texture2D(grain,p*.78).r-.5;
    float fall=clamp((local.y+14.1)*.043,.0,1.);
    float eaves=.63+.32*max(0.,dot(N,normalize(vec3(.67,1.,-.34))));
    if(zone==2.&&local.y> -17.&&point.z< -181.&&paint.r<.291&&paint.r>.14)
      col=mix(col,vec3(.646,.547,.486),smoothstep(.86,.982,abs(N.y)+.083*stain)*.682);
    if(zone==5.||zone==2.||zone==1.||zone==0.||zone>5.)
      col*=(.792+.21*fall)*(eaves+.168*grit+.192*stain+.137);
    if(zone==3.)col*=.888+.109*grit+.157*stain+.217*max(.0,-N.x);
    if(paint.r>.83&&paint.g>.459&&paint.b<.32)col=mix(col,paint,.67);
    col*=.72+.28*smoothstep(-18.,-15.97,local.y);
  }
  float haze=(1.-exp(point.z*.000614));
  float glare=exp(-2.94*length(normalize(point)-vec3(.286,.135,-.948)));
  vec3 air=mix(vec3(.569,.333,.194),vec3(.89,.542,.248),glare);
  if(zone==1.)air=vec3(.847,.471,.391);
  if(zone==2.)air=vec3(.636,.482,.523);
  if(zone==3.)air=vec3(1.,.643,.252);
  if(zone==4.)air=vec3(.598,.602,.444);
  if(zone==5.)air=vec3(.91,.617,.391);
  if(zone==6.)air=vec3(.924,.763,.447);
  if(zone==7.)air=vec3(.757,.727,.601);
  if(zone==10.)air=vec3(.666,.351,.289);
  if(zone==11.){
    air=vec3(.151,.171,.223);
    if(paint.r<.969)col*=vec3(.657,.616,.704);
    glare*=.046;
  }
  col=mix(col,air,haze)+vec3(.189,.113,.061)*glare;
  if(zone==3.)col*=vec3(1.128,1.077,1.);
  if(zone==5.)col*=vec3(1.016,1.112,1.036);
  gl_FragColor=vec4(col,1.);
}`;

// Compact buffers keep the cost proportional to the visible stretches
// of track. Each section wraps only after it is far outside the frustum.
export function district(grove){
  const v=[],c=[],uv=[],idx=[],trees=[];
  function pt(p,t,u=-1,w=-1){
    v.push(...p);c.push(...t);uv.push(u,w);
  }
  function face(a,b,d,e,k,root,surface=-1){
    const i=v.length/3;
    for(const p of [a,b,d,e])pt(p,k,root==null?-1:-2,root??surface);
    idx.push(i,i+1,i+2,i,i+2,i+3);
  }
  function tri(a,b,d,k,root){
    const i=v.length/3;
    for(const p of [a,b,d])pt(p,k,root==null?-1:-2,root);
    idx.push(i,i+1,i+2);
  }
  const shade=(k,d)=>k.map(n=>n*d);
  function beam(x,y,z,dx,dy,dz,k){
    const b=x-dx/2,r=x+dx/2,l=y-dy/2,h=y+dy/2,p=z-dz/2,q=z+dz/2;
    face([b,l,q],[r,l,q],[r,h,q],[b,h,q],k);
    face([b,h,q],[r,h,q],[r,h,p],[b,h,p],shade(k,1.53));
    face([r,l,q],[r,l,p],[r,h,p],[r,h,q],shade(k,1.86));
    face([b,l,p],[b,l,q],[b,h,q],[b,h,p],shade(k,.65));
    face([b,l,p],[r,l,p],[r,l,q],[b,l,q],shade(k,.51));
  }
  function tree(x,y,z,h,seed,light=1,width=.648){
    if(!Number.isFinite(h)||h<.075)return;
    if(grove){trees.push({x,y,z,h,seed,light,width});return;}
    const b=x-width*h*.5,r=x+width*h*.5,top=y+h,i=v.length/3;
    const s=(seed%4)*.25,t=1-(seed>>2)*.5;
    for(const [xx,yy,tx,ty,d] of [[b,y,s,t-.499,.35],[r,y,s+.249,t-.499,.51],[r,top,s+.249,t,1.28],[b,top,s,t,.83]]){
      pt([xx,yy,z],[.6*d*light,.53*d*light,.51*d*light],tx+.00045,ty-.00049);
    }
    idx.push(i,i+1,i+2,i,i+2,i+3);
  }
  function house(x,y,z,w,h,k,lit){
    // The roof projects past all four walls. The porch stands on pilings
    // driven into the same sloping shoreline as the building.
    const slate=[.091,.065,.058],oak=[.139,.081,.057],trim=[.56,.427,.31];
    const l=x-w*.555,r=x+w*.555,top=y+h,e=w*.272;
    const b=z+w*.389,p=z-w*.389,facade=z+w*.337;
    const tile=w>6.24?[.203,.081,.053]:[.146,.105,.087];
    beam(x,y+h/2,z,w,h,w*.674,k);
    face([l,top,b],[r,top,b],[r,top+e,z],[l,top+e,z],tile);
    face([r,top,p],[l,top,p],[l,top+e,z],[r,top+e,z],shade(tile,1.73));
    for(const u of [l,r])tri([u,top,p],[u,top,b],[u,top+e,z],shade(k,u===l?.61:1.186));
    beam(x,top-.067,b,w*1.128,.136,.17,oak);
    beam(x,top+e,z,w*1.124,.137,.152,trim);
    if(w>6.61)beam(x+w*.295,top+e,z-.43,.625,1.93,.605,slate);
    if(w>6.27){
      const ax=x-w*.288;
      beam(ax,top+e*.422,z+w*.218,1.85,1.29,1.614,trim);
      beam(ax,top+e*.422+.743,z+w*.218,2.121,.196,1.89,slate);
      beam(ax,top+e*.422,z+w*.218+.825,.919,.806,.064,lit?[.919,.585,.243]:oak);
    }
    const floors=h>6.92?2:1;
    for(let i=0;i<floors;i++)for(let f=0;f<3;f++){
      const q=x+w*(f-1)*.285;
      const door=i===0&&f===1;
      const m=door?3.05:1.47,y0=door?y+3.05:y+3.84+i*2.85;
      const frame=w*.155;
      beam(q,y0,facade+.04,frame+.18,m+.19,.09,slate);
      beam(q,y0,facade+.116,frame,m,.074,door?oak:lit&&f!==0?[.973,.648,.277]:[.231,.161,.12]);
      if(!door){
        beam(q,y0,facade+.17,.068,m,.047,oak);
        beam(q,y0-.12,facade+.17,frame,.066,.042,oak);
      }
    }
    const deckZ=facade+2.98;
    beam(x,-16.47,deckZ,w+.18,.24,5.95,oak);
    for(const off of [-.43,.43]){
      for(let j=1;j<=2;j++)beam(x+off*w,-17.22,facade+2.8*j,.223,2.26,.208,slate);
    }
    beam(x,top-.31,facade+.084,w,.316,.172,shade(k,.41));
    for(const side of [-1,1]){
      beam(x+side*w*.41,y+2.88,facade+1.33,.129,3.87,.18,oak);
      beam(x+side*w*.319,y+1.27,facade+1.59,w*.334,.091,.12,trim);
    }
    beam(x,y+3.03,facade+.19,1.27,.22,.44,slate);
    for(let i=0;i<4;i++)beam(x,y+1.39-i*.291,facade+2.+i*.35,1.84,.296,.384,oak);
  }
  function build(mat){
    const g=new T.BufferGeometry();
    for(const [key,arr,n] of [['position',v,3],['color',c,3],['uv',uv,2]])g.setAttribute(key,new T.Float32BufferAttribute(arr,n));
    g.setIndex(idx);g.computeBoundingSphere();
    const root=new T.Mesh(g,mat);
    if(trees.length)grove(root,trees);
    return root;
  }
  return {pt,face,tri,beam,tree,house,build};
}

function villages(b,origin,rng){
  const fern=[.117,.105,.067],strand=[.221,.163,.111],stone=[.221,.142,.101];
  // The next section evaluates the same surface at the common edge.
  // Mapped in metres, with a low quay between water and houses.
  for(const [layer,depth] of [592,359].entries()){
    const bank=x=>{
      const t=tau*(x+origin)/travel;
      const base=layer===0?Math.cos(t*3+1.77)+.35*Math.sin(t*8+2.73)-.13:
        Math.cos(t*4+2.85)+.43*Math.sin(t*7+1.91)-.47;
      const broad=Math.max(0,base);
      const relief=Math.max(0,broad+.19*Math.cos(27*t+3*layer)+.062*Math.sin(58*t+layer)+.048*Math.cos(99*t)+.03*Math.sin(167*t));
      const crest=(.23+.77*relief)*broad**.43*[28,10][layer];
      const z=-depth+Math.min(1,broad)*[73,44][layer]+Math.sin(t*12)*6;
      const rim=Math.min(1,broad*5);
      return {base,broad,crest,rim,z};
    };
    const line=x=>{
      const {crest,rim,z}=bank(x);
      const y=-18;
      return [[x,y,z],[x,y+rim*.85,z-rim*.88],[x,y+rim*1.43,z-rim*5.8],
        [x,y+rim*1.59,z-rim*16],[x,y+rim*1.89+crest*.6,z-rim*24.5],
        [x,y+rim*2+crest,z-rim*48],[x,y,z-rim*58]];
    };
    for(let x=-30;x<30;x+=2){
      const {crest,rim,z}=bank(x);
      if(!rim&&bank(x+2).rim===0)continue;
      const s=line(x),e=line(x+2);
      for(const [j,tint] of [stone,strand,fern,fern,fern,fern].entries()){
        const light=.834+.194*Math.sin((x+origin)*.21+j)+rng()*.155;
        b.face(s[j],s[j+1],e[j+1],e[j],tint.map(c=>c*light));
      }
      // Sink trunks below the terrain, including at rapid changes in slope.
      for(let j=0;j<3;j++){
        const h=(.52+rng()*.715)*rim*10.07;
        const yy=j===0?0:j===1?.49:.89;
        b.tree(x,-18+crest*yy,z-rim*(j===0?17:j===1?24.5:48),
          Math.min(h,crest*2.37+rim*3.4),Math.floor(rng()*8),.92+rng()*.91,.414+rng()*.36);
      }
      if(layer===0&&crest>7){
        // Interpolate along the actual two triangles of the steep bank.
        // The original three rows left a bald wedge beneath the treetops.
        const a=16,bend=24.5-a;
        for(let k=0;k<4;k++){
          const j=(origin+x)*83.13+122.*k;
          const q=fract(Math.sin(j)*4162.);
          const f=(k+.21+.58*q)/4;
          const ht=5.67+3.53*fract(Math.cos(j+31.17)*7457.);
          b.tree(x,-18+rim*1.42+f*(.29*rim+.6*crest),z-rim*(a+f*bend),
            ht,(x+origin+7*k)&7,.68+.42*q,.579+.12*q);
        }
      }
      if(layer===0&&crest>6){
        for(let k=0;k<3;k++){
          let s=(k+.71)/3.65;
          const ht=5.61+4.24*fract(Math.sin(57.1*(x+origin)-14.*k)*3641.4);
          b.tree(x,-17.98+crest*(.6+.4*s),z-24.5-s*23.5,ht,(x+origin+32+k)&7,.785+.113*k,.701);
        }
      }
      if(x%10===0&&rim===1&&bank(x-4).rim===1&&bank(x+4).rim===1&&layer===1&&rng()>.31){
        const w=5.5+2*rng();
        const k=[[.506,.44,.345],[.28,.137,.091],[.229,.183,.147],[.322,.25,.141]][Math.floor(rng()*4)];
        const h=rng()>.45?7.38+rng()*.81:5.29+rng()*.62;
        b.house(x,-17.84,z-9.74,w,h,k,rng()>.51);
      }
    }
  }
}
function embankment(b,origin,rng){
  const metal=[.094,.065,.056],dark=[.046,.034,.028],silver=[.375,.252,.156];
  const iron=[.153,.111,.088],granite=[.352,.282,.214],ballast=[.236,.182,.133];
  // The left opening sees the rail all the way to its mounting shoes.
  // Tie the weathered coping to a continuous, sloping gravel shoulder.
  const bed=z=>-3.253+(z+8.14)*.385;
  b.beam(0,-4.848,-7.768,60,3.204,.762,dark);
  b.face([-30,bed(-8.14),-8.14],[30,bed(-8.14),-8.14],[30,bed(-9.19),-9.19],[-30,bed(-9.19),-9.19],ballast,null,1);
  for(let i=-30;i<30;i+=3){
    const x=i+1.5,z=-7.75;
    b.beam(x,-3.185,-7.75,2.99,.13,.78,granite);
    b.beam(x,-3.163,-7.359,2.99,.057,.021,iron);
    b.beam(x,-3.094,z,.418,.052,.348,dark);
    b.beam(x,-3.008,z,.185,.121,.19,iron);
    b.beam(x,-2.308,z,.115,1.373,.141,metal);
    for(const s of [-1,1]){
      for(const j of [-1,1])b.beam(x+.16*s,-3.052,z+.126*j,.047,.034,.044,silver);
      b.tri([x,-3.062,z+.072],[x+s*.143,-3.066,z+.072],[x,-2.869,z+.072],iron);
    }
    b.beam(x,-1.63,z,.20,.072,.235,dark);
    b.beam(x,-1.571,z,.085,.045,.089,silver);
    // Stagger the heights and bends of each cluster. Tufts
    // start below the same slope, even at the edge of the 60 m section.
    for(let j=0;j<16;j++){
      const u=rng(),v=rng(),lean=rng(),tone=rng();
      const t=i+u*3,k=-8.3-.772*tone,y=bed(k)-.028;
      const height=(.128+v**3*.813)*(.746+.24*Math.sin((t+origin)*.952949));
      const color=tone<.26?[.257,.157,.064]:tone<.69?[.165,.145,.061]:[.282,.226,.097];
      for(let l=-1;l<=1;l++){
        const reach=.173*l-.248*lean,tip=t+reach,mid=t+.41*reach;
        const h=height*(1-.204*Math.abs(l));
        b.face([t-.023,y,k],[t+.022,y,k],[mid+.015,y+.556*h,k-.037],[mid-.018,y+.556*h,k-.036],color);
        b.tri([mid+.015,y+.556*h,k-.037],[mid-.018,y+.556*h,k-.036],[tip,y+h,k-.087],color);
      }
    }
  }
  for(const y of [-1.71,-1.98,-2.19]){
    b.beam(0,y,-7.75,60,y===-1.71?.043:.013,.045,dark);
  }
}
function telegraph(b){
  const metal=[.094,.065,.056],dark=[.046,.034,.028],silver=[.375,.252,.156],mast=[.124,.085,.066];
  const x=17,z=-17.9;
  // A weathered line of trackside telegraph poles. Wire ends agree with
  // the following section and sag parabolically between the insulators.
  b.beam(x,-4.5,z,.232,20,.232,mast);
  b.beam(x,5.5,z,.266,.13,.25,dark);
  b.beam(x,4.67,z,1.97,.113,.121,dark);
  for(const off of [-.808,-.43,.448,.803]){
    b.beam(x+off,4.825,z,.046,.258,.057,metal);
    for(let n=0;n<3;n++)b.beam(x+off,4.848+n*.05,z,.123,.034,.105,silver);
  }
  b.beam(x,1.356,z+.123,.292,.484,.024,silver);
  for(let i=0;i<3;i++)b.beam(x,1.197+i*.128,z+.141,.262,.045,.012,dark);
  for(const [i,h] of [4.91,4.91,5.51].entries()){
    const X=x+[-.79,.79,0][i],cable=t=>h-(i===1?4.34:2.37)*t*(1-t);
    for(let j=0;j<24;j++){
      const a=X+j*2.5,bx=a+2.5,s=cable(j/24),e=cable((j+1)/24);
      b.face([a,s,z],[bx,e,z],[bx,e+.021,z],[a,s+.021,z],metal);
    }
  }
}
function growth(b,origin,rng){
  // Uneven groups staggered on both sides of the telephone line.
  const count=rng()<.33?0:1+Math.floor(rng()*6);
  let center=rng()*42-22;
  for(let i=0;i<count;i++){
    const t=center+i*3.3;
    const far=rng()<.6;
    const z=far?-32-rng()*22:-12.2-rng()*3.91;
    const h=far?13+rng()**2*17:3.7+rng()*6.82;
    b.tree(t,far?z*.398:-6.1,z,h,Math.floor(rng()*8),far?1.1:.846,.41+rng()*.28);
  }
  for(let i=0;i<37;i++){
    b.tree(-30+i*1.633,-7.2,-9.96-rng()*1.27,2.52+2*rng(),5+Math.floor(rng()*3),.93,1.27);
  }
}
// Small flocks cross the line of sight independently of the train. A
// gull's inner wing drives the stroke. The tips trail it, then glide.
function flight(scene,material){
  const rng=sequence(861),birds=[];
  for(const [pan,high,away,count] of [[314,11,136,4],[1240,23,171,6]]){
    for(let i=0;i<count;i++){
      birds.push({x:pan+i*3.36+rng()*2,y:high+(rng()-.5)*7,z:-away+(rng()-.5)*34,
        phase:rng()*tau,beats:348+Math.round(rng()*32),size:.82+rng()*.27});
    }
  }
  const positions=new T.BufferAttribute(new Float32Array(birds.length*42*3),3);
  positions.setUsage(T.DynamicDrawUsage);
  const colors=new T.BufferAttribute(new Float32Array(positions.count*3),3);
  const uv=new T.BufferAttribute(new Float32Array(positions.count*2),2);
  for(let i=0;i<positions.count;i++){
    const side=i%42>=18&&i%42<36;
    colors.setXYZ(i,side?.182:.113,side?.137:.071,side?.113:.055);
    uv.setXY(i,-1,-1);
  }
  const shape=new T.BufferGeometry();
  shape.setAttribute('position',positions);shape.setAttribute('color',colors);shape.setAttribute('uv',uv);
  const flock=new T.Mesh(shape,material);
  flock.frustumCulled=false;scene.add(flock);
  return t=>{
    let at=0;
    for(const bird of birds){
      const x=travel*(fract((bird.x-2*t*pace)/travel+.5)-.5);
      if(Math.abs(x)>178)continue;
      const u=t*tau/period,phase=u*bird.beats+bird.phase;
      const power=Math.min(1,Math.max(0,.23+Math.sin(u*21+bird.phase*.7)));
      const y=bird.y+Math.sin(u*6+bird.phase)+.063*power*Math.sin(phase+Math.PI);
      const bank=.33*Math.cos(u*12+bird.phase)+.11;
      const z=bird.z+5.7*Math.sin(u*7+bird.phase);
      const point=(a,h,d)=>positions.setXYZ(at++,x+a*bird.size,y+(h+d*bank)*bird.size,z+d*bird.size);
      for(const k of [-1,1]){
        const wing=(j,rear)=>{
          const s=j/3;
          const run=.98*s;
          const angle=.116+.81*power*Math.sin(phase-s*.83);
          const h=Math.sin(angle)*run+.117*Math.sin(s*Math.PI);
          const chord=.293*(1.-s**3);
          point(.28*s*s-.134+chord*rear,h,Math.cos(angle)*run*k);
        };
        for(let j=0;j<3;j++){
          wing(j,0);wing(j+1,0);wing(j,1);wing(j,1);wing(j+1,0);wing(j+1,1);
        }
      }
      point(-.39,.04,0);point(.286,-.012,.089);point(.286,-.012,-.089);
      point(-.36,.06,0);point(.015,-.087,0);point(.334,.025,0);
    }
    shape.setDrawRange(0,at);flock.visible=!!at;
    if(at)positions.needsUpdate=true;
  };
}
function trackside(scene,trees,grain,woodland,sunDir,basalt){
  const edge=verge(scene,woodland,sequence);
  const section=()=>district(edge?.grove);
  const rng=sequence(321),groups=[];
  const zone={value:0},gust={value:0};
  const mat=new T.ShaderMaterial({uniforms:{trees:{value:trees},grain:{value:grain},aggregate:{value:basalt||grain},zone,gust},side:T.DoubleSide,
    vertexShader:trunkVert,fragmentShader:trunkFrag,vertexColors:true});
  for(let x=0;x<travel;x+=60){
    for(const make of [villages,embankment,telegraph,growth]){
      const b=section();
      make(b,x,rng);
      if(edge&&make===growth)continue;
      const piece=b.build(mat);
      if(make===villages)piece.layers.enable(1);
      scene.add(piece);groups.push({x,piece,make,span:make===villages?692:101});
    }
  }
  const wings=flight(scene,mat),regional=sights(scene,mat,section,sequence);
  return {grove:edge?.grove,dispose:()=>edge?.dispose(),tracks(hidden){
    for(const {piece,make} of groups)if(make===embankment||make===telegraph){
      if(hidden){piece.userData.wasVisible=piece.visible;piece.visible=false;}
      else piece.visible=piece.userData.wasVisible;
    }
  },update(clock,place,local,ride){
    zone.value=place;gust.value=clock*tau/period;
    wings(clock);
    const distance=clock*pace;
    edge?.(distance,place,sunDir.value,[0,1,2,3,4,5,5,4,3,3,4,2][place]);
    regional(place,local*pace,local,ride);
    const wires=document.body.dataset.wires!=='off';
    for(const {x,piece,span,make} of groups){
      const village=make===villages;
      const pan=village?place*367+distance-local*pace:0;
      piece.position.x=fract((pan+x-distance+travel*.5)/travel)*travel-travel*.5;
      piece.visible=Math.abs(piece.position.x)<span;
      if(village)piece.visible=piece.visible&&(place===0||!window.gosterWorld&&place<3);
      if(make===growth)piece.visible=piece.visible&&!edge&&place!==3;
      if(make===telegraph)piece.visible=piece.visible&&wires&&(place===0||place===1);
    }
  }};
}

// Sample the visible area of the sun over the glass. This small light
// map is shared by the entire cabin. A single leaf should not toggle the
// illumination on a whole tabletop as it moves across the line of sight.
const sunlight=`
uniform sampler2D outside;
uniform float gate,place;
uniform vec3 sunDir;
varying vec2 vUv;
void main(){
  vec2 start=vec2(.5+.604*sunDir.x,.634+1.076*sunDir.y);
  vec2 q=start+(vUv-vec2(.63,.18))*vec2(.074,.036);
  float cover=0.,weight=0.;
  for(int j=-4;j<=4;j++){
    for(int i=-4;i<=4;i++){
      vec2 o=vec2(float(i),float(j))*.225;
      float w=max(0.,1.-dot(o,o));
      // Include the angular sweep of the train during the exposure.
      cover+=w*texture2D(outside,q+o*vec2(.0214,.0298)).a;
      weight+=w;
    }
  }
  float dim=1.-smoothstep(1.62,2.68,abs(gate+.219*(vUv.x-.5)));
  float local=place==11.?.088:place==7.?.437:place==10.?.519:place==4.?.371:place==2.?.544:place==1.?.746:place==5.?.85:1.;
  float glow=exp(-abs(mod(gate*12.5+13.25+(vUv.x-.5)*3.8,13.25)-6.625)*1.07);
  gl_FragColor=vec4((1.-dim)*local*(1.-.79*cover/weight),dim,glow*dim,1.);
}`;
export function coastline({scene,sky,skies,room,wet,basalt,faces,trees,grain,time,turn,terrain,woodland,left=false}){
  const place={value:0},gate={value:1000},sunDir={value:new T.Vector3(...lights[0])},weather={value:true};
  const camera=new T.PerspectiveCamera(2*Math.atan(tangent)*180/Math.PI,16/9,1.3,44000);
  camera.rotation.x=-.12358;
  const crags=new T.Scene();
  const crop=left?leftAperture(window.wallDesk?.projection,innerWidth/innerHeight):[1,0,1,0];
  if(left)camera.setViewOffset(1920,1080,crop[1]*1920,0,crop[0]*1920,1080);
  const rangeCam=camera.clone();
  if(left)rangeCam.setViewOffset(1920,1080,(crop[1]-.037)*1920,0,(crop[0]+.074)*1920,1080);
  ranges(crags,grain,terrain,left);
  // Cache the far ridges once per graphics context. Reflection rays and
  // direct rays then sample the same profile on every frame.
  const ridge=new T.FramebufferTexture(left?1536:3072,left?1536:1728);
  ridge.minFilter=ridge.magFilter=T.LinearFilter;
  const below=new T.Scene();
  const mirror=camera.clone();
  mirror.position.y=-36;mirror.rotation.x=-camera.rotation.x;mirror.layers.set(1);
  const reflected=new T.WebGLRenderTarget(left?612:1344,756);
  const route=trackside(below,trees,grain,woodland,sunDir,basalt);
  const tracks=new T.WebGLRenderTarget(left?960:1920,1080,{samples:left?2:4,depthTexture:new T.DepthTexture(left?960:1920,1080)});
  const printing={value:false};
  const aperture=new T.Scene(),illumination=new T.WebGLRenderTarget(128,64,{depthBuffer:false});
  layer(aperture,{outside:{value:tracks.texture},gate,place,sunDir},sunlight);
  const relief={value:false},horizon={value:ridge};
  const skyway=window.gosterWorld?balloons(below,sunDir,sequence):null;
  const pyramid=window.gosterWorld?plateau(below,grain,turn,sunDir,sequence,basalt):null;
  const rocks=window.gosterWorld?outcrops(below,grain,basalt,sunDir,turn,sequence,faces,route.grove):null;
  const mountain=window.gosterWorld?vistas(below,grain,place,sunDir,turn,weather,left):null;
  const plate=layer(scene,{aperture:{value:new T.Vector4(...crop)},sky:{value:sky},skies:{value:skies||sky},room,wet,pane:{value:sky},hasPane:{value:false},
    basalt:{value:basalt||sky},hasRock:{value:!!basalt},grain:{value:grain},clock:time,turn,
    place,gate,sunDir,weather,relief,printing,eyeDepth:{value:tracks.depthTexture},ranges:horizon,shore:{value:reflected.texture},nearby:{value:tracks.texture}},bay);
  let needBake=true;
  const clear=new T.Color();
  function photograph(renderer){
    // A separate pass contains only the landscape. It never has access
    // to an OS surface, web video, player, active album or another app.
    const w=2560,h=1440,print=new T.WebGLRenderTarget(w,h,{depthBuffer:false});
    const clean=new T.WebGLRenderTarget(w,h,{samples:4});
    const old=renderer.getRenderTarget(),alpha=renderer.getClearAlpha(),u=plate.material.uniforms.nearby;
    renderer.getClearColor(clear);
    const pixels=new Uint8Array(w*h*4);
    try{
      route.tracks(true);
      renderer.setRenderTarget(clean);renderer.setClearColor(0,0);renderer.clear();
      renderer.render(below,camera);
      u.value=clean.texture;printing.value=true;
      renderer.setRenderTarget(print);renderer.clear();
      renderer.render(plate,camera);
      renderer.readRenderTargetPixels(print,0,0,w,h,pixels);
    }finally{
      u.value=tracks.texture;printing.value=false;
      route.tracks(false);
      renderer.setRenderTarget(old);renderer.setClearColor(clear,alpha);
      clean.dispose();print.dispose();
    }
    const canvas=document.createElement('canvas');
    canvas.width=w;canvas.height=h;
    const context=canvas.getContext('2d',{alpha:false}),data=context.createImageData(w,h);
    for(let y=0;y<h;y++)data.data.set(pixels.subarray(y*w*4,(y+1)*w*4),(h-y-1)*w*4);
    context.putImageData(data,0,0);
    return canvas;
  }
  return {camera,photograph,reflect(map){plate.material.uniforms.pane.value=map;plate.material.uniforms.hasPane.value=!!map;},lightMap:illumination.texture,tick(renderer,inputs,stop){
    place.value=stop.place;gate.value=stop.gate;
    weather.value=document.body.dataset.weather!=='off';
    sunDir.value.fromArray(lights[stop.place]);
    sunDir.value.y+=(1.-room.value.x)*.046+room.value.y*.477;
    skyway?.(stop);rocks?.(stop);
    const egypt=pyramid?.(stop,renderer);
    relief.value=!!(mountain?.(stop)||egypt);
    horizon.value=relief.value?ridge:stop.range||ridge;
    const previous=renderer.getRenderTarget(),alpha=renderer.getClearAlpha();
    renderer.getClearColor(clear);
    renderer.setClearColor(0,0);
    if(needBake){
      // Keep just the resolved colour, releasing the depth and 4x MSAA
      // buffers immediately instead of carrying them for the full ride.
      const bake=new T.WebGLRenderTarget(ridge.image.width,ridge.image.height,{samples:4});
      try{
        renderer.setRenderTarget(bake);
        // Compile for the same offscreen colour space used by the cameras.
        // Issue the first-use shader work while the carriage loads, even
        // for stops currently out of sight. No polling or extra render loop.
        if(mountain){
          renderer.compile(below,camera);
          pyramid.compile(renderer);
          if(faces)renderer.initTexture(faces);
        }
        renderer.clear();renderer.render(crags,rangeCam);
        renderer.setRenderTarget(previous);
        renderer.initTexture(ridge);
        renderer.copyTextureToTexture(bake.texture,ridge);
      }finally{renderer.setRenderTarget(previous);bake.dispose();}
      crags.traverse(n=>{n.geometry?.dispose();n.material?.dispose();});crags.clear();
      needBake=false;
    }
    const w=Math.min(renderer.domElement.width,left?1080:2880);
    if(tracks.width!==w)tracks.setSize(w,Math.round(w*9/16/crop[0]));
    route.update(time.value,stop.place,stop.local,stop.ride);
    if(stop.place!==4&&stop.place!==8&&stop.place!==9){
      renderer.setRenderTarget(reflected);renderer.clear();renderer.render(below,mirror);
    }
    renderer.setRenderTarget(tracks);renderer.clear();renderer.render(below,camera);
    renderer.setRenderTarget(illumination);renderer.render(aperture,camera);
    renderer.setRenderTarget(previous);renderer.setClearColor(clear,alpha);
  },dispose(){
    route.dispose();pyramid?.dispose();
    for(const stage of [crags,below,aperture])stage.traverse(m=>{if(m.isInstancedMesh)m.dispose();m.geometry?.dispose();m.material?.dispose();});
    reflected.dispose();ridge.dispose();tracks.dispose();illumination.dispose();
  }};
}
