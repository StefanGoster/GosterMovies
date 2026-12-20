/* Cabin trim and local vehicle parts. Positions are in metres, nose toward +X.
   Keep the original exterior, normals and UVs. The mirrored copies remain cheap. */
(() => {
  'use strict';
  const moving = new WeakMap();
  const ease = (a,b,t) => { const q = Math.min(1, Math.max(0, (t-a)/(b-a))); return q*q*(3-2*q); };

  // A paint or trim part may share a single index buffer with the front
  // door. Split by welded islands to keep the jamb and rocker stationary.
  function doorIndices(shape) {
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
      if(pos.getX(i)<-.205 || pos.getX(i)>.83 || pos.getZ(i)>-.56 || pos.getY(i)<.38)
        outside[root(i)]=1;
    }
    return i => !outside[root(i)];
  }

  // Each cluster of trim pieces is baked into a single vertex-coloured draw.
  function builder(T,own,light) {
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
    const wheel=own(new T.TorusGeometry(.162,.016,6,24));
    const disc=own(new T.CylinderGeometry(.5,.5,1,16));
    const mat=own(new T.MeshStandardMaterial({vertexColors:true,roughness:.69,metalness:.035,envMapIntensity:.23}));
    const step=new T.Object3D(), v=new T.Vector3(), nm=new T.Matrix3(), tint=new T.Color();
    return (parent,name) => {
      const xyz=[],normals=[],faces=[],colors=[];
      function put(primitive,color,x,y,z,w,h,d,rx=0,ry=0,rz=0) {
        step.position.set(x,y,z); step.rotation.set(rx,ry,rz,'XYZ'); step.scale.set(w,h,d); step.updateMatrix();
        nm.getNormalMatrix(step.matrix);
        tint.set(color);
        const {position:P,normal:N}=primitive.attributes, off=xyz.length/3;
        for(let i=0;i<P.count;i++){
          v.fromBufferAttribute(P,i).applyMatrix4(step.matrix);
          xyz.push(v.x,v.y,v.z);
          v.fromBufferAttribute(N,i).applyNormalMatrix(nm);
          normals.push(v.x,v.y,v.z);
          const f=.81+.19*v.y;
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
        const mesh=new T.Mesh(shape,mat);
        mesh.name=name;
        parent.add(mesh);
        return mesh;
      }
      return {block:put.bind(null,cube),pad:put.bind(null,padded),oval:put.bind(null,ball),ring:put.bind(null,wheel),disc:put.bind(null,disc),finish};
    };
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
  function engineBay(c,name){
    const [front,rear,r,w]=liners[name];
    const rubber='#090a0a';
    for(const x of [front,rear]){
      c.block(rubber,x,r+.092,0,2*r+.15,.435,w*1.43);
      if(name==='volvo240'||name==='taxi'||name==='bmw'||name==='lexus'){
        c.pad(rubber,x,1.68*r,0,2*r+.122,1.29*r,1.81*w);
      }
      for(let i=0;i<12;i++){
        const a=(i+.5)*Math.PI/12, arc=r+.06;
        c.block(rubber,x+arc*Math.cos(a),r+arc*Math.sin(a),0,
          name==='volvo240'||name==='taxi'?.076:.048,arc*.323,2*w,0,0,a);
      }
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

  function cabin(make,model,name,travelling,door,light) {
    const [,belt,dash,seat,back,top,track]=cabins[name];
    const sports=name==='porsche', volvo=name==='volvo240';
    const c=make(model,'Passenger compartment');
    engineBay(c,name);
    const {pad,block,ring,oval}=c;
    const charcoal='#18191b', leather=sports?'#544437':volvo?'#504c43':name==='pickup'?'#716658':'#454750';
    const piping=sports?'#936b51':'#6a6963';
    const width=track*3.58, base=belt-.41, span=dash-back;
    block('#0e0f11',(dash+back)/2,travelling?.147:base-.095,0,span,.11,width);
    if(travelling){
      block('#1e1d1b',.317,.31,-.748,.974,.139,.122);
      block('#575854',.316,.38,-.754,.882,.012,.05);
      block('#2f2d2c',-.113,.309,-.349,.296,.118,.52);
    }
    block('#191b1c',back+.034,belt-.27,0,.068,.455,width*.88);
    block('#191a1c',back+.1,belt-.065,0,.46,.058,width*.9);
    for(const side of [-1,1]){
      const z=track*side;
      if(volvo){
        latch(c,-.825,side,false);
        if(!door || side>0) latch(c,.021,side,true);
      }
      pad(leather,seat+.115,base-(travelling&&side<0?.126:0),z,.47,.115,.465);
      pad(leather,seat,belt-.158,z,.128,.523,.455,0,0,.161);
      const neck=top-.18;
      block('#27282b',seat-.05,(belt+neck)/2,z,.06,neck-belt+.03,.116);
      pad(leather,seat-.059,neck,z,.127,.187,.249,0,0,.117);
      if(!light){
        for(const end of [-1,1]){
          pad(leather,seat+.035,belt-.126,z+end*.18,.153,.38,.101,0,0,.174);
          block(piping,seat+.019,neck+.009,z+end*.084,.004,.105,.003,0,0,.153);
        }
        block('#1f1e1d',seat+.073,belt-.08,z,.014,.018,.24,0,0,.16);
        block('#242427',seat-.018,belt+.032,z,.09,.012,.256,0,0,.1);
      }
      if(!sports && name!=='pickup'){
        pad(leather,back+.193,base+.06,z,.455,.104,.52);
        pad(leather,back+.065,belt-.153,z,.165,.48,.556,0,0,.27);
        pad(leather,back+.025,belt+.082,z,.116,.15,.24);
      }
      // Inner door cards stop just below the sill.
      if(!door || side>0) block('#24232a',(back+dash)/2,belt-.205,side*width*.495,span,.33,.045);
      else block('#24232a',(back-.17)/2,belt-.205,-width*.495,-back-.17,.33,.045);
    }
    pad('#2c2c30',dash-.014,belt-.135,0,.4,.238,width);
    pad('#292a2c',dash-.032,belt-.029,-track,.283,.157,.429);
    const hub=dash-(travelling?.251:.288), y=belt-.078;
    ring('#1c1a17',hub,y,-track,1,1,1,0,Math.PI/2,-.36);
    pad('#2e2d2a',hub,y,-track,.094,.107,.136,0,0,-.36);
    block('#4d4c4b',hub,y,-track,.038,.029,.32,0,0,-.36);
    block('#2a2826',hub+.016,y-.075,-track,.04,.15,.045,0,0,-.36);
    if(!light){
      for(let i=0;i<5;i++){
        const z=-track+(i-2)*.068;
        oval('#15181b',dash-.18,belt-.034,z,.025,.061,.061);
        block('#ce7848',dash-.195,belt-.035,z,.003,.026,.003,.5-i*.35);
      }
      block('#191819',dash-.225,belt-.117,0,.05,.152,.27);
      block('#998364',dash-.252,belt-.082,0,.004,.033,.168);
      for(let i=0;i<6;i++) block('#6f685e',dash-.253,belt-.13,(i-2.5)*.033,.012,.014,.022);
      pad('#252527',seat+.28,base+.047,0,.5,.195,.19);
      block('#93958c',seat+.333,base+.159,0,.021,.156,.018,0,0,.13);
      pad('#292324',seat+.32,base+.242,0,.052,.063,.061);
    }
    block('#212121',dash-.291,top-.081,0,.021,.091,.02,0,0,.25);
    pad('#252426',dash-.291,top-.114,0,.041,.073,.235);
    block('#716c5f',dash-.312,top-.114,0,.003,.047,.206);
    if(name==='taxi'){
      // Dispatch meter.
      pad('#26231d',dash-.148,belt+.054,.028,.129,.099,.198);
      block('#a13e20',dash-.213,belt+.054,.028,.004,.034,.112);
    }
    if(volvo && !travelling){
      const z=-.473;
      // Contents of the wagon clue, on the parcel shelf.
      pad('#87281d',back-.042,belt+.004,z,.177,.054,.088,0,.28,.02);
      pad('#84241f',back-.002,belt+.01,z+.045,.071,.047,.038,0,-.54,.06);
      block('#a78e74',back-.106,belt+.013,z+.018,.041,.03,.088,0,.28,.02);
      c.disc('#ce9620',back-.036,belt-.009,z+.16,.034,.051,.034,Math.PI*.5);
      c.disc('#242122',back-.036,belt-.009,z+.185,.035,.005,.035,Math.PI*.5);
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

  function prepareDriver(make,model,door,wipe){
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
    return (route,mirror,live)=>{
      wipe?.(route);
      const t=Math.min(route-15,43.6-route);
      const angle=-.817*ease(-.12,.55,t)*(1-ease(.95,1.58,t));
      door.parent.rotation.y=angle;
      driver.visible=!live && t<0;
      const turn=ease(-.64,-.05,t);
      driver.rotation.y=.31*turn;
      driver.position.set(.037*turn,0,-.009*turn);
      if(mirror){
        mirror.hinge.rotation.y=angle;
        mirror.driver.visible=t<0;
        mirror.driver.position.copy(driver.position);
        mirror.driver.quaternion.copy(driver.quaternion);
      }
    };
  }

  function create({THREE:T,own,texture,light,reflections}) {
    const make=builder(T,own,light);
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
          const depth=side*(cap?(front?.058:.061):(front?.020:.014));
          const radius=cap?.035:front?.193:.16;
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
      lexus:['Material.018',1.421,-1.257,.75,.75,.315,.322,.268,.153,5,0]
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
          c.restore();
        }
      });
      return mould;
    }

    // The two distance levels of a parked car share its paint and rubber.
    // Install the tire shader once on the shared material.
    const dressedTyres=new WeakSet(), treadCache=new WeakMap();
    function tyres(material,profile){
      if(dressedTyres.has(material))return;
      dressedTyres.add(material);
      const [,front,rear,fw,rw,cy,r,bead,half,row,angle]=profile;
      const compile=material.onBeforeCompile,stamp=sidewalls();
      material.customProgramCacheKey=()=>'motors-radial-v2';
      material.onBeforeCompile=(shader,renderer)=>{
        compile.call(material,shader,renderer);
        Object.assign(shader.uniforms,{
          rubberStamp:{value:stamp},
          axles:{value:new T.Vector4(front,rear,fw,rw)},
          section:{value:new T.Vector4(cy,r,bead,half)},
          tread:{value:new T.Vector4(row,Math.cos(angle),Math.sin(angle),row===0?72:56)}
        });
        shader.fragmentShader=shader.fragmentShader
          .replace('uniform vec4 gmPaint;',`uniform vec4 gmPaint;
            uniform sampler2D rubberStamp;
            uniform vec4 axles, section, tread;`)
          .replace('#include <normal_fragment_begin>',`
            float side=sign(vGm.z), row=tread.x;
            bool front=vGm.x>0.;
            vec2 axle=vGm.xz-(front?vec2(axles.x,side*axles.z):vec2(axles.y,side*axles.w));
            if(row==0. && front) axle-=vec2(-.03681*side,.00387);
            if(row==1.) axle.y+=.0021;
            if(row==2.) axle.y+=.003;
            if(row==4.) axle.y+=front?.008:.011;
            if(front)axle=mat2(tread.y,tread.z,-tread.z,tread.y)*axle;
            vec2 q=vec2(axle.x*side,vGm.y-section.x);
            float r=length(q), track=abs(axle.y)/section.w;
            float wall=(r-section.z)/(section.y-section.z);
            float heightRubber=0.;
            vec3 treadSlope=vec3(0.);
            float mm=max(length(dFdx(q)),length(dFdy(q)));
            float fine=1.-smoothstep(.0025,.009,mm);
            bool inWheel=track<1.085 && r<section.y+.016;
            if(inWheel && wall>-.015){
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
            if(inWheel && wall>-.015){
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
        for(let i=0;i<810;i++)box((i*307)%1024,(i*123+i*i*59)%511,1+i%4,1,'#b6996330');
      });
      const compile=material.onBeforeCompile;
      material.customProgramCacheKey=()=>'motors-cab-signs-v1';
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
            if(abs(vGm.z)>.876){
              // Continue adjacent paint beneath the replacement print.
              vec2 span=abs(sheet-old);
              if(span.x<51. && span.y<(front?38.:27.))
                diffuseColor.rgb=mix(texture2D(map,vec2(.377,.055)+.0006*span).rgb,
                  diffuseColor.rgb,smoothstep(.75,.89,diffuseColor.r));
              if(max(abs(uvPrint.x-.5),abs(uvPrint.y-.5))<.499)
                diffuseColor.rgb=mix(diffuseColor.rgb,printInk.rgb,printInk.a);
            }
          `);
      };
    }

    function indicators(material){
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
        if(name==='taxi' && mesh.material.name==='parts')indicators(mesh.material);
        if(name==='taxi' && mesh.material.name==='main_frame.001' && mesh.material.map) cabDoors(mesh.material);
        if(mesh.material.name===mirror?.[0])mesh.material.userData.sideMirror=mirror.slice(1);
        if(mesh.material.name===fitment[name]?.[0])tyres(mesh.material,fitment[name]);
        // Both faces of the original wheel use the same disc UVs. Reverse
        // only the outer right pair so the pressed lettering reads upright.
        if(name==='lexus' && mesh.material.name==='Material.015' && mesh.geometry.attributes.uv){
          mesh.geometry=own(mesh.geometry.clone());
          const {position,uv}=mesh.geometry.attributes;
          for(let i=0;i<uv.count;i++)if(position.getZ(i)>0)uv.setX(i,1-uv.getX(i));
        }
        if(name==='porsche'){
          if(mesh.material.name==='window'){mesh.material=windowLook; glazed=true;}

          if(mesh.material.name==='glass'){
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
          const glass=!paint && Math.abs(uv.getX(a)-info[0])<.004 &&
            (name!=='lexus'||Math.max(Math.abs(pos.getZ(a)),Math.abs(pos.getZ(b)),Math.abs(pos.getZ(c)))<.79) &&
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
          if(glass){piece.name='Cabin glass';glazed=true;}
          (i>=2?door:model).add(piece);
        }
      }
      if(!glazed)return;
      if(name==='porsche' && !light) brakes(model);
      cabin(make,model,name,travelling,door,light);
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
      if(door) return prepareDriver(make,model,door,wipe);
    }

    // The lamp atlas also contains number plates, shared by every copy of
    // a model. Give each plate a separate stamped insert so the rear lamps
    // can glow without turning the plate itself into a headlight.
    const tags={
      porsche:'TRE 911',volvo240:'GBV 418',pickup:'RDS 581',bmw:'CTA 345',
      lexus:'CXR 046',civic:'HND 095',
    };
    const inserts=new Map();
    function plateFor(model,name,x,moving){
      const serial=moving?'RIV 027':name==='bmw'&&x<0?'VHS 035':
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
          const height=Math.max(.131,panel.max.y-panel.min.y);
          const width=Math.min(.315,height*2.25);
          frames.block('#1b1c1d',mid.x,mid.y,0,.013,height+.01,Math.max(width+.012,panel.max.z-panel.min.z+.02));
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
      plateFor,
      fit(model,name,travelling=false){
        contact(model,name);
        // The moving 240 needs to extract the rolling wheel islands first.
        if(travelling) moving.set(model,()=>trim(model,name,true));
        else trim(model,name,false);
      }
    };
  }
  window.GosterMotors=Object.freeze({create, fitDriver:model=>moving.get(model)?.()});
})();
