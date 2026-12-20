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

  function create({ THREE:T, scene, own, group, camera, light }) {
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
    const coat=body.geometry, face=head.geometry;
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
        // Reuse the rig's relative deltas, keeping the mouth closed.
        // Both detail levels accept the same controls and order.
        const expressions=['blink','brows','corners','cheeks'].map(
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
    function tailor(id) {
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
          if(id===2) {
            // The original head mesh ends under the hat. Keep the crown to
            // close that opening and roll the knit brim inside the scalp.
            const root=Math.min(1,Math.max(0,(y-1.747)/.052));
            y=1.718+(y-1.718)*.747;
            z*=.74+.16*root;x*=.72+.19*root;
          }
        }
        if(layer===8&&id===0) { x*=1.01; z*=1.01; }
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
          z+=Math.sign(z)*.0046*wrinkle*strain*cut;
          if(a<.032&&z>.05&&id!==2)z-=.0024*Math.exp(-Math.pow(x/.009,2));
          const ripple=waist*Math.sin(67*y+9*x+drape)+tension*Math.sin(81*y+37*a+id)+.58*waist*Math.sin(94*y-17*a+1.03*drape);
          z+=Math.min(1,a*16)*Math.sign(z)*.0047*fold*ripple;
          if(a>.238)x+=Math.sign(x)*fold*.0041*Math.sin(62*y-23*z+id);
        }
        p.setXYZ(i,x,y,z);
      }
      const trim=fitted?(v=>trimOutfit(v,id)):(v=>v);
      const normals=sculptNormals(p,coat);
      const walkingCoat=geometry(coat,p,trim(coat.index),false);
      const distantCoat=geometry(coat,p,trim(lowCoat),false);
      walkingCoat.setAttribute('normal',normals);distantCoat.setAttribute('normal',normals);
      return {walkingCoat,distantCoat};
    }

    // Reshape the underlying face, including the eye field, without copying
    // the clerk's live jaw or his animation tracks. Offsets below are metres.
    function portrait(id) {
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
        x[i+1]+=weight*(chin*[-.004,.009,-.003,.004][id]+nose*[-.002,.003,-.003,.003][id]+tip*[-.0018,.0012,-.001,.0003][id]+upperLip*[.002,.003,-.002,-.0015][id]+lipCorner*[.0004,.001,-.001,.001][id]+side*(.00086*lipCorner-.00062*brow)
          +eye*(ax-.033)*[-.09,.106,-.041,.092][id]+brow*[-.001,.003,-.002,.001][id]);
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
    function complexion(id,tint,blink,gaze) {
      const skin=own(head.material.clone());
      // Compensate warm street light on the original skin, preserve pore detail.
      skin.color.multiply(new T.Color(tint)).multiply(new T.Color(.99,1.265,1.56));
      skin.roughness=.527;
      skin.onBeforeCompile=shader=>{
        head.material.onBeforeCompile(shader);
        Object.assign(shader.uniforms,{eyeBlink:blink,eyeGaze:gaze,portraitSheet:{value:atlas},walker:{value:id},skinGrain:{value:pores}});
        shader.vertexShader=shader.vertexShader
          .replace('#include <common>','#include <common>\nattribute vec3 faceRest; varying vec3 facePoint;')
          .replace('#include <begin_vertex>','#include <begin_vertex>\nfacePoint=faceRest;');
        shader.fragmentShader=shader.fragmentShader
          .replace('#include <common>', '#include <common>\nuniform sampler2D portraitSheet,skinGrain; uniform float walker; varying vec3 facePoint;')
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
            diffuseColor.rgb*=1.+pore.x*.14+pigment.y*.068+vec3(.038,.063,.081)*pigment.x;
          }`)
          .replace('#include <opaque_fragment>',`
            vec3 nasal=vec3((abs(facePoint.x)-.009)*163.,(facePoint.y-1.6571)*252.,(facePoint.z-.105)*119.);
            outgoingLight*=mix(vec3(.21,.135,.112),vec3(1.),smoothstep(.46,1.06,length(nasal)));
            #include <opaque_fragment>`)
          .replace('vEyeAt.y - 1.42', 'vEyeAt.y + .36')
          .replace('vEyeAt.x - eyeGaze.x * 4.4','vEyeAt.x - eyeGaze.x * 5.8 + sign(facePoint.x)*.18')
          .replace('eyeGaze.y * 2.4','eyeGaze.y * 4.7')
          .replace('float under = vEyeLids.x -','float under = vEyeLids.x - (walker==1.?.61:.18)*(1.-eyeBlink) -')
          .replace('diffuseColor.rgb = mix(diffuseColor.rgb, mix(lid, ball, seen), here);',`
          // Match the moving lid to the surrounding skin across a full blink.
          float aperture=1.-smoothstep(.0,1.,eyeBlink);
          float lashes=1.-smoothstep(.11,walker==1.?1.16:.91,abs(under+.17));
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
          diffuseColor.rgb=mix(diffuseColor.rgb,mix(lid,ball,seen),here);
          `)
          .replace('eyeWet = here * seen;',`eyeWet = here * seen;
          vec3 eyeView=normalize(vViewPosition);
          vec3 eyeNormal=normalize(vNormal);
          vec2 reflectAt=vec2(.536,.527)+.036*(eyeView-eyeNormal).xy-.027*eyeGaze.xy;
          vec2 glint=(spot-reflectAt)*vec2(.9,1.4);
          vec3 dye=walker==1.?vec3(.83,1.14,1.22):walker==2.?vec3(.81,1.14,1.46):walker==3.?vec3(.51,.34,.24):vec3(.91,.63,.49);
          diffuseColor.rgb*=mix(vec3(1.),dye,eyeWet*(1.-iris));
          float skyStrip=(1.-smoothstep(.0,.033,abs(spot.y-.54)))*(1.-smoothstep(.043,.11,abs(spot.x-.50)));
          float reflected=aperture*smoothstep(-.15,1.49,under)*smoothstep(.0,1.3,over)
            *smoothstep(.02,.61,dot(eyeNormal,eyeView));
          diffuseColor.rgb+=eyeWet*reflected*vec3(.83,.89,.97)*((1.-smoothstep(.003,.019,length(glint)))+.07*skyStrip);
          diffuseColor.rgb+=eyeWet*vec3(.034,.031,.028)*(1.-smoothstep(.1,.66,over));
          `)
          .replace('mix(normal, nonPerturbedNormal, eyeWet)', `mix(normal, nonPerturbedNormal,
          max(eyeWet,(1.-smoothstep(.35,1.1,length(vec2((abs(facePoint.x)-.033)*36.,(facePoint.y-1.682)*65.))))*.91))`);
      };
      skin.customProgramCacheKey=()=>'Cedar street portraits';
      return skin;
    }

    function wardrobe(id,coatColor,denim,hat,tint) {
      const jacket=basic('#ffffff');
      jacket.map=body.material.map;jacket.normalMap=body.material.normalMap;
      jacket.onBeforeCompile=shader=>{
        Object.assign(shader.uniforms, { coatDye:{value:new T.Color(coatColor)},jeansDye:{value:new T.Color(denim)},
          capDye:{value:new T.Color(hat)},handDye:{value:new T.Color(tint)},printSheet:{value:atlas},fibres:{value:hairDye()},walker:{value:id} });
        shader.vertexShader=shader.vertexShader
          .replace('#include <common>', '#include <common>\nattribute float wardrobe; varying vec4 outfit;')
          .replace('#include <begin_vertex>', '#include <begin_vertex>\noutfit=vec4(position,wardrobe);');
        shader.fragmentShader=shader.fragmentShader
          .replace('#include <common>',`#include <common>
          varying vec4 outfit; uniform vec3 coatDye,jeansDye,capDye,handDye;
          uniform sampler2D printSheet,fibres; uniform float walker;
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
              if(walker!=2.&&p.z>.04) {
                vec2 q=vec2(.5+p.x/.078,((walker==.0?1.769:1.775)-p.y)/(walker==.0?.029:.039));
                if(min(q.x,q.y)>.0&&max(q.x,q.y)<1.) {
                  vec4 badge=texture2D(printSheet,vec2((q.x+walker)*.25,.125+q.y*.125));
                  dye=mix(dye,badge.rgb,.88*badge.a);
                }
              }
              diffuseColor.rgb=dye*knit*(.80+.25*nap);
            } else if (part==2.) {
              diffuseColor.rgb=cloth*handDye*vec3(.77,.75,.74);
            } else if (part==4.) {
              vec3 leather=walker==.0?vec3(.115,.057,.027):walker==2.?vec3(.36,.34,.29):vec3(.049,.041,.034);
              vec3 rubber=walker==.0?vec3(.034,.024,.019):vec3(.39,.36,.32);
              diffuseColor.rgb=cloth*mix(leather,rubber,1.-smoothstep(.026,.032,p.y));
            } else if(part==5.) {
              float value=clamp(.21+dot(cloth,vec3(12.)),.22,1.43);
              float twill=dot(vMapUv,vec2(3120.,-2910.));
              float knee=(1.-smoothstep(.025,.124,abs(p.y-.525+(nap-.5)*.031)))*smoothstep(.012,.075,p.z);
              float cuff=1.-smoothstep(.009,.038,abs(p.y-.112+.012*sin(72.*ax)+.007*(nap-.5)));
              float wear=knee*.76+cuff*.53;
              value*=1.+mix(.095,.031,wear)*cos(twill)*(1.-smoothstep(1.25,3.,fwidth(twill)));
              value*=1.+.23*knee+cuff*(.17+.46*(nap-.48));
              ridge+=cuff*.00063*(nap-.45);
              diffuseColor.rgb=value*mix(jeansDye,vec3(.22,.212,.19),.103*wear)*(.77+.29*nap);
            } else if(part==10.) {
              vec3 ribDye=walker==1.?vec3(.44,.42,.35):walker==2.?vec3(.09,.088,.085):walker==3.?vec3(.31,.23,.16):vec3(.83,.72,.62);
              float arc=atan(p.x,p.z+.025)*106.;
              float rib=cos(arc)*(1.-smoothstep(1.3,3.12,fwidth(arc)));
              diffuseColor.rgb*=ribDye*(.91+.085*rib);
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
              float level=sleeve?1.445-along:p.y;
              if(part==9.) dye*=.59;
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
                if(min(q.x,q.y)>.0&&max(q.x,q.y)<1.) {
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
              diffuseColor.rgb=dye*weave;
            }
          }`)
          .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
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
    function hair(id,bone) {
      if (id===3) return;
      const vertices=[],colors=[],indices=[],sparse=[];
      let lockIndex=0;
      let seed=911+id*91;
      const r=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
      const base=new T.Color(['#382b24','#65442c','#412c26'][id]);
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
          const ripple=Math.sin(t*Math.PI)*Math.sin(start[2]*46+start[0]*117+t*7.2+1.13*Math.cos(startIndex))*(id===1?.0034:.0024);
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
      const count=id===0?151:id===1?389:133;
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
          const width=.00124+.00294*r();
          const length=.108+.046*fringe-.036*back+.022*r()+.006*Math.cos(a*16);
          const part=Math.exp(-Math.pow((x+.32)*3.9,2))*fringe;
          const radius=.962+.033*r()+.021*Math.cos(21*a);
          const drift=(.017*side+.019)*fringe;
          const yaw=a+drift*6.9;
          const reach=Math.cos(yaw),span=Math.sin(yaw);
          const lift=.025*(1-z*z)-.018*z*z+.006*Math.sin(3*a)-.006*part;
          addLock([-.022+.005*x,.228+.008*r(),.018+z*.042],
            [.109*x-.028*fringe,.274+.013*r()+lift,.012+z*.106],
            [span*(.082-.011*back),length+.017*part+.004*back,.012+reach*(reach>0?.111:.077)],
            width,1.03,[.098*span*radius+.013*side, .166+.043*fringe-.026*back,.013+reach*(reach>0?.131:.116)*radius]);
        }
        // Smaller interleaved groups soften the line of the fringe without
        // transparent polygons or a second layer over the eyes.
        for(let i=0;i<140;i++) {
          const t=(i+.36*Math.sin(i*21))/140,x=.133*(t-.5),s=Math.tanh((x+.022)*140),depth=.119-5.7*x*x;
          const tip=.155+.018*r()+.007*Math.cos(t*31)+.008*(1-Math.abs(s));
          addLock([-.024+.012*r(),.221,.030],[x-.021,.244,depth-.008],
            [x+.012*s+.003*Math.sin(47*t),tip,depth+.005*r()],.00069+.00189*r(),1.19,
            [x+.004*s,.205,depth+.008]);
        }
        // A dark inner row follows the part. Keep all its strips in both
        // index buffers so a bright window cannot shine through the crown.
        const rows=6,cols=40;
        for(let j=0;j<=rows;j++)for(let i=0;i<=cols;i++){
          const a=2*Math.PI*i/cols,x=Math.sin(a),z=Math.cos(a);
          const t=j/rows,radius=.24+.76*Math.sin(t*1.83);
          const edge=.167+.01*Math.max(0,z)-.061*Math.max(0,-z)**3+.003*Math.cos(9*a);
          const h=.234-(.234-edge)*t*t;
          const u=vertices.length/3;
          vertices.push(.066*x*radius,h,.018+z*radius*(z>0?.098:.086));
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
          const curl=.007*Math.cos(22*t+.45*r());
          addLock([s*.055,.19,z*.55],[s*.104,.134,z*.91],
            [s*(.084+.009*r()+curl*.6),.001+.042*r()+.013*t,z-.004+.006*Math.sin(11*t)],
            .00082+r()*.0029,1.09,[s*(.092+.006*r()),.064,z+.003-.31*curl]);
        }
      }
      const g=own(new T.BufferGeometry());
      g.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
      g.setAttribute('color',new T.Float32BufferAttribute(colors,3));g.setIndex(indices);g.computeVertexNormals();
      g.setAttribute('uv',new T.Float32BufferAttribute(grain,2));
      g.setAttribute('fibre',new T.Float32BufferAttribute(direction,3));
      const mat=basic('#ffffff',.65);
      const wind={value:new T.Vector2()};
      mat.onBeforeCompile=shader=>{
        shader.uniforms.airflow=wind;
        shader.vertexShader=shader.vertexShader
          .replace('#include <common>','#include <common>\nattribute vec3 fibre; uniform vec2 airflow; varying vec3 vFibre;')
          .replace('#include <begin_vertex>',`#include <begin_vertex>
            vFibre=normalMatrix*fibre;
            float freeEnd=uv.y*uv.y*(1.-smoothstep(.03,.165,position.y));
            transformed.xz+=airflow*freeEnd*(.8+.2*cos(position.z*90.));`);
        shader.fragmentShader=shader.fragmentShader
          .replace('#include <common>','#include <common>\nvarying vec3 vFibre;')
          .replace('#include <opaque_fragment>',`
            // An elongated skylight glints along each lock as it turns.
            vec3 toward=normalize(vViewPosition);
            vec3 sky=mat3(viewMatrix)*vec3(-.28,.91,.3);
            float tilt=dot(normalize(vFibre),normalize(toward+sky));
            float sheen=exp(-37.*(tilt-.055)*(tilt-.055))+.31*exp(-14.*(tilt+.26)*(tilt+.26));
            outgoingLight+=sqrt(max(outgoingLight,vec3(0.)))*vec3(.082,.082,.096)*sheen;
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

    function details(id,bone) {
      const locks=hair(id,bone);
      const cap=basic(looks[id][2]),edge=basic('#a89975');
      cap.side=T.DoubleSide;
      if(id===0) {
        const peak=new T.Group();bone.add(peak);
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
      if(id===2) {
        const frame=new T.Group();bone.add(frame);
        // Foam headphones, steel spring, jack at the left ear.
        const headphones=basic('#282325',.43,.25),cushion=basic('#963b1e'),steel=basic('#8d9293',.35,.68);
        lineTube(frame,steel,[[-.097,.137,.029],[-.105,.216,.027],[-.071,.238,.021],[0,.248,.017],
          [.071,.238,.021],[.105,.216,.027],[.097,.137,.029]],.0036);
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
          mesh(frame,foam,cushion,.089*sign,.118,.026).rotation.z=sign*Math.PI/2;
          mesh(frame,casePart,headphones,.108*sign,.118,.026).rotation.z=sign*Math.PI/2;
          mesh(frame,own(new T.TorusGeometry(.0238,.0011,5,28)),steel,.1158*sign,.118,.026).rotation.y=Math.PI/2;
          mesh(frame,own(new T.CylinderGeometry(.008,.008,.003,14)),steel,.116*sign,.118,.026).rotation.z=Math.PI/2;
          for(const y of [.102,.134])mesh(frame,fixing,steel,.1164*sign,y,.026).rotation.z=Math.PI/2;
          for(let j=-2;j<=2;j++){
            const z=.026+j*.004;
            lineTube(frame,headphones,[[.116*sign,.100,z],[.116*sign,.106,z]],.0007);
          }
          lineTube(frame,headphones,[[.112*sign,.116,.026],[.115*sign,.152,.026],[.107*sign,.197,.027]],.0061);
        }
        lineTube(frame,headphones,[[.114,.088,.026],[.114,.077,.026]],.00236);
        combine(frame,headphones);combine(frame,cushion);combine(frame,steel);
      }
      if(id===1) {
        const frame=basic('#3d312a',.34,.26);
        const glasses=new T.Group();bone.add(glasses);glasses.position.set(0,.005,-.015);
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
      mesh(frame,surface(10,48,arc),top);
      const bar=own(new T.CylinderGeometry(.0025,.0025,.348,6));
      for(let k=0;k<8;k++) {
        const rib=Array.from({length:8},(_,i)=>arc(i/7,k/8));
        lineTube(frame,dark,rib.map(([x,y,z])=>[x,y-.003,z]),.0028);
        const strut=mesh(frame,bar,dark);
        const start=new T.Vector3(0,.75,0),end=new T.Vector3(...arc(.50,k/8));
        strut.position.copy(start).lerp(end,.5);
        strut.scale.y=start.distanceTo(end)/.348;
        strut.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),end.sub(start).normalize());
      }
      mesh(frame,own(new T.CylinderGeometry(.009,.016,.037,12)),dark,0,apex+.008,0);
      combine(frame,dark);
      return frame;
    }

    // Set the hood hardware at the surface of the fitted collar. Rigid
    // ends sit against the chest, clear of the woven name patches.
    function fastenings(id,chest) {
      const frame=new T.Group();chest.add(frame);
      const brass=basic(id===2?'#988f83':id===3?'#908b7c':'#987b5d',.33,.68);
      if(id!==3) {
        const braid=basic(['#412c22','#ceae77','#d7c8a4'][id]);
        const eyelet=own(new T.TorusGeometry(.0058,.00145,7,20));
        const tip=own(new T.CylinderGeometry(.0032,.003,.017,8));
        for(const sign of [-1,1]) {
          const x=.044*sign,stop=(id===2?-.004:-.034)+sign*.012;
          mesh(frame,eyelet,brass,x,.085,.1267).rotation.x=-.15;
          const end=x+sign*.006-.006;
          lineTube(frame,braid,[[x,.085,.119],[x,.084,.131],[x+.002,.071,.134],
            [x-.003,.028,.133],[end,stop,.141]],.0029);
          mesh(frame,tip,brass,end,stop-.007,.141);
        }
        combine(frame,braid);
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
        jack.set(.114,.078,.026);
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
    function make(id) {
      const [coatColor,denim,hat,tint,width,jaw,height] = looks[id];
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
      const blink={value:0},gaze={value:[0,0]};
      const shaped=portrait(id);
      const full=geometry(face,shaped,face.index,true),reduced=geometry(face,shaped,lowFace,true);
      const sculpted=sculptNormals(shaped);
      // The original lower lid has two strongly downward-facing ridges.
      // Reduce the sharpness below the lash line for the younger faces.
      const pos=face.attributes.position;
      for(let i=0;i<pos.count;i++) {
        const y=pos.getY(i);
        if(y<1.670||y>1.692||pos.getZ(i)<.053)continue;
        const dx=(Math.abs(pos.getX(i))-.032)/.030,dy=(y-1.684)/.016;
        const weight=Math.max(0,1-dx*dx-dy*dy)*[.95,1,.95,.87][id];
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
      full.setAttribute('normal',sculpted);reduced.setAttribute('normal',sculpted);
      const {walkingCoat,distantCoat}=tailor(id);
      const figure=skinned(walkingCoat,wardrobe(id,coatColor,denim,hat,tint));
      const skull=skinned(full,complexion(id,tint,blink,gaze));
      bones.head.scale.set(jaw/width,height,.973+.025*(id%3));
      const locks=details(id,bones.head);
      const trim=fastenings(id,bones.chest);
      const lead=id===2?headphoneLead(bones,trim):null;
      for (const [name,b] of Object.entries(bones)) {
        const digit=/^(index|middle|ring|small|thumb)([1-3])([LR])$/.exec(name);
        if(digit)b.rotation.z=(digit[3]==='L'?-1:1)*(digit[1]==='thumb'?.08:.18);
      }
      scene.add(outer);
      return {outer,bones,blink,gaze,width,full,reduced,figure,skull,walkingCoat,distantCoat,trim,locks,lead};
    }
    // Curl about the umbrella handle, from the knuckles towards the tips.
    const gripAngles={index:[-.71,-1.25,-.47],middle:[-.40,-1.43,-.5],
      ring:[-.18,-1.43,-.48],small:[-.54,-1.38,-.47],thumb:[.16,-.03,-.23]};
    // Left palm positions measured on the moving pull. Keys are seconds
    // from the start of the exit, played backwards when climbing back in.
    const pull=[
      [-.12,.596,.178,-.039,-2.05,-.222,-.707,1.187,.08,.117],
      [.05,.716,.187,.01,-2.07,-.104,-.558,1.144,-.057,.166],
      [.18,.614,.171,.36,-1.921,.02,-.556,1.012,.123,.107],
      [.28,.122,.118,.218,-1.652,-.297,-.703,1.129,.202,-.089],
      [.39,-.072,.01,-.515,-1.478,-.351,-.702,1.493,.234,.42]
    ];
    // The fitted hip, knee and ankle offsets are measured on the source rig.
    // Roll the sole about a point in the contact patch, then solve the leg to
    // that moving ankle. Cancel pelvis yaw and thigh roll on the planted foot.
    const rotation=new T.Quaternion(),pitchAxis=new T.Vector3(1,0,0);
    function footfall(b,side,sign,phase,length,weight) {
      const swingT=Math.max(0,(phase-.56)/.44);
      const flight=Math.sin(Math.PI*swingT);
      const heel=-.142*(1-ease(phase/.112));
      const toe=.407*ease((phase-.391)/.169);
      const recovery=.407+.105*Math.sin(2*Math.PI*swingT)-.549*ease((swingT-.17)/.655);
      const roll=(phase<.56?heel+toe:recovery)*weight;
      const pivot=roll<0?-.033:.139, sn=Math.sin(roll),cs=Math.cos(roll);
      const lift=.083*flight*flight*weight+.012*Math.max(0,roll);
      const reach=length*(.247-phase+ease(swingT))*weight;
      const ankleY=.1294*cs+pivot*sn+lift;
      const ankleZ=.0055+reach+.1294*sn+pivot*(1-cs);
      const hips=b.hips, c=Math.cos(hips.rotation.y),s=Math.sin(hips.rotation.y);
      const dx=sign*(.17-.073*weight)-hips.position.x,dz=ankleZ-hips.position.z;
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
      foot.quaternion.setFromAxisAngle(pitchAxis,roll).premultiply(rotation);
      b['toe'+side].rotation.x=-.69*Math.max(0,roll);
    }
    function person(id,x,y,z,heading,dist,speed,rain,scale,seconds,drive=0,doorTime=-1,browse=0) {
      if (!looks[id]) return false;
      if (camera && (x-camera.position.x)**2+(z-camera.position.z)**2 > (light ? 13 : 23)**2) return false;
      if (!people.has(id)) people.set(id,make(id));
      const actor=people.get(id);
      const {outer,bones:b,blink,gaze,width,full,reduced,figure,skull,walkingCoat,distantCoat}=actor;
      const limit=(light?3.5:6.2)+(actor.near?.56:0);
      const near=actor.near=!camera||(camera.position.x-x)**2+(camera.position.z-z)**2 < limit**2;
      const length=strides[id],stride=dist/(length*scale), phi=stride*Math.PI*2;
      const step=actor.previous===undefined?0:Math.max(0,Math.min(.15,seconds-actor.previous));
      const cut=actor.previous===undefined||seconds<actor.previous||seconds-actor.previous>.45;
      actor.previous=seconds;
      const weight=ease(speed/.84);
      const carryGoal=rain?1:0;
      const grip=actor.grip=cut?carryGoal:actor.grip+Math.sign(carryGoal-actor.grip)*Math.min(Math.abs(carryGoal-actor.grip),step*1.62);
      const carry=ease(grip);
      const inspect=actor.inspect=(actor.inspect||0)+((browse>0?ease((browse-.34)/1.08)*(1-ease((browse-6.66)/1.04)):0)-(actor.inspect||0))*(1-Math.exp(-step*8));
      const target=inspect*ease((browse-1.5)/1.13)*(1-ease((browse-4.74)/1.25));
      const reach=actor.reach=cut?target:actor.reach+(target-actor.reach)*(1-Math.exp(-step*11));
      actor.trim.visible=near;
      if(actor.locks){
        actor.locks.part.geometry=near?actor.locks.close:actor.locks.far;
        const amplitude=id===1?.006:.002;
        actor.locks.wind.value.set(amplitude*(.32*Math.sin(seconds*2.75)+.68*Math.sin(phi-.9)*speed),
          amplitude*(.3*Math.cos(seconds*2.3)-.59*speed));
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
      b.spine.rotation.x+=.095*inspect;
      b.chest.rotation.y+=inspect*(id===1?.109:-.131);
      // Eyes lead the neck during a short glance. Ignore anyone behind us,
      // and let the gaze drift back to the pavement after a few steps.
      let attention=0,turn=0,lift=0;
      if(camera&&near&&!drive) {
        const dx=camera.position.x-x,dz=camera.position.z-z,range=Math.hypot(dx,dz);
        const towards=Math.atan2(dx,dz)-heading;
        turn=Math.atan2(Math.sin(towards),Math.cos(towards));
        lift=Math.atan2(y+1.682*scale-camera.position.y,Math.max(.5,range));
        const side=Math.max(0,Math.min(1,(1.38-Math.abs(turn))/.54));
        const time=Math.sin(seconds*1.33+id);
        attention=side*Math.max(0,Math.min(1,(3.65-range)/1.3))*Math.max(0,Math.min(1,(time+.63)*1.3));
      }
      attention*=1-inspect;
      const smooth=1-Math.exp(-step*6);
      actor.watch=(actor.watch||0)*(1-smooth)+smooth*attention;
      actor.turn=(actor.turn||0)*(1-smooth)+smooth*attention*turn;
      actor.lift=(actor.lift||0)*(1-smooth)+smooth*attention*Math.max(-.27,Math.min(.27,lift));
      b.head.rotation.set(-.05+.018*Math.sin(phi*2)*speed+actor.lift*.65,
        .21*Math.sin(seconds*.79+id*2)*(1-actor.watch)*(1-inspect)+actor.turn*.59,.025*Math.sin(seconds*1.17));
      b.head.rotation.x+=inspect*(.085+.041*Math.cos(seconds*1.65));
      const cycle=3.7+id*.18;
      const blinkPhase=(seconds+id*.736)%(cycle*3);
      const since=blinkPhase>cycle*1.84?blinkPhase-cycle*1.84:blinkPhase>cycle?blinkPhase-cycle:blinkPhase;
      const blinkT=Math.min(1,since<.07?since/.07:Math.max(0,(.223-since)/.132));
      blink.value=blinkT*blinkT*(3-2*blinkT);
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
      const mood=skull.morphTargetInfluences;
      if(mood?.length===4){
        const reaction=actor.watch*(.65+.35*Math.sin(seconds*2.27+id));
        mood[0]=blink.value*.85;
        mood[1]=reaction*(id===2?-.14:.23)+.054*Math.sin(seconds*.93+id);
        mood[2]=reaction*(id===0?-.14:id===1?.39:.23)+.063*Math.cos(seconds*1.13+id);
        mood[3]=mood[2]*.68+blink.value*.21;
      }
      for(const side of ['L','R']) {
        const sign=side==='L'?1:-1;
        const phase=(stride+(sign<0?.5:0))%1;
        footfall(b,side,sign,phase,length,weight);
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
        if(sign===1)for(const digit in gripAngles) {
          const goals=gripAngles[digit],open=digit==='thumb'?-.08:-.18;
          for(let i=0;i<3;i++) {
            const joint=b[digit+(i+1)+side];
            if (joint) joint.rotation.z=open+(goals[i]-open)*hold;
          }
        }
        if(id===1||id===2) for(const digit of ['index','middle','ring','small']){
          const joint=b[digit+'2'+side];
          if(joint) joint.rotation.z=-sign*(.18+(digit==='index'?-.14:.35)*handle);
        }
      }
      if(drive>0) {
        // The very same skeleton stands up when the door opens. Interpolate
        // joints, never the whole seated mesh. +Z is the direction of travel.
        const blend=(name,x,y,z)=>{
          const r=b[name].rotation;
          r.set(r.x+(x-r.x)*drive,r.y+(y-r.y)*drive,r.z+(z-r.z)*drive);
        };
        blend('spine',-.051,0,0);
        for(const side of ['L','R']) {
          const sign=side==='L'?1:-1;
          blend('thigh'+side,-1.96,0,-sign*.061);
          blend('shin'+side,1.79,0,0);
          blend('foot'+side,.4,0,0);
          blend('toe'+side,-.03,0,0);
          blend('arm'+side,.146,sign*.01,-sign*.195);
          blend('fore'+side,-1.543,-sign*.433,-sign*.707);
          blend('hand'+side,-.114,-sign*.251,sign*.455);
        }
      }
      if(id===0){
        const smoothStep=x=>{const a=Math.min(1,Math.max(0,x));return a*a*(3-2*a);};
        const reaching=smoothStep((doorTime+.55)/.43)*(1-smoothStep((doorTime-.36)/.23));
        if(reaching>0){
          let i=1;
          while(i<pull.length-1&&doorTime>pull[i][0])i++;
          const a=pull[i-1],bKey=pull[i],weight=smoothStep((doorTime-a[0])/(bKey[0]-a[0]));
          const turn=(v,k)=>v+(a[k]+weight*(bKey[k]-a[k])-v)*reaching;
          for(const [name,k] of [['armL',1],['foreL',4],['handL',7]]){
            const rot=b[name].rotation;
            rot.set(turn(rot.x,k),turn(rot.y,k+1),turn(rot.z,k+2));
          }
        }
        for(const digit of ['index','middle','ring','small']){
          b[digit+'2L'].rotation.z=-.18-drive*(1.21-.81*reaching);
          b[digit+'2R'].rotation.z=.18+drive*1.21;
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
        canopy.scale.set(.06+.94*opening,.22+.78*ease(grip/.72),.06+.94*opening);
        canopy.position.set(.0218,-.1235,.0588);
        for(let pivot=b.handL;pivot!==outer;pivot=pivot.parent) {
          pivot.updateMatrix();
          canopy.position.applyMatrix4(pivot.matrix);
        }
        canopy.rotation.set(-.129+.011*sway,0,.163+.015*sway);
      } else if(actor.umbrella)actor.umbrella.visible=false;
      return true;
    }
    return {begin(){for(const p of people.values())p.outer.visible=false;},person,end(){}};
  }
  window.GosterPeople={create,strides};
})();
