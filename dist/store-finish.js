/* Picture finish for the GOSTBUSTERS room: contact shading, light glow and a
   light film print. It runs only when the room draws a frame. Phones and
   tablets draw the room directly. No addon scripts are loaded. */
(() => {
  'use strict';

  const vertexShader = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';

  const contact = `
    uniform sampler2D depthMap;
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
      if (far > 20.0) { gl_FragColor = vec4(1.0); return; }
      vec3 l = p - at(vUv - vec2(texel.x, 0.0)), r = at(vUv + vec2(texel.x, 0.0)) - p;
      vec3 b = p - at(vUv - vec2(0.0, texel.y)), t = at(vUv + vec2(0.0, texel.y)) - p;
      vec3 n = normalize(cross(abs(l.z) < abs(r.z) ? l : r, abs(b.z) < abs(t.z) ? b : t));
      float turn = 6.2832 * fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
      float sum = 0.0;
      for (int i = 0; i < 20; i++) {
        float s = (float(i) + 0.5) / 20.0;
        float reach = mix(0.05, 0.55, s);
        float angle = turn + float(i) * 2.39996;
        vec2 offset = vec2(cos(angle) / aspect, sin(angle)) * reach * lens * 0.5 / far;
        vec3 v = at(vUv + offset) - p;
        float d2 = dot(v, v);
        sum += max(0.0, dot(v, n) - 0.008 - 0.0025 * far) * max(0.0, 1.0 - d2 / 0.34) / (sqrt(d2) + 0.03);
      }
      gl_FragColor = vec4(clamp(1.0 - sum / 20.0 * 2.1, 0.0, 1.0), clamp(far / 20.0, 0.0, 1.0), 0.0, 1.0);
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

  const print = `
    uniform sampler2D picture, shade, light;
    uniform vec2 texel;
    uniform float seed;
    varying vec2 vUv;
    void main() {
      vec4 color = texture2D(picture, vUv);
      vec2 here = texture2D(shade, vUv).rg;
      float ao = 0.0, total = 0.0;
      for (int x = -2; x < 2; x++) for (int y = -2; y < 2; y++) {
        vec2 s = textureLod(shade, vUv + (vec2(float(x), float(y)) + 0.5) * texel, 0.0).rg;
        float w = exp(-abs(s.g - here.g) * 260.0) + 0.0001;
        ao += s.r * w;
        total += w;
      }
      ao /= total;
      float lit = max(color.r, max(color.g, color.b));
      // Lamps and lit screens are not darkened by nearby surfaces.
      vec3 c = color.rgb * mix(vec3(1.0), mix(vec3(0.26, 0.27, 0.32), vec3(1.0), ao), 1.0 - smoothstep(0.95, 1.5, lit));
      c += texture2D(light, vUv).rgb * 0.34;
      vec2 q = vUv - 0.5;
      c *= 1.0 - dot(q, q) * 0.26;
      gl_FragColor = vec4(c, 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      vec3 g = gl_FragColor.rgb;
      g = mix(g, g * g * (3.0 - 2.0 * g), 0.1);
      g = mix(g, g * vec3(1.02, 1.005, 0.965), 0.7);
      float noise = fract(sin(dot(gl_FragCoord.xy + seed, vec2(12.9898, 78.233))) * 43758.5453);
      gl_FragColor.rgb = g + (noise - 0.5) * 0.022;
    }`;

  function create(THREE, renderer) {
    if (!renderer.extensions.has('EXT_color_buffer_float')) return null;
    const geometry = new THREE.PlaneGeometry(2, 2);
    const quad = new THREE.Mesh(geometry);
    quad.frustumCulled = false;
    const flat = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const half = { type: THREE.HalfFloatType };
    const picture = new THREE.WebGLRenderTarget(4, 4, { ...half, samples: 4 });
    picture.depthTexture = new THREE.DepthTexture(4, 4, THREE.UnsignedIntType);
    const shade = new THREE.WebGLRenderTarget(4, 4, { ...half, depthBuffer: false });
    const glowA = new THREE.WebGLRenderTarget(4, 4, { ...half, depthBuffer: false });
    const glowB = new THREE.WebGLRenderTarget(4, 4, { ...half, depthBuffer: false });
    const make = (fragmentShader, uniforms, extras = {}) => new THREE.ShaderMaterial({
      vertexShader, fragmentShader, depthTest: false, depthWrite: false, toneMapped: false,
      uniforms: Object.fromEntries(Object.entries(uniforms).map(([key, value]) => [key, { value }])), ...extras,
    });
    const contactPass = make(contact, {
      depthMap: picture.depthTexture, unproject: new THREE.Matrix4(), texel: new THREE.Vector2(), lens: 1, aspect: 1,
    });
    const glowPass = make(glow, { source: null, direction: new THREE.Vector2(), cut: 0 });
    const printPass = make(print, {
      picture: picture.texture, shade: shade.texture, light: glowA.texture, texel: new THREE.Vector2(), seed: 0,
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
      setSize(width, height) {
        const w = Math.max(4, Math.round(width)), h = Math.max(4, Math.round(height));
        if (picture.width === w && picture.height === h) return;
        picture.setSize(w, h);
        shade.setSize(Math.ceil(w / 2), Math.ceil(h / 2));
        for (const target of [glowA, glowB]) target.setSize(Math.ceil(w / 5), Math.ceil(h / 5));
      },
      // Build programs for the target that the room is drawn into.
      compile(scene, camera) {
        renderer.setRenderTarget(picture);
        const work = [renderer.compileAsync(scene, camera)];
        for (const [material, target] of [[contactPass, shade], [glowPass, glowA], [printPass, null]]) {
          quad.material = material;
          renderer.setRenderTarget(target);
          work.push(renderer.compileAsync(quad, flat));
        }
        renderer.setRenderTarget(null);
        return Promise.all(work);
      },
      render(scene, camera) {
        renderer.setRenderTarget(picture);
        renderer.render(scene, camera);
        contactPass.uniforms.unproject.value.copy(camera.projectionMatrixInverse);
        contactPass.uniforms.texel.value.set(1 / picture.width, 1 / picture.height);
        contactPass.uniforms.lens.value = camera.projectionMatrix.elements[5];
        contactPass.uniforms.aspect.value = camera.aspect;
        pass(contactPass, shade);
        blur(picture, glowB, 1, 0, 1.12);
        blur(glowB, glowA, 0, 1);
        blur(glowA, glowB, 2.2, 0);
        blur(glowB, glowA, 0, 2.2);
        printPass.uniforms.texel.value.set(1 / shade.width, 1 / shade.height);
        printPass.uniforms.seed.value = (printPass.uniforms.seed.value + 17.3) % 911;
        pass(printPass, null);
      },
      dispose() {
        picture.depthTexture.dispose();
        for (const target of [picture, shade, glowA, glowB]) target.dispose();
        for (const material of [contactPass, glowPass, printPass]) material.dispose();
        geometry.dispose();
      },
    };
  }

  window.GosterStoreFinish = Object.freeze({ create });
})();
