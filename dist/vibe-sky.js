/* VIBE • one baked volume per mood and a lightweight, live twilight scene.
   No external imagery or video. Native buttons remain usable without WebGL. */
(() => {
  'use strict';
  const THREE_URL = document.querySelector('script[data-pc-host]') ? '/vendor/three.module.js' : 'https://cdn.jsdelivr.net/npm/three@0.180.0/build/three.module.js';
  const vertex =
    'out vec2 st; void main(){ st=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }';
  const field = `
    precision highp sampler3D;
    uniform sampler3D grain;
    in vec2 st;
    out vec4 pixel;
    float n(vec3 p) { return texture(grain,p/64.).r; }
    float hash(vec2 p) {
      vec3 v=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));
      v+=dot(v,v.yzx+33.33);
      return fract((v.x+v.y)*v.z);
    }
    float haze(vec3 p) {
      return n(p)*.55+n(p*2.09)*.255+n(p*4.13)*.13+n(p*8.37)*.065;
    }
  `;

  // Bake the optically thick parts once. The six cells share one small 3D
  // random field. Each ray integrates extinction, a directional shadow and
  // multiple-scattering approximation through a different union of ellipsoids.
  const volume =
    field +
    `
    int mood;
    float puff(vec3 p,vec3 a,vec3 radius) {
      return (length((p-a)/radius)-1.)*min(radius.z, radius.y);
    }
    float hull(vec3 p) {
      if(mood==2){
        float r=length(p.xy*vec2(.65,1.));
        float a=1.8*exp(-2.6*r);
        p.xy=mat2(cos(a),sin(a),-sin(a),cos(a))*p.xy;
      }
      float d=puff(p,vec3(.0,-.09,.0),vec3(1.03,.28,.48));
      if(mood==0){
        d=min(d,puff(p,vec3(-.37,.125,.02),vec3(.39,.365,.37)));
        d=min(d,puff(p,vec3(.05,.20,-.04),vec3(.35,.414,.36)));
        d=min(d,puff(p,vec3(.53,.09,.03),vec3(.39,.275,.38)));
      } else if(mood==1){
        d=min(d,puff(p,vec3(-.10,.115,.0),vec3(1.09,.215,.38)));
        d=min(d,puff(p,vec3(-.35,.24,.04),vec3(.47,.204,.32)));
        d=min(d,puff(p,vec3(.48,.12,.01),vec3(.41,.23,.45)));
      } else if(mood==2){
        d=min(d,puff(p,vec3(.16,.18,.03),vec3(.48,.348,.4)));
        d=min(d,puff(p,vec3(-.54,.14,.02),vec3(.35,.27,.3)));
        d=min(d,puff(p,vec3(.56,.03,-.2),vec3(.38,.315,.37)));
      } else if(mood==3){
        p.y+=.084*sin(p.x*4.);
        d=min(d,puff(p,vec3(-.38,.12,.02),vec3(.61,.195,.41)));
        d=min(d,puff(p,vec3(.47,.15,.0),vec3(.41,.243,.36)));
        d=min(d,puff(p,vec3(.12,-.21,.08),vec3(1.1,.125,.31)));
      } else if(mood==4){
        d=min(d,puff(p,vec3(-.29,.22,.0),vec3(.50,.34,.51)));
        d=min(d,puff(p,vec3(.38,.18,-.17),vec3(.61,.253,.58)));
        d=min(d,puff(p,vec3(.04,-.19,.11),vec3(.72,.27,.43)));
      } else {
        d=min(d,puff(p,vec3(-.53,.12,.0),vec3(.38,.31,.37)));
        d=min(d,puff(p,vec3(.18,.207,.03),vec3(.43,.399,.39)));
        d=min(d,puff(p,vec3(.59,.11,.0),vec3(.35,.29,.36)));
        d=min(d,puff(p,vec3(-.14,.11,.04),vec3(.31,.34,.35)));
      }
      return d;
    }
    float density(vec3 p) {
      float d=hull(p);
      if(d>.25) return .0;
      vec3 q=p*vec3(3.65,4.15,4.15)+float(mood)*7.53;
      if(mood==1||mood==3) q*=vec3(.65,1.65,1.);
      if(mood==2) q.y+=.48*cos(length(p.xy)*12.);
      float cloud=haze(q)+.065*n(q*15.9)+.032*n(q*27.1)-.555;
      d+=cloud*(mood==3?.67:.48);
      return smoothstep(-.046,.052,-d);
    }
    void main(){
      vec2 grid=st*vec2(3.,2.);
      mood=int(floor(grid.x))+3*int(floor(grid.y));
      vec2 xy=(fract(grid)-.5)*vec2(3.,1.72);
      vec3 shadow=vec3(.22,.115,.15),lit=vec3(1.,.58,.27),sun=vec3(1.6,1.31,.87);
      if(mood==1){shadow=vec3(.06,.10,.2);lit=vec3(.20,.46,.76);sun=vec3(.84,1.18,1.5);}
      if(mood==2){shadow=vec3(.15,.07,.32);lit=vec3(.57,.28,.96);sun=vec3(1.25,.91,1.62);}
      if(mood==3){shadow=vec3(.035,.13,.18);lit=vec3(.2,.55,.65);sun=vec3(.78,1.30,1.26);}
      if(mood==4){shadow=vec3(.12,.045,.11);lit=vec3(.55,.13,.17);sun=vec3(1.55,.49,.28);}
      if(mood==5){shadow=vec3(.32,.13,.24);lit=vec3(.99,.48,.49);sun=vec3(1.55,1.18,.97);}
      vec3 light=normalize(vec3(mood%2==0 ? -.78:.78,.86,-.38));
      float stepSize=.033;
      vec3 p=vec3(xy,.775-stepSize*hash(gl_FragCoord.xy));
      float through=1.;
      vec3 radiance=vec3(0.);
      for(int i=0;i<48;i++){
        float rho=density(p);
        if(rho>.005){
          float extinction=exp(-rho*.26);
          float optical=density(p+light*.082)*.73+density(p+light*.182)*.92+density(p+light*.325)*1.02;
          float direct=exp(-optical*1.15);
          float diffuse=clamp(.33+.37*p.y+.19*p.z+direct*.46,0.,1.);
          vec3 c=mix(shadow,lit,diffuse);
          c=mix(c,sun,pow(direct,1.25)*.84);
          c+=vec3(.105,.122,.17)*max(0.,-p.y);
          radiance+=through*(1.-extinction)*c;
          through*=extinction;
        }
        if(through<.012) break;
        p.z-=stepSize;
      }
      float edge=1.-smoothstep(.73,.98,max(abs(xy.x/1.5),abs(xy.y/.86)));
      pixel=vec4(radiance,1.-through)*edge;
    }
  `;
  const twilight =
    field +
    `
    uniform float time;
    uniform float aspect;
    uniform vec2 drift;
    uniform vec3 tint;
    float ridge(float x,float scale,float seed) {
      vec3 p=vec3(x*scale,seed,.72);
      return haze(p)*.86+.09*n(p*15.)+.05*n(p*39.);
    }
    void main() {
      vec2 p=st;
      vec2 q=(p-.5)*vec2(aspect,1.)+drift*.023;
      float water=.148;
      float y=water+abs(p.y-water);
      float wave=.0;
      if(p.y<water){
        wave=n(vec3(q.x*19.,p.y*570.,time*.065));
        y+=(wave-.5)*(.008+.25*(water-p.y));
        q.x+=(wave-.5)*.008;
      }
      float depth=clamp((y-water)*1.22,0.,1.);
      vec3 c=mix(vec3(.34,.22,.37),vec3(.035,.052,.143),smoothstep(.08,.64,depth));
      c=mix(c,vec3(.025,.041,.094),smoothstep(.65,1.,depth));
      float sunset=exp(-abs(y-.225)*11.);
      float glow=exp(-abs(q.x-.21)*2.4);
      c+=sunset*vec3(.57,.25,.135)*(.34+.66*glow);
      c+=.10*tint*glow*exp(-5.*abs(y-.38));
      float veil=haze(vec3(q.x*3.-time*.008, y*6.9,4.4));
      c+=mix(vec3(.11,.094,.20),vec3(.33,.16,.19),sunset)*(veil-.41);
      float bands=n(vec3(q.x*6.4-time*.012,y*92.,2.));
      c+=.079*bands*sunset;
      vec2 field=q*86.;
      vec2 star=fract(field)-.5;
      float id=hash(floor(field));
      if(id>.915){
        float brightness=.73+.2*cos(time*1.5+id*613.);
        c+=vec3(.78,.82,1.)*brightness*exp(-length(star)*21.)*smoothstep(.3,.7,y);
      }
      if(y>.66){
        float cycle=mod(time+1.2,17.);
        vec2 trail=q-vec2(.69-.159*cycle,.405-.058*cycle);
        float trace=exp(-abs(trail.y-.365*trail.x)*840.-abs(trail.x)*15.);
        c+=vec3(.67,.78,1.)*trace*smoothstep(-.001,.002,trail.x)*(1.-smoothstep(1.6,3.3,cycle));
      }
      float far=.181+.136*ridge(q.x,9.,7.)+.011*cos(q.x*17.);
      float middle=.153+.095*ridge(q.x,13.,15.)+.008*sin(q.x*19.);
      float near=.134+.083*ridge(q.x,17.,24.)+.006*cos(q.x*28.)+.005*n(vec3(q.x*227.,8.,.5));
      vec3 fog=vec3(.09,.054,.076)*glow;
      c=mix(c,vec3(.233,.191,.331)+fog+.05*veil,1.-smoothstep(far-.002,far+.001,y));
      c=mix(c,vec3(.113,.116,.222)+fog*.8,1.-smoothstep(middle-.002,middle+.001,y));
      c=mix(c,vec3(.044,.066,.133)+fog*.4,1.-smoothstep(near-.002,near+.001,y));
      if(y<.173 && y>water){
        float lights=hash(floor(vec2(q.x*631.,y*546.)));
        float village=smoothstep(.19,.66,n(vec3(q.x*16.,3.14,7.5)));
        if(lights>.938) c+=vec3(.91,.58,.30)*village*lights*(1.-smoothstep(.151,.171,y));
      }
      if(p.y<water){
        c=c*.57+wave*.052;
        c+=vec3(.39,.21,.14)*exp(-abs(q.x-.21)*10.)*wave;
      }
      c*=1.-.23*dot(st-.5,st-.5);
      c+=(hash(gl_FragCoord.xy)-.5)*.012;
      pixel=vec4(c,1.);
    }
  `;

  const atmosphere =
    field +
    `
    uniform sampler2D atlas;
    uniform float time;
    uniform vec2 drift;
    uniform float energy;
    uniform vec3 tint;
    uniform int mood;
    float bolt(vec2 p,float slope,float seed) {
      float x=p.x-slope*p.y-.13*(n(vec3(p.y*19.,seed,1.))-.5)
                             -.054*(n(vec3(p.y*48.,seed,2.))-.5);
      float d=abs(x);
      return (exp(-d*280.)+.17*exp(-d*38.))*smoothstep(.0,.11,p.y)*(1.-smoothstep(.50,.58,p.y));
    }
    float disc(vec2 p,float radius){
      return 1.-smoothstep(radius-.004,radius+.004,length(p));
    }
    void main() {
      float seed=float(mood)*9.27;
      vec2 p=(st-.5)*vec2(3.,1.72);
      p-=drift*.04+vec2(.026*sin(time*.16+seed),.014*cos(time*.23+seed));
      p/=1.+energy*.048;
      vec2 flow=vec2(n(vec3(p*3.2,time*.066)),n(vec3(p*2.8,time*.058+13.)))-.5;
      vec2 uv=(p+flow*.046)/vec2(3.,1.72)+.5;
      uv=clamp(uv,vec2(.002),vec2(.998));
      vec4 cloud=texture(atlas,(uv+vec2(mood%3,mood/3))/vec2(3.,2.));
      float flare=exp(-dot(p*vec2(.96,1.75),p*vec2(.96,1.75))*1.56);
      float feather=1.-smoothstep(.76,.98,max(abs(p.x/1.50),abs(p.y/.86)));
      float underside=1.-smoothstep(-.3,.05,p.y);
      vec3 behind=tint*flare*(.29+.48*energy);
      vec3 front=vec3(0.);
      vec3 pearl=vec3(1.,.93,.80);

      if(mood==0) {
        // Spires rise just above the amber cloud bank.
        vec2 sun=p-vec2(-.54,.352);
        float angle=atan(sun.y,sun.x);
        float shafts=.5+.5*cos(19.*angle+sin(angle*17.+time*.06)*2.);
        behind+=vec3(1.,.65,.24)*exp(-length(sun)*4.5)*(.64+.24*shafts);
        behind+=pearl*disc(sun,.106);
        vec2 hill=p-vec2(-.025,.375);
        float veil=smoothstep(.32,.46,p.y);
        for (int j=-1;j<=1;j++){
          float t=float(j);
          vec2 tower=hill-vec2(.164*t,.065*(1.-abs(t)));
          float height=clamp(tower.y,0.,.24);
          float width=.103-floor(height*21.)*.016;
          float temple=(1.-smoothstep(width,width+.006,abs(tower.x)))
            *(1.-smoothstep(.226,.235,tower.y));
          float portal=(1.-smoothstep(.024,.033,abs(tower.x)))*(1.-smoothstep(.047,.056,tower.y));
          float silhouette=temple*(1.-portal)*veil;
          cloud.rgb=mix(cloud.rgb,vec3(.35,.19,.12)+.05*t,silhouette*.72);
          cloud.a=max(cloud.a,silhouette*.82);
        }
        for(int i=0;i<3;i++){
          float k=float(i);
          vec2 bird=(p-vec2(-.84+.143*k,.46+.05*sin(k*3.7)+.036*k))/.057;
          float wing=abs(bird.y-.65*abs(bird.x)+.47*bird.x*bird.x);
          front+=vec3(1.,.79,.45)*.76*exp(-wing*12.)*(1.-smoothstep(.62,.95,abs(bird.x)));
        }
      }
      if(mood==1){
        // Thin cobalt rain curtains, with a few silver streaks in front.
        float column=(p.x-.22*p.y)*68.;
        float shift=hash(vec2(floor(column),1.23));
        vec2 line=vec2(column,p.y*3.7+time*(.96+.58*shift)+shift*5.);
        float streak=hash(floor(line));
        float drop=exp(-abs(fract(line.x)-.5)*7.)*pow(fract(line.y),2.);
        float curtain=smoothstep(-.78,-.24,p.y)*underside*(1.-smoothstep(.52,1.03,abs(p.x)));
        behind+=vec3(.27,.58,1.)*(.51+.29*energy)*curtain*(.18+drop*streak);
        front+=vec3(.39,.69,1.)*drop*streak*curtain*.51;
        front+=vec3(.44,.68,1.)*bolt(vec2(p.x-.56,p.y+.54),.37,8.)*(.42+.32*energy);
      }
      if(mood==2){
        // Lavender spiral with crossing orbital ellipses.
        vec2 z=p-vec2(.19,.09);
        float r=length(z*vec2(.79,1.));
        float t=atan(z.y,z.x)+time*.08;
        float spiral=pow(.5+.5*sin(3.*t+r*19.),9.);
        front+=vec3(.47,.28,.98)*spiral*exp(-r*2.9)*smoothstep(.10,.26,r);
        for(int i=0;i<2;i++){
          float a=.28+.37*float(i);
          vec2 ring=mat2(cos(a),sin(a),-sin(a),cos(a))*p;
          float band=abs(length(ring*vec2(.97,2.89))-1.03);
          vec3 arc=vec3(.83,.61,1.)*(.38*exp(-band*178.)+.10*exp(-band*22.));
          if(ring.y>0.) behind+=arc;
          else front+=arc*smoothstep(.14,.37,abs(p.x)+abs(p.y));
          vec2 point=vec2(cos(tint.r+time*.19+3.*float(i))*1.062,sin(tint.r+time*.19+3.*float(i))*.356);
          front+=vec3(.99,.82,1.)*exp(-length(point-ring)*46.);
        }
      }
      if(mood==3){
        vec2 moon=p-vec2(-.61,.496);
        behind+=vec3(.29,.84,.98)*.59*exp(-length(moon)*4.);
        behind+=vec3(.96,.99,1.)*disc(moon,.156)*(1.-disc(moon-vec2(.059,.039),.14));
        float wisps=haze(vec3(p.x*4.1+time*.11,p.y*28.,3.1));
        front+=vec3(.32,.61,.69)*smoothstep(.41,.8,wisps)*exp(-abs(p.y+.37+.09*sin(p.x*5.))*11.);
      }
      if(mood==4){
        // Slow, low-contrast lightning pulse. No strobing.
        float pulse=.62+.22*pow(.5+.5*sin(time*.8),5.)+.28*energy;
        vec2 b=vec2(p.x+.7,p.y+.56);
        front+=vec3(1.,.32,.26)*pulse*(bolt(b,.46,9.)+.55*bolt(b+vec2(-.19,.19),-.32,12.));
        vec2 c=vec2(p.x-.64,p.y-.03);
        front+=vec3(1.,.26,.16)*pulse*(bolt(c,-.34,3.)+.52*bolt(c+vec2(.22,-.08),.42,4.));
        behind+=vec3(.72,.05,.047)*pulse*exp(-length(p*vec2(.7,2.7))*1.9);
      }
      if(mood==5){
        // Warm airborne flecks glint through the rose-coloured cotton.
        vec2 s=p-vec2(.54,.31);
        behind+=vec3(1.,.4,.33)*exp(-length(s)*4.)*1.23;
        front+=vec3(1.,.52,.28)*.44*exp(-length(s)*5.);
        front+=vec3(.97,.43,.18)*.24*exp(-abs(s.y)*48.-abs(s.x)*2.);
      }
      if(mood==0||mood==2||mood==3||mood==5) {
        vec2 field=p*vec2(13.,14.)+vec2(sin(time*.13+seed),-time*.37);
        float id=hash(floor(field));
        float dust=exp(-length(fract(field)-.5)*14.)*smoothstep(.78,.93,id);
        front+=mix(tint,pearl,.76)*dust*(.57+.36*cos(time*.61+id*80.));
      }

      // Preserve contrast beneath the interactive type without a flat panel.
      float type=1.-smoothstep(.33,1.,length(p*vec2(1.18,3.82)));
      vec3 body=cloud.rgb*(.92+.17*energy);
      body=mix(body,body*.32+vec3(.018,.022,.052)*cloud.a,type);
      float alpha=cloud.a;
      vec3 result=body+front*(1.-.72*type)+behind*(1.-alpha);
      pixel=vec4(result,alpha)*feather;
    }
  `;

  const hues = [
    [1, 0.62, 0.2],
    [0.26, 0.53, 0.99],
    [0.66, 0.33, 1],
    [0.17, 0.78, 0.86],
    [1, 0.18, 0.18],
    [1, 0.49, 0.48],
  ];
  function mount(stage, { buttons = [] } = {}) {
    let active = true,
      intersecting = true,
      disposed = false,
      lost = false,
      hovered = -1,
      selected = -1;
    let frame = 0,
      timer = 0,
      last = 0,
      seconds = 0,
      force = false,
      scene;
    let sizeObserver, visibilityObserver;
    const motion = matchMedia('(prefers-reduced-motion: reduce)');
    const pointer = { x: 0, y: 0 };
    const listeners = [];
    function on(target, name, fn) {
      target.addEventListener(name, fn);
      listeners.push(() => target.removeEventListener(name, fn));
    }
    function cancel() {
      clearTimeout(timer);
      timer = 0;
      cancelAnimationFrame(frame);
      frame = 0;
      last = 0;
    }
    const visible = () => scene && active && intersecting && !disposed && !lost && !document.hidden;
    function request(immediate = false) {
      if (!visible()) return;
      if (immediate) {
        clearTimeout(timer);
        timer = 0;
        force = true;
      }
      if (!frame && !timer) frame = requestAnimationFrame(draw);
    }
    function draw(now) {
      frame = 0;
      if (!visible()) return;
      const dt = last ? Math.min((now - last) / 1000, 0.1) : 1 / 30;
      last = now;
      if (!motion.matches) seconds += dt;
      const moving = scene.draw(
        seconds,
        motion.matches ? 1 : 1 - Math.exp(-dt * 7),
        hovered >= 0 ? hovered : selected,
      );
      if (force) {
        stage.classList.add('is-vibe-ready');
        force = false;
      }
      if (!motion.matches) {
        timer = setTimeout(
          () => {
            timer = 0;
            request();
          },
          moving ? 12 : 49,
        );
      }
    }
    function layout() {
      if (!scene || disposed || !active) return;
      scene.layout();
      request(true);
    }
    function setMood(index) {
      selected = Number.isInteger(index) && hues[index] ? index : -1;
      request(true);
    }
    function setActive(next) {
      active = Boolean(next);
      if (!active) {
        hovered = -1;
        cancel();
      } else layout();
    }
    function destroy() {
      disposed = true;
      cancel();
      listeners.splice(0).forEach((fn) => fn());
      sizeObserver?.disconnect();
      visibilityObserver?.disconnect();
      scene?.dispose();
      scene = null;
      stage.classList.remove('is-vibe-ready');
    }
    on(document, 'visibilitychange', () => (document.hidden ? cancel() : layout()));
    on(motion, 'change', () => {
      pointer.x = pointer.y = 0;
      request(true);
    });
    const panel = stage.parentElement || stage;
    on(panel, 'pointermove', (event) => {
      if (motion.matches || !active || event.pointerType === 'touch') return;
      const r = stage.getBoundingClientRect();
      if (!r.width || !r.height) return;
      pointer.x = Math.max(-1, Math.min(1, ((event.clientX - r.left) / r.width) * 2 - 1));
      pointer.y = Math.max(-1, Math.min(1, 1 - ((event.clientY - r.top) / r.height) * 2));
    });
    on(panel, 'pointerleave', () => {
      pointer.x = pointer.y = 0;
    });
    buttons.forEach((button, i) => {
      const enter = () => {
        hovered = i;
        request(true);
      };
      const leave = () => {
        if (hovered === i) {
          hovered = -1;
          request(true);
        }
      };
      on(button, 'pointerenter', enter);
      on(button, 'focus', enter);
      on(button, 'pointerleave', leave);
      on(button, 'blur', leave);
    });
    if (window.ResizeObserver) {
      sizeObserver = new ResizeObserver(layout);
      sizeObserver.observe(stage);
      buttons.forEach((button) => sizeObserver.observe(button));
    } else on(window, 'resize', layout);
    if (window.IntersectionObserver) {
      visibilityObserver = new IntersectionObserver(([entry]) => {
        intersecting = entry.isIntersecting;
        if (intersecting) layout();
        else cancel();
      });
      visibilityObserver.observe(stage);
    }
    document.fonts?.ready.then(layout);

    import(THREE_URL)
      .then((THREE) => {
        if (disposed) return;
        scene = build(THREE, stage, buttons, pointer, on, (enabled) => {
          lost = !enabled;
          if (lost) {
            cancel();
            stage.classList.remove('is-vibe-ready');
          } else layout();
        });
        layout();
      })
      .catch(destroy);
    return { select: setMood, setMood, setActive, destroy, resize: layout };
  }

  function build(THREE, stage, buttons, pointer, on, context) {
    const renderer = new THREE.WebGLRenderer({
      antialias: false,
      alpha: false,
      powerPreference: 'low-power',
    });
    const canvas = renderer.domElement;
    canvas.className = 'vibe-sky-canvas';
    canvas.setAttribute('aria-hidden', 'true');
    Object.assign(canvas.style, {
      position: 'absolute',
      inset: '0',
      width: '100%',
      height: '100%',
      pointerEvents: 'none',
    });
    stage.prepend(canvas);
    const resources = [];
    const own = (resource) => {
      resources.push(resource);
      return resource;
    };
    const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.01, 4);
    camera.position.z = 1;
    const sky = new THREE.Scene(),
      bake = new THREE.Scene();
    let failed = false;
    renderer.debug.onShaderError = () => {
      failed = true;
    };
    const bytes = new Uint8Array(64 ** 3);
    let seed = 94277;
    for (let i = 0; i < bytes.length; i++) {
      seed = (Math.imul(seed, 1664525) + 1013904223) | 0;
      bytes[i] = seed >>> 24;
    }
    const grain = own(new THREE.Data3DTexture(bytes, 64, 64, 64));
    grain.format = THREE.RedFormat;
    grain.wrapS = grain.wrapT = grain.wrapR = THREE.RepeatWrapping;
    grain.minFilter = grain.magFilter = THREE.LinearFilter;
    grain.needsUpdate = true;
    const atlas = own(new THREE.WebGLRenderTarget(1920, 768, { depthBuffer: false, stencilBuffer: false }));
    const plane = own(new THREE.PlaneGeometry(1, 1));
    const common = { grain: { value: grain }, time: { value: 0 }, drift: { value: new THREE.Vector2() } };
    function make(container, fragment, parameters = {}, transparent = false) {
      const material = own(
        new THREE.ShaderMaterial({
          uniforms: { ...common, ...parameters },
          vertexShader: vertex,
          fragmentShader: fragment,
          glslVersion: THREE.GLSL3,
          transparent,
          premultipliedAlpha: true,
          depthWrite: false,
          depthTest: false,
        }),
      );
      const mesh = new THREE.Mesh(plane, material);
      mesh.scale.set(2, 2, 1);
      container.add(mesh);
      return mesh;
    }
    make(bake, volume);
    const background = make(sky, twilight, {
      aspect: { value: 1 },
      tint: { value: new THREE.Vector3(0.27, 0.36, 0.61) },
    });
    const clouds = hues.map((rgb, index) => {
      const mesh = make(
        sky,
        atmosphere,
        {
          atlas: { value: atlas.texture },
          mood: { value: index },
          energy: { value: 0 },
          tint: { value: new THREE.Vector3(...rgb) },
        },
        true,
      );
      mesh.renderOrder = index + 1;
      return mesh;
    });
    function bakeAtlas() {
      renderer.setRenderTarget(atlas);
      renderer.render(bake, camera);
      renderer.setRenderTarget(null);
    }
    function dispose() {
      resources.forEach((resource) => resource.dispose());
      renderer.dispose();
      canvas.remove();
    }
    on(canvas, 'webglcontextlost', (event) => {
      event.preventDefault();
      canvas.hidden = true;
      context(false);
    });
    on(canvas, 'webglcontextrestored', () => {
      bakeAtlas();
      canvas.hidden = false;
      context(true);
    });
    try {
      bakeAtlas();
      renderer.compile(sky, camera);
      if (failed) throw Error('WebGL cloud shader unavailable');
    } catch (error) {
      dispose();
      throw error;
    }
    const drift = common.drift.value;
    const uniforms = background.material.uniforms;
    const base = new THREE.Vector3(0.27, 0.36, 0.61);
    let width = 0,
      height = 0;
    function layout() {
      const area = stage.getBoundingClientRect();
      if (!area.width || !area.height) return;
      const pixelRatio = Math.min(
        devicePixelRatio || 1,
        1.5,
        Math.sqrt(3240000 / (area.width * area.height)),
      );
      const w = Math.round(area.width * pixelRatio),
        h = Math.round(area.height * pixelRatio);
      if (w !== width || h !== height) {
        width = w;
        height = h;
        renderer.setSize(width, height, false);
        uniforms.aspect.value = area.width / area.height;
      }
      clouds.forEach((mesh, i) => {
        const bounds = buttons[i]?.getBoundingClientRect();
        if (!bounds?.width || !bounds.height) {
          mesh.visible = false;
          return;
        }
        mesh.visible = true;
        mesh.position.set(
          (2 * (bounds.left + bounds.width / 2 - area.left)) / area.width - 1,
          1 - (2 * (bounds.top + bounds.height / 2 - area.top)) / area.height,
          0,
        );
        const cloudWidth = Math.min(bounds.width * 1.42, area.width * (area.width < 700 ? 0.54 : 0.331));
        const cloudHeight = Math.min(
          Math.max(bounds.height * 1.65, cloudWidth * 0.445),
          bounds.height * 1.98,
        );
        mesh.scale.set((2 * cloudWidth) / area.width, (2 * cloudHeight) / area.height, 1);
      });
    }
    function draw(time, step, focus) {
      if (!width || !height) return false;
      common.time.value = time;
      drift.x += (pointer.x - drift.x) * step;
      drift.y += (pointer.y - drift.y) * step;
      let animating = Math.abs(pointer.x - drift.x) + Math.abs(pointer.y - drift.y) > 0.02;
      uniforms.tint.value.lerp(clouds[focus]?.material.uniforms.tint.value || base, step * 0.7);
      clouds.forEach((cloud, i) => {
        const energy = cloud.material.uniforms.energy;
        const target = i === focus ? 1 : 0;
        energy.value += (target - energy.value) * step;
        if (Math.abs(energy.value - target) > 0.02) animating = true;
      });
      renderer.render(sky, camera);
      return animating;
    }
    return { draw, layout, dispose };
  }
  window.GosterVibeSky = Object.freeze({ mount });
})();
