/* Two stationary leaves and the sheet in flight. The front of the turning sheet
   holds today's plate, its reverse is the next title page. */
import * as T from './vendor/three.module.js';

const W = 3.27, H = 4.36, columns = 44, rows = 14;
const tau = Math.PI * 2;
const ink = '#3e231e', wine = '#8e3024', gilt = '#a97b41';

function texture(w, h, draw) {
  const paper = document.createElement('canvas');
  paper.width = w;
  paper.height = h;
  draw(paper.getContext('2d'), w, h);
  const map = new T.CanvasTexture(paper);
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 4;
  return map;
}

// Copperplate frontispiece, printed once per edition.
function cameraPrint(c) {
  c.save();
  c.translate(384, 332);
  function circle(x, y, r, color, width = 0) {
    c.beginPath();
    c.arc(x, y, r, 0, tau);
    if (width) {
      c.strokeStyle = color;
      c.lineWidth = width;
      c.stroke();
    } else {
      c.fillStyle = color;
      c.fill();
    }
  }
  c.fillStyle = gilt;
  for (let i = 0; i < 120; i++) {
    c.fillRect(-1, 136, 2, i%5 === 0 ? 34 : i%2 ? 21 : 11);
    c.rotate(tau/120);
  }
  for (const radius of [121, 127, 173, 178]) circle(0, 0, radius, gilt, radius === 127 ? 4 : 2);
  c.fillStyle = wine;
  c.fillRect(-66,-8,112,70);
  c.beginPath();
  c.moveTo(51, 16); c.lineTo(90, -5); c.lineTo(90, 58); c.lineTo(51, 36);
  c.fill();
  for (const x of [-47, 28]) {
    circle(x,-48,35,wine);
    circle(x,-48,30,'#f1dab4',2);
    circle(x,-48,6,'#f1dab4');
    for (let i = 0; i < 6; i++) circle(x+20*Math.sin(i*tau/6),-48+20*Math.cos(i*tau/6),6,'#f1dab4');
  }
  c.strokeStyle = '#f1dab4';
  c.lineWidth = 2;
  c.strokeRect(-59, -1, 98, 56);
  c.fillStyle = '#f1dab4';
  c.font = 'bold italic 33px Georgia, serif';
  c.fillText('gm', -10, 34);
  for (const x of [-1, 0, 1]) {
    c.save();
    c.translate(-10, 66);
    c.rotate(x*.53);
    c.fillStyle = wine;
    c.fillRect(-4, 0, 8, 35);
    c.restore();
  }
  c.restore();
}

function titlePrint({title, year, index}) {
  return texture(768, 1024, c => {
    c.fillStyle = '#f7e9c9';
    c.fillRect(0, 0, 768, 1024);
    c.strokeStyle = gilt;
    c.lineWidth = 2;
    c.strokeRect(32, 32, 704, 960);
    c.strokeRect(39, 39, 690, 946);
    c.textAlign = 'center';
    c.fillStyle = wine;
    c.font = 'bold 24px Georgia, serif';
    c.fillText('G O S T E R    ✦    C I N E M A', 384, 108);
    cameraPrint(c);

    // Fit the name in up to four lines. Canvas constrains even a single long word.
    const words = (title || 'Untitled').split(/\s+/);
    let lines, size;
    for (size = 84; size >= 27; size -= 3) {
      c.font = 'italic ' + size + 'px Georgia, serif';
      lines = [''];
      for (const word of words) {
        const i = lines.length - 1, line = (lines[i] + ' ' + word).trim();
        if (lines[i] && c.measureText(line).width > 594) lines.push(word);
        else lines[i] = line;
      }
      if (lines.length <= 4 && lines.length*size < 228) break;
    }
    if (lines.length > 4) lines.splice(3, lines.length-3, lines.slice(3).join(' '));
    c.fillStyle = ink;
    const step = size * 1.04;
    lines.forEach((line, i) => c.fillText(line, 384, 675 + step * (i-(lines.length-1)/2), 594));
    c.fillStyle = wine;
    c.font = 'bold 36px Georgia, serif';
    c.fillText(String(year || '').split('').join(' '), 384, 841, 274);
    c.fillStyle = gilt;
    for (const x of [149, 487]) c.fillRect(x, 828, 132, 2);
    c.font = 'italic 29px Georgia, serif';
    c.fillText('Plate  ' + ['I','II','III','IV'][index], 384, 939);
  });
}

// All leaves share the same sewn edge and length. Integrating the tangent
// along each row keeps the tip from stretching while a corner leads the turn.
function curl(geometry, turn, lift) {
  const p = geometry.attributes.position;
  const sweep = Math.sin(turn * Math.PI);
  for (let j = 0; j <= rows; j++) {
    const v = j / rows;
    let x = 0, z = lift;
    for (let i = 0; i <= columns; i++) {
      if (i) {
        const s = (i-.5)/columns;
        const slope = .77 * Math.exp(-12*s) - .16*s + .065 * Math.cos(5*s);
        const bend = .44 - .88*s + .3*(v-.5);
        const angle = slope + (Math.PI-2*slope)*turn + sweep*bend;
        x += W / columns * Math.cos(angle);
        z += W / columns * Math.sin(angle);
      }
      p.setXYZ(j*(columns+1)+i, x, (.5-v)*H, z);
    }
  }
  p.needsUpdate = true;
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();
}

