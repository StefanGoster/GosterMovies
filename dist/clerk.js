/* Optional private store figure with joints and face shapes. The PC host
   supplies one GLB: body, head and mouth, a joint list and five JPEGs.
   No third-party loader, URI fetches or executable scene metadata. */
(() => {
  'use strict';

  const limit = 24 * 1024 * 1024;

  function check(valid) {
    if (!valid) throw new Error('The optional store figure is unavailable.');
  }

  function parse(bytes) {
    const header = new DataView(bytes);
    const u32 = (at) => header.getUint32(at, true);
    check(bytes.byteLength >= 28 && bytes.byteLength <= limit);
    check(u32(0) === 0x46546c67 && u32(4) === 2 && u32(8) === bytes.byteLength);
    const size = u32(12);
    const offset = size + 28;
    check(size <= 32768 && offset <= bytes.byteLength && u32(16) === 0x4e4f534a);
    check(u32(offset - 4) === 0x004e4942 && u32(offset - 8) === bytes.byteLength - offset);
    const doc = JSON.parse(new TextDecoder().decode(new Uint8Array(bytes, 20, size)));
    check(doc.asset.version === '2.0' && doc.buffers.length === 1 && !doc.buffers[0].uri);

    function view(id) {
      const item = doc.bufferViews[id];
      const start = item.byteOffset ?? 0;
      const length = item.byteLength;
      check(item.buffer === 0 && !item.byteStride);
      check(Number.isSafeInteger(start) && start >= 0 && Number.isSafeInteger(length) && length > 0);
      check(offset + start + length <= bytes.byteLength);
      return new Uint8Array(bytes, offset + start, length);
    }

    const kinds = { 5121: Uint8Array, 5122: Int16Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array };
    function array(id, width, ...allowed) {
      const accessor = doc.accessors[id];
      check(!accessor.byteOffset && !accessor.sparse && allowed.includes(accessor.componentType));
      check(accessor.type === (width === 1 ? 'SCALAR' : 'VEC' + width));
      const Type = kinds[accessor.componentType], data = view(accessor.bufferView), count = accessor.count * width;
      check(count * Type.BYTES_PER_ELEMENT === data.byteLength);
      return new Type(bytes, data.byteOffset, count);
    }

    const joints = doc.extras.joints;
    check(Array.isArray(joints) && joints.length > 1 && joints.length <= 96);
    joints.forEach((joint, i) => check(/^[a-zA-Z0-9]{1,24}$/.test(joint.name) && joint.at.length === 3 && joint.at.every(Number.isFinite) &&
      Number.isInteger(joint.parent) && joint.parent < i && (i === 0) === (joint.parent < 0)));
    check(doc.meshes.length === 3);
    const parts = doc.meshes.map((mesh) => {
      check(mesh.primitives.length === 1);
      const { attributes: a, indices, targets = [], extras } = mesh.primitives[0];
      const part = {
        position: array(a.POSITION, 3, 5126), normal: array(a.NORMAL, 3, 5122), uv: a.TEXCOORD_0 === undefined ? null : array(a.TEXCOORD_0, 2, 5126),
        more: [['color', a.COLOR_0], ['eyeAt', a._EYE], ['eyeLids', a._LIDS]].filter(([, id]) => id !== undefined).map(([name, id]) => [name, array(id, 3, 5126)]),
        joints: array(a.JOINTS_0, 4, 5121), weights: array(a.WEIGHTS_0, 4, 5121), index: array(indices, 1, 5123, 5125),
      };
      const count = part.position.length / 3;
      // A shape lists the vertices that move. They come first.
      part.shapes = targets.map((target, i) => {
        const steps = array(target.POSITION, 3, 5122), scale = extras.scale[i] / 32767, position = new Float32Array(count * 3);
        check(steps.length <= position.length && scale > 0 && scale < 0.1);
        for (let k = 0; k < steps.length; k++) position[k] = steps[k] * scale;
        return { name: String(extras.targetNames[i]), position };
      });
      check(part.normal.length === count * 3 && (!part.uv || part.uv.length === count * 2) && part.more.every(([, data]) => data.length === count * 3) && part.joints.length === count * 4 && part.weights.length === count * 4);
      check(part.index.length % 3 === 0 && part.index.every((i) => i < count) && part.joints.every((i) => i < joints.length));
      check(part.shapes.length <= 24);
      return part;
    });
    check(doc.images.length === 5 && doc.images.every((image) => !image.uri && image.mimeType === 'image/jpeg'));
    const blobs = doc.images.map((image) => new Blob([view(image.bufferView)], { type: 'image/jpeg' }));
    return { joints, parts, blobs };
  }

  async function decode(blob) {
    try {
      return await createImageBitmap(blob, { colorSpaceConversion: 'none' });
    } catch {
      // WebKit versions without ImageBitmap options can still decode the
      // embedded JPEG. Use a data URL to stay within the host's image policy.
      const reader = new FileReader();
      const image = new Image();
      image.src = await new Promise((resolve, reject) => {
        reader.onload = () => resolve(reader.result);
        reader.onerror = () => reject(reader.error);
        reader.readAsDataURL(blob);
      });
      await image.decode();
      return image;
    }
  }

  // His pictures are made for a computer. A phone draws them black when they do
  // not fit its memory, so there each one is reduced as soon as it is decoded.
  function reduced(image, most) {
    const scale = most / Math.max(image.width, image.height);
    if (scale >= 1) return image;
    const small = document.createElement('canvas');
    small.width = Math.round(image.width * scale); small.height = Math.round(image.height * scale);
    const context = small.getContext('2d');
    context.imageSmoothingQuality = 'high';
    context.drawImage(image, 0, 0, small.width, small.height);
    image.close?.();
    return small;
  }

  // Cedar River, 1999. An original hand-lettered shop mark based on the
  // white/red split and shutter of the GOSTLUM Trace signature. The paths
  // stay local so an installed copy never needs a web font or an image URL.
  function staffScreen() {
    const sheet = document.createElement('canvas');
    sheet.width = sheet.height = 1024;
    const c = sheet.getContext('2d');
    const chalk='#f3ecdf', red='#ee332f';
    function orbit(x,y,r){
      c.save();c.translate(x,y);c.scale(r/253,r/253);
      c.fillStyle=chalk;
      // Five asymmetrical folds traced from the local Orbit screen.
      c.fill(new Path2D('M-54 -248 L51 -218 Q-156 -66 -171 -2 Q-153 31 18 82 L-39 142 Q-165 88 -225 43 L-237 -41 Q-240 -85 -54 -248Z'+
        'M72 -212 L204 -158 L234 -47 L75 -122 Q51 -156 15 -167Z'+
        'M-9 -149 Q176 -69 240 -20 L255 76 L87 202 Q166 87 160 31 Q96 -40 -72 -83Z'+
        'M93 -5 L144 40 Q135 129 15 247 L-96 207 Q65 91 93 -5Z'+
        'M-216 64 L-57 151 L-117 196 L-204 160Z'));
      c.fillStyle=red;c.beginPath();c.arc(0,0,47,0,Math.PI*2);c.fill();
      c.restore();
    }
    function brush(path,size,ink){
      c.lineWidth=size;c.strokeStyle=ink;
      c.lineCap='round';c.lineJoin='round';c.stroke(new Path2D(path));
    }
    function gost(){
      brush('M107 62 Q123 32 95 44 Q44 71 18 121 Q5 146 35 135 L91 123 L102 137 L93 92 L62 106',17, chalk);
      orbit(158,95,48);
      brush('M254 68 Q213 48 212 68 Q210 78 243 91 Q276 104 260 115 Q234 108 202 136 M255 28 L289 139 M214 41 Q249 55 304 34',15, chalk);
    }
    c.save();
    c.translate(16,38);c.transform(1.095,-.065,.045,1.41,0,35);
    gost();
    // B U S T E R S. A single, rising baseline with a sweeping return.
    brush('M320 42 L306 136 M302 64 Q373 21 373 56 Q373 72 337 87 Q393 81 363 111 Q342 130 307 136'+
      ' M403 54 Q370 175 418 123 L458 53 L438 136',16,red);
    brush('M536 57 Q492 33 472 61 Q467 70 499 88 Q552 112 497 121 L452 139 M577 32 L554 136 M518 46 Q568 56 628 30'+
      ' M681 43 L615 59 L595 133 L660 112 M600 96 L651 80',16,red);
    brush('M704 56 L680 135 M684 67 Q765 22 764 57 Q763 78 707 96 L779 147'+
      ' M854 48 Q802 28 781 57 Q774 70 817 83 Q866 105 820 119 L777 135',17,red);
    c.fillStyle=red;
    c.fill(new Path2D('M102 187 Q353 142 852 149 L880 163 Q578 148 121 194 Q64 201 102 187'));
    c.restore();
    c.fillStyle=chalk;c.font='bold 26px monospace';c.textAlign='center';
    c.fillText('G O S T L U M    /    C E D A R   R I V E R    9 9',512,390);
    // Small upper sleeve patch and the maker’s signature for the pocket.
    // The original oversized shutter on the back is left unobstructed.
    orbit(117,571,91);
    c.save();c.translate(300,861);c.scale(.89,.89);
    gost();
    brush('M328 35 L302 135 L351 112 M355 77 Q384 179 393 105 L386 62 M415 127 L409 65 L450 128 L438 22 Q437 96 485 113',15,red);
    c.restore();
    let seed=1999;
    const random=()=>(seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296;
    c.globalCompositeOperation='destination-out';
    for(let i=0;i<6150;i++){
      c.globalAlpha=.15+.48*random();
      c.fillRect(random()*1024,random()*1024,1+random()**5*7,.5+random()*1.53);
    }
    return sheet;
  }

  function uniform(material, screen) {
    material.onBeforeCompile = shader => {
      shader.uniforms.staffInk = { value: screen };
      // Bind-space coordinates make the print follow each weighted vertex.
      // The existing normal map continues through the ink and folds.
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vJersey;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvJersey = position;');
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform sampler2D staffInk; varying vec3 vJersey;')
        .replace('#include <map_fragment>', `#include <map_fragment>
        {
          vec3 p = vJersey;
          bool pocket = vMapUv.x > .345 && vMapUv.x < .495 && vMapUv.y > .856;
          bool hood = vMapUv.x < .341 && vMapUv.y > .856;
          bool jersey = vMapUv.y < .5 || pocket || hood;
          if (jersey && p.y > .895 && max(abs(p.x), abs(p.z)) < .55) {
            // Borrow adjacent unprinted jersey over the original, smaller
            // chest mark. The base atlas and its other looks stay intact.
            vec2 old = abs(vMapUv - vec2(.1604, .1116));
            if (p.z > .04 && old.x < .034 && old.y < .014) {
              float keep = smoothstep(.0, .005, min(.034 - old.x, .014 - old.y));
              diffuseColor.rgb = mix(diffuseColor.rgb, texture2D(map, vMapUv + vec2(0., .024)).rgb, keep);
            }
            // Washed graphite with the original weave, cuff ribbing and
            // contrasting topstitch. Keep the native Orbit and undershirt.
            vec3 base = diffuseColor.rgb;
            float yarn = dot(base,vec3(.24,.61,.15));
            float dye = (1.0-smoothstep(.062,.18,yarn))*(1.0-smoothstep(.009,.025,base.r-base.g));
            diffuseColor.rgb = mix(base,vec3(.57,.83,1.21)*yarn,dye);
            float fibre = clamp(.65 + yarn*12.,.72,1.05);
            vec2 stamp = vec2(.5 + p.x / .367, (1.408 - p.y) / .397);
            if (p.z > .049 && vMapUv.x < .31 && stamp.x >= 0.0 && stamp.x <= 1.0 && stamp.y >= 0.0 && stamp.y < .42) {
              vec4 ink = texture2D(staffInk, stamp);
              diffuseColor.rgb = mix(diffuseColor.rgb, ink.rgb * fibre, ink.a);
            }
            if (pocket && abs(p.x) < .055 && p.y > 1.124 && p.y < 1.16) {
              vec2 tag=vec2(.50+p.x*4.44,.914+(1.142-p.y)*4.38);
              vec4 ink=texture2D(staffInk,tag);
              diffuseColor.rgb=mix(diffuseColor.rgb,ink.rgb*fibre,ink.a);
            }
            if (vMapUv.x > .649 && p.x > .20) {
              vec2 arm = vec2(abs(p.x) - .183, 1.445 - p.y);
              float along = dot(arm, vec2(.49, .87));
              float across = dot(arm, vec2(.87, -.49));
              if (p.z > .014 && abs(across) < .042 && along > .103 && along < .187) {
                vec4 mark = texture2D(staffInk, vec2(.114 + across * 2.36, .558 + (along - .145) * 2.36));
                diffuseColor.rgb = mix(diffuseColor.rgb, mark.rgb * fibre, mark.a);
              }
            }
          }
        }`);
    };
    material.customProgramCacheKey = () => 'GOSTBUSTERS Trace 99';
  }

  function fitHoodie(T,body,used){
    const source=body.geometry;
    if(!source.index||!source.attributes.uv||source.attributes.position.count<1000)return;
    // All townspeople reuse the clean base mesh. Only Gost gets this
    // weighted outer shell. Never deform a texture island independently
    // at its seam or touch the bones, the hands or the face shapes.
    const g=source.clone(),p=g.attributes.position,uv=g.attributes.uv;
    const ramp=(x,a,b)=>T.MathUtils.smoothstep(x,a,b);
    for(let i=0;i<p.count;i++){
      const x=p.getX(i),y=p.getY(i),z=p.getZ(i),u=uv.getX(i),v=uv.getY(i);
      if(!(v<.5||v>.856&&u<.495)||y<.89||y>1.58)continue;
      const sleeve=ramp(Math.abs(x),.175,.28);
      // Boxier hem with a gathered fall into the rib knit. Follow the
      // original elbow bend, tightening again before the hand chart.
      const drop=(1-sleeve)*(1-ramp(y,1.054,1.318));
      const fold=.004*Math.sin(x*64+z*8+y*9)*ramp(y,.922,1.02);
      const bulk=sleeve*ramp(y,1.077,1.185)*(1-ramp(y,1.32,1.478));
      const crook=Math.sin(y*93+z*27+Math.abs(x)*11)*.0036;
      p.setXYZ(i,x*(1+.046*drop)+Math.sign(x)*bulk*(.006+crook),y-.011*drop,
        z+drop*(.024*z+fold)+bulk*(z*.107+crook));
    }
    body.userData.originalFit=source;
    body.geometry=g;used.push(g);
    // Project the little cross from the Kazan story onto the actual chest
    // triangles. Each thread inherits the interpolated joint weights of the
    // fleece below it, even while Gost gestures or turns to the shelves.
    const mesh=g.index.array,triangles=[];
    for(let i=0;i<mesh.length;i+=3){
      const a=mesh[i],b=mesh[i+1],c=mesh[i+2];
      if(p.getZ(a)<.02||uv.getX(a)>.31||uv.getY(a)>.31)continue;
      if(Math.max(p.getY(a),p.getY(b),p.getY(c))<1.396||Math.min(p.getY(a),p.getY(b),p.getY(c))>1.443)continue;
      triangles.push([a,b,c]);
    }
    function clothAt(x,y){
      let best=null;
      for(const [a,b,c] of triangles){
        const ax=p.getX(a),ay=p.getY(a),bx=p.getX(b)-ax,by=p.getY(b)-ay;
        const cx=p.getX(c)-ax,cy=p.getY(c)-ay,den=bx*cy-by*cx;
        if(Math.abs(den)<1e-10)continue;
        const s=((x-ax)*cy-(y-ay)*cx)/den,t=((y-ay)*bx-(x-ax)*by)/den;
        if(s<0||t<0||s+t>1)continue;
        const z=(1-s-t)*p.getZ(a)+s*p.getZ(b)+t*p.getZ(c);
        if(best&&best.z>=z)continue;
        const weights=new Map();
        for(const [j,f] of [[a,1-s-t],[b,s],[c,t]])for(let k=0;k<4;k++){
          const bone=g.attributes.skinIndex.getComponent(j,k);
          const w=f*g.attributes.skinWeight.getComponent(j,k);
          weights.set(bone,w+(weights.get(bone)||0));
        }
        best={z,weights:[...weights].sort((a,b)=>b[1]-a[1]).slice(0,4)};
      }
      return best;
    }
    const vertices=[],indices=[],joints=[],weights=[];
    for(const direction of [-1,1])for(let strand=-1;strand<=1;strand++){
      for(let j=0;j<=12;j++){
        const d=(j-6)*.00162;
        const x=.119+d,y=1.417+direction*d+.00097*strand;
        const sample=clothAt(x,y);
        if(!sample)return;
        const sum=sample.weights.reduce((n,[,w])=>n+w,0);
        const start=vertices.length/3;
        for(let k=0;k<6;k++){
          const a=k*Math.PI/3,offset=.00039*Math.sin(a);
          vertices.push(x-direction*offset,y+offset,sample.z+.0007+
            (direction===1?.0007:0)+.00051*Math.cos(a)+.00029*Math.sin(j*.8));
          for(let n=0;n<4;n++){
            const [id,w]=sample.weights[n]||[0,0];joints.push(id);weights.push(w/sum);
          }
          const next=start+(k+1)%6,i=start+k;
          if(j)indices.push(i-6,i,next,next,next-6,i-6);
        }
      }
    }
    const stitch=new T.BufferGeometry();
    stitch.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
    stitch.setAttribute('skinIndex',new T.Uint16BufferAttribute(joints,4));
    stitch.setAttribute('skinWeight',new T.Float32BufferAttribute(weights,4));
    stitch.setIndex(indices);stitch.computeVertexNormals();
    const thread=new T.MeshStandardMaterial({color:'#ca2329',roughness:.74,side:T.DoubleSide});
    const embroidery=new T.SkinnedMesh(stitch,thread);
    embroidery.name='Kazan • red stitch';embroidery.frustumCulled=false;
    embroidery.bind(body.skeleton,new T.Matrix4());body.add(embroidery);
    used.push(stitch,thread);
  }

  // The film's eyes are drawn on the face: lids, whites and iris follow the
  // blink and gaze controls. This is the same drawing for the room.
  function drawEyes(material, iris) {
    const eyes = { blink: { value: 0 }, gaze: { value: [0, 0] }, iris: { value: iris } };
    material.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, { eyeBlink: eyes.blink, eyeGaze: eyes.gaze, eyeIris: eyes.iris });
      shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 eyeAt, eyeLids;\nvarying vec3 vEyeAt, vEyeLids;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvEyeAt = eyeAt; vEyeLids = eyeLids;');
      shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>
        uniform float eyeBlink; uniform vec2 eyeGaze; uniform sampler2D eyeIris;
        varying vec3 vEyeAt, vEyeLids; float eyeWet;`)
        .replace('#include <map_fragment>', `#include <map_fragment>
        {
          float open = vEyeLids.x - vEyeLids.y, follow = open * max(-eyeGaze.y, 0.0) * (1.0 - eyeBlink);
          float under = vEyeLids.x - (open * 0.79 * eyeBlink + follow * 0.3) - vEyeAt.y;
          float over = vEyeAt.y - (vEyeLids.y + open * 0.21 * eyeBlink - follow * 0.1);
          float seen = clamp(under * 4.0, 0.0, 1.0) * clamp(over * 4.0, 0.0, 1.0);
          float edge = max(vEyeAt.y - vEyeLids.x, vEyeLids.y - vEyeAt.y);
          float here = vEyeLids.z * clamp((1.48 + eyeBlink * 1.8 - edge) * 0.92, 0.0, 1.0);
          vec3 lid = mix(vec3(0.32, 0.147, 0.087), vec3(0.274, 0.117, 0.075), clamp((vEyeAt.y + 4.0) * 0.11, 0.0, 1.0));
          lid = mix(lid, vec3(0.027, 0.009, 0.006), clamp((0.67 - abs(under + 0.16)) * 1.95, 0.0, 1.0));
          vec2 spot = vec2(0.5) + vec2(vEyeAt.x - eyeGaze.x * 4.4, vEyeAt.y - 1.42 - eyeGaze.y * 2.4) * 0.0192;
          vec3 ball = texture2D(eyeIris, vec2(spot.x, 1.0 - spot.y)).rgb * mix(vec3(1.0), mix(vec3(0.27, 0.22, 0.22), vec3(0.97, 0.96, 0.97), clamp(under * 0.27, 0.0, 1.0)), 0.74);
          diffuseColor.rgb = mix(diffuseColor.rgb, mix(lid, ball, seen), here);
          eyeWet = here * seen;
        }`)
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.15, eyeWet);')
        .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = normalize(mix(normal, nonPerturbedNormal, eyeWet));');
    };
    material.customProgramCacheKey = () => 'store figure eyes';
    return eyes;
  }

  async function load(THREE) {
    if (!window.gmApi || (location.protocol !== 'https:' && location.hostname !== '127.0.0.1')) return null;
    const response = await fetch('/clerk.glb', {
      mode: 'same-origin',
      credentials: 'same-origin',
      redirect: 'error',
      cache: 'no-store',
      signal: AbortSignal.timeout(30000),
    });
    check(response.ok && Number(response.headers.get('Content-Length')) <= limit);
    const data = parse(await response.arrayBuffer());
    const used = [];
    const dispose = () => { for (const item of used.splice(0)) { item.dispose?.(); item.close?.(); } };
    try {
      const images = [];
      if (window.matchMedia('(pointer: coarse)').matches) for (const [i, blob] of data.blobs.entries()) images.push(reduced(await decode(blob), i % 2 ? 512 : 1024));
      else images.push(...await Promise.all(data.blobs.map(decode)));
      used.push(...images);
      check(images.every((image) => image.width <= 4096 && image.height <= 4096));
      const map = (image, space) => {
        const texture = new THREE.Texture(image);
        texture.flipY = false;
        texture.colorSpace = space;
        texture.anisotropy = 4;
        texture.needsUpdate = true;
        used.push(texture);
        return texture;
      };
      const [cloth, weave, skin, pores, iris] = images.map((image, i) => map(image, i % 2 ? THREE.NoColorSpace : THREE.SRGBColorSpace));
      const bones = data.joints.map((joint) => {
        const bone = new THREE.Bone(), from = data.joints[joint.parent]?.at || [0, 0, 0];
        bone.name = joint.name;
        bone.position.set(...joint.at.map((value, i) => value - from[i]));
        return bone;
      });
      data.joints.forEach((joint, i) => { if (i) bones[joint.parent].add(bones[i]); });
      const group = new THREE.Group();
      group.add(bones[0]);
      group.updateMatrixWorld(true);
      const skeleton = new THREE.Skeleton(bones);
      used.push(skeleton);
      const materials = [
        new THREE.MeshStandardMaterial({ map: cloth, normalMap: weave, roughness: 0.9 }),
        new THREE.MeshStandardMaterial({ map: skin, color: new THREE.Color(1, 1.07, 1.2), normalMap: pores, normalScale: new THREE.Vector2(1, -1), roughness: 0.56 }),
        new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.3 }),
      ];
      uniform(materials[0], map(staffScreen(), THREE.SRGBColorSpace));
      const eyes = drawEyes(materials[1], iris);
      const [body, head, mouth] = data.parts.map((part, i) => {
        const geometry = new THREE.BufferGeometry();
        geometry.setAttribute('position', new THREE.BufferAttribute(part.position, 3));
        geometry.setAttribute('normal', new THREE.BufferAttribute(part.normal, 3, true));
        if (part.uv) geometry.setAttribute('uv', new THREE.BufferAttribute(part.uv, 2));
        for (const [name, values] of part.more) geometry.setAttribute(name, new THREE.BufferAttribute(values, 3));
        geometry.setAttribute('skinIndex', new THREE.BufferAttribute(part.joints, 4));
        geometry.setAttribute('skinWeight', new THREE.BufferAttribute(part.weights, 4, true));
        geometry.setIndex(new THREE.BufferAttribute(part.index, 1));
        if (part.shapes.length) {
          geometry.morphTargetsRelative = true;
          geometry.morphAttributes.position = part.shapes.map((shape) => Object.assign(new THREE.BufferAttribute(shape.position, 3), { name: shape.name }));
        }
        const material = materials[i];
        used.push(geometry, material);
        const mesh = new THREE.SkinnedMesh(geometry, material);
        mesh.bind(skeleton, new THREE.Matrix4());
        mesh.castShadow = mesh.receiveShadow = i < 2;
        mesh.frustumCulled = false;
        group.add(mesh);
        return mesh;
      });
      fitHoodie(THREE,body,used);
      group.userData = { dispose, body, head, mouth, eyes, bones: Object.fromEntries(bones.map((bone) => [bone.name, bone])) };
      return group;
    } catch (error) {
      dispose();
      throw error;
    }
  }

  window.gmClerk = { load };
})();
