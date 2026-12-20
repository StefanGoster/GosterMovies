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
  const KINDS = { concrete: [[1, 0, 0], 0.9, 0.5, 0.0022, 0], timber: [[0, 1, 0], 1.1, 0.75, 0.0024, 0], metal: [[0, 0, 1], 0.55, 0.16, 0.0006, 1] };
  function weathered(THREE, material, map, kind, { rust = 0.35 } = {}) {
    const [channel, tile, amount, relief, metal] = KINDS[kind];
    material.onBeforeCompile = (shader) => {
      shader.uniforms.gmGrain = { value: map };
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
          vGm = transformed * vGmSize + gmPlace[3].xyz * 0.37;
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
          if (gmLook.w > 0.5 && gmSpan.y > gmSpan.x) gmUv = gmUv.yx;
          float gmNear = dot(texture2D(gmGrain, gmUv * gmKind.w).rgb, gmKind.xyz);
          float gmWide = dot(texture2D(gmGrain, gmUv.yx * 0.13 + 0.41).rgb, gmKind.xyz);
          float gmSoil = texture2D(gmGrain, vec2(vGmWorld.x + vGmWorld.z, vGmWorld.y * 0.12) * 0.45).r;
          float gmUp = smoothstep(0.5, 0.9, vGmNormal.y);
          diffuseColor.rgb *= 1.0 + ((gmNear - 0.5) * 1.5 + (gmWide - 0.5) * 0.7) * gmLook.x;
          // Rain drags dirt down upright faces, and the foot of things stays dark.
          diffuseColor.rgb *= 1.0 - (1.0 - gmUp) * 0.45 * smoothstep(0.5, 0.75, gmSoil);
          diffuseColor.rgb *= mix(0.62, 1.0, smoothstep(0.0, 0.5, abs(vGmWorld.y + 0.1)));
          float gmRust = gmLook.z * smoothstep(0.62, 0.86, gmNear * 0.55 + gmWide * 0.6);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.06, 0.026, 0.012), gmRust);`)
        .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
          roughnessFactor = clamp(roughnessFactor * mix(1.0, 0.42, gmUp) + (gmNear - 0.5) * 0.35 + gmRust * 0.5, 0.08, 1.0);`)
        .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor *= 1.0 - gmRust;')
        .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
          normal = gmBump(normal, -vViewPosition, gmNear, gmLook.y, faceDirection);`);
    };
    material.customProgramCacheKey = () => 'lot-weathered';
    return material;
  }

  /* One part of a car body. The model's own maps say what is metal and what is
     rough, so a chrome bumper keeps its chrome while the panels take the color.
     Rain stands in beads on everything smooth. */
  function body(THREE, look, { color = null, tone = 1, gloss = false, wet = true, reflections = null } = {}) {
    const made = new (gloss ? THREE.MeshPhysicalMaterial : THREE.MeshStandardMaterial)({
      name: look.name, color: look.color, map: look.map, normalMap: look.normalMap, roughnessMap: look.roughnessMap, metalnessMap: look.metalnessMap,
      roughness: look.roughness, metalness: look.metalness, side: look.side,
    });
    if (look.normalScale) made.normalScale.copy(look.normalScale);
    if (gloss) { made.clearcoat = 1; made.clearcoatRoughness = 0.045; }
    const paint = new THREE.Vector4(...(color ? new THREE.Color(color).toArray() : [1, 1, 1]), color ? 1 : 0);
    made.onBeforeCompile = (shader) => {
      shader.uniforms.gmPaint = { value: paint };
      Object.assign(shader.uniforms,{
        gmTown:reflections?.map ?? {value:null}, gmLocal:reflections?.strength ?? {value:0},
        gmRain:reflections?.showers ?? {value:1}, gmDay:reflections?.sun ?? {value:.2},
        gmPane:{value:look.name==='window'?1:0}
      });
      shader.uniforms.gmTone = { value: new THREE.Vector2(tone, wet ? 1 : 0) };
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vGm, vGmNormal;')
        .replace('#include <project_vertex>', '#include <project_vertex>\nvGm = position;\nvGmNormal = objectNormal;');
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', `#include <common>
          uniform vec4 gmPaint;
          uniform samplerCube gmTown;
          uniform float gmPane, gmLocal, gmRain, gmDay;
          uniform vec2 gmTone;
          uniform mat3 normalMatrix;
          varying vec3 vGm, vGmNormal;
          vec2 gmBead(vec2 p) {
            vec2 cell = floor(p), f = fract(p) - 0.5;
            vec3 r = fract(sin(vec3(dot(cell, vec2(127.1, 311.7)), dot(cell, vec2(269.5, 183.3)), dot(cell, vec2(419.2, 371.9)))) * 43758.5453);
            float size = 0.1 + r.z * r.z * 0.3;
            vec2 from = (f - (r.xy - 0.5) * (1.0 - size * 2.0)) / size;
            float out_ = dot(from, from);
            return step(0.3, r.x) * from * smoothstep(1.0, 0.75, out_) * (0.35 + 0.65 * out_);
          }`)
        .replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>
          float gmBright = dot(diffuseColor.rgb, vec3(0.3, 0.6, 0.1));
          float gmPanel = gmPaint.w * (1.0 - smoothstep(0.45, 0.7, metalnessFactor)) * smoothstep(0.22, 0.5, gmBright);
          diffuseColor.rgb = mix(diffuseColor.rgb * gmTone.x, diffuseColor.rgb * gmPaint.rgb, gmPanel);
          // Road dirt climbs the sills.
          float gmSill = 1.0 - smoothstep(0.12, 0.62, vGm.y);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.035, 0.032, 0.028), gmSill * 0.5 * (1.0 - metalnessFactor * 0.7));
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
            vec2 gmTilt = gmBead(gmSpot * 52.0) * smoothstep(0.5, 0.12, gmFar * 52.0) + gmBead(gmSpot * 117.0 + 3.7) * smoothstep(0.5, 0.12, gmFar * 117.0) * 0.8;
            gmTilt *= gmRain * gmTone.y * smoothstep(0.55, 0.25, roughnessFactor) * step(-0.2, vGmNormal.y);
            vec3 gmLean = normalize(normalMatrix * gmAlong) * gmTilt.x + normalize(normalMatrix * gmAcross) * gmTilt.y;
            #ifdef USE_CLEARCOAT
              clearcoatNormal = normalize(clearcoatNormal + gmLean * 0.55);
            #else
              normal = normalize(normal + gmLean * 0.4);
            #endif
          }`)
        .replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>
          #ifdef USE_CLEARCOAT
            material.clearcoat *= smoothstep(0.62, 0.4, roughnessFactor);
          #endif`)
        .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
          // Little light reaches the underside.
          float gmUnder = mix(0.3, 1.0, smoothstep(-0.75, -0.1, vGmNormal.y)) * mix(0.55, 1.0, smoothstep(0.05, 0.55, vGm.y));
          reflectedLight.indirectDiffuse *= gmUnder;
          reflectedLight.indirectSpecular *= gmUnder;
          reflectedLight.directDiffuse *= gmUnder;
          // Box project the plaza onto the glazing and enamel. The reflection
          // of the door stays at the door when you walk alongside the car.
          float glazing=max(gmPane,(1.-smoothstep(.13,.23,roughnessFactor))*
            (1.-smoothstep(.038,.115,gmBright))*smoothstep(.59,.78,vGm.y));
          float polished=1.-smoothstep(.23,.54,roughnessFactor);
          if(gmLocal>.0 && polished>.0) {
            vec3 gmRay=normalize(vViewPosition);
            vec3 gmN=normal;
            #ifdef USE_CLEARCOAT
              gmN=clearcoatNormal;
            #endif
            vec3 gmBounce=normalize(inverseTransformDirection(reflect(-gmRay,gmN),viewMatrix));
            vec3 gmWorld=cameraPosition-inverseTransformDirection(gmRay,viewMatrix)*length(vViewPosition);
            vec3 gmRoom=vec3(1.4,1.06,16.8);
            vec3 gmEdge=mix(vec3(-18.,-.105,8.2),vec3(24.,12.,27.4),step(vec3(0.),gmBounce));
            vec3 gmDist=(gmEdge-gmWorld)/(sign(gmBounce)*max(vec3(.0001),abs(gmBounce))+vec3(.00001));
            float gmRange=clamp(min(min(gmDist.x,gmDist.y),gmDist.z),.1,42.);
            vec3 gmProj=gmWorld+gmRange*gmBounce-gmRoom;
            vec3 gmSky=textureCube(gmTown,mix(gmProj,gmBounce*12.,smoothstep(.26,.82,gmBounce.y)),roughnessFactor*3.).rgb;
            float gmFresnel=pow(1.-clamp(dot(gmRay,gmN),0.,1.),4.);
            vec3 gmCast=gmSky*(.14+.48*gmFresnel+.24*glazing)*polished;
            reflectedLight.indirectSpecular*=1.-.78*polished;
            reflectedLight.directSpecular*=1.-.39*polished;
            reflectedLight.indirectSpecular+=gmCast;
            reflectedLight.indirectDiffuse*=1.-.68*glazing;
            reflectedLight.directDiffuse*=1.-.64*glazing;
            #ifdef USE_CLEARCOAT
              clearcoatSpecularIndirect*=.28;
              clearcoatSpecularDirect*=.61;
            #endif
          }
          // A thin cool sky fill and road spray collecting under the rocker panel.
          float gmDust=fract(sin(dot(floor(vGm.xz*410.)+floor(vGm.y*350.),vec2(71.7,157.3)))*4175.33);
          reflectedLight.directDiffuse*=vec3(.81,.89,1.)*(.68+gmDay*.3);
          reflectedLight.indirectDiffuse+=gmSill*gmDust*vec3(.006,.005,.004)*gmUnder;`);
    };
    made.customProgramCacheKey = () => 'lot-body-river';
    return made;
  }

  // The dark patch a parked car keeps under itself, nose to the right.
  function shade(ctx, w, h) {
    ctx.clearRect(0, 0, w, h);
    ctx.filter = 'blur(' + Math.round(h * 0.055) + 'px)';
    ctx.fillStyle = 'rgba(2,3,5,0.8)';
    ctx.fillRect(w * 0.12, h * 0.22, w * 0.76, h * 0.56);
    ctx.filter = 'blur(' + Math.round(h * 0.03) + 'px)';
    ctx.fillStyle = 'rgba(1,2,3,0.95)';
    ctx.fillRect(w * 0.15, h * 0.27, w * 0.7, h * 0.46);
    ctx.filter = 'blur(' + Math.round(h * 0.012) + 'px)';
    for (const x of [0.255, 0.735]) for (const y of [0.235, 0.765]) ctx.fillRect(w * (x - 0.045), h * (y - 0.05), w * 0.09, h * 0.1);
    ctx.filter = 'none';
  }

  window.GosterStoreMaterials = Object.freeze({ grains, weathered, body, shade });
})();