function leaf(parent, turn, journal, poster) {
  const geometry = new T.PlaneGeometry(W, H, columns, rows);
  curl(geometry, turn, 0);
  const uniforms = {
    journal: {value: journal}, poster: {value: poster}, shadow: {value: 0},
    crease: {value: 0}, tooth: {value: 0},
  };
  const material = new T.ShaderMaterial({
    side: T.DoubleSide, uniforms,
    vertexShader: `
      varying vec2 page;
      varying vec3 n;
      void main() {
        page = uv;
        n = normalMatrix * normal;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
      }`,
    fragmentShader: `
      varying vec2 page;
      varying vec3 n;
      uniform sampler2D journal, poster;
      uniform float shadow, crease, tooth;
      void main() {
        vec3 paper = vec3(.93,.815,.585);
        if (gl_FrontFacing) {
          vec2 edge = vec2(1.-page.x, page.y) * vec2(.75,1.);
          if (edge.x + edge.y < crease) discard;
          vec2 uv = (page-.5)/vec2(.8,.9)+.5;
          float border = min(min(uv.x,1.-uv.x)*.667,min(uv.y,1.-uv.y));
          float w = max(fwidth(border),.0007);
          float frame = 1.-smoothstep(.0015,.0015+w,abs(border+.013));
          paper = mix(paper,vec3(.39,.204,.07),frame);
          vec3 colour = texture2D(poster,uv).rgb;
          paper = mix(paper, colour*.94 + vec3(.012,.007,.003), smoothstep(-w,w,border));
          paper *= 1.-.35*(1.-smoothstep(.0,.035,abs(edge.x+edge.y-crease)))*tooth;
        } else {
          paper = texture2D(journal,vec2(1.-page.x,page.y)).rgb;
        }
        vec3 normal = normalize(n)*(gl_FrontFacing ? 1. : -1.);
        float diffuse = max(0.,dot(normal,normalize(vec3(-.43,.55,1.))));
        float binding = .33+.67*smoothstep(.0,.087,page.x);
        float contact = exp(-page.x*3.);
        float light = (.58+.52*diffuse) * binding * (1.-shadow*contact);
        light *= .97 + .03*page.y;
        vec2 fibre = floor(page * vec2(584.,858.));
        light *= .982 + .036*fract(52.982*fract(dot(fibre,vec2(.06711,.005838))));
        gl_FragColor = vec4(paper*light,1.);
        #include <colorspace_fragment>
      }`,
  });
  const sheet = new T.Mesh(geometry, material);
  parent.add(sheet);
  return sheet;
}

// A lifted corner has a real underside and a separately selectable tip.
function dogEar(sheet) {
  const length = .56;
  const geo = new T.BufferGeometry();
  const end = new T.BufferAttribute(new Float32Array(12), 3);
  geo.setAttribute('position', end);
  geo.setAttribute('color', new T.Float32BufferAttribute([
    .42,.23,.09, .66,.38,.11, 1.,.96,.75, .95,.76,.4,
  ], 3));
  geo.setIndex([0,2,1, 0,1,3]);
  const flap = new T.Mesh(geo, new T.MeshBasicMaterial({vertexColors:true}));
  // The picker resolves the outermost assigned index. Keep this a sibling.
  sheet.parent.add(flap);
  const {crease, tooth} = sheet.material.uniforms;
  crease.value = length/H;
  tooth.value = 1;
  const p = sheet.geometry.attributes.position;
  const corner = p.count - 1;
  const point = new T.Vector3(), right = new T.Vector3(), up = new T.Vector3(), normal = new T.Vector3();
  return function fold(turn, next) {
    flap.visible = turn < .5;
    if (!flap.visible) return;
    flap.userData.pick = next;
    point.fromBufferAttribute(p, corner);
    right.fromBufferAttribute(p, corner-7).sub(point).normalize().multiplyScalar(length);
    up.fromBufferAttribute(p, corner-columns-1).sub(point).normalize().multiplyScalar(length);
    normal.crossVectors(up, right).normalize();
    point.addScaledVector(normal,.023);
    end.setXYZ(3,point.x,point.y,point.z);
    point.add(up);
    end.setXYZ(0,point.x,point.y,point.z);
    point.sub(up).add(right);
    end.setXYZ(1,point.x,point.y,point.z);
    point.add(up).addScaledVector(normal,.173);
    end.setXYZ(2,point.x,point.y,point.z);
    end.needsUpdate = true;
    geo.computeBoundingSphere();
  };
}

