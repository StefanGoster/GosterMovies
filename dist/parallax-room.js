/* Shared gallery and separately projected jewel cases. Render only when
   the viewpoint, artwork, layout or selection changes. */
import * as T from './vendor/three.module.js';
import { coverPrint, spinePrint, discPrint } from './parallax-art.js';

function canvasMap(canvas) {
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 4;
  return map;
}

function art(width, height, draw) {
  const c = document.createElement('canvas');
  c.width = width; c.height = height;
  draw(c.getContext('2d'), width, height);
  return canvasMap(c);
}

function glowMap() {
  return art(128, 128, ctx => {
    const gradient = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
    for (const [at, a] of [[0, 1], [.14, .67], [.46, .22], [1, 0]]) gradient.addColorStop(at, 'rgba(255,255,255,' + a + ')');
    ctx.fillStyle = gradient; ctx.fillRect(0, 0, 128, 128);
  });
}

function plane(parent, width, height, material, x, y, z) {
  const mesh = new T.Mesh(new T.PlaneGeometry(width, height), material);
  mesh.position.set(x, y, z);
  parent.add(mesh);
  return mesh;
}

// Project the local gallery plate onto four curved interior surfaces. The
// landscape sits behind their opening at a separate distance. The reference
// camera sees a continuous image, moving reveals different sight lines.
function archive(halo, redraw) {
  const scene = new T.Scene();
  scene.background = new T.Color(0x080c14);
  const gallery = new T.TextureLoader().load('./parallax-gallery.webp',() => {
    material.color.setHex(0xffffff);
    redraw();
  });
  gallery.colorSpace = T.SRGBColorSpace;
  gallery.anisotropy = 4;
  const material = new T.MeshBasicMaterial({map:gallery,side:T.DoubleSide,color:0x090e17});
  const vertices = [], uvs = [], index = [];
  function surface(columns,rows,project) {
    for (let j=0;j<=rows;j++) for (let i=0;i<=columns;i++) {
      const [u,v,d,tu=u,tv=v] = project(i/columns,j/rows);
      const n = vertices.length/3;
      vertices.push((2*u-1)*d,(.5-v)*d,-d);
      uvs.push(tu,1-tv);
      if (i && j) index.push(n-columns-2,n-1,n,n-columns-2,n,n-columns-1);
    }
  }
  const left=.096, right=.91;
  // Top and bottom of the opening, in fractions of the original image.
  const roof = t => .134+.441*t-.354*t*t;
  const floor = t => .732-.147*t+.108*t*t;
  const span = t => left+(right-left)*t;
  const edge = (x,y) => {
    const t = (x-left)/(right-left);
    if (t<0) return y ? .801+.069*t*8.48 : .134+.11*t*8.48;
    if (t>1) return y ? .693+(x-right)*.6 : .221-(x-right)*1.42;
    return (y ? floor : roof)(t);
  };
  for (const bottom of [0,1]) {
    surface(168,28,(u,q) => {
      const v = T.MathUtils.lerp(edge(u,bottom),bottom,q);
      const side = Math.max(0,(left-u)/left,(u-right)/(1-right));
      return [u,v,4.8/(1+.93*side+1.35*q)];
    });
  }
  for (const end of [0,1]) {
    surface(40,12,(t,v) => {
      const u = T.MathUtils.lerp(span(end),end,t);
      return [u,T.MathUtils.lerp(edge(u,0),edge(u,1),v),4.8/(1+.93*t)];
    });
  }
  // Overscan along the inside of the aperture hides the back of the frames.
  surface(80,16,(t,h) => {
    const q = .066+t*.868;
    const v = T.MathUtils.lerp(roof(q)+.025,floor(q)-.014,h);
    return [.04+.93*t,T.MathUtils.lerp(roof(t)-.055,floor(t)+.05,h),19,span(q),v];
  });
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
  geometry.setAttribute('uv',new T.Float32BufferAttribute(uvs,2));
  geometry.setIndex(index);
  scene.add(new T.Mesh(geometry,material));

  // Dust in the warm cove light is near the viewer and moves faster.
  const dust=[];
  for (let i=1;i<=230;i++) {
    const d=1.6+3.3*(i*.75487%1);
    dust.push((i*.56984%1-.5)*d*2,(i*.38197%1-.5)*d,-d);
  }
  const points = new T.BufferGeometry();
  points.setAttribute('position',new T.Float32BufferAttribute(dust,3));
  scene.add(new T.Points(points,new T.PointsMaterial({
    map:halo,color:0xffdfbf,size:.016,transparent:true,opacity:.36,
    depthWrite:false,blending:T.AdditiveBlending
  })));
  return scene;
}

