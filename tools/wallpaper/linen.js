// Pleats are a surface in compartment metres. Project from the same eye,
// focal length and roll as Cycles. Only the hanging portion can move.
import * as T from './vendor/three.module.js';

const textile=`
uniform float turn;
varying vec2 vThread,vScreen;
varying float flutter;
void main(){
  float v=uv.x, u=uv.y;
  float a=6.283185307*(4.81*v+.074*sin(11.*v+3.*u)+.101*cos(7.*u+5.*v)+.048*sin(v*18.+u*3.));
  vec3 p=vec3(-.809+v*(.242+.029*(1.-u))+.003*sin(a+.48)+.005*v*cos(7.*u),
              -.108+(.020+.002*cos(v*15.+u*4.))*sin(a),
              .607+1.26*u+.0038*(1.-u)*cos(a-1.));
  float free=(1.-u)*(1.-u)*(.26+.74*v);
  // A long pendulum swing and a smaller wave, delayed toward the hem.
  float air=sin(turn*17.+u*3.4-v*.73)*.56+cos(turn*12.+u*2.)*.29+
    .15*sin(turn*34.+v*6.-u*4.);
  float gust=pow(.5+.5*cos(turn*3.-2.),6.);
  flutter=free*(sin(turn*31.+4.*v+7.*u)+.43*sin(a+turn*41.+10.*u));
  p.x+=free*(.035+.029*gust)*air+.003*flutter;
  p.y+=.007*flutter+.0043*air*free;
  p.z+=free*(.0035*air*air+.0032*gust+.0018*flutter);
  vec3 eye=p-vec3(.031,-1.111,1.284);
  vec3 look=normalize(vec3(.04,1.111,-.138));
  vec3 right=normalize(vec3(look.y,-look.x,0.));
  vec3 up=cross(right,look);
  float d=dot(eye,look);
  vec2 xy=vec2(dot(eye,right),dot(eye,up)*1.777777778)*(21.35/18.);
  gl_Position=vec4(xy,d-.77,d);
  vThread=uv;
  vScreen=.5+.5*xy/d;
}`;
const fibre=`
uniform vec4 room,hearth;
uniform sampler2D sunlight,shade,cover;
uniform float turn;
varying vec2 vThread,vScreen;
varying float flutter;
float seam(float x,float width){
  float px=fwidth(x)*.62;
  return 1.-smoothstep(width-px,width+px,abs(x));
}
void main(){
  vec3 lightState=texture2D(cover,vScreen).rgb;
  float light=lightState.r*(.885+.087*sin(turn*8.+vScreen.x*2.)+.032*sin(turn*17.));
  vec3 weave=mix(texture2D(shade,vThread).rgb,texture2D(sunlight,vThread).rgb,light);
  // The folded selvage and two fine woven stripes follow the contour.
  vec2 mm=vec2((1.-vThread.x)*518.,vThread.y*1100.);
  float edge=min(mm.x,mm.y*.78);
  float fold=1.-smoothstep(11.5,12.8,edge);
  float yarn=seam(edge-8.,.48)*smoothstep(.09,.4,fract((mm.x-mm.y)*.27));
  float stripe=seam(mm.x-20.,1.05)+seam(mm.x-25.,.41);
  weave*=mix(vec3(1.),vec3(.68,.49,.37),clamp(stripe*.86+fold*.337+yarn*.22,0.,1.));
  weave*=(1.+.043*flutter+.079*seam(edge-11.43,.51)-.21*seam(edge-12.46,.47));
  weave*=mix(vec3(.463,.342,.267),vec3(1.),room.x);
  weave*=1.-.46*lightState.g;
  float nearLamp=smoothstep(.0,.83,-hearth.x+.35);
  weave+=weave*vec3(1.,.493,.17)*nearLamp*hearth.w*exp(-7.*length((vScreen-vec2(.216,.635))*vec2(1.6,1.)))*1.92;
  gl_FragColor=vec4(weave+lightState.b*vec3(.119,.069,.035),1.);
}`;
export function linen(scene,images,turn,lightMap,room){
  const geometry=new T.PlaneGeometry(1,1,196,100);
  const material=new T.ShaderMaterial({transparent:true,depthTest:true,depthWrite:true,side:T.DoubleSide,
    forceSinglePass:true,vertexShader:textile,fragmentShader:fibre,uniforms:{
      room,hearth:room.hearth||{value:new T.Vector4(0,0,0,0)},sunlight:{value:images['linen-sun']},shade:{value:images['linen-shade']},cover:{value:lightMap},turn}});
  const cloth=new T.Mesh(geometry,material);
  cloth.frustumCulled=false;
  cloth.renderOrder=101;
  scene.add(cloth);
  return cloth;
}
