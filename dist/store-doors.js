/* The front doors of the store: two glazed leaves in an aluminium frame, with
   push bars inside, pull handles outside and the shop's lettering on the
   glass. Both swing out towards the car park. A leaf is built around its
   hinge, from a few joined shapes, so a moving door costs few draw calls. */
(() => {
  'use strict';
  // Clear width to the middle, height of the leaves, plane of the glass.
  const HALF = 0.93, HIGH = 2.2, AT = 8.1, WIDE = 0.91;

  function build({ THREE, scene, own, box, sheet, texture, mats, glass }) {
    const { frame, black, steel } = mats;
    // Joins boxes [x, y, z, w, h, d] and round bars [x, y, z, radius, length, axis].
    function joined(parts) {
      const position = [], normal = [], uv = [], index = [], spot = new THREE.Matrix4(), turned = new THREE.Euler();
      for (const part of parts) {
        const round = typeof part[5] === 'string', [x, y, z] = part;
        const shape = round ? new THREE.CylinderGeometry(part[3], part[3], part[4], 14) : new THREE.BoxGeometry(part[3], part[4], part[5]);
        if (round) turned.set(part[5] === 'z' ? Math.PI / 2 : 0, 0, part[5] === 'x' ? Math.PI / 2 : 0); else turned.set(0, 0, 0);
        shape.applyMatrix4(spot.makeRotationFromEuler(turned).setPosition(x, y, z));
        const base = position.length / 3;
        position.push(...shape.attributes.position.array); normal.push(...shape.attributes.normal.array); uv.push(...shape.attributes.uv.array);
        for (const i of shape.index.array) index.push(base + i);
        shape.dispose();
      }
      const all = own(new THREE.BufferGeometry());
      all.setAttribute('position', new THREE.Float32BufferAttribute(position, 3)); all.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3)); all.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); all.setIndex(index);
      return all;
    }

    // --- The frame that stays ---
    for (const side of [-1, 1]) {
      box(side * (HALF + 0.045), 1.48, AT, 0.09, 2.96, 0.13, frame);
      box(side * (HALF - 0.004), HIGH / 2, AT - 0.035, 0.012, HIGH, 0.02, black);
    }
    box(0, HIGH + 0.045, AT, HALF * 2, 0.09, 0.13, frame);
    box(0, HIGH - 0.004, AT - 0.035, HALF * 2, 0.012, 0.02, black);
    box(0, 2.93, AT, HALF * 2, 0.06, 0.095, frame);
    // A ribbed threshold, flat enough to roll a cart over.
    box(0, 0.009, AT + 0.01, HALF * 2, 0.018, 0.22, steel);
    for (let i = 0; i < 4; i++) box(0, 0.019, AT - 0.055 + i * 0.042, HALF * 2, 0.004, 0.012, black);
    sheet(0, (HIGH + 0.09 + 2.9) / 2, AT + 0.02, HALF * 2, 2.9 - HIGH - 0.09, glass, Math.PI);

    // --- Lettering on the glass, once for each side so both can be read ---
    const word = (ctx, text, x, y, font, color, wide) => { ctx.font = font; ctx.fillStyle = color; ctx.fillText(text, x, y, wide); };
    const drawn = (paint) => own(new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, color: '#d9d5ca', map: texture(512, 1180, (ctx, w, h) => { ctx.clearRect(0, 0, w, h); ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; paint(ctx, w, h); }) }));
    const ticket = (ctx, w, y) => {
      ctx.save(); ctx.translate(w / 2, y); ctx.rotate(-0.045);
      window.GosterStoreLogo.paint(ctx, 0, 0, 486); ctx.restore();
    };
    const tag = (ctx, w, y, text) => { ctx.fillStyle = '#123a82'; ctx.fillRect(w / 2 - 92, y - 34, 184, 68); word(ctx, text, w / 2, y + 2, '900 46px Arial', '#fff', 160); };
    const hours = (ctx, w, y) => {
      ctx.fillStyle = '#0e2a5ee8'; ctx.beginPath(); ctx.roundRect(w / 2 - 206, y - 46, 412, 256, 12); ctx.fill();
      ctx.fillStyle = '#f6f2e4'; word(ctx, 'STORE HOURS', w / 2, y, '900 44px Arial', '#ffd23e', 340); ctx.fillRect(w / 2 - 170, y + 30, 340, 4);
      [['MON – THU', '10 – 12'], ['FRI – SAT', '10 – 2'], ['SUNDAY', '11 – 12']].forEach(([day, time], i) => { ctx.textAlign = 'left'; word(ctx, day, w / 2 - 170, y + 66 + i * 46, '700 32px Arial', '#f6f2e4', 190); ctx.textAlign = 'right'; word(ctx, time, w / 2 + 170, y + 66 + i * 46, '700 32px Arial', '#f6f2e4', 150); ctx.textAlign = 'center'; });
    };
    const cards = (ctx, w, y) => [['VISA', '#1a1f71', '#fff'], ['MasterCard', '#b3261e', '#fff'], ['DISCOVER', '#f4f1e8', '#1d1f24']].forEach(([name, back, ink], i) => { ctx.fillStyle = back; ctx.fillRect(w / 2 - 174 + i * 120, y - 30, 108, 60); word(ctx, name, w / 2 - 120 + i * 120, y + 1, 'italic 900 24px Arial', ink, 96); });
    const faces = {
      left: { out: drawn((ctx, w) => { ticket(ctx, w, 250); tag(ctx, w, 590, 'PULL'); cards(ctx, w, 1010); }), in: drawn((ctx, w) => { tag(ctx, w, 400, 'PUSH'); word(ctx, 'BE KIND. REWIND.', w / 2, 1010, 'italic 900 46px Arial', '#ffd23e', 420); }) },
      right: { out: drawn((ctx, w) => { hours(ctx, w, 190); tag(ctx, w, 590, 'PULL'); word(ctx, 'RETURNS WELCOME ALL NIGHT', w / 2, 1010, '800 34px Arial', '#f6f2e4', 400); }), in: drawn((ctx, w) => { tag(ctx, w, 400, 'PUSH'); word(ctx, 'THANK YOU', w / 2, 1010, 'italic 900 50px Arial', '#ffd23e', 400); }) },
    };

    // --- The leaves. Local x runs from the hinge towards the middle. ---
    const leaves = [-1, 1].map((side) => {
      const s = -side, leaf = new THREE.Group(), mid = s * WIDE / 2, low = 0.03, top = HIGH - 0.012;
      leaf.position.set(side * (HALF - 0.012), 0, AT);
      const add = (shape, look, order = 0) => { const mesh = new THREE.Mesh(shape, look); mesh.renderOrder = order; leaf.add(mesh); return mesh; };
      add(joined([
        [s * 0.035, (low + top) / 2, 0, 0.07, top - low, 0.05], [s * (WIDE - 0.035), (low + top) / 2, 0, 0.07, top - low, 0.05],
        [mid, low + 0.12, 0, WIDE - 0.14, 0.24, 0.05], [mid, top - 0.045, 0, WIDE - 0.14, 0.09, 0.05],
        // The push bar's housing and the closer above it.
        [mid, 1.02, -0.045, WIDE - 0.1, 0.075, 0.034], [s * 0.2, top - 0.045, -0.05, 0.25, 0.062, 0.055],
      ]), frame);
      add(joined([
        // Push bar inside, with its two arms.
        [mid, 1.02, -0.088, WIDE - 0.26, 0.05, 0.026], [s * 0.15, 1.02, -0.07, 0.03, 0.04, 0.04], [s * (WIDE - 0.15), 1.02, -0.07, 0.03, 0.04, 0.04],
        // Pull handle outside, and three hinges.
        [s * (WIDE - 0.1), 1.12, 0.088, 0.014, 0.5, 'y'], [s * (WIDE - 0.1), 0.92, 0.056, 0.01, 0.066, 'z'], [s * (WIDE - 0.1), 1.32, 0.056, 0.01, 0.066, 'z'],
        ...[0.28, 1.1, 1.94].map((y) => [0, y, 0.026, 0.012, 0.11, 'y']),
        // Kick plates, the lock and the arm of the closer.
        [mid, low + 0.12, 0.027, WIDE - 0.17, 0.19, 0.004], [mid, low + 0.12, -0.027, WIDE - 0.17, 0.19, 0.004],
        [s * (WIDE - 0.035), 0.9, 0.028, 0.017, 0.008, 'z'], [s * 0.36, top - 0.02, -0.085, 0.2, 0.012, 0.018],
      ]), steel);
      // Black rubber around the glass and along the closing edge.
      const bottom = low + 0.24, glassHigh = top - 0.09 - bottom, middle = bottom + glassHigh / 2;
      add(joined([
        [s * 0.074, middle, 0, 0.009, glassHigh, 0.034], [s * (WIDE - 0.074), middle, 0, 0.009, glassHigh, 0.034], [mid, bottom + 0.004, 0, WIDE - 0.14, 0.009, 0.034], [mid, top - 0.094, 0, WIDE - 0.14, 0.009, 0.034],
        [s * (WIDE - 0.001), (low + top) / 2, 0, 0.006, top - low, 0.03], [mid, 0.024, 0, WIDE - 0.02, 0.016, 0.02],
      ]), black);
      const pane = own(new THREE.PlaneGeometry(WIDE - 0.15, glassHigh));
      add(pane, glass, 3).position.set(mid, middle, 0);
      const look = side < 0 ? faces.left : faces.right;
      add(pane, look.out, 4).position.set(mid, middle, 0.008);
      const inner = add(pane, look.in, 4); inner.position.set(mid, middle, -0.008); inner.rotation.y = Math.PI;
      scene.add(leaf);
      // Fixed frame spindle, moving shoe and a two-piece folding link.
      // Solve the elbow in plan from the actual hinge angle.
      box(side*.444,2.234,AT-.083,.078,.068,.05,steel);
      const pins=own(new THREE.CylinderGeometry(.017,.017,.054,10));
      const knuckle=new THREE.Mesh(pins,steel);scene.add(knuckle);
      const bars=[0,1].map(()=>{
        const link=new THREE.Mesh(own(new THREE.BoxGeometry(.024,.014,.27)),black);
        scene.add(link);return link;
      });
      const follow=angle=>{
        const ax=side*.444,az=AT-.104;
        const bx=side*(HALF-.012-.18*Math.cos(angle)-.083*Math.sin(angle));
        const bz=AT+.18*Math.sin(angle)-.083*Math.cos(angle);
        const dx=bx-ax,dz=bz-az,len=Math.hypot(dx,dz);
        const k=Math.sqrt(Math.max(.0001,.27*.27-len*len/4))/len;
        const ex=(ax+bx)/2+side*dz*k,ez=(az+bz)/2-side*dx*k;
        knuckle.position.set(ex,2.201,ez);
        bars.forEach((link,i)=>{
          const x=i?bx:ax,z=i?bz:az;
          link.position.set((x+ex)*.5,2.214-i*.025,(z+ez)*.5);
          link.rotation.y=Math.atan2(x-ex,z-ez);
        });
      };
      follow(0);
      return { leaf, side, follow };
    });
    let wide = 0;
    return { get wide() { return wide; }, set wide(angle) { wide = angle; for (const { leaf, side, follow } of leaves) {leaf.rotation.y = side * angle; follow(angle);} } };
  }
  // The open leaves end at z=9.00. The bollards stand 70 cm farther
  // out and a clear strip of pavement separates them from the wheel stops.
  const postRadius=.317;
  function entryClear(x,z){
    if(z<8.1||z>15.62||Math.abs(x)>5.52)return true;
    const side=Math.abs(x);
    if(Math.hypot(side-1.6,z-9.7)<postRadius)return false;
    if(z<9.28){
      const t=Math.max(0,Math.min(1,(z-AT)/.905));
      if(Math.hypot(side-(.921-.11*t),z-(AT+.905*t))<.246)return false;
    }
    // Footprint with rounded corners. Keep the curb clear up to the
    // wheel stop. The southern edge used to extend into the yellow post.
    const car=(cx,cz,w,d)=>Math.hypot(Math.max(0,Math.abs(x-cx)-w),
      Math.max(0,Math.abs(z-cz)-d))<.235;
    return !car(1.42,12.95,1.024,2.305)&&!car(-4.12,13.10,1.027,2.46);
  }

  // Integrate short sweeps, project inward movement onto a bollard's
  // tangent, then slide along flat walls. Never borrow speed from a
  // diagonal, or push a player through a narrow gap at a low frame rate.
  function slide(position,dx,dz,clear){
    const length=Math.hypot(dx,dz);
    if(length<1e-8)return;
    const count=Math.max(1,Math.ceil(length/.047));
    const sx=dx/count,sz=dz/count;
    for(let i=0;i<count;i++){
      const x=position.x,z=position.z;
      let a=x+sx,b=z+sz;
      if(z>9.25&&z<10.15&&Math.abs(x)<2.14){
        const px=x<0?-1.6:1.6;
        if(Math.hypot(a-px,b-9.7)<postRadius){
          const nx=x-px,nz=z-9.7,r=Math.hypot(nx,nz);
          if(r>1e-6){
            const tangent=(nx*sz-nz*sx)/r;
            // For a square-on lateral approach, follow the curb side.
            const roll=Math.abs(tangent)>.26*length/count?tangent:
              Math.abs(sx)>Math.abs(sz)*2?Math.sign(nx)*length/count*.39:tangent;
            const edge=postRadius+.00001;
            const arc=Math.acos(Math.max(-1,Math.min(1,(r*r+edge*edge-(length/count)**2)/(2*r*edge))));
            const angle=Math.atan2(nz,nx)+Math.max(-arc,Math.min(arc,roll/edge));
            a=px+edge*Math.cos(angle);
            b=9.7+edge*Math.sin(angle);
          }
        }
      }
      if(clear(a,b)){position.x=a;position.z=b;continue;}
      if(clear(a,z))position.x=a;
      if(clear(position.x,b))position.z=b;
    }
  }
  window.GosterStoreDoors = Object.freeze({ build, HALF, HIGH, entryClear, slide });
})();