function cover(parent) {
  const edge = new T.Shape();
  const x = W + .17, y = H/2 + .135;
  edge.moveTo(-x+.088,-y);
  edge.lineTo(x-.088,-y);
  edge.quadraticCurveTo(x,-y,x,-y+.088);
  edge.lineTo(x,y-.088);
  edge.quadraticCurveTo(x,y,x-.088,y);
  edge.lineTo(-x+.088,y);
  edge.quadraticCurveTo(-x,y,-x,y-.088);
  edge.lineTo(-x,-y+.088);
  edge.quadraticCurveTo(-x,-y,-x+.088,-y);
  const cloth = new T.MeshPhongMaterial({
    color:0x7b201b, specular:0xbd794a, shininess:24,
    bumpMap:texture(96, 96, (c,w,h) => {
      c.fillStyle='#bba797';
      c.fillRect(0,0,w,h);
      c.fillStyle='#443327';
      for (let i=0;i<w;i+=3) {
        c.fillRect(0,i,w,1);
        c.fillRect(i,0,1,h);
      }
    }), bumpScale:.01,
  });
  cloth.bumpMap.wrapS = cloth.bumpMap.wrapT = T.RepeatWrapping;
  const board = new T.Mesh(new T.ExtrudeGeometry(edge, {
    depth:.082, bevelSegments:3, bevelSize:.036, bevelThickness:.036,
  }), cloth);
  board.position.z = -.53;
  const spine = new T.Mesh(new T.CylinderGeometry(.25,.25,H+.29,36),cloth);
  spine.position.z = -.338;
  parent.add(board,spine);
  // Repeating signatures with gilt edges extend beyond the open paper.
  for (const side of [-1,1]) {
    for (let i=0;i<6;i++) {
      const w = W+.045+i*.016;
      const h = H+.009*i;
      const block = new T.Mesh(new T.BoxGeometry(w,h,.049),
        new T.MeshBasicMaterial({color:[0xd5af75,0xffe4b6,0xac824c,0xf9d38e,0xc19a6b,0xdebf88][i]}));
      block.position.set(side*w/2,0,-.154-.045*i);
      parent.add(block);
    }
  }
  const ribbon = new T.Shape();
  ribbon.moveTo(-.12,0); ribbon.lineTo(.12,0);
  ribbon.lineTo(.064,-.86); ribbon.lineTo(-.052,-.712);
  ribbon.lineTo(-.21,-.83); ribbon.closePath();
  const silk = new T.Mesh(new T.ShapeGeometry(ribbon),
    new T.MeshPhongMaterial({color:0x9f1b16, specular:0xe6a355, side:T.DoubleSide}));
  silk.position.set(-.49,-1.98,-.232);
  parent.add(silk);
}

function shade(scene) {
  const map = texture(768,512,c=>{
    c.fillStyle = '#140801';
    c.shadowColor = '#0d0400';
    c.shadowBlur = 46;
    c.shadowOffsetX = 900;
    c.fillRect(-806,62,580,388);
  });
  const plane = new T.Mesh(new T.PlaneGeometry(10.27,6.83), new T.MeshBasicMaterial({
    map, depthWrite:false, transparent:true, opacity:.8,
  }));
  scene.add(plane);
  return plane;
}

export function createScene({scene, items}) {
  const book = new T.Group();
  cover(book);
  const shadow = shade(scene);
  const key = new T.DirectionalLight(0xffedcd,2.95);
  key.position.set(-2,5,3);
  scene.add(book,key,new T.HemisphereLight(0xfff6e6,0xffaf78,1.9));
  const count = items.length;
  const illustrations = items.map(titlePrint);
  const left = leaf(book,1,illustrations[0],items[0].map);
  const right = leaf(book,0,illustrations[0],items[0].map);
  const page = leaf(book,0,illustrations[0],items[0].map);
  // Register every printed title with the shared scene texture disposer.
  illustrations.forEach((map,i) => { left.material.uniforms['plate'+i] = {value:map}; });
  const topCorner = dogEar(page), lowerCorner = dogEar(right);
  let previous = -1;

  return function pose({aspect,x,y,cursor,active,reduced}) {
    if (reduced) x = y = 0;
    const start = Math.floor(cursor);
    const index = ((start % count) + count) % count;
    const next = (index+1) % count;
    const fraction = cursor - start;
    const elevation = Math.sin(Math.PI*fraction);
    const size = Math.min(1.02,aspect/1.36);
    if (fraction !== previous) {
      curl(page.geometry, fraction, .013);
      previous = fraction;
    }
    left.material.uniforms.journal.value = illustrations[index];
    right.material.uniforms.poster.value = items[next].map;
    page.material.uniforms.poster.value = items[index].map;
    page.material.uniforms.journal.value = illustrations[next];
    right.material.uniforms.shadow.value = .68*(1.-fraction);
    left.material.uniforms.shadow.value = .68*fraction;
    left.userData.pick = (active+count-1) % count;
    right.userData.pick = page.userData.pick = active;
    lowerCorner(0,(active+1)%count);
    topCorner(fraction,(active+1)%count);
    book.scale.setScalar(size);
    book.position.set(.028*x,.18*(1.-elevation),-.19-1.9*elevation);
    book.rotation.set((-.288-.06*y)*(1.-elevation),(.04+.067*x)*(1.-elevation),.028-.012*x);
    shadow.scale.setScalar(size);
    shadow.position.set(.1,-.22,-1.63-elevation);
    shadow.rotation.z = book.rotation.z;
  };
}