function release(root) {
  const items = new Set();
  root.traverse(node => {
    if (node.geometry) items.add(node.geometry);
    if (node.material) {
      items.add(node.material);
      if (node.material.map) items.add(node.material.map);
      if (node.material.alphaMap) items.add(node.material.alphaMap);
    }
  });
  items.forEach(item => item.dispose());
  root.removeFromParent();
}

// Model a continuous small bevel so moving light rolls over the sleeve edges.
function shell() {
  const box = new T.BoxGeometry(2,3,.3,6,6,6);
  const {position,normal} = box.attributes;
  const radius=.032;
  const p = new T.Vector3(), n = new T.Vector3();
  const half = new T.Vector3(1,1.5,.15);
  for (let i=0;i<position.count;i++) {
    n.fromBufferAttribute(position,i).divide(half).normalize();
    p.copy(half).subScalar(radius);
    p.set(Math.sign(n.x)*p.x,Math.sign(n.y)*p.y,Math.sign(n.z)*p.z).addScaledVector(n,radius);
    position.setXYZ(i,p.x,p.y,p.z);
    normal.setXYZ(i,n.x,n.y,n.z);
  }
  return box;
}

function jacket(button, index, redraw) {
  const title = button.querySelector('.feature-switch-copy strong').textContent;
  const year = button.querySelector('.feature-switch-copy small').textContent;
  const group = new T.Group();
  const body = new T.MeshPhongMaterial({color:0x43434a, specular:0xf8fbff, shininess:40});
  group.add(new T.Mesh(shell(),body));
  const spine = new T.MeshPhongMaterial({map:canvasMap(spinePrint(title,year,index)),emissive:0x0b1019});
  plane(group,.256,2.92,spine,-1.002,0,0).rotation.y = -Math.PI/2;
  const cover = canvasMap(coverPrint(title,year,index));
  const face = new T.MeshPhongMaterial({map:cover, specular:0x474751, shininess:24});
  plane(group,1.95,2.91,face,0,0,.151);
  const fade = art(32,80,c => {
    const g = c.createLinearGradient(0,0,0,80);
    g.addColorStop(0,'#fff'); g.addColorStop(.33,'#555'); g.addColorStop(1,'#000');
    c.fillStyle=g; c.fillRect(0,0,32,80);
  });
  const reflection = plane(group,1.95,.56,new T.MeshBasicMaterial({
    map:cover,alphaMap:fade,opacity:.18,transparent:true,depthWrite:false
  }),0,-1.835,.151);
  const uv = reflection.geometry.attributes.uv;
  for (let i=0;i<uv.count;i++) uv.setY(i,(1-uv.getY(i))*.21);
  fade.repeat.y = -1/.21;
  fade.offset.y = 1;
  const varnish = new T.MeshBasicMaterial({
    map:art(256,16,ctx => {
      const g = ctx.createLinearGradient(0,0,256,0);
      for (const [at,alpha] of [[0,0],[.37,.28],[.39,.7],[.44,.4],[.53,.36],[.54,.8],[.56,.21],[1,0]])
        g.addColorStop(at,'rgba(226,250,255,'+alpha+')');
      ctx.fillStyle=g; ctx.fillRect(0,0,256,16);
    }),transparent:true, blending:T.AdditiveBlending, depthWrite:false, opacity:.23
  });
  varnish.map.wrapS = T.RepeatWrapping;
  varnish.map.repeat.x = .78;
  varnish.map.rotation = -.36;
  varnish.map.center.set(.5,.5);
  plane(group,1.97,2.92,varnish,0,0,.154);

  // Keep the printed edition if the site has no usable (CORS-safe) cover.
  const thumb = button.querySelector('img');
  const print = new Image();
  print.crossOrigin = 'anonymous';
  print.referrerPolicy = 'no-referrer';
  print.onload = () => {
    cover.image = coverPrint(title,year,index,print);
    cover.needsUpdate = true;
    redraw();
  };
  const load = () => {
    const url = thumb.currentSrc || thumb.src;
    if (url && print.src !== url) print.src = url;
  };
  if (thumb) { thumb.addEventListener('load',load); load(); }
  return {
    group, varnish, body, depth:Number(button.dataset.depth), hover:0,
    dispose() {
      print.onload = null;
      thumb?.removeEventListener('load',load);
      release(group);
    }
  };
}

