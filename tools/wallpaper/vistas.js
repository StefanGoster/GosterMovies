// Metric camera, relative relief. Most panoramas span both openings.
// When a camera was pointed too far right of the second window, a
// companion exposure picks up the view beyond the wooden mullion.
// Both displays retain one sun, lake, track, train clock and 3D props.
import * as T from './vendor/three.module.js';

// Optical centre, horizontal scale, height, near and far focus, track
// baseline, white balance, contrast, and amount of aerial perspective.
const views={
  fuji:       [.527,.959,.353,  835,12600,187, [1.076,.871,.795],1.23,.065],
  matterhorn: [.505,1.39,.433,  882, 5750,196, [1.274,.963,.979],1.07,.076],
  picchu:     [.504, .944,.725,  272, 2450, 57, [1.044, .99,.831],1.06,.084],
  amalfi:     [.543,.839,.653,  495, 2110,119, [1.132,.973,.81], 1.22,.061],
  bled:       [.62,1.43,.306,  564, 3900,143, [1.147,.938,.723],1.16,.102],
  milford:    [.521,1.336,.501,  634, 3870,157, [1.123,1.072,.938],1.15,.119],
  goreme:     [.518,1.14,.75,   219, 1960, 77, [1.146,.869,.691],1.14,.106],
  valley:     [.491,1.237,.919,  490, 3590,153, [1.116,.988,.884], .93,.07],
  halong:     [.526,1.237,.31,  505, 5100,155, [1.038,.843,.752], .98,.083],
  reine:      [.435,1.256,.332,  536, 3540,141, [ .578,.618,.666],1.19,.112]
};
// Centre, field width and height of the additional left-hand relief.
// The small lake at Fuji shares its hillside with the main photograph.
const sideViews={
  amalfi:[.581,.622,.554], reine:[.409,.978,.363], milford:[.729,1.196,.571],
  picchu:[.826,1.71,.88], goreme:[.742,1.089,.926], valley:[.476,1.215,.697]
};
const vertexShader=`
attribute float disparity;
uniform vec4 lens;
uniform vec3 depth;
uniform bool inland,adjacent;
varying vec2 st;
varying float field;
varying vec3 point;
void main(){
  st=uv;
  field=disparity;
  float dx=uv.x-lens.x;
  // Taper the outer field of view. No mirrored peaks or doubled horizon.
  float x=dx*lens.y;
  float side=dx<0.?lens.x:1.-lens.x;
  float margin=adjacent?(dx<0.?.444:.358):(dx<0.?1.245:.774);
  float missing=max(0.,margin-side*lens.y);
  x+=missing*pow(abs(dx)/side,5.2)*sign(dx);
  if(adjacent)x-=.71;
  float z=1./mix(depth.y,depth.x,disparity);
  float y=(.12327+uv.y*.94124*lens.z-18./z)/.99237;
  if(inland){
    float bottom=lens.w;
    float v=bottom+uv.y*lens.z-(bottom+.053)*(1.-smoothstep(.0,.246,uv.y));
    y=(2.*v-1.)*.474239;
  }
  point=vec3(x*1.686182,y*.99237-.12327,-(.99237+y*.12327))*z;
  point.x-=depth.z;
  gl_Position=projectionMatrix*viewMatrix*vec4(point,1.);
}`;
const fragmentShader=`
uniform sampler2D exposure,grain;
uniform vec4 grade;
uniform vec3 mist,sunDir;
uniform float turn,air,place;
uniform bool weather;
varying vec2 st;
varying float field;
varying vec3 point;
void main(){
  vec4 film=texture2D(exposure,st);
  if(film.a<.49)discard;
  vec3 lit=pow(film.rgb,vec3(grade.a))*grade.rgb;
  float luma=dot(lit,vec3(.27,.663,.067));
  lit=mix(vec3(luma),lit,1.044);
  vec3 ray=normalize(vec3(point.xy,-point.z));
  float glare=exp(-length(ray-normalize(sunDir))*4.4);
  vec2 wind=vec2(sin(turn),cos(2.*turn));
  vec2 p=st*vec2(12.,7.)+2.81*wind;
  float cloud=texture2D(grain,p/256.).r;
  float shade=texture2D(grain,(2.8*p+3.*wind+cloud)/256.).r;
  float beam=smoothstep(.21,.91,.7*cloud+.3*shade);
  float haze=air*(1.07-field);
  if(weather){
    lit*=.866+.191*beam;
    haze+=.098*(1.-beam)*(1.-field);
    if(place==4.||place==7.){
      // Advect wisps along several different slopes. A single stretched
      // noise layer reads as horizontal stripes on a steep valley face.
      vec2 valley=mat2(.943,.327,-.327,.943)*(p+3.31*wind);
      valley+=vec2(.561*cloud+.137*shade,.297*shade+.281*cloud);
      float plume=texture2D(grain,(valley*vec2(1.29,2.77)+vec2(1.34*wind.x,cloud))/256.).r;
      float wisp=texture2D(grain,(valley*vec2(3.76,7.98)+vec2(shade,plume)+3.7*wind)/256.).r;
      float fog=smoothstep(.317,.913,.211*shade+.277*plume+.321*cloud+.191*wisp);
      float bank=exp(-abs(ray.y+.054-.054*shade+.06*(plume-.5))*6.1);
      haze+=(place==4.?.394:.236)*fog*bank;
    }
  }
  vec3 c=mix(lit,mist,haze);
  if(place==11.){
    float lamp=smoothstep(.479,.719,luma)*smoothstep(.872,1.,field);
    c+=lamp*vec3(.46,.202,.052);
  }else c+=vec3(.319,.181,.088)*glare*(1.-.7*field);
  gl_FragColor=vec4(c,1.);
}`;

