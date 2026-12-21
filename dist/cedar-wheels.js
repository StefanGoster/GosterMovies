// Wheels in both local Volvo 240 meshes share a material with trim.
// Keep its original tyre, rim, hub, UVs and tread as a single moving piece.
(() => {
  'use strict';

  // Metres in the GLB. The hubs are concentric at this height even where
  // simplification has moved individual tread vertices a few millimetres.
  const radius = .31522, front = 1.43372, rear = -1.18324;
  const wheelbase = front - rear;
  const axles = [
    [front, -.68098, 438, 1845], [front, .67678, 438, 1825],
    [rear, -.68098, 427, 1796], [rear, .67678, 432, 1759],
  ];

  function fit({ THREE, model, own }) {
    const trim = model?.children.find(node => node.isMesh && node.material.name === 'parts');
    const source = trim?.geometry;
    const position = source?.attributes.position, faces = source?.index?.array;
    // A different model should keep its wheels, even if it cannot animate.
    const near = position?.count === 13601 && faces?.length === 14854 * 3;
    if (!near && (position?.count !== 3321 || faces?.length !== 3234 * 3)) return () => {};
    const pieces = axles.map(() => []), fixed = [];
    const belongs = new Int8Array(position.count).fill(-1);
    for (let i = 0; i < position.count; i++) {
      const x = position.getX(i), y = position.getY(i), z = position.getZ(i);
      if (Math.abs(z) < .56 || Math.abs(z) > .8) continue;
      const wheel = (x > 0 ? 0 : 2) + (z > 0 ? 1 : 0);
      if (Math.hypot(x - axles[wheel][0], y - radius) < .323) belongs[i] = wheel;
    }
    for (let i = 0; i < faces.length; i += 3) {
      const a = faces[i], b = faces[i + 1], c = faces[i + 2], which = belongs[a];
      if (which !== belongs[b] || which !== belongs[c]) return () => {};
      (pieces[which] || fixed).push(a, b, c);
    }
    if (pieces.some((indices, i) => indices.length !== axles[i][near ? 3 : 2] * 3)) return () => {};

    // Only the index buffers are new. The moving clone can reuse the immutable
    // vertex attributes without moving any vertices on parked or mirrored cars.
    function subset(indices) {
      const geometry = own(new THREE.BufferGeometry());
      for (const [name, attribute] of Object.entries(source.attributes)) geometry.setAttribute(name, attribute);
      geometry.setIndex(indices);
      return geometry;
    }
    trim.geometry = subset(fixed);
    // The GLB is open on the inboard faces. Turning exposes the tread and
    // space behind the stamped hub. Back the existing rubber from inside.
    const core = own(new THREE.CylinderGeometry(.306, .306, .152, near ? 40 : 20));
    const rubber = own(new THREE.MeshStandardMaterial({ color: '#141517', roughness: .94 }));
    const wheels = axles.map(([x, z], i) => {
      const pivot = new THREE.Group();
      pivot.name = 'VolvoWheel' + i;
      pivot.position.set(x, radius, z);
      const tyre = new THREE.Mesh(subset(pieces[i]), trim.material);
      tyre.position.copy(pivot.position).negate();
      tyre.castShadow = trim.castShadow;
      tyre.receiveShadow = trim.receiveShadow;
      const fill = new THREE.Mesh(core, rubber);
      fill.rotation.x = Math.PI / 2;
      pivot.add(tyre, fill);
      model.add(pivot);
      return { pivot, z, front: x === front, length: 0 };
    });
    // The static display cars have a dark underbody behind their open arches.
    // The front tyres sweep inwards by .19 m at the inner steering lock.
    // Leave the moving tread room through full pitch and both steering stops.
    const liner=own(new THREE.BoxGeometry(.89,.53,.814));
    const hollow=own(new THREE.MeshBasicMaterial({color:'#070809'}));
    // Rear liners are paired returns at the wheel arches, with a lower
    // crossmember under the seat pan in the fitted cabin.
    const well=new THREE.Mesh(liner,hollow);
    well.position.set(front,.516,0);
    model.add(well);

    // The route measures distance at the rear axle centre. Integrate the
    // different inner and outer paths and steer each front wheel tangent to
    // its own turning circle. Reversing naturally unwinds the roll.
    let previous, mirror;
    const driver=window.GosterMotors?.fitDriver(model);
    const tilt=new THREE.Quaternion(),axis=new THREE.Vector3(0,0,1);
    const helm=model.getObjectByName('Wagon steering wheel');
    let reflectionBody,reflectedHelm;
    model.name='Suspended wagon';
    function update(distance, steer = 0, route = 0, live = false, pitch = 0, car) {
      model.rotation.z=pitch;
      if(reflectionBody)reflectionBody.rotation.z=pitch;
      if(car)car.pitch=pitch;
      driver?.(route,mirror,live,car);
      if(helm){
        helm.rotation.z=window.GosterCabin.steering(steer).angle;
        if(reflectedHelm)reflectedHelm.rotation.z=helm.rotation.z;
      }
      const delta = distance - (previous ?? 0);
      const tangent = Math.tan(Math.max(-.55, Math.min(.55, steer)));
      for (const wheel of wheels) {
        const side = 1 + wheel.z * tangent / wheelbase;
        wheel.length += delta * (wheel.front ? Math.hypot(side, tangent) : side);
        const yaw = wheel.front ? Math.atan2(tangent, side) : 0;
        const [x,z]=axles[wheels.indexOf(wheel)];
        const c=Math.cos(pitch),s=Math.sin(pitch);
        wheel.pivot.position.set(x*c+radius*s,radius*c-x*s,z);
        wheel.pivot.rotation.set(0, yaw, -wheel.length / radius, 'YXZ');
        wheel.pivot.quaternion.premultiply(tilt.setFromAxisAngle(axis,-pitch));
        wheel.mirror?.position.copy(wheel.pivot.position);
        wheel.mirror?.quaternion.copy(wheel.pivot.quaternion);
      }
      previous = distance;
    }
    update.mirror = reflected => {
      reflectionBody=reflected?.getObjectByName('Suspended wagon');
      reflectedHelm=reflected?.getObjectByName('Wagon steering wheel');
      for (const wheel of wheels) wheel.mirror = reflected?.getObjectByName(wheel.pivot.name);
      if(driver&&reflected) mirror={body:reflectionBody,driver:reflected.getObjectByName('Driver at wheel'),hinge:reflected.getObjectByName('Left front hinge')};
    };
    return update;
  }
  // Survey of the near shells, in model metres. The first two values
  // follow the shut lines, then sill, hinge depth and upper window limits.
  // Positive local X points toward the radiator, Z toward the passenger.
  const leaves={
    porsche:[-.557,.493,.286,.813,-.503,.124,1.171],
    volvo240:[-.183,.807,.379,.823,-.141,.434,1.362],
    taxi:[-.314,.969,.286,.947,-.247,.314,1.452],
    bmw:[-.399,.817,.302,.782,-.323,.292,1.333],
    lexus:[-.659,.743,.278,.866,-.519,.127,1.269],
    civic:[-.665,.624,.275,.807,-.508,.025,1.289],
    pickup:[.091,1.166,.43,.877,.095,.701,1.57]
  };

  // Some models have a welded shell instead of a detachable panel. Cut
  // intersected faces at the reveal, interpolating the original UVs,
  // normals, grain coordinates and colours. Never mutate a shared GLB.
  function partition(T,own,mesh,planes,island){
    const g=mesh.geometry,p=g.attributes.position;
    const index=g.index?.array, n=index?.length??p.count;
    const at=i=>index?index[i]:i;
    const keep=[],move=[],extra=[];
    const xyz=i=>i<p.count?[p.getX(i),p.getY(i),p.getZ(i)]:extra[i-p.count].coord;
    const dist=(f,v)=>f[0]*v[0]+f[1]*v[1]+f[2]*v[2]+f[3];
    const flags=new Uint16Array(p.count);
    for(let i=0;i<p.count;i++){
      const v=xyz(i);
      for(let a=0;a<planes.length;a++)if(dist(planes[a],v)<-1e-6)flags[i]|=1<<a;
    }
    const triangles=(target,poly)=>{
      for(let j=2;j<poly.length;j++)target.push(poly[0],poly[j-1],poly[j]);
    };
    for(let i=0;i<n;i+=3){
      const a=at(i),b=at(i+1),c=at(i+2);
      if(island){(island(a)?move:keep).push(a,b,c);continue;}
      if(flags[a]&flags[b]&flags[c]){keep.push(a,b,c);continue;}
      const mask=flags[a]|flags[b]|flags[c];
      if(!mask){move.push(a,b,c);continue;}
      let poly=[a,b,c];
      for(let q=0;q<planes.length&&poly.length>=3;q++){
        if(!(mask&(1<<q)))continue;
        const plane=planes[q],outside=[],inside=[];
        let j=poly.at(-1),v=xyz(j),d=dist(plane,v);
        for(const k of poly){
          const w=xyz(k),e=dist(plane,w);
          if((d<0)!==(e<0)){
            const t=d/(d-e),coord=v.map((x,l)=>x+(w[l]-x)*t);
            const id=p.count+extra.length;
            extra.push({j,k,t,coord});inside.push(id);outside.push(id);
          }
          (e<0?outside:inside).push(k);
          j=k;v=w;d=e;
        }
        triangles(keep,outside);poly=inside;
      }
      triangles(move,poly);
    }
    if(!move.length)return null;
    const base=own(new T.BufferGeometry()),panel=own(new T.BufferGeometry());
    for(const [key,src] of Object.entries(g.attributes)){
      let attr=src;
      if(extra.length){
        const count=src.count, stride=src.itemSize;
        const arr=new src.array.constructor((count+extra.length)*stride);
        arr.set(src.array);
        for(let i=0;i<extra.length;i++){
          const {j,k,t}=extra[i];
          for(let v=0;v<stride;v++)arr[(count+i)*stride+v]=arr[j*stride+v]*(1-t)+arr[k*stride+v]*t;
        }
        attr=new T.BufferAttribute(arr,stride,src.normalized);
      }
      base.setAttribute(key,attr);panel.setAttribute(key,attr);
    }
    base.setIndex(keep);panel.setIndex(move);mesh.geometry=base;
    const leaf=new T.Mesh(panel,mesh.material);
    leaf.castShadow=mesh.castShadow;leaf.receiveShadow=mesh.receiveShadow;leaf.renderOrder=mesh.renderOrder;
    leaf.name=mesh.name;leaf.position.copy(mesh.position);leaf.quaternion.copy(mesh.quaternion);leaf.scale.copy(mesh.scale);
    return leaf;
  }
  function doors(T,own,model,info){
    const {name,belt,track}=info,spec=leaves[name];
    if(!spec)return;
    const [tail,nose,sill,depth,back,front,roof]=spec;
    const roots=[];
    model.traverse(m=>{
      if(!m.isMesh||!m.visible||!m.geometry?.attributes.position)return;
      // Wheels, instruments and handles with individual local transforms
      // live in their own coordinate systems, away from the body panels.
      if(m.position.lengthSq()>.000001||m.quaternion.w!==1)return;
      const g=m.geometry;g.computeBoundingBox();
      const {min,max}=g.boundingBox;
      if(max.x<tail||min.x>nose||max.y<sill||min.y>roof||Math.max(max.z,-min.z)<.47)return;
      if(/Passenger compartment|Dials and radio|Wheel fittings|liner|brake|hub|tread|tyre|tire|hardware|spoke|needle|instrument/i.test(m.name))return;
      roots.push(m);
    });
    const known=new Map();
    return side=>{
      if(known.has(side))return known.get(side);
      const hinge=new T.Group(),panel=new T.Group();
      hinge.name=side<0?'Driver door':'Passenger door';
      hinge.position.set(nose,sill,depth*side);panel.position.copy(hinge.position).negate();
      hinge.add(panel);model.add(hinge);
      const rise=roof-belt;
      for(const m of roots){
        if(m.name.startsWith('Front door ')){
          if(m.name===(side<0?'Front door left':'Front door right'))panel.add(m);
          continue;
        }
        const inside=/Passenger compartment|Front door|Black_MAT|^plastic$|cabin-|Veneer|trim/i.test(m.name+' '+m.material.name);
        const inner=inside&&name==='civic'?.656:inside?track*1.77-.012:Math.min(.60,depth-.148);
        const planes=[
          [1,0,0,-tail],[-1,0,0,inside?info.dash-.032:nose],[0,1,0,-sill],[0,-1,0,roof],
          [0,0,side,-inner],
          [1,-(back-tail)/rise,0,-tail+(back-tail)*belt/rise],
          [-1,-(nose-front)/rise,0,nose+(nose-front)*belt/rise]
        ];
        if(!inside)planes[4]=[0,.167,side,-inner-.167*belt];
        // A flared lower body must not include the sill near the floor.
        if(!inside)planes.push([0,0,side,-.512]);
        // Retain factory seams wherever an entire leaf or door card was
        // authored as an island. A cut across the cab would carry part of
        // the dashboard or the seat with the hinge.
        let island;
        if(m.geometry.index&&window.GosterMotors?.doorIndices){
          if(name==='pickup'&&m.material.name==='plastic')island=window.GosterMotors.doorIndices(m.geometry,side,.109,1.242,.583,.41);
          if(name==='volvo240'&&/^(paint|parts)$/.test(m.material.name))island=window.GosterMotors.doorIndices(m.geometry,side);
          if(name==='taxi'&&m.material.name==='main_frame.001')island=window.GosterMotors.doorIndices(m.geometry,side,-.309,.975,.535,.265);
        }
        const piece=partition(T,own,m,planes,island);
        if(piece)panel.add(piece);
      }
      // Seal the open edge between paint and inner lining. The weather
      // strip and stamped latch are visible only with the door off the seal.
      const reveal=new T.Group();panel.add(reveal);
      function strip(color,x,y,z,l,h,w){
        const part=new T.Mesh(own(new T.BoxGeometry(l,h,w)),own(new T.MeshStandardMaterial({color,roughness:.64,metalness:.22})));
        part.position.set(x,y,side*z);reveal.add(part);
      }
      const lining=track*1.77,thick=depth-lining,mid=(lining+depth)*.5;
      strip(0x262628,tail+.021,(belt+sill)/2,mid,.044,belt-sill,thick);
      strip(0x19191a,tail+.007,(belt+sill)/2,lining,.018,belt-sill,.017);
      strip(0x222226,(tail+nose)*.5,sill+.015,mid,nose-tail,.033,thick);
      strip(0x343439,(tail+nose)*.5,belt-.018,mid,nose-tail,.024,thick);
      const gap=Math.max(0,info.seat-tail);
      if(name==='pickup'){
        strip(0x665444,tail+.025,belt-.298,lining,.06,.54,.075);
      }
      if(gap>.01&&name!=='pickup'&&name!=='civic'){
        strip(0x242428,tail+gap/2,(sill+belt)/2,lining+.025,gap+.012,belt-sill,.052);
        strip(0x131417,tail+gap/2,belt-.038,lining,gap+.025,.047,.021);
      }
      strip(0x83827e,tail-.003,belt-.19,mid,.008,.089,.056);
      strip(0x121316,tail-.008,belt-.19,mid,.007,.029,.051);
      const jamb=new T.Group();model.add(jamb);
      const seal=own(new T.MeshStandardMaterial({color:name==='pickup'?0x584d3e:0x25262a,roughness:.82}));
      function edge(x,y,w,l,h,d){
        const trim=new T.Mesh(own(new T.BoxGeometry(l,h,d)),seal);
        trim.position.set(x,y,w*side);jamb.add(trim);
      }
      edge((nose+tail)/2,sill-.042,mid,nose-tail,.101,thick+.035);
      edge((nose+tail)/2,sill+.011,lining+.008,nose-tail,.016,.026);
      edge(tail-.012,(sill+belt)/2,mid,.04,belt-sill,thick);
      edge((info.dash+nose)/2-.002,(sill+belt)/2,mid-.026,Math.max(.07,nose-info.dash+.084),belt-sill,thick+.046);
      if(name==='pickup'||name==='civic'){
        const truck=name==='pickup',u=info.dash+.011;
        const cap=own(new T.MeshStandardMaterial({color:truck?0x978367:0x515865,roughness:.65}));
        const plated=(h,w,d,y,z,mat)=>{
          const trim=new T.Mesh(own(new T.BoxGeometry(w,h,d)),mat);
          trim.position.set(u,y,z*side);jamb.add(trim);
        };
        plated(.223,.095,.087,belt-.056,lining-.027,cap);
        // Side access cover and its two retaining screws.
        plated(.128,.007,.061,belt-.069,lining-.029,seal);
        for(const sign of [-1,1])plated(.011,.009,.011,belt-.069+sign*.045,lining-.03,cap);
      }
      reveal.visible=jamb.visible=false;
      const entry={nose,depth,tail,side,hinge,set(angle){
        hinge.rotation.y=side*angle;
        reveal.visible=jamb.visible=angle>.06;
      }};
      known.set(side,entry);return entry;
    };
  }
  window.GosterAxles = Object.freeze({ fit,doors });
})();