function collection(halo, redraw) {
  const scene = new T.Scene();
  scene.add(new T.HemisphereLight(0xe3f2ff,0xffefd9,2.42));
  const key = new T.DirectionalLight(0xfff6e8,1.32);
  key.position.set(2,4,5); scene.add(key);
  const rim = new T.DirectionalLight(0xaeeaff,1.69);
  rim.position.set(-6,1,.8); scene.add(rim);
  const discGeo = new T.RingGeometry(.14,1.19,112);
  const {position,uv} = discGeo.attributes;
  for (let i=0;i<uv.count;i++) uv.setXY(i,.5+position.getX(i)/2.38,.5+position.getY(i)/2.38);
  const disc = new T.Mesh(discGeo,new T.MeshPhongMaterial({map:canvasMap(discPrint()),specular:0x92929f,shininess:16}));
  disc.add(new T.Mesh(new T.TorusGeometry(1.19,.013,6,112),new T.MeshBasicMaterial({color:0xd7f4ff})));
  scene.add(disc);
  const pool = (w,h,x,y,z,color,opacity) => plane(scene,w,h,new T.MeshBasicMaterial({
    map:halo,transparent:true,depthWrite:false,color,opacity
  }),x,y,z);
  pool(8.2,1.1,0,-1.24,-.8,0x04111b,1);
  pool(5.7,.29,.22,-1.37,-.36,0xffdfbc,.22);
  pool(8,1,0,-1.5,-1,0x8697d7,.15);
  const cases = new Map();
  let slide = 0;
  function sync(shelf) {
    const seen = new Set();
    shelf?.querySelectorAll('.parallax-case').forEach((button,index) => {
      const id = button.dataset.movieId;
      seen.add(id);
      if (!cases.has(id)) {
        const item = jacket(button,index,redraw);
        scene.add(item.group);
        cases.set(id,item);
      }
      const item = cases.get(id);
      item.goal = Number(button.dataset.depth);
      if (item.goal === 0 && item.depth > .01) slide = 1;
    });
    for (const [id,item] of cases) if (!seen.has(id)) {
      item.dispose();
      cases.delete(id);
    }
  }
  function pose(x,y,focus,step) {
    let moving = false;
    const approach = (a,b) => {
      const next = a+(b-a)*step;
      if (Math.abs(next-b)<.002) return b;
      moving = true;
      return next;
    };
    slide = approach(slide,0);
    disc.position.set(1.91+.09*x-.86*slide,.13+.067*y,-.74);
    disc.rotation.set(.08+y*.16,.26+x*.14,.04+x*.58-slide*.93);
    key.position.x = 2.4+x*3;
    for (const [id,item] of cases) {
      item.depth = approach(item.depth,item.goal);
      item.hover = approach(item.hover,id === focus ? 1 : 0);
      const {group,depth:d,hover:h} = item;
      const interpolate = values => {
        const i = Math.min(2,Math.floor(d));
        return T.MathUtils.lerp(values[i],values[i+1],d-i);
      };
      const z = interpolate([0,-1.03,-2.13,-3.34]);
      const shift = interpolate([.638,.441,.269,.11]);
      const lift = Math.sin(Math.PI*slide)*(item.goal === 0 ? .24 : -.1);
      group.position.set((shift-.5)*6.48*(1-z/7)+.043*x,.24+.11*h+lift+.027*y,z+.18*h+lift);
      group.rotation.set(.07-y*.108,interpolate([.45,.76,.95,1.1])+x*.14-h*.07,-.027+.025*d+.018*x);
      item.varnish.map.offset.x = .34*x-.22*y+.16*d+.48*slide-.09;
      item.varnish.opacity = .18+.2*h;
      item.body.emissive.setRGB(.28*h,.2*h,.16*h);
    }
    return moving;
  }
  return { scene,sync,pose,dispose() { sync(null); release(scene); } };
}

