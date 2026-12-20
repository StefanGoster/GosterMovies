/* A single thermal parking slip. The date on the stamp is the clue.
   Nothing on the paper is read from the viewer's profile or local clock. */
(() => {
  'use strict';

  function printSlip(c, w, h) {
    let seed = 10311999;
    const roll = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
    const ink = '#282b2e', faded = '#524b42', red = '#922d22';
    const line = (text, y, font, color = ink, x = 360, max = 620) => {
      c.font = font;
      c.textAlign = 'center';
      c.fillStyle = color;
      c.fillText(text, x, y, max);
    };
    const stock = c.createLinearGradient(0, 0, w, h);
    for (const [t, s] of [[0, '#bd965f'], [.09, '#ead4a9'], [.27, '#f7e9cb'], [.64, '#ede3c5'], [.92, '#dec895'], [1, '#a78051']]) stock.addColorStop(t, s);
    c.fillStyle = stock;
    c.fillRect(0, 0, w, h);
    for (let i = 0; i < 38; i++) {
      const x = roll() < .5 ? roll() * 70 : w - roll() * 70, y = roll() * h;
      const stain = c.createRadialGradient(x, y, 0, x, y, 30 + 120 * roll());
      stain.addColorStop(0, 'rgba(130,78,34,.12)');
      stain.addColorStop(.88, 'rgba(144,84,32,.05)');
      stain.addColorStop(1, 'rgba(143,83,31,0)');
      c.fillStyle = stain;
      c.fillRect(x - 160, y - 160, 320, 320);
    }

    line('C E D A R   R I V E R', 83, 'bold 35px "Courier New"', faded);
    line('GOSTBUSTERS', 188, '90px Impact');
    c.fillStyle = ink;
    c.fillRect(51, 213, 618, 60);
    line('CUSTOMER  PARKING', 257, 'bold 44px "Courier New"', '#f1e1bd');
    line('ISSUED   11:58 PM', 343, 'bold 41px "Courier New"');
    line('OCT 31 1999', 432, 'bold 91px "Courier New"');
    line('LOT  03    /    BAY  01', 494, 'bold 38px "Courier New"', faded);
    line('------------------------', 545, 'bold 42px "Courier New"', faded);
    // An unevenly inked date stamp applied long after the thermal print.
    c.save();
    c.translate(363, 748);
    c.rotate(-.057);
    c.strokeStyle = red;
    c.lineWidth = 10;
    c.strokeRect(-305, -148, 610, 296);
    c.lineWidth = 3;
    c.strokeRect(-290, -133, 580, 266);
    line('R E T U R N', -60, 'bold 62px Arial', red, 0, 495);
    line('OCT 31', 17, 'bold 73px "Courier New"', red, 0, 516);
    line('2026', 118, 'bold 126px "Courier New"', red, 0);
    c.restore();
    for (let i = 0; i < 5400; i++) {
      c.fillStyle = 'rgba(232,219,188,' + roll() * .64 + ')';
      c.fillRect(roll() * w, 48 + roll() * 863, 2 + roll() * 6, 1 + roll() * 3);
    }
    c.save();
    c.translate(347, 1030);
    c.rotate(-.103);
    line('Leave it running.', 0, 'bold italic 72px "Segoe Print", cursive', '#173863', 0, 572);
    line('G.', 76, 'bold italic 72px "Segoe Print", cursive', '#173863', 217, 86);
    c.strokeStyle = '#173863';
    c.lineWidth = 3;
    c.beginPath();
    c.moveTo(-215, 40);
    c.quadraticCurveTo(-56, 25, 173, 33);
    c.stroke();
    c.restore();
    c.fillStyle = ink;
    for (let x = 94; x < 616;) {
      const bar = 3 * (1 + Math.floor(roll() * 4));
      c.fillRect(x, 1160, bar, 74);
      x += bar + 3 * (1 + Math.floor(roll() * 3));
    }
    line('GB-991031-2358-G', 1282, 'bold 41px "Courier New"');
    for (let i = 0; i < 22000; i++) {
      c.fillStyle = roll() < .5 ? 'rgba(82,44,22,.08)' : 'rgba(255,247,204,.17)';
      c.fillRect(roll() * w, roll() * h, 1 + roll() * 4, 1 + roll() * 2);
    }
    const crease = c.createLinearGradient(0, 525, 0, 581);
    for (const [t, s] of [[0, '#3e311100'], [.42, '#45291133'], [.49, '#432d1855'], [.54, '#fffde5aa'], [1, '#fffdea00']]) crease.addColorStop(t, s);
    c.fillStyle = crease;
    c.fillRect(0, 525, w, 56);
    for (let i = 0; i < 140; i++) {
      const x = roll() * w, y = roll() * h, r = 1 + 9 * roll() ** 3;
      c.beginPath();
      c.ellipse(x, y, r, r * 1.3, .2, 0, 2 * Math.PI);
      c.fillStyle = 'rgba(93,52,22,.12)';
      c.fill();
      c.beginPath();
      c.arc(x, y, r * .84, 3.45, 4.8);
      c.strokeStyle = 'rgba(255,255,245,.65)';
      c.lineWidth = 1.8;
      c.stroke();
    }
  }

  // Sample the real pane in car space. Its near and far meshes have different
  // curvature. Below the edge continue the last triangle into the wiper gap.
  function glassHeight(geometry) {
    const pos = geometry.attributes.position, index = geometry.index, faces = [];
    const at = i => index ? index.getX(i) : i;
    for (let i = 0; i < (index || pos).count; i += 3) {
      const a = at(i), b = at(i + 1), c = at(i + 2);
      const x = pos.getX(a), z = pos.getZ(a), y = pos.getY(a);
      const u = pos.getX(b) - x, v = pos.getZ(b) - z, s = pos.getX(c) - x, t = pos.getZ(c) - z;
      const det = u * t - v * s;
      if (Math.abs(det) < 1e-8 || Math.max(x, x + u, x + s) < .38 || Math.min(z, z + v, z + t) > -.25 || Math.max(z, z + v, z + t) < -.57) continue;
      faces.push((px, pz) => {
        const dx = px - x, dz = pz - z;
        const m = (dx * t - dz * s) / det, n = (dz * u - dx * v) / det;
        return m < -.0001 || n < -.0001 || m + n > 1.0001 ? null : y + m * (pos.getY(b) - y) + n * (pos.getY(c) - y);
      });
    }
    return (x, z) => {
      for (let step = 0; step < 14; step++) {
        for (const height of faces) {
          const y = height(x - step * .004, z);
          if (y !== null) return y - step * .0025;
        }
      }
      return .86 - .62 * (x - .744);
    };
  }

  function build({ THREE, car, own, texture, light }) {
    const pane = car?.children.find(item => item.material?.name === 'window');
    if (!pane) return;
    const glass = glassHeight(pane.geometry);
    const slip = texture(720, 1400, printSlip);
    const surface = own(new THREE.MeshStandardMaterial({
      map: slip, roughness: .76, emissive: 0xffeaca, emissiveMap: slip, emissiveIntensity: .17, side: THREE.DoubleSide,
    }));
    // Look through the windshield at the unprinted reverse. The current
    // stamp and handwriting show faintly through the same damp paper.
    surface.onBeforeCompile=shader=>{
      shader.fragmentShader=shader.fragmentShader
        .replace('#include <map_fragment>',`
          #include <map_fragment>
          if(!gl_FrontFacing){
            vec2 edge=min(vMapUv,1.-vMapUv);
            float rim=smoothstep(0.,.035,min(edge.x,edge.y));
            float fold=1.-smoothstep(.0,.022,abs(vMapUv.y-.605));
            float stock=fract(52.982*fract(dot(floor(vMapUv*vec2(280.,540.)),vec2(.06711,.00584))));
            vec3 paper=vec3(.73,.59,.39)*(.79+.21*rim-.10*fold+.067*(stock-.5));
            diffuseColor.rgb=mix(paper,diffuseColor.rgb,.135);
          }
        `).replace('#include <emissivemap_fragment>',`
          #include <emissivemap_fragment>
          if(!gl_FrontFacing)totalEmissiveRadiance=diffuseColor.rgb*.115;
        `);
    };
    const shadow = own(new THREE.MeshBasicMaterial({ color: 0x080807, transparent: true, opacity: .53, depthWrite: false }));
    // At the blade the shadow is still a thin contact line. As the
    // corner peels up, widen the projected footprint and soften its edge.
    shadow.onBeforeCompile=shader=>{
      shader.vertexShader='varying vec2 slipUV;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
        #include <begin_vertex>
        slipUV=uv;
      `);
      shader.fragmentShader='varying vec2 slipUV;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
        #include <color_fragment>
        float peel=pow(max((slipUV.y-.85)/.15,0.),2.)*pow(slipUV.x,3.);
        vec2 edge=min(slipUV,1.-slipUV)*vec2(.128,.237);
        float distanceToEdge=min(edge.x,edge.y);
        diffuseColor.a*=smoothstep(0.,.00068+.01*peel,distanceToEdge)*(1.-.53*peel);
      `);
    };
    // The source car already has two blades. The tail of the receipt slips
    // under the driver's blade, with one creased upper corner lifting free.
    for (const shade of [true, false]) {
      const mesh = own(new THREE.PlaneGeometry(1, 1, light ? 10 : 22, light ? 24 : 48));
      const pos = mesh.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        const u = pos.getX(i), v = pos.getY(i) + .5;
        const tooth = v === 1 ? Math.sin(i * 1.7) * .0012 : 0;
        const tuck = light ? (.009 + .007 * u) * (1 - v) : 0;
        const fold = .0015 * Math.exp(-Math.abs(v - .605) * 42);
        const lift = .007 * Math.max(0, (v - .85) / .15) ** 2 * (u + .5) ** 3;
        const x = .759 - .237 * v - .038 * u - tuck + tooth + (shade ? .0025 - 1.4 * lift : 0);
        const z = -.416 - .128 * u + .074 * v + (shade ? .002 - 1.18 * lift : 0);
        const y = glass(x,z) + (shade ? .00035 : .0011 + fold + lift);
        pos.setXYZ(i, x, y, z);
      }
      mesh.computeVertexNormals();
      const sheet = new THREE.Mesh(mesh, shade ? shadow : surface);
      sheet.name = shade ? 'Permit contact shadow' : 'Cedar River parking slip';
      car.add(sheet);
    }
    const issued=slip.image, canvas=document.createElement('canvas');
    canvas.width=issued.width;canvas.height=issued.height;
    const ctx=canvas.getContext('2d');
    // The second impression is on the same piece of paper. Its folds,
    // damp edges and contact shadow stay attached when history changes.
    return (receipt)=>{
      if (!receipt) {slip.image=issued;slip.needsUpdate=true;return;}
      ctx.drawImage(issued,0,0);
      ctx.save();ctx.scale(canvas.width/720,canvas.height/1400);
      ctx.fillStyle='#f0d4a0';ctx.fillRect(42,554,638,514);
      ctx.textAlign='center';ctx.fillStyle='#69321d';ctx.font='bold 37px monospace';
      ctx.fillText('STAFF PICK   /   SIDE B',360,631);
      ctx.fillStyle='#1a2531';ctx.font='900 56px Arial';
      ctx.fillText(receipt.title.toUpperCase(),360,730,598);
      ctx.font='31px monospace';ctx.fillText(receipt.stamp,360,814,582);
      ctx.fillStyle='#973422';ctx.font='italic bold 46px Georgia';
      ctx.fillText('See you tomorrow.',360,983,556);
      ctx.restore();slip.image=canvas;slip.needsUpdate=true;
    };
  }

  window.GosterWindshield = { build };
})();
