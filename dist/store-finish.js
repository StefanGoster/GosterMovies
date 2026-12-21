/* Picture finish for the GOSTBUSTERS room: contact shading, light glow and a
   light film print. It runs only when the room draws a frame. The contact buffer packs bounced RGB light
   and ambient occlusion together, with linear depth in alpha. No addon scripts are loaded. */
(() => {
  'use strict';

  const vertexShader = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';

  const contact = `
    uniform sampler2D depthMap, radiance;
    uniform float lighting;
    uniform mat4 unproject;
    uniform vec2 texel;
    uniform float lens, aspect;
    varying vec2 vUv;
    vec3 at(vec2 uv) {
      vec4 p = unproject * vec4(vec3(uv, textureLod(depthMap, uv, 0.0).x) * 2.0 - 1.0, 1.0);
      return p.xyz / p.w;
    }
    void main() {
      vec3 p = at(vUv);
      float far = -p.z;
      if (far > 20.0 || lighting < .5) { gl_FragColor = vec4(vec3(1.), min(far / 20., 1.)); return; }
      vec3 l = p - at(vUv - vec2(texel.x, 0.0)), r = at(vUv + vec2(texel.x, 0.0)) - p;
      vec3 b = p - at(vUv - vec2(0.0, texel.y)), t = at(vUv + vec2(0.0, texel.y)) - p;
      vec3 axis = cross(abs(l.z) < abs(r.z) ? l : r, abs(b.z) < abs(t.z) ? b : t);
      vec3 n = axis * inversesqrt(max(dot(axis,axis), 1e-18));
      vec3 bounce = vec3(0.);
      float turn = 6.2832 * fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
      float sum = 0.0;
      for (int i = 0; i < 20; i++) {
        float s = (float(i) + 0.5) / 20.0;
        float reach = mix(.018, .56, s*s);
        float angle = turn + float(i) * 2.39996;
        vec2 offset = vec2(cos(angle) / aspect, sin(angle)) * reach * lens * 0.5 / far;
        vec3 v = at(vUv + offset) - p;
        float d2 = dot(v, v);
        float weight = max(0.,dot(v,n)-.004-.0018*far) * max(0.,1.-d2/.34) / (sqrt(d2)+.025);
        sum += weight;
        // One short diffuse bounce from neighbouring surfaces. Clamp point
        // lights and ignore uncovered rays, screen edges and distant walls.
        if(lighting>1.5 && weight>.001){
          vec2 uv = vUv + offset;
          vec2 rim = min(uv,1.-uv);
          bounce += min(textureLod(radiance,uv,0.).rgb,vec3(.92)) * weight * smoothstep(0.,.04,min(rim.x,rim.y));
        }
      }
      vec3 transfer = vec3(1.) - min(1.,sum*.112)*vec3(.73,.785,.81) + bounce*.041;
      gl_FragColor = vec4(mix(transfer,vec3(1.),smoothstep(13.,20.,far)), far/20.);
    }`;

  const glow = `
    uniform sampler2D source;
    uniform vec2 direction;
    uniform float cut;
    varying vec2 vUv;
    void main() {
      vec3 sum = vec3(0.0);
      float total = 0.0;
      for (int i = -6; i <= 6; i++) {
        float weight = exp(-float(i * i) / 14.0);
        vec3 c = min(textureLod(source, vUv + direction * float(i), 0.0).rgb, vec3(3.0));
        float light = max(c.r, max(c.g, c.b));
        sum += c * weight * (cut > 0.0 ? smoothstep(cut, cut + 0.5, light) : 1.0);
        total += weight;
      }
      gl_FragColor = vec4(sum / total, 1.0);
    }`;

  // A lens blur for what stands behind the person speaking. Nearer surfaces
  // give nothing to it, so they keep clean edges.
  const lensBlur = `
    uniform sampler2D source, shade;
    uniform vec2 texel;
    uniform float focus;
    varying vec2 vUv;
    void main() {
      float far = textureLod(shade, vUv, 0.0).a * 20.0;
      float reach = smoothstep(0.5, 3.4, far - focus) * 6.5;
      float turn = 6.2832 * fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
      vec3 sum = min(textureLod(source, vUv, 0.0).rgb, vec3(4.0));
      float total = 1.0;
      for (int i = 0; i < 26; i++) {
        float a = turn + float(i) * 2.39996, r = sqrt((float(i) + 0.5) / 26.0) * reach;
        vec2 at = vUv + vec2(cos(a), sin(a)) * r * texel;
        float w = smoothstep(0.35, 1.1, textureLod(shade, at, 0.0).a * 20.0 - focus);
        sum += min(textureLod(source, at, 0.0).rgb, vec3(4.0)) * w;
        total += w;
      }
      gl_FragColor = vec4(sum / total, 1.0);
    }`;

  const print = `
    uniform sampler2D picture, shade, light, soft;
    uniform float focus;
    uniform vec2 texel;
    uniform float seed, exterior;
    varying vec2 vUv;
    void main() {
      vec4 color = texture2D(picture, vUv);
      float here = texture2D(shade, vUv).a;
      // While somebody talks, the room behind them goes soft.
      if (focus > 0.0) color.rgb = mix(color.rgb, texture2D(soft, vUv).rgb, smoothstep(0.5, 1.3, here * 20.0 - focus));
      vec3 transfer = vec3(0.);
      float total = 0.;
      for (int x = -2; x < 2; x++) for (int y = -2; y < 2; y++) {
        vec4 s = textureLod(shade, vUv + (vec2(float(x), float(y)) + 0.5) * texel, 0.0);
        float w = exp(-abs(s.a - here) * 260.0) + .0001;
        transfer += s.rgb * w;
        total += w;
      }
      float lit = max(color.r, max(color.g, color.b));
      vec3 c = color.rgb * mix(transfer / total, vec3(1.), smoothstep(.9,1.5,lit));
      c += texture2D(light, vUv).rgb * vec3(0.4, 0.35, 0.29);
      vec2 q = vUv - 0.5;
      c *= 1.0 - dot(q, q) * 0.36;
      // Preserve the cool fill in the parking lot under warm fluorescents.
      // Compress high-chroma reflections before they hit the display curve.
      float luminance = dot(c, vec3(.2126,.7152,.0722));
      float shadow = 1. - smoothstep(.012,.21,luminance);
      vec3 outside = mix(c,vec3(luminance),.067+.096*smoothstep(.48,1.42,lit));
      outside *= mix(vec3(1.027,1.037,1.041), vec3(1.19,1.24,1.29),shadow);
      outside += vec3(.0007,.00085,.0011)*shadow;
      c = mix(c, outside, exterior);
      gl_FragColor = vec4(c, 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      vec3 g = gl_FragColor.rgb;
      g = mix(g, g * g * (3.0 - 2.0 * g), 0.1);
      g = mix(g, g * vec3(1.02, 1.005, 0.965), 0.7);
      float noise = fract(sin(dot(gl_FragCoord.xy + seed, vec2(12.9898, 78.233))) * 43758.5453);
      g += exterior*shadow*vec3(.007,.011,.017);
      gl_FragColor.rgb = g + (noise - 0.5) * mix(.022,.014,exterior);
    }`;

  function create(THREE, renderer, samples = 4) {
    if (!renderer.extensions.has('EXT_color_buffer_float')) return null;
    const geometry = new THREE.PlaneGeometry(2, 2);
    const quad = new THREE.Mesh(geometry);
    quad.frustumCulled = false;
    const flat = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const half = { type: THREE.HalfFloatType };
    const picture = new THREE.WebGLRenderTarget(4, 4, { ...half, samples });
    picture.depthTexture = new THREE.DepthTexture(4, 4, THREE.UnsignedIntType);
    const shade = new THREE.WebGLRenderTarget(4, 4, { ...half, depthBuffer: false });
    const glowA = new THREE.WebGLRenderTarget(4, 4, { ...half, depthBuffer: false });
    const glowB = new THREE.WebGLRenderTarget(4, 4, { ...half, depthBuffer: false });
    const blurA = new THREE.WebGLRenderTarget(4, 4, { ...half, depthBuffer: false });
    const make = (fragmentShader, uniforms, extras = {}) => new THREE.ShaderMaterial({
      vertexShader, fragmentShader, depthTest: false, depthWrite: false, toneMapped: false,
      uniforms: Object.fromEntries(Object.entries(uniforms).map(([key, value]) => [key, { value }])), ...extras,
    });
    const contactPass = make(contact, {
      lighting: 2, radiance: picture.texture,
      depthMap: picture.depthTexture, unproject: new THREE.Matrix4(), texel: new THREE.Vector2(), lens: 1, aspect: 1,
    });
    const glowPass = make(glow, { source: null, direction: new THREE.Vector2(), cut: 0 });
    const lensPass = make(lensBlur, { source: picture.texture, shade: shade.texture, texel: new THREE.Vector2(), focus: 0 });
    const printPass = make(print, {
      picture: picture.texture, shade: shade.texture, light: glowA.texture, soft: blurA.texture, focus: 0, exterior: 0, texel: new THREE.Vector2(), seed: 0,
    }, { toneMapped: true });

    function pass(material, target) {
      quad.material = material;
      renderer.setRenderTarget(target);
      renderer.render(quad, flat);
    }
    function blur(source, target, x, y, cut = 0) {
      glowPass.uniforms.source.value = source.texture;
      glowPass.uniforms.direction.value.set(x / glowA.width, y / glowA.height);
      glowPass.uniforms.cut.value = cut;
      pass(glowPass, target);
    }
    return {
      samples,
      lighting(mode) { contactPass.uniforms.lighting.value = mode === 'Off' ? 0 : mode === 'Bounce' ? 2 : 1; },
      setSize(width, height) {
        const w = Math.max(4, Math.round(width)), h = Math.max(4, Math.round(height));
        if (picture.width === w && picture.height === h) return;
        picture.setSize(w, h);
        shade.setSize(Math.ceil(w / 2), Math.ceil(h / 2));
        for (const target of [glowA, glowB]) target.setSize(Math.ceil(w / 5), Math.ceil(h / 5));
        blurA.setSize(Math.ceil(w / 2), Math.ceil(h / 2));
      },
      // Build programs for the target that the room is drawn into.
      compile(scene, camera, room) {
        renderer.setRenderTarget(picture);
        const work = [renderer.compileAsync(scene, camera, room)];
        for (const [material, target] of [[contactPass, shade], [glowPass, glowA], [lensPass, blurA], [printPass, null]]) {
          quad.material = material;
          renderer.setRenderTarget(target);
          work.push(renderer.compileAsync(quad, flat));
        }
        renderer.setRenderTarget(null);
        return Promise.all(work);
      },
      render(scene, camera, focus = 0) {
        renderer.setRenderTarget(picture);
        renderer.render(scene, camera);
        contactPass.uniforms.unproject.value.copy(camera.projectionMatrixInverse);
        contactPass.uniforms.texel.value.set(1 / picture.width, 1 / picture.height);
        contactPass.uniforms.lens.value = camera.projectionMatrix.elements[5];
        contactPass.uniforms.aspect.value = camera.aspect;
        pass(contactPass, shade);
        blur(picture, glowB, 1, 0, 1.34);
        blur(glowB, glowA, 0, 1);
        blur(glowA, glowB, 2.2, 0);
        blur(glowB, glowA, 0, 2.2);
        if (focus) {
          lensPass.uniforms.focus.value = focus;
          lensPass.uniforms.texel.value.set(1 / 1600 * Math.min(1, picture.height / picture.width * 1.78), picture.width / picture.height / 1600);
          pass(lensPass, blurA);
        }
        // Smooth at both sets of doors. The shop and checkout keep their
        // original warmth, as do the small businesses past the sidewalk.
        const p=camera.position;
        const edge=Math.max(p.z-8.03,Math.abs(p.x)-7.85);
        const ramp=d=>THREE.MathUtils.smoothstep(d,0,1.55);
        printPass.uniforms.exterior.value=ramp(edge)*ramp(27.5-p.z)*ramp(31.69-p.x);
        printPass.uniforms.focus.value = focus;
        printPass.uniforms.texel.value.set(1 / shade.width, 1 / shade.height);
        printPass.uniforms.seed.value = (printPass.uniforms.seed.value + 17.3) % 911;
        pass(printPass, null);
      },
      dispose() {
        picture.depthTexture.dispose();
        for (const target of [picture, shade, glowA, glowB, blurA]) target.dispose();
        for (const material of [contactPass, glowPass, lensPass, printPass]) material.dispose();
        geometry.dispose();
      },
    };
  }

  window.GosterStoreFinish = Object.freeze({ create });
})();
