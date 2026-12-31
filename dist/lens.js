import * as T from './vendor/three.module.js';

// Two planes of focus, one at the row of spines and one following the
// reader. The CoC is computed from real depth so the moving case never gets
// blurred along with the room. No screenshot is taken during a transition.
export function lens(renderer,camera){
  const depth=new T.DepthTexture(1,1,T.UnsignedIntType);
  const target=new T.WebGLRenderTarget(1,1,{
    depthTexture:depth,colorSpace:T.SRGBColorSpace,
    samples:renderer.capabilities.maxSamples>=2?2:0,
  });
  const scale=new T.Vector2();
  const uniforms={
    picture:{value:target.texture},depth:{value:depth},
    nearFar:{value:new T.Vector2(camera.near,camera.far)},size:{value:scale},
    rack:{value:0},glass:{value:1},focus:{value:0},
    inv:{value:camera.projectionMatrixInverse},world:{value:camera.matrixWorld},
  };
  const surface=new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({
    uniforms,depthTest:false,depthWrite:false,
    vertexShader:`
      varying vec2 vUv;
      void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}
    `,
    fragmentShader:`
      uniform sampler2D picture,depth;
      uniform vec2 nearFar,size;
      uniform float rack,glass,focus;
      uniform mat4 inv,world;
      varying vec2 vUv;
      float metres(float d){
        return nearFar.x*nearFar.y/(nearFar.y-d*(nearFar.y-nearFar.x));
      }
      float noise(vec2 p){
        return fract(52.982*fract(dot(p,vec2(.06711056,.00583715))));
      }
      void main(){
        float d=texture2D(depth,vUv).r;
        vec4 wp=inv*vec4(vUv*2.-1.,2.*d-1.,1.);
        float z=(world*vec4(wp.xyz/wp.w,1.)).z;
        float distance=metres(d);
        float outside=smoothstep(1.8,6.5,-z);
        float diff=abs(z-focus);
        float room=smoothstep(.62,1.28,diff);
        float soft=mix(outside*1.46+min(.98,max(0.,diff-1.1)*.53),room*9.6,rack)*glass;
        float angle=6.2831853*noise(gl_FragCoord.xy);
        vec2 step=vec2(cos(angle),sin(angle));
        mat2 gold=mat2(-.73737,.67549,-.67549,-.73737);
        vec3 base=texture2D(picture,vUv).rgb;
        vec3 total=base;
        float weight=1.,ao=0.;
        // Film grain breaks up regular rings. At rest, skip the expensive
        // disc kernel across the full row of sharp artwork.
        if(soft>.39){
          for(int i=0;i<18;i++){
            step=gold*step;
            vec2 coord=vUv+step*(sqrt(float(i)+.26)*.24*soft)/size;
            vec3 color=texture2D(picture,coord).rgb;
            float nearSample=metres(texture2D(depth,coord).r);
            float l=max(color.r,max(color.g,color.b));
            float w=(1.+l*l*1.8)*smoothstep(-1.8,-.25,nearSample-distance);
            total+=w*color;weight+=w;
          }
        }
        vec3 c=total/weight;
        if(soft<1.1){
          for(int j=0;j<6;j++){
            step=gold*step;
            float radius=(2.+float(j)*2.2)*glass;
            float delta=distance-metres(texture2D(depth,vUv+step*radius/size).r);
            ao+=smoothstep(.025,.115,delta)*(1.-smoothstep(.43,1.12,delta));
          }
          c*=1.-.082*ao;
        }
        c*=1.-.62*rack*room;
        // A very subtle film toe, warm highlights and off-axis falloff.
        vec2 corner=(vUv-.5)*vec2(1.46,1.29);
        c*=1.-.55*dot(corner,corner);
        c=max(vec3(0.),c*1.044-.004);
        c=c/(1.+.08*c)+vec3(.0016,.00165,.0026);
        gl_FragColor=vec4(c,1.);
        #include <colorspace_fragment>
        gl_FragColor.rgb+=(noise(gl_FragCoord.xy+12.37)-.5)*.013;
      }
    `,
  }));
  surface.frustumCulled=false;
  const stage=new T.Scene(),ortho=new T.OrthographicCamera(-1,1,1,-1,0,1);
  stage.add(surface);
  function fit(){
    renderer.getDrawingBufferSize(scale);
    target.setSize(scale.x,scale.y);
  }
  return {
    prepare(object,scene){
      const previous=renderer.getRenderTarget();
      try{
        fit();
        if(object===scene)renderer.compile(stage,ortho);
        renderer.setRenderTarget(target);
        renderer.compile(object,camera,scene);
      }finally{renderer.setRenderTarget(previous);}
    },
    // Poll only programs still owned by the renderer. A shelf or room can
    // disappear at any time, including while its shaders are being linked.
    ready(){return renderer.info.programs.every(p=>p.isReady());},
    draw(scene,pull,z){
      fit();
      uniforms.rack.value=pull;
      uniforms.focus.value=z;
      uniforms.glass.value=T.MathUtils.clamp(scale.y/850,.7,2);
      renderer.setRenderTarget(target);
      renderer.render(scene,camera);
      renderer.setRenderTarget(null);
      renderer.render(stage,ortho);
    },
    releaseTarget(){target.setSize(1,1);},
    dispose(){surface.geometry.dispose();surface.material.dispose();target.dispose();}
  };
}
