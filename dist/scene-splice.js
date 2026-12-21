// A continuous strip of developed stock. Every layer follows the same bend,
// including the real transparent perforations cut through the rebate.
import * as T from './vendor/three.module.js';

function stock(index) {
  const c = document.createElement('canvas');
  c.width = 1024; c.height = 684;
  const ctx = c.getContext('2d');
  ctx.scale(c.width / 1536, c.height / 1024);
  const fill = ctx.createLinearGradient(0,0,0,1024);
  for (const [at,col] of [[0,'#6a3522'],[.006,'#301813'],[.14,'#100a0a'],[.9,'#180c0e'],[1,'#5f2a19']]) fill.addColorStop(at,col);
  ctx.fillStyle = fill;
  ctx.fillRect(0,0,1536,1024);
  const serial = String(index + 1).padStart(2,'0');
  ctx.fillStyle = '#ffb67b';
  ctx.font = 'bold 22px monospace';
  for (const row of [0,1]) {
    ctx.save();
    if (row) { ctx.translate(1536,1024); ctx.rotate(Math.PI); }
    ctx.fillText('GOSTER   •   35 MM     5219', 76, 109);
    ctx.fillText('▶  ' + serial + ' A', 717, 109);
    ctx.fillText('EXR    500 T', 1260, 109);
    for (let i = 0; i < 16; i++) {
      ctx.beginPath(); ctx.roundRect(i*96 + 17,14,62,61,10);
      ctx.globalCompositeOperation = 'destination-out'; ctx.fill();
      ctx.globalCompositeOperation = 'source-over';
      ctx.strokeStyle = '#ffa56070'; ctx.lineWidth = 2; ctx.stroke();
    }
    ctx.restore();
  }
  const map = new T.CanvasTexture(c);
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 4;
  return new T.MeshBasicMaterial({map, alphaTest:.45, side:T.DoubleSide});
}

function frame(item) {
  // Use the film's own wide still where possible. The centre portion of the
  // local print is available even when cross-origin or offline art fails.
  const material = new T.MeshBasicMaterial({map:item.map});
  const image = new Image();
  const url = window.GOSTER_DISCOVERY_DATA?.[item.id]?.backdrop;
  if (url && /^https:\/\//.test(url) && !window.GosterOffline?.active()) {
    image.crossOrigin = 'anonymous';
    image.referrerPolicy = 'no-referrer';
    const cancel = () => { image.onload = image.onerror = null; };
    image.onerror = cancel;
    image.onload = () => {
      // Crop to the gate before upload. A full-width production still can
      // otherwise take several times the memory of all four poster textures.
      const print = document.createElement('canvas');
      const width = Math.min(image.naturalWidth, image.naturalHeight * 1.88);
      const height = width / 1.88;
      print.width = Math.min(1280, Math.round(width));
      print.height = Math.round(print.width / 1.88);
      print.getContext('2d').drawImage(image, (image.naturalWidth-width)/2, (image.naturalHeight-height)/2,
        width, height, 0, 0, print.width, print.height);
      const map = new T.CanvasTexture(print);
      map.colorSpace = T.SRGBColorSpace;
      map.anisotropy = 4;
      material.map = map;
      material.removeEventListener('dispose', cancel);
      cancel();
      item.redraw();
    };
    image.src = url;
    material.addEventListener('dispose', cancel);
  }
  return material;
}

export function createScene({scene, camera, items}) {
  const reels = items.map(item => ({film:stock(item.index), still:frame(item)}));
  const strip = new T.Group();
  scene.add(strip);
  // Duplicate end frames reuse their neighbours' textures as they wrap.
  const sections = Array.from({length:7}, () => {
    const layers = [reels[0].film, reels[0].still].map(material => {
      const geometry = new T.PlaneGeometry(1, 1, 48, 1);
      const mesh = new T.Mesh(geometry, material);
      mesh.frustumCulled = false;
      strip.add(mesh);
      return mesh;
    });
    return layers;
  });
  let last = 0;
  return ({aspect,x,y,cursor,active,hover,reduced}) => {
    const width = Math.min(7.85, 4.5 * aspect);
    const height = width / 1.5;
    const travel = reduced ? 0 : Math.min(.48, Math.abs(cursor-last)*2.25);
    last = cursor;
    camera.position.x = x * .24;
    camera.position.y = y * .18;
    camera.lookAt(0,0,0);
    strip.rotation.z = -.042 + .035*x;
    for (const [k,layers] of sections.entries()) {
      const slot = Math.round(cursor)+k-3;
      const i = ((slot % items.length) + items.length) % items.length;
      const d = slot-cursor;
      const distance = Math.abs(d - Math.round(d/items.length)*items.length);
      const bright = .5 + .5*Math.max(0,1-distance) + (hover === i && i !== active ? .26 : 0);
      const reel = reels[i];
      reel.still.color.setScalar(bright * bright);
      for (const [face,mesh] of layers.entries()) {
        mesh.material = face ? reel.still : reel.film;
        mesh.userData.pick = i;
        const {position,uv} = mesh.geometry.attributes;
        const fallback = face && reel.still.map === items[i].map;
        for (let j=0; j<position.count; j++) {
          const u = uv.getX(j);
          const v = j<49 ? 1 : 0;
          const t = d + (u-.5)*(face ? .953 : 1.001);
          const bend = t*1.69 + x*.36;
          const z = (Math.cos(bend)-1)*(1.32 + travel) - .17*t*t;
          const lift = Math.sin(t*1.8 + x*.5)*(.32+.27*y) + Math.cos(t*3.2)*travel*.38;
          position.setXYZ(j, t*width, (v-.5)*height*(face ? .752 : 1)+lift,z + .023*face);
          if (face) uv.setY(j, fallback ? .51 + (v-.5)*.35 : v);
        }
        position.needsUpdate = true;
        if (face) uv.needsUpdate = true;
        mesh.geometry.computeBoundingSphere();
      }
    }
  };
}