export function vistas(scene,grain,place,sunDir,turn,weather,left=false){
  const values=new T.Uint16BufferAttribute(new Uint16Array(513*193),1,true);
  const grid=new T.PlaneGeometry(1,1,512,192);
  grid.setAttribute('disparity',values);
  grid.computeBoundingSphere();
  const u={lens:{value:new T.Vector4()},depth:{value:new T.Vector3()},grade:{value:new T.Vector4()},
    adjacent:{value:false},mist:{value:new T.Vector3()},air:{value:0},inland:{value:false},exposure:{value:null},
    grain:{value:grain},place,sunDir,turn,weather};
  const mesh=new T.Mesh(grid,new T.ShaderMaterial({uniforms:u,vertexShader,fragmentShader,side:T.DoubleSide}));
  mesh.visible=false;mesh.frustumCulled=false;
  scene.add(mesh);
  return stop=>{
    const photo=stop.range,relief=photo?.userData?.field;
    const profile=views[stop.key];
    mesh.visible=!!(profile&&relief);
    if(!mesh.visible){u.exposure.value=null;return false;}
    const [focus,width,rise,near,far,travel,tone,gamma,air]=profile;
    if(photo!==u.exposure.value){
      values.array.set(relief);values.needsUpdate=true;
      u.exposure.value=photo;
      const side=left&&(photo.userData.side?sideViews[stop.key]:
        stop.key==='fuji'?[.167,1.229,.385]:stop.key==='matterhorn'?[.228,1.342,.433]:null);
      u.adjacent.value=!!side;
      u.lens.value.set(...(side||[focus,width,rise]),stop.key==='picchu'?.246:.0);
      u.depth.value.set(1/near,1/far,0);
      if(side&&stop.key==='valley')u.grade.value.set(1.013,.742,.538,1.491);
      else if(side&&stop.key==='amalfi')u.grade.value.set(1.167,1.02,.893,1.032);
      else u.grade.value.set(...tone,gamma);
      u.air.value=air;
      const inland=['picchu','goreme','valley'].includes(stop.key);
      u.inland.value=inland;
      if(inland)mesh.layers.disable(1);
      else mesh.layers.enable(1);
      u.mist.value.fromArray(stop.key==='reine'?[.227,.32,.391]:
        stop.key==='milford'?[.721,.756,.716]:stop.key==='picchu'?[.921,.851,.686]:[.982,.737,.58]);
    }
    u.depth.value.z=travel*stop.ride;
    return true;
  };
}
