/* What things outside the store are made of: wet car paint, chrome, rubber and
   glass, and weathered concrete, timber and painted metal. Both materials read
   the shape itself, so nothing needs its own layout. */
(() => {
  'use strict';

  // Three kinds of grain in one picture: concrete, timber and painted metal.
  // A photograph replaces this drawing when the PC has one.
  function grains(ctx, w, h) {
    let seed = 77;
    const random = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    const data = ctx.createImageData(w, h), bands = Array.from({ length: h }, () => random());
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4, speck = random();
      data.data[i] = 128 + (speck - 0.5) * 70 + (speck > 0.985 ? -60 : 0);
      data.data[i + 1] = 128 + (bands[(y + Math.round(Math.sin(x * 0.0123) * 5) + h) % h] - 0.5) * 90 + (speck - 0.5) * 14;
      data.data[i + 2] = 128 + (speck - 0.5) * 18 + (speck > 0.997 ? 70 : 0);
      data.data[i + 3] = 255;
    }
    ctx.putImageData(data, 0, 0);
  }

  const bump = `
    vec3 gmBump(vec3 normal, vec3 eye, float height, float amount, float face) {
      vec3 dx = dFdx(eye), dy = dFdy(eye), a = cross(dy, normal), b = cross(normal, dx);
      float turn = dot(dx, a) * face;
      return normalize(abs(turn) * normal - sign(turn) * amount * (dFdx(height) * a + dFdy(height) * b));
    }`;

  /* Concrete, timber or painted metal. Boxes keep their grain along the longest
     side, so a post runs upwards and a beam sideways. */
  const KINDS = { concrete: [[1, 0, 0], 0.9, 0.64, 0.0036, 0], timber: [[0, 1, 0], 1.1, 0.89, 0.0043, 0], metal: [[0, 0, 1], 0.55, 0.16, 0.0006, 1] };
  // Bake height gradients once per surface. The normal and roughness maps
  // share the photographed tile, its scale and its wrap with no extra UVs.
  function relief(THREE, own, source, power, limit=768) {
    const image=source.image;
    const ratio=Math.min(1,limit/Math.max(image.width,image.height));
    const w=Math.max(1,Math.round(image.width*ratio)),h=Math.max(1,Math.round(image.height*ratio));
    const canvas=document.createElement('canvas');
    canvas.width=w; canvas.height=h;
    const c=canvas.getContext('2d');
    if(!c)return {};
    c.drawImage(image,0,0,w,h);
    const pixels=c.getImageData(0,0,w,h).data;
    const luma=new Float32Array(w*h);
    for(let i=0;i<luma.length;i++)
      luma[i]=(pixels[4*i]*.26+pixels[4*i+1]*.64+pixels[4*i+2]*.1)/255;
    const normal=new Uint8Array(4*w*h),rough=new Uint8Array(4*w*h);
    for(let y=0,i=0;y<h;y++)for(let x=0;x<w;x++,i++){
      const u=luma[y*w+(x+w-1)%w],v=luma[y*w+(x+1)%w];
      const a=luma[(y+h-1)%h*w+x],b=luma[(y+1)%h*w+x];
      const dx=(u-v)*power,dy=(b-a)*power,k=127/Math.sqrt(1+dx*dx+dy*dy);
      normal[4*i]=128+dx*k;normal[4*i+1]=128+dy*k;
      normal[4*i+2]=128+k;normal[4*i+3]=255;
      const ridge=luma[i]-(u+v+a+b)*.25;
      rough[4*i+1]=Math.min(255,Math.max(153,263-56*luma[i]-ridge*126));
      rough[4*i+3]=255;
    }
    canvas.width=canvas.height=1;
    const data=bytes=>{
      const tex=own(new THREE.DataTexture(bytes,w,h));
      tex.flipY=source.flipY;
      tex.wrapS=source.wrapS;tex.wrapT=source.wrapT;
      tex.repeat.copy(source.repeat);
      tex.anisotropy=source.anisotropy;
      tex.magFilter=THREE.LinearFilter;tex.minFilter=THREE.LinearMipmapLinearFilter;
      tex.generateMipmaps=tex.needsUpdate=true;
      return tex;
    };
    return { normalMap:data(normal),roughnessMap:data(rough) };
  }

  function weathered(THREE, material, map, kind, { rust = 0.35, wood = null } = {}) {
    const [channel, tile, amount, relief, metal] = KINDS[kind];
    material.onBeforeCompile = (shader) => {
      shader.uniforms.gmGrain = { value: map };
      if(wood){
        shader.uniforms.gmWood = { value: wood };
        shader.fragmentShader='uniform sampler2D gmWood;\n'+shader.fragmentShader;
      }
      shader.uniforms.gmKind = { value: new THREE.Vector4(...channel, tile) };
      shader.uniforms.gmLook = { value: new THREE.Vector4(amount, relief, metal * rust, kind === 'timber' ? 1 : 0) };
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vGm, vGmNormal, vGmWorld;\nflat varying vec3 vGmSize;')
        .replace('#include <project_vertex>', `#include <project_vertex>
          mat4 gmPlace = modelMatrix;
          #ifdef USE_INSTANCING
            gmPlace = modelMatrix * instanceMatrix;
          #endif
          vGmSize = vec3(length(gmPlace[0].xyz), length(gmPlace[1].xyz), length(gmPlace[2].xyz));
          vGm = transformed * vGmSize + gmPlace[3].xyz * ${wood ? '0.0' : '0.37'};
          vGmNormal = objectNormal;
          vGmWorld = (gmPlace * vec4(transformed, 1.0)).xyz;`);
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform sampler2D gmGrain;\nuniform vec4 gmKind, gmLook;\nvarying vec3 vGm, vGmNormal, vGmWorld;\nflat varying vec3 vGmSize;' + bump)
        .replace('#include <color_fragment>', `#include <color_fragment>
          vec3 gmAxis = abs(vGmNormal);
          vec2 gmUv, gmSpan;
          if (gmAxis.y > gmAxis.x && gmAxis.y > gmAxis.z) { gmUv = vGm.xz; gmSpan = vGmSize.xz; }
          else if (gmAxis.x > gmAxis.z) { gmUv = vGm.zy; gmSpan = vGmSize.zy; }
          else { gmUv = vGm.xy; gmSpan = vGmSize.xy; }
          if (gmLook.w > 0.5 && gmSpan.y >= gmSpan.x) gmUv = gmUv.yx;
          // Vary fibre direction around checks in the wood, in metres.
          float gmWide = dot(texture2D(gmGrain, gmUv.yx * 0.13 + 0.41).rgb, gmKind.xyz);
          float gmWarp = .0028*sin(gmUv.x*13. + gmUv.y*18.)+.001*sin(41.*gmUv.x);
          gmUv.y += gmWarp*gmLook.w;
          float gmNear = dot(texture2D(gmGrain, gmUv * gmKind.w).rgb, gmKind.xyz);
          float gmPore = dot(texture2D(gmGrain, gmUv * vec2(3.4,6.1) + .231).rgb, gmKind.xyz) - .5;
          float gmCheck = gmLook.w*(1.-smoothstep(.16,.33,gmNear+.43*gmPore));
          gmNear += gmPore*.49 - gmCheck*.14;
          ${wood ? `
          // Fit the inside of one sawn board across a 216 mm post.
          float gmBoard = step(.5,fract(.13*floor(vGmWorld.x + vGm.x + .5)))*step(1.12,vGmSize.y);
          vec2 gmSaw = vec2(.302 + .595*gmBoard + .089*sin(gmUv.y*8.5), gmUv.x*.67+.14);
          vec3 gmCedar = texture2D(gmWood,gmSaw).rgb;
          gmNear = .22 + .52*gmCedar.r + gmCedar.g*.41 + gmPore*.103;
          gmWide = .42+.42*gmCedar.g;
          diffuseColor.rgb *= mix(vec3(.53,.57,.67),vec3(2.33,3.8,5.1),gmCedar);
          ` : ''}

          float gmSoil = texture2D(gmGrain, vec2(vGmWorld.x + vGmWorld.z, vGmWorld.y * 0.12) * 0.45).r;
          float gmUp = smoothstep(0.5, 0.9, vGmNormal.y);
          diffuseColor.rgb *= max(.28, 1.0 + ((gmNear - 0.5) * 1.35 + (gmWide - 0.5) * 0.63) * gmLook.x);
          // Rain drags dirt down upright faces, and the foot of things stays dark.
          diffuseColor.rgb *= 1.0 - (1.0 - gmUp) * 0.45 * smoothstep(0.5, 0.75, gmSoil);
          diffuseColor.rgb *= mix(0.62, 1.0, smoothstep(0.0, 0.5, abs(vGmWorld.y + 0.1)));
          float gmRust = gmLook.z * smoothstep(0.62, 0.86, gmNear * 0.55 + gmWide * 0.6);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.06, 0.026, 0.012), gmRust);`)
        .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
          roughnessFactor = clamp(roughnessFactor * mix(1.0, 0.42, gmUp) + (gmNear - 0.5) * 0.35 + gmRust * 0.5, 0.24, 1.0);`)
        .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor *= 1.0 - gmRust;')
        .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
          normal = gmBump(normal, -vViewPosition, gmNear + .18*gmPore, gmLook.y, faceDirection);`);
    };
    material.customProgramCacheKey = () => wood?'lot-sawn':'lot-weathered';
    return material;
  }

  /* One part of a car body. The model's own maps say what is metal and what is
     rough, so a chrome bumper keeps its chrome while the panels take the color.
     Rain stands in beads on everything smooth. */
  function body(THREE, look, { color = null, tone = 1, gloss = false, wet = true, reflections = null, defrost = false } = {}) {
    const made = new (gloss ? THREE.MeshPhysicalMaterial : THREE.MeshStandardMaterial)({
      name: look.name, color: look.color, map: look.map, normalMap: look.normalMap, roughnessMap: look.roughnessMap, metalnessMap: look.metalnessMap,
      roughness: look.roughness, metalness: look.metalness, side: look.side,
    });
    if (look.normalScale) made.normalScale.copy(look.normalScale);
    // Preserve cut-outs on the Porsche lettering, crest and badges.
    if (look.transparent && look.map) made.alphaTest = .34;
    const windowShader=look.name==='window'||look.name==='glass';
    const pane = look.name === 'window';
    const finish = /rubber|tyre|tire/i.test(look.name)?4:
      /chrome|silver/i.test(look.name)?5:look.name==='paint' || look.name.startsWith('main_frame') ? 1 :
      look.name.startsWith('headlights_texture') ? 2 : look.name==='glass' ? 3 : 0;
    if (gloss) { made.clearcoat = .74; made.clearcoatRoughness = .114; }
    const paint = new THREE.Vector4(...(color ? new THREE.Color(color).toArray() : [1, 1, 1]), color ? 1 : 0);
    made.onBeforeCompile = (shader) => {
      shader.uniforms.gmPaint = { value: paint };
      Object.assign(shader.uniforms,{
        gmTown:reflections?.map ?? {value:null}, gmLocal:reflections?.strength ?? {value:0},
        gmFlow:reflections?.flow??{value:0}, gmRain:reflections?.showers ?? {value:1}, gmDay:reflections?.sun ?? {value:.2},
        gmFinish:{value:finish},
        gmPane:{value:defrost?2:pane?1:0},
        gmMirrorBox:{value:new THREE.Vector4(...(made.userData.sideMirror || [0,0,0,0]))}
      });
      shader.uniforms.gmTone = { value: new THREE.Vector2(tone, wet ? 1 : 0) };
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vGm, vGmNormal;'+(windowShader?'\nattribute float gmPaneU;varying float paneU;':''))
        .replace('#include <project_vertex>', '#include <project_vertex>\nvGm = position;\nvGmNormal = objectNormal;'+(windowShader?'\npaneU=gmPaneU;':''));
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', `#include <common>
          ${windowShader?'varying float paneU;':''}
          uniform vec4 gmPaint;
          uniform vec4 gmMirrorBox;
          uniform samplerCube gmTown;
          uniform float gmFlow, gmPane, gmLocal, gmRain, gmDay, gmFinish;
          uniform vec2 gmTone;
          uniform mat3 normalMatrix;
          varying vec3 vGm, vGmNormal;
          vec2 gmBead(vec2 p) {
            vec2 cell = floor(p), f = fract(p) - 0.5;
            vec3 r = fract(cell.xyx * vec3(.1031,.103,.0973));
            r += dot(r, r.yxz + 33.33);
            r = fract((r.xxy+r.yxx)*r.zyx);
            float size = 0.065 + r.z * r.z * 0.215;
            vec2 from = (f - (r.xy - 0.5) * (1.0 - size * 2.0)) / size;
            float out_ = dot(from, from);
            return step(.32, r.x) * from * (1.-smoothstep(.47, 1., out_)) * (.55 + .45 * out_);
          }`)
        .replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>
          // Separate the reflective insert from the painted mirror housing.
          // The shell shares an atlas with other metal and rubber trim.
          bool gmMirror=gmMirrorBox.x>0. && vGm.x>=gmMirrorBox.x && vGm.x<=gmMirrorBox.y &&
            abs(vGm.y-gmMirrorBox.w)<.082 && abs(vGm.z)>gmMirrorBox.z &&
            vGmNormal.x<-.805 && sign(vGm.z)*vGmNormal.z<-.115 && abs(vGmNormal.y)<.39;
          float gmBright = dot(diffuseColor.rgb, vec3(0.3, 0.6, 0.1));
          float gmPanel = gmPaint.w * (1.0 - smoothstep(0.45, 0.7, metalnessFactor)) * smoothstep(0.22, 0.5, gmBright);
          diffuseColor.rgb = mix(diffuseColor.rgb * gmTone.x, diffuseColor.rgb * gmPaint.rgb, gmPanel);
          if(gmMirror){
            roughnessFactor=.052;
            metalnessFactor=.86;
            diffuseColor.rgb=vec3(.103,.137,.161);
          }
          // Road dirt climbs the sills.
          float gmSill = 1.0 - smoothstep(0.095, 0.53 + .028 * sin(vGm.x * 11.7), vGm.y);
          float bush=sin(vGm.x*8.31+sin(vGm.y*14.1))+sin(vGm.z*6.1+vGm.y*2.33);
          float gmSpray = gmSill * (.245+.049*bush+.036*sin(vGm.x*31.+vGm.y*22.));
          if(gmFinish==4.){
            roughnessFactor=max(roughnessFactor,.829-.172*gmRain);
            metalnessFactor=.0;
          }else if(gmFinish==5.){
            roughnessFactor=max(roughnessFactor,.209+.04*gmSill);
            metalnessFactor=max(metalnessFactor,.76);
          }else if(gmFinish==1.){
            roughnessFactor+=.031*bush+.046*(1.-gmRain);
          }
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.033, 0.031, 0.028), gmSpray * (1.0 - metalnessFactor * 0.7));
          roughnessFactor = clamp(mix(roughnessFactor, min(roughnessFactor, 0.34), gmPanel) + gmSill * 0.22, 0.04, 1.0);`)
        .replace('#include <clearcoat_normal_fragment_maps>', `#include <clearcoat_normal_fragment_maps>
          {
            vec3 gmAxis = abs(vGmNormal), gmAlong, gmAcross;
            vec2 gmSpot;
            if (gmAxis.y > gmAxis.x && gmAxis.y > gmAxis.z) { gmSpot = vGm.xz; gmAlong = vec3(1.0, 0.0, 0.0); gmAcross = vec3(0.0, 0.0, 1.0); }
            else if (gmAxis.x > gmAxis.z) { gmSpot = vec2(vGm.z, vGm.y * 0.8); gmAlong = vec3(0.0, 0.0, 1.0); gmAcross = vec3(0.0, 1.0, 0.0); }
            else { gmSpot = vec2(vGm.x, vGm.y * 0.8); gmAlong = vec3(1.0, 0.0, 0.0); gmAcross = vec3(0.0, 1.0, 0.0); }
            // Beads fade where they would only shimmer.
            float gmFar = max(fwidth(gmSpot.x), fwidth(gmSpot.y));
            vec2 gmTilt = gmBead(gmSpot * 63.) * (1.-smoothstep(.05,.3,gmFar * 63.))
                        + gmBead(gmSpot * 137. + 3.7) * (1.-smoothstep(.05,.29,gmFar * 137.)) * .74;
            // A sparse descending bead clears smaller drops in its wake.
            // Project vertically even on sloped windscreens. Horizontal
            // bodywork still carries the stationary clear-coat beads.
            if((gmPane>.5 || gmFinish==3.) && gmRain>.28 && gmAxis.y<.94){
              vec2 pane=vec2(${windowShader?'paneU':'vGm.x'},vGm.y);
              float col=floor(pane.x*9.);
              float seed=fract(sin(col*57.213+4.2)*4121.32);
              float t=gmFlow*(.078+seed*.079);
              float y=fract(seed*8.-t)*1.32+.37;
              float drift=.012*sin(pane.y*19.+col)*sin(pane.y*4.31);
              vec2 lens=vec2((fract(pane.x*9.)-.5)/9.-drift,pane.y-y);
              vec2 oval=lens*vec2(365.,167.);
              float closeGlass=1.-smoothstep(.0014,.006,gmFar);
              float strength=closeGlass*smoothstep(.28,.83,gmRain)*smoothstep(.4,.59,y)*(1.-smoothstep(1.49,1.66,y));
              float clearPath=(1.-smoothstep(.001,.005,abs(lens.x)))*step(.0,lens.y)*(1.-smoothstep(.04,.22,lens.y));
              gmTilt=gmTilt*(1.-.89*clearPath*strength)+oval*(1.-smoothstep(.51,1.1,length(oval)))*strength*1.5;
            }
            gmTilt *= gmRain * gmTone.y * (1.-smoothstep(.25,.55,roughnessFactor)) * step(-0.2, vGmNormal.y);
            vec3 gmA=normalize(normalMatrix*gmAlong), gmB=normalize(normalMatrix*gmAcross);
            vec3 gmLean = gmA * gmTilt.x + gmB * gmTilt.y;
            if(gmFinish==1. && roughnessFactor<.52){
              // Tight, filtered orange peel beneath the wet clear coat.
              vec2 p = gmSpot*320.;
              vec2 flake = vec2(sin(p.x*2.1+cos(p.y*2.7)),sin(p.y*2.5+sin(p.x*1.7)));
              float closeUp=1.-smoothstep(.0008,.0034,gmFar);
              gmLean+=(gmA*flake.x+gmB*flake.y)*.028*closeUp;
              diffuseColor.rgb*=1.+dot(flake,vec2(.012))*closeUp;
            }else if(gmFinish==2.){
              // Fluted headlamp glass on the 240. Retain the original
              // reflector and let the fine ribs catch the environment.
              vec2 p=vec2(vGm.z*710.,vGm.y*419.);
              vec2 ribs=sin(p)*(1.-smoothstep(vec2(.9),vec2(3.),fwidth(p)));
              gmLean+=gmA*ribs.x*.32+gmB*ribs.y*.087;
              float energy=.978+dot(ribs,vec2(.076,.034));
              diffuseColor.rgb*=energy;
              totalEmissiveRadiance*=energy;
              roughnessFactor=.146;
            }else if(gmFinish==3.){
              diffuseColor.a+=.18*gmRain*length(gmTilt);
            }
            #ifdef USE_CLEARCOAT
              clearcoatNormal = normalize(clearcoatNormal + gmLean * .18);
            #else
              normal = normalize(normal + gmLean * .15);
            #endif
          }`)
        .replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>
          #ifdef USE_CLEARCOAT
            material.clearcoat *= (.78+.22*gmRain)*(1.-smoothstep(.36,.56,roughnessFactor))*(1.-.51*gmSill);
            material.clearcoatRoughness+=.092*gmSill;
          #endif`)
        .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
          // Little light reaches the underside.
          float gmUnder = mix(0.3, 1.0, smoothstep(-0.75, -0.1, vGmNormal.y)) * mix(0.55, 1.0, smoothstep(0.05, 0.55, vGm.y));
          reflectedLight.indirectDiffuse *= gmUnder;
          reflectedLight.indirectSpecular *= gmUnder;
          reflectedLight.directDiffuse *= gmUnder;
          // Box project the plaza onto the glazing and enamel. The reflection
          // of the door stays at the door when you walk alongside the car.
          // gmPane distinguishes tinted and heated glass. Never use the
          // heater ID as a multiplier on radiance or diffuse transmission.
          float glazing=step(.5,gmPane);
          float gmInside=0.;
          vec3 gmRay=normalize(vViewPosition);
          vec3 gmN=normal;
          #ifdef USE_CLEARCOAT
            gmN=clearcoatNormal;
          #endif
          if(glazing>.5){
            vec3 gmOut=normalize(normalMatrix*vec3(vGm.x,vGm.y-.73,vGm.z*1.45));
            gmInside=1.-smoothstep(-.12,.06,dot(gmOut,gmN));
          }
          float polished=(1.-smoothstep(.21,.56,roughnessFactor));
          if(gmLocal>.0 && polished>.0) {
            vec3 gmBounce=normalize(inverseTransformDirection(reflect(-gmRay,gmN),viewMatrix));
            vec3 gmWorld=cameraPosition-inverseTransformDirection(gmRay,viewMatrix)*length(vViewPosition);
            vec3 gmRoom=vec3(1.4,1.06,16.8);
            vec3 gmEdge=mix(vec3(-18.,-.105,8.2),vec3(24.,12.,27.4),step(vec3(0.),gmBounce));
            vec3 gmDist=(gmEdge-gmWorld)/(mix(vec3(-1.),vec3(1.),step(vec3(0.),gmBounce))*max(vec3(.0001),abs(gmBounce)));
            float gmRange=clamp(min(min(gmDist.x,gmDist.y),gmDist.z),.1,42.);
            vec3 gmProj=gmWorld+gmRange*gmBounce-gmRoom;
            // For upward rays the sky is at infinity. Blend directions
            // instead of magnitudes so a steep roof stays continuous.
            float gmSkyMix=smoothstep(.25,.76,gmBounce.y);
            vec3 gmSample=mix(normalize(gmProj),gmBounce,gmSkyMix);
            float gmLod=.43+roughnessFactor*5.6+.53*glazing+.52*smoothstep(4.,14.,length(vViewPosition));
            if(gmMirror){
              // Beyond the lot's capture volume a box intersection collapses
              // to the wall behind the car. Fade to a distant sky reflection.
              vec2 outsideLot=max(vec2(-18.,8.2)-gmWorld.xz,gmWorld.xz-vec2(24.,27.4));
              float edge=smoothstep(-3.,1.,max(outsideLot.x,outsideLot.y));
              gmSample=mix(gmSample,gmBounce,edge);
              gmLod=.28+.68*smoothstep(5.,16.,length(vViewPosition));
            }
            vec3 gmSky=textureLod(gmTown,gmSample,gmLod).rgb;
            float gmCos=clamp(dot(gmRay,gmN),0.,1.);
            float gmFresnel=pow(1.-gmCos,5.);
            float skyLight=.014+.29*gmDay;
            float gmLuma=dot(gmSky,vec3(.2126,.7152,.0722));
            gmSky=mix(gmSky,vec3(gmLuma),.09+.23*glazing);
            gmSky+=vec3(.62,.77,.96)*skyLight*smoothstep(.05,.42,gmBounce.y)*(.46+.46*glazing);
            // Only the outside surface sees the facade. Distant, tinted
            // panes see interior trim and a faint reflected sky instead.
            float gmGain=mix(.071+.47*gmFresnel,.139+.54*gmFresnel,glazing);
            gmGain+=.24*metalnessFactor*metalnessFactor*(1.-glazing);
            float exposure=mix(.31,1.,smoothstep(-.43,.12,gmBounce.y));
            if(gmMirror){gmGain=.72;exposure=.94;}
            vec3 gmCast=gmSky*gmGain*polished*exposure*(1.-.93*gmInside);
            reflectedLight.indirectSpecular*=1.-(.73+.15*glazing)*polished;
            reflectedLight.directSpecular*=1.-.35*polished;
            reflectedLight.indirectSpecular+=gmCast;
            reflectedLight.indirectDiffuse*=1.-.58*glazing;
            reflectedLight.directDiffuse*=1.-.58*glazing;
            #ifdef USE_CLEARCOAT
              clearcoatSpecularIndirect*=.41;
              clearcoatSpecularDirect*=.66;
            #endif
          }
          // A thin cool sky fill and road spray collecting under the rocker panel.
          float gmDust=fract(sin(dot(floor(vGm.xz*410.)+floor(vGm.y*350.),vec2(71.7,157.3)))*4175.33);
          reflectedLight.directDiffuse*=vec3(.81,.89,1.)*(.68+gmDay*.3);
          reflectedLight.indirectDiffuse+=gmSill*gmDust*vec3(.004,.003,.0025)*gmUnder;`)
        .replace('#include <opaque_fragment>', `
          // The second surface of the glass stays visible behind the seats.
          // Preserve the skyline on the outside at grazing angles.
          if(gmPane>.5){
            float gmFace=abs(dot(normalize(vViewPosition),normal));
            diffuseColor.a*=mix(.965,.53,smoothstep(.05,.86,gmFace))*(1.-.39*gmInside);
            if(gmPane>1.5 && vGm.x < -1.08 && abs(vGmNormal.z)<.46){
              // Copper heater strips on the rear screen. A finger cleared a
              // small ring in the condensation, level with the parcel shelf.
              float band=(vGm.y-1.02)*32.;
              float aa=max(.01,fwidth(band));
              float strip=1.-smoothstep(.018-aa*.5,.018+aa*.5,abs(fract(band)-.5));
              float finger=length(vec2(vGm.z+.317,(vGm.y-1.14)*1.42));
              float steam=smoothstep(.012,.018,abs(finger-.097))*mix(.19,.3,gmRain);
              outgoingLight=mix(outgoingLight,vec3(.17,.2,.22)*(.31+gmDay),steam);
              outgoingLight=mix(outgoingLight,vec3(.096,.051,.018),strip*.65*(1.-smoothstep(.38,.77,aa)));
            }
          }
          #include <opaque_fragment>`);
    };
    made.customProgramCacheKey = () => windowShader?'lot-pane-rain':'lot-body-glass';
    return made;
  }

  // The dark patch a parked car keeps under itself, nose to the right.
  function shade(ctx, w, h, contacts=[]) {
    ctx.clearRect(0, 0, w, h);
    ctx.filter = 'blur(' + Math.round(h * 0.055) + 'px)';
    ctx.fillStyle = 'rgba(2,3,5,0.8)';
    ctx.fillRect(w * 0.12, h * 0.22, w * 0.76, h * 0.56);
    ctx.filter = 'blur(' + Math.round(h * 0.03) + 'px)';
    ctx.fillStyle = 'rgba(1,2,3,0.95)';
    ctx.fillRect(w * 0.15, h * 0.27, w * 0.7, h * 0.46);
    for (const [x,y,span] of contacts) {
      // A tyre touches the pavement in a short flat patch. The second,
      // wider falloff includes ambient occlusion from the wheel arch.
      for(const [width,splay,blur] of [[.074,1.49,.014],[.031,1.08,.003]]){
        ctx.filter='blur('+Math.max(.5,h*blur)+'px)';
        ctx.beginPath();
        ctx.ellipse(x*w,y*h,w*width*.55,span*h*splay*.55,0,0,Math.PI*2);
        ctx.fill();
      }
    }
    ctx.filter = 'none';
  }

  window.GosterStoreMaterials = Object.freeze({ grains, weathered, relief, body, shade });
})();