export function startStage() {
  const canvas = document.createElement('canvas');
  const context = canvas.getContext('webgl2',{antialias:true,alpha:false,powerPreference:'low-power'});
  if (!context) return null;
  const renderer = new T.WebGLRenderer({canvas,context,antialias:true});
  renderer.autoClear = false;
  const halo = glowMap();
  const room = archive(halo,redraw);
  const stack = collection(halo,redraw);
  const camera = new T.PerspectiveCamera(59,1,.05,60);
  // A second lens anchors the stack to the four existing DOM hit areas.
  const closeup = new T.PerspectiveCamera(2*Math.atan(2/7)*180/Math.PI,1.62,.1,25);
  closeup.position.z = 7;
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const abort = new AbortController();
  const listen = (node,name,fn) => node.addEventListener(name,fn,{signal:abort.signal,passive:true});
  const player = document.getElementById('playerDialog');
  const store = document.getElementById('videoStoreScreen');
  let shelf, raf = 0, previous = 0, frames = 0;
  let x = 0, y = 0, tx = 0, ty = 0, focus, width, height;
  const resize = new ResizeObserver(redraw);
  const visibility = new MutationObserver(redraw);
  function redraw() {
    if (!raf && !abort.signal.aborted && !document.hidden && !player?.open && store?.hidden !== false) {
      raf = requestAnimationFrame(render);
    }
  }
  function sync() {
    if (abort.signal.aborted) return;
    const next = document.querySelector('.parallax-showcase');
    if (shelf !== next) {
      if (shelf) resize.unobserve(shelf);
      shelf = next;
      if (shelf) resize.observe(shelf);
      focus = null;
    }
    stack.sync(shelf);
    redraw();
  }
  function render(time) {
    raf = 0;
    if (player?.open || store?.hidden === false || document.hidden) return;
    try {
      const rect = shelf?.getBoundingClientRect();
      if (width !== innerWidth || height !== innerHeight) {
        width = Math.max(1,innerWidth); height = Math.max(1,innerHeight);
        renderer.setPixelRatio(Math.min(devicePixelRatio,1.65,Math.sqrt(2600000/(width*height))));
        renderer.setSize(width,height,false);
        camera.aspect = width/height;
        camera.fov = 2*Math.atan(.46*Math.min(1,2/camera.aspect))*180/Math.PI;
        camera.updateProjectionMatrix();
      }
      const step = motion.matches ? 1 : 1-Math.exp(-Math.min(50,time-previous)/63);
      previous = time;
      x += (tx-x)*step; y += (ty-y)*step;
      if (Math.abs(tx-x)<.002) x=tx;
      if (Math.abs(ty-y)<.002) y=ty;
      const travel = motion.matches ? 0 : Math.min(.65,Math.max(0,scrollY/height)*.25);
      camera.position.set(.25*x,-.124*y,-travel);
      camera.lookAt(0,0,-4.15);
      renderer.setViewport(0,0,width,height);
      renderer.clear();
      renderer.render(room,camera);
      let animating = false;
      if (rect?.width && rect.bottom > 0 && rect.top < height) {
        animating = stack.pose(x,y,focus,step);
        renderer.clearDepth();
        renderer.setViewport(rect.left,height-rect.bottom,rect.width,rect.height);
        renderer.render(stack.scene,closeup);
        shelf.classList.add('has-stage');
      }
      if (!frames) document.body.classList.add('stage-ready');
      canvas.dataset.frame = String(++frames);
      if (animating || x !== tx || y !== ty) redraw();
    } catch (error) {
      console.warn('Falling back to the CSS shelf.',error);
      dispose();
    }
  }
  function aim(event) {
    if (motion.matches) return;
    tx = 2*event.clientX/innerWidth-1;
    ty = 2*event.clientY/innerHeight-1;
    focus = event.target.closest?.('.parallax-case')?.dataset.movieId;
    redraw();
  }
  function reset() {
    tx=ty=0;
    focus=null;
    redraw();
  }
  function dispose() {
    if (abort.signal.aborted) return;
    abort.abort();
    cancelAnimationFrame(raf);
    resize.disconnect();
    visibility.disconnect();
    shelf?.classList.remove('has-stage');
    document.body.classList.remove('stage-ready');
    canvas.remove();
    stack.dispose();
    release(room);
    renderer.dispose();
    if (!context.isContextLost()) renderer.forceContextLoss();
  }
  canvas.className='case-stage';
  canvas.setAttribute('aria-hidden','true');
  document.body.prepend(canvas);
  listen(canvas,'webglcontextlost',dispose);
  listen(document,'pointermove',aim);
  listen(document,'pointerdown',aim);
  listen(document.documentElement,'pointerleave',reset);
  listen(document,'pointercancel',reset);
  listen(document,'focusin',event => {
    if (motion.matches || !event.target.matches(':focus-visible,.tv-focus')) return;
    const rect = event.target.getBoundingClientRect();
    aim({target:event.target,clientX:rect.left+rect.width/2,clientY:rect.top+rect.height/2});
  });
  listen(document,'visibilitychange',reset);
  listen(window,'blur',reset);
  listen(window,'scroll',redraw);
  listen(window,'resize',redraw);
  listen(window,'gostermovies:navigate',sync);
  listen(motion,'change',reset);
  if (player) visibility.observe(player,{attributes:true,attributeFilter:['open']});
  if (store) visibility.observe(store,{attributes:true,attributeFilter:['hidden']});
  sync();
  return {sync,dispose};
}
