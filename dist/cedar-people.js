/* Cedar River pedestrians. Keep the clerk's buffers and joint poses untouched.
   Clothing colours, face detail and rain gear follow the individual walker. */
(() => {
  'use strict';
  const strides=[1.36,1.235,1.31,1.40];
  const ease=t=>{const a=Math.max(0,Math.min(1,t));return a*a*(3-2*a);};
  // Cloth, trousers, cap, complexion, shoulder width, skull width and height.
  const looks = [
    ['#ae6431','#434c51','#37443c','#fff3e9',1.10,1.085,1.022],
    ['#3e6858','#273952','#9c4427','#ffdfd2',.915,.951,.939],
    ['#6d2534','#58554c','#271b18','#ffefe7',.965,.958,1.024],
    ['#243953','#41352f','#bc885a','#c99a82',1.024,1.056,.982],
  ];

  // Cloth labels and face detail. Draw once per scene. The thin strokes are
  // optically filtered by mipmaps when someone walks away from the player.
  function printSheet(T, own) {
    const paper=document.createElement('canvas');
    paper.width=paper.height=1024;
    const c=paper.getContext('2d');
    let seed=13238;
    const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
    const line=(x,y,u,v,col,w)=>{
      c.strokeStyle=col;c.lineWidth=w;c.beginPath();c.moveTo(x,y);c.lineTo(u,v);c.stroke();
    };
    const type=(s,x,y,size,w,color,font='Arial')=>{
      c.fillStyle=color;c.font='900 '+size+'px '+font;c.textAlign='center';c.textBaseline='middle';c.fillText(s,x,y,w);
    };
    for (let id=0;id<4;id++) {
      c.save();c.translate(id*256,0);
      const cream='#ebdbad',dark='#142627';
      if (id===2) {
        type('CEDAR RIVER',128,47,39,242,cream,'Georgia');
        type('TRACK   •   FIELD',128,102,17,155,'#cfb586');
        line(28,76,228,76,'#e6c7aa',3);
      } else {
        const ink=id===1?'#734330':dark;
        c.fillStyle=ink;c.fillRect(6,8,244,112);
        c.setLineDash([3,1]);c.strokeStyle=cream;c.lineWidth=2;c.strokeRect(13,15,230,98);c.setLineDash([]);
        type(['CEDAR RIVER','NORTH BEND','','NIGHT RUN'][id],128,45,32,208,cream);
        type(['COUNTY  ROADS','WOOLEN MILLS','','EST.  1979'][id],128,88,21,186,'#eda856');
      }
      c.fillStyle=id===3?'#1f2528':'#ece0c3';c.fillRect(24,152,208,81);
      c.strokeStyle='#9b694d';c.lineWidth=3;c.strokeRect(28,156,200,73);
      type(['C. R. P. W.','Cascade','','27'][id],128,196,52,180,id===3?cream:dark,'Georgia');
      c.restore();
    }
    // The lower three quarters form a frontal face mask, centred at x=0.
    // Geometry coordinates are still in the original bind pose here.
    c.save();
    c.translate(512,256+480);c.scale(5400,-4800);
    c.lineCap='round';
    // Short greying whiskers grow down and towards the chin. Leave the lips clear.
    for(let i=0;i<22500;i++) {
      const x=(random()-.5)*.158, ax=Math.abs(x), y=random()*.111-.069;
      const chin=y<-.047+ax*.74+(ax>.061?(ax-.061)*1.55:0)+random()*.005;
      const moustache=ax<.031 && y<.006-ax*.43 && y>-.009-ax*.25;
      if (!chin&&!moustache && !(ax>.022&&ax<.031&&y<-.009&&y>-.039)) continue;
      const d=.00055+random()*(moustache?.0029:.0079);
      const f=random();
      const pigment=f>.95?'#b09b8685':f>.8?'#796455af':f>.45?'#4a3126ba':'#1a120ecf';
      const flow=moustache?.26:-.82*Math.min(1,ax/.048)+.31*Math.sin(x*177+y*121);
      const lean=Math.sign(x)*d*(flow+(random()-.5)*.8);
      c.strokeStyle=pigment;c.lineWidth=.00011+random()*.00033;
      c.beginPath();c.moveTo(x,y);
      c.quadraticCurveTo(x+lean*.23,y-d*.65,x+lean,y-d);c.stroke();
    }
    c.restore();
    // Freckles occupy the upper half, above the beard.
    for(let i=0;i<650;i++) {
      const x=random()*900+62,y=370+random()*142+56*Math.abs(x-512)/460;
      c.fillStyle='rgba(100,36,18,'+(.05+.42*random())+')';
      c.beginPath(); c.arc(x,y,.9+random()*4,0,Math.PI*2); c.fill();
    }
    // The headphone wearer's empty cap-label cell holds four rows of
    // directional eyebrow hairs, from the bridge towards the temple.
    c.clearRect(512,128,256,128);
    for(let row=0;row<4;row++) {
      const arch=[.43,1.24,.71,.93][row],weight=[1,.64,.92,.8][row];
      for(let i=0;i<340;i++) {
        const u=random(),x=525+u*205,h=weight*(.87-.67*u);
        const y=128+32*row+20+3*u-8*Math.sin(2.9*u)*arch+(random()-.5)*15*h;
        const dy=-10*h-4+18*u*u;
        const dx=4+u*16+random()*7;
        c.lineWidth=.44+random()*.99;
        c.strokeStyle=random()>.78?'#68402a87':row===1?'#3e211a7a':'#160d0de0';
        c.beginPath();c.moveTo(x,y);
        c.quadraticCurveTo(x+dx*.4,y+dy*.85-1,x+dx,y+dy);
        c.stroke();
      }
    }
    const tex=own(new T.CanvasTexture(paper));
    tex.flipY=false;tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=4;
    return tex;
  }

  function create({ THREE:T, scene, own, group, camera, light, ground=-.108 }) {
    const { body, head, bones:original } = group.userData;
    if (!original?.thighL || !original.head || !body?.skeleton || !head || body.geometry.index.count < 300) return null;
    const people = new Map(), atlas=printSheet(T,own);
    // Two scales of pigment and pore variation, filtered down as the
    // pedestrian recedes. Sample in rest space, never in screen space.
    const pores=(()=>{
      const pixels=new Uint8Array(256*256*4);
      let seed=1701;
      const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
      for(let i=0;i<pixels.length;i+=4){
        pixels[i]=rand()*255;
        pixels[i+1]=rand()*255;
        pixels[i+2]=rand()*255;
        pixels[i+3]=255;
      }
      const map=own(new T.DataTexture(pixels,256,256));
      map.wrapS=map.wrapT=T.RepeatWrapping;
      map.magFilter=T.LinearFilter;map.minFilter=T.LinearMipmapLinearFilter;
      map.generateMipmaps=true;map.needsUpdate=true;
      return map;
    })();
    const basic = (color,roughness=.9,metalness=0)=>own(new T.MeshStandardMaterial({color,roughness,metalness}));
    const mesh=(parent,geometry,material,x=0,y=0,z=0)=>{
      const part=new T.Mesh(geometry,material);
      part.position.set(x,y,z);parent.add(part);return part;
    };
    // Layer ids correspond to separate UV islands of the installed rig.
    // Record them per vertex so a moving elbow never picks up a trouser seam.
    const coat=body.userData?.originalFit??body.geometry, face=head.geometry;
    const coatLayers = new Uint8Array(coat.attributes.position.count);
    const fitted=coatLayers.length===38175;
    for (let i=0;i<coatLayers.length;i++) {
      const p=coat.attributes.position;
      coatLayers[i]=fitted ? i<5081?1:i<9089?2:i<9475?3:i<15538?4:i<24038?5:i<24097?6:
        i<33065?7:i<34780?8:i<35599?9:i<36146?10:i<36806?11:i<37440?10:5
        : p.getY(i)>1.68?1:p.getY(i)<.14?4:p.getY(i)<.9?5:7;
    }
    const layerAttr=new T.BufferAttribute(coatLayers,1);
    const localSphere = new T.Sphere(new T.Vector3(0,.94,0),1.25);
    // Keep the full original topology nearby, including cuffs, fingers and lips.
    // At street distance only, collapse triangles within each material island.
    function simplify(source,face) {
      const cells=new Map(), ids=[], p=source.attributes.position;
      const uv=source.attributes.uv,tri=source.index.array;
      const remap=new Uint32Array(p.count);
      for (let i=0; i<p.count; i++) {
        const x=p.getX(i),y=p.getY(i),z=p.getZ(i);
        const layer=face?0:coatLayers[i];
        const d=(face ? .0095 : layer===2||layer===9?.010:.019)*(light?1.35:1);
        const key=layer*1e8+Math.round(x/d)*1e5+Math.round(y/d)*300+Math.round(z/d);
        if (!cells.has(key)) cells.set(key,i);
        const j=cells.get(key);
        remap[i]=Math.abs(uv.getX(i)-uv.getX(j))>.08||Math.abs(uv.getY(i)-uv.getY(j))>.08?i:j;
      }
      for (let i=0;i<tri.length;i+=3) {
        const a=remap[tri[i]],b=remap[tri[i+1]],c=remap[tri[i+2]];
        if(a!==b&&b!==c&&c!==a)ids.push(a,b,c);
      }
      return new T.BufferAttribute(new (p.count>65535?Uint32Array:Uint16Array)(ids),1);
    }
    const lowCoat=simplify(coat,false),lowFace=simplify(face,true);
    function trimOutfit(index,id) {
      const out=[];
      for (let i=0;i<index.count;i+=3) {
        const layer=coatLayers[index.array[i]];
        if (!(id===3&&layer===8)&&!(layer===3&&id!==3))
          out.push(index.array[i],index.array[i+1],index.array[i+2]);
      }
      return new T.BufferAttribute(new Uint16Array(out),1);
    }
    function geometry(source,position,index,head) {
      const g=own(new T.BufferGeometry());
      for(const [name,attr] of Object.entries(source.attributes))g.setAttribute(name,attr);
      g.setAttribute('position',position);
      if(head){
        g.setAttribute('faceRest',source.attributes.position);
        // Reuse the rig's relative deltas independently of the clerk.
        // Both detail levels accept the same controls and order.
        const expressions=['blink','brows','corners','cheeks','jaw','press','pucker','lower','upper'].map(
          name=>source.morphAttributes.position?.find(attr=>attr.name===name));
        if(expressions.every(Boolean)){
          g.morphAttributes.position=expressions;
          g.morphTargetsRelative=true;
        }
      }
      else g.setAttribute('wardrobe',layerAttr);
      g.setIndex(index);g.boundingSphere=localSphere;
      return g;
    }
    // Shape the cut in bind space. A longer jacket, a fitted waist, a
    // hoodless racing top and a peaked cap alter the four silhouettes.
    // The jacket has coincident vertices at UV seams. Relax the fold and
    // blend the arm/chest weights across each seam, not through the arm.
    // Cache the shared weights once. The clerk retains his original data.
    let shoulder;
    function easeShoulders(p){
      if(!fitted||!coat.attributes.skinWeight)return;
      if(!shoulder){
        const {skinIndex,skinWeight,position}=coat.attributes;
        // A byte of weight error can move the 1.3 m high yoke by 5 mm.
        // Keep the relaxed weights in floats, including across UV seams.
        const index=skinIndex.clone(),weight=new T.BufferAttribute(new Float32Array(skinWeight.count*4),4);
        for(let i=0;i<skinWeight.count;i++){
          let total=0;
          for(let j=0;j<4;j++)total+=skinWeight.getComponent(i,j);
          for(let j=0;j<4;j++)weight.setComponent(i,j,skinWeight.getComponent(i,j)/(total||1));
        }
        const map=new Map(),links=[];
        for(let i=24097;i<33065;i++){
          const x=position.getX(i),y=position.getY(i);
          if(y<1.18||Math.abs(x)<.048||Math.abs(x)>.39)continue;
          const key=[x,y,position.getZ(i)].map(v=>Math.round(v*1e5)).join(',');
          if(!map.has(key))map.set(key,{i,ids:[],neighbours:new Set(),amount:
            ease((y-1.23)/.114)*ease((Math.abs(x)-.066)/.067)*ease((.366-Math.abs(x))/.071)});
          const node=links[i]=map.get(key);
          node.ids.push(i);
        }
        const src=coat.index.array;
        for(let i=0;i<src.length;i+=3)for(let j=0;j<3;j++){
          const a=links[src[i+j]],b=links[src[i+(j+1)%3]];
          if(a&&b&&a!==b){a.neighbours.add(b);b.neighbours.add(a);}
        }
        const nodes=Array.from(map.values()).filter(n=>n.amount&&n.neighbours.size);
        for(let pass=0;pass<3;pass++){
          for(const n of nodes){
            const weights=new Map();
            const average=(i,t)=>{
              for(let j=0;j<4;j++){
                const b=index.getComponent(i,j);
                weights.set(b,(weights.get(b)||0)+weight.getComponent(i,j)*t);
              }
            };
            average(n.i,1-.56*n.amount);
            for(const v of n.neighbours)average(v.i,.56*n.amount/n.neighbours.size);
            n.sorted=Array.from(weights).sort((a,b)=>b[1]-a[1]).slice(0,4);
          }
          for(const n of nodes){
            const sum=n.sorted.reduce((s,pair)=>s+pair[1],0);
            if(!sum)continue;
            for(const i of n.ids)for(let j=0;j<4;j++){
              index.setComponent(i,j,n.sorted[j]?.[0]||0);
              weight.setComponent(i,j,(n.sorted[j]?.[1]||0)/sum);
            }
          }
        }
        shoulder={nodes,index,weight};
      }
      // Relax only strained triangles around the armhole. Duplicated seam
      // samples share a displacement so the rest-space bands stay aligned.
      const a=new T.Vector3(),b=new T.Vector3();
      for(let pass=0;pass<3;pass++){
        for(const n of shoulder.nodes){
          n.pos??=new T.Vector3();
          a.set(0,0,0);
          for(const v of n.neighbours)a.add(b.fromBufferAttribute(p,v.i));
          n.pos.fromBufferAttribute(p,n.i);
          const strain=ease((n.pos.distanceTo(a.divideScalar(n.neighbours.size))-.001)/.005);
          n.pos.lerp(a,(.29+.41*strain)*n.amount);
        }
        for(const n of shoulder.nodes)for(const i of n.ids){
          // Preserve the level of the woven stripe while rounding the cross-section.
          p.setXYZ(i,n.pos.x,p.getY(i)+.68*(n.pos.y-p.getY(i)),n.pos.z);
        }
      }
    }
    // Secondary cast wardrobe. Skull width and height, hair pigment,
    // free length at the nape, spectacles, visor and crown slouch.
    const costumes=[null,
      [.992,.972,'#4d2d18',1.04,false,false,.014,true],
      [1.04,1.052,'#938776',1.34,true,true,.023],
      [1.006,1.019,'#43332e',1.43,false,false,.007],
      [.939,.97,'#784728',1.34,false,false,0],
      [.945,.988,'#683322',1.11,false,false,-.005],
      [1.103,.985,'#60331b',.87,false,true,.012],
      [1.024,1.031,'#211a17',.84,false,false,.023,true],
      [1.018,1.008,'#211911',.81,true,false,0],
      [.976,.954,'#947466',.74,true,false,.022],
      [1.012,1.021,'#372922',1.16,false,false,.011,true],
      [.954,.983,'#2e2524',1.06,true,false,-.005],
      [.971,1.04,'#573029',1.03,false,false,0],
      [.934,.964,'#42211d',.87,true,false,.009,true],
      [1.058,1.053,'#665a4d',.69,true,true,.003],
      [1.012,1.027,'#4c3426',.86,false,false,.003,true],
    ];
    function tailor(id,style) {
      const p=coat.attributes.position.clone();
      for(let i=0;i<p.count;i++) {
        const layer=coatLayers[i];
        let x=p.getX(i),y=p.getY(i),z=p.getZ(i);
        if (layer===1) {
          if(id===0) {
            y=1.709+(y-1.709)*.857;
            const front=Math.max(0,Math.min(1,(z-.028)/.058));
            // Seat the sweatband against the forehead, under the visor.
            const cuff=front*Math.max(0,Math.min(1,(1.759-y)/.026));
            y+=.005*cuff;
            z+=.006*Math.max(0,Math.min(1,(y-1.72)/.06))-.006*cuff;
          }
          if(style&&id!==2&&!style[7]){
            const loose=ease((y-1.739)/.084);
            y+=style[6]*loose;
            z-=style[6]*1.25*loose;
          }
          if(id===2||style?.[7]) {
            // The original head mesh ends under the hat. Keep the crown to
            // close that opening and roll the knit brim inside the scalp.
            const root=Math.min(1,Math.max(0,(y-1.747)/.052));
            y=1.718+(y-1.718)*.747;
            z*=.74+.16*root;x*=.72+.19*root;
          }
        }
        // The boot, sock and trouser panels are separate islands on this
        // rig. Shape the original weighted shells around the ankle/knee
        // line. Keep the sole contacts and the bend at the ball of the foot.
        if(fitted&&id!==0&&layer===4){
          const side=Math.sign(x),axis=.17+.012*ease((z-.03)/.15);
          const toe=ease((z-.128)/.103),heel=1-ease((z+.026)/.057);
          const upper=ease((y-.015)/.072);
          const arch=ease((z-.017)/.046)*(1-ease((z-.067)/.049));
          if(id===1){
            // Short walking boot, narrow heel and raised instep.
            x=side*(axis+(Math.abs(x)-axis)*(.89+.12*toe+.055*upper));
            y+=.014*arch*(1-upper)+.045*upper*(1-toe);
            z-=.021*toe;
          }else if(id===2){
            // Lightweight runner with a cut-away heel and low throat.
            x=side*(axis+(Math.abs(x)-axis)*(.918+.106*heel-.042*toe));
            y+=.007*heel*ease(y/.024)-.018*upper*(1-.58*heel)-.006*toe*ease(y/.04);
            z-=.01*toe+.006*upper;
          }else{
            // Broad work shoe with a pronounced welt, rolled nose and
            // padded ankle. Give the toe box more depth above the sole.
            const welt=1-ease((y-.022)/.013);
            x=side*(axis+(Math.abs(x)-axis)*(1.04+.076*welt+.07*toe));
            y+=.011*ease(y/.031)+.011*toe*ease(y/.045)+.012*upper;
            z+=toe*.008;
          }
          if(id!==2){
            // Pull the runner's exposed heel cells in behind the leather
            // heel counter. Keep the metatarsal bend and the ground plane.
            const inset=ease((.143-z)/.05)*ease((.071-y)/.025);
            x+=(side*.171-x)*.23*inset;
            z+=.009*heel*inset;
            const sidePanel=ease((z+.023)/.055)*(1-ease((z-.094)/.061))*ease((.139-y)/.037);
            x+=(side*.174-x)*.264*sidePanel;
          }
        }
        if(fitted&&id!==0&&layer===5&&i<24038){
          const side=Math.sign(x),centre=.183-.098*y;
          const dx=Math.abs(x)-centre,dz=z+.014;
          const ankle=1-ease((y-.138)/.168),leg=1-ease((y-.526)/.29);
          // Straight denim, gathered athletic hems and a loose boot cut.
          const rise=[0,.092,.049,-.006][id];
          const taper=[0,-.204,-.102,.052][id]*leg+[0,-.063,-.25,.108][id]*ankle;
          const crease=Math.sin(y*59+side*2.3+id*1.7+19*dx+26*z);
          const knee=Math.exp(-(((y-.51+side*.031)*11)**2));
          const fold=crease*(.059*knee+.065*ankle)+.035*Math.sin(39*y+side*id)*leg;
          const band=ease((.171-y)/.051);
          const hem=id===2?-.15*band:id===1?.091*band:.038*band;
          x=side*(centre+dx*(1+taper+fold+hem));
          z+=dz*(taper*.92+fold+hem)+ankle*[0,.016,.006,.004][id];
          y+=rise*(1-ease((y-.108)/.345))+.006*crease*knee;
        }
        if(layer===8&&id===0) { x*=1.01; z*=1.01; }
        if(layer===9){
          // Draw the lower ribbing into the wrist, inside the sleeve hem.
          const band=ease((1.059-y)/.081);
          const axis=.438+(1.023-y)*.54;
          x+=(Math.sign(x)*axis-x)*.32*band;
          z+=(.078+(1.023-y)*.42-z)*.32*band;
        }
        if(layer===8){
          const bridge=ease((1.601-y)/.124)*ease((z+.128)/.127);
          x*=1-.069*bridge;
          y-=.012*bridge;
          z+=.006*bridge;
        }
        if((layer===7||layer===11)&&Math.abs(x)<.25) {
          const range=Math.max(0,Math.min(1,(1.312-y)/.24))*Math.min(1,(.25-Math.abs(x))/.04);
          const taper=1+[.067,-.068,.008,-.025][id]*range;
          x*=taper;z*=taper;
          y+=range*[-.038,.021,0,.013][id];
        }
        // Cloth bunches above the waist, towards each armpit, and at the
        // bent elbow. Displace the pocket and jacket together, in bind space.
        if(layer===7||layer===11) {
          if(id===2&&layer===11) {
            const foot=1-ease((y-.975)/.026);
            z-=foot*(.003+.005*ease(Math.abs(x)/.18));
            const hem=.181-.613*(y-1.032)-Math.abs(x);
            const edge=ease((y-1.023)/.02)*ease((1.161-y)/.017);
            z+=.0091*edge*Math.exp(-(((hem-.009)*89)**2));
          }
          const a=Math.abs(x),fold=Math.min(1,Math.max(0,(1.47-y)*9))*Math.min(1,Math.max(0,(y-.96)*13));
          const waist=Math.max(0,1-Math.abs(y-1.163)*6.3);
          const tension=Math.max(0,1-Math.abs(a-.18)*12);
          const drape=1.7*Math.sin(11*x+id)+1.42*Math.sin(23*x+id+6*y);
          const cut=Math.exp(-Math.pow((y-1.31)*8.6,2))*Math.min(1,a*24);
          const wrinkle=Math.sin(y*77+a*55+drape*.91+Math.sin(x*29+y*14)*2.3);
          const strain=Math.min(1,Math.abs(z)*15)*Math.max(0,1-Math.abs(a-.139)*8);
          const seam=1-.79*ease((y-1.23)/.12);
          z+=Math.sign(z)*.0046*wrinkle*strain*cut*seam;
          if(a<.032&&z>.05&&id!==2)z-=.0024*Math.exp(-Math.pow(x/.009,2));
          const ripple=waist*Math.sin(67*y+9*x+drape)+tension*Math.sin(81*y+37*a+id)+.58*waist*Math.sin(94*y-17*a+1.03*drape);
          z+=Math.min(1,a*16)*Math.sign(z)*.0047*fold*ripple*seam;
          if(a>.238)x+=Math.sign(x)*fold*.0041*Math.sin(62*y-23*z+id)*seam;
        }
        p.setXYZ(i,x,y,z);
      }
      const trim=fitted?(v=>trimOutfit(v,id)):(v=>v);
      easeShoulders(p);
      // Record the relaxed bind shape, before applying any live pose.
      const cut=p.clone();
      const normals=sculptNormals(p,coat);
      const walkingCoat=geometry(coat,p,trim(coat.index),false);
      const distantCoat=geometry(coat,p,trim(lowCoat),false);
      walkingCoat.setAttribute('normal',normals);distantCoat.setAttribute('normal',normals);
      walkingCoat.setAttribute('cut',cut);distantCoat.setAttribute('cut',cut);
      if(shoulder)for(const g of [walkingCoat,distantCoat]){
        g.setAttribute('skinIndex',shoulder.index);
        g.setAttribute('skinWeight',shoulder.weight);
      }
      return {walkingCoat,distantCoat};
    }

    // Reshape the underlying face, including the eye field, without copying
    // the clerk's live jaw or his animation tracks. Offsets below are metres.
    function portrait(id,costume) {
      const p=face.attributes.position.clone(),x=p.array;
      const shape=face.morphAttributes.position||[];
      const eyes=face.attributes.eyeAt?.array,lids=face.attributes.eyeLids?.array;
      const expression=[
        {knit:.38,brows:.14,narrow:.32,press:.83,tuck:.34},
        {smile:.49,cheeks:.46,brows:.39,press:.28,corners:.15},
        {corners:-.06,knit:.59,narrow:.26,press:.21},
        {corners:.51,brows:.32,cheeks:.48,narrow:.18,smile:.32}
      ][id];
      for (const track of shape) if(expression[track.name]) {
        for(let i=0;i<x.length;i++) x[i]+=expression[track.name]*track.array[i];
      }
      const bump=(v,s)=>Math.exp(-(v*v)/(s*s));
      for (let i=0;i<x.length;i+=3) {
        const ax=Math.abs(x[i]),y=x[i+1],z=x[i+2];
        // The upper helix tucks under the rolled wool and hair at the temple.
        if(id===1&&ax>.068&&z<.008){
          x[i]-=Math.sign(x[i])*.0065*Math.min(1,(ax-.068)/.017)
            *bump(y-1.704,.023)*bump(z+.023,.025);
        }
        if (z<.007 || y<1.563) continue;
        const weight=Math.min(1,(z-.007)/.053)*Math.min(1,(y-1.563)/.019);
        const chin=bump(y-1.594,.032),nose=bump(ax,.021)*bump(y-1.663,.021);
        const bridge=bump(ax,.012)*bump(y-1.686,.018);
        const tip=bump(ax,.01)*bump(y-1.664,.011);
        const wing=bump(ax-.014,.009)*bump(y-1.661,.01);
        const mandible=bump(y-1.606,.031)*bump(ax-.049,.023);
        const lipCorner=bump(y-1.627,.019)*bump(ax-.023,.016);
        const side=x[i]<0?-1:1;
        const cheek=bump(y-1.662,.026)*bump(ax-.045,.026);
        const temple=bump(y-1.69,.031)*bump(ax-.064,.014);
        const cupid=bump(y-1.632,.006)*bump(ax-.006,.0045);
        x[i]+=weight*side*(mandible*[.0034,.001,.002,.004][id]+temple*[.001,-.002,.002,.001][id]);
        x[i+1]+=weight*(cupid*[-.0007,.0013,.0006,-.0009][id]+side*wing*[-.0008,.0005,.0003,.00092][id]);
        x[i+2]+=weight*(cheek*[.0013,.0024,-.0013,.003][id]+side*lipCorner*[-.0007,.0003,-.0003,.0006][id]);
        const eye=bump(y-1.691,.018)*bump(ax-.032,.024);
        const brow=bump(y-1.712,.013)*bump(ax-.033,.028);
        const upperLip=bump(y-1.63,.012)*bump(ax,.03);
        if(eyes&&lids&&lids[i+2]>.01) {
          // Give the cornea and lid margins their own profile. The eye fields
          // are in millimetres in the unmodified mesh.
          const h=eyes[i+1],rim= Math.min(lids[i]-h,h-lids[i+1]);
          const dome=bump(eyes[i],9)*bump(h,6), weight=lids[i+2];
          x[i+2]+=weight*(.00127*dome+.00046*bump(rim+.67,1.03)
            +(id===0?.00085:.0018)*bump(h+16,6)*bump(eyes[i],16));
          x[i+1]+=weight*([.105,.24,.19,.22][id]*h*bump(h,7))* .001;
        }
        x[i]+=weight*(x[i]*(chin*[.19,-.097,-.095,.046][id]+nose*[.152,-.19,-.13,.295][id]+upperLip*[.07,.09,.10,.118][id])
          + side*(eye*[.0018,.0012,-.0018,-.0004][id]+cheek*[.001,.005,-.001,.003][id]
            +mandible*[.0006,-.004,.0015,.003][id]+wing*[.0006,-.0013,-.0005,.002][id])
          +tip*[-.0012,.0005,.0012,.0004][id]);
        x[i+1]+=weight*(brow*side*[.0024,-.0014,.0011,-.0009][id]+chin*[-.004,.009,-.003,.004][id]+nose*[-.002,.003,-.003,.003][id]+tip*[-.0018,.0012,-.001,.0003][id]+upperLip*[.002,.003,-.002,-.0015][id]+lipCorner*[.0004,.001,-.001,.001][id]+side*(.00086*lipCorner-.00062*brow)
          +eye*(ax-.033)*[-.09,.106,-.041,.092][id]+brow*[-.001,.003,-.002,.001][id]);
        if(costume){
          const cast=Math.sin(costume*2.41),angle=Math.cos(costume*1.33);
          x[i]+=weight*side*(.0037*cast*cheek+.0061*angle*mandible+.0025*cast*wing);
          x[i+1]+=weight*(.0038*cast*chin+.002*angle*brow-.0019*cast*nose);
          x[i+2]+=weight*(.0034*cast*nose+.0037*angle*chin-.0039*cast*cheek);
        }
        x[i+2]+=weight*(chin*[.001,-.005,-.003,.001][id]+nose*[.002,-.006,.004,-.006][id]+bridge*[.004,-.003,.004,-.003][id]+tip*[.0004,.0012,.0008,-.0009][id]+upperLip*[-.003,-.003,-.001,.002][id]
          +cheek*[-.001,.0034,-.003,.004][id]+brow*[.002,-.001,.003,.001][id]-mandible*.001);
      }
      return p;
    }

    // Deformation changes the way light rolls across the cheek and nose.
    // Preserve the artist's normals at the edges of UV islands and add
    // the actual change in surface slope to that baseline.
    function slopes(indices,positions) {
      const normals=new Float32Array(positions.length);
      for(let i=0;i<indices.length;i+=3) {
        const a=indices[i]*3,b=indices[i+1]*3,c=indices[i+2]*3;
        const x=positions[b]-positions[a],y=positions[b+1]-positions[a+1],z=positions[b+2]-positions[a+2];
        const j=positions[c]-positions[a],k=positions[c+1]-positions[a+1],l=positions[c+2]-positions[a+2];
        const nx=y*l-z*k,ny=z*j-x*l,nz=x*k-y*j;
        normals[a]+=nx;normals[b]+=nx;normals[c]+=nx;
        normals[a+1]+=ny;normals[b+1]+=ny;normals[c+1]+=ny;
        normals[a+2]+=nz;normals[b+2]+=nz;normals[c+2]+=nz;
      }
      for(let i=0;i<normals.length;i+=3) {
        const a=normals[i],b=normals[i+1],c=normals[i+2],s=1/Math.sqrt(a*a+b*b+c*c+1e-25);
        normals[i]*=s;normals[i+1]*=s;normals[i+2]*=s;
      }
      return normals;
    }
    const slopeCache=new Map();
    function sculptNormals(shaped,base=face) {
      const source=base.attributes.normal,idx=base.index.array;
      if(!slopeCache.has(base))slopeCache.set(base,slopes(idx,base.attributes.position.array));
      const originalSlope=slopeCache.get(base);
      const delta=slopes(idx,shaped.array),dest=source.clone(),n=new T.Vector3();
      for(let i=0,j=0;i<source.count;i++,j+=3) {
        n.fromBufferAttribute(source,i);
        n.x+=.76*(delta[j]-originalSlope[j]);n.y+=.76*(delta[j+1]-originalSlope[j+1]);n.z+=.76*(delta[j+2]-originalSlope[j+2]);
        n.normalize();dest.setXYZ(i,n.x,n.y,n.z);
      }
      return dest;
    }
    // Fit a corneal surface under each eyelid. The original eye-coordinate
    // island gives the canthi, lash line and upper/lower lid heights in mm.
    // Fit after the likeness morphs so the four faces can have different
    // orbital spacing and tilt. The clerk and street-distance LOD retain
    // their original face buffers.
    const eyeRadius=.0152;
    let globe;
    function fitEyes(id,bone,full,blink){
      const {eyeAt:field,eyeLids:lids}=face.attributes;
      const iris=group.userData.eyes?.iris?.value;
      if(!field||!lids||!iris||!full.morphAttributes.position?.[0])return;
      const points=full.attributes.position.clone();
      const closure=full.morphAttributes.position[0].clone();
      const centres=[new T.Vector3(),new T.Vector3()],samples=[0,0],indices=[];
      for(let i=0;i<field.count;i++){
        if(lids.getZ(i)<.9||Math.abs(field.getY(i))>18||Math.abs(field.getX(i))>17)continue;
        indices.push(i);
        if(Math.hypot(field.getX(i),field.getY(i))>1.3)continue;
        const k=points.getX(i)>0?1:0,c=centres[k];
        c.x+=points.getX(i);c.y+=points.getY(i);c.z+=points.getZ(i);
        samples[k]++;
      }
      if(!samples.every(Boolean))return;
      centres.forEach((c,k)=>{c.divideScalar(samples[k]);c.z-=eyeRadius;});
      for(const i of indices){
        const x=points.getX(i),y=points.getY(i),z=points.getZ(i);
        const c=centres[x>0?1:0],r2=(x-c.x)**2+(y-c.y)**2;
        if(r2>=eyeRadius**2)continue;
        const edge=Math.sqrt(eyeRadius**2-r2);
        const h=field.getY(i),top=lids.getX(i)-(id===1?.61:.18),bottom=lids.getY(i);
        const gap=Math.min(top-h,h-bottom);
        // Seat the lash line on the sphere and fold the skin inward under
        // it. On a blink the upper lid travels further than the lower.
        const blend=ease((gap+3.1)/2.5)*ease(edge/.006);
        const depth=c.z+edge;
        const open=depth-Math.max(-.00115,gap*.00048);
        // Re-evaluate the sphere at the *closed* XY. Sampling its open
        // height after a lid slides down leaves a ridge below the lash line.
        const free=1-ease((Math.abs(field.getX(i))-8.3)/6.1);
        closure.setXYZ(i,closure.getX(i)*free,closure.getY(i)*free,closure.getZ(i)*free);
        const u=x+.85*closure.getX(i)-c.x,v=y+.85*closure.getY(i)-c.y;
        const fold=c.z+Math.sqrt(Math.max(0,eyeRadius**2-u*u-v*v));
        const shut=fold+.00042+.00022*ease(Math.abs(h-bottom-.21*(top-bottom))/2.9);
        const front=Math.max(z,depth+.00039);
        const start=front+(open-front)*blend;
        points.setZ(i,start);
        const closed=ease((gap+5.74)/4.15)*ease(edge/.0053);
        const end=Math.max(shut,z+closure.getZ(i)*.85);
        // Keep the corners pinned in XY while still covering the sphere.
        closure.setZ(i,(end+(shut-end)*closed-start)/.85);
      }
      full.setAttribute('position',points);
      full.morphAttributes.position[0]=closure;
      // The iris UVs are fixed on the rotating globe. Reflections respond
      // to the view normal independently of gaze and of the iris pigment.
      if(!globe){
        globe=own(new T.SphereGeometry(eyeRadius,56,40));
        const p=globe.attributes.position,uv=globe.attributes.uv;
        for(let i=0;i<p.count;i++)uv.setXY(i,.5+19.2*p.getX(i),.5-19.2*p.getY(i));
      }
      const pigment=basic(['#d3a888','#ceedec','#c6dee9','#ae855f'][id],.21);
      pigment.map=iris;
      pigment.onBeforeCompile=shader=>{
        shader.uniforms.closeEye=blink;
        shader.fragmentShader=shader.fragmentShader
          .replace('#include <common>','#include <common>\nuniform float closeEye;')
          .replace('#include <map_fragment>',`#include <map_fragment>
            float radius=length(vMapUv-.5);
            vec3 normalEye=normalize(vNormal);
            float shadow=smoothstep(.02,.33,normalEye.y+.22*closeEye);
            float white=smoothstep(.092,.117,radius);
            diffuseColor.rgb*=mix(vec3(1.),vec3(.57,.58,.62)/diffuse,white);
            diffuseColor.rgb*=1.-.49*shadow-.27*smoothstep(.14,.24,radius);
            diffuseColor.rgb*=.72+.28*smoothstep(.004,.014,abs(radius-.101));
          `)
          .replace('#include <opaque_fragment>',`
            vec3 reflected=reflect(-normalize(vViewPosition),normal);
            vec3 windowDir=normalize(mat3(viewMatrix)*vec3(-.24,.16,-.96));
            float light=1.-smoothstep(.025,.145,length(reflected-windowDir));
            float sky=1.-smoothstep(.012,.089,length(reflected-vec3(-.22,.162,.962)));
            float glass=1.-smoothstep(.04,.24,abs(reflected.y-.15));
            outgoingLight+=(vec3(.594,.695,.844)*(light+.45*sky)+.015*glass)*(1.-closeEye);
            #include <opaque_fragment>`);
      };
      pigment.customProgramCacheKey=()=>'Cedar articulated eyes';
      return centres.map((c,k)=>{
        const ball=mesh(bone,globe,pigment,c.x,c.y-1.563,c.z+.026);
        ball.name=k?'Cedar eye L':'Cedar eye R';
        return ball;
      });
    }
    function complexion(id,tint,blink,gaze,exposure) {
      const skin=own(head.material.clone());
      // Compensate warm street light on the original skin, preserve pore detail.
      skin.color.multiply(new T.Color(tint)).multiply(new T.Color(.99,1.265,1.56));
      skin.roughness=.527;
      skin.onBeforeCompile=shader=>{
        head.material.onBeforeCompile(shader);
        Object.assign(shader.uniforms,{eyeBlink:blink,eyeGaze:gaze,portraitState:exposure,portraitSheet:{value:atlas},walker:{value:id},skinGrain:{value:pores},fittedEyes:gaze.fitted});
        shader.vertexShader=shader.vertexShader
          .replace('#include <common>','#include <common>\nattribute vec3 faceRest; varying vec3 facePoint;')
          .replace('#include <begin_vertex>','#include <begin_vertex>\nfacePoint=faceRest;');
        shader.fragmentShader=shader.fragmentShader
          .replace('#include <common>', '#include <common>\nuniform sampler2D portraitSheet,skinGrain;uniform vec4 portraitState; uniform float walker, fittedEyes; varying vec3 facePoint;')
          .replace('#include <map_fragment>', `#include <map_fragment>
          {
            vec3 p=facePoint;
            vec2 q=vec2(.5+5.27344*p.x, .71875-4.6875*(p.y-1.64));
            vec4 grain=texture2D(portraitSheet,clamp(q,vec2(.01,.252),vec2(.99,.998)));
            float front=smoothstep(.012,.05,p.z)*smoothstep(1.558,1.584,p.y);
            float hair=step(.57,q.y)*front;
            float tear=length(vec2((abs(p.x)-.033)*35.,(p.y-1.684)*69.));
            // Soften the painted-in orbital shadow; leave the occlusion
            // under the actual lid, nose and eyebrows intact.
            vec3 skinBase=diffuse*vec3(.408,.186,.115);
            float bag=(1.-smoothstep(.38,1.29,tear))*front;
            diffuseColor.rgb=mix(diffuseColor.rgb,skinBase,.76*bag);
            diffuseColor.rgb*=1.+(walker==1.?.23:walker==2.?.32:.26)*bag;
            diffuseColor.rgb+=bag*vec3(.015,.011,.011);
            if(walker==3.)diffuseColor.rgb*=vec3(.84,1.13,1.31);
            if(walker==1.||walker==2.) {
              float mouth=length(vec2(p.x*31.,(p.y-1.627)*75.));
              float smoothJaw=front*smoothstep(.7,1.17,mouth)*(1.-smoothstep(1.64,1.651,p.y));
              float cover=walker==1.?.64:.31;
              diffuseColor.rgb=mix(diffuseColor.rgb,skinBase*.85,smoothJaw*cover);
            }
            // Ambient occlusion in the nasal opening. The source photo has
            // a light baked into both nostrils, even underneath the brim.
            vec3 ala=vec3((abs(p.x)-.009)*163.,(p.y-1.6571)*252.,(p.z-.105)*119.);
            float opening=1.-smoothstep(.39,1.14,length(ala));
            diffuseColor.rgb*=1.-opening*.83;
            diffuseColor.rgb*=1.-.19*front*smoothstep(1.709,1.731,p.y);
            {
              float lateral=1.-smoothstep(.036,.09,p.z);
              float back=1.-smoothstep(-.043,.004,p.z);
              float strand=cos(1050.*(p.x+.12*p.y+.48*p.z))*.001;
              float hairline=1.746-.042*lateral-.057*back+strand+.002*cos(p.x*166.);
              float root=smoothstep(hairline-.012,hairline+.002,p.y);
              if(walker==2.)root=smoothstep(hairline-.016,hairline+.009,p.y);
              if (walker!=2.)root*=lateral;
              float ear=length(vec2((p.z+.009)*32.,(p.y-1.677)*28.));
              root*=smoothstep(.72,1.03,ear);
              if(walker==3.)root*=smoothstep(1.664,1.723,p.y)*.89;
              vec3 base=walker==1.?vec3(.073,.034,.014):vec3(.025,.014,.010);
              diffuseColor.rgb=mix(diffuseColor.rgb,base*(1.+strand*132.),root);
              if(walker==3.){
                float browLine=p.z+.26*(1.68-p.y);
                float temple=smoothstep(.054,.069,abs(p.x))*smoothstep(-.005,.014,p.z)
                  *(1.-smoothstep(.025,.043,browLine))*smoothstep(1.647,1.691,p.y);
                float stubble=texture2D(skinGrain,vec2(p.z*10.+p.y*1.2,p.y*4.5)).r;
                diffuseColor.rgb=mix(diffuseColor.rgb,base*.6,temple*(.39+.60*stubble));
              }
              if(walker==.0){
                float temple=smoothstep(.058,.071,abs(p.x))*smoothstep(.004,.021,p.z)
                  *(1.-smoothstep(.036,.05,p.z))*smoothstep(1.627,1.679,p.y);
                float hairs=texture2D(skinGrain,vec2(p.z*16.+p.y*3.8,p.y*1.9)).r;
                diffuseColor.rgb=mix(diffuseColor.rgb,base,temple*(.53+.47*hairs));
              }
            }
            vec2 arc=vec2((abs(p.x)-.007)/.058,(1.720-p.y+sign(p.x)*.0007)/.013);
            if(min(arc.x,arc.y)>.0&&max(arc.x,arc.y)<1.&&p.z>.048) {
              vec4 brow=texture2D(portraitSheet,vec2(.5+.25*arc.x,.125+.03125*(walker+arc.y)));
              float border=smoothstep(.01,.13,min(arc.y,1.-arc.y))*smoothstep(.06,.24,arc.x);
              diffuseColor.rgb=mix(diffuseColor.rgb,brow.rgb,.65*brow.a*border);
            }
            float line=abs(p.y-1.716+.12*abs(p.x)+.00087*sin(p.x*173.));
            float tail=smoothstep(.032,.061,abs(p.x))*front*(1.-smoothstep(.0008,.0058,line));
            if(walker==1.) diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.089,.039,.017),.3*tail);
            if(walker==2.) diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.041,.020,.009),.46*tail);
            if(walker==3.) diffuseColor.rgb*=1.-.28*tail;
            float age=smoothstep(1.717,1.73,p.y)*(1.-smoothstep(1.742,1.754,p.y));
            if(walker==.0) {
              vec2 whisker=vec2(abs(p.x),p.y-1.64);
              float beard=smoothstep(.008,.024,whisker.x)*smoothstep(.023,.037,whisker.x)
                *smoothstep(.0,.018,.019-whisker.y);
              float stubble=texture2D(skinGrain,p.xy*13.+p.z*5.).x;
              diffuseColor.rgb*=1.-front*beard*(.22+.31*stubble);
              float lipGuard=smoothstep(.88,1.11,length(vec2(p.x*39.,(p.y-1.625)*113.)));
              float beardEdge=1.-smoothstep(.055,.072,abs(p.x));
              diffuseColor.rgb=mix(diffuseColor.rgb,grain.rgb,grain.a*hair*.96*lipGuard*beardEdge);
              diffuseColor.rgb*=1.-.15*pow(max(.0,cos(920.*(p.y+p.x*p.x))),14.)*age;
              diffuseColor.rgb*=1.-.2*smoothstep(1.7,1.726,p.y)*front;
            } else if (walker==1.) {
              diffuseColor.rgb=mix(diffuseColor.rgb,grain.rgb,.78*grain.a*(front-hair));
              float lip=(1.-smoothstep(.13,.8,length(vec2(p.x*31.,(p.y-1.629)*80.))))*front;
              diffuseColor.rgb*=mix(vec3(1.08,1.18,1.27),vec3(.95,.61,.81),lip);
            } else if(walker==2.) {
              diffuseColor.rgb=mix(diffuseColor.rgb,grain.rgb,.17*grain.a*hair);
            } else {
              float whiskers=(1.-smoothstep(.003,.006,abs(p.y-1.641+abs(p.x)*.53)))*front;
              diffuseColor.rgb=mix(diffuseColor.rgb,grain.rgb,grain.a*whiskers*(1.-smoothstep(.024,.031,abs(p.x))));
            }
            vec2 skinUv=vec2(p.x-.54*sign(p.x)*p.z*min(1.,abs(p.x)*23.),p.y+.12*p.z)+walker*.53;
            vec3 pore=texture2D(skinGrain,skinUv*11.7).rgb-.5;
            vec3 pigment=texture2D(skinGrain,skinUv*1.9).rgb-.5;
            // Capillaries are warmer along the cheekbone and nose. Keep the
            // lip border irregular and let its thin vertical furrows catch
            // the window without redrawing the mouth when it opens.
            vec2 cheekUv=vec2((abs(p.x)-.045)*41.,(p.y-1.663)*64.);
            float cheekTone=(1.-smoothstep(.3,1.4,length(cheekUv)))*front;
            vec3 micro=texture2D(skinGrain,skinUv*5.4).rgb-.5;
            float lipTone=(1.-smoothstep(.63,1.03,length(vec2(p.x*33.,(p.y-1.626)*106.))+micro.r*.1))*front;
            float furrow=sin(p.x*2481.+micro.g*2.+2.*sin(p.y*270.))*(1.-smoothstep(.0005,.0014,fwidth(p.x)));
            diffuseColor.rgb*=1.+pore.x*.21+pigment.y*.095+vec3(.047,.076,.099)*pigment.x;
            diffuseColor.rgb*=mix(vec3(1.),vec3(1.06,.956,.958),cheekTone);
            float throat=(1.-smoothstep(1.503,1.588,p.y))*(1.-smoothstep(.049,.079,abs(p.x)));
            diffuseColor.rgb*=1.-.42*throat;
            diffuseColor.rgb=mix(diffuseColor.rgb,skinBase,.13*portraitState.z*front);
            diffuseColor.rgb*=mix(vec3(1.),vec3(1.,1.06,1.12)*(.88+.059*furrow),lipTone);
            float sun=(1.-smoothstep(.2,1.,length(cheekUv)))*smoothstep(.25,.49,micro.r);
            diffuseColor.rgb*=1.-sun*(walker==1.?.23:.118);
            float noseRim=(1.-smoothstep(.001,.0045,abs(abs(p.x)-.016+.13*(p.y-1.655))))*smoothstep(1.649,1.656,p.y)*(1.-smoothstep(1.656,1.663,p.y));
            diffuseColor.rgb*=1.-.15*noseRim*front;
            // Soften the painted beard in the younger actors. Keep a faint
            // warm hue through the lips without a hard tone transition.
            if(walker==1.||walker==2.) {
              float shade=length(vec2(p.x*26.,(p.y-1.64)*92.));
              diffuseColor.rgb=mix(diffuseColor.rgb,skinBase*(walker==1.?vec3(1.13,1.16,1.19):vec3(1.02)),.45*front*(1.-smoothstep(.43,1.06,shade))*(1.-lipTone));
            }
            if(walker==.0||walker==3.) {
              float beardZone=(1.-smoothstep(1.611,1.645,p.y))*(1.-smoothstep(.05,.071,abs(p.x)));
              diffuseColor.rgb*=1.-front*beardZone*(1.-lipTone)*smoothstep(.06,.4,micro.y)*.26;
            }
          }`)
          .replace('#include <opaque_fragment>',`
            vec3 nasal=vec3((abs(facePoint.x)-.009)*163.,(facePoint.y-1.6571)*252.,(facePoint.z-.105)*119.);
            outgoingLight*=mix(vec3(.21,.135,.112),vec3(1.),smoothstep(.46,1.06,length(nasal)));
            outgoingLight*=mix(vec3(1.),vec3(.76,.81,.9),portraitState.y);
            outgoingLight+=vec3(.007,.009,.014)*portraitState.y;
            float canopyEdge=smoothstep(1.685,1.739,facePoint.y);
            outgoingLight*=1.-.17*canopyEdge*(walker==2.?1.31:1.);
            outgoingLight+=eyeWet*vec3(.015,.014,.016);
            float lidHeight=mix(vEyeLids.y,vEyeLids.x,.21);
            float closure=eyeBlink*vEyeLids.z*(1.-smoothstep(11.,16.,abs(vEyeAt.x)));
            float seam=abs(vEyeAt.y-lidHeight);
            outgoingLight*=1.-closure*(1.-smoothstep(.45,3.9,seam))*.47;
            #include <opaque_fragment>`)
          .replace('vEyeAt.y - 1.42', 'vEyeAt.y - .21')
          .replace('vEyeAt.x - eyeGaze.x * 4.4','vEyeAt.x - eyeGaze.x * 5.8 + sign(facePoint.x)*portraitState.w')
          .replace('eyeGaze.y * 2.4','eyeGaze.y * 4.7')
          .replace('float under = vEyeLids.x -','float under = vEyeLids.x - (walker==1.?.61:.18)*(1.-eyeBlink) -')
          .replace('diffuseColor.rgb = mix(diffuseColor.rgb, mix(lid, ball, seen), here);',`
          // Match the moving lid to the surrounding skin across a full blink.
          float aperture=1.-smoothstep(.0,1.,eyeBlink);
          float lashes=(1.-smoothstep(.11,(walker==1.?1.16:.91)+.31*eyeBlink,abs(under+.17)))
            *(1.-smoothstep(9.4,14.8,abs(vEyeAt.x)));
          float rim=1.-smoothstep(.06,.71,abs(over+.14));
          float socket=1.-smoothstep(.0,2.4,abs(under+1.1));
          lid=mix(lid,vec3(.314,.132,.085),.63)*(walker==3.?vec3(.63,.43,.34):walker==1.?vec3(1.14,1.06,1.03):vec3(1.));
          lid*=1.-.17*socket;
          lid=mix(lid,vec3(.018,.007,.004),.88*lashes);
          lid+=vec3(.059,.027,.024)*rim*aperture*(1.-smoothstep(7.,14.,abs(vEyeAt.x)));
          float iris=smoothstep(.101,.118,length(spot-.5));
          // Fibres around the pupil and a darker limbal rim.
          vec2 radial=spot-.5;
          float irisR=length(radial)*9.;
          float spoke=atan(radial.y,radial.x+.00001)*.159155;
          float fleck=texture2D(skinGrain,vec2(spoke,irisR*.012)).r;
          float ring=smoothstep(.28,.55,irisR)*(1.-smoothstep(.83,1.,irisR));
          ball*=1.+ring*(fleck-.16)*1.74;
          ball*=1.-.25*(1.-smoothstep(.03,.15,abs(irisR-.925)));
          float falloff=1.-smoothstep(6.,15.,abs(vEyeAt.x));
          float lightLeak=smoothstep(.1,4.,under)*smoothstep(-.7,1.8,over);
          vec3 white=mix(vec3(.56,.35,.34),vec3(.88,.85,.82),falloff);
          ball*=mix(vec3(.98),white*(.92+.36*lightLeak),iris);
          ball+=vec3(.015,.017,.022)*falloff*lightLeak;
          ball*=1.-.31*(1.-falloff);
          seen*=1.-fittedEyes;
          diffuseColor.rgb=mix(diffuseColor.rgb,mix(lid,ball,seen),here);
          `)
          .replace('eyeWet = here * seen;',`eyeWet = here * seen;
          vec3 eyeView=normalize(vViewPosition);
          vec3 eyeNormal=normalize(vNormal);
          vec2 reflectAt=vec2(.538,.533)+.028*(eyeView-eyeNormal).xy-.024*eyeGaze.xy;
          float lowerLine=(1.-smoothstep(.04,.28,abs(over-.26)))*aperture*falloff;
          float tearDuct=smoothstep(.006,.014,-vEyeAt.x*sign(facePoint.x)*.001);
          diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.415,.163,.141),.66*tearDuct*eyeWet);
          diffuseColor.rgb+=eyeWet*lowerLine*vec3(.202,.149,.132);
          vec2 glint=(spot-reflectAt)*vec2(.9,1.4);
          vec3 dye=walker==1.?vec3(.83,1.14,1.22):walker==2.?vec3(.81,1.14,1.46):walker==3.?vec3(.51,.34,.24):vec3(.91,.63,.49);
          diffuseColor.rgb*=mix(vec3(1.),dye,eyeWet*(1.-iris));
          float skyStrip=(1.-smoothstep(.0,.033,abs(spot.y-.54)))*(1.-smoothstep(.043,.11,abs(spot.x-.50)));
          float reflected=aperture*smoothstep(-.15,1.49,under)*smoothstep(.0,1.3,over)
            *smoothstep(.02,.61,dot(eyeNormal,eyeView));
          float windowLight=1.-smoothstep(.004,.023,length(glint));
          float pane=(1.-smoothstep(.002,.012,abs(glint.x+.036)))*(1.-smoothstep(.006,.026,abs(glint.y)));
          diffuseColor.rgb+=eyeWet*reflected*vec3(1.23,1.29,1.42)*(windowLight+.12*skyStrip+.24*pane);
          diffuseColor.rgb+=eyeWet*vec3(.034,.031,.028)*(1.-smoothstep(.1,.66,over));
          `)
          .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
            float lipWet=(1.-smoothstep(.59,1.,length(vec2(facePoint.x*34.,(facePoint.y-1.626)*112.))))*smoothstep(.065,.08,facePoint.z);
            float fineGloss=texture2D(skinGrain,facePoint.xy*5.67).b;
            float tzone=1.-smoothstep(.004,.028,abs(facePoint.x));
            roughnessFactor=clamp(roughnessFactor-.139*lipWet-.066*tzone+.118*(fineGloss-.5),.31,.78);
            roughnessFactor+=.12*eyeBlink*(1.-smoothstep(.0,1.,length(vec2((abs(facePoint.x)-.033)*42.,(facePoint.y-1.685)*84.))));
            `)
          .replace('mix(normal, nonPerturbedNormal, eyeWet)', `mix(normal, nonPerturbedNormal,
          max(eyeWet,(1.-smoothstep(.35,1.1,length(vec2((abs(facePoint.x)-.033)*36.,(facePoint.y-1.682)*65.))))*.91))`);
      };
      skin.customProgramCacheKey=()=>'Cedar street portraits';
      return skin;
    }

    function wardrobe(id,coatColor,denim,hat,tint,exposure,style) {
      const jacket=basic('#ffffff');
      jacket.userData.cuffs={value:new T.Vector2()};
      jacket.map=body.material.map;jacket.normalMap=body.material.normalMap;
      jacket.onBeforeCompile=shader=>{
        Object.assign(shader.uniforms, { uniformed:{value:style?1:0},weather:exposure,cuffs:jacket.userData.cuffs,coatDye:{value:new T.Color(coatColor)},jeansDye:{value:new T.Color(denim)},
          capDye:{value:new T.Color(hat)},handDye:{value:new T.Color(tint)},printSheet:{value:atlas},fibres:{value:hairDye()},walker:{value:id} });
        shader.vertexShader=shader.vertexShader
          .replace('#include <common>', '#include <common>\nattribute float wardrobe; attribute vec3 cut; varying vec4 outfit;uniform vec2 cuffs;')
          .replace('#include <begin_vertex>', '#include <begin_vertex>\noutfit=vec4(cut,wardrobe);\nif(wardrobe==5.) { float flex=position.x>0.?cuffs.x:cuffs.y; float hem=1.-smoothstep(.102,.259,position.y); float crease=sin(82.*position.y+19.*position.x); transformed.y+=flex*hem*(.021+.007*crease); transformed.z+=.009*flex*hem*crease; }');
        shader.fragmentShader=shader.fragmentShader
          .replace('#include <common>',`#include <common>
          varying vec4 outfit; uniform vec3 coatDye,jeansDye,capDye,handDye;
          uniform sampler2D printSheet,fibres; uniform float walker,uniformed;uniform vec4 weather;
          float ridge=0.,teeth=0.;
          float stitch(float p,float d) {
            float w=max(.0003,fwidth(p));
            return 1.-smoothstep(d-w,d+w,abs(p));
          }
          float checks(float x) {
            float a=fract(x);
            float d=clamp(fwidth(x),.004,.14);
            return .62+.29*smoothstep(.45-d,.45+d,a)+.24*smoothstep(.94-d,.94+d,a)
              -.16*smoothstep(.74-d,.74+d,a)+.24*smoothstep(.84-d,.84+d,a);
          }`)
          .replace('#include <map_fragment>', `#include <map_fragment>
          {
            vec3 p=outfit.xyz;
            float part=floor(outfit.w+.5);
            float ax=abs(p.x);
            vec3 cloth=diffuseColor.rgb;
            float nap=texture2D(fibres,vMapUv*vec2(35.,25.)+vMapUv.yx*vec2(9.,-14.)).r;
            if (part==1.) {
              float knitAngle=atan(p.x,p.z)*168.;
              float rib=cos(knitAngle)*(1.-smoothstep(1.34,3.26,fwidth(knitAngle)));
              float knit=.70+.38*clamp(dot(cloth,vec3(90.)),0.,1.)+.066*rib;
              vec3 dye=capDye;
              if(walker==.0) {
                float arc=atan(p.x,p.z);
                float join=sin(arc*3.)*.029;
                float side=stitch(abs(join)-.0025,.00052);
                knit*=1.-.25*stitch(join,.0018)+side*.29*(.7+.3*cos(p.y*1760.));
                ridge=.0009*stitch(join,.003)+.00014*side;
              }else ridge=.00029*rib;
              if(walker==2.) {
                float a=atan(p.x,p.z)+1.34*(p.y-1.74);
                knit=.88+.32*cos(53.*a)+.14*cos(217.*a)*(1.-smoothstep(.006,.015,fwidth(a)));
              }
              if(uniformed<.5&&walker!=2.&&p.z>.04) {
                vec2 q=vec2(.5+p.x/.078,((walker==.0?1.769:1.775)-p.y)/(walker==.0?.029:.039));
                if(min(q.x,q.y)>.0&&max(q.x,q.y)<1.) {
                  vec4 badge=texture2D(printSheet,vec2((q.x+walker)*.25,.125+q.y*.125));
                  dye=mix(dye,badge.rgb,.88*badge.a);
                }
              }
              float wool=dot(vMapUv,vec2(2360.,-1150.));
              float grain=(1.-smoothstep(1.1,3.25,fwidth(wool)))*cos(wool);
              knit*=1.+.089*grain+.104*(nap-.44);
              if(uniformed<.5&&p.z>.05&&walker!=2.){
                float edge=min(.039-ax,(walker==.0?.0145:.0195)-abs(p.y-(walker==.0?1.7545:1.7555)));
                float border=stitch(edge+.0007,.00105)*(.66+.34*cos((p.x+p.y)*1964.));
                knit*=1.-.28*border;
                ridge+=.00122*border;
              }
              diffuseColor.rgb=dye*knit*(.80+.25*nap);
            } else if (part==2.) {
              vec3 skin=handDye*vec3(.87,1.21,1.54);
              vec3 reflectance=mix(cloth*vec3(.73,.77,.81),vec3(.351,.18,.123),.27);
              if(walker==3.)skin*=vec3(.82,1.06,1.27);
              diffuseColor.rgb=reflectance*skin;
              // Nail beds follow the UV islands in bind space, including
              // the thumb which sits obliquely to the other four digits.
              vec3 digit=vec3(ax,p.y,p.z);
              vec3 thumb=(digit-vec3(.466,.911,.216))*vec3(113.,121.,88.);
              float nail=length(vec3(thumb.x,.49*thumb.y-.36*thumb.z,thumb.z));
              for(int j=0;j<4;j++){
                vec3 centre=j==0?vec3(.504,.831,.149):j==1?vec3(.499,.832,.175):
                  j==2?vec3(.501,.835,.122):vec3(.486,.856,.105);
                vec3 local=(digit-centre)*vec3(225.,104.,161.);
                nail=min(nail,length(local));
              }
              float bed=1.-smoothstep(.75,1.14,nail);
              float cuticle=stitch(nail*.009-.008,.00076);
              diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.538,.292,.226)*sqrt(handDye),.84*bed);
              diffuseColor.rgb*=1.+.23*cuticle;
              ridge+=bed*.00061-.00037*cuticle;
            } else if (part==4.) {
              vec3 leather=walker==.0?vec3(.115,.057,.027):walker==2.?vec3(.51,.49,.42):walker==1.?vec3(.17,.086,.056):vec3(.069,.055,.047);
              vec3 rubber=walker==2.?vec3(.39,.36,.32):vec3(.034,.024,.019);
              float dirty=1.-smoothstep(.009,.043,p.y+.012*(nap-.5));
              float side=smoothstep(.023,.044,abs(ax-.17));
              float unit=stitch(p.y-.016,.0095)*stitch(p.z-.019,.068)*side;
              float rim=unit*(1.-smoothstep(.13,.39,dot(cloth,vec3(.31))));
              float edge=walker==3.?.039:walker==2.?.028:walker==1.?.033:.029;
              vec3 wear=mix(leather,rubber,1.-smoothstep(edge-.003,edge+.003,p.y));
              if(walker==1.||walker==3.){
                float thread=stitch(p.y-edge-.004,.00078)*(.68+.32*sin(1100.*(p.x+p.z)))*smoothstep(.096,.135,p.z);
                wear+=thread*vec3(.21,.15,.09);
                ridge+=thread*.0007;
              }else if(walker==2.){
                float overlay=stitch(p.y-.073+.29*(p.z-.094),.007)*side*smoothstep(.036,.052,p.z);
                wear=mix(wear,vec3(.112,.039,.045),overlay);
                ridge+=.00087*overlay;
              }
              diffuseColor.rgb=cloth*wear*(1.-.49*rim-.32*dirty);
              diffuseColor.rgb+=dirty*dirty*vec3(.035,.021,.013)*(.12+.61*(1.-smoothstep(-.046,.03,p.z)))*nap;
              ridge+=.00078*rim;
            } else if(part==5.) {
              float value=clamp(.21+dot(cloth,vec3(12.)),.22,1.43);
              float twill=dot(vMapUv,vec2(3120.,-2910.));
              float knee=(1.-smoothstep(.025,.124,abs(p.y-.525+(nap-.5)*.031)))*smoothstep(.012,.075,p.z);
              float hem=walker==1.?.204:walker==2.?.161:walker==3.?.106:.112;
              float cuff=1.-smoothstep(.009,.038,abs(p.y-hem+.012*sin(72.*ax)+.007*(nap-.5)));
              float wear=knee*.76+cuff*.53;
              value*=1.+mix(.095,.031,wear)*cos(twill)*(1.-smoothstep(1.25,3.,fwidth(twill)));
              value*=1.+.23*knee+cuff*(.17+.46*(nap-.48));
              ridge+=cuff*.00063*(nap-.45);
              diffuseColor.rgb=value*mix(jeansDye,vec3(.22,.212,.19),.103*wear)*(.77+.29*nap);
              if(walker==2.&&p.y>.119&&p.y<.192)diffuseColor.rgb*=.64+.102*cos(p.x*1038.);
              if(walker==1.)diffuseColor.rgb+=vec3(.12,.085,.056)*stitch(p.y-hem-.014,.00084);
            } else if(part==10.) {
              vec3 ribDye=walker==1.?vec3(.44,.42,.35):walker==2.?vec3(.09,.088,.085):walker==3.?vec3(.31,.23,.16):vec3(.83,.72,.62);
              float arc=atan(p.x,p.z+.025)*106.;
              float rib=cos(arc)*(1.-smoothstep(1.3,3.12,fwidth(arc)));
              float rolled=smoothstep(.062,.086,ax);
              vec3 facing=mix(ribDye*.08,coatDye*.31,rolled);
              diffuseColor.rgb=max(diffuseColor.rgb*ribDye,facing)*(.91+.085*rib);
              diffuseColor.rgb+=rolled*coatDye*(.114+.042*rib);
              ridge=.00021*rib;
            } else if(part>=7.) {
              vec2 old=abs(vMapUv-vec2(.1604,.1116));
              if(part==7.&&old.x<.036&&old.y<.015)
                cloth=texture2D(map,vMapUv+vec2(.0,.026)).rgb;
              float weave=clamp(.18+dot(cloth,vec3(31.)),.21,1.38);
              // Worn flecks and ribs resolve on inspection, then filter out
              // as the fibre pitch falls below one fragment.
              vec2 threadUv=vMapUv*vec2(4700.,5200.);
              float filterKnit=1.-smoothstep(1.1,3.5,max(fwidth(threadUv.x),fwidth(threadUv.y)));
              weave*=.8+.254*nap+filterKnit*.105*cos(threadUv.x)*sin(threadUv.y);
              weave*=.92+.08*cos(18.*p.y+7.*ax)+.035*cos(57.*p.y+20.*p.z);
              vec3 dye=coatDye;
              ridge=.00044*(nap-.75)+.00009*filterKnit*cos(threadUv.x)*sin(threadUv.y);
              bool chest=part==7.||part==11.;
              bool sleeve=vMapUv.x>.65&&ax>.20;
              float along=dot(vec2(ax-.183,1.445-p.y),vec2(.49,.87));
              // A continuous bind-space panel coordinate survives the UV
              // split across the shoulder as the arm rolls and lifts.
              float armPanel=smoothstep(.138,.273,ax-.21*(p.y-1.362)+.04*p.z);
              float level=mix(p.y,1.445-along,armPanel);
              if(part==9.) {
                float cuff=dot(vec2(ax-.439,p.y-1.023),vec2(.82,.57));
                float ribs=cos(cuff*1740.)*(1.-smoothstep(1.,3.,fwidth(cuff)*1740.));
                dye*=.67+.12*ribs;
                ridge+=.00032*ribs;
              }
              if(part==8.) {
                float fold=p.y-1.494-.49*ax+.22*p.z;
                float cord=stitch(fold,.0023);
                float thread=stitch(fold+.004,.00063)*(.74+.26*sin((ax+p.z)*1702.));
                dye*=1.+.21*cord+.38*thread;
                ridge+=.00174*cord+.00082*thread;
              }
              if(sleeve){
                float seam=level-1.37+.015*p.z;
                float groove=stitch(seam,.0013);
                float top=stitch(abs(seam)-.0032,.00058);
                ridge+=.00051*top-.0012*groove;
                weave*=1.-groove*.43+.24*top*(.64+.36*sin(1570.*p.z));
              }
              if(walker==.0) {
                // Shoulder yoke with worn reflective piping and antique brass zip.
                if(chest && level>1.31)dye*=vec3(.21,.28,.36);
                if(chest) {
                  dye=mix(dye,vec3(.58,.56,.44),.78*stitch(level-1.302,.006));
                  dye=mix(dye,vec3(.58,.56,.44),.65*stitch(level-1.29,.0014));
                }
              } else if(walker==1.) {
                // Resolve plaid in rest space. UV island boundaries cut
                // across the deltoid, so use one continuous armhole instead.
                float armhole=ax-.208-.25*(p.y-1.382)+.014*p.z;
                float across=smoothstep(-.005,.016,armhole);
                vec2 cutPanel=vec2(p.x+.31*p.z,p.y);
                vec2 sleeveDelta=vec2(sign(p.x)*(.49*(p.y-1.382)-.13*(ax-.208)),
                    -.49*armhole-.13*(p.y-1.382));
                if(part!=9.) {
                  vec2 period=11.7*(cutPanel+sleeveDelta*across);
                  dye*=checks(period.x)*checks(period.y);
                  vec2 threadWidth=clamp(fwidth(period),.002,.044);
                  vec2 threads=1.-smoothstep(.025-threadWidth,.025+threadWidth,abs(fract(period-.73)-.5));
                  float thread=max(threads.x,threads.y);
                  float fine=1.-smoothstep(.073,.33,max(fwidth(period.x),fwidth(period.y)));
                  dye=mix(dye,vec3(.52,.34,.20),.46*thread*fine);
                  float seam=stitch(armhole,.0017);
                  float dash=stitch(abs(armhole)-.004,.0006)*(.64+.36*sin((p.z+p.y)*1485.));
                  dye*=1.-.38*seam+.34*dash;
                  ridge+=.0007*dash-.0012*seam;
                }
              } else if(walker==2.) {
                if(part==11.) {
                  float edge=p.y-.983+.006*cos(p.x*17.);
                  float seam=stitch(abs(edge-.005)-.002,.00073)*(.66+.34*sin(p.x*1376.));
                  dye*=.94+.47*seam;
                  ridge+=.00085*seam;
                  float d=.181-.613*(p.y-1.032)-ax;
                  float cut=smoothstep(1.022,1.045,p.y)*(1.-smoothstep(1.13,1.158,p.y));
                  float fold=stitch(d-.011,.0075)*cut;
                  float inner=stitch(d-.002,.0049)*cut;
                  float dash=stitch(d-.017,.00092)*cut*(.69+.31*sin(p.y*1430.));
                  float ends=stitch(abs(p.y-1.089)-.053,.0023)*stitch(d-.009,.011);
                  dye*=1.+.18*fold-.71*inner;
                  dye=mix(dye,vec3(.27,.092,.07),.42*dash+.65*ends);
                  ridge+=.0014*fold-.0016*inner+.00063*(dash+ends);
                }
                if(sleeve) {
                  dye=mix(dye,vec3(.77,.69,.55),.78*stitch(level-1.237,.018));
                  dye=mix(dye,vec3(.77,.69,.55),.78*stitch(level-1.20,.006));
                }
              } else if(chest) {
                dye=mix(dye,vec3(.25,.036,.034),stitch(level-1.278,.033));
                dye=mix(dye,vec3(.59,.50,.42),stitch(level-1.323,.013));
              }
              if(chest&&p.z>.038&&!sleeve) {
                vec2 q=walker==2.?vec2(.5+p.x/.30,(1.39-p.y)/.15):vec2(.5+(p.x-.106)/.10,(1.388-p.y)/.05);
                if(uniformed<.5&&min(q.x,q.y)>.0&&max(q.x,q.y)<1.) {
                  vec4 print=texture2D(printSheet,vec2((q.x+walker)*.25,q.y*.125));
                  float ink=.84+.12*nap;
                  if(walker==2.)ink*=smoothstep(.47,.68,nap);
                  dye=mix(dye,print.rgb,ink*print.a);
                  if(walker!=2.) {
                    float d=min(.1*min(q.x,1.-q.x),.05*min(q.y,1.-q.y));
                    float rim=stitch(d-.0047,.00072);
                    ridge+=.00115*print.a+.00035*rim;
                    dye*=1.+rim*(.36+.3*sin((q.x+q.y)*229.));
                  }else ridge+=.00019*print.a;
                }
                if(walker!=2.&&p.y<1.456) {
                  float zip=stitch(p.x,.0073);
                  // Double topstitch follows the placket down to the hem.
                  float dash=.51+.42*sin(1460.*p.y);
                  float stitches=stitch(abs(ax-.0118)-.0014,.0005);
                  dye*=1.+.46*dash*stitches;
                  dye=mix(dye,vec3(.008,.009,.007),zip);
                  float interlock=cos(2770.*p.y+1.18*sign(p.x));
                  float fine=1.-smoothstep(.001,.0026,fwidth(p.y));
                  teeth=stitch(p.x,.0027)*(.71+.26*interlock*fine);
                  dye=mix(dye,vec3(.21,.156,.102),teeth);
                  dye*=1.-.42*stitch(ax-.0082,.00073);
                  ridge+=.00121*teeth-.00085*zip+.00055*stitches*dash;
                  dye=mix(dye,vec3(.11,.074,.052),stitch(p.x,.006)*stitch(p.y-1.412,.0035));
                  if(walker==.0) {
                    // Weathering at the hem, shoulder seam and slant pockets.
                    float patchAge=clamp(.28+.72*(.55+.45*sin(137.*p.x+27.*p.y))*cos(p.z*94.),.0,1.);
                    dye*=1.-.29*patchAge*(1.-smoothstep(.87,1.05,p.y));
                    if (p.z>.115 && ax>.112 && ax<.155) {
                      float welt=p.y-.78-1.55*ax;
                      dye*=1.-.48*stitch(welt,.010);
                      dye+=vec3(.028,.018,.006)*stitch(welt-.013,.0013);
                    }
                  }
                }
              }
              // Cloth folds open around the armpit as the sleeve swings.
              if(chest) {
                float underarm=1.-smoothstep(.008,.067,abs(ax-.209));
                weave*=1.-.27*underarm*(1.-smoothstep(1.31,1.43,p.y));
                if(!sleeve&&p.z>.02) {
                  float binding=p.y-1.39-ax*.53;
                  weave*=1.-.3*smoothstep(-.035,.036,binding)*smoothstep(.02,.08,p.z)*(1.-smoothstep(.10,.176,ax));
                  float seam=p.y-(walker==3.?1.31:1.301);
                  if(walker==3.||walker==.0) {
                    float joins=stitch(seam,.00095);
                    float top=stitch(seam-.0027,.00072);
                    ridge+=.00066*top-.00087*joins;
                    weave*=1.-.32*joins+.27*top*(.63+.37*sin(1430.*ax));
                  }
                }
              }
              float runoff=smoothstep(.04,.18,abs(p.x))*.51+smoothstep(1.04,1.49,p.y)*.47;
              float damp=weather.x*(.3+.69*runoff+.14*(nap-.51));
              if(outfit.w==7.&&abs(outfit.x)<.144&&p.y>1.41)weave=max(weave,.43);
              diffuseColor.rgb=dye*mix(weave,.88,.28*weather.z)*(1.-.42*damp);
            } else if(part==6.) {
              diffuseColor.rgb=coatDye*.68;
              diffuseColor.rgb*=mix(vec3(1.),vec3(.78,.85,.98),weather.y*smoothstep(.84,1.39,p.y));
            }
          }`)
          .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
            roughnessFactor=mix(roughnessFactor,.94,.37*weather.z);
            float rainZone=smoothstep(.14,.25,abs(outfit.x))*.53+smoothstep(1.04,1.49,outfit.y)*.46;
            roughnessFactor-=weather.x*rainZone*.39*step(6.5,outfit.w);
            roughnessFactor=mix(roughnessFactor,.39,teeth);`)
          .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
            // The normal map retains the fabric grain. Layer seam relief in
            // view space so it stays on a curved, skinned sleeve in motion.
            vec3 du=dFdx(-vViewPosition),dv=dFdy(-vViewPosition);
            vec3 ru=cross(dv,normal),rv=cross(normal,du);
            float det=dot(du,ru);
            vec3 grad=(ru*dFdx(ridge)+rv*dFdy(ridge))*sign(det)/max(1.e-9,abs(det));
            normal=normalize(normal-grad*min(.63,.27/max(.002,length(grad))));`);
      };
      jacket.customProgramCacheKey=()=>'Cedar tailoring';
      return jacket;
    }

    // A single indexed shell for each curved accessory. All dimensions are
    // relative to the head or grip, so the fitting follows changes in gait.
    function surface(rows,cols,point) {
      const vertices=[],indices=[];
      for(let i=0;i<=rows;i++)for(let j=0;j<=cols;j++) {
        vertices.push(...point(i/rows,j/cols));
        if(!i||!j)continue;
        const d=i*(cols+1)+j,a=d-cols-2,b=a+1,c=d-1;
        indices.push(a,c,b,b,c,d);
      }
      const g=own(new T.BufferGeometry());
      g.setAttribute('position',new T.Float32BufferAttribute(vertices,3));g.setIndex(indices);g.computeVertexNormals();
      return g;
    }
    function lineTube(parent,mat,pts,radius,closed=false) {
      const path=new T.CatmullRomCurve3(pts.map(p=>new T.Vector3(...p)),closed);
      return mesh(parent,own(new T.TubeGeometry(path,Math.max(6,pts.length*2),radius,6,closed)),mat);
    }

    // Swept locks, clustered into one draw per actor. Keep the roots under
    // the knit or inside the hair volume so there are no floating cards.
    let lockMap;
    function hairDye() {
      if(lockMap)return lockMap;
      const c=document.createElement('canvas');c.width=128;c.height=128;
      const ctx=c.getContext('2d');
      ctx.fillStyle='#ccc';ctx.fillRect(0,0,128,128);
      for(let i=0;i<97;i++) {
        const x=(i*17)%128,k=Math.round(191+60*Math.sin(i*2.176));
        ctx.strokeStyle='rgb('+k+','+k+','+k+')';
        ctx.beginPath();ctx.moveTo(x,0);
        ctx.bezierCurveTo(x+2,42,x-3,79,x,128);ctx.stroke();
      }
      lockMap=own(new T.CanvasTexture(c));lockMap.wrapS=lockMap.wrapT=T.RepeatWrapping;
      return lockMap;
    }
    // A continuous welt, outsole and leather quarter replace the heel
    // insert. Skin the forefoot to the toe so the sole rolls on push-off.
    function bootHeels(id,bones,joints,skinned){
      if(!fitted||id!==1&&id!==3)return;
      const short=id===1;
      const profile=[[.001,.10],[.001,.937],[.004,.997],[.011,1],[.013,.975],[.016,.975],
        [.018,1],[.029,.994],[.031,1.019],[.034,1.019],[.036,.97],[.045,.96],
        [.053,.956],[.071,.934],[.078,.89],[.096,.85],[.098,.7]];
      const rubber=basic(short?'#36271e':'#211b16',.84);
      rubber.side=T.DoubleSide;
      rubber.onBeforeCompile=shader=>{
        shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 outsole;')
          .replace('#include <begin_vertex>','#include <begin_vertex>\noutsole=position;');
        shader.fragmentShader=shader.fragmentShader.replace('#include <common>','#include <common>\nvarying vec3 outsole;')
          .replace('#include <map_fragment>',`#include <map_fragment>
            float h=outsole.y;
            float toe=smoothstep(.157,.244,outsole.z);
            float welt=smoothstep(.033,.037,h-.016*toe);
            float grain=fract(71.*sin(1474.*outsole.x+677.*outsole.z+375.*h));
            diffuseColor.rgb*=.91+.09*sin(2267.*h);
            diffuseColor.rgb+=welt*vec3(.058,.022,.010)*(.81+.19*grain);
            float thread=1.-smoothstep(.00037,.00115,abs(h-.032-.016*toe));
            diffuseColor.rgb+=thread*vec3(.14,.087,.041)*smoothstep(-.5,.25,sin(934.*(abs(outsole.x)+outsole.z)));
          `);
      };
      rubber.customProgramCacheKey=()=>'Cedar articulated outsole';
      for(const side of ['L','R']){
        const foot=joints.indexOf(bones['foot'+side]),toe=joints.indexOf(bones['toe'+side]);
        if(foot<0||toe<0)continue;
        const indices=[],weights=[];
        const sole=surface(profile.length-1,88,(i,j)=>{
          const [y,r]=profile[Math.round(i*(profile.length-1))],a=j*Math.PI*2;
          const length=short?.145:.162,centre=length-.064;
          const z=centre+Math.cos(a)*length*(.64+.36*r);
          const tip=ease((z-.145)/.101),ball=ease((z-.073)/.067);
          const heel=ease((.044-z)/.05);
          const shape=Math.min(1,Math.abs(Math.sin(a))*(1.52+.87*heel));
          const curve=shape<1?Math.sin(shape*Math.PI/2):1;
          const width=short?.043+.014*ball+.002*heel:.052+.015*ball+.002*heel;
          const x=.171+.005*ball+Math.sign(Math.sin(a))*curve*r*width;
          const rise=(short?.012:.005)*ease((z-.013)/.045)*(1-ease((z-.056)/.056))*(1-ease(y/.048));
          const h=y+rise+.018*tip-Math.max(0,y-.037)*(.57*ball+.25*tip);
          const flex=ease((z-.125)/.059);
          indices.push(foot,toe,0,0);weights.push(1-flex,flex,0,0);
          return [side==='L'?x:-x,h,z];
        });
        sole.setAttribute('skinIndex',new T.Uint16BufferAttribute(indices,4));
        sole.setAttribute('skinWeight',new T.Float32BufferAttribute(weights,4));
        skinned(sole,rubber).name='Cedar outsole '+side;
      }
    }
    function hair(id,bone,style) {
      const vertices=[],colors=[],indices=[],sparse=[];
      let lockIndex=0;
      let seed=911+id*91;
      const r=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
      const base=new T.Color(style?.[2]||['#403027','#704528','#39251f','#241a18'][id]);
      const grain=[],direction=[];
      const addLock=(start,turn,end,wide,vary,finish)=>{
        const startIndex=vertices.length/3;
        const distant=(lockIndex++%2)===0;
        const length=light?6:10;
        const tone=base.clone().multiplyScalar((.56+r()*.92)*vary);
        const path=finish ? new T.CubicBezierCurve3(new T.Vector3(...start),new T.Vector3(...turn),new T.Vector3(...finish),new T.Vector3(...end))
          :new T.QuadraticBezierCurve3(new T.Vector3(...start),new T.Vector3(...turn),new T.Vector3(...end));
        const n=new T.Vector3(),u=new T.Vector3(),v=new T.Vector3();
        const pos=new T.Vector3(),axis=new T.Vector3();
        for(let j=0;j<=length;j++) {
          const t=j/length;
          path.getPoint(t,pos);
          path.getTangent(t,axis);
          n.set(pos.x,pos.y-.157,pos.z-.017).normalize();
          u.crossVectors(n,axis).normalize();
          v.crossVectors(axis,u).normalize();
          const width=wide*(.021+.979*Math.pow(1-t*t,id===1?1.18:.94));
          const ripple=Math.sin(t*Math.PI)*Math.sin(start[2]*46+start[0]*117+t*7.2+1.13*Math.cos(startIndex))*(id===1?.0039:id===3?.00046:.0021);
          pos.x+=u.x*ripple;pos.y+=u.y*ripple;pos.z+=u.z*ripple;
          for(let k=0;k<3;k++) {
            const q=k-1,d=k===1?.32:0;
            vertices.push(pos.x+(u.x*q+v.x*d)*width,pos.y+(u.y*q+v.y*d)*width,pos.z+(u.z*q+v.z*d)*width);
            const light=(k===1?1.06:.81)*(.44+.64*Math.sin(t*2.62));
            grain.push(q*.091+startIndex*.028%1,t);
            direction.push(axis.x,axis.y,axis.z);
            colors.push(tone.r*light,tone.g*light,tone.b*light);
            const a=startIndex+j*3+k;
            if(k&&j)indices.push(a-4,a-1,a,a-4,a,a-3);
            if(k&&j&&distant&&j%2===0)sparse.push(a-7,a-1,a,a-7,a,a-6);
          }
        }
      };
      // Thick hair at the nape and two narrower sweeps over the ears.
      const count=id===0?151:id===1?389:id===2?133:0;
      for(let j=0;j<count;j++) {
        const t=(j+r())/count,angle=(t-.5)*(id===0?2.48:id===2?2.91:3.64);
        const x=Math.sin(angle),z=-Math.cos(angle);
        const temple=Math.abs(t-.5)>.35;
        const length=(id===1?.147:id===2?.076:.046)*(.87+r()*.22+.072*Math.sin(31*t));
        const endY=.157-length+(temple?.015:0)+(id===1?.018*Math.sin(15*t):0);
        const w=id===0?.0019:id===1?.0039:.0034;
        const curl=id===1?.014*Math.sin(25*t+.32*r()):.002*Math.cos(25*t);
        if(id!==1) {
          const close=id===2?.007:0;
          addLock([.053*x,.184,.013+.078*z],[.082*x,.148,.023+(.102-close)*z],
            [(.061+r()*.009)*x,endY+close,.015+(.08-close+r()*.011)*z],w*(.6+r()*.75),.85);
        }else{
          addLock([.059*x,.196,.014+.079*z],[.1*x,.127,.016+.118*z],
            [(.074+r()*.009)*x+.007*Math.sin(17*t)+curl,endY,.009+(.086+r()*.012)*z],
            w*(.6+r()*.83),1,[.092*x-.44*curl,.085,.008+.108*z+curl]);
        }
      }
      if(id===2) {
        // Swept hair follows the dome of the head. The part is above the
        // left brow, and the locks turn behind the ear into the nape.
        for(let j=0;j<425;j++) {
          const a=(j+r())*(Math.PI*2/425);
          const x=Math.sin(a),z=Math.cos(a),side=Math.tanh(10*(x+.34));
          const fringe=Math.max(0,Math.min(1,(z-.40)/.40));
          const back=Math.max(0,-z);
          const group=Math.sin(9*a+.7*Math.sin(a*4));
          const width=(.00124+.00294*r())*(1+.32*fringe*group);
          const length=.108+.046*fringe-.036*back+.017*r()+fringe*(.011*group+.006*Math.sin(5*a));
          const part=Math.exp(-Math.pow((x+.32)*3.9,2))*fringe;
          const radius=.962+.033*r()+.021*Math.cos(21*a);
          const drift=(.017*side+.019+.009*group)*fringe;
          const yaw=a+drift*6.9;
          const reach=Math.cos(yaw),span=Math.sin(yaw);
          const lift=.025*(1-z*z)-.018*z*z+.006*Math.sin(3*a)-.006*part;
          addLock([-.022+.005*x,.228+.008*r(),.018+z*.042],
            [.109*x-.028*fringe,.274+.013*r()+lift,.012+z*.106],
            [span*(.082-.011*back),length+.017*part+.004*back+.012*fringe,.012+reach*(reach>0?.111:.077)],
            width,1.03,[.098*span*radius+.013*side, .166+.043*fringe-.026*back,.013+reach*(reach>0?.131:.116)*radius]);
        }
        // Smaller interleaved groups soften the line of the fringe without
        // transparent polygons or a second layer over the eyes.
        for(let i=0;i<98;i++) {
          const t=(i+.84*r())/98,x=.133*(t-.5),s=Math.tanh((x+.022)*140),depth=.119-5.7*x*x;
          const sweep=.011*Math.sin(t*17+.92*Math.sin(t*20)),fine=i%5!==0;
          const tip=.159+.014*r()+sweep+.012*(1-Math.abs(s))+(fine?.005:0);
          addLock([-.024+.012*r(),.221,.030],[x-.021,.244,depth-.008],
            [x-.009*s+sweep,tip,depth+.005*r()],fine?.00055+.00089*r():.0037+.0014*r(),1.19,
            [x+.01*s+.42*sweep,.196,depth+.008]);
        }
        // A dark inner row follows the part. Keep all its strips in both
        // index buffers so a bright window cannot shine through the crown.
        const rows=9,cols=52;
        for(let j=0;j<=rows;j++)for(let i=0;i<=cols;i++){
          const a=2*Math.PI*i/cols,x=Math.sin(a),z=Math.cos(a);
          const t=j/rows,radius=.24+.76*Math.sin(t*1.83);
          const edge=.167+.01*Math.max(0,z)-.061*Math.max(0,-z)**3+.003*Math.cos(9*a);
          const h=.241-(.241-edge)*t*t;
          const u=vertices.length/3;
          vertices.push(.075*x*radius,h,.018+z*radius*(z>0?.104:.086));
          grain.push(i*.52,t);
          direction.push(x*(1-t),-t,z*(1-t));
          colors.push(base.r*.52,base.g*.49,base.b*.46);
          if(i&&j)for(const out of [indices,sparse])
            out.push(u-cols-2,u-1,u,u-cols-2,u,u-cols-1);
        }
      } else if(id===1) {
        // Soft wisps folded around the glasses and the top of the ear.
        for(const s of [-1,1]) for(let j=0;j<112;j++) {
          const t=j/112,z=-.027+.097*t;
          const curl=.008*Math.cos(22*t+.45*r());
          addLock([s*.055,.19,z*.55],[s*.104,.134,z*.91],
            [s*(.084+.009*r()+curl*.6),.001+.042*r()+.013*t,z-.004+.006*Math.sin(11*t)],
            .00082+r()*.0029,1.09,[s*(.092+.006*r()),.064,z+.003-.31*curl]);
        }
      }
      // The larger clumps carry the silhouette. Root finer strands into
      // those clumps at the nape, crown and fringe instead of stacking a
      // transparent silhouette in front of the eyes.
      const filaments=light?82:209;
      if(id===2){
        for(let j=0;j<filaments;j++){
          const t=(j+r())/filaments,x=.152*(t-.5),side=Math.tanh((x+.027)*95);
          const waviness=.006*Math.sin(t*40)+.003*Math.sin(t*16);
          const end=.165+.021*r()+waviness+.007*side+.012*Math.cos(12*t);
          const depth=.118-5.12*x*x;
          addLock([-.024+r()*.012,.224,.038],[x-.028,.257,depth-.019],
            [x-.008*side+waviness+.017*Math.sin(t*9),end,depth+r()*.003],
            .00018+.00059*r(),.95+r()*.87,[x+.006*side,.192+.022*r(),depth+.019+.011*r()]);
        }
        // Broad waves break over one temple. Smaller tips follow the wave.
        for(let j=0;j<filaments;j++){
          const t=(j+r())/filaments,x=.097*t-.045;
          const depth=.123-4.1*x*x;
          const wave=.005*Math.cos(t*17)+.004*Math.sin(t*5);
          const tip=.164+.022*t+.02*r()+wave;
          addLock([-.03,.222,.033],[x+.019,.252,.108],
            [x-.019+wave+(.5-r())*.009,tip,depth-.004+r()*.009],
            .00023+r()*.00113,.79+r()*.68,[x+.009,.182+wave,depth+.014+.008*r()]);
        }
        for(let k=0;k<filaments;k++){
          const a=(k+r())/filaments*Math.PI*2,span=Math.sin(a),depth=Math.cos(a);
          addLock([-.023,.226,.012+depth*.024],[.073*span-.046,.265,.025+.086*depth],
            [.093*span,.15+.039*depth,.023+.104*depth],.00017+.0007*r(),1.06+r(),
            [.108*span,.206+.043*r(),.026+.107*depth]);
        }
      }
      if(id===1)for(const side of [-1,1])for(let j=0;j<filaments;j++){
        const t=(j+r())/filaments,z=-.044+.131*t,flick=.009*Math.cos(19*t+.8*r());
        const endY=.008+.037*r()+.013*Math.sin(t*34)+.02*t*t;
        addLock([side*.063,.185,z*.55],[side*.102,.14,z+.023*r()],
          [side*(.086+.012*r()+flick),endY,z+.007+.024*t*t+.008*Math.sin(t*31)],
          .00021+r()*.00075,.84+r()*.77,[side*(.094+.014*r()),.054,z+.013*r()]);
      }
      if(id===3||id===0)for(const side of [-1,1])for(let j=0;j<filaments;j++){
        const t=(j+r())/filaments;
        const z=.037+.023*t,edge=.095+.022*t+.011*r();
        const half=.073-.003*t+.0012*r();
        addLock([side*.069,.188,z],[side*(.077-.004*t),.147,z+.001],
          [side*half,edge,z+.002*r()],.00024+.00037*r(),.71+r()*.81);
      }
      // Interleave fine, swept strands with the clumps. Turn the loose
      // ends into the temples and curve outward at the coat collar.
      if(id===1||id===2)for(const s of [-1,1])for(let i=0;i<filaments;i++){
        const t=(i+r())/filaments,spread=.007*Math.sin(24*t)+.002*r();
        if(id===1){
          const z=-.052+.121*t,flow=.027*t*t-.006;
          addLock([s*.065,.193,z*.69],[s*(.101+.009*r()),.153,z+flow],
            [s*(.094+spread+.009*r()),.024+.049*r(),z-.011+flow],
            .00014+.00051*r(),.77+.87*r(),[s*(.093+.012*r()),.082,z+.005+flow]);
        }else{
          const x=s*(.012+.073*t),z=.114-.079*t*t;
          addLock([-.019,.225,.038],[x-.025,.263,z-.011],
            [x-s*.006,.184-.07*t*t+.007*r(),z-.009+spread],
            .00021+.00064*r(),.68+.95*r(),[x+s*.009,.174+.023*r(),z+.023]);
        }
      }
      // Tuck all bob roots under the measured inner radius of the hat
      // while leaving the strands free below its rolled edge.
      if(id===1)for(let j=0;j<vertices.length;j+=3){
        const tuck=ease((vertices[j+1]-.133)/.013);
        const radius=Math.hypot(vertices[j]/.081,(vertices[j+2]-.022)/.095);
        if(radius<=1)continue;
        const f=1+(1/radius-1)*tuck;
        vertices[j]*=f;vertices[j+2]=.022+(vertices[j+2]-.022)*f;
      }
      if(style)for(let j=0;j<vertices.length;j+=3){
        const h=vertices[j+1],edge=id===2?.173:.134;
        const length=Math.max(0,edge-h);
        vertices[j+1]-=length*(style[3]-1);
        if(id===2)vertices[j]+=.009*Math.sin(13*h)*ease((.225-h)/.094)*(style[3]-1);
      }
      const g=own(new T.BufferGeometry());
      g.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
      g.setAttribute('color',new T.Float32BufferAttribute(colors,3));g.setIndex(indices);g.computeVertexNormals();
      g.setAttribute('uv',new T.Float32BufferAttribute(grain,2));
      g.setAttribute('fibre',new T.Float32BufferAttribute(direction,3));
      const mat=basic('#ffffff',.61);
      const wind={value:new T.Vector2()};
      mat.onBeforeCompile=shader=>{
        shader.uniforms.airflow=wind;
        shader.vertexShader=shader.vertexShader
          .replace('#include <common>','#include <common>\nattribute vec3 fibre; uniform vec2 airflow; varying vec3 vFibre;')
          .replace('#include <begin_vertex>',`#include <begin_vertex>
            vFibre=normalMatrix*fibre;
            float freeEnd=uv.y*uv.y*(1.-smoothstep(.042,.21,position.y));
            freeEnd*=.73+.27*sin(position.x*118.+position.z*60.);
            transformed.xz+=airflow*freeEnd*(.8+.2*cos(position.z*90.));`);
        shader.fragmentShader=shader.fragmentShader
          .replace('#include <common>','#include <common>\nvarying vec3 vFibre;')
          .replace('#include <opaque_fragment>',`
            // An elongated skylight glints along each lock as it turns.
            vec3 toward=normalize(vViewPosition);
            vec3 sky=mat3(viewMatrix)*vec3(-.28,.91,.3);
            float tilt=dot(normalize(vFibre),normalize(toward+sky));
            float sheen=exp(-37.*(tilt-.055)*(tilt-.055))+.31*exp(-14.*(tilt+.26)*(tilt+.26));
            outgoingLight+=sqrt(max(outgoingLight,vec3(0.)))*vec3(.131,.122,.133)*sheen;
            #include <opaque_fragment>`);
      };
      // Mip-filtered pigment streaks stay on the curves as the head turns.
      mat.map=hairDye();
      mat.vertexColors=true;mat.side=T.DoubleSide;
      const far=own(new T.BufferGeometry());
      for(const [name,attribute] of Object.entries(g.attributes))far.setAttribute(name,attribute);
      far.setIndex(sparse);
      return {part:mesh(bone,g,mat),close:g,far,wind};
    }

    function details(id,bone,style,hat) {
      const locks=hair(style?.[7]?2:id,bone,style);
      const cap=basic(hat),edge=basic('#a89975');
      cap.side=T.DoubleSide;
      if(style?style[5]:id===0) {
        const peak=new T.Group();bone.add(peak);peak.name='Cedar visor';
        const bill=(v,t)=>{
          const q=2*t-1;
          return [.070*q*(1+.21*v),.186-.023*q*q-.017*v,.092-.056*q*q+v*(.109-.017*q*q)];
        };
        mesh(peak,surface(6,28,bill),cap);
        mesh(peak,surface(6,28,(v,t)=>{
          const [x,y,z]=bill(v,1-t);return [x,y-.0023,z];
        }),cap);
        for(const sign of [-1,1])lineTube(peak,cap,Array.from({length:8},(_,i)=>bill(i/7,sign>0?1:0)),.0024);
        for (const [m,v,r] of [[cap,1,.0027],[edge,.91,.00052],[edge,.86,.00039]]) {
          lineTube(peak,m,Array.from({length:14},(_,i)=>bill(v,i/13)),r);
        }
        combine(peak,cap);combine(peak,edge);
      }
      if(id===2&&!style) {
        const frame=new T.Group();bone.add(frame);
        frame.name='Cedar headphones';
        frame.position.set(0,.004,-.017);
        // Foam headphones, steel spring, jack at the left ear.
        const headphones=basic('#282325',.43,.25),cushion=basic('#963b1e'),steel=basic('#8d9293',.35,.68);
        lineTube(frame,steel,[[-.106,.137,.029],[-.108,.216,.039],[-.071,.238,.039],[0,.248,.035],
          [.071,.238,.039],[.108,.216,.039],[.106,.137,.029]],.0036);
        // Turned foam with a compressed rim, driver shell and the two
        // retaining screws. Keep each material in one draw for both ears.
        const lathe=profile=>own(new T.LatheGeometry(profile.map(([r,y])=>new T.Vector2(r*.001,y*.001)),36));
        const foam=lathe([[0,-11],[28,-12],[35,-11],[39,-8],[40,-5],[40,3],[39,7],[36,10],[29,12],[0,12]]);
        const casePart=lathe([[0,-8],[26,-8],[29,-7],[31,-5],[32,2],[34,5],[33,8],[0,8]]);
        cushion.onBeforeCompile=shader=>{
          shader.uniforms.sponge={value:pores};
          shader.vertexShader=shader.vertexShader
            .replace('#include <common>','#include <common>\nvarying vec3 vCushion;')
            .replace('#include <begin_vertex>','#include <begin_vertex>\nvCushion=position;');
          shader.fragmentShader=shader.fragmentShader
            .replace('#include <common>','#include <common>\nvarying vec3 vCushion;uniform sampler2D sponge;')
            .replace('#include <map_fragment>',`
              vec3 grit=texture2D(sponge,vec2(vCushion.x+vCushion.z,vCushion.y-vCushion.z)*9.).rgb;
              float wear=smoothstep(.029,.041,length(vCushion.yz-vec2(.118,.026)));
              diffuseColor.rgb*=(.38+grit.x*1.17)*(1.+.17*wear);`);
        };
        const fixing=own(new T.CylinderGeometry(.00135,.00165,.0013,12));
        for(const sign of [-1,1]) {
          const pad=mesh(frame,foam,cushion,.090*sign,.118,.026);
          pad.rotation.z=sign*Math.PI/2;
          pad.scale.set(.79,.84,.74);
          const shell=mesh(frame,casePart,headphones,.106*sign,.118,.026);
          shell.rotation.z=sign*Math.PI/2;
          shell.scale.set(.8,1,.8);
          mesh(frame,own(new T.TorusGeometry(.0188,.0011,5,28)),steel,.1138*sign,.118,.026).rotation.y=Math.PI/2;
          mesh(frame,own(new T.CylinderGeometry(.008,.008,.003,14)),steel,.114*sign,.118,.026).rotation.z=Math.PI/2;
          for(const y of [.102,.134])mesh(frame,fixing,steel,.1144*sign,y,.026).rotation.z=Math.PI/2;
          for(let j=-2;j<=2;j++){
            const z=.026+j*.004;
            lineTube(frame,headphones,[[.116*sign,.100,z],[.116*sign,.106,z]],.0007);
          }
          lineTube(frame,headphones,[[.112*sign,.116,.026],[.115*sign,.152,.026],[.107*sign,.197,.027]],.0061);
        }
        lineTube(frame,headphones,[[.111,.096,.026],[.111,.076,.026]],.00236);
        mesh(frame,own(new T.CylinderGeometry(.0042,.00195,.014,12)),headphones,.111,.086,.026);
        for(let k=0;k<3;k++)mesh(frame,own(new T.CylinderGeometry(.00274+.00044*k,.00264+.00044*k,.001,12)),headphones,.111,.076+.003*k,.026);
        combine(frame,headphones);combine(frame,cushion);combine(frame,steel);
      }
      if(style?style[4]:id===1) {
        const frame=basic('#3d312a',.34,.26);
        const glasses=new T.Group();bone.add(glasses);glasses.name='Cedar spectacles';glasses.position.set(0,.005,-.015);
        const lens=own(new T.MeshPhysicalMaterial({transparent:true,opacity:.044,color:'#adc9da',roughness:.073,depthWrite:false}));
        lens.side=T.DoubleSide;
        lens.onBeforeCompile=shader=>{
          shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
            float grazing=pow(1.-abs(dot(normal,normalize(vViewPosition))),3.);
            diffuseColor.a+=.29*grazing;
            #include <opaque_fragment>`);
        };
        const hinge=own(new T.SphereGeometry(.0025,10,8));
        const pad=own(new T.SphereGeometry(.0028,10,8));
        for (const s of [-1,1]) {
          const outline=t=>[s*(.035+.027*Math.cos(t)),.126+.019*Math.sin(t),.135-.008*Math.cos(t)];
          const rim=lineTube(glasses,frame,Array.from({length:24},(_,i)=>outline(i*Math.PI/12)),.00157,true);
          const rimPos=rim.geometry.attributes.position,rimN=rim.geometry.attributes.normal;
          for(let j=0;j<rimPos.count;j++){
            const w=.00037*Math.sin(Math.PI*2*Math.floor(j/7)/48);
            rimPos.setXYZ(j,rimPos.getX(j)+w*rimN.getX(j),rimPos.getY(j)+w*rimN.getY(j),rimPos.getZ(j)+w*rimN.getZ(j));
          }
          lineTube(glasses,frame,[[s*.061,.13,.127],[s*.069,.131,.119],[s*.078,.13,.078],[s*.081,.13,.026],[s*.078,.111,.013]],.00138);
          mesh(glasses,hinge,frame,s*.062,.128,.126).scale.set(1.1,.9,1.34);
          mesh(glasses,pad,frame,s*.009,.121,.14).scale.set(1,1.9,1.33);
          mesh(glasses,surface(5,32,(r,t)=>{
            const [x,y,z]=outline(t*Math.PI*2);
            return [.035*s*(1-r)+x*r,.126*(1-r)+y*r,.135*(1-r)+z*r+.002*(1-r*r)];
          }),lens);
        }
        lineTube(glasses,frame,[[-.009,.128,.144],[0,.13,.15],[.009,.128,.144]],.00165);
        combine(glasses,frame);
      }
      return locks;
    }
    // The shaft, ribs and stays always move together. Merge them in the
    // umbrella's local space to avoid drawing every little spoke separately.
    function combine(frame,material) {
      const vertices=[],normals=[],indices=[];
      const v=new T.Vector3(),n=new T.Vector3(),normalMatrix=new T.Matrix3();
      for(const part of frame.children.slice()) {
        if(part.material!==material)continue;
        const base=vertices.length/3;
        const {attributes,index}=part.geometry;
        part.updateMatrix();
        normalMatrix.getNormalMatrix(part.matrix);
        for(let i=0;i<attributes.position.count;i++) {
          v.fromBufferAttribute(attributes.position,i).applyMatrix4(part.matrix);
          n.fromBufferAttribute(attributes.normal,i).applyNormalMatrix(normalMatrix);
          vertices.push(v.x,v.y,v.z);normals.push(n.x,n.y,n.z);
        }
        for(const i of index.array)indices.push(base+i);
        frame.remove(part);
      }
      const g=own(new T.BufferGeometry());
      g.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
      g.setAttribute('normal',new T.Float32BufferAttribute(normals,3));
      g.setIndex(indices);mesh(frame,g,material);
    }
    function rainGear(id) {
      const frame=new T.Group(),dark=basic('#302923',.32,.57), brass=basic('#735331',.43,.42);
      const top=basic(id===1?'#86382e':'#29394b',.55);
      top.side=T.DoubleSide;
      top.onBeforeCompile=shader=>{
        shader.uniforms.water={value:pores};
        shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 rainPanel;')
          .replace('#include <begin_vertex>','#include <begin_vertex>\nrainPanel=position;');
        shader.fragmentShader=shader.fragmentShader.replace('#include <common>','#include <common>\nvarying vec3 rainPanel;uniform sampler2D water;')
          .replace('#include <map_fragment>',`
            vec2 plane=rainPanel.xz;
            float spoke=abs(sin(4.*atan(plane.y,plane.x)))*length(plane)*.25;
            float edge=1.-smoothstep(.001,.004,spoke);
            float hem=smoothstep(.226,.245,1.073-rainPanel.y-.022*sin(4.*atan(plane.y,plane.x))*sign(sin(4.*atan(plane.y,plane.x))));
            float fibre=texture2D(water,plane*3.41).r;
            float seam=(1.-smoothstep(.0005,.0016,abs(spoke-.004)))*(.5+.5*cos(length(plane)*1670.));
            diffuseColor.rgb*=(.88+.24*fibre)*(1.-.32*hem-.35*edge+.42*seam);
          `);
      };
      const apex=1.073;
      const panels=new T.Group();frame.add(panels);frame.userData.panels=panels;
      const shaft=own(new T.CylinderGeometry(.0044,.0048,apex,10));
      mesh(frame,shaft,dark,0,apex/2,0);
      const hook=[[0,.066,0],[0,-.036,0],[0,-.068,0]];
      for(let i=1;i<=16;i++) {
        const a=i*Math.PI/16;
        hook.push([0,-.068-.036*Math.sin(a),-.036+.036*Math.cos(a)]);
      }
      lineTube(frame,brass,hook,.012);
      const roundEnd=own(new T.SphereGeometry(.012,12,8));
      mesh(frame,roundEnd,brass,0,.066,0);
      mesh(frame,roundEnd,brass,0,-.068,-.072);
      combine(frame,brass);
      const arc=(r,u)=>{
        const panel=u*8,angle=u*Math.PI*2,fold=Math.sin(Math.PI*(panel-Math.floor(panel))),distance=r*.578*(1-.056*fold);
        return [distance*Math.cos(angle),apex-.245*r**1.65-.022*fold*r,distance*Math.sin(angle)];
      };
      mesh(panels,surface(10,48,arc),top);
      const binding=basic('#151e2b',.45);
      lineTube(panels,binding,Array.from({length:33},(_,i)=>arc(.083,i/32)),.003);
      const drip=basic('#9dacba',.166,.39);
      lineTube(panels,drip,Array.from({length:15},(_,i)=>{
        const point=arc(.09+.91*i/14,.312+.001*Math.sin(i));
        point[1]+=.00125;return point;
      }),.001);
      const low=arc(1,.3125);
      mesh(panels,own(new T.SphereGeometry(.0032,7,6)),drip,...low).scale.y=1.64;
      combine(panels,drip);
      const bar=own(new T.CylinderGeometry(.0025,.0025,.348,6));
      for(let k=0;k<8;k++) {
        const rib=Array.from({length:8},(_,i)=>arc(i/7,k/8));
        lineTube(panels,dark,rib.map(([x,y,z])=>[x,y-.003,z]),.0028);
        const strut=mesh(panels,bar,dark);
        const start=new T.Vector3(0,.75,0),end=new T.Vector3(...arc(.50,k/8));
        strut.position.copy(start).lerp(end,.5);
        strut.scale.y=start.distanceTo(end)/.348;
        strut.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),end.sub(start).normalize());
      }
      mesh(frame,own(new T.CylinderGeometry(.009,.016,.037,12)),dark,0,apex+.008,0);
      combine(frame,dark);combine(panels,dark);
      return frame;
    }

    // Set the hood hardware at the surface of the fitted collar. Rigid
    // ends sit against the chest, clear of the woven name patches.
    function fastenings(id,chest) {
      const frame=new T.Group();chest.add(frame);
      const brass=basic(id===2?'#988f83':id===3?'#908b7c':'#987b5d',.33,.68);
      if(id!==3) {
        const braid=basic(['#412c22','#ceae77','#d7c8a4'][id]);
        braid.onBeforeCompile=shader=>{
          shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 cordPos;')
            .replace('#include <begin_vertex>','#include <begin_vertex>\ncordPos=position;');
          shader.fragmentShader=shader.fragmentShader.replace('#include <common>','#include <common>\nvarying vec3 cordPos;')
            .replace('#include <map_fragment>',`
              float strand=cordPos.y*2114.+atan(vNormal.x,vNormal.z)*3.;
              float braid=.85+.16*cos(strand)*(1.-smoothstep(.93,3.,fwidth(strand)));
              diffuseColor.rgb*=braid;`);
        };
        const band=basic('#594733',.5,.29);
        const eyelet=own(new T.TorusGeometry(.0058,.00145,7,20));
        const tip=own(new T.CylinderGeometry(.0032,.003,.017,8));
        for(const sign of [-1,1]) {
          const x=.044*sign,stop=(id===2?-.004:-.034)+sign*.012;
          mesh(frame,eyelet,brass,x,.085,.1267).rotation.x=-.15;
          const end=x+sign*.006-.006;
          lineTube(frame,braid,[[x,.085,.119],[x,.084,.131],[x+.002,.071,.134],
            [x-.003,.028,.133],[end,stop,.141]],.0029);
          mesh(frame,tip,brass,end,stop-.007,.141);
          mesh(frame,own(new T.CylinderGeometry(.00276,.00305,.0048,10)),band,end,stop+.0029,.141);
        }
        combine(frame,braid);combine(frame,band);
      }
      if(id!==2) {
        const slider=own(new T.BoxGeometry(.009,.0075,.005));
        mesh(frame,slider,brass,0,.012,.129);
        const curve=own(new T.TorusGeometry(.00345,.00124,6,15));
        mesh(frame,curve,brass,0,.011,.132).rotation.y=Math.PI/2;
        const tab=own(new T.CylinderGeometry(.003,.0045,.012,8));
        const grip=mesh(frame,tab,brass,0,.003,.135);
        grip.scale.z=.37;grip.rotation.x=-.29;
        mesh(frame,curve,brass,0,-.006,.138).rotation.x=-.29;
      }
      combine(frame,brass);
      // Bend the original braid together with its tip, preserving the
      // eyelets and the near-rigid clamp along the last 17 mm.
      if(id!==3){
        const strands=[];
        for(const part of frame.children) {
          const attr=part.geometry.attributes.position;
          attr.setUsage(T.DynamicDrawUsage);
          for(let i=0;i<attr.count;i++) {
            const x=attr.getX(i),y=attr.getY(i),z=attr.getZ(i),s=Math.sign(x);
            if(Math.abs(x)<.021||y>.076)continue;
            const w=ease((.076-y)/(.076+(id===2?.004:.034)-s*.012));
            strands.push({i,attr,x,y,z,s,w});
          }
        }
        let excursion=0,depth=0,angle=0;
        frame.userData.lag=(phi,pace,t,dt)=>{
          const f=1-Math.exp(-dt*8.9);
          excursion+=f*(.009*pace*Math.sin(phi+.43)+.0016*Math.sin(t*1.89)-excursion);
          depth+=f*(.0049*pace*Math.cos(phi*2-1.03)+.0028-depth);
          angle+=f*(.0023*pace*Math.cos(phi-.54)-angle);
          for(const v of strands) {
            const dx=excursion+v.s*angle,dz=depth*(1+.13*v.s);
            v.attr.setXYZ(v.i,v.x+v.w*dx,v.y+4.6*v.w*(dx*dx+dz*dz),v.z+v.w*dz);
          }
          for(const part of frame.children)part.geometry.attributes.position.needsUpdate=true;
        };
      }
      return frame;
    }

    function headphoneLead(bones,frame){
      // A short rubber braid between the jack and collar. Blend the
      // displacement along the cable, never the socket or the jacket.
      const pts=[[.114,.24,.025],[.115,.204,.057],[.098,.159,.108],[.092,.11,.137],
        [.088,.075,.144],[.070,.037,.147],[.058,.007,.119]];
      const cable=lineTube(frame,basic('#251c17',.54),pts,.00163);
      const attr=cable.geometry.attributes.position,initial=attr.array.slice();
      attr.setUsage(T.DynamicDrawUsage);
      const jack=new T.Vector3(),rest=new T.Vector3(...pts[0]);
      return (phase,pace)=>{
        jack.set(.111,.080,.009);
        for(let joint=bones.head;joint!==bones.chest;joint=joint.parent){
          joint.updateMatrix();
          jack.applyMatrix4(joint.matrix);
        }
        jack.sub(rest);
        const lag=.006*pace*Math.sin(phase-.63);
        for(let i=0;i<attr.count;i++){
          const u=Math.floor(i/7)/14;
          const w=1-ease(u/.75),mid=4*u*(1-u);
          attr.setXYZ(i,initial[i*3]+w*jack.x+mid*lag,
            initial[i*3+1]+w*jack.y,initial[i*3+2]+w*jack.z+mid*(.002+.2*Math.abs(jack.x)));
        }
        attr.needsUpdate=true;
      };
    }
    // Scatter tapered whiskers on the fitted skin, sampling the face
    // triangles by area. Barycentric expression deltas keep the roots on
    // the moving jaw and lip corners during a conversation.
    function beard(full,skull,skinned){
      const {position:p,normal:n,skinIndex,skinWeight,faceRest:rest}=full.attributes;
      const tracks=full.morphAttributes.position;
      if(!skinIndex||!skinWeight||!tracks)return;
      const vertices=[],colors=[],normals=[],joints=[],weights=[],deltas=tracks.map(()=>[]);
      const tri=full.index.array;
      let seed=4161;
      const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
      const a=new T.Vector3(),b=new T.Vector3(),c=new T.Vector3(),up=new T.Vector3();
      for(let i=0;i<tri.length;i+=3){
        const l=tri[i],m=tri[i+1],r=tri[i+2];
        if(rest.getY(l)>1.68||rest.getY(l)<1.549||rest.getZ(l)<.005)continue;
        a.fromBufferAttribute(p,l);b.fromBufferAttribute(p,m).sub(a);c.fromBufferAttribute(p,r).sub(a);
        const count=Math.floor(Math.min(16,up.crossVectors(b,c).length()*(light?94300:238000))+rand());
        for(let j=0;j<count;j++){
          const t=Math.sqrt(rand()),u=1-t,v=t*rand(),w=t-v;
          const blend=(buffer,k)=>buffer.getComponent(l,k)*u+buffer.getComponent(m,k)*v+buffer.getComponent(r,k)*w;
          const ax=Math.abs(blend(rest,0)),y=blend(rest,1)-1.64,z=blend(rest,2);
          const moustache=ax<.03&&y<.004-ax*.43&&y>-.006-ax*.27;
          const line=-.047+ax*.74+Math.max(0,ax-.061)*1.55-y;
          if(z<.016||ax>.073||y<-.072||Math.hypot(ax*39,(y+.015)*113)<1.03)continue;
          if(!moustache&&line<rand()*.006-.004&&!(ax>.024&&ax<.03&&y<-.01&&y>-.039))continue;
          up.set(blend(n,0),blend(n,1),blend(n,2)).normalize();
          if(up.z<-.21||up.y>.52)continue;
          const x=blend(p,0),h=blend(p,1),d=blend(p,2);
          const length=(moustache?.0028:.0046+.0036*ease(line/.014))*(.68+.64*rand());
          const lean=Math.sign(x)*(moustache?.61:-.39)+.47*(rand()-.5);
          const half=.00013+rand()*.00023,tone=rand()>.937?.21:.014+rand()*.061;
          for(let k=-1;k<=1;k++){
            const tip=k===0,depth=tip?length*.53:-.00036;
            vertices.push(x+up.x*depth+(tip?lean*length:k*half*up.z),
              h+up.y*depth-(tip?length:0),d+up.z*depth-k*half*up.x);
            normals.push(up.x,up.y,up.z);
            colors.push(tone,tone*.61,tone*.43);
            for(let q=0;q<4;q++){
              joints.push(skinIndex.getComponent(l,q));weights.push(skinWeight.getComponent(l,q));
            }
            for(let q=0;q<tracks.length;q++)for(let a=0;a<3;a++)deltas[q].push(blend(tracks[q],a));
          }
        }
      }
      if(!vertices.length)return;
      const g=own(new T.BufferGeometry());
      g.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
      g.setAttribute('normal',new T.Float32BufferAttribute(normals,3));
      g.setAttribute('color',new T.Float32BufferAttribute(colors,3));
      g.setAttribute('skinIndex',new T.Uint16BufferAttribute(joints,4));
      g.setAttribute('skinWeight',new T.Float32BufferAttribute(weights,4));
      g.morphAttributes.position=deltas.map(v=>new T.Float32BufferAttribute(v,3));g.morphTargetsRelative=true;
      const mat=basic('#ffffff',.82);mat.side=T.DoubleSide;mat.vertexColors=true;
      const whiskers=skinned(g,mat);
      whiskers.name='Cedar beard';
      whiskers.morphTargetInfluences=skull.morphTargetInfluences;
      return whiskers;
    }
    function make(id,variant,costume) {
      const style=costumes[costume];
      if(costume===11)id=1;
      const [coatColor,denim,hat,tint,width,jaw,height] = variant ? [...variant,...looks[id].slice(4)] : looks[id];
      const outer = new T.Group();
      outer.name = 'Cedar pedestrian ' + id;
      const source = body.skeleton;
      const bones = Object.create(null);
      const joints = source.bones.map(bone=>{
        const b = bones[bone.name] = new T.Bone();
        b.name=bone.name;
        b.position.copy(bone.position);
        (bones[bone.parent?.name] || outer).add(b);
        return b;
      });
      const skeleton = own(new T.Skeleton(joints,source.boneInverses.map(matrix=>matrix.clone())));
      const skinned = (g,m) => {
        const part=new T.SkinnedMesh(g,m);
        part.bind(skeleton,new T.Matrix4());part.boundingSphere=localSphere;
        part.receiveShadow=!light;outer.add(part);return part;
      };
      const blink={value:0},gaze={value:[0,0],fitted:{value:0}},exposure={value:new T.Vector4()};
      const shaped=portrait(id,style?costume:0);
      const full=geometry(face,shaped,face.index,true),reduced=geometry(face,shaped,lowFace,true);
      const sculpted=sculptNormals(shaped);
      // The original lower lid has two strongly downward-facing ridges.
      // Reduce the sharpness below the lash line for the younger faces.
      const pos=face.attributes.position;
      for(let i=0;i<pos.count;i++) {
        const y=pos.getY(i);
        if(y<1.667||y>1.7||pos.getZ(i)<.053)continue;
        const dx=(Math.abs(pos.getX(i))-.032)/.030,dy=(y-1.684)/.016;
        const weight=Math.min(.92,Math.max(0,1.48-dx*dx-dy*dy));
        const x=sculpted.getX(i),z=sculpted.getZ(i),h=sculpted.getY(i)*(1-weight);
        const inv=1/Math.max(.001,Math.hypot(x,h,z));
        sculpted.setXYZ(i,x*inv,h*inv,z*inv);
      }
      // Relax normals inside the ear bowl without rounding the helix or
      // welding the ear to the head. Positions and skin weights stay intact.
      const bowl=new Map(),weld=new Map();
      for(let i=0;i<pos.count;i++){
        const x=Math.abs(pos.getX(i)),y=pos.getY(i),z=pos.getZ(i);
        const d=((y-1.681)/.032)**2+((z+.016)/.022)**2;
        if(x<.067||d>=1)continue;
        // UV seams duplicate positions. Share the average only among
        // coincident samples on this ear, without editing the source mesh.
        const key=[pos.getX(i),y,z].map(n=>Math.round(n*1e5)).join(',');
        if(!weld.has(key))weld.set(key,{weight:.73*(1-d*d),normal:new T.Vector3()});
        bowl.set(i,weld.get(key));
      }
      const tri=face.index.array,other=new T.Vector3(),local=new T.Vector3();
      for(let t=0;t<tri.length;t+=3)for(let j=0;j<3;j++){
        const i=tri[t+j],item=bowl.get(i);
        if(!item)continue;
        local.fromBufferAttribute(sculpted,i);
        for(let k=1;k<=2;k++){
          other.fromBufferAttribute(sculpted,tri[t+(j+k)%3]);
          if(other.dot(local)>.1)item.normal.add(other);
        }
      }
      for(const [i,{weight,normal}] of bowl){
        if(normal.lengthSq()<.001)continue;
        local.fromBufferAttribute(sculpted,i).lerp(normal.normalize(),weight).normalize();
        sculpted.setXYZ(i,local.x,local.y,local.z);
      }
      // Smooth the external helix separately from the bowl. Preserve
      // position duplicates at UV seams while rounding the high points.
      if(fitted&&id===0){
        const rim=new Map(),samples=new Map();
        for(let i=0;i<pos.count;i++){
          const x=pos.getX(i),y=pos.getY(i),z=pos.getZ(i);
          if(Math.abs(x)<.076||y<1.663||y>1.716||z>-.016||z<-.046)continue;
          const key=[x,y,z].map(v=>Math.round(v*1e5)).join();
          if(!samples.has(key))samples.set(key,{p:new T.Vector3(),n:new T.Vector3(),count:0});
          rim.set(i,samples.get(key));
        }
        for(let j=0;j<tri.length;j+=3)for(let k=0;k<3;k++){
          const sample=rim.get(tri[j+k]);if(!sample)continue;
          for(let a=1;a<=2;a++){
            const otherIndex=tri[j+(k+a)%3];if(!rim.has(otherIndex))continue;
            sample.p.add(local.fromBufferAttribute(shaped,otherIndex));
            sample.n.add(other.fromBufferAttribute(sculpted,otherIndex));sample.count++;
          }
        }
        for(const [i,item] of rim)if(item.count){
          local.fromBufferAttribute(shaped,i).lerp(other.copy(item.p).divideScalar(item.count),.38);
          shaped.setXYZ(i,local.x,local.y,local.z);
          local.fromBufferAttribute(sculpted,i).lerp(item.n.normalize(),.54).normalize();
          sculpted.setXYZ(i,local.x,local.y,local.z);
        }
      }
      full.setAttribute('normal',sculpted);reduced.setAttribute('normal',sculpted);
      const {walkingCoat,distantCoat}=tailor(id,style);
      const crown=style&&(id===2||style[7])?style[2]:hat;
      const figure=skinned(walkingCoat,wardrobe(id,coatColor,denim,crown,tint,exposure,style));
      const eyes=fitEyes(id,bones.head,full,blink);
      const skull=skinned(full,complexion(id,tint,blink,gaze,exposure));
      const whiskers=id===0&&!variant?beard(full,skull,skinned):null;
      // Reuse the fitted lower jaw, tooth row and mouth interior. Shape
      // offsets follow the corresponding lip line of each portrait.
      let mouth;
      const dental=group.userData.mouth;
      if(dental?.geometry?.morphAttributes?.position){
        const g=own(dental.geometry.clone()),p=g.attributes.position;
        for(let i=0;i<p.count;i++){
          const lower=1-ease((p.getY(i)-1.6)/.035);
          p.setXYZ(i,p.getX(i)*[1.015,1.054,1.045,1.082][id],
            p.getY(i)+[.001,.003,-.002,-.0015][id]+lower*[-.003,.005,-.001,.003][id],
            p.getZ(i)+[-.0032,-.0037,-.0028,.0003][id]);
        }
        mouth=skinned(g,dental.material);
      }
      bones.head.scale.set((style?.[0]||jaw)/width,style?.[1]||height,.973+.025*(id%3));
      bootHeels(id,bones,joints,skinned);
      const locks=details(id,bones.head,style,hat);
      const trim=fastenings(id,bones.chest);
      const lead=id===2&&!style?headphoneLead(bones,trim):null;
      // Soft inner ribbing closes the sight line past the rotating wrist.
      const lining=basic(coatColor,.96);lining.color.multiplyScalar(.52);
      lining.side=T.DoubleSide;
      for(const sign of [-1,1]){
        const side=sign>0?'L':'R',hand=bones['hand'+side],fore=bones['fore'+side];
        const rib=own(new T.LatheGeometry([[.019,-.037],[.026,-.032],[.034,-.021],[.038,-.007],[.044,.012],[.046,.041]]
          .map(([x,y])=>new T.Vector2(x,y)),24));
        const index=[],weights=[],p=rib.attributes.position;
        for(let i=0;i<p.count;i++){
          const flex=ease((.028-p.getY(i))/.057);
          index.push(joints.indexOf(hand),joints.indexOf(fore),0,0);
          weights.push(flex,1-flex,0,0);
        }
        rib.rotateZ(sign*.54);rib.rotateX(-.41);
        rib.translate(sign*.4385,1.0232,.0783);
        rib.setAttribute('skinIndex',new T.Uint16BufferAttribute(index,4));
        rib.setAttribute('skinWeight',new T.Float32BufferAttribute(weights,4));
        const cuff=skinned(rib,lining);cuff.name='Cedar knit cuff '+side;
      }
      for (const [name,b] of Object.entries(bones)) {
        const digit=/^(index|middle|ring|small|thumb)([1-3])([LR])$/.exec(name);
        if(digit)b.rotation.z=(digit[3]==='L'?-1:1)*(digit[1]==='thumb'?.08:.18);
      }
      scene.add(outer);
      return {outer,bones,blink,gaze,eyes,width,exposure,mouth,full,reduced,figure,skull,whiskers,walkingCoat,distantCoat,trim,locks,lead};
    }
    // Curl about the umbrella handle, from the knuckles towards the tips.
    const gripAngles={index:[-.71,-1.25,-.47],middle:[-.40,-1.43,-.5],
      ring:[-.18,-1.43,-.48],small:[-.54,-1.38,-.47],thumb:[.16,-.03,-.23]};
    let eye=camera?.position, wetness=0;
    function carPoint(car,x,y,z){
      const c=Math.cos(car.yaw),s=Math.sin(car.yaw);
      const h=car.pitch||0,u=x*Math.cos(h)-y*Math.sin(h);
      return [car.x+c*u+s*z,ground+x*Math.sin(h)+y*Math.cos(h),car.z-s*u+c*z];
    }
    // Solve the wrist from a palm frame, then solve the arm around the
    // elbow pole. A point-only solve leaves the wrist free to roll through
    // the lever. The across-palm axis runs from little finger to thumb.
    function grasp(b,side,car,centre,forward,inward,radius,weight,kind){
      const arm=b['arm'+side],fore=b['fore'+side],hand=b['hand'+side];
      const s=side==='L'?1:-1,vec=(...p)=>new T.Vector3(...p);
      arm.parent.updateWorldMatrix(true,false);
      const parent=new T.Matrix4().copy(arm.parent.matrixWorld).invert();
      const point=p=>vec(...carPoint(car,...p)).applyMatrix4(parent);
      const origin=point([0,0,0]),dir=p=>point(p).sub(origin).normalize();
      const frame=(f,n)=>{
        const w=vec().crossVectors(f,n).normalize();
        return new T.Quaternion().setFromRotationMatrix(
          new T.Matrix4().makeBasis(f,w.clone().cross(f),w));
      };
      const along=vec(s*.046,-.098,.053).normalize(),normal=vec(-s*.89,-.45,-.05);
      const rim=kind==='rim';
      const target=frame(dir(forward).addScaledVector(dir(inward),rim?.579:0).normalize(),dir(inward))
        .multiply(frame(along,normal).invert());
      const offset=vec(s*.048,-.098,.049).addScaledVector(normal,radius/.906);
      if(rim){
        // Seat the tube 36 mm behind the knuckles, rolling the saddle
        // towards the hub. Measured against the skinned fingers on both sides.
        target.multiply(new T.Quaternion().setFromAxisAngle(along,-s*.111))
          .multiply(new T.Quaternion().setFromAxisAngle(normal.clone().normalize(),s*.082));
        offset.addScaledVector(along,-.0359);
      }
      const wrist=point(centre).sub(offset.applyQuaternion(target)).sub(arm.position);
      const a=fore.position.length(),c=hand.position.length();
      const r=Math.max(Math.abs(a-c)+.0002,Math.min(a+c-.0002,wrist.length()));
      const axis=wrist.normalize(),pole=dir([-.24,-1,-s*.46]);
      const span=(a*a-c*c+r*r)/(2*r);
      const elbow=pole.addScaledVector(axis,-pole.dot(axis)).normalize()
        .multiplyScalar(Math.sqrt(Math.max(0,a*a-span*span))).addScaledVector(axis,span);
      const aimBone=(bone,link,to)=>{
        const q=bone.quaternion.clone();
        return new T.Quaternion().setFromUnitVectors(link.position.clone().normalize().applyQuaternion(q),to.normalize()).multiply(q);
      };
      const upper=aimBone(arm,fore,elbow.clone());
      const lower=aimBone(fore,hand,axis.multiplyScalar(r).sub(elbow).applyQuaternion(upper.clone().invert()));
      const grip=upper.clone().multiply(lower).invert().multiply(target);
      arm.quaternion.slerp(upper,weight);
      fore.quaternion.slerp(lower,weight);
      hand.quaternion.slerp(grip,weight);
      // Oppose the thumb on the near side of the tube. Close the middle
      // and distal phalanges around the far side, easing the little finger.
      const knob=kind==='selector',pinch=kind==='tab';
      for(const digit of ['middle','index','ring','small']){
        const curl=pinch?[.52,1.41,1.03]:knob?[.22,1.08,.93]:[.981,1.285,1.151];
        for(let j=0;j<3;j++){
          const finger=b[digit+(j+1)+side];
          if(!finger)continue;
          const z=curl[j]+(digit==='small'?(rim?-.2:.087):digit==='middle'?-.041:0);
          finger.rotation.z+=(-s*z-finger.rotation.z)*weight;
        }
      }
      for(let j=0;j<3;j++){
        const thumb=b['thumb'+(j+1)+side];
        if(!thumb)continue;
        const q=new T.Quaternion().setFromEuler(rim?
          new T.Euler([.667,.823,.564][j],-s*[1.005,.358,.321][j],-s*[.311,.724,-.144][j]):
          new T.Euler([.44,.52,.32][j],-s*[.65,.42,.24][j],-s*[.23,.19,.17][j]));
        thumb.quaternion.slerp(q,weight);
      }
      // Oppose the fingertip pads against the far face. Preserve the curl
      // as the grip changes radius, with light pressure from the thumb.
      if(weight>.35){
        const f=dir(forward),across=vec().crossVectors(f,dir(inward)).normalize().multiplyScalar(-s);
        const n=vec().crossVectors(across,f).multiplyScalar(-s);
        const centrePoint=point(centre);
        const thumb=pinch?[.006,.021,.022]:knob?[-.018,-.008,.038]:[.0155,.0272,.0468];
        const pads=pinch?[[.015,-.017,.013],[.011,-.019,-.008],[.006,-.024,-.025],[.003,-.025,-.044]]:
          knob?[[.032,.018,.026],[.036,.018,.005],[.034,.014,-.016],[.02,.01,-.036]]:
          [[-.005,.028,.032],[-.01,.026,.01],[-.012,.027,-.011],[-.012,.027,-.031]];
        const strength=ease((weight-.35)/.65);
        hand.updateWorldMatrix(true,false);
        for(const [i,digit] of ['middle','index','ring','small','thumb'].entries()){
          const end=b[digit+'3'+side];if(!end)continue;
          const [x,y,z]=pads[i]||thumb;
          const contact=centrePoint.clone().addScaledVector(f,x).addScaledVector(n,y)
            .addScaledVector(across,z).applyMatrix4(arm.parent.matrixWorld);
          const pad=i===4?vec(0,-.009,.013):vec(0,-.018,.001);
          const chain=[end,end.parent,end.parent.parent];
          const rest=strength<1&&chain.map(part=>part.quaternion.clone());
          for(let pass=0;pass<5;pass++)for(const part of chain){
            chain[2].updateWorldMatrix(false,true);
            inv.copy(part.matrixWorld).invert();
            tip.copy(pad).applyMatrix4(end.matrixWorld).applyMatrix4(inv).normalize();
            goal.copy(contact).applyMatrix4(inv).normalize();
            aim.setFromUnitVectors(tip,goal);
            part.quaternion.multiply(delta.identity().slerp(aim,part===end?.26:.54));
          }
          if(rest)chain.forEach((part,j)=>part.quaternion.slerp(rest[j],1-strength));
        }
      }
    }
    // Fit the heel of the palm to the hardware. Keep the finger joints free
    // to close around the grip. Work in each bone's local frame so body roll,
    // hinge motion and the hand's anisotropic parent scale are all included.
    function alignPalm(b,side,target,amount){
      const palm=b['hand'+side], joints=[palm,b['fore'+side],b['arm'+side]];
      const sign=side==='L'?1:-1;
      const rest=joints.map(j=>j.quaternion.clone());
      for(let i=0;i<16;i++){
        palm.updateWorldMatrix(true,false);
        tip.set(sign*.043,-.077,.046).applyMatrix4(palm.matrixWorld);
        if(tip.distanceToSquared(goal.fromArray(target))<.000009)break;
        for(const joint of joints){
          inv.copy(joint.matrixWorld).invert();
          tip.set(sign*.043,-.077,.046).applyMatrix4(palm.matrixWorld).applyMatrix4(inv).normalize();
          goal.fromArray(target).applyMatrix4(inv).normalize();
          aim.setFromUnitVectors(tip,goal);
          delta.identity().slerp(aim,joint===palm?.16:.89);
          joint.quaternion.multiply(delta);
          joint.updateWorldMatrix(false,false);
          if(joint!==palm)palm.updateWorldMatrix(true,false);
        }
      }
      joints.forEach((j,i)=>j.quaternion.slerp(rest[i],1-amount));
    }
    // The fitted hip, knee and ankle offsets are measured on the source rig.
    // Roll the sole about a point in the contact patch, then solve the leg to
    // that moving ankle. Cancel pelvis yaw and thigh roll on the planted foot.
    // Damped cyclic coordinate descent in the actor's local frame. The
    // final 25 mm is the fingertip beyond the last articulated joint.
    const tip=new T.Vector3(),goal=new T.Vector3(),inv=new T.Matrix4();
    const aim=new T.Quaternion(),delta=new T.Quaternion();
    function touch(b,side,outer,target,amount){
      // The source labels the finger next to the thumb "middle".
      const finger=b['middle3'+side];
      if(!finger)return;
      const joints=[b['hand'+side],b['fore'+side],b['arm'+side]];
      const rest=joints.map(b=>b.quaternion.clone());
      for(let i=0;i<16;i++)for(const joint of joints){
        joint.updateWorldMatrix(true,true);
        inv.copy(joint.matrixWorld).invert();
        tip.set(0,-.024,0).applyMatrix4(finger.matrixWorld).applyMatrix4(inv).normalize();
        goal.fromArray(target).applyMatrix4(inv).normalize();
        aim.setFromUnitVectors(tip,goal);
        delta.identity().slerp(aim,joint===joints[0]?.3:.81);
        joint.quaternion.multiply(delta);
      }
      joints.forEach((joint,i)=>joint.quaternion.slerp(rest[i],1-amount));
    }
    const rotation=new T.Quaternion(),pitchAxis=new T.Vector3(1,0,0);
    // Find the inclination under this shoe alone. Feet on opposite sides
    // of a ramp can be at different heights and face different normals.
    const axisZ=new T.Vector3(0,0,1),axisY=new T.Vector3(0,1,0),basis=new T.Quaternion();
    function stance(actor,side,phase,length,weight,scale,seconds,step,cut,context,walking){
      const {outer,width}=actor;
      const sign=side==='L'?1:-1;
      const angle=outer.rotation.y,c=Math.cos(angle),s=Math.sin(angle);
      const swing=Math.max(0,(phase-.56)/.44);
      const f=actor[side]??={};
      let localX=sign*(.17-.073*weight);
      let localZ=.0055+length*(.247-phase+ease(swing))*weight;
      let swivel=0,raise=0;
      const xf=outer.position.x,zf=outer.position.z;
      const worldX=xf+scale*(width*localX*c+localZ*s),worldZ=zf+scale*(-width*localX*s+localZ*c);
      if(cut||!walking||context.still){f.anchor=null;f.pivot=null}
      else{
        // Capture the contact point before braking. Keep the loaded foot
        // there until weight transfers to the other heel. When braking
        // completes between frames the loose leg finishes a short step.
        if(!f.anchor&&phase<.5&&weight<f.weight-.000001) {
          f.anchor={x:f.x,z:f.z,angle:f.angle,at:seconds};
        }
        if(f.anchor){
          const a=f.anchor;
          const elapsed=seconds-a.at;
          if(!a.stopped&&(phase>=.5||phase<f.phase||weight<.002||elapsed>.7)){
            a.stopped=seconds;
            a.release=weight<.002?.063:0;
            a.span=weight<.002?.247:.196;
          }
          if(a.stopped&&seconds-a.stopped>a.span+a.release)f.anchor=null;
        }
        const diff=angle-f.angle;
        if(weight<.02&&!f.pivot&&Math.abs(diff)>.002&&context.talking){
          f.anchor=null;
          f.pivot={x:f.x,z:f.z,angle:f.angle,start:seconds+(sign*diff>0?0:.19)};
        }
        const a=f.pivot||f.anchor;
        if(a){
          const t=f.pivot?ease((seconds-a.start)/.25):a.stopped?ease((seconds-a.stopped-a.release)/a.span):0;
          const dx=a.x-worldX,dz=a.z-worldZ;
          const load=1-t;
          localX+=load*(c*dx-s*dz)/(width*scale);
          localZ+=load*(s*dx+c*dz)/scale;
          swivel=load*Math.atan2(Math.sin(a.angle-angle),Math.cos(a.angle-angle));
          raise=(f.pivot?.046:.032)*Math.sin(t*Math.PI);
          if(t>=1)f.pivot=null;
        }
      }
      f.x=xf+scale*(width*localX*c+localZ*s);f.z=zf+scale*(-width*localX*s+localZ*c);
      f.angle=angle;f.weight=weight;f.phase=phase;
      let grade=0,bank=0,height=0;
      if(context.ground&&walking){
        const sample=(u,v)=>context.ground(f.x+scale*(c*u+s*v),f.z+scale*(c*v-s*u))??outer.position.y;
        const heel=sample(0,-.034),toe=sample(0,.159);
        grade=Math.max(-.383,Math.min(.383,-Math.atan2(toe-heel,.193*scale)));
        bank=Math.max(-.29,Math.min(.29,Math.atan2(sample(.044,.054)-sample(-.044,.054),.088*scale)));
        const floor=Math.max(heel+.034*(toe-heel)/.193,sample(0,.054)+.054*Math.tan(grade)*scale);
        height=Math.max(-.155,Math.min(.155,(floor-outer.position.y)/scale));
      }
      return {localX,localZ,grade,bank,height,swivel,raise};
    }
    function footfall(b,side,sign,phase,length,weight,contact) {
      const swingT=Math.max(0,(phase-.56)/.44);
      const flight=Math.sin(Math.PI*swingT);
      const heel=-.142*(1-ease(phase/.112));
      const toe=.407*ease((phase-.391)/.169);
      const recovery=.407+.105*Math.sin(2*Math.PI*swingT)-.549*ease((swingT-.17)/.655);
      const {localX,localZ,grade,bank,height,swivel,raise}=contact;
      const roll=(phase<.56?heel+toe:recovery)*weight;
      const pitch=roll+grade;
      const pivot=roll<0?-.033:.139, sn=Math.sin(roll),cs=Math.cos(roll);
      const lift=.083*flight*flight*weight+.012*Math.max(0,roll);
      const ankleY=.1294*Math.cos(pitch)+pivot*(Math.sin(pitch)-Math.sin(grade))+lift+height+raise;
      const ankleZ=localZ+.1294*Math.sin(pitch)+pivot*(1-cs);
      const hips=b.hips, c=Math.cos(hips.rotation.y),s=Math.sin(hips.rotation.y);
      const dx=localX-.1294*Math.sin(bank)-hips.position.x,dz=ankleZ-hips.position.z;
      const lateral=c*dx-s*dz-sign*.094, forward=s*dx+c*dz;
      const drop=hips.position.y+.020-ankleY;
      const q=.0762*sign;
      const vertical=Math.sqrt(Math.max(.01,drop*drop+lateral*lateral-q*q));
      const a=.40744,bone=.38840,d2=vertical*vertical+forward*forward;
      const knee=Math.acos(Math.min(.99996,(d2-a*a-bone*bone)/(2*a*bone)));
      const thigh=.0262-Math.atan2(forward,vertical)-Math.atan2(bone*Math.sin(knee),a+bone*Math.cos(knee));
      const tilt=Math.atan2(lateral,drop)-Math.atan2(q,vertical);
      const upper=b['thigh'+side],shin=b['shin'+side],foot=b['foot'+side];
      upper.rotation.set(thigh,0,tilt,'ZXY');
      shin.rotation.x=knee-.00359;
      rotation.copy(hips.quaternion).multiply(upper.quaternion).multiply(shin.quaternion).invert();
      foot.quaternion.setFromAxisAngle(pitchAxis,pitch)
        .premultiply(basis.setFromAxisAngle(axisZ,bank))
        .premultiply(basis.setFromAxisAngle(axisY,swivel)).premultiply(rotation);
      b['toe'+side].rotation.x=-.69*Math.max(0,roll);
    }
    // Drive lag from the motion of the head in world space. The local
    // spring is critically damped, including at a low rendering cadence.
    function settleHair(actor,id,z,heading,drive,speed,seconds,step,cut,context){
      const b=actor.bones,l=actor.locks;
      const yaw=heading+b.hips.rotation.y+b.spine.rotation.y+b.chest.rotation.y+b.head.rotation.y;
      const pitch=b.spine.rotation.x+b.neck.rotation.x+b.head.rotation.x;
      if(cut||context.still||l.yaw===undefined){
        l.wind.value.set(0,0);l.vx=l.vz=0;
      }else if(step>0){
        const delta=yaw-l.yaw;
        const rate=Math.atan2(Math.sin(delta),Math.cos(delta))/step;
        const nod=(pitch-l.pitch)/step;
        const shelter=ease((z-9.94)/1.57)*(1-ease((z-23.1)/1.42))*(1-drive);
        const air=shelter*(.24+.074*Math.sin(seconds*1.31+z*.47));
        const flex=[.0024,.009,.004,.0019][id]*(1-.52*actor.exposure.value.x);
        const turn=flex*(air*Math.cos(yaw+.82)+.94*Math.tanh(rate*.68));
        const sway=flex*(air*Math.sin(yaw+.82)-.57*speed+.66*Math.tanh(nod*1.1));
        const k=id===1?15:21,fall=Math.exp(-k*step);
        const x=l.wind.value.x-turn,w=l.wind.value.y-sway;
        const vx=l.vx+k*x,vz=l.vz+k*w;
        l.wind.value.set(turn+(x+step*vx)*fall,sway+(w+step*vz)*fall);
        l.vx=(l.vx-k*step*vx)*fall;l.vz=(l.vz-k*step*vz)*fall;
      }
      l.yaw=yaw;l.pitch=pitch;
    }
    // Curl varies across the knuckles, from the pointing finger to the
    // naturally tighter little finger. Props take over the last few cm.
    const relax=[[.18,.23,.29,.34,.21],[.105,.156,.211,.278,.151],
      [.173,.225,.289,.361,.26],[.237,.315,.383,.449,.305]];
    function relaxHand(actor,id,side,sign,swing,hold,handle,step,cut){
      const b=actor.bones;
      const jointLag=actor['lag'+side]??={angle:swing,flex:0};
      const velocity=cut||!step?0:Math.tanh((swing-jointLag.angle)/step*.67);
      jointLag.flex=cut?0:jointLag.flex+(velocity-jointLag.flex)*(1-Math.exp(-step*(12+id)));
      jointLag.angle=swing;
      let n=0;
      for(const digit in gripAngles){
        const thumb=digit==='thumb';
        const curl=relax[id][n]*(1+.085*sign)+jointLag.flex*(thumb?.021:.042+.009*n);
        for(let j=0;j<3;j++){
          const joint=b[digit+(j+1)+side];
          if(!joint)continue;
          const rest=curl*(thumb?[1,.55,.37][j]:[.84,1.19,.59][j]);
          const point=thumb?(j===0?.49:.08):digit==='middle'?.01:[.52,.839,.52][j];
          const angle=-sign*(rest+(point-rest)*handle);
          joint.rotation.set(0,0,angle+(gripAngles[digit][j]-angle)*hold);
        }
        n++;
      }
    }
    // Cedar River replies are timed captions. Group vowel nuclei and
    // consonants, reserve beats for phrase breaks and skip silent letters.
    // Build the schedule only on a new reply, never per animation frame.
    function speechBeats(text,duration){
      const beats=[];
      let span=0;
      function add(time,open=0,press=0,round=0){
        beats.push({end:span+=time,open,press,round});
      }
      for(const part of text.toLowerCase().match(/[a-z]+(?:[’'][a-z]+)?|[.?!…]+|[,—:;]|\s+/g)||[]){
        if(/^[.?!…]/.test(part)){add(4.9);continue;}
        if(/^[,—:;]/.test(part)){add(2.9);continue;}
        if(/^\s/.test(part)){add(.39,.037);continue;}
        const word=part.replace(/[’']/g,'').replace(/^kn/,'n').replace(/mb$/,'m')
          .replace(/igh/g,'ie').replace(/([aeiou][^aeiou]+)e$/,'$1');
        for(const sound of word.match(/[bmp]+|[aeiouy]+|sh|ch|th|./g)||[]){
          if(/^[bmp]/.test(sound))add(1.19,0,.69);
          else if(/^[aeiouy]/.test(sound)){
            const round=/[ou]/.test(sound);
            add(sound.length>1?2.41:1.69,/^[iey]/.test(sound)?.352:.495,0,round?.48:.032);
          }else add(.69,.124,0,sound==='w'?.51:0);
        }
      }
      add(.81);
      return {text,duration,span,beats};
    }
    function person(id,x,y,z,heading,dist,speed,rain,scale,seconds,drive=0,doorTime=-1,browse=0,context={}) {
      if (!looks[id]) return false;
      // Keep the same rig in the distance. At the old proxy boundary a
      // coarse head and torso replaced even the silhouette in one frame.
      const distance=eye?Math.hypot(x-eye.x,z-eye.z):0;
      const far=ease((distance-(light?12:22))/4);
      const slot=context.slot??id;
      if (!people.has(slot)){
        const extra=make(id,context.fabric,context.costume);
        extra.width*=context.build??1;
        context.badge?.(extra.trim);
        if(slot!==id)extra.outer.name='Cedar '+slot;
        people.set(slot,extra);
      }
      const actor=people.get(slot);
      const {outer,bones:b,blink,gaze,width,full,reduced,figure,skull,walkingCoat,distantCoat}=actor;
      const limit=(light?3.5:6.2)+(actor.near?.56:0);
      const near=actor.near=!!context.phone||!eye||distance<limit;
      const length=strides[id],stride=dist/(length*scale), phi=stride*Math.PI*2;
      const step=actor.previous===undefined?0:Math.max(0,Math.min(.15,seconds-actor.previous));
      const cut=actor.previous===undefined||seconds<actor.previous||seconds-actor.previous>.45;
      actor.previous=seconds;
      const visible=context.visible!==false;
      const speaking=visible&&context.talking&&!context.still;
      const wet=Math.max(0,Math.min(1,context.rain??+rain));
      const last=actor.exposure.value.x;
      const damp=last+(wet-last)*(1-Math.exp(-step*(wet>last?.39:.048)));
      actor.exposure.value.set(damp,0,0,0);
      const weight=ease(speed/.84);
      const carryGoal=rain?1:0;
      const grip=actor.grip=cut?carryGoal:actor.grip+Math.sign(carryGoal-actor.grip)*Math.min(Math.abs(carryGoal-actor.grip),step*1.62);
      const carry=ease(grip);
      actor.exposure.value.y=ease((grip-.42)/.58);
      actor.exposure.value.z=far;
      const inspect=actor.inspect=(actor.inspect||0)+((browse>0?ease((browse-.34)/1.08)*(1-ease((browse-6.66)/1.04)):0)-(actor.inspect||0))*(1-Math.exp(-step*8));
      const target=inspect*ease((browse-1.5)/1.13)*(1-ease((browse-4.74)/1.25));
      const reach=actor.reach=cut?target:actor.reach+(target-actor.reach)*(1-Math.exp(-step*11));
      actor.trim.visible=near;
      if(actor.whiskers)actor.whiskers.visible=near&&distance<3.4;
      if(actor.locks){
        actor.locks.part.geometry=near?actor.locks.close:actor.locks.far;
      }
      skull.geometry=near?full:reduced;
      figure.geometry=near?walkingCoat:distantCoat;
      outer.visible=true;
      outer.position.set(x,y,z);
      outer.rotation.y=heading;
      outer.scale.set(width*scale,scale,scale);
      const sway=Math.sin(phi)*speed;
      const dip=(.008+(.061+.119*(length-1.34))*Math.cos(phi-.04)**2)*weight;
      b.hips.position.set(.021*sway,.9025-dip,-.014);
      b.hips.rotation.y=-.062*Math.cos(phi)*speed;
      b.spine.rotation.set(.045+.018*Math.sin(seconds*2.13+id),.075*Math.cos(phi)*speed,.037*sway);
      b.chest.rotation.y=.067*Math.cos(phi)*speed;
      b.neck.rotation.x=.043+.078*carry+.12*inspect;
      b.spine.rotation.x+=.095*inspect+(id===2?.197:0)*reach;
      b.chest.rotation.y+=inspect*(id===1?.109:-.131);
      // Eyes lead the neck during a short glance. Ignore anyone behind us,
      // and let the gaze drift back to the pavement after a few steps.
      let attention=0,turn=0,lift=0;
      if(eye&&near&&!drive&&visible) {
        const dx=eye.x-x,dz=eye.z-z,range=Math.hypot(dx,dz);
        const towards=Math.atan2(dx,dz)-heading;
        turn=Math.atan2(Math.sin(towards),Math.cos(towards));
        lift=Math.atan2(y+1.682*scale-eye.y,Math.max(.5,range));
        const side=Math.max(0,Math.min(1,(1.38-Math.abs(turn))/.54));
        const time=Math.sin(seconds*1.33+id);
        attention=context.talking?1:side*Math.max(0,Math.min(1,(3.65-range)/1.3))*Math.max(0,Math.min(1,(time+.63)*1.3));
      }
      attention*=1-inspect;
      if(context.talking)turn=Math.max(-1.46,Math.min(1.46,turn));
      actor.exposure.value.w=Math.min(1.13,.37/Math.max(.29,distance))*(.23+.77*attention);
      const smooth=1-Math.exp(-step*6);
      actor.watch=(actor.watch||0)*(1-smooth)+smooth*attention;
      actor.turn=(actor.turn||0)*(1-smooth)+smooth*attention*turn;
      actor.lift=(actor.lift||0)*(1-smooth)+smooth*attention*Math.max(-.27,Math.min(.27,lift));
      b.head.rotation.set(-.05+.018*Math.sin(phi*2)*speed+actor.lift*.65,
        .21*Math.sin(seconds*.79+id*2)*(1-actor.watch)*(1-inspect)+actor.turn*.59,.025*Math.sin(seconds*1.17));
      b.head.rotation.x+=inspect*(.085+.041*Math.cos(seconds*1.65));
      if(actor.locks)settleHair(actor,id,z,heading,drive,speed,seconds,step,cut,context);
      // A glance down changes the timing of the next spontaneous blink.
      // Durations use each actor's own clock, independent of frame rate.
      if(cut){
        actor.nextBlink=seconds+.62+id*.638;
        actor.blinkAt=-1;
        actor.double=false;
      }
      if(inspect>.43&&!actor.down)actor.nextBlink=seconds+.19+.09*id;
      actor.down=inspect>.43;
      if(seconds>=actor.nextBlink){
        actor.blinkAt=actor.nextBlink;
        const choice=Math.sin(actor.nextBlink*7.136+id*4.99);
        actor.double=!actor.double&&choice>.87;
        actor.nextBlink=seconds+(actor.double?.303:3.71+1.54*choice+id*.11+inspect*.78);
      }
      const since=seconds-actor.blinkAt;
      blink.value=context.still?0:ease(since/.073)*(1-ease((since-.088)/.129));
      // Tiny changes of fixation lead the head. Don't lock both pupils to
      // a loop at the walking cadence or redraw the face on every frame.
      // Alternate long and short holds. Small vertical corrections lag
      // the horizontal saccade, independently of pace and the blink loop.
      const focus=(t,spacing,k)=>{
        const cursor=(t+id*.63)/spacing;
        const cell=Math.floor(cursor),local=cursor-cell;
        const threshold=.25+.195*Math.sin(cell*4.27+id+k);
        const progress=ease((local-threshold)*spacing*17);
        return Math.sin(cell*k+id)*(1-progress)+Math.sin((cell+1)*k+id)*progress;
      };
      gaze.value[0]=(.116*focus(seconds,.88+id*.043,2.39)+.048*focus(seconds,.49,1.34))*(1-actor.watch)+actor.turn*.47;
      gaze.value[1]=-.042-.078*carry-actor.lift*.54+.042*focus(seconds-.036,1.02+id*.09,1.97)-.044*inspect;
      if(actor.eyes){
        gaze.fitted.value=near?1:0;
        const converge=Math.min(.067,.032/Math.max(.42,distance))*(.19+.81*actor.watch);
        for(let i=0;i<2;i++){
          const ball=actor.eyes[i];
          ball.visible=near&&blink.value<.992;
          const yaw=Math.max(-.46,Math.min(.46,gaze.value[0]*.77+(i?-converge:converge)));
          const pitch=Math.max(-.26,Math.min(.26,-gaze.value[1]*.69));
          ball.rotation.set(pitch,yaw,0,'YXZ');
        }
      }
      const mood=skull.morphTargetInfluences;
      if(mood?.length>=4){
        const reaction=actor.watch*(.65+.35*Math.sin(seconds*2.27+id));
        mood[0]=blink.value*.85;
        mood[1]=reaction*(id===2?-.14:.23)+.054*Math.sin(seconds*.93+id);
        mood[2]=reaction*(id===0?-.14:id===1?.39:.23)+.063*Math.cos(seconds*1.13+id);
        mood[3]=mood[2]*.68+blink.value*.21;
        if(mood.length>=9){
          // Match the duration of the spoken reply, including closures
          // on labial consonants, the pauses and the last release.
          const left=Math.max(0,context.remaining??0),phrase=context.speech||'';
          if(speaking&&(actor.reply?.text!==phrase||left>actor.lastLeft+.02)){
            actor.reply=speechBeats(phrase,Math.max(.1,left));
          }
          actor.lastLeft=left;
          const line=actor.reply;
          const beat=speaking&&line?.beats.find(b=>b.end>line.span*(1-left/line.duration));
          const k=1-Math.exp(-step*(speaking?29:23));
          const release=speaking?ease(left/.094):1;
          // Keep the last jaw shape alive through a cancelled caption.
          // A hard cut, offscreen actor or reduced motion resets the rig.
          for(const [index,value] of [[4,beat?.open],[5,beat?.press],[6,beat?.round]]){
            const v=(mood[index]+((value||0)-mood[index])*k)*release;
            mood[index]=!visible||context.still||cut||v<.001?0:v;
          }
          const jaw=mood[4];
          mood[7]=jaw*.23;mood[8]=jaw*.19;
          if(actor.mouth){
            actor.mouth.visible=near&&jaw>.004;
            actor.mouth.morphTargetInfluences[0]=jaw;
          }
        }
      }
      const moving=drive<.03;
      const left=stance(actor,'L',stride%1,length,weight,scale,seconds,step,cut,context,moving);
      const right=stance(actor,'R',(stride+.5)%1,length,weight,scale,seconds,step,cut,context,moving);
      b.hips.position.y+=Math.min(left.height+left.raise,right.height+right.raise,0);
      const shift=(right.raise-left.raise)*.58;
      b.hips.position.x+=shift;b.chest.rotation.z=-shift;
      for(const side of ['L','R']) {
        const sign=side==='L'?1:-1;
        const phase=(stride+(sign<0?.5:0))%1;
        footfall(b,side,sign,phase,length,weight,sign===1?left:right);
        actor.figure.material.userData.cuffs.value[sign===1?'x':'y']=weight*ease((phase-.34)/.21)*(1-ease((phase-.6)/.21));
        const hold=sign===1?carry:0;
        const handle=(id===1?sign===-1:sign===1)?reach:0;
        const armSwing=.32*speed*Math.cos(phi)*sign;
        const arm=armSwing+.136+id*.036;
        const bend=-.358-.052*id-.059*speed;
        const wrist=.047;
        b['arm'+side].rotation.set(arm*(1-hold-handle)+.29*hold-(id===1?.175:.228)*handle,0,-sign*(.251+.015*Math.sin(phi+id)+.126*handle));
        b['fore'+side].rotation.set(bend*(1-hold-handle)-1.71*hold-(1.389+.035*Math.sin(seconds*4.21))*handle,
          .1*sign-.04*hold+.08*sign*handle,-sign*(.18+.34*hold+.194*handle));
        b['hand'+side].rotation.set(wrist+.325*hold+handle*(.201+.064*Math.sin(seconds*3.9)),-.281*hold,-.06*sign+.021*hold);
        relaxHand(actor,id,side,sign,armSwing,hold,handle,step,cut);
        if(id===1||id===2||context.staff) {
          b['hand'+side].rotation.y-=sign*handle*(id===1?.77:.39);
          if(handle>0&&context.target){
            const target=id===2&&!context.staff?[context.target[0],context.target[1],context.target[2]-.066*ease((handle-.88)/.12)]:context.target;
            touch(b,side,outer,target,ease(handle));
          }
        }
      }
      if(context.wand){
        const tool=context.wand;
        b.spine.rotation.x=.106+.051*tool.pitch;
        b.chest.rotation.y=tool.yaw*.42;
        b.head.rotation.set(.194+.46*tool.pitch,tool.yaw*.53,-.025);
        gaze.value[0]=tool.yaw*.36;gaze.value[1]=-.31*tool.pitch;
        for(const side of ['L','R']){
          const s=side==='L'?1:-1;
          b['arm'+side].rotation.set(-.33,0,-.29*s);
          b['fore'+side].rotation.set(-1.21,.09*s,-.21*s);
          b['hand'+side].rotation.set(.06,-.46*s,-.09*s);
          for(const digit in gripAngles)for(let j=0;j<3;j++){
            const joint=b[digit+(j+1)+side];
            const trigger=s<0&&digit==='index'?.42+.29*tool.pressure:.88;
            if(joint)joint.rotation.z=s*trigger*gripAngles[digit][j];
          }
          alignPalm(b,side,tool[side],1);
          if(side==='L')alignPalm(b,side,tool[side],1);
        }
      }
      if(id===0&&context.car&&doorTime>=0&&doorTime<2.58){
        // Plant the outside shoe while still seated. The trailing shoe
        // crosses the sill later. Solving from the actual pelvis height
        // avoids straightening either knee below the parking surface.
        for(const side of ['L','R']){
          const lead=side==='L';
          // On the way in the inside heel finds the footwell first. The
          // outside foot stays loaded a little longer before it follows.
          const t=doorTime+(context.returning?(lead?.036:-.039):0)*
            ease((doorTime-.4)/.33)*(1-ease((doorTime-.73)/.49));
          const contact=lead?left:right;
          const sweep=lead?ease((t-.24)/.51):ease((t-.4)/.61);
          const back=lead?ease((t-.068)/.60):ease((t-.27)/.76);
          const arc=lead?ease((t-.066)/.226):ease((t-.32)/.27);
          const plant=lead?ease((t-.506)/.29):ease((t-.827)/.32);
          // Anchor the heel in world space, then solve in the hip frame.
          // Take each foot to sill height before it crosses the rocker.
          const pivot=lead?ease((t-1.44)/.43):ease((t-1.16)/.28);
          const advance=lead?ease((t-1.91)/.56):ease((t-2.11)/.47);
          const lift=(lead?.141:.144)*(1-arc)+.38*arc*(1-plant)
            +.05*Math.sin(Math.PI*pivot)+.044*Math.sin(Math.PI*advance);
          const mark=lead?-1.946-.844*sweep+.153*pivot:-1.638-.902*sweep+.015*pivot;
          const depth=lead?12.552+.688*back-.056*pivot:12.556+.804*back+.129*pivot;
          const targetX=(mark-x)*Math.cos(heading)-(depth-z)*Math.sin(heading);
          const targetZ=(mark-x)*Math.sin(heading)+(depth-z)*Math.cos(heading);
          contact.localX+=(targetX/(width*scale)-contact.localX)*(1-advance);
          contact.localZ+=(targetZ/scale-contact.localZ)*(1-advance);
          contact.height=(ground-y+lift)/scale;
          contact.raise=0;
          const planting=lead?ease((t-.58)/.175):ease((t-.92)/.24);
          contact.swivel=(3.14-1.17*pivot-heading)*(1-advance)*planting;
          footfall(b,side,lead?1:-1,lead?stride%1:(stride+.5)%1,length,weight*advance,contact);
        }
      }
      if(context.phone){
        b.head.rotation.set(.065,.07,-.081);
        b.armR.rotation.set(-.33,0,.21);
        b.foreR.rotation.set(-2.19,.43,.37);
        b.handR.rotation.set(.21,.54,.12);
        touch(b,'R',outer,context.phone,1);
        for(const digit of ['index','middle','ring','small']){
          b[digit+'2R'].rotation.z=.85;
          b[digit+'3R'].rotation.z=.66;
        }
      }
      context.onReach?.(reach);
      if(drive>0) {
        // The very same skeleton stands up when the door opens. Interpolate
        // joints, never the whole seated mesh. +Z is the direction of travel.
        const blend=(name,x,y,z)=>{
          const r=b[name].rotation;
          r.set(r.x+(x-r.x)*drive,r.y+(y-r.y)*drive,r.z+(z-r.z)*drive);
        };
        const rack=Math.max(-1.04,Math.min(1.04,(context.steering||0)*2.2));
        blend('spine',-.051,-rack*.047,rack*.069);
        for(const side of ['L','R']) {
          const sign=side==='L'?1:-1;
          const fold=context.car?1-ease((doorTime-(sign===1?.01:.17))/.15):drive;
          for(const [name,x,z] of [['thigh',-1.96,-sign*.061],['shin',1.79,0],['foot',.4,0],['toe',-.03,0]]){
            const r=b[name+side].rotation;
            r.set(r.x+(x-r.x)*fold,r.y*(1-fold),r.z+(z-r.z)*fold);
          }
          const height=sign*Math.sin(rack),inward=1-Math.cos(rack);
          blend('arm'+side,.146-.14*height,sign*.01,-sign*(.195+.062*inward));
          blend('fore'+side,-1.543-.24*height,-sign*(.433+.23*inward),-sign*.707);
          blend('hand'+side,-.114+.18*height,-sign*.251,sign*.455+rack*.63);
        }
      }
      if(id===0&&context.car){
        const t=doorTime, car=context.car, clock=car.route;
        const controls=Number.isFinite(clock)&&window.GosterMotors?.controls?.(clock,car.braking);
        const pedals=controls?ease((-t-.04)/.23):0;
        if(pedals>0){
          // Solve to the loaded footplate, lifting the shoe between brake and gas.
          const {clutch,brake,throttle,press}=controls;
          const across=ease(press/.43);
          for(const side of ['L','R']){
            const lead=side==='L';
            const [px,py,pz]=lead?clutch:brake.map((n,i)=>throttle[i]+(n-throttle[i])*across);
            const pitch=.115-(lead?controls.clutching:press)*.047;
            const joints=['thigh','shin','foot','toe'].map(k=>b[k+side]);
            const prior=pedals<1&&joints.map(j=>j.quaternion.clone());
            footfall(b,side,lead?1:-1,0,length,0,{
              localX:(-.37-pz)/(width*scale),localZ:(px-.106)/scale-.15*Math.cos(pitch),
              height:(py+.378+(lead?0:.041*Math.sin(Math.PI*across)))/scale+.15*Math.sin(pitch),
              swivel:0,grade:pitch,bank:0,raise:0
            });
            if(prior)joints.forEach((j,i)=>j.quaternion.slerp(prior[i],1-pedals));
          }
        }
        if(context.sole)for(const side of ['L','R']){
          const foot=b['foot'+side];
          foot.updateWorldMatrix(true,false);
          const e=foot.matrixWorld.elements;
          tip.set(0,-.1294,.058).applyMatrix4(foot.matrixWorld);
          context.sole(tip.x,tip.y,tip.z,Math.atan2(e[8],e[10]));
        }
        const sit=context.returning?ease((t-.08)/.44)*(1-ease((t-.63)/.44)):0;
        const look=(a,b,c,d)=>Number.isFinite(clock)?ease((clock-a)/(b-a))*(1-ease((clock-c)/(d-c))):0;
        const check=look(44.32,44.89,46.44,47.1)+look(47.54,48.25,49.4,50.22);
        const mirror=look(43.9,44.24,44.32,44.63)+look(46.7,47.28,47.58,48.02);
        b.chest.rotation.y-=.37*check+.15*sit;
        b.neck.rotation.y-=.43*check-.12*mirror;
        b.head.rotation.y-=.87*check-.54*mirror+.28*sit;
        b.head.rotation.x+=.22*sit-.13*mirror;
        b.spine.rotation.x+=.11*sit+.077*check;
        const inside=ease((t+.58)/.44)*(1-ease((t-.47)/.25));
        const latch=ease((t-.82)/.53)*(1-ease((t-2.07)/.32));
        const angle=window.GosterCedarRiver.doorPose(t);
        const pivot=(x,y,z)=>{
          const dx=x-.799,dz=z+.827;
          return carPoint(car,.799+dx*Math.cos(angle)+dz*Math.sin(angle),y,
            -.827+dz*Math.cos(angle)-dx*Math.sin(angle));
        };
        // Duck through the upper jamb, then shift weight toward the outside
        // hand before moving the door. Eyes lead the shoulder to the latch.
        const duck=ease((t-.04)/.38)*(1-ease((t-.78)/.64));
        b.spine.rotation.x+=.364*duck+.51*latch;
        b.chest.rotation.y+=.15*latch;
        b.chest.rotation.x=.20*duck+.19*latch;
        b.neck.rotation.x+=.087*duck+.09*latch;
        b.head.rotation.x+=.25*inside+.12*latch;
        b.head.rotation.y+=.25*inside-.14*latch;
        for(const side of ['L','R']){
          const sign=side==='L'?-1:1;
          const wheel=window.GosterCabin?.steering?.(car.steer,sign);
          const use=sign>0&&controls?controls.belting+controls.shifting:0;
          const hands=1-ease((t+(sign<0?.58:.09))/.4);
          for(const digit of ['index','middle','ring','small']){
            const close=Math.max(hands,sign<0?Math.max(inside,latch):Math.min(1,use));
            b[digit+'1'+side].rotation.z=sign*(.18+.18*close);
            b[digit+'2'+side].rotation.z=sign*(.18+.96*close);
            b[digit+'3'+side].rotation.z=sign*(.18+.52*close);
          }
          if(wheel&&hands>.001&&near&&use<1){
            const r=.162+.017*wheel.release,v=r*sign*Math.sin(wheel.grip),u=r*sign*Math.cos(wheel.grip);
            const lift=.066*wheel.release;
            grasp(b,side,car,[.316+.30*v-.954*lift,.835+.954*v+.30*lift,-.37+u],
              [.954,-.30,0],[-.30*v,-.954*v,-u],.0388,hands,'rim');
          }
        }
        if(context.edition?.reach){
          const {left,right,reach,lift,turn}=context.edition;
          b.spine.rotation.x+=.23*reach-.148*lift;
          b.head.rotation.x+=.39*reach-.29*turn;
          b.head.rotation.y=b.head.rotation.y*(1-lift)+.68*turn;
          gaze.value[1]-=.2*lift;
          for(const side of ['R','L']){
            const w=side==='R'?reach:lift,sign=side==='R'?1:-1;
            b['hand'+side].rotation.y-=sign*.84*w;
            alignPalm(b,side,side==='R'?right:left,w);
            for(const digit of ['index','middle','ring','small'])b[digit+'2'+side].rotation.z+=sign*.58*w;
          }
        }
        if(controls&&(controls.shifting||controls.belting)){
          const {knob,tongue,belting,shifting}=controls;
          const w=Math.min(1,belting+shifting), f=belting/(shifting+belting);
          const dst=knob.map((v,i)=>v+(tongue[i]-v)*f);
          dst[1]+=.073*Math.sin(w*Math.PI);
          // Face the lever from above and the sliding latch from the
          // passenger side, passing the plate through the index/thumb gap.
          const n=[-f,-1+f,0],d=[1-f,-.5*f,.17-1.02*f];
          grasp(b,'R',car,dst,d,n,.048-.025*f,w,f>.5?'tab':'selector');
        }
        const guide=window.GosterMotors?.guideFor?.(car);
        if(guide){
          // Return the jacket guide to the suspended shell's frame, with
          // the upper pillar eyelet fixed to the car.
          const point=b.chest.localToWorld(tip.set(.17,.19,0));
          point.sub(goal.set(car.x,ground,car.z)).applyAxisAngle(axisY,-car.yaw)
            .applyAxisAngle(axisZ,-(car.pitch||0));
          guide(point.x,point.y,point.z);
        }
        if(sit>0)alignPalm(b,'R',carPoint(car,.154,.529,-.521),sit);
        if(t>-.58&&t<2.39){
          // Carry the hand around the open leaf instead of relaxing to the
          // walking pose between pulls. The elbow leads in both directions.
          const weight=ease((t+.58)/.44)*(1-ease((t-2.07)/.32));
          const pass=ease((t-.55)/.81),lead=ease((t-.55+(context.returning?-.085:.085))/.81);
          const inner=pivot(.333,.805,-.627),outerPull=pivot(.021,.878,-.865);
          const target=inner.map((x,i)=>x+pass*(outerPull[i]-x));
          target[1]+=.142*Math.sin(Math.PI*pass);
          target[2]+=.126*Math.sin(Math.PI*pass);
          const start=[.15,.13,-.28,-1.47,-.22,-.54,.76,.18,.24].map((x,i)=>
            x+lead*([.06,.12,-.29,-1.01,.04,-.52,.23,.06,-.06][i]-x));
          for(const [name,k] of [['armL',0],['foreL',3],['handL',6]]){
            const r=b[name].rotation;
            r.set(r.x+(start[k]-r.x)*weight,r.y+(start[k+1]-r.y)*weight,r.z+(start[k+2]-r.z)*weight);
          }
          alignPalm(b,'L',target,weight);
        }
      }
      if(near){
        actor.trim.userData.lag?.(phi,speed,seconds,cut?.25:step);
        actor.lead?.(phi,speed);
      }
      if(grip>0) {
        if(!actor.umbrella) {
          actor.umbrella=rainGear(id);
          outer.add(actor.umbrella);
        }
        const canopy=actor.umbrella;
        canopy.visible=true;
        const opening=ease((grip-.42)/.58);
        const panels=canopy.userData.panels;
        const spread=.062+.938*opening;
        panels.scale.set(spread,1.64-.64*opening,spread);
        panels.position.y=1.073*(1-panels.scale.y);
        canopy.position.set(.0218,-.1235,.0588);
        for(let pivot=b.handL;pivot!==outer;pivot=pivot.parent) {
          pivot.updateMatrix();
          canopy.position.applyMatrix4(pivot.matrix);
        }
        canopy.rotation.set(-.129+.011*sway,0,.163+.015*sway);
      } else if(actor.umbrella)actor.umbrella.visible=false;
      // Share the animated skeleton, including its world transform. The
      // reflected pass needs only the plane transform and the reduced meshes.
      if(!light&&!context.staff&&wetness>.12&&distance<28&&z<27.4&&z>8.4){
        if(!actor.reflection){
          const reflected=actor.reflection=new T.Group();
          reflected.name='Pavement reflection '+slot;
          reflected.scale.y=-1;reflected.position.y=2*ground;
          for(const [mesh,geometry] of [[figure,distantCoat],[skull,reduced]]){
            const copy=new T.SkinnedMesh(geometry,mesh.material);
            copy.bindMode='detached';copy.bind(mesh.skeleton,new T.Matrix4());
            copy.frustumCulled=false;reflected.add(copy);
          }
          scene.add(reflected);
        }
        actor.reflection.visible=true;
        // Rigid headwear and the moving canopy inherit the source matrices
        // without a second character simulation or duplicate textures.
        const follow=(name,source)=>{
          if(!source)return;
          let proxy=actor[name];
          if(!proxy){
            if(name==='rainMirror'){
              proxy=actor[name]=new T.Group();
              for(const child of source.children)proxy.add(child.clone());
            }else proxy=actor[name]=source.clone();
            proxy.matrixAutoUpdate=false;
            actor.reflection.add(proxy);
          }
          proxy.visible=source.visible;
          if(proxy.visible){
            source.updateWorldMatrix(true,false);
            proxy.matrix.copy(source.matrixWorld);
            proxy.matrixWorldNeedsUpdate=true;
            if(source.isMesh)proxy.geometry=source.geometry;
            if(name==='rainMirror'){
              const panels=source.userData.panels;
              const twin=proxy.children[source.children.indexOf(panels)];
              if(twin){twin.position.copy(panels.position);twin.scale.copy(panels.scale);}
            }
          }
        };
        // The visor, headphones and spectacles are already combined by
        // material. Share their buffers and follow the fitted head frame.
        for(const part of b.head.children){
          if(!/^Cedar (visor|headphones|spectacles)$/.test(part.name))continue;
          const key=part.name+' mirror';
          if(distance<9)follow(key,part);
          else if(actor[key])actor[key].visible=false;
        }
        if(actor.whiskers){
          if(!actor.beardMirror){
            const proxy=actor.beardMirror=new T.SkinnedMesh(actor.whiskers.geometry,actor.whiskers.material);
            proxy.name='Reflected Cedar beard';
            proxy.bindMode='detached';proxy.bind(skull.skeleton,new T.Matrix4());
            proxy.morphTargetInfluences=skull.morphTargetInfluences;
            proxy.frustumCulled=false;actor.reflection.add(proxy);
          }
          actor.beardMirror.visible=actor.whiskers.visible;
        }
        follow('hairMirror',actor.locks?.part);
        follow('rainMirror',actor.umbrella);
      }
      return true;
    }
    return {begin(pos,wet=0){
      eye=pos??camera?.position;wetness=wet;
      for(const p of people.values()){
        p.outer.visible=false;
        if(p.reflection)p.reflection.visible=false;
      }
    },person,end(){}};
  }
  window.GosterPeople={create,strides};
})();
