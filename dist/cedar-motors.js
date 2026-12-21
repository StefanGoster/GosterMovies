/* Cabin trim and local vehicle parts. Positions are in metres, nose toward +X.
   Keep the original exterior, normals and UVs. The mirrored copies remain cheap. */
(() => {
  'use strict';
  const moving = new WeakMap();
  // A call is audible even when the listener is outside the cab. Do not
  // retain model references across a visit or schedule timers after exit.
  let callStart=-Infinity;
  const receive=()=>{callStart=performance.now()};
  const ease = (a,b,t) => { const q = Math.min(1, Math.max(0, (t-a)/(b-a))); return q*q*(3-2*q); };

  // A paint or trim part may share a single index buffer with the front
  // door. Split by welded islands to keep the jamb and rocker stationary.
  function doorIndices(shape,side=-1,minX=-.205,maxX=.83,minZ=.56,minY=.38) {
    const pos = shape.attributes.position, indices = shape.index.array;
    const id = new Int32Array(pos.count), same = new Map();
    for(let i=0;i<pos.count;i++) {
      const key = [pos.getX(i),pos.getY(i),pos.getZ(i)].map(n=>Math.round(n*5000)).join(',');
      if(!same.has(key)) same.set(key,i);
      id[i] = same.get(key);
    }
    const root = i => { while(id[i]!==i){ id[i]=id[id[i]]; i=id[i]; } return i; };
    for(let i=0;i<indices.length;i+=3){
      const k=root(indices[i]);
      id[root(indices[i+1])]=k;
      id[root(indices[i+2])]=k;
    }
    const outside = new Uint8Array(pos.count);
    for(const i of indices) {
      if(pos.getX(i)<minX || pos.getX(i)>maxX || pos.getZ(i)*side<minZ || pos.getY(i)<minY)
        outside[root(i)]=1;
    }
    return i => !outside[root(i)];
  }

  // Each cluster of trim pieces is baked into a single vertex-coloured draw.
  function builder(T,own,light,texture) {
    const cube=own(new T.BoxGeometry(1,1,1));
    const ball=own(new T.SphereGeometry(.5,light?8:12,light?6:8));
    const padded=own(ball.clone()), p=padded.attributes.position, n=padded.attributes.normal;
    // Superellipsoids give the headrests round shoulders and a flat centre.
    const soften=v=>Math.sign(v)*Math.abs(v)**.45;
    const normal=v=>Math.sign(v)*Math.abs(v)**1.55;
    for(let i=0;i<p.count;i++){
      p.setXYZ(i,soften(2*p.getX(i))*.5,soften(2*p.getY(i))*.5,soften(2*p.getZ(i))*.5);
      n.setXYZ(i,normal(n.getX(i)),normal(n.getY(i)),normal(n.getZ(i)));
    }
    const wheel=own(new T.TorusGeometry(.162,.0155,light?8:12,light?36:64));
    wheel.rotateY(Math.PI/2);
    const well=own(new T.BufferGeometry());
    {
      // A rolled inner edge and continuous concave surface, without the
      // exposed ends of the old twelve individual blocks.
      const points=[],tri=[],count=light?20:36;
      const section=[[1.18,-1],[1.04,-1],[1,-.968],[1,.968],[1.04,1],[1.18,1]];
      for(let i=0;i<=count;i++){
        const a=Math.PI*i/count;
        for(const [r,z] of section)points.push(r*Math.cos(a),r*Math.sin(a),z);
        if(i<count)for(let k=0;k<5;k++){
          const j=6*i+k;
          tri.push(j,j+1,j+6,j+1,j+7,j+6);
        }
      }
      well.setAttribute('position',new T.Float32BufferAttribute(points,3));
      well.setIndex(tri);well.computeVertexNormals();
    }
    // The lifted pickup has an asymmetric flared opening. Follow the
    // high shell every 15 degrees and tuck the return behind the bumper.
    const pickupWell=own(well.clone()),bedWell=own(well.clone());
    {
      const p=pickupWell.attributes.position;
      const profile=[.462,.448,.452,.47,.474,.452,.445,.441,.422,.404,.379,.366,.365];
      for(let i=0;i<p.count;i++){
        const a=Math.atan2(p.getY(i),p.getX(i)),u=a*12/Math.PI,j=Math.min(11,Math.floor(u));
        const lip=profile[j]+(profile[j+1]-profile[j])*(u-j);
        const r=Math.max(.371,lip)+[.037,-.012,-.021,-.021,-.012,.037][i%6];
        const side=Math.sign(p.getZ(i));
        const depth=.89-.078*Math.max(0,Math.cos(a))**12-.026*Math.max(0,-Math.cos(a))**10;
        p.setXYZ(i,Math.cos(a)*r,Math.sin(a)*r,p.getZ(i)*(depth-(side<0?.013:0)));
      }
      pickupWell.computeVertexNormals();
      // The rear fender has a deeper, nearly flat crown. Fit its own
      // return from the lip to the bed, including the 13 mm side offset.
      const bed=bedWell.attributes.position;
      const rear=[.407,.412,.422,.442,.454,.452,.450,.453,.465,.449,.411,.403,.418];
      for(let i=0;i<bed.count;i++){
        const a=Math.atan2(bed.getY(i),bed.getX(i)),u=a*12/Math.PI,j=Math.min(11,Math.floor(u));
        const r=rear[j]+(rear[j+1]-rear[j])*(u-j)+[.041,-.009,-.018,-.018,-.009,.041][i%6];
        const depth=.904-.036*Math.cos(a)**6-(bed.getZ(i)<0?.013:0);
        bed.setXYZ(i,r*Math.cos(a),r*Math.sin(a),bed.getZ(i)*depth);
      }
      bedWell.computeVertexNormals();
    }
    // Positive winding faces the inside of the two moulded cup wells.
    const cup=own(new T.BufferGeometry());
    {
      const pts=[],idx=[],n=light?24:40;
      const lip=[[.041,-.048],[.043,.001],[.045,.003],[.049,.003],[.052,-.001],[.052,-.005]];
      for(let i=0;i<=n;i++){
        const a=i*Math.PI*2/n;
        for(const [r,y] of lip)pts.push(r*Math.cos(a),y,r*Math.sin(a));
        if(i)for(let j=0;j<5;j++){
          const p=(i-1)*6+j;
          idx.push(p,p+6,p+1,p+6,p+7,p+1);
        }
      }
      cup.setAttribute('position',new T.Float32BufferAttribute(pts,3));
      cup.setIndex(idx);cup.computeVertexNormals();
    }
    const grain=texture(256,256,(c,w,h)=>{
      let seed=41;
      for(let y=0;y<h;y++)for(let x=0;x<w;x++){
        seed=(Math.imul(seed,1664525)+1013904223)>>>0;
        const g=201+(seed>>>27)+((x^y)&1)*10;
        c.fillStyle='rgb('+g+','+g+','+g+')';c.fillRect(x,y,1,1);
      }
    });
    grain.wrapS=grain.wrapT=T.RepeatWrapping;grain.anisotropy=light?1:4;
    const disc=own(new T.CylinderGeometry(.5,.5,1,16));
    const head=own(new T.CylinderGeometry(.408,.5,1,6));
    const mat=own(new T.MeshStandardMaterial({vertexColors:true,roughness:.69,metalness:.035,envMapIntensity:.23}));
    const fabric=own(new T.MeshStandardMaterial({vertexColors:true,map:grain,roughness:.71,metalness:.026,
      envMapIntensity:.38,emissive:0x090906}));
    // Blend the three projections in the round edges of the seat.
    // Filtering at grazing incidence stops the tiny grain from sparkling.
    fabric.onBeforeCompile=shader=>{
      shader.vertexShader='varying vec3 hidePoint,hideAxis;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
        #include <begin_vertex>
        hidePoint=position*5.6;
        hideAxis=abs(normal);
      `);
      shader.fragmentShader='varying vec3 hidePoint,hideAxis;\n'+shader.fragmentShader.replace('#include <map_fragment>',`
        vec3 w=pow(hideAxis,vec3(4.));
        w/=max(dot(w,vec3(1.)),.0001);
        float grain=dot(w,vec3(texture2D(map,hidePoint.yz).r,texture2D(map,hidePoint.zx).r,texture2D(map,hidePoint.xy).r));
        diffuseColor.rgb*=mix(.71,grain,.48);`);
    };
    const step=new T.Object3D(), v=new T.Vector3(), nm=new T.Matrix3(), tint=new T.Color();
    const make = (parent,name) => {
      const xyz=[],normals=[],faces=[],colors=[],uv=[];
      const lined=name==='Passenger compartment'||name==='Vinyl door card'||name.startsWith('Front door ');
      function put(primitive,color,x,y,z,w,h,d,rx=0,ry=0,rz=0,order='XYZ') {
        step.position.set(x,y,z); step.rotation.set(rx,ry,rz,order); step.scale.set(w,h,d); step.updateMatrix();
        nm.getNormalMatrix(step.matrix);
        tint.set(color);
        const {position:P,normal:N}=primitive.attributes, off=xyz.length/3;
        for(let i=0;i<P.count;i++){
          v.fromBufferAttribute(P,i).applyMatrix4(step.matrix);
          xyz.push(v.x,v.y,v.z);
          v.fromBufferAttribute(N,i).applyNormalMatrix(nm);
          normals.push(v.x,v.y,v.z);
          if(lined){
            const [a,b,c]=[xyz[xyz.length-3],xyz[xyz.length-2],xyz[xyz.length-1]];
            // A continuous bias cut across the bolster, with no UV jumps
            // at the boundary between horizontal and vertical faces.
            uv.push((a+.49*c-.24*b)*5.6,(b-.79*c+.16*a)*5.6);
          }
          const f=lined?1.28+.23*v.y:.81+.19*v.y;
          colors.push(tint.r*f,tint.g*f,tint.b*f);
        }
        for(const index of primitive.index.array) faces.push(index+off);
      }
      function finish() {
        if(!faces.length) return;
        const shape=own(new T.BufferGeometry());
        for(const [key,data] of [['position',xyz],['normal',normals],['color',colors]])
          shape.setAttribute(key,new T.Float32BufferAttribute(data,3));
        shape.setIndex(faces);
        if(lined)shape.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
        const mesh=new T.Mesh(shape,lined?fabric:mat);
        mesh.name=name;
        parent.add(mesh);
        return mesh;
      }
      return {cup:put.bind(null,cup),rearFlare:put.bind(null,bedWell),flare:put.bind(null,pickupWell),bolt:put.bind(null,head),arch:put.bind(null,well),block:put.bind(null,cube),pad:put.bind(null,padded),oval:put.bind(null,ball),ring:put.bind(null,wheel),disc:put.bind(null,disc),finish};
    };
    make.grain=grain;
    return make;
  }

  // Side glass, windscreen and backlight all use a single swatch of the
  // model's atlas. Only a matching stock model can receive the cabin.
  // [trim U, lower glass, dashboard, front seat, shelf, roof, lateral offset]
  const cabins={
    porsche: [0,.84,.52,-.41,-1.13,1.18,.329],
    volvo240: [.25,.94,.67,-.033,-1.1,1.385,.37],
    taxi: [.75,.98,.66,-.175,-1.3,1.426,.409],
    bmw: [107/512,.86,.68,-.14,-1.23,1.315,.357],
    pickup: [.5,1.077,1.07,.27,-.285,1.564,.399],
    lexus: [.25,.83,.59,-.231,-1.2,1.258,.373],
    civic: [.5,.8,.55,-.307,-1.36,1.275,.35],
  };
  function latch(batch,x,s,lock){
    batch.pad('#35373b',x,.866,.829*s,.151,.03,.022,.131*s);
    batch.block('#7e827f',x,.879,.839*s,.134,.002,.003);
    batch.block('#151518',x,.851,.837*s,.136,.003,.006);
    if(lock) {
      batch.disc('#2e3032',x+.104,.845,.823*s,.025,.011,.025,Math.PI/2);
      batch.disc('#94948c',x+.104,.845,.829*s,.019,.002,.019,Math.PI/2);
      batch.block('#191919',x+.104,.845,.831*s,.002,.012,.002);
    }
  }
  // Axle centres, tyre radii and the outer edges of the inner fenders.
  // The stock shells stop at the lip. Dark, arched liners behind the
  // tyres keep the sky from showing through at a low viewing angle.
  const liners={
    bmw:[1.411,-1.173,.307,.738],
    civic:[1.224,-1.411,.302,.727],
    taxi:[1.595,-1.354,.344,.864],
    pickup:[1.591,-1.154,.343,.782],
    volvo240:[1.434,-1.183,.315,.712],
    porsche:[1.197,-1.245,.329,.763],
    lexus:[1.421,-1.257,.322,.748]
  };
  function engineBay(c,name,original=false,travelling=false){
    const [front,rear,r,w]=liners[name];
    const rubber='#090a0a';
    for(const x of [front,rear]){
      // The factory pickup carpet reaches farther into the front footwell.
      const clearance=original&&name==='pickup'&&x===front?.27:0;
      // A rolling 240 needs a narrower crossmember than the static display.
      // Keep the rolled lip, but tuck the flat backing inside the tyre sweep.
      const steering=travelling&&x===front;
      // On the rear axle the tunnel stops at the seat pan. A full-width
      // arch at the crown of the tyre cuts straight through the bench.
      if(x===rear&&name!=='pickup'){
        const top=cabins[name][1]-.402;
        c.block(rubber,x,(top+.17)/2,0,2*r+.15,top-.17,w*1.43);
        for(const side of [-1,1]){
          c.arch(rubber,x,r,side*(w-.119),r+.029,r+.029,.119);
          c.pad(rubber,x,r+.083,side*(w-.225),2*r+.046,2*r-.087,.047);
        }
        continue;
      }
      c.block(rubber,x+clearance/2,r+.092,0,2*r+.15-clearance,.435,steering?.814:w*1.43);
      if(name==='volvo240'||name==='taxi'||name==='bmw'||name==='lexus'){
        c.pad(rubber,x,1.68*r,0,2*r+.122,1.29*r,steering?.814:travelling?.996:1.81*w);
      }
      // The 240's outer front flare overlaps the radiator cutout. The
      // wider return closes a slit straight through to the far headlamp.
      const flared=name==='volvo240'&&x===front;
      const liner=r+(flared?.044:.029);
      if(name==='pickup'&&x===front){
        c.flare(rubber,x,r,0,1,1,1);
        c.block('#131415',1.737,.522,0,.565,.584,1.264);
        // Back the upper rear quarter of the opening outside the sloped
        // footwell. A solid piece across the cab would cut into the carpet.
        for(const s of [-1,1])c.block(rubber,1.37,.522,.674*s,.23,.584,.034);
        // Close the narrow join between the moulded flare and the sill
        // without intruding into the imported footwell or door card.
        for(const s of [-1,1])c.block(rubber,1.18,.533,.844*s,.126,.149,.027);
      }else if(name==='pickup'){
        c.rearFlare(rubber,x,r,0,1,1,1);
        for(const side of [-1,1]){
          const z=side*.628-.0065;
          c.pad('#141516',x,.512,z,.765,.438,.051);
          c.block('#171818',x-.401,.389,z+side*.102,.039,.196,.212);
        }
      }else c.arch(rubber,x,r,0,liner,liner,flared?.739:w);
    }
    if(name==='volvo240'){
      // The bumper's upper edge is open below the turn signals.
      // Back it with a recessed lower radiator support.
      c.block('#17191a',2.01,.477,0,.36,.218,1.45);
    }
    if(name==='bmw'){
      c.block('#121315',1.925,.608,0,.064,.207,1.296);
      c.block('#16171a',2.025,.617,0,.022,.177,.58);
    }
    if(name==='pickup'){
      c.block('#1d1e1e',2.146,.823,0,.081,.246,1.199);
    }
    if(name==='civic'){
      const metal='#c6ced2';
      // The inset and its enamel field are part of the original mesh.
      for(const side of [-1,1]){
        c.block(metal,1.9275,.6428,-.007+side*.013,.03,.0035,.006,0,side*.112,-.62);
      }
      c.block(metal,1.928,.643,-.007,.005,.0038,.027,0,0,-.62);
    }
  }

  // The decimated model reduces the missing four nose facets to two.
  // Reuse the model's points, UVs and normals on both edges of the patch.
  function nose(T,own,mesh){
    const g=mesh.geometry, pos=g.attributes.position;
    if(!g.index || !pos)return;
    const far=pos.count<5000;
    const anchors=far?[[1.935,.612,-.011],[1.915,.637,-.042],[1.906,.652,.053],[1.9,.609,.006]]:[[1.905,.65,-.007],[1.918,.642,-.007],[1.94,.625,-.007],
      [1.904,.649,-.066],[1.904,.649,.052],[1.929,.633,-.065],[1.929,.633,.051]];
    const ids=anchors.map(([x,y,z])=>{
      for(let i=0;i<pos.count;i++) if(Math.abs(pos.getX(i)-x)<.001 &&
         Math.abs(pos.getY(i)-y)<.001 && Math.abs(pos.getZ(i)-z)<.001)return i;
      return -1;
    });
    if(ids.includes(-1))return;
    const shape=own(new T.BufferGeometry());
    for(const [key,value] of Object.entries(g.attributes))shape.setAttribute(key,value);
    const [t,m,b,tl,tr,bl,br]=ids;
    shape.setIndex([...g.index.array,...(far?[t,m,b,t,b,tl]:[t,m,tl,t,tr,m,m,b,bl,m,br,b])]);
    mesh.geometry=shape;
  }

  // The top halves of the inboard tread rings were removed from the 240.
  // Recover each full ring from its outer shoulder. Do this after axle
  // extraction so the moving car still steers and spins around its hubs.
  function treadBands(T,own,model,cache){
    model.traverse(mesh=>{
      if(mesh.material?.name!=='parts')return;
      const g=mesh.geometry, p=g.attributes.position, n=g.attributes.normal;
      if(!g.index || !n || p.count!==13601)return;
      let repair=cache.get(p);
      if(!repair){
        const zone=new Uint8Array(p.count), wheels=Array.from({length:4},()=>new Map());
        for(let i=0;i<p.count;i++){
          const x=p.getX(i), z=p.getZ(i), dx=x-(x>0?1.43372:-1.18324), dy=p.getY(i)-.31522;
          if(Math.abs(z)<.58 || Math.abs(z)>.77 || Math.abs(Math.hypot(dx,dy)-.31522)>.0001)continue;
          const wheel=(x>0?0:2)+(z>0?1:0);
          zone[i]=wheel+1;
          if(Math.abs(z)>.75 && Math.abs(n.getZ(i))>.8)
            wheels[wheel].set((Math.round(Math.atan2(dx,dy)*16/Math.PI)+32)%32,i);
        }
        if(wheels.some(ring=>ring.size!==32))return;
        const attrs={};
        for(const [key,attr] of Object.entries(g.attributes)){
          const data=new attr.array.constructor((p.count+256)*attr.itemSize);
          data.set(attr.array);
          attrs[key]=new T.BufferAttribute(data,attr.itemSize,attr.normalized);
        }
        const patches=wheels.map((ring,wheel)=>{
          const faces=[], start=p.count+64*wheel, right=wheel%2;
          for(let j=0;j<32;j++){
            const i=ring.get(j), a=start+2*j, b=start+2*((j+1)%32);
            for(const k of [a,a+1]){
              for(const [key,attr] of Object.entries(attrs))attr.copyAt(k,g.attributes[key],i);
              attrs.normal.setXYZ(k,Math.sin(j*Math.PI/16),Math.cos(j*Math.PI/16),0);
            }
            attrs.position.setZ(a+1,right ? .5949 : -.6015);
            if(right)faces.push(a,b,a+1,b,b+1,a+1);
            else faces.push(a,a+1,b,b,a+1,b+1);
          }
          return faces;
        });
        repair={zone,attrs,patches};
        cache.set(p,repair);
      }
      const {zone,attrs,patches}=repair, ids=g.index.array, indices=[], found=new Set();
      for(let i=0;i<ids.length;i+=3){
        const a=ids[i], b=ids[i+1], c=ids[i+2];
        if(zone[a] && zone[a]===zone[b] && zone[b]===zone[c])found.add(zone[a]-1);
        else indices.push(a,b,c);
      }
      if(!found.size)return;
      for(const wheel of found)indices.push(...patches[wheel]);
      const shape=own(new T.BufferGeometry());
      for(const [key,attr] of Object.entries(attrs))shape.setAttribute(key,attr);
      shape.setIndex(indices);
      mesh.geometry=shape;
    });
  }

  // On the detailed 240 the flared lip and surrounding body are two
  // open shells. Bridge the gap with the original paint vertices, keeping
  // the UVs, surface normals and the slight asymmetry of the two stampings.
  function wingSeams(T,own,mesh){
    const g=mesh.geometry, p=g.attributes.position;
    if(!g.index || p.count!==2847 || Math.abs(p.getX(802)-1.2622)>.0001 ||
       Math.abs(p.getZ(1394)-.7964)>.0001)return;
    const shape=own(new T.BufferGeometry()), index=Array.from(g.index.array);
    for(const [key,attr] of Object.entries(g.attributes))shape.setAttribute(key,attr);
    function seam(body,lip,side){
      const join=(a,b,c)=>{
        const nz=(p.getX(b)-p.getX(a))*(p.getY(c)-p.getY(a))-
          (p.getY(b)-p.getY(a))*(p.getX(c)-p.getX(a));
        if(nz*side>0)index.push(a,b,c);
        else index.push(a,c,b);
      };
      for(let i=1;i<body.length;i++){
        if(body[i-1]!==body[i])join(body[i-1],body[i],lip[i-1]);
        if(lip[i-1]!==lip[i])join(body[i],lip[i],lip[i-1]);
      }
    }
    seam([521,728,840,1789,806,804,802,802,893,893,817,817,1805,1802,902,901,904,1794],
         [46,116,116,23,25,28,159,160,161,2,158,97,51,42,35,38,38,38],-1);
    seam([589,1317,1430,1820,1391,1393,1394,1394,1479,1479,1406,1406,1840,1839,1488,1489,1494,1831],
         [217,281,281,196,193,250,331,332,333,170,327,264,259,211,208,206,206,206],1);
    // Rear quarter panels use a shallower crease above the wheel.
    seam([910,565,570,907,571,905],[1869,1869,1871,1849,1942,1942],-1);
    seam([1500,633,638,1496,640,1495],[1996,1996,1994,1976,2067,2067],1);
    // Close the small opening above the bumper returns.
    seam([824,825,825],[827,827,903],-1);
    seam([1414,1415,1415],[1417,1417,1493],1);
    // Small overlap at the crown where the crease doubles back.
    index.push(802,160,28,1394,250,332);
    shape.setIndex(index);
    mesh.geometry=shape;
  }

  // Measurements of the high-detail stock wheels in hub coordinates.
  // The two front hubs of the pickup have different toe angles. Rotate all
  // the fittings around those axes, including the locking selector.
  function wheelHardware(make,model,name,light){
    if(!['bmw','pickup','porsche'].includes(name))return;
    const batch=make(model,'Wheel fittings'),dark='#353336',metal='#99938a';
    function face(x,y,z,angle,side){
      const cs=Math.cos(angle),sn=Math.sin(angle);
      const place=(u,v,w)=>[x+u*cs+side*w*sn,y+v,z-u*sn+side*w*cs];
      return {
        round:(ink,u,v,w,d,h,bolt=false)=> (bolt?batch.bolt:batch.disc)(
          ink,...place(u,v,w),d,h,d,side*Math.PI/2,angle,0,'YXZ'),
        strip:(ink,u,v,w,a,b,c,tilt=0)=>batch.block(ink,...place(u,v,w),a,b,c,0,angle,tilt),
      };
    }
    for(const side of [-1,1]){
      if(name==='bmw'){
        for(const x of [1.4107,-1.1732]){
          const {round}=face(x,.3086,side>0?.8098:-.8163,0,side);
          round('#403d3c',0,0,-.072,.348,.012);
          round('#827d74',0,0,-.065,.334,.003);
          round('#736d66',0,0,-.063,.311,.002);
          round('#4e4943',0,0,-.061,.224,.005);
          if(!light)for(let i=0;i<18;i++){
            const a=i*Math.PI/9;
            round('#352d28',.144*Math.cos(a),.144*Math.sin(a),-.061,.006,.001);
          }
          for(let i=0;i<6;i++){
            const angle=i*Math.PI/3,u=.06575*Math.sin(angle),v=.06575*Math.cos(angle);
            // Set each bolt just below the lip of its recessed bore.
            if(!light)round(dark,u,v,-.011,.029,.005);
            round(i===2?'#757982':'#8f96a1',u,v,-.005,.019,.011,true);
          }
        }
      }else if(name==='pickup'){
        const {round,strip}=side>0?face(1.5517,.3408,.92525,-.2893,side):face(1.6945,.3408,-.91535,-.2572,side);
        round('#625c54',0,0,.002,.076,.01);
        round('#b6aa99',0,0,.006,.069,.006);
        round('#393737',0,0,.009,.053,.006);
        round('#9b3c2a',0,0,.012,.041,.005);
        strip('#57231b',0,0,.015,.04,.011,.006,.73);
        strip('#d8cab6',.009,.008,.0184,.011,.002,.001,.73);
        for(let j=0;j<6;j++){
          const a=j*Math.PI/3;
          round(dark,.031*Math.cos(a),.031*Math.sin(a),.009,.006,.003,true);
        }
      }else{
        // The 911 caliper is part of the stationary gold casting behind
        // the steered alloy. Keep the clip inside the spoke clearance.
        for(const front of [true,false]){
          const x=front?(side>0?1.15996:1.23358):-1.24468;
          const z=front?(side>0?.74822:-.74047):.75095*side;
          const {round,strip}=face(x,.325,z,front?-.337:0,side);
          // In the open gap immediately behind the lowest pair of spokes.
          const depth=front?.097:.102;
          const placeValve=(ink,v,d,h,bolt=false)=>{
            const a=front?-.337:0;
            (bolt?batch.bolt:batch.disc)(ink,x-.01*Math.cos(a)+side*depth*Math.sin(a),
              .325+v,z+.01*Math.sin(a)+side*depth*Math.cos(a),d,h,d,0,a);
          };
          placeValve('#1e2022',-.223,.018,.014);
          placeValve('#303134',-.211,.011,.021);
          placeValve('#a59982',-.201,.01,.006);
          placeValve('#393737',-.194,.011,.011,true);
          for(let i=0;i<3;i++)placeValve('#17191a',-.196+i*.0028,.0113,.001);
          const u=front?.15:.128,d=front?.0306:.0298;
          strip('#6d411b',u,0,d,.030,.078,.0025);
          strip('#a36321',u,0,d+.001,.023,.071,.002);
          strip('#3c2717',u-.005,0,d+.002,.0024,.072,.001);
          for(const s of [-1,1]){
            const r=front?.128:.107,v=(front?.087:.072)*s;
            if(!light)round('#633e23',r,v,d,.019,.004);
            round(metal,r,v,d+.002,.013,.004,true);
            strip('#c1b092',u+.002,s*.017,d+.003,.0028,.035,.002,s*.32);
          }
        }
      }
    }
    batch.finish();
  }

  function medallion(c,k){
    c.fillStyle='#21232b';c.beginPath();c.arc(0,0,125,0,Math.PI*2);c.fill();
    c.strokeStyle='#b2b5b3';c.lineWidth=5;c.stroke();
    if(k){
      for(let i=0;i<4;i++){
        c.fillStyle=i%2?'#45769e':'#d7dad8';
        c.beginPath();c.moveTo(0,0);c.arc(0,0,84,i*Math.PI/2,(i+1)*Math.PI/2);c.closePath();c.fill();
      }
      c.fillStyle='#eceded';c.font='bold 28px Arial';
      for(const ch of ['B','M','W']){
        c.save();c.rotate((ch==='B'?-1:ch==='W'?1:0)*.59);c.fillText(ch,0,-103);c.restore();
      }
    }else{
      c.lineWidth=10;c.beginPath();c.arc(0,0,83,0,Math.PI*2);c.stroke();
      c.fillStyle='#203450';c.fillRect(-106,-24,212,48);
      c.fillStyle='#ecece9';c.font='900 36px Georgia';c.fillText('VOLVO',0,0,185);
    }
  }

  // One sheet for all seven cars. The tach, speedometer, fuel and water
  // temperature share bezels, but the layouts and scales vary by model.
  const trimSpec={
    porsche:['911','000 027','CHRONO   00:27','#eee2c8','#ba9274','#312524'],
    volvo240:['240','168 911','FM  98.7   ST','#e6e9cf','#998975','#43382b'],
    bmw:['BMW','084 423','FM  101.7   TP','#ffac69','#696461','#202023'],
    lexus:['LEXUS','095 432','CD  02    04:27','#c8ecff','#ad9073','#44291e'],
    civic:['CIVIC','104 875','FM  88.5    1','#d4deed','#747679','#252831'],
    pickup:['4 × 4','235 504','AM    710   3','#c6e7d1','#a78a69','#46372b'],
    taxi:['FLEET','322 740','DISPATCH  04','#c0e996','#716e64','#272724']
  };
  function instruments(T,own,texture,reflections){
    const names=Object.keys(trimSpec), size=2048;
    let paintSheet;
    const height=2304, atlas=texture(size,height,c=>{
      paintSheet=c;
      const text=(s,x,y,px,color,limit,font='Arial')=>{
        c.font='700 '+px+'px '+font;c.fillStyle=color;
        c.textAlign='center';c.textBaseline='middle';c.fillText(s,x,y,limit);
      };
      const dot=(x,y,r,col)=>{c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.fillStyle=col;c.fill();};
      const rect=(x,y,w,h,col)=>{c.fillStyle=col;c.fillRect(x,y,w,h);};
      for(const [index,name] of names.entries()){
        const [badge,miles,station,ink]=trimSpec[name],sport=name==='porsche';
        c.save();c.translate(0,index*288);
        rect(0,0,2048,288,'#0a0a0b');
        for(let j=0;j<5;j++){
          c.save();c.translate(140+280*j,144);
          const rpm=j===(sport?2:1),speed=j===(sport?1:2);
          const max=rpm?8:speed?(sport?200:name==='pickup'?100:140):1;
          const count=rpm?8:speed?max/20:4;
          const title=rpm?'1/min × 1000':speed?'MPH':['FUEL','','','TEMP','OIL'][j];
          const dial=c.createLinearGradient(0,-133,0,133);
          dial.addColorStop(0,'#101218');dial.addColorStop(.47,'#33363b');dial.addColorStop(1,'#151a20');
          dot(0,0,138,'#040608');dot(0,0,131,'#656865');dot(0,0,128,dial);
          const sweep=rpm||speed?2.22:1.66;
          const angle=t=>-sweep+sweep*2*t;
          for(let k=0;k<=count*5;k++){
            const f=k/(count*5),major=k%5===0;
            c.save();c.rotate(angle(f));
            rect(major?-2:-1,-119,major?4:2,major?16:8,rpm&&f>.77||j===3&&f>.87?'#f04d25':ink);
            c.restore();
            if(major&&(rpm||speed||k===0||k===count*5)){
              const s=rpm||speed?String(Math.round(f*max)):j===3?(k?'H':'C'):j===0?(k?'F':'E'):(k?'5':'0');
              text(s,Math.sin(angle(f))*85,-Math.cos(angle(f))*85,21,ink,42);
            }
          }
          text(title,0,33,15,ink,126);
          if(speed){rect(-61,53,122,31,'#080708');text(miles,0,69,22,'#f2e7c8',116,'monospace');}
          if(rpm)text(badge,0,-44,15,'#fff4da',82);
          c.save();c.rotate(angle(rpm||speed?0:j===0?.35+.07*(index%5):j===3?.13:.09));
          rect(-2.8,-101,5.6,123,'#fc6134');c.restore();
          dot(0,0,13,'#0a0a0c');dot(0,-2,8,'#353539');c.restore();
        }
        rect(1411,14,620,95,'#080e10');rect(1420,24,601,74,'#112521');
        text(station,1720,63,52,sport?'#f8bd5d':ink,544,'monospace');
        for(let j=0;j<7;j++)rect(1421,29+10*j,600,2,'#07111275');
        c.save();c.translate(1520,187);
        if(name==='bmw'||name==='volvo240'){
          c.scale(.435,.435);medallion(c,name==='bmw');
        }else{
          dot(0,0,55,'#8a8881');dot(0,0,51,'#252429');
          if(name==='lexus'){
            c.strokeStyle='#c6c3b4';c.lineWidth=6;
            c.beginPath();c.ellipse(0,0,42,30,0,0,Math.PI*2);c.stroke();
            c.beginPath();c.moveTo(8,-30);c.quadraticCurveTo(-11,-14,-16,8);
            c.quadraticCurveTo(-19,15,31,14);c.stroke();
          }else text(name==='taxi'?'420':badge,0,0,36,'#dfd6ac',80,'Georgia');
        }
        c.restore();
        text('S R S    A I R B A G',1520,258,14,'#827f77',155);
        rect(1652,128,376,137,'#0d0d11');
        if(name==='taxi'){
          text('FARE   $  19.99',1840,173,44,'#ff8a44',354,'monospace');
          text('C E D A R   •   4 2 0',1840,232,24,'#f5e9c7',340);
        }else if(name==='volvo240'){
          // Shared heater strip. The controls sit over the unprinted
          // centres. Their index tabs sweep from left to right.
          rect(1650,126,380,142,'#17181a');
          for(let dial=0;dial<3;dial++){
            const x=1718+122*dial;
            c.save();c.translate(x,198);
            for(let i=0;i<=8;i++){
              c.save();c.rotate((i-4)*.49);
              if(!dial&&i%2===0){
                text(String(i/2),0,-55,13,'#d0c7b8',10);
              }else if(dial===1){
                rect(-8,-58,16,6,i<4?'#6892ae':i===4?'#aaa193':'#c46349');
              }else if(dial===2&&i%2===0){
                // Vent positions. Screen defrost is the last stop.
                c.strokeStyle='#d2c6b5';c.lineWidth=1.6;c.beginPath();
                if(i===8){
                  c.moveTo(-8,-59);c.lineTo(-6,-50);c.lineTo(6,-50);c.lineTo(8,-59);
                  c.quadraticCurveTo(0,-62,-8,-59);c.stroke();
                  for(const dx of [-3,0,3])rect(dx,-58,1,6,'#efe5d9');
                }else{
                  dot(3,-59,2.5,'#d3c9b8');
                  c.moveTo(4,-56);c.lineTo(2,-52);c.lineTo(-3,-52);c.lineTo(-3,-48);c.stroke();
                  for(const y of (i<2?[-57]:i>2?[-51]:[-57,-51])){
                    rect(-11,y,6,1.8,'#efe5d9');rect(-7,y-1,2,4,'#efe5d9');
                  }
                }
              }else rect(-1,-58,2,5,'#d9d3c7');
              c.restore();
            }
            c.restore();
          }
        }else if(name==='pickup'){
          for(const [j,x] of [1740,1928].entries()){
            dot(x,196,66,'#847665');dot(x,196,61,'#362d25');
            const ink='#d0bf9e';
            if(!j){
              text('1   3   5',x,167,17,ink,86,'monospace');
              text('2   4   R',x,225,17,ink,86,'monospace');
              for(const dx of [-34,0,34])rect(x+dx-1.5,179,3,35,ink);
              rect(x-34,194,68,3,ink);
            }else{
              for(const [i,label] of ['2H','4H','N','4L'].entries()){
                text(label,x+12,162+i*23,17,ink,24,'monospace');
                rect(x-20,161+i*23,10,3,ink);
              }
              rect(x-20,161,3,70,ink);
            }
            for(let i=0;i<72;i++)rect(x-44+i*17%89,157+i*i*13%77,3,1.8,'#58463296');
          }
        }else if(name==='bmw'||name==='lexus'){
          for(const [i,key] of [...'PRND32'].entries()){
            if(!i)rect(1663,130,38,21,'#8a301a');
            text(key,1682,141+i*22,20,ink,32,'monospace');
          }
        }
        // Reuse the unused right margin, leaving the original gauge
        // centres undisturbed. Three independent slip validation punches.
        if(name==='bmw'||name==='lexus'||name==='porsche'){
          const [id,when,color]=({
            bmw:[420,'NORTH  /  06:15','#226f63'],
            lexus:[915,'SOUTH  /  08:40','#96331f'],
            porsche:[581,'NORTH  /  23:27','#374871']
          })[name];
          c.save();c.translate(1730,119);
          rect(0,0,294,162,'#e9dfc8');rect(6,6,282,28,color);
          text('CEDAR RIVER • FERRY',147,21,21,'#fffbe8',264);
          text(when,147,54,24,'#302921',268,'monospace');
          text('31 OCT 99   •   CAR '+id,147,84,18,'#302921',265,'monospace');
          for(let i=0;i<55;i++)rect(18+3.91*i,106,1+(i*id%11)*.24,41,'#342c28');
          dot(256,126,19,color);dot(256,126,16,'#eee4ca');
          text(id===581?'3':id===420?'2':'1',256,126,22,color,28);
          dot(3,42+id%98,5,'#64523f');c.restore();
        }
        if(name==='civic'){
          for(let i=0;i<6;i++){
            rect(1652+i*62,119,60,52,'#141319');
            text(String(i+1),1682+i*62,145,35,'#f3e7d0',45);
          }
          rect(1652,184,139,47,'#ad2617');text('PRESS',1721,207,32,'#fad3af',121);
          for(const [i,t] of ['RATE','WAIT','END'].entries()){
            rect(1802+76*i,184,74,40,'#121319');text(t,1839+76*i,204,22,'#ffd89a',63);
          }
          rect(1795,178,5,55,'#58f97b');
          rect(1652,236,371,43,'#0a1415');text('RX   •   BRIDGE',1838,258,34,'#fdd779',342,'monospace');
        }
        c.restore();
      }
      // The same material also carries the little things seen when looking
      // down: shift gate, rubber mats, a hand-labelled tape and paper slips.
      c.save();c.translate(0,2016);
      rect(0,0,size,288,'#181818');
      dot(137,141,126,'#9b9a92');dot(137,141,120,'#181717');
      text('1    3    5',137,81,36,'#efe6d2',176,'monospace');
      text('2    4    R',137,199,36,'#efe6d2',176,'monospace');
      for(const x of [68,135,202])rect(x,106,5,66,'#e6dccb');
      rect(68,135,138,5,'#e6dccb');
      // Recessed drainage ribs in the rubber mat. Keep tiny highlights
      // out of the bottom of the groove, where they alias at grazing angles.
      rect(292,10,427,265,'#24201c');rect(300,17,411,250,'#1e1a16');
      for(let k=0;k<27;k++){
        rect(310+15*k,26,5,230,'#141210');
        rect(315+15*k,26,2,230,'#27231e');
      }
      for(let k=0;k<5;k++)rect(314,39+49*k,384,4,'#1a1613');
      for(let k=0;k<1750;k++)rect(310+k*59%390,24+(k*29+k*k*7)%224,2,1,'#8c745333');
      for(const [i,line] of ['SIDE B   /   10.31.99','NORTHBOUND  •  MIX 2'].entries()){
        c.save();c.translate(744+i*407,20);
        rect(0,0,390,244,'#161615');rect(10,8,370,166,'#e3d9b6');
        rect(10,47,370,15,i?'#b12621':'#dd8038');
        rect(24,76,340,88,'#313135');
        text(line,191,28,26,'#192235',328,'monospace');
        rect(135,91,121,54,'#796446');rect(149,96,89,44,'#141517');
        for(const x of [82,308]){
          dot(x,119,34,'#0b0c10');dot(x,119,26,'#cac9b5');dot(x,119,17,'#1a181b');
          dot(x,207,9,'#969994');
        }
        text('C90   •   NORMAL',196,207,16,'#cdc9bd',158);c.restore();
      }
      c.restore();
    });
    atlas.anisotropy=4;
    const mat=own(new T.MeshBasicMaterial({map:atlas,color:0xc9c6be,side:T.DoubleSide,vertexColors:true}));
    // Use the plaza's existing six-face capture for the rear-view mirror.
    // A negative atlas coordinate reserves this pane without another pass.
    mat.onBeforeCompile=shader=>{
      Object.assign(shader.uniforms,{plazaImage:reflections.map,plazaReady:reflections.strength,plazaDay:reflections.sun||{value:.38}});
      shader.vertexShader='varying vec3 rearRay;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
        #include <begin_vertex>
        rearRay=vec3(-1.,0.,0.);
        if(uv.x<0.){
          vec3 fromEye=(modelMatrix*vec4(position,1.)).xyz-cameraPosition;
          vec3 axis=normalize(mat3(modelMatrix)*vec3(1.,uv.x+2.,uv.y));
          rearRay=reflect(fromEye,axis);
        }`);
      shader.fragmentShader='varying vec3 rearRay; uniform samplerCube plazaImage; uniform float plazaReady,plazaDay;\n'+
        shader.fragmentShader.replace('#include <map_fragment>',`
          #include <map_fragment>
          if(vMapUv.x<0.) {
            vec3 room=textureLod(plazaImage,normalize(rearRay),.45).rgb;
            diffuseColor.rgb=mix(vec3(.085,.087,.084),room*vec3(.55,.65,.69),plazaReady);
          }else if(vMapUv.y<.125){
            // Rubber mats, tapes and ferry slips sit below the window line.
            diffuseColor.rgb*=mix(vec3(.32,.31,.30),vec3(.88,.83,.77),plazaDay);
          }`);
    };
    return (model,name)=>{
      const row=names.indexOf(name)*288, pos=[],coords=[],idx=[];
      const controls=names.indexOf('civic')*288;
      const windows=[];
      let led;
      let powered=false,dynamic;
      // Vertex tint is per car. The texture, material and draw call stay
      // shared even when one car is on and the identical car beside it is off.
      const tint=[];
      function illuminate(first,r,g=r,b=g){
        for(let i=first;i<first+4;i++){
          if(dynamic)dynamic.setXYZ(i,r,g,b);
          else tint[i]=[r,g,b];
        }
        if(dynamic)dynamic.needsUpdate=true;
      }
      function accessory(on){
        powered=!!on;
        for(const {i} of windows)illuminate(i,powered?1.55:name==='taxi'?.71:.19);
      }
      function presets(x,y,z,spacing,lean=0){
        const w=spacing*.69;
        for(let i=0;i<6;i++)print(x,y,z+(i-2.5)*spacing,w,w*.74,1654+i*62,121,1710+i*62,169,lean,controls);
      }
      function ticket(x,y,z,angle){
        const source=names.indexOf(({taxi:'bmw',lexus:'lexus',pickup:'porsche'})[name])*288;
        const offset=pos.length;
        top(x,y,z,.084,.144,1731,120,2023,280,angle,source);
        if(name==='pickup')for(let i=offset;i<pos.length;i+=3)pos[i+1]+=.123*(pos[i]-x);
      }
      function press(x,y,z){
        top(x,y,z,.008,.02,1653,185,1790,230,0,controls);
      }
      function tariff(x,y,z){
        led=pos.length/3;
        // Tiny green receive lamp. Use the solid interior of the swatch.
        print(x+.001,y+.001,z+.116,.019,.004,1796,184,1798,216,0,controls);
        illuminate(led,.13);
        for(let i=0;i<3;i++)print(x,y,z+.036*i,.028,.012,1803+76*i,185,1875+76*i,223,0,controls);
      }
      if(name==='porsche'){
        const crest=model.children.find(m=>m.material?.name==='logo')?.material.map?.image;
        if(crest?.width&&paintSheet){
          // The original decal is stored upside-down with a wordmark below.
          const w=crest.width,h=crest.height;
          paintSheet.save();paintSheet.translate(1520,row+187);paintSheet.scale(1,-1);
          paintSheet.drawImage(crest,.259*w,.243*h,.482*w,.63*h,-33,-42,66,84);
          paintSheet.restore();atlas.needsUpdate=true;
        }
      }
      function print(x,y,z,w,h,u,v,r,b,lean=0,source=row){
        const first=pos.length/3;
        for(const [a,c] of [[-1,-1],[1,-1],[1,1],[-1,1]]){
          pos.push(x+lean*c*h*.5,y+c*h*.5,z+a*w*.5);
          if(u<0){
            // Aim the fixed mirror at the rear window from the driver's eye.
            // Both normal slopes fit in the unused negative UV quadrant.
            const [,belt,,seat,,top,track]=cabins[name];
            const dx=x-seat-.153,dy=y-Math.min(top-.115,belt+.18),dz=z+track;
            const range=Math.hypot(dx,dy,dz);
            coords.push(-2+(dy+.065*range)/(dx+range),(dz-.03*range)/(dx+range));
          }
          else coords.push((a<0?u:r)/size,1-(source+(c<0?b:v))/height);
        }
        idx.push(first,first+1,first+2,first,first+2,first+3);
        if(u===1411)windows.push({i:first,radio:true});
        if(name==='taxi'&&u===1652)windows.push({i:first,radio:false});
      }
      function finish(){
        const geo=own(new T.BufferGeometry());
        geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));
        geo.setAttribute('uv',new T.Float32BufferAttribute(coords,2));
        accessory(false);
        dynamic=new T.Float32BufferAttribute(Array.from({length:pos.length/3},(_,i)=>tint[i]||[1,1,1]).flat(),3);
        geo.setAttribute('color',dynamic);
        geo.setIndex(idx);const labels=new T.Mesh(geo,mat);
        const radio=windows.find(w=>w.radio);
        if(name==='taxi' && radio){
          const at=radio.i,uv=geo.attributes.uv;
          let last=false,lit=false;
          labels.onBeforeRender=()=>{
            const elapsed=performance.now()-callStart;
            const active=elapsed>=0 && elapsed<6200;
            const pulse=active && (elapsed%762<155||elapsed%762>241&&elapsed%762<406);
            const changed=last!==active;
            if(changed){
              last=active;
              for(let k=0;k<4;k++){
                const right=k===1||k===2;
                uv.setXY(at+k,(active?(right?2022:1653):(right?2030:1411))/size,
                  1-(active?controls+(k<2?278:237):row+(k<2?108:14))/height);
              }
              uv.needsUpdate=true;
            }
            if(changed || pulse!==lit){
              lit=pulse;
              illuminate(at,active?(pulse?2.2:1.02):powered?1.55:.71);
              if(led!==undefined)illuminate(led,pulse?4.8:.13);
            }
          };
        }
        labels.name='Dials and radio';model.add(labels);
      }
      function top(x,y,z,depth,w,u,v,r,b,angle=0,perCar=false){
        const first=pos.length/3,cs=Math.cos(angle),sn=Math.sin(angle);
        for(const [a,c] of [[-1,-1],[1,-1],[1,1],[-1,1]]){
          pos.push(x+cs*c*depth/2+sn*a*w/2,y,z+cs*a*w/2-sn*c*depth/2);
          coords.push((a<0?u:r)/size,1-((typeof perCar==='number'?perCar:perCar?row:2016)+(c<0?b:v))/height);
        }
        idx.push(first,first+1,first+2,first,first+2,first+3);
      }
      // Match the round instrument wells in the imported cars. Their planes
      // lean back, so project the existing atlas along the measured slope.
      function dial(x,y,z,d,i,lean){
        const first=pos.length/3,dy=d*.5/Math.hypot(1,lean);
        for(let k=-1;k<32;k++){
          const a=k<0?0:Math.cos(k*Math.PI/16),b=k<0?0:Math.sin(k*Math.PI/16);
          pos.push(x+lean*b*dy,y+b*dy,z+a*d*.5);
          if(i<0)coords.push((1520+56*a)/size,1-(row+187-56*b)/height);
          else coords.push((140+280*i+137*a)/size,1-(row+144-137*b)/height);
          if(k>=0)idx.push(first,first+1+k,first+1+(k+1)%32);
        }
      }
      // Conform the two worn shift diagrams to the original rounded
      // lever tops. The cap faces the driver, like the rubber moulding.
      function knob(x,y,z,R,column,small=false){
        const first=pos.length/3;
        for(let j=0;j<=3;j++)for(let i=0;i<20;i++){
          const a=i*Math.PI/10,dx=j/3*Math.cos(a),dz=j/3*Math.sin(a);
          if(!column){
            const r=small?.012:.018;
            pos.push(x+r*dx,y-(small?.0013:.00035)*(j/3)**2,z+r*dz);
            coords.push((137+dz*126)/size,1-(2016+141-126*dx)/height);
            if(j){
              const p=first+20*j+i,q=first+20*j+(i+1)%20;
              idx.push(p-20,q-20,p,q-20,q,p);
            }
            continue;
          }
          const f=dx*.0178,h=Math.sqrt(R*R-(.0178*j/3)**2);
          pos.push(x+.94*f-.341*h,y+.341*f+.94*h,z+.0178*dz);
          coords.push((column+dz*66)/size,1-(row+196-66*dx)/height);
          if(j){
            const p=first+20*j+i,q=first+20*j+(i+1)%20;
            idx.push(p-20,q-20,p,q-20,q,p);
          }
        }
      }
      // Leave real holes in the printed face where the two spindles sit.
      function tape(x,y,z,angle,tile){
        const cs=Math.cos(angle),sn=Math.sin(angle);
        function point(u,v,lift=0){
          const f=(122-v)*.067/244,r=(u-195)*.104/390;
          pos.push(x+cs*f+sn*r,y+lift,z+cs*r-sn*f);
          coords.push((tile+u)/size,1-(2036+v)/height);
          return pos.length/3-1;
        }
        for(const [left,upper,right,lower] of [[1,1,389,82],[1,156,389,243],[1,82,45,156],[119,82,271,156],[345,82,389,156]]){
          const a=point(left,upper),b=point(right,upper),c=point(right,lower),d=point(left,lower);
          idx.push(a,b,c,a,c,d);
        }
        for(const u of [82,308]){
          for(let i=0;i<=24;i++){
            const a=i*Math.PI/12,dx=Math.sin(a),dy=Math.cos(a),r=37/Math.max(Math.abs(dx),Math.abs(dy));
            const id=point(u+dx*r,119+dy*r);
            point(u+dx*23,119+dy*23);
            point(u+dx*23,119+dy*23,-.0021);
            if(i)idx.push(id-3,id-2,id,id-2,id,id+1,id-2,id-1,id+1,id-1,id+1,id+2);
          }
        }
      }
      return {print,finish,top,dial,knob,tape,presets,press,ticket,tariff,accessory,
        climate:(x,y)=>print(x,y,0,.196,.071,1656,129,2024,263,0,names.indexOf('volvo240')*288)};
    };
  }

  // One clock and one set of contact points for the pedals, gearbox, belt
  // and driver. All targets are expressed in the suspended shell's frame.
  const gate=[.315,.655,0], leverLength=.108, buckle=[.069,.568,-.126];
  const pedalSpec=[['throttle',-.218,.048,.099],['brake',-.36,.074,.066],['clutch',-.526,.071,.066]];
  function controls(t,braking=false){
    const phase=(a,b)=>ease(a,b,t),hold=(a,b,c,d)=>phase(a,b)*(1-phase(c,d));
    const belt=1-phase(14.15,14.62)+phase(43.74,44.20);
    const belting=hold(13.85,14.15,14.62,14.92)+hold(43.44,43.74,44.20,44.50);
    const shifting=hold(6.71,7.02,7.47,7.78)+hold(13.07,13.38,13.77,14.08)+
      hold(44.29,44.60,44.84,45.15)+hold(49.77,50.08,50.71,51.02);
    // Move through neutral before crossing each detent. Reverse uses the
    // lifted lockout to the left of first on the wagon's five-speed box.
    const dx=-.035*(1-phase(7.02,7.16)+hold(7.32,7.47,13.38,13.54))+
      .035*(hold(44.72,44.84,50.08,50.24)+phase(50.51,50.71));
    const dz=-.028*(hold(7.16,7.32,13.54,13.77)+phase(50.24,50.51))-
      .054*hold(44.60,44.72,50.24,50.51);
    const knob=[gate[0]+dx,gate[1]+Math.sqrt(leverLength**2-dx**2-dz**2),dz];
    // Keep the tab in front of the jacket before dipping into the socket.
    const draw=ease(0,.84,belt), dip=ease(.81,1,belt);
    const tongue=[-.145+.234*draw+.303*Math.sin(Math.PI*draw)-.02*dip,
      .84-.182*draw+.071*Math.sin(Math.PI*draw)-.09*dip,
      -.609+.483*draw];
    const press=braking?1:Math.max(.74*hold(6.06,6.36,9.12,9.47),hold(11.9,13.77,14.72,14.95),
      hold(44.20,44.47,44.81,45.07),hold(47.36,48.1,50.72,50.98));
    const clutching=hold(6.76,7.01,7.47,7.85)+hold(12.98,13.37,13.81,14.21)+
      hold(44.22,44.57,44.98,45.48)+hold(49.46,49.94,50.79,51.48);
    const gas=(1-press)*(1-clutching)*(.42*(1-phase(5.71,6.05))+.15*hold(9.68,9.98,11.47,11.90)+
      .32*hold(45.21,45.69,47.08,47.36)+.57*phase(50.98,51.68));
    const pedal=(i,p)=>[.639+.026*p,.122-.009*p,pedalSpec[i][1]];
    return {belt,belting,buckle,tongue,shifting,knob,press,clutching,gas,
      throttle:pedal(0,gas),brake:pedal(1,press),clutch:pedal(2,clutching)};
  }

  // Two continuous lengths of webbing. The upper run turns over the
  // shoulder; the lap run stays below the diagonal and returns to the sill.
  const harnesses=new WeakMap();
  function restraint(T,own,make,model){
    const mount=make(model,'Driver belt anchors');
    mount.pad('#302e2d',-.173,1.212,-.644,.065,.074,.052);
    mount.disc('#8b8780',-.173,1.222,-.617,.02,.004,.02,Math.PI/2);
    mount.pad('#171619',-.173,1.201,-.61,.068,.025,.016);
    mount.pad('#484347',-.012,.451,-.614,.058,.089,.019);
    mount.disc('#858481',-.012,.445,-.601,.023,.01,.023,Math.PI/2);
    mount.finish();
    const tab=make(model,'Sliding latch plate');
    tab.pad('#252327',0,0,0,.019,.037,.063);
    tab.block('#514c4b',.009,.003,0,.003,.011,.048);
    tab.block('#b5b3ab',0,-.027,0,.004,.028,.025);
    tab.block('#3a3939',0,-.031,0,.005,.011,.012);
    const plate=tab.finish();
    const geo=own(new T.BufferGeometry()),colors=[],indices=[],N=36;
    const edge=[-.023,-.021,-.020,0,.020,.021,.023],stride=edge.length;
    const pos=new T.BufferAttribute(new Float32Array((N+1)*2*stride*3),3);
    geo.setAttribute('position',pos);
    for(let i=0;i<2;i++)for(let j=0;j<=N;j++)for(let k=0;k<stride;k++){
      const index=(i*(N+1)+j)*stride+k, shade=k===1||k===5?.076:k===3?.034:.019;
      colors.push(shade,shade*.96,shade*.94);
      if(k&&j)indices.push(index-stride-1,index-stride,index,index,index-1,index-stride-1);
    }
    geo.setIndex(indices);
    geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));
    const material=own(new T.MeshStandardMaterial({vertexColors:true,roughness:.84,side:T.DoubleSide}));
    const mesh=new T.Mesh(geo,material);mesh.name='Driver three-point webbing';model.add(mesh);
    const sample=new T.Vector3(),tangent=new T.Vector3(),width=new T.Vector3();
    const anchor=[-.173,1.201,-.61],foot=[-.012,.486,-.614];
    const shoulder=[[-.071,1.087,-.605],[.058,1.047,-.586],[.157,1.013,-.548],[.207,.965,-.479],
      [.205,.9,-.377],[.236,.79,-.305],[.244,.723,-.255],[.199,.675,-.181]];
    const lap=[[.098,.604,-.607],[.175,.66,-.561],[.229,.695,-.483],[.257,.719,-.374],
      [.246,.70,-.271],[.213,.671,-.203],[.157,.635,-.152]];
    const run=(i,from,via,to,s,guide)=>{
      // Take up the excess from the tongue end, preventing slack from
      // projecting across the empty seat. Recompute only on belt motion.
      const start=new T.Vector3(...from),end=new T.Vector3(...to);
      const pts=via.map((p,j)=>{
        const a=(j+1)/(via.length+1),goal=new T.Vector3(...p);
        if(guide&&!i){
          goal.addScaledVector(guide,[.23,.69,.82,.55,.28,.1,.04,0][j]);
          if(j<3)goal.z-=Math.max(0,guide.z)*.76;
        }
        // Feed the lap section of the strap through the moving plate.
        if(i){
          const floor=goal.y;
          goal.lerp(end,1-ease(.04,.93,s));
          goal.y=Math.min(goal.y,floor+.027);
        }
        return start.clone().lerp(end,a).lerp(goal,ease(.015+.31*a,.35+.51*a,s));
      });
      const path=new T.CatmullRomCurve3([start,...pts,end]);
      for(let j=0;j<=N;j++){
        const u=j/N;
        path.getPoint(u,sample);path.getTangent(u,tangent);
        if(i)width.set(1-s,s,-.37*s);
        else width.set(1-s,.64*s*ease(.21,.55,u),s);
        width.addScaledVector(tangent,-width.dot(tangent)).normalize();
        for(let k=0;k<stride;k++){
          const w=edge[k];
          pos.setXYZ((i*(N+1)+j)*stride+k,sample.x+w*width.x,sample.y+w*width.y,sample.z+w*width.z);
        }
      }
    };
    let previous;
    const offset=new T.Vector3();
    return {plate,update({belt,tongue},guide){
      if(previous===belt&&(!guide||offset.distanceToSquared(guide)<.000001))return;
      previous=belt;
      if(guide)offset.copy(guide);
      plate.position.set(...tongue);plate.rotation.y=(1-belt)*Math.PI*.5;
      run(0,anchor,shoulder,tongue,belt,guide);run(1,foot,lap,tongue,belt);
      pos.needsUpdate=true;geo.computeVertexNormals();geo.computeBoundingSphere();
    }};
  }

  function hardware(T,own,make,model){
    const {plate,update}=restraint(T,own,make,model);
    const lever=make(model,'Manual selector');
    lever.disc('#817e75',0,.051,0,.015,.098,.015);
    lever.disc('#2e2928',0,.078,0,.026,.022,.026);
    lever.pad('#332c29',0,leverLength,0,.058,.06,.059);
    lever.disc('#7f7967',0,.137,0,.041,.003,.041);
    lever.disc('#171717',0,.139,0,.037,.002,.037);
    for(const z of [-.009,0,.009])lever.block('#d6c69e',0,.1403,z,.014,.0006,.0013);
    lever.block('#d6c69e',0,.1403,0,.0013,.0006,.019);
    lever.block('#d6c69e',.0065,.1403,-.013,.0013,.0006,.008);
    const selector=lever.finish();selector.position.set(...gate);
    const stem=new T.Vector3(),axis=new T.Vector3(0,1,0);
    const pedals=pedalSpec.map(([id,z,width,h])=>{
      const shoe=make(model,'Suspended '+id);
      shoe.pad('#171719',.009,.001,0,.017,h,width,0,0,-.56);
      for(let j=-2;j<=2;j++)shoe.block('#55524e',.002+.0053*j,.0085*j,0,.004,.003,width-.009,0,0,-.56);
      shoe.block('#666460',.045,.12,0,.017,.249,.017,0,0,-.22);
      shoe.disc('#343331',.07,.238,0,.031,.046,.03,Math.PI/2);
      return shoe.finish();
    });
    const parts=[selector,plate,...pedals];
    let reflection,images;
    const guide=new T.Vector3(),rest=new T.Vector3(.055,1.061,-.539);
    let current;
    const follow=(x,y,z)=>update(current,guide.set(x,y,z).sub(rest));
    return (t,car,body)=>{
      const state=current=controls(t,car?.braking);
      if(car&&state.belt>0)harnesses.set(car,follow);
      update(state);
      stem.set(...state.knob).sub(selector.position).normalize();
      selector.quaternion.setFromUnitVectors(axis,stem);
      pedals.forEach((mesh,i)=>{
        mesh.position.set(...state[pedalSpec[i][0]]);
        mesh.rotation.z=.104*[state.gas,state.press,state.clutching][i];
      });
      if(body!==reflection){
        reflection=body;images=body&&parts.map(p=>body.getObjectByName(p.name));
      }
      images?.forEach((m,i)=>{if(m){m.position.copy(parts[i].position);m.quaternion.copy(parts[i].quaternion)}});
    };
  }

  function cabin(make,model,name,travelling,door,light,labels) {
    const [,belt,dash,seat,back,top,track]=cabins[name];
    const sports=name==='porsche', volvo=name==='volvo240';
    const c=make(model,'Passenger compartment');
    engineBay(c,name,false,travelling);
    const {pad,block,ring,oval}=c;
    const [, , , ,leather,trim]=trimSpec[name],charcoal='#17181b';
    const piping=sports?'#dbb68c':volvo?'#c7b696':name==='lexus'?'#d8c4a5':'#888682';
    const chrome='#96999b', soot='#0e1012';
    const width=track*3.58, base=belt-.41, span=dash-back;
    block('#0e0f11',(dash+back)/2,travelling?.036:base-.095,0,span,.11,width);
    if(travelling){
      block('#1e1d1b',.317,.31,-.748,.974,.139,.122);
      block('#575854',.316,.38,-.754,.882,.012,.05);
      block('#2f2d2c',-.113,.309,-.349,.296,.118,.52);
    }
    // A carpeted bulkhead and transmission tunnel seal the footwell.
    block('#1d1d1d',dash+.083,belt-.337,0,.099,.504,width);
    for(const side of [-1,1]){
      const matX=(seat+dash)/2+.137,matY=travelling?.099:base-.031;
      block('#262424',matX,matY,side*track,.374,.011,.401);
      labels.top(matX,matY+.007,side*track,.365,.395,293,11,718,274);
    }
    const automatic=name==='taxi'||name==='lexus'||name==='bmw';
    const pedals=automatic?[[.101,.05],[-.042,.11]]:[[.107,.049],[-.005,.071],[-.12,.066]];
    if(!travelling)for(const [offset,padWidth] of pedals){
      const z=-track+offset;
      block('#575658',dash-.07,base+.156,z,.019,.199,.02,0,0,-.29);
      block('#141416',dash-.105,base+.065,z,.024,offset>.1?.122:.077,padWidth,0,0,-.25);
      for(let j=-2;j<=2;j++)block('#46464a',dash-.12+j*.003,base+.065+j*.012,z,.004,.004,padWidth-.015);
    }
    if(travelling){
      // Bridge the 33.5 mm gap between the floor pan and lower
      // firewall. The overlap stays behind the depressed pedals.
      block('#1d1d1d',dash+.083,.213,0,.099,.303,width);
      block('#19191a',dash+.041,.064,0,.101,.054,width+.071);
      for(const side of [-1,1]){
        block('#212021',dash-.137,.207,side*width*.5,.487,.312,.046);
        block('#1a1919',dash-.049,.203,side*.113,.264,.281,.028);
      }
      block('#222225',(dash+seat)/2,.255,0,dash-seat,.34,.218);
      block('#2a2828',.715,.371,-.37,.045,.046,.431);
    }
    block('#222225',(dash+seat)/2,base-.046,0,dash-seat,.122,.256);
    // Rear window seam measured on each source shell. Close the boot
    // behind the bench, never across the front face of the upholstery.
    const tail=({volvo240:-1.563,bmw:-1.68,lexus:-1.75,taxi:-1.86,porsche:-1.71,civic:-1.995,pickup:-.322})[name];
    const ledge=back-.083, shelf=belt-.027, inset=width*.487;
    if(name!=='pickup'){
      const deck=(tail+ledge)*.5;
      block('#191a1c',deck,shelf-.057,0,ledge-tail,.114,width*.994);
      pad('#363638',deck,shelf-.011,0,ledge-tail,.022,width*.982);
      block('#151619',back-.031,shelf-.264,0,.114,.524,width*1.015);
      const glassBase=({volvo240:1.024,bmw:.956,lexus:1.006,taxi:1.067,porsche:.936,civic:.962})[name];
      const finish=glassBase-shelf;
      // Return the package tray up to the rubber seal, masking the lamp
      // housings through the rear window from the driver's eye.
      const rim=tail+(sports?.225:.162);
      block('#28282a',rim,shelf+finish*.5-.016,0,.039,finish-.012,width*.804);
      pad('#151618',rim,glassBase-.023,0,.042,.016,width*.804);
      for(const side of [-1,1]){
        pad('#232324',rim+.056,shelf+finish*.316,side*width*.42,.13,finish*.68,.088);
        if(volvo){
          // Continuous tapered parcel-shelf return under the C-pillar.
          pad('#292826',rim+.063,shelf+finish*.335,side*width*.443,.158,finish*.80,.125);
          block('#262422',rim+.033,shelf+.007,side*width*.412,.168,.025,.17);
        }
      }
      block('#222224',back-.024,shelf-.016,0,.127,.039,width*.99);
      for(const side of [-1,1]){
        const z=side*inset;
        // Continue the rear quarter to the heel of the glass. The short
        // inner strip catches the edge of the parcel shelf in profile.
        block('#1b1a1a',(tail+back)/2,shelf-.193,z,back-tail,.384,.071);
        pad(trim,(tail+back)/2,belt-.024,z,back-tail,.042,.062);
        if(volvo&&side<0&&!travelling)continue;
        const speaker=side*width*.288,grille=deck+(sports?.055:.025);
        c.disc('#161719',grille,shelf+.002,speaker,.124,.005,.124);
        c.disc('#343434',grille,shelf+.005,speaker,.109,.004,.109);
        if(!light)for(let i=-5;i<=5;i++)block('#141416',grille+i*.009,shelf+.007,speaker,.004,.001,2*Math.sqrt(.051**2-(i*.009)**2));
      }
      // Contiguous rear squab, a narrower centre panel and a pair of
      // compressible rolls. A 911 has its shallow folding rear buckets.
      const seatBase=base+(sports?.011:.046);
      const height=sports?.372:.45;
      const backY=seatBase+height*.5;
      pad(trim,back+.199,seatBase,0,sports?.365:.476,.121,width*.966);
      pad(trim,back+.057,backY,0,.155,height,width*.969,0,0,.242);
      pad(leather,back+.129,backY-.02,0,.037,height*.844,width*.141,0,0,.242);
      for(const side of [-1,1]){
        const z=side*width*.254;
        pad(leather,back+.097,backY,z,.127,height,.375*width,0,0,.242);
        pad(leather,back+.221,seatBase+.042,z,sports?.31:.402,.077,.38*width);
        for(let i=-2;i<=2;i++){
          const w=z+i*.053;
          const cloth=volvo&&i%2?'#907e6a':leather;
          pad(cloth,back+.158,backY-.02,w,.021,height*.745,.051,0,0,.242);
          pad(cloth,back+.258,seatBase+.078,w,sports?.21:.29,.012,.051);
          if(volvo&&!light){
            block('#655649',back+.169,backY-.018,w-.023,.002,height*.63,.002,0,0,.242);
            block('#655649',back+.258,seatBase+.084,w-.023,.244,.001,.002);
          }
        }
        if(!sports){
          for(const d of [-.062,.062])c.disc(chrome,back+.009,belt+.077,z+d,.012,.093,.012);
          pad(leather,back+.012,belt+.135,z,.125,.124,.241,0,0,.12);
          if(volvo)for(const s of [-1,1]){
            pad('#726250',back+.013,belt+.135,z+s*.093,.119,.126,.004,0,0,.12);
          }
        }
        pad('#242327',back+.212,seatBase+.088,side*.118,.058,.049,.041,0,0,-.28);
        pad('#932719',back+.213,seatBase+.11,side*.118,.038,.009,.031,0,0,-.28);
      }
    }else block('#191b1c',back+.034,belt-.27,0,.068,.455,width);
    const cards={};
    for(const side of [-1,1]){
      const z=track*side;
      if(volvo){
        latch(c,-.825,side,false);
        if(door && side>0) latch(c,.021,side,true);
      }
      // Driver's runners are one notch back. Fit the seat to the loaded
      // pelvis and let the shoulders sit between the shallower side rolls.
      const loadedSeat=travelling&&side<0,rest=loadedSeat?-.17:seat;
      const seatY=loadedSeat?.31:base,rake=loadedSeat?.084:.161;
      pad(leather,loadedSeat?.072:seat+.115,seatY,z,loadedSeat?.506:.47,.115,.465);
      pad(leather,rest,belt-.158,z,.128,.523,.455,0,0,rake);
      if(loadedSeat){
        pad(leather,-.129,.454,z,.137,.245,.454,0,0,rake);
        pad(trim,-.131,.313,z,.115,.169,.46);
        for(const edge of [-1,1]){
          c.disc('#31302c',-.112,.347,z+edge*.228,.068,.019,.068,Math.PI/2);
          block('#181818',.079,.155,z+edge*.141,.536,.044,.038);
        }
      }
      // Raised stitched centre panels leave the headrest and bolsters
      // clear of the window seals. The parked wagon has ribbed cloth.
      const ribs=volvo?7:sports?5:4;
      const latchY=loadedSeat?.404:seatY;
      pad(trim,seat+.13,seatY-.073,z,.481,.103,.468);
      block(soot,seat+.151,seatY-.144,z,.351,.06,.309);
      for(const s of [-1,1]){
        pad(leather,seat+.143,seatY+.036,z+s*.196,.411,.091,.076);
        block(piping,seat+.142,seatY+.081,z+s*.194,.323,.003,.003);
        // The piping follows the same superellipsoid as the upholstered
        // back. Let the last two centimetres fall under its rounded edge.
        const seam=t=>{
          const y=t*.186, x=.064*Math.pow(1-Math.abs(y/.2615)**(2/.45)-(.128/.2275)**(2/.45),.45/2)-.005*t**6;
          return [rest+x*Math.cos(rake)-y*Math.sin(rake),belt-.158+x*Math.sin(rake)+y*Math.cos(rake)];
        };
        const count=light?4:8;
        let [ax,ay]=seam(-1);
        for(let j=1;j<=count;j++){
          const [bx,by]=seam(2*j/count-1);
          block(piping,(ax+bx)/2,(ay+by)/2,z+s*.128,.003,Math.hypot(bx-ax,by-ay)+.0005,.0027,0,0,Math.atan2(ax-bx,by-ay));
          ax=bx;ay=by;
        }
      }
      for(let j=0;j<ribs;j++){
        const a=z+((j+.5)/ribs-.5)*.246;
        pad(leather,rest+.064,belt-.148,a,.026,.368,.232/ribs,0,0,rake);
        // A feathered welt terminates under the front roll. Lower the
        // central flutes along the footprint of a loose cassette.
        const loaded=side===1 && Math.abs(a-z-.015)<.066 && !travelling;
        if(loaded){
          pad(leather,seat+.179,seatY+.056,a,.314,.008,.235/ribs);
          for(const dir of [-1,1])pad(leather,seat+.179+dir*.104,seatY+.057,a,.11,.012,.233/ribs);
        }else pad(leather,seat+.179,seatY+.057,a,.314,.012,.235/ribs);
      }
      block(soot,seat+.082,latchY+(loadedSeat?.02:.076),z-side*.244,.049,loadedSeat?.243:.131,.037,0,0,-.14);
      const latchZ=z-side*.244;
      pad('#2c2b2b',seat+.091,latchY+.14,latchZ,.047,.012,.038);
      block('#080909',seat+.102,latchY+.146,latchZ,.007,.001,.028);
      for(const e of [-1,1])block('#656058',seat+.102+.0043*e,latchY+.1466,latchZ,.001,.001,.028);
      pad('#b02b1a',seat+.085,latchY+.146,latchZ,.017,.008,.029);
      labels.press(seat+.085,latchY+.1503,latchZ);
      const neck=top-.18;
      for(const e of [-1,1])block(chrome,rest-.044,(belt+neck)/2,z+e*.069,.011,neck-belt+.035,.011);
      pad(leather,rest-.059,neck,z,.127,.187,.249,0,0,.117);
      if(!light || sports || volvo){
        for(const end of [-1,1]){
          pad(leather,rest+(loadedSeat?.021:.035),belt-.126,z+end*.18,loadedSeat?.137:.153,.38,.101,0,0,.174);
          block(piping,rest+.001,neck+.008,z+end*.084,.002,.097,.002,0,0,.117);
        }
        block(trim,rest-.056,belt+.057,z,.057,.009,.166,0,0,.161);
      }
      // Overlap the lower trim with the carpeted floor and the rear shelf.
      // Otherwise the outside of the shell reads through the quarter panel.
      const movingSide=door&&side<0;
      const end=movingSide?-.17:travelling?dash:seat;
      const card=travelling?c:make(model,side<0?'Front door left':'Front door right');
      cards[side]=card;
      const face=side*width*.495;
      block('#24232a',(back+end)/2,belt-.241,face,end-back,.517,.045);
      block(trim,(back+end)/2,belt-.017,face,end-back,.047,.067);
      block('#1c1e20',(back+end)/2,belt-.019,face+.037*side,end-back,.043,.077);
      if(!movingSide){
        const middle=(back+seat)*.5;
        pad(trim,middle,belt-.165,face-side*.021,seat-back,.213,.037);
        pad(leather,middle+.035,belt-.172,face-side*.033,(seat-back)*.77,.126,.035);
        pad(trim,middle+.036,belt-.223,face-side*.056,.305,.04,.061);
      }
      if(!travelling||side>0){
        // Anchor each guide to the imported B-pillar. Return the webbing
        // down the outboard side of the seat, past a free sliding tongue.
        const [offset,outer]=({porsche:[-.122,.638],volvo240:[-.14,.664],bmw:[-.255,.625],
          taxi:[-.099,.732],lexus:[-.246,.687],civic:[-.125,.643],pickup:[-.134,.687]})[name];
        const a=seat+offset,b=top-.178,inner=side*(outer-.054);
        pad('#282728',a,b+.011,side*(outer-.02),.065,.074,.052);
        c.disc('#686765',a,b+.021,side*(outer-.047),.02,.004,.02,Math.PI/2);
        block('#0e0f12',a,b-.006,inner,.067,.026,.016);
        if(sports){
          // A coupe's long doors put the pillar behind the seat. Route
          // the belt through a leather keeper on the outside shoulder.
          const path=[[a,b-.005,inner],[-.339,.906,side*.518],[-.308,.819,side*.518],[-.253,.518,side*.518]];
          for(let i=1;i<path.length;i++){
            const [x,y,z]=path[i-1],[X,Y,Z]=path[i];
            const angle=Math.atan2(X-x,y-Y),rise=Math.atan2(z-Z,Math.hypot(x-X,y-Y));
            const length=Math.hypot(x-X,y-Y,z-Z),twist=i===1?0:-side*.46;
            block('#292831',(x+X)/2,(y+Y)/2,(z+Z)/2,.003,length+.003,.045,rise,twist,angle,'ZXY');
            if(i>1&&!light)for(const edge of [-1,1]){
              const dx=Math.sin(twist)*edge*.019+.0016;
              block('#555251',(x+X)/2+dx*Math.cos(angle),(y+Y)/2+dx*Math.sin(angle),
                (z+Z)/2+edge*.019*Math.cos(twist),.0008,length,.001,rise,twist,angle,'ZXY');
            }
          }
          pad(trim,-.336,.893,side*.519,.048,.023,.061,0,-side*.39,.28);
          block('#694e41',-.274,.508,side*.516,.072,.029,.055);
          pad('#18191a',-.282,.704,side*.517,.019,.031,.061,0,-side*.46,.183);
          block(chrome,-.266,.678,side*.512,.004,.041,.027,0,-side*.46,.183);
          block('#252629',-.263,.673,side*.51,.003,.013,.013,0,-side*.46,.183);
        }else{
          const loop=(x,y,X,Y,tint,w,d,dz=0)=>{
            block(tint,(x+X)/2,(y+Y)/2,inner+side*dz,w,Math.hypot(X-x,Y-y)+.0008,d,0,0,Math.atan2(x-X,Y-y));
          };
          const bx=seat+.036,by=base+.074;
          loop(bx,by,a,b-.005,'#303036',.046,.003);
          if(!light){
            for(const s of [-1,1])loop(bx+s*.019,by,a+s*.019,b-.005,'#545457',.0013,.001,-.0017);
          }
          block(trim,bx,by,inner,.066,.038,.039);
          const X=a*.65+bx*.35,Y=(b-.005)*.65+by*.35;
          const tilt=Math.atan2(bx-a,b-.005-by);
          pad('#1a1a20',X,Y,inner-side*.004,.064,.036,.014,0,0,tilt);
          block(chrome,X+.008,Y-.027,inner-side*.013,.027,.034,.003,0,0,tilt);
          block('#2f3236',X+.009,Y-.03,inner-side*.015,.012,.01,.001,0,0,tilt);
        }
      }
      if(name==='taxi'){
        // Cover the bright inner door top, below the glass bead.
        block('#272527',(back+end)/2,belt-.021,side*(width*.5+.041),end-back,.057,.124);
        if(!travelling)card.block('#272527',(seat+dash)/2,belt-.021,side*(width*.5+.041),dash-seat,.057,.124);
      }
    }
    // A separate inner sill, armrest, latch, lock and speaker for each
    // front door. The arriving sedan carries these on its moving hinge.
    for(const sign of [-1,1]){
      const z=sign*(width*.495-.03),center=(seat+dash)*.5;
      if(door && sign<0)continue;
      const card=cards[sign];
      const {block,pad}=card;
      if(!travelling){
        const face=sign*width*.495;
        block('#24232a',center,belt-.241,face,dash-seat,.517,.045);
        block(trim,center,belt-.017,face,dash-seat,.047,.067);
        block('#1c1e20',center,belt-.019,face+.037*sign,dash-seat,.043,.077);
        if(volvo)latch(card,.021,sign,true);
        c.block(trim,(back+seat)/2,belt-.076,z,seat-back,.082,.014);
      }
      block(trim,travelling?(back+dash)/2:center,belt-.076,z,travelling?span:dash-seat,.082,.014);
      pad(leather,center,belt-.198,z-sign*.007,dash-seat,.164,.04);
      pad(trim,center-.062,belt-.215,z-sign*.049,.391,.063,.079);
      // Recess the release against a dark pocket. The rocker hinges on
      // its short transverse pin and leaves space for a gloved fingertip.
      const key=center+.013;
      pad(soot,center-.049,belt-.183,z-sign*.049,.183,.008,.049);
      pad('#363636',center-.083,belt-.18,z-sign*.049,.095,.005,.031);
      pad('#0d0e10',center-.083,belt-.178,z-sign*.049,.082,.004,.021);
      card.disc('#737478',key,belt-.179,z-sign*.049,.009,.039,.009,Math.PI/2);
      pad('#3b3c3b',key,belt-.176,z-sign*.049,.042,.008,.026,0,0,.116);
      for(const side of [-1,1])block('#cccabe',key+.009,belt-.1706,z-sign*.049+side*.003,.001,.001,.009,0,side*.79,.116);
      pad('#38393c',center+.061,belt-.086,z-sign*.015,.145,.054,.043);
      pad('#101113',center+.061,belt-.086,z-sign*.03,.129,.042,.017);
      block('#252326',center+.109,belt-.086,z-sign*.046,.021,.031,.028);
      pad(chrome,center+.062,belt-.081,z-sign*.051,.103,.014,.012,0,-sign*.13);
      block('#545459',center+.063,belt-.088,z-sign*.051,.096,.004,.012,0,-sign*.13);
      block(soot,center+.199,belt-.277,z-sign*.035,.119,.094,.018);
      for(let j=0;j<7;j++)block('#585753',center+.199,belt-.313+j*.012,z-sign*.046,.108,.003,.006);
      block('#242427',center,belt-.355,z-sign*.021,dash-seat,.17,.059);
      block(trim,seat+.038,belt-.017,z,.012,.052,.013);
      block(soot,seat+.038,belt+.01,z,.022,.015,.026);
      if(!travelling)card.finish();
    }
    const skin=sports?'#242021':volvo?'#32302c':name==='pickup'?'#40342c':'#25272a';
    // Dark cowl under the glass, return below the dash, glove box and vents.
    const end=sports?1.026:volvo?1.155:name==='pickup'?1.427:1.299;
    block('#151718',(end+dash-.09)/2,belt-.062,0,end-dash+.09,.097,width*1.01);
    block('#141617',end-.069,belt-.156,0,.115,.278,width*.975);
    // Keep the deep engine compartment behind the glass seam.
    if(!sports){
      block('#13151a',dash+.206,belt-.007,0,.094,.048,width*.957);
      if(volvo)block('#19181a',dash+.296,belt+.016,0,.161,.045,width*.928);
    }
    for(const sign of [-1,1]){
      const z=sign*track*.88;
      block('#101013',dash+.106,belt-.012,z,.059,.007,.447);
      for(let j=0;j<4;j++)block('#444446',dash+.084+j*.014,belt-.008,z,.003,.003,.419);
      for(let j=0;j<7;j++)block('#28282a',dash+.105,belt-.007,z+(j-3)*.063,.052,.006,.004);
    }
    pad(skin,dash-.011,belt-.155,0,.388,.259,width);
    block(skin,dash-.131,belt-.119,0,.153,.193,width*.945);
    block(trim,dash-.213,belt-.134,0,.018,.049,width*.924);
    block(soot,dash-.21,belt-.223,track,.015,.111,.38);
    block(skin,dash-.223,belt-.223,track,.017,.103,.371);
    block('#696566',dash-.232,belt-.197,track,.007,.012,.085);
    for(const z of [0,width*.395]){
      const w=z===0?.237:.093;
      block(soot,dash-.222,belt-.075,z,.039,.081,w);
      for(let j=0;j<6;j++)block('#47494a',dash-.243,belt-.103+j*.011,z,.008,.004,w-.011);
      for(const s of [-1,1])block('#292a2d',dash-.247,belt-.074,z+w*.212*s,.009,.064,.007);
      block(chrome,dash-.251,belt-.069,z,.008,.007,.024);
    }
    const hub=dash-(travelling?.354:sports?.374:.323),y=belt-(travelling?.105:.078),clockY=belt-.033;
    const pod=sports?.379:.336;
    pad(skin,dash-.074,clockY-.012,-track,.279,.174,pod+.032);
    block(soot,dash-.202,clockY-.011,-track,.043,.138,pod);
    pad(skin,dash-.169,clockY+.064,-track,.171,.031,pod+.011);
    // Place all five pivots inside the driver's sight cone between the
    // steering rim and the upper spoke, with the two smaller gauges outboard.
    const sizes=sports?[.04,.061,.078,.061,.04]:[.04,.061,.072,.048,.041];
    let edge=-track-(sizes.reduce((a,b)=>a+b,0)+.016)/2;
    for(let i=0;i<5;i++){
      const s=sizes[i],z=edge+s/2,dy=clockY-.004*Math.abs(i-2);
      c.disc('#343436',dash-.231,dy,z,s+.0015,.005,s+.0015,0,0,Math.PI/2);
      labels.dial(dash-.234,dy,z,s,i,0);
      edge+=s+.004;
    }
    c.disc('#28272a',hub+.091,y-.033,-track,.084,.19,.084,0,0,Math.PI/2-.326);
    for(const side of [-1,1]){
      block(soot,hub+.058,y-.016,-track+side*.112,.016,.014,.133,.13*side);
      block('#272526',hub+.058,y-.005,-track+side*.167,.023,.024,.063,.13*side);
    }
    // 1990s four-spoke squib, wagon safety pad, and fleet wheel with
    // two broad horn switches. Keep their upper profile under the dials.
    const bmw=name==='bmw',taxi=name==='taxi';
    if(!travelling){
      const grip=volvo?.94:taxi?1.06:bmw?1.18:1;
      ring(volvo?'#37312a':'#191819',hub,y,-track,grip,1,1,0,0,-.305);
      for(const side of [-1,1]){
        const slope=bmw?-.165:taxi?.232:volvo?.049:.123;
        const center=bmw?-.004:taxi?.003:volvo?-.014:.008;
        pad('#2c2b2a',hub+center*.3,y+center,-track+side*.096,.041,volvo?.066:bmw?.033:.04,.128,side*slope,0,-.305);
        if(taxi||volvo){
          pad('#171719',hub-.023+center*.3,y+center,-track+side*.117,.009,volvo?.033:.024,.058,side*slope,0,-.305);
          block('#757066',hub-.028+center*.3,y+center,-track+side*.117,.002,.002,.025,side*slope,0,-.305);
        }else block(sports?chrome:'#434443',hub-.022,y+center+.002,-track+side*.103,.008,.012,.074,side*slope,0,-.305);
        if(bmw||volvo)pad('#262527',hub-.022,y-.074,-track+side*(bmw?.071:.058),.032,.133,.039,-side*(bmw?.69:.481),0,-.305);
      }
      if(!bmw&&!volvo)for(const s of sports?[-1,1]:[0])
        pad('#28282b',hub-.031,y-.109,-track+s*.034,.033,.118,taxi?.057:.033,s*-.212,0,-.305);
      if(bmw){
        c.disc('#272629',hub-.018,y-.002,-track,.117,.066,.117,0,0,Math.PI/2-.305);
        c.disc('#181719',hub-.048,y+.008,-track,.077,.008,.077,0,0,Math.PI/2-.305);
      }else pad('#282829',hub-.019,y,-track,.068,volvo?.109:.111,sports?.117:volvo?.185:taxi?.145:.162,0,0,-.305);
      labels.dial(hub-.057,y+.003,-track,.042,-1,.307);
      labels.print(hub-.064,y-.025,-track,.054,.007,1435,249,1605,266,.307);
    }
    const consoleX=dash-.259;
    block(soot,dash-.221,belt-.232,0,.074,.228,.231);
    block('#464546',consoleX,belt-.161,0,.011,.066,.213);
    labels.print(consoleX-.006,belt-.148,0,.152,.024,1411,14,2030,108);
    for(let i=0;i<6;i++)block('#18191a',consoleX-.009,belt-.177,(i-2.5)*.023,.011,.013,.018);
    for(const z of [-.092,.092])c.disc(soot,consoleX-.012,belt-.155,z,.029,.019,.029,0,0,Math.PI/2);
    labels.presets(consoleX-.0148,belt-.177,0,.023);
    labels.climate(consoleX-.0006,belt-.238);
    for(let k=-1;k<2;k++){
      const z=.065*k;
      c.disc('#67625b',consoleX-.002,belt-.238,z,.051,.013,.051,0,0,Math.PI/2);
      c.disc('#222124',consoleX-.011,belt-.238,z,.044,.015,.044,0,0,Math.PI/2);
      block('#dfd1b1',consoleX-.02,belt-.227,z,.003,.013,.003,.42*k);
    }
    pad('#252527',seat+.298,base+.024,0,.565,.156,.194);
    block(trim,seat+.302,base+.102,0,.445,.012,.16);
    if(name==='taxi'){
      // The fleet car leaves room for the driver's radio between the
      // seats. Its automatic selector pivots at the steering column.
      block(chrome,hub+.085,y-.033,-track+.131,.012,.014,.195,.192);
      pad(soot,hub+.089,y-.053,-track+.246,.038,.028,.092,.192);
      pad('#171818',seat+.333,base+.119,0,.245,.032,.149);
      block('#313136',seat+.329,base+.136,0,.194,.004,.114);
      // Speaker slots, sprung cradle and corded push-to-talk handset.
      pad('#19191b',seat+.336,base+.142,.022,.161,.015,.067);
      for(let j=0;j<11;j++)block('#08090b',seat+.268+j*.012,base+.15,.022,.006,.003,.05);
      for(const e of [-1,1]){
        pad('#515055',seat+.326+e*.057,base+.155,-.037,.017,.032,.06);
        pad('#0f1011',seat+.326+e*.047,base+.172,-.037,.033,.032,.055);
      }
      pad('#252428',seat+.326,base+.17,-.037,.12,.026,.043);
      pad('#8a3320',seat+.321,base+.181,-.054,.049,.008,.011);
      for(let i=0;i<4;i++)block(soot,seat+.364+i*.006,base+.188,-.037,.002,.002,.033);
      for(let i=0;i<14;i++)c.disc('#1a191c',seat+.39+i*.005,base+.17-i*.004,-.037,.013,.006,.013,0,0,.91);
      block(soot,seat+.459,base+.11,-.037,.014,.029,.014);
    }else if(automatic){
      block('#181818',seat+.351,base+.111,0,.197,.02,.104);
      block(chrome,seat+.351,base+.122,0,.184,.004,.087);
      block('#111012',seat+.351,base+.125,0,.177,.005,.079);
      block('#08080a',seat+.351,base+.129,.009,.157,.005,.023);
      for(let j=0;j<22;j++)pad('#3d3939',seat+.277+j*.007,base+.131,.009,.0068,.003,.019);
      for(let k=0;k<6;k++)block(k?'#b7ab93':'#e56537',seat+.415-.025*k,base+.13,-.006,.002,.002,.006);
      labels.top(seat+.351,base+.129,-.023,.154,.024,1653,129,1711,263,0,true);
      block(chrome,seat+.408,base+.168,.009,.018,.08,.015);
      pad(trim,seat+.407,base+.214,.009,.049,.049,.085);
      pad('#0a0a0b',seat+.407,base+.213,-.034,.036,.028,.014);
      pad('#736e68',seat+.407,base+.213,-.042,.027,.015,.01);
      pad(chrome,seat+.408,base+.135,.009,.018,.004,.026);
    }else{
      block('#131313',seat+.351,base+.111,0,.14,.016,.103);
      for(let k=0;k<4;k++)pad('#232225',seat+.35,base+.125+k*.012,0,.127-k*.02,.022,.1-k*.016);
      if(!travelling){
        block(chrome,seat+.344,base+.187,0,.02,.085,.018,0,0,.13);
        pad('#292324',seat+.337,base+.235,0,.058,.06,.059);
        c.disc('#766e60',seat+.337,base+.264,0,.039,.003,.039);
        labels.knob(seat+.337,base+.266,0,0,0);
      }
    }
    // A tape on the seat follows the local seat base, not the car roof.
    if(!travelling){
      const slip=name==='taxi'||name==='pickup'||name==='lexus';
      const x=seat+.178,z=track+.015,h=base+.068;
      const angle=volvo?.29:sports?-.313:.127;
      if(slip){
        block('#b1a795',x,h-.004,z,.084,.003,.144,0,angle);
        labels.ticket(x,h-.0021,z,angle);
      }else{
        const place=(f,r)=>[x+Math.cos(angle)*f+Math.sin(angle)*r,z+Math.cos(angle)*r-Math.sin(angle)*f];
        block('#514438',x,h-.0047,z,.069,.00075,.107,0,angle);
        block('#151519',x,h+.0007,z,.062,.0103,.105,0,angle);
        labels.tape(x,h+.008,z,angle,sports?744:1151);
        for(const u of [82,308]){
          const [X,Z]=place(.00082,(u-195)*.104/390);
          c.disc('#aaa694',X,h+.006,Z,.01245,.001,.01245);
          c.disc('#090a0d',X,h+.0066,Z,.009,.0005,.009);
          if(!light)for(let j=0;j<6;j++){
            const a=j*Math.PI/3;
            block('#bdb9a3',X+Math.cos(a)*.004,h+.0069,Z-Math.sin(a)*.004,.002,.0006,.0014,0,a);
          }
        }
        // The dark tape faces out between two end rollers.
        for(const s of [-1,1]){
          const [X,Z]=place(-.029,s*.044);
          block('#262526',X,h+.0007,Z,.009,.013,.017,0,angle);
        }
        for(const Y of [-.0036,.0068]){
          const [X,Z]=place(-.0315,0);
          block('#2c2b2c',X,h+Y,Z,.005,.002,.077,0,angle);
        }
        const [X,Z]=place(-.0311,0);
        block('#4b2c22',X,h+.001,Z,.0006,.0038,.068,0,angle);
      }
    }
    if(!taxi){
      for(let i=0;i<4;i++)pad(i===3?'#191919':'#282628',seat+.089+i*.002,base+.111+i*.01,-.055,.087-i*.011,.021,.047-i*.004);
      pad('#151516',seat+.16,base+.155,-.055,.148,.03,.032,0,0,.102);
      for(let i=0;i<3;i++)c.disc('#292625',seat+.133+i*.006,base+.152,-.055,.031,.003,.031,0,0,Math.PI/2+.102);
      c.disc('#8c8a81',seat+.236,base+.163,-.055,.016,.014,.016,0,0,Math.PI/2+.102);
    }
    block('#212121',dash-.291,top-.081,0,.021,.091,.02,0,0,.25);
    pad('#252426',dash-.291,top-.114,0,.041,.073,.235);
    labels.print(dash-.313,top-.114,0,.214,.057,-1,0,0,0);
    if(name==='taxi'){
      c.disc('#131316',dash-.148,belt-.008,.028,.089,.029,.089);
      c.disc('#656463',dash-.148,belt+.01,.028,.047,.018,.047);
      pad('#26231d',dash-.148,belt+.067,.028,.129,.099,.198);
      labels.print(dash-.215,belt+.078,.028,.166,.059,1652,128,2028,265);
      for(let i=0;i<3;i++)pad('#121215',dash-.212,belt+.036,-.031+i*.036,.015,.017,.032);
      labels.tariff(dash-.22,belt+.036,-.031);
      pad('#194427',dash-.212,belt+.037,.085,.006,.009,.025);
      const trail=[[.092,.055,.12],[.069,.039,.158],[.051,.002,.163],[.051,-.022,.163]];
      for(let i=1;i<trail.length;i++){
        const [a,b,d]=trail[i-1],[p,q,r]=trail[i];
        c.disc('#131314',dash-(a+p)/2,belt+(b+q)/2,(d+r)/2,.007,Math.hypot(p-a,q-b,r-d)+.001,.007,
          Math.atan2(d-r,b-q),0,Math.atan2(a-p,Math.hypot(q-b,r-d)),'ZXY');
      }
    }
    labels.finish();
    if(volvo && !travelling){
      // The red parcel and torch are clues on top of the shelf. Centre
      // them between the headrests so the quarter glass stays clear.
      const z=-.093,stash=back-.155;
      // Contents of the wagon clue, on the parcel shelf.
      pad('#87281d',stash-.042,shelf+.027,z,.177,.054,.088,0,.28,.02);
      pad('#84241f',stash-.002,shelf+.023,z+.045,.071,.047,.038,0,-.54,.06);
      block('#a78e74',stash-.098,shelf+.035,z+.018,.041,.03,.088,0,.28,.02);
      c.disc('#ce9620',stash-.036,shelf+.017,z+.16,.034,.051,.034,Math.PI*.5);
      c.disc('#242122',stash-.036,shelf+.017,z+.185,.035,.005,.035,Math.PI*.5);
    }
    c.finish();
  }

  // Project the wiper shoes onto the stock curved glass, including its
  // compound slope at the A-pillars. Fixed parts stay in park in dry weather.
  function wipers(T,own,model,showers,travelling) {
    const mesh=model.children.find(m=>m.name==='Cabin glass');
    if(!mesh)return;
    const g=mesh.geometry,p=g.attributes.position,ids=g.index.array;
    const faces=[];
    for(let k=0;k<ids.length;k+=3){
      const a=ids[k],b=ids[k+1],c=ids[k+2];
      if(Math.min(p.getX(a),p.getX(b),p.getX(c))<.385 ||
        Math.max(Math.abs(p.getZ(a)),Math.abs(p.getZ(b)),Math.abs(p.getZ(c)))>.715)continue;
      const x=p.getX(a),y=p.getY(a),z=p.getZ(a);
      const ay=p.getY(b)-y,az=p.getZ(b)-z,by=p.getY(c)-y,bz=p.getZ(c)-z;
      const det=ay*bz-az*by;
      if(Math.abs(det)<1e-7)continue;
      const dx=p.getX(b)-x,ex=p.getX(c)-x;
      faces.push((Y,Z)=>{
        const u=((Y-y)*bz-(Z-z)*by)/det,v=((Z-z)*ay-(Y-y)*az)/det;
        return u>=-.001 && v>=-.001 && u+v<=1.001?x+u*dx+v*ex:null;
      });
    }
    if(!faces.length)return;
    const curve=(Y,Z)=>{
      for(const at of faces){const x=at(Y,Z);if(x!==null)return x;}
      return .904-1.16*(Y-.992)-.32*Z*Z;
    };
    const shape=own(new T.BufferGeometry()),indices=[];
    const segments=8;
    const points=new T.BufferAttribute(new Float32Array(2*3*2*(segments+1)*3),3);
    for(let i=0;i<6;i++){
      for(let j=0;j<segments;j++){
        const a=2*(i*(segments+1)+j);
        indices.push(a,a+1,a+2,a+1,a+3,a+2);
      }
    }
    shape.setAttribute('position',points);shape.setIndex(indices);
    const rubber=own(new T.MeshBasicMaterial({color:0x111415,side:T.DoubleSide}));
    const blades=new T.Mesh(shape,rubber);
    blades.name='Synchronized wipers';
    shape.boundingSphere=new T.Sphere(new T.Vector3(.7,1.17,0),.92);
    model.add(blades);
    let last=-1;
    function sweep(angle){
      if(angle===last)return;
      last=angle;
      let i=0;
      const s=Math.sin(angle),c=Math.cos(angle);
      for(const pivot of [-.049,.541]){
        // Rubber shoe, spring arm and pressure bridge.
        for(const [start,end,span,lift,offset] of [[.061,.551,.008,.008,0],[-.016,.33,.007,.017,-.015],[.21,.384,.011,.014,0]]) {
          for(let k=0;k<=segments;k++){
            const r=start+(end-start)*k/segments;
            for(const side of [-1,1]){
              const offsetY=offset*(1-k/segments)+side*span;
              const y=1.014+.625*(r*s+offsetY*c),z=pivot-r*c+offsetY*s;
              points.setXYZ(i++,curve(y,z)+lift,y,z);
            }
          }
        }
      }
      points.needsUpdate=true;
    }
    sweep(.034);
    if(travelling) return route=>{
      const t=route<14?route:route>45?route-45:0;
      const phase=Math.min(1,(t%1.75)/1.13);
      sweep(.034+(showers.value>.38?1.073*Math.sin(Math.PI*phase)**2:0));
    };
  }

  function prepareDriver(make,model,door,wipe,rig){
    const actor=make(model,'Driver at wheel'), {pad,oval}=actor;
    const jacket='#985a24', skin='#925c42',cap='#37443c';
    pad(jacket,.085,.845,-.382,.228,.475,.38,0,0,.112);
    pad('#41392c',.107,1.022,-.391,.228,.111,.308);
    oval(skin,.153,1.155,-.39,.19,.232,.166);
    oval(skin,.229,1.13,-.39,.078,.045,.035);
    oval(cap,.117,1.203,-.39,.212,.167,.201);
    oval(cap,.123,1.201,-.39,.227,.078,.207,0,0,-.094);
    for(const side of [-1,1])pad('#ccb07b',.125,.912,-.39+side*.183,.15,.023,.121,0,0,.5);
    for(const side of [-1,1]){
      oval(skin,.115,1.126,-.39+side*.086,.042,.064,.021);
      oval('#31201a',.239,1.163,-.39+side*.036,.007,.01,.018);
      pad(jacket,.144,.85,-.39+side*.179,.145,.295,.112,0,0,.52);
      pad(jacket,.278,.811,-.39+side*.166,.27,.118,.113,0,0,.368);
      oval(skin,.393,.879,-.39+side*.144,.092,.1,.067);
    }
    const driver=actor.finish();
    const skinning=make(door,'Vinyl door card');
    skinning.pad('#3a3531',.33,.669,-.754,.9,.514,.092);
    skinning.pad('#5a5147',.33,.688,-.694,.467,.082,.06);
    // Armrest pull and recessed pocket below the release lever.
    skinning.block('#191819',.333,.728,-.697,.196,.022,.068);
    for(const x of [.249,.417])skinning.block('#383532',x,.757,-.682,.023,.051,.062);
    skinning.pad('#6c6659',.333,.778,-.652,.188,.022,.026);
    skinning.block('#262521',.334,.91,-.746,.84,.055,.058);
    skinning.block('#adab9b',.51,.818,-.702,.13,.03,.013);
    skinning.block('#8c2714',-.088,.513,-.701,.052,.03,.013);
    latch(skinning,.021,-1,true);
    skinning.finish();
    return (route,mirror,live,car)=>{
      rig(route,car,mirror?.body);
      wipe?.(route);
      const t=Math.min(route-15,43.6-route);
      const angle=window.GosterCedarRiver?.doorPose(t)??0;
      door.parent.rotation.y=angle;
      driver.visible=!live && t<0;
      const turn=ease(-.64,-.05,t);
      driver.rotation.y=.31*turn;
      driver.position.set(.037*turn,0,-.009*turn);
      if(mirror){
        mirror.hinge.rotation.y=angle;
        mirror.driver.visible=!live&&t<0;
        mirror.driver.position.copy(driver.position);
        mirror.driver.quaternion.copy(driver.quaternion);
      }
    };
  }

  function create({THREE:T,own,texture,light,reflections,models}) {
    // These are optional subsets of the original vehicles, before the
    // exterior-only visibility pass. The glass stays on the matching shell.
    // Share the source geometry, textures and materials across parked copies.
    const interiors=new Map();
    const sourceMaterials={pickup:['plastic'],civic:['Black_MAT']};
    async function prepare(name){
      const expected=sourceMaterials[name];
      if(!models?.model || !expected || interiors.has(name))return;
      const key='cabin-'+name;
      const source=await models.model(T,key).catch(()=>null);
      if(!source)return;
      const node=source.getObjectByName(key);
      if(node?.children.length!==expected.length ||
        !expected.every((material,i)=>node.children[i].isMesh && node.children[i].material.name===material)){
        source.userData.dispose();
        return;
      }
      own({dispose:source.userData.dispose});
      // Preserve every factory image and its original UVs. Both imports
      // use one material for the whole cabin, including seats and carpets.
      const civic=name==='civic';
      const lining=own(node.children[0].material.clone());
      if(civic)lining.color.setRGB(.052,.058,.069);
      lining.customProgramCacheKey=()=>civic?'motor-civic-trim':'motor-pickup-trim';
      lining.onBeforeCompile=shader=>{
        Object.assign(shader.uniforms,{
          cabNap:{value:make.grain},cabSky:reflections.sun||{value:.45},
          cabCivic:{value:civic?1:0}
        });
        shader.vertexShader='varying vec3 cabPoint,cabNormal;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
          #include <begin_vertex>
          cabPoint=position;cabNormal=normal;
        `);
        shader.fragmentShader='varying vec3 cabPoint,cabNormal; uniform sampler2D cabNap; uniform float cabSky,cabCivic;\n'+
          shader.fragmentShader.replace('#include <roughnessmap_fragment>',`
            #include <roughnessmap_fragment>
            vec3 p=cabPoint;
            if(cabCivic<.5){
              // The factory skin uses two flat circles on the console.
              // Cut the openings in the original instead of stacking a
              // second console above it. Keep the lower tray intact.
              float cupR=length(vec2(abs(p.x-.493)-.063,p.z-.0066));
              if(p.y>.673 && p.y<.715 && cupR<.047)discard;
              if(cupR<.064&&p.y>.683&&p.y<.705)diffuseColor.rgb=mix(vec3(.082,.064,.043),diffuseColor.rgb,smoothstep(.051,.064,cupR));
              if(abs(p.z)>.68 && abs(p.z)<.76){
                // A routed rounded rectangle and longitudinal grain,
                // conforming to the stock door instead of a floating card.
                vec2 xy=p.xy-vec2(.627,.994);
                vec2 corner=abs(xy)-vec2(.307,.022);
                float r=length(max(corner,0.))+min(0.,max(corner.x,corner.y));
                vec2 grip=abs(xy-vec2(.17,.0))-vec2(.027,.007);
                float edge=length(max(grip,0.))+min(0.,max(grip.x,grip.y));
                float mask=(1.-smoothstep(.027,.03,r))*smoothstep(.023,.027,edge);
                float groove=xy.y*1250.+7.*sin(18.*xy.x+xy.y*17.)+sin(67.*xy.x+xy.y*137.);
                float figure=sin(groove*.192)+.31*sin(groove)+.7*sin(groove*.63);
                float grain=texture2D(cabNap,p.xy*vec2(.89,6.2)).r-.68;
                float bevel=smoothstep(.021,.027,r)+1.-smoothstep(.025,.029,edge);
                vec3 veneer=vec3(.175,.077,.026)*(1.+.172*figure+.7*grain);
                veneer=mix(veneer,vec3(.27,.18,.095),.77*bevel);
                diffuseColor.rgb=mix(diffuseColor.rgb,veneer,mask);
                roughnessFactor=mix(roughnessFactor,.38,mask);
              }
            }
            float seat=1.-smoothstep(.215,.335,abs(p.x-(cabCivic>.5?-.15:.35)));
            seat*=1.-smoothstep(.175,.29,abs(abs(p.z)-.38));
            float floorY=cabCivic>.5?.318:.509;
            float carpet=1.-smoothstep(floorY-.033,floorY+.026,p.y);
            carpet*=smoothstep(.10,.22,abs(p.z));
            float textile=max(seat,carpet);
            vec3 axis=abs(cabNormal);
            vec2 coord=axis.y>axis.x && axis.y>axis.z ? p.xz : axis.x>axis.z ? p.zy : p.xy;
            float nap=texture2D(cabNap,coord*3.21).r-.74;
            diffuseColor.rgb*=1.+nap*mix(.17,.64,textile);
            roughnessFactor=mix(max(.46,roughnessFactor*.84),.84+.105*carpet,textile);
            roughnessFactor=clamp(roughnessFactor+.135*nap,.3,.99);
            if(cabCivic>.5){
              // Cool softbox from the windows. Keep shadows under the dash
              // and contrast around the wheel spokes at the driver's eye.
              float viewSky=smoothstep(.32,1.16,p.y)*(.64+.36*cabNormal.y);
              diffuseColor.rgb*=mix(vec3(.83,.94,1.08),vec3(1.22,1.26,1.31),seat);
              diffuseColor.rgb*=1.-.48*carpet;
              totalEmissiveRadiance+=vec3(.009,.014,.022)*(.17+.83*cabSky)*(.23+viewSky);
            }
          `).replace('#include <metalnessmap_fragment>',`
            #include <metalnessmap_fragment>
            metalnessFactor*=1.-.95*textile;
            if(cabCivic>.5){
              // Satin inlay follows the original Honda centre embossing.
              vec3 delta=cabPoint-vec3(.242,.835,-.3367);
              if(abs(delta.x-.6*delta.y)<.004 && abs(delta.y)<.024 && abs(delta.z)<.026){
                float arm=abs(abs(delta.z)-(.0109+.15*delta.y))-.00215;
                float stem=max(abs(delta.y+.001)-.0015,abs(delta.z)-.011);
                float radius=length(delta.zy*vec2(1.,1.169));
                float width=min(max(min(arm,stem),radius-.0195),abs(radius-.0248)-.00085);
                float satin=1.-smoothstep(-.0006,.00035,width);
                diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.25,.27,.29),satin);
                metalnessFactor=mix(metalnessFactor,.64,satin);
                roughnessFactor=mix(roughnessFactor,.33,satin);
              }
            }
          `);
      };
      node.children[0].material=lining;
      interiors.set(name,node);
    }
    const make=builder(T,own,light,texture), panel=instruments(T,own,texture,reflections);
    const glazing = new Map();
    function glassFor(name){
      if(glazing.has(name))return glazing.get(name);
      const look=own(window.GosterStoreMaterials.body(T,
        {name:'window',color:0x152127,roughness:.102,metalness:0,side:T.DoubleSide,
          map:null,normalMap:null,metalnessMap:null,roughnessMap:null},
        {gloss:false,wet:!light,reflections,defrost:name==='volvo240'}));
      look.transparent=true;
      look.depthWrite=false;
      look.envMapIntensity=.32;
      glazing.set(name,look);
      return look;
    }

    // Face the cross-drilled iron discs and centre caps with one shared draw.
    // The 911's existing bonnet badge supplies the small hub crests.
    function brakes(model) {
      const crest=model.children.find(m=>m.material?.name==='logo')?.material.map?.image;
      if(!crest || !crest.width)return;
      const map=texture(512,512,c=>{
        c.translate(256,256);
        c.fillStyle='#56585a';c.fillRect(-256,-256,512,512);
        const ring=(r,width,ink)=>{
          c.beginPath();c.arc(0,0,r,0,Math.PI*2);
          c.lineWidth=width;c.strokeStyle=ink;c.stroke();
        };
        for(let i=125;i<256;i+=2)ring(i,2,'hsl(34,5%,'+(43+8*Math.cos(i*13.72))+'%)');
        for(let k=0;k<24;k++){
          c.rotate(Math.PI/12);
          for(let j=0;j<4;j++){
            const x=j*j*1.46,y=149+28*j;
            c.fillStyle='#bcb8b1';c.beginPath();c.arc(x,y,5,0,Math.PI*2);c.fill();
            c.fillStyle='#161517';c.beginPath();c.arc(x,y-1,4,0,Math.PI*2);c.fill();
          }
        }
        ring(130,4,'#333');ring(250,5,'#393634');
        ring(50,100,'#252628');ring(96,4,'#131416');ring(92,3,'#b7b2a8');
        c.scale(1,-1);c.drawImage(crest,-82,-91,164,164);
      });
      const material=own(new T.MeshStandardMaterial({map,metalness:.55,roughness:.42,envMapIntensity:.68}));
      const p=[],n=[],uv=[],ids=[];
      for(const side of [-1,1])for(const front of [false,true]){
        const x=front?(side>0?1.15996:1.23358):-1.24468;
        const z=front?(side>0?.74822:-.74047):.75095*side;
        const s=front?-.33066:0,c=front?.94375:1;
        for(const cap of [false,true]){
          const depth=side*(cap?(front?.058:.061):(front?.008:.009));
          const radius=cap?.035:front?.172:.157;
          const seg=cap?24:48;
          for(let i=0;i<=seg;i++){
            const a=2*Math.PI*i/seg,dx=Math.cos(a),dy=Math.sin(a),id=p.length/3;
            for(const f of [cap?0:.54,1]){
              const along=dx*radius*f*side,r=f*(cap?.194:.5);
              p.push(x+c*along+s*depth,.329+radius*dy*f,z-s*along+c*depth);
              n.push(side*s,0,side*c);
              uv.push(.5+r*dx,.5+r*dy);
            }
            if(i)ids.push(id-2,id-1,id+1,id-2,id+1,id);
          }
        }
      }
      const g=own(new T.BufferGeometry());
      for(const [label,data] of [['position',p],['normal',n],['uv',uv]])
        g.setAttribute(label,new T.Float32BufferAttribute(data,label==='uv'?2:3));
      g.setIndex(ids);model.add(new T.Mesh(g,material));
    }

    // The original meshes range from shared material atlases (BMW and
    // Volvo) to tyres with their own surface. Coordinates are measured at
    // axle level, not in world space, so the markings roll with the wheel.
    // [surface, front X, rear X, front track/2, rear track/2, centre Y,
    //  outer radius, bead seat, half width, texture strip, front steer]
    const fitment={
      porsche:['rubber',1.19677,-1.24468,.74434,.75095,.329,.329,.261,.136,0,-.337],
      volvo240:['parts',1.43372,-1.18324,.67888,.67888,.31522,.31522,.206,.095,1,0],
      bmw:['parts',1.411,-1.173,.722,.722,.306,.308,.222,.106,2,0],
      taxi:['wheels_and_parts.001',1.595,-1.354,.827,.827,.345,.345,.204,.128,3,0],
      civic:['Tire_MAT.001',1.225,-1.409,.719,.753,.296,.303,.214,.13,4,0],
      lexus:['Material.018',1.421,-1.257,.75,.75,.315,.322,.268,.153,5,0],
      pickup:['plastic.001',1.591,-1.154,.795,.796,.343,.346,.218,.141,6,0]
    };
    // One shared mould atlas. Each strip wraps around one size. The last
    // strip contains the original-style pressed centre cap markings.
    let mould;
    function sidewalls(){
      if(mould)return mould;
      mould=texture(2048,1024,c=>{
        c.fillStyle='#808080';c.fillRect(0,0,2048,1024);
        const rows=[
          ['SPORT   RADIAL','ZR 20    XL'],
          ['ALL SEASON','185 / 70 R 14  •  88 T'],
          ['TOURING','205 / 55 R 16  •  91 V'],
          ['CITY  TOURING','225 / 70 R 15  •  M+S'],
          ['ROAD  SPORT','205 / 45 R 17  •  88 W'],
          ['SPORT  SERIES','ZR 20    XL']
        ];
        c.textAlign='center';c.textBaseline='middle';
        for(let i=0;i<rows.length;i++){
          c.save();c.translate(0,128*i+64);
          function label(str,x,y,font,width){
            c.font=font;
            c.fillStyle='#272727';c.fillText(str,x+1,y+2,width);
            c.fillStyle='#dadada';c.fillText(str,x-1,y-2,width);
            c.fillStyle='#9d9d9d';c.fillText(str,x,y,width);
          }
          for(const edge of [-43,-35,31,42]) {
            c.fillStyle='#585858';c.fillRect(0,edge+2,2048,2);
            c.fillStyle='#999999';c.fillRect(0,edge,2048,2);
          }
          for(let j=0;j<256;j++){
            c.fillStyle=j%4?'#8f8f8f':'#5b5b5b';
            c.fillRect(j*8,-49,3,j%4?5:11);
          }
          label(rows[i][0],968,-1,'900 39px Arial',360);
          label(rows[i][1],1399,0,'900 24px Arial',310);
          label('TUBELESS   •   STEEL BELTED',375,0,'bold 21px Arial',357);
          label('OUTSIDE',1815,0,'900 29px Arial',177);
          label('DOT  RD  H6P',678,1,'bold 17px Arial',128);
          c.fillStyle='#979797';
          for(let j=0;j<12;j++) c.fillRect(1560+j*10,-17,3,33);
          c.restore();
        }
        for(let k=0;k<2;k++){
          c.save();c.translate(128+k*256,896);
          medallion(c,k);
          c.restore();
        }
      });
      return mould;
    }

    // The two distance levels of a parked car share its paint and rubber.
    // Wrap each shared material once, including both levels of the phone taxi.
    const signedDoors=new WeakSet(), recessedIndicators=new WeakSet();
    const dressedTyres=new WeakSet(), treadCache=new WeakMap();
    function tyres(material,profile,travelling){
      if(dressedTyres.has(material))return;
      dressedTyres.add(material);
      const [,front,rear,fw,rw,cy,r,bead,half,row,angle]=profile;
      const compile=material.onBeforeCompile,stamp=sidewalls();
      material.customProgramCacheKey=()=>'motors-radial-v3';
      material.onBeforeCompile=(shader,renderer)=>{
        compile.call(material,shader,renderer);
        Object.assign(shader.uniforms,{
          rubberStamp:{value:stamp},loadedTyre:{value:travelling?0:1},
          axles:{value:new T.Vector4(front,rear,fw,rw)},
          section:{value:new T.Vector4(cy,r,bead,half)},
          tread:{value:new T.Vector4(row,Math.cos(angle),Math.sin(angle),row===0?72:56)}
        });
        // Compress the contact patch in object space. The rotating wagon
        // uses its untouched wheel positions and steering pivots.
        shader.vertexShader='uniform float loadedTyre; uniform vec4 axles;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
          #include <begin_vertex>
          if(loadedTyre>.5 && position.y<.09 && abs(position.z)>.45){
            vec2 wheel=position.x>0.?axles.xz:axles.yw;
            if(abs(position.x-wheel.x)<.284 && abs(abs(position.z)-wheel.y)<.174){
              float weight=1.-smoothstep(.009,.055,position.y);
              transformed.y=max(.0003,position.y-.0105*weight);
              float bulge=smoothstep(.001,.024,position.y)*(1.-smoothstep(.024,.085,position.y));
              transformed.z+=.0038*bulge*clamp((abs(position.z)-wheel.y)*12.,-1.,1.)*sign(position.z);
            }
          }
        `);
        shader.fragmentShader=shader.fragmentShader
          .replace('uniform vec4 gmPaint;',`uniform vec4 gmPaint;
            uniform sampler2D rubberStamp;
            uniform vec4 axles, section, tread;`)
          .replace('#include <normal_fragment_begin>',`
            float side=sign(vGm.z), row=tread.x;
            bool front=vGm.x>0.;
            vec2 axle=vGm.xz-(front?vec2(axles.x,side*axles.z):vec2(axles.y,side*axles.w));
            if(row==0. && front) axle-=vec2(-.03681*side,.00387);
            if(row==6. && front) {
              // Use the two actual front wheel centres. The artist baked
              // different steer angles and offsets into left and right.
              axle=vGm.xz-(side>0.?vec2(1.592,.787):vec2(1.66,-.785));
              float steer=side>0.?-.2893:-.2572;
              vec2 rot=vec2(cos(steer),sin(steer));
              axle=mat2(rot.x,rot.y,-rot.y,rot.x)*axle;
            }
            if(row==1.) axle.y+=.0021;
            if(row==2.) axle.y+=.003;
            if(row==4.) axle.y+=front?.008:.011;
            if(front&&row!=6.)axle=mat2(tread.y,tread.z,-tread.z,tread.y)*axle;
            vec2 q=vec2(axle.x*side,vGm.y-section.x);
            float r=length(q), track=abs(axle.y)/section.w;
            float wall=(r-section.z)/(section.y-section.z);
            float heightRubber=0.;
            vec3 treadSlope=vec3(0.);
            float mm=max(length(dFdx(q)),length(dFdy(q)));
            float fine=1.-smoothstep(.0025,.009,mm);
            bool inWheel=track<1.085 && r<section.y+.016;
            if(inWheel && wall>-.015 && row==6.){
              // The pickup's knobby tyre has its own sidewall, tread and
              // normal map on the body atlas. Only change its surface finish.
              float crown=smoothstep(.75,.968,wall)*(1.-smoothstep(.58,.96,track));
              float mud=smoothstep(.54,.93,track)*(1.-crown);
              diffuseColor.rgb*=mix(vec3(.77,.80,.86),vec3(.38,.43,.48),crown);
              diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.083,.069,.053),.12*mud);
              roughnessFactor=mix(.77,.54-.12*gmRain,crown)+.041*mud;
              metalnessFactor=0.;
            }else if(inWheel && wall>-.015){
              float phase=atan(q.x,q.y)*.15915494+.5;
              float lod=clamp(log2(max(1.,mm*1240.)),0.,4.);
              float sidewall=textureLod(rubberStamp,vec2(phase,1.-(row+clamp(.86-wall*.87,.06,.94))*.125),lod).r;
              float shoulder=smoothstep(.64,.925,wall);
              float bite=smoothstep(.01,.72,track);
              float pitch=phase*tread.w;
              float line=fract(pitch+track*track*1.23+.24*track)-.5;
              float edge=abs(line);
              float aa=min(.168,mm*21.+.017);
              float cut=(1.-smoothstep(.086-aa,.086+aa,edge))*bite;
              float channel=min(abs(track-.193),abs(track-.611));
              cut=max(cut,1.-smoothstep(.021,.059,channel));
              float siping=abs(fract(pitch*2.+.5+track*3.37)-.5);
              cut=max(cut,(1.-smoothstep(.013,.073,siping))*bite*.38);
              cut*=shoulder*fine;
              float grain=fract(52.982*fract(dot(floor(vec2(phase*2600.,wall*128.+track*185.)),vec2(.06711,.00584))));
              float relief=mix((sidewall-.216)*2.6,0.,shoulder)*fine;
              // Derive the faces of the tread channels in axle space.
              // Differentiating a hard mask in screen space produces
              // flickering 2x2 highlights on the outer shoulder.
              float bevel=sign(line)*(1.-smoothstep(.018,.125,abs(edge-.089)))*bite;
              float groove=track-(track<.402?.193:.611);
              float lip=sign(groove)*(1.-smoothstep(.012,.062,abs(abs(groove)-.046)));
              vec2 tangent=vec2(q.y*side,-q.x)/max(.05,r);
              vec3 slopeLocal=vec3(tangent*bevel*.21,sign(axle.y)*(lip*.29+bevel*.15));
              if(front)slopeLocal.xz=mat2(tread.y,-tread.z,tread.z,tread.y)*slopeLocal.xz;
              treadSlope=normalMatrix*slopeLocal*shoulder*fine;
              heightRubber=relief*.0005;
              float residue=1.+.085*(grain-.5)*fine+.096*sin(phase*37.699);
              vec3 carbon=mix(vec3(.036,.037,.038),vec3(.029,.029,.028),shoulder);
              diffuseColor.rgb=carbon*residue*clamp(1.+relief,.46,1.65)*(1.-cut*.77);
              metalnessFactor=0.;
              roughnessFactor=.709+cut*.15-.138*gmRain+.035*(grain-.5)*fine;
            }else if(inWheel && (row==1. || row==2.) && track>.29){
              float cap=row==1.?.053:.038;
              if(r<cap){
                vec2 at=vec2((row-.5)*.125,.125)+q/cap*vec2(.0625,.125);
                diffuseColor.rgb=textureLod(rubberStamp,at,clamp(log2(max(1.,mm*128./cap)),0.,5.)).rgb;
                metalnessFactor=.23;roughnessFactor=.295;
              }else{
                float ring=(.5+.5*sin(r*670.))*fine;
                float wear=1.-smoothstep(.0,.009,abs(r-section.z+.006));
                diffuseColor.rgb*=vec3(.87,.89,.91)*(.91+.085*ring-.23*wear);
                metalnessFactor=row==1.?.28:.51;
                roughnessFactor=(row==1.?.458:.37)+.044*ring+.15*wear;
              }
            }
            #include <normal_fragment_begin>`)
          .replace('#include <normal_fragment_maps>',`vec3 castNormal=normal;
            #include <normal_fragment_maps>
            if(inWheel && wall>.4 && row==6.){
              float edge=smoothstep(.49,.81,wall)*smoothstep(.31,.61,track);
              vec3 shoulder=normalize(vec3(q.x*side,q.y,sign(axle.y)*smoothstep(.5,.96,track)*.54));
              if(front){
                float steer=side>0.?-.2893:-.2572;
                vec2 rot=vec2(cos(steer),sin(steer));
                shoulder.xz=mat2(rot.x,-rot.y,rot.y,rot.x)*shoulder.xz;
              }
              // The source mesh splits each notch into two hard wedges.
              // Suppress their tangential highlights under the tread lip,
              // preserving the atlas normal on the flat central tread.
              vec3 radial=normalize(normalMatrix*shoulder);
              float notch=1.-smoothstep(.66,.91,dot(castNormal,radial));
              float groove=notch*smoothstep(.52,.80,wall)*smoothstep(.14,.35,track);
              normal=normalize(mix(normal,radial,max(edge*.63,groove*.94)));
              diffuseColor.rgb=min(diffuseColor.rgb,vec3(mix(.77,.085,edge)))*(1.-.54*groove);
              roughnessFactor=mix(roughnessFactor,.89,groove);
            }
            if(inWheel && wall>-.015 && row!=6.){
              // Do not layer the old embossed tyre branding over the new mould.
              normal=normalize(mix(normal,castNormal,.95)-treadSlope);
            }
            // A screen-space surface gradient turns the grooves into
            // actual shading relief under the changing plaza lights.
            vec3 dx=dFdx(-vViewPosition),dy=dFdy(-vViewPosition);
            vec3 cx=cross(dy,normal),cy=cross(normal,dx);
            float det=dot(dx,cx);
            vec3 slope=(cx*dFdx(heightRubber)+cy*dFdy(heightRubber))*sign(det);
            normal=normalize(normal-slope/max(max(abs(det),length(slope)*4.4),1.e-10));`);
      };
    }

    const shadows=new Map(), blanket=own(new T.PlaneGeometry(1,1));
    function contact(model,name) {
      if(!shadows.has(name)){
        const boxes=Array.from({length:4},()=>new T.Box3());
        const v=new T.Vector3(), whole=new T.Box3();
        for(const mesh of model.children) {
          if(!mesh.isMesh)continue;
          const p=mesh.geometry.attributes.position;
          for(let i=0;i<p.count;i++){
            v.fromBufferAttribute(p,i);
            whole.expandByPoint(v);
            if(v.y<.06 && Math.abs(v.z)>.45) boxes[(v.x<0?2:0)+(v.z<0?1:0)].expandByPoint(v);
          }
        }
        const length=whole.max.x-whole.min.x;
        if(!(length>2 && length<8))return;
        const w=length*1.29, h=(whole.max.z-whole.min.z)*1.51;
        const spots=boxes.filter(b=>!b.isEmpty()).map(b=>{
          const c=b.getCenter(v);
          return [.5+c.x/w,.5+c.z/h,(b.max.z-b.min.z)/h];
        });
        const map=texture(light?256:512,light?128:256,(c,w,h)=>window.GosterStoreMaterials.shade(c,w,h,spots));
        shadows.set(name,{w,h,mat:own(new T.MeshBasicMaterial({map,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1}))});
      }
      const {w,h,mat}=shadows.get(name);
      const occlusion=new T.Mesh(blanket,mat);
      occlusion.name='Wheel contact';
      occlusion.rotation.x=-Math.PI/2;
      occlusion.scale.set(w,h,1);
      occlusion.renderOrder=1; occlusion.position.y=.004;
      model.add(occlusion);
    }

    // Restore the small door lettering at close range. Both sides use
    // the stock UV layout, including the seam around the door handles.
    function cabDoors(material){
      if(signedDoors.has(material))return;
      signedDoors.add(material);
      const markings=texture(1024,512,(ctx)=>{
        const ink='#111a21', paper='#f8bd29';
        const text=(s,x,y,style,w,color=paper)=>{
          ctx.fillStyle=color;ctx.textAlign='center';ctx.font=style;ctx.fillText(s,x,y,w);
        };
        const box=(x,y,w,h,tone)=>{ctx.fillStyle=tone;ctx.fillRect(x,y,w,h)};
        ctx.fillStyle=ink;ctx.beginPath();ctx.ellipse(256,190,172,142,0,0,Math.PI*2);ctx.fill();
        ctx.strokeStyle=paper;ctx.lineWidth=4;ctx.beginPath();ctx.ellipse(256,190,160,130,0,0,Math.PI*2);ctx.stroke();
        text('CEDAR RIVER',256,121,'bold 27px Arial',180);
        text('Yellow',256,203,'italic bold 88px Georgia',282);
        text('CAB',256,271,'bold 68px Arial',175);
        box(22,362,468,82,ink);
        text('DISPATCH   555-0199',256,426,'bold 58px Arial',432);
        box(543,72,450,350,ink);
        box(550,80,436,333,paper);
        box(559,90,418,83,ink);
        text('TAXI SERVICE',768,152,'bold 64px Arial',390);
        text('$ 2.00   FIRST  ¼  MILE',768,239,'bold 44px Arial',391,ink);
        text('25¢   EACH  ADDITIONAL  ¼  MILE',768,291,'bold 32px Arial',390,ink);
        box(589,317,358,3,ink);
        text('CITY PERMIT   •   420',768,376,'bold 38px Arial',374,ink);
        // Leave the two door crests untouched. This strip is sampled
        // only by the deck lid and the rear quarters of the same material.
        text('555-0199',179,494,'900 53px Arial',334,ink);
        text('420',492,494,'900 58px Arial',132,ink);
        text('TAXI',719,496,'900 63px Arial',220,ink);
        // Small stone chips live on the printed sheet instead of screen noise.
        for(let i=0;i<2600;i++){
          const x=(i*317+i*i*13)%1024,y=275+(i*23+i*i*7)%171;
          box(x,y,1+i%6,1+(i%3),i%7?'#6850343a':'#d3ab5844');
        }
        for(let j=0;j<13;j++)box(979+(j*41)%9,366+j*3,8+j%6,3,paper);
        for(let i=0;i<810;i++)box((i*307)%1024,(i*123+i*i*59)%511,1+i%4,1,'#b6996330');
      });
      const compile=material.onBeforeCompile;
      material.customProgramCacheKey=()=>'motors-cab-signs-v2';
      material.onBeforeCompile=(s,r)=>{
        compile.call(material,s,r);
        s.uniforms.cabSigns={value:markings};
        s.fragmentShader=s.fragmentShader
          .replace('uniform vec4 gmPaint;', 'uniform vec4 gmPaint;\nuniform sampler2D cabSigns;')
          .replace('#include <map_fragment>',`#include <map_fragment>
            vec2 sheet=vMapUv*1024.;
            bool right=sheet.y>270.;
            bool front=right?sheet.x>523.:sheet.x<598.;
            vec2 old=front?(right?vec2(577.,328.):vec2(543.,212.)):
              (right?vec2(460.,339.):vec2(662.,223.));
            vec2 center=old+vec2((right?1.:-1.)*(front?10.:7.),front?-6.:-37.);
            vec2 uvPrint=(sheet-center)/(front?vec2(92.,78.):vec2(94.,54.))+.5;
            vec4 printInk=texture2D(cabSigns,vec2((clamp(uvPrint.x,0.,1.)+(front?0.:1.))*.5,clamp(uvPrint.y,0.,1.)));
            // The trunk lettering is inverted on both axes relative
            // to the doors. Restore the yellow substrate locally before
            // printing, without covering the surrounding weathering.
            bool lid=vGm.x< -2.49 && abs(vGm.z)<.55;
            vec2 label=lid ? (vec2(350.6,135.25)-sheet)/vec2(50.,8.1)
                           : (sheet-(right?vec2(258.2,347.5):vec2(867.0,231.9)))/vec2(29.5,16.9);
            vec2 atInk=vec2(lid?179.:492.,512.-474.)+label*vec2(lid?347.:139.,51.);
            vec4 touchup=texture2D(cabSigns,atInk/vec2(1024.,512.));
            vec3 substrate=texture2D(map,(sheet+(lid?vec2(-8.,-11.):vec2(0.,20.)))/1024.).rgb;
            vec2 zone=abs(label);
            if(lid)zone.y=abs(sheet.y-135.5-.035*(sheet.x-350.6))/8.1;
            float cover=1.-smoothstep(.49,.61,max(zone.x,zone.y));
            if(cover>0.){
              float repair=cover*(1.-smoothstep(.70,.89,diffuseColor.r));
              diffuseColor.rgb=mix(diffuseColor.rgb,substrate,repair);
              if(max(abs(label.x),abs(label.y))<.5)
                diffuseColor.rgb=mix(diffuseColor.rgb,touchup.rgb,touchup.a);
            }
            if(lid && abs(sheet.x-388.)<17. && abs(sheet.y-124.5)<5.8){
              vec2 nameplate=vec2(388.-sheet.x,124.5-sheet.y)/vec2(30.,9.);
              vec4 ink=texture2D(cabSigns,(vec2(719.,38.)+nameplate*vec2(224.,57.))/vec2(1024.,512.));
              vec3 yellow=texture2D(map,(sheet-vec2(0.,11.))/1024.).rgb;
              diffuseColor.rgb=mix(diffuseColor.rgb,yellow,1.-smoothstep(.68,.86,diffuseColor.r));
              if(max(abs(nameplate.x),abs(nameplate.y))<.5)
                diffuseColor.rgb=mix(diffuseColor.rgb,ink.rgb,ink.a);
            }
            if(abs(vGm.z)>.876){
              // Continue adjacent paint beneath the replacement print.
              vec2 span=abs(sheet-old);
              if(span.x<51. && span.y<(front?38.:27.))
                diffuseColor.rgb=mix(texture2D(map,vec2(.377,.055)+.0006*span).rgb,
                  diffuseColor.rgb,smoothstep(.75,.89,diffuseColor.r));
              if(max(abs(uvPrint.x-.5),abs(uvPrint.y-.5))<.499 && uvPrint.y>.126)
                diffuseColor.rgb=mix(diffuseColor.rgb,printInk.rgb,printInk.a);
              if(uvPrint.y>.126&&uvPrint.y<.48&&abs(uvPrint.x-.5)<.48){
                float soil=(1.-smoothstep(.126,.48,uvPrint.y))*(1.-diffuseColor.r*.63);
                diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.19,.119,.063),.16*soil);
              }
            }
          `);
      };
    }

    function indicators(material){
      if(recessedIndicators.has(material))return;
      recessedIndicators.add(material);
      const compile=material.onBeforeCompile;
      material.customProgramCacheKey=()=>'motors-indicators-v1';
      material.onBeforeCompile=(shader,r)=>{
        compile.call(material,shader,r);
        shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>',`
          #include <begin_vertex>
          // Recess the old solid headlamp backing behind the moulded lens.
          if(position.x>2.05 && position.y>.61 && position.y<.81 && abs(position.z)>.38){
            float tab=smoothstep(2.25,2.39,position.x);
            transformed.x-=.029*tab;
            transformed.z-=sign(position.z)*.016*tab;
          }`);
        shader.fragmentShader=shader.fragmentShader
          .replace('#include <normal_fragment_begin>',`
            if(vGm.x< -2.30 && vGm.y>.709 && vGm.y<.991 && abs(vGm.z)>.53){
              // The chromed triangles are the mould under the curved lens.
              // Tuck their specular edge into a graphite rubber seal.
              diffuseColor.rgb=vec3(.016,.013,.013);
              totalEmissiveRadiance=vec3(0.);
              roughnessFactor=.74;metalnessFactor=.01;
            }
            if(vGm.x>2.05 && vGm.y>.61 && vGm.y<.81 && abs(vGm.z)>.38){
              vec2 ribs=vec2(vGm.x*551.,vGm.y*673.);
              vec2 cut=sin(ribs)*(1.-smoothstep(vec2(.55),vec2(2.8),fwidth(ribs)));
              float face=.75+.13*cut.x+.09*cut.y;
              float surround=smoothstep(.0,.008,min(vGm.y-.629,.794-vGm.y))*smoothstep(.72,.79,abs(vGm.z));
              diffuseColor.rgb=mix(vec3(.019),vec3(.54,.121,.018)*face,surround);
              totalEmissiveRadiance=diffuseColor.rgb*vec3(.68,.53,.33);
              roughnessFactor=.14;
              metalnessFactor=.14;
            }
            #include <normal_fragment_begin>`);
      };
    }

    function paneBasis(g){
      // Weld duplicated normal and UV seams only for classifying each
      // pane. Its horizontal axis then stays constant as the glass curves.
      if(g.attributes.gmPaneU)return;
      const p=g.attributes.position,index=g.index?.array;
      if(!p||!index)return;
      const keys=new Map(),parents=new Int32Array(p.count),span=new Map();
      for(let i=0;i<p.count;i++){
        const key=[p.getX(i),p.getY(i),p.getZ(i)].map(x=>Math.round(x*2000)).join(',');
        if(!keys.has(key))keys.set(key,i);
        parents[i]=keys.get(key);
      }
      function root(i){while(i!==parents[i])i=parents[i]=parents[parents[i]];return i;}
      for(let i=0;i<index.length;i+=3){
        const a=root(index[i]);parents[root(index[i+1])]=a;parents[root(index[i+2])]=a;
      }
      for(const i of index){
        const a=root(i);
        if(!span.has(a))span.set(a,[Infinity,-Infinity,Infinity,-Infinity]);
        const v=span.get(a),x=p.getX(i),z=p.getZ(i);
        v[0]=Math.min(v[0],x);v[1]=Math.max(v[1],x);
        v[2]=Math.min(v[2],z);v[3]=Math.max(v[3],z);
      }
      const u=new Float32Array(p.count);
      for(const i of index){
        const [x0,x1,z0,z1]=span.get(root(i));
        u[i]=z1-z0>x1-x0?p.getZ(i):p.getX(i);
      }
      g.setAttribute('gmPaneU',new T.BufferAttribute(u,1));
    }
    function trim(model,name,travelling) {
      const info=cabins[name];
      if(!info)return;
      const windowLook=glassFor(name);
      const mirror=({
        porsche:['silver',.14,.233,.80,.895],
        volvo240:['parts',.492,.572,.73,1.004],
        bmw:['parts',.486,.558,.716,.982],
        civic:['parts',.380,.455,.795,.917],
        lexus:['parts',.398,.451,.814,.918],
        pickup:['paint',.883,.979,.824,1.199],
        taxi:['main_frame.001',.54,.615,.916,1.082]
      })[name];

      if(name==='volvo240')treadBands(T,own,model,treadCache);
      let glazed=false,door;
      if(travelling){
        const hinge=new T.Group();
        hinge.name='Left front hinge';
        hinge.position.set(.799,.387,-.827);
        door=new T.Group();
        door.position.copy(hinge.position).negate();
        hinge.add(door); model.add(hinge);
      }
      for(const mesh of model.children.slice()){
        if(!mesh.isMesh)continue;
        if(name==='taxi' && mesh.material.name==='plate.001')mesh.visible=false;
        if(name==='taxi' && mesh.material.name==='parts')indicators(mesh.material);
        if(name==='taxi' && mesh.material.name==='main_frame.001' && mesh.material.map) cabDoors(mesh.material);
        if(mesh.material.name===mirror?.[0])mesh.material.userData.sideMirror=mirror.slice(1);
        if(mesh.material.name===fitment[name]?.[0])tyres(mesh.material,fitment[name],travelling);
        // Both faces of the original wheel use the same disc UVs. Reverse
        // only the outer right pair so the pressed lettering reads upright.
        if(name==='lexus' && mesh.material.name==='Material.015' && mesh.geometry.attributes.uv){
          mesh.geometry=own(mesh.geometry.clone());
          const {position,uv}=mesh.geometry.attributes;
          for(let i=0;i<uv.count;i++)if(position.getZ(i)>0)uv.setX(i,1-uv.getX(i));
        }
        if(name==='porsche'){
          if(mesh.material.name==='window'){paneBasis(mesh.geometry);mesh.material=windowLook; glazed=true;}

          if(mesh.material.name==='glass'){
            paneBasis(mesh.geometry);
            mesh.material.transparent=true;
            mesh.material.opacity=.24;
            mesh.material.depthWrite=false;
            mesh.material.color.set('#566176');
          }
          if(mesh.material.name==='lights'){
            mesh.material.color.set('#8ba8bc');
            mesh.material.metalness=.84;
            mesh.material.roughness=.074;
          }
          continue;
        }
        const paint = mesh.material.name==='paint';
        if(name==='civic' && paint) nose(T,own,mesh);
        if(name==='volvo240' && paint) wingSeams(T,own,mesh);
        if(mesh.material.name!=='parts' && !(paint && travelling))continue;
        const g=mesh.geometry, {uv,position:pos}=g.attributes;
        if(!g.index||!pos||!uv)continue;
        const buckets=[[],[],[],[]], hinged=door?doorIndices(g):null;
        const ids=g.index.array;
        for(let i=0;i<ids.length;i+=3){
          const a=ids[i],b=ids[i+1],c=ids[i+2];
          // SC side glass reaches 794 mm at the door rail. Only the mirror
          // faces use this swatch outboard of the rail (both LODs).
          const glass=!paint && Math.abs(uv.getX(a)-info[0])<.004 &&
            (name!=='lexus'||Math.max(Math.abs(pos.getZ(a)),Math.abs(pos.getZ(b)),Math.abs(pos.getZ(c)))<.807) &&
            Math.min(pos.getY(a),pos.getY(b),pos.getY(c))>info[1]-.023 &&
            (name!=='pickup'||(pos.getX(a)>-.39 && pos.getX(a)<1.335));
          buckets[(hinged?.(a)?2:0)+(glass?1:0)].push(a,b,c);
        }
        if(buckets[0].length===ids.length)continue;
        const subset=index=>{
          const piece=own(new T.BufferGeometry());
          for(const [key,value] of Object.entries(g.attributes)) piece.setAttribute(key,value);
          piece.setIndex(index);
          return piece;
        };
        mesh.geometry=subset(buckets[0]);
        for(let i=1;i<buckets.length;i++){
          if(!buckets[i].length)continue;
          const glass=i%2===1;
          const piece=new T.Mesh(subset(buckets[i]),glass?windowLook:mesh.material);
          if(glass){
            // Reduce the deep recessed reveal of the rear door and small
            // quarter pane. Keep the body, seal and other shell LODs intact.
            if(name==='volvo240'&&!travelling&&pos.count===13601){
              const fitted=pos.clone();
              for(const j of new Set(buckets[i])){
                const x=pos.getX(j),z=pos.getZ(j);
                if(x<-.18&&x> -1.202&&Math.abs(z)>.59)
                  fitted.setZ(j,z+.005*Math.sign(z));
              }
              piece.geometry.setAttribute('position',fitted);
            }
            paneBasis(piece.geometry);piece.name='Cabin glass';glazed=true;
          }
          (i>=2?door:model).add(piece);
        }
      }
      if(!glazed)return;
      if(name==='porsche' && !light) brakes(model);
      if(!travelling)wheelHardware(make,model,name,light);
      const interior=!travelling && interiors.get(name);
      const labels=panel(model,name);
      if(interior){
        const inner=make(model,'Wheel liners');
        engineBay(inner,name,true);
        if(name==='civic'){
          // The original three instruments have separate needle pivots.
          labels.dial(.560,.797,-.433,.079,1,.408);
          labels.dial(.563,.806,-.337,.094,2,.408);
          labels.dial(.560,.797,-.241,.079,0,.408);
          labels.print(.369,.747,-.026,.142,.023,1411,14,2030,108,.51);
          labels.presets(.3446,.7212,.004,.0227,.51);
          labels.knob(.230,.561,.009,0,0,true);
          // The imported Civic floor is 17 cm above the road. Follow its
          // 1.3 percent slope under the glovebox and leave room at each rail.
          inner.pad('#1b1e21',.48,.172,.351,.382,.008,.368,0,0,-.013);
          labels.top(.48,.179,.351,.362,.348,293,11,718,274);
          for(const edge of [-1,1]){
            inner.pad('#2c2b2a',.48,.18,.351+edge*.179,.37,.013,.009,0,0,-.013);
            inner.pad('#262423',.48+edge*.184,.18-edge*.0024,.351,.009,.013,.354);
          }
          for(let i=0;i<9;i++)inner.block('#141518',.487+i*.02,.18,.35,.015,.003,.341);
        }else{
          for(const [offset,d,i] of [[-.131,.047,0],[-.074,.061,1],[.001,.08,2],[.073,.055,3],[.129,.048,4]])
            labels.dial(.987,1.094,-.35+offset,d,i,.562);
          labels.print(.935,.889,0,.123,.022,1411,14,2030,108,.185);
          labels.presets(.932,.868,.0066,.021,.185);
          // Fit the printed pass to the imported seat's 7° rake.
          inner.block('#c7bfa4',.548,.7261,.38,.085,.0014,.145,0,.127,.122,'ZYX');
          labels.ticket(.548,.727,.38,.127);
          for(const x of [.43,.556]){
            const y=x<.5?.698:.696;
            inner.cup('#393632',x,y,.0066,1,1,1,0,0,-.017);
            inner.disc('#151311',x,y-.048,.0066,.084,.004,.084);
            inner.disc('#23201d',x,y-.045,.0066,.073,.002,.073);
            if(x>.5)for(let j=0;j<21;j++){
              const a=j*.211;
              inner.block('#684532',x+.031*Math.sin(a),y-.0439,.0066+.031*Math.cos(a),.007,.0005,.0015,0,a);
            }
          }
          labels.knob(.73521,.94392,.02515,.0275,1740);
          labels.knob(.86782,.8993,-.03411,.0263,1928);
        }
        labels.finish();
        inner.finish();
        model.add(interior.clone());
      }else{
        cabin(make,model,name,travelling,door,light,labels);
      }
      if(name==='volvo240'){
        const body=model.children.find(m=>m.material?.name==='paint');
        if(body){
          // Close the triangular openings left around the stock door handles.
          for(const side of [-1,1])for(const x of [-.74,.012]){
            const geom=own(new T.PlaneGeometry(x<0?.406:.277,.089));
            if(side<0)geom.rotateY(Math.PI);
            geom.rotateX(-.136*side);
            geom.translate(x,.844,.8186*side);
            const card=new T.Mesh(geom,body.material);
            (door && side<0 && x>0 ? door : model).add(card);
          }
        }
      }
      const wipe=name==='volvo240'?wipers(T,own,model,reflections.showers,travelling):null;
      if(door) {
        if(window.GosterCabin?.wheel){
          const column=new T.Group();
          column.position.set(.316,.835,-.37);
          column.rotation.set(0,-Math.PI/2,-.305,'ZYX');
          column.add(window.GosterCabin.wheel({THREE:T,own,light,texture}));
          model.add(column);
        }
        return prepareDriver(make,model,door,wipe,hardware(T,own,make,model));
      }
      const [,belt,dash,seat,,top,track]=cabins[name];
      return {name,belt,dash,seat,top,track,accessory:labels.accessory,eyeLift:interior&&name==='civic'?.07:0,title:({
        porsche:'Gost’s 911',volvo240:'Volvo 240',bmw:'BMW',pickup:'4 × 4 pickup',
        civic:'Civic',lexus:'Lexus',taxi:'Cedar River Cab'
      })[name]};
    }

    // The lamp atlas also contains number plates, shared by every copy of
    // a model. Give each plate a separate stamped insert so the rear lamps
    // can glow without turning the plate itself into a headlight.
    const tags={
      porsche:'TRE 911',taxi:'YEL 420',volvo240:'GBV 418',pickup:'RDS 581',bmw:'CTA 345',
      lexus:'CXR 046',civic:'HND 095',
    };
    const inserts=new Map();
    function plateFor(model,name,x,moving){
      const serial=moving?'RIV 027':name==='civic'&&x<24?'BRN 416':name==='bmw'&&x<0?'VHS 035':
        name==='volvo240'&&x>0?'EDM 719':name==='pickup'&&x>0?'MTR 642':tags[name];
      if(!serial)return;
      if(!inserts.has(serial)){
        const map=texture(512,256,(c,w,h)=>{
          const g=c.createLinearGradient(0,0,0,h);
          for(const [k,s] of [[0,'#64686b'],[.025,'#edeae0'],[.1,'#d0dbdb'],[.56,'#faf7ed'],[.98,'#cfcbc1'],[1,'#695c52']])g.addColorStop(k,s);
          c.fillStyle=g;c.fillRect(0,0,w,h);
          c.lineWidth=4;c.strokeStyle='#b6b6ae';c.strokeRect(9,9,w-18,h-18);
          c.fillStyle='#adc5ce';c.beginPath();c.moveTo(18,167);
          for(const [a,b] of [[88,129],[141,114],[189,82],[218,76],[245,59],[260,59],[313,98],[345,108],[384,129],[489,161],[489,179],[18,179]])c.lineTo(a,b);
          c.fill();
          c.textAlign='center';c.fillStyle='#ae2424';c.font='bold 33px Georgia';
          c.fillText('WASHINGTON',256,53,307);
          c.font='124px Impact';
          for(const [a,b,color] of [[259,180,'#f9fcf6'],[252,174,'#707b84'],[256,177,'#102c4d']]){
            c.fillStyle=color;c.fillText(serial,a,b,441);
          }
          c.font='bold 23px Arial';c.fillStyle='#a32624';c.fillText('EVERGREEN STATE',256,222);
          for(const a of [43,469]){
            c.fillStyle=a<100?'#196363':name==='porsche'?'#9f2121':'#184e8f';
            c.fillRect(a-25,16,50,39);
            c.fillStyle='#fff';c.font='bold 23px Arial';c.fillText(a<100?'OCT':name==='porsche'?'26':'99',a,43,45);
            for(const b of [72,212]){
              c.beginPath();c.arc(a,b,9,0,2*Math.PI);c.fillStyle='#4d4741';c.fill();
              c.beginPath();c.arc(a-1,b-2,6.5,0,2*Math.PI);c.fillStyle='#b0aaa3';c.fill();
              c.fillStyle='#373737';c.fillRect(a-2,b-6,3,9);c.fillRect(a-6,b-2,10,2);
            }
          }
          for(let i=1;i<=650;i++){
            c.fillStyle=i%2?'#73614225':'#aba08934';
            c.fillRect((53*i%507),h*(1-(i*37%997/997)**3),1+(i%4),1+i%3);
          }
        });
        inserts.set(serial,own(new T.MeshStandardMaterial({map,roughness:.42,metalness:.12,emissiveMap:map,emissive:0xffebcb,emissiveIntensity:.18,envMapIntensity:.33})));
      }
      const frames=make(model,'Plate recesses');
      // Unlike the other cars the taxi has the plate in the body atlas,
      // not the lamp mesh. Seat these at the stock bracket coordinates.
      if(name==='taxi'){
        for(const [x,y,dir] of [[-2.554,.796,-1],[2.692,.444,1]]){
          frames.pad('#222321',x,y,0,.015,.177,.342);
          const plate=new T.Mesh(own(new T.PlaneGeometry(.327,.164)),inserts.get(serial));
          plate.rotation.y=dir*Math.PI/2;
          plate.position.set(x+dir*.0085,y,0);
          plate.name='Washington plate';
          model.add(plate);
        }
        frames.finish();
        return;
      }
      for(const part of model.children.slice()){
        if(!part.isMesh || !part.geometry.index)continue;
        const g=part.geometry, ids=g.index.array,p=g.attributes.position;
        const keep=[],front=new T.Box3(),back=new T.Box3(),v=new T.Vector3();
        for(let i=0;i<ids.length;i+=3){
          const a=ids[i],b=ids[i+1],c=ids[i+2];
          const low=Math.min(p.getZ(a),p.getZ(b),p.getZ(c)),high=Math.max(p.getZ(a),p.getZ(b),p.getZ(c));
          // The 911 carries full projector, reflector and lens assemblies.
          // Skip the flat lamp insert that would cover the original optics.
          if(name==='porsche' && p.getY(a)>.51 && p.getX(a)>1.39)continue;
          if(low<-.1 && high>.1 && low>-.27 && high<.27){
            const pane=p.getX(a)>0?front:back;
            for(const j of [a,b,c])pane.expandByPoint(v.fromBufferAttribute(p,j));
          }else keep.push(a,b,c);
        }
        if(ids.length===keep.length)continue;
        if(keep.length){
          const shape=own(new T.BufferGeometry());
          for(const [key,attribute] of Object.entries(g.attributes))shape.setAttribute(key,attribute);
          shape.setIndex(keep);
          part.geometry=shape;
        }else part.visible=false;
        for(const panel of [front,back]){
          if(panel.isEmpty())continue;
          const mid=panel.getCenter(new T.Vector3()),dir=Math.sign(mid.x);
          // The Civic scan carries a second printed plate on the liftgate.
          // Move the single insert into that recess and mask the old type.
          const hatch=name==='civic'&&dir<0;
          if(hatch)mid.set(-1.993,.754,0);
          if(name==='volvo240'&&dir<0){
            // The licence socket used to cross the pressed trunk skin.
            frames.block('#242528',-2.319,.65,0,.019,.218,.649);
            mid.set(-2.334,.651,0);
          }
          const height=hatch?.153:Math.max(.131,panel.max.y-panel.min.y);
          const width=Math.min(.315,height*2.25);
          frames.block('#1b1c1d',mid.x,mid.y,0,.013,height+.01,hatch?.461:Math.max(width+.012,panel.max.z-panel.min.z+.02));
          const plate=new T.Mesh(own(new T.PlaneGeometry(width,height)),inserts.get(serial));
          plate.rotation.y=dir*Math.PI/2;
          plate.position.set(mid.x+dir*.0075,mid.y,0);
          plate.name='Washington plate';
          model.add(plate);
        }
      }
      frames.finish();
    }

    return {
      plateFor,prepare,
      fit(model,name,travelling=false){
        contact(model,name);
        // The moving 240 needs to extract the rolling wheel islands first.
        if(travelling) moving.set(model,()=>trim(model,name,true));
        else return trim(model,name,false);
      }
    };
  }
  window.GosterMotors=Object.freeze({create, controls, cabins, doorIndices, receive,
    guideFor:car=>harnesses.get(car),fitDriver:model=>moving.get(model)?.()});
})();
