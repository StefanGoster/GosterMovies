/* Driver's eye. Dimensions in metres, +Y up and the road down -Z.
   All moving parts share the cutscene clock, including the swept rain. */
(() => {
  'use strict';
  const ease=t=>{const u=Math.max(0,Math.min(1,t));return u*u*(3-2*u);};
  // One rack for both views. Each hand lets go over a different sector so
  // the other stays fixed on the rim. Angle and grip use the driver's view.
  function steering(steer,side=1) {
    const angle=12.6*Math.max(-.55,Math.min(.55,steer));
    const span=2.28,phase=angle+side*span*.25;
    const sector=Math.floor(phase/span),u=phase/span-sector;
    const shift=ease((u-.28)/.44);
    return {angle,grip:phase-span*(sector+shift),release:Math.sin(Math.PI*shift)};
  }
  function wheel({THREE:T,own,light,texture}) {
    const rim=new T.Group();rim.name='Wagon steering wheel';
    const grain=texture(1024,128,(c,w,h)=>{
      const tint=c.createLinearGradient(0,0,0,h);
      ['#292a31','#3c3d48','#1f2129','#090b11','#030609','#10131a','#292a31'].forEach((v,i)=>tint.addColorStop(i/6,v));
      c.fillStyle=tint;c.fillRect(0,0,w,h);
      for(let i=0;i<w;i+=10){
        c.strokeStyle='#896f58';c.lineWidth=1.6;c.beginPath();c.moveTo(i,37);c.lineTo(i+7,30);c.stroke();
      }
      c.fillStyle='#07080a';for(const x of [71,452])c.fillRect(x,0,3,h);
    });
    const leather=own(new T.MeshBasicMaterial({map:grain}));
    rim.add(new T.Mesh(own(new T.TorusGeometry(.162,.0165,light?12:22,96)),leather));
    const pad=own(new T.SphereGeometry(.5,light?16:24,16)),p=pad.attributes.position;
    const soften=v=>Math.sign(v)*Math.abs(2*v)**.32*.5;
    for(let i=0;i<p.count;i++)p.setXYZ(i,soften(p.getX(i)),soften(p.getY(i)),soften(p.getZ(i)));
    pad.computeVertexNormals();
    const rubber=own(new T.MeshStandardMaterial({color:0x27262a,roughness:.79,emissive:0x090809}));
    const horn=own(new T.MeshStandardMaterial({color:0x15161a,roughness:.71,emissive:0x070709}));
    function part(mat,x,y,z,w,h,d,a=0){
      const m=new T.Mesh(pad,mat);m.position.set(x,y,z);m.scale.set(w,h,d);m.rotation.z=a;rim.add(m);
    }
    for(const s of [-1,1]) {
      part(rubber,s*.110,-.013,-.003,.114,.054,.036,s*.061);
      part(horn,s*.115,-.011,.015,.047,.031,.009,s*.061);
      part(rubber,s*.061,-.082,-.007,.038,.143,.036,s*.475);
    }
    part(rubber,0,0,.011,.176,.103,.053);
    const emblem=texture(256,64,(c,w,h)=>{
      c.fillStyle='#1d2c3d';c.fillRect(0,0,w,h);c.fillStyle='#d3d3c9';
      c.textAlign='center';c.font='bold 38px Georgia';c.fillText('V O L V O',128,46,222);
    });
    const badge=new T.Mesh(own(new T.PlaneGeometry(.067,.014)),own(new T.MeshBasicMaterial({map:emblem})));
    badge.position.set(0,.012,.038);rim.add(badge);
    return rim;
  }
  // Near-field hands. Fingers curl from the back of the hand round the
  // outer edge of the leather. The thumb opposes them on the inner edge.
  function grips(T,own,group,column,light,texture) {
    const matte=(color,emissive)=>own(new T.MeshStandardMaterial({color,emissive,roughness:.86}));
    const skin=matte(0xba8a72,0x23130f),fold=matte(0x7d4326,0x160b05),cloth=matte(0xb4652d,0x2c1305);
    let seed=371;
    const rnd=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
    // Skin grain, a sparse dusting of freckles and the corded cuff knit.
    skin.map=texture(512,256,(ctx,w,h)=>{
      ctx.fillStyle='#fbf5ef';ctx.fillRect(0,0,w,h);
      for(let i=0;i<25000;i++){
        ctx.fillStyle=i%2?'#6e271432':'#a761433c';
        ctx.fillRect(rnd()*w,rnd()*h,i%113?.86:2,1.4);
      }
      for(let i=0;i<420;i++){
        const x=rnd()*w,y=rnd()*h;
        ctx.strokeStyle='#552f203e';ctx.lineWidth=.72;
        ctx.beginPath();ctx.moveTo(x,y);ctx.quadraticCurveTo(x+1,y+3,x+rnd()*4,y+4+rnd()*6);ctx.stroke();
      }
    });
    cloth.map=texture(512,512,(ctx,w,h)=>{
      ctx.fillStyle='#f8f3eb';ctx.fillRect(0,0,w,h);
      for(let i=0;i<w;i+=4){ctx.fillStyle='#592b1f7d';ctx.fillRect(i,0,1.5,h);}
      for(let i=0;i<h;i+=3){ctx.fillStyle='#3c130d41';ctx.fillRect(0,i,w,1);}
    });
    const thumb=matte(0xc79072,0x301910);
    const round=own(new T.SphereGeometry(1,light?10:16,10));
    const palm=new T.Group(),curl=new T.Group();palm.add(curl);
    function oval(parent,material,x,y,z,w,h,d,slope=0){
      const m=new T.Mesh(round,material);m.position.set(x,y,z);m.scale.set(w,h,d);m.rotation.y=slope;parent.add(m);
    }
    function contour(parent,points,r) {
      const path=new T.CatmullRomCurve3(points.map(a=>new T.Vector3(...a)));
      const tube=own(new T.TubeGeometry(path,12,r,light?6:10,false));
      parent.add(new T.Mesh(tube,skin));oval(parent,skin,...points.at(-1),r,r,r);
    }
    // A tapered continuous dorsal surface. Four small ridges above the
    // knuckles narrow to the tendons at the wrist, with a dip between them.
    const points=[],faces=[],uv=[],tints=[],segments=light?32:52,rings=22;
    const shape=new T.CatmullRomCurve3([
      [ .031,.003,.015],[.033,.011,.031],[.026,.024,.041],[.016,.025,.042],
      [ .015,.023,.039],[.026,.022,.034],[.038,.024,.029],[.045,.010,.014]
    ].map(p=>new T.Vector3(...p)));
    for(let j=0;j<=rings;j++){
      const t=j/rings,section=shape.getPoint(t);
      for(let k=0;k<=segments;k++){
        const a=k/segments*Math.PI*2,c=Math.cos(a),s=Math.sin(a);
        const y=section.z*Math.sign(s)*Math.abs(s)**.76;
        const crest=(.5+.5*Math.cos((y/section.z-.75)*4*Math.PI));
        const knuckle=Math.exp(-((t-.33)**2)/.014);
        const gain=crest*(.0011+.0032*knuckle)*Math.max(0,c);
        const x=section.x+section.y*Math.sign(c)*Math.abs(c)**.74+gain;
        const z=.008+.087*t+Math.max(0,-c)*.015*(1-t)-y*.086;
        points.push(x,y-.039*t*t,z);
        const shade=.88+.12*crest-.13*knuckle*(1-crest);
        tints.push(shade,shade-.16*knuckle,shade-.17*knuckle);
        uv.push(k/segments,t);
        if(j<rings&&k<segments){
          const i=j*(segments+1)+k;
          faces.push(i,i+1,i+segments+1,i+1,i+segments+2,i+segments+1);
        }
      }
    }
    const back=own(new T.BufferGeometry());
    back.setAttribute('position',new T.Float32BufferAttribute(points,3));
    back.setAttribute('color',new T.Float32BufferAttribute(tints,3));
    back.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
    back.setIndex(faces);back.computeVertexNormals();
    const complexion=own(skin.clone());complexion.vertexColors=true;
    palm.add(new T.Mesh(back,complexion));
    // Extend into the rotating cuff even during the hand-over-hand release.
    oval(palm,skin,.043,-.033,.082,.021,.021,.022);
    oval(palm,skin,.024,-.006,.037,.022,.039,.022,.26);
    for(let i=0;i<4;i++){
      const y=.03-i*.0205,r=.0107-i*.00046,dx=-y*y/.324;
      contour(curl,[[dx+.007,y,.038],[dx+.025,y,.023],[dx+.027,y,.002],
        [dx+.018,y,-.018],[dx+.003+i*.003,y,-.025]],r);
      oval(curl,skin,dx+.024,y,.022,r*1.1,r,r*1.14);
    }
    contour(palm,[[.009,-.013,.062],[-.01,.005,.038],[-.022,.024,.021],[-.026,.047,.005]],.0123);
    oval(palm,thumb,-.035,.047,.011,.003,.008,.006,.5);
    // Rotationally symmetric cuffs, stitched bands and gathered fabric,
    // sharing the same forearm mesh on both sides. Local +Y points to elbow.
    const profile=[[.004,.009],[0,.032],[.005,.041],[.012,.042],[.015,.041],[.024,.042],[.028,.044],[.03,.041],[.037,.052],[.051,.055],[.064,.049],[.079,.054],[.105,.056],[.122,.054],[.139,.059],[.25,.065],[.42,.067]];
    const sleeve=own(new T.LatheGeometry(profile.map(([y,r])=>new T.Vector2(r,y)),light?12:22));
    const trim=own(new T.CylinderGeometry(.043,.043,.003,16));
    const up=new T.Vector3(0,1,0),wrist=new T.Vector3();
    const arms=[-1,1].map(s=>{
      const mount=new T.Group(),hand=palm.clone(),coat=new T.Mesh(sleeve,cloth);
      const welt=new T.Mesh(trim,fold);welt.position.y=.014;coat.add(welt);
      mount.name=s<0?'Left steering grip':'Right steering grip';
      mount.add(hand);hand.scale.x=s;column.add(mount);group.add(coat);
      return {s,mount,hand,coat,elbow:new T.Vector3(s*.265,-.37,.069)};
    });
    return steer=>{
      for(const {s,mount,hand,coat,elbow} of arms){
        const {grip,release}=steering(steer,s);
        mount.rotation.z=grip;
        hand.position.set(s*(.162+.012*release),0,.069*release);
        hand.children[0].rotation.y=-release*.58;
        wrist.set(s*.043,-.034,.073).add(hand.position).applyQuaternion(mount.quaternion)
          .applyQuaternion(column.quaternion).add(column.position);
        coat.position.copy(wrist);
        coat.quaternion.setFromUnitVectors(up,wrist.subVectors(elbow,coat.position).normalize());
      }
    };
  }
  function create({THREE:T,own,texture,light}) {
    const group=new T.Group(), pi=Math.PI, tau=pi*2;
    group.name='Cedar River • night drive';
    let seed=1999;
    const rnd=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
    const paint=(color,map)=>own(new T.MeshBasicMaterial({color,map:map||null,toneMapped:false,fog:false}));
    const ink=paint('#07090f'),rubber=paint('#10151d'),trim=paint('#242b36'),edge=paint('#555961'),steel=paint('#90918b'),orange=paint('#fb6735');
    const block=own(new T.BoxGeometry()),sheet=own(new T.PlaneGeometry()),disc=own(new T.CircleGeometry(1,48));
    function piece(parent,geo,mat,x,y,z) {
      const m=new T.Mesh(geo,mat);m.position.set(x,y,z);parent.add(m);return m;
    }
    function node(parent,x,y,z) {
      const n=new T.Group();n.position.set(x,y,z);parent.add(n);return n;
    }
    function box(parent,mat,x,y,z,w,h,d) {
      const b=piece(parent,block,mat,x,y,z);b.scale.set(w,h,d);return b;
    }
    function face(parent,mat,x,y,z,w,h) {
      const b=piece(parent,sheet,mat,x,y,z);b.scale.set(w,h,1);return b;
    }
    function button(parent,mat,x,y,z,r) {
      const b=piece(parent,disc,mat,x,y,z);b.scale.setScalar(r);return b;
    }
    function beam(parent,mat,a,b,w,d=w) {
      const v=new T.Vector3(...a),dir=new T.Vector3(...b).sub(v);
      v.addScaledVector(dir,.5);
      const m=box(parent,mat,v.x,v.y,v.z,w,dir.length(),d);
      m.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),dir.normalize());return m;
    }
    function gradient(c,w,h,...colors) {
      const g=c.createLinearGradient(0,0,0,h);
      colors.forEach((v,i)=>g.addColorStop(i/(colors.length-1),v));
      c.fillStyle=g;c.fillRect(0,0,w,h);
    }
    function grain(c,w,h,n) {
      for(let j=0;j<n;j++) {
        c.fillStyle=rnd()<.52?'#0003':'#d6e6ff06';c.fillRect(rnd()*w,rnd()*h,1+rnd()*1.3,1.5);
      }
    }
    function text(c,s,x,y,h,col,width,family='Arial') {
      c.font='bold '+h+'px '+family;c.textAlign='center';c.textBaseline='middle';
      c.fillStyle=col;c.fillText(s,x,y,width);
    }
    const vinyl=paint('#fff',texture(1024,256,(c,w,h)=>{
      gradient(c,w,h,'#525661','#282b36','#181b24','#0c0e16','#08090f');
      grain(c,w,h,37000);
      c.fillStyle='#31313a';c.fillRect(0,19,w,6);
      for(let i=0;i<w;i+=13){c.fillStyle='#8e837782';c.fillRect(i,20,8,2);}
    }));
    const wood=paint('#fff',texture(1024,64,(c,w,h)=>{
      gradient(c,w,h,'#6e5041','#37232a','#422b23','#130e18');
      for(let j=0;j<370;j++){
        c.strokeStyle=rnd()>.48?'#f4904020':'#0003';c.lineWidth=rnd()*1.6;
        const y=rnd()*h;c.beginPath();c.moveTo(0,y);c.bezierCurveTo(260,y-15*rnd(),720,y+rnd()*25,w,y-6);c.stroke();
      }
    }));
    // Padded sill, rake of the pillars and the door-side window channel.
    box(group,vinyl,.26,-.33,-.663,1.62,.313,.414);
    box(group,wood,.26,-.284,-.455,1.62,.048,.005);
    box(group,trim,.26,-.259,-.452,1.62,.002,.004);
    box(group,ink,.26,-.18,-.835,1.57,.025,.075);
    box(group,ink,.2,.365,-.44,1.5,.15,.26);
    box(group,vinyl,.2,.301,-.479,1.54,.044,.114);
    box(group,trim,.2,.282,-.535,1.54,.004,.007);
    for(const [lo,hi] of [[-.51,-.37],[1.05,.79]]) {
      beam(group,rubber,[lo,-.18,-.86],[hi,.32,-.46],.073,.079);
      beam(group,vinyl,[lo,-.18,-.83],[hi,.32,-.43],.052,.056);
      beam(group,trim,[lo+.028,-.18,-.846],[hi+.028,.32,-.455],.008);
    }
    box(group,vinyl,-.506,-.338,-.38,.077,.304,.93);
    box(group,trim,-.469,-.194,-.38,.013,.01,.93);
    // Raised binnacle, vents and recessed gauges.
    const dash=node(group,0,-.193,-.459);
    dash.rotation.x=-.14;
    box(dash,ink,0,0,.002,.374,.151,.052);
    box(dash,vinyl,0,.078,-.065,.36,.018,.204);
    for(const s of [-1,1])beam(dash,vinyl,[s*.178,.078,.02],[s*.214,-.084,.02],.021,.045);
    const pale='#d2efd4',red='#ff6d42';
    function gauge(x,y,r,max,steps,label,needle) {
      const base=node(dash,x,y,.029);
      const mat=paint('#fff',texture(384,384,c=>{
        gradient(c,384,384,'#090e11','#111720','#112024');
        c.save();c.translate(192,192);
        c.lineWidth=5;c.strokeStyle='#35444a';c.beginPath();c.arc(0,0,187,0,tau);c.stroke();
        const mini=!label;
        for(let j=0;j<=steps*5;j++) {
          const a=-2.23+4.46*j/(steps*5),major=j%5===0;
          const color=j>=steps*5*.81&&max!==120?red:pale;
          c.save();c.rotate(a);c.fillStyle=color;c.fillRect(-2,-177,major?5:2,major?23:10);c.restore();
          if(major&&!mini)text(c,''+(max*j/(steps*5)),128*Math.sin(a),-128*Math.cos(a),27,color,60);
        }
        text(c,label||needle,0,mini?87:-60,mini?54:20,pale,130);
        if(max===120) {
          c.fillStyle='#030507';c.fillRect(-81,65,162,36);
          text(c,'184 091',0,84,32,'#ece4cd',149,'monospace');
        }else if(!mini)text(c,'×1000',0,86,21,pale,100);
        c.restore();
      }));
      button(base,edge,0,0,0,r+.002);
      button(base,mat,0,0,.0006,r);
      const hand=node(base,0,0,.002);
      box(hand,orange,0,r*.32,0,.0025,r*1.045,.001);
      button(base,trim,0,0,.003,.006);
      button(base,ink,0,0,.0036,.0045);
      return value=>{hand.rotation.z=2.23-4.46*Math.min(1,Math.max(0,value/max));};
    }
    const rpm=gauge(-.059,0,.054,7,7,'RPM'),mph=gauge(.059,0,.054,120,6,'MPH');
    gauge(-.142,0,.022,1,4,null,'°C')(.44);
    gauge(.142,0,.022,1,4,null,'FUEL')(.72);
    const grille=paint('#fff',texture(512,160,(c,w,h)=>{
      c.fillStyle='#040509';c.fillRect(0,0,w,h);
      for(let x=0;x<w;x+=33){c.fillStyle='#131922';c.fillRect(x,0,6,h);}
      for(let y=6;y<h;y+=21){c.fillStyle='#272e35';c.fillRect(0,y,w,7);c.fillStyle='#56585f';c.fillRect(0,y,w,2);}
      c.fillStyle='#373941';c.fillRect(214,64,82,28);c.fillStyle='#968c7c';c.fillRect(224,72,61,4);
    }));
    for(const x of [-.308,.566,.76]) {
      box(group,ink,x,-.216,-.448,.176,.069,.019);
      face(group,grille,x,-.216,-.437,.163,.056);
    }
    // Cassette slot above a split vacuum-fluorescent display.
    const deck=node(group,.329,-.222,-.442);
    deck.rotation.x=-.11;
    box(deck,rubber,0,0,0,.235,.104,.042);
    box(deck,edge,0,.052,.009,.237,.002,.029);
    const stereo=paint('#fff',texture(840,320,(c,w,h)=>{
      gradient(c,w,h,'#2b3039','#111420','#07090e');grain(c,w,h,7600);
      c.fillStyle='#05060a';c.fillRect(153,34,510,49);
      c.fillStyle='#303239';c.fillRect(163,43,492,26);
      text(c,'AUTO REVERSE    ◀  ▶    DOLBY B',402,58,18,'#c8c6b4',454);
      c.fillStyle='#03080a';c.fillRect(153,97,530,130);
      const green='#9effa6';c.shadowBlur=10;c.shadowColor='#65ff8a';
      text(c,'11:58',518,160,92,green,302,'monospace');
      text(c,'FM  1',245,138,31,green,120,'monospace');
      text(c,'STEREO',246,186,25,green,132,'monospace');
      c.shadowBlur=0;
      text(c,'VOL',75,65,21,pale,107);text(c,'TUNE',755,65,21,pale,107);
      text(c,'PUSH',75,259,16,pale,107);text(c,'SEEK',755,259,16,pale,107);
      for(let i=0;i<6;i++){
        c.fillStyle='#23262c';c.fillRect(156+i*88,246,81,52);c.fillStyle='#454651';c.fillRect(156+i*88,246,81,4);
        text(c,''+(i+1),197+i*88,272,26,pale,40);
      }
    }));
    face(deck,stereo,0,0,.0214,.231,.099);
    for(const x of [-.094,.094]){
      button(deck,ink,x,0,.022,.022);
      button(deck,edge,x,0,.026,.019);
      button(deck,trim,x,0,.027,.017);
      box(deck,steel,x,.011,.0275,.002,.009,.001);
    }
    box(deck,ink,0,.04,.022,.134,.002,.004);
    // Stitched leather and a rotating horn pad, tilted independently of the dash.
    const column=node(group,-.005,-.248,-.361);
    column.rotation.x=-.305;
    const rim=wheel({THREE:T,own,light,texture});column.add(rim);
    const hands=grips(T,own,group,column,light,texture);
    for(const s of [-1,1]) {
      beam(column,ink,[s*.062,-.012,-.053],[s*.196,.034,-.068],.013);
      beam(column,rubber,[s*.15,.018,-.063],[s*.212,.041,-.072],.026);
    }
    // Night mirror. Defroster wires, distant sodium lamps, two silhouettes.
    const mirror=node(group,.174,.216,-.502);
    mirror.rotation.y=-.16;
    box(mirror,rubber,0,0,0,.26,.081,.021);
    box(mirror,trim,0,-.043,0,.034,.011,.018);
    beam(mirror,ink,[0,0,-.015],[0,.106,-.107],.016);
    const rear=texture(768,192,(c,w,h)=>{
      gradient(c,w,h,'#191d2b','#545666','#131321','#37394a');
      c.fillStyle='#0b0c12';c.fillRect(0,0,w,17);
    });
    const layers=[0,1].map(near=>texture(768,192,(c,w,h)=>{
      for(let j=0;j<28;j++){
        const x=rnd()*w,y=78+rnd()*25,r=near?9+rnd()*13:3+rnd()*5;
        if((j%3===0)!==Boolean(near))continue;
        const g=c.createRadialGradient(x,y,0,x,y,r);
        g.addColorStop(0,j%3?'#ffbd67d1':'#c4e6ffb9');g.addColorStop(1,'#ffe9db00');
        c.fillStyle=g;c.fillRect(x-r,y-r,r*2,r*2);
      }
    }));
    for(const layer of layers)layer.wrapS=T.RepeatWrapping;
    const demister=texture(768,192,(c,w,h)=>{
      c.fillStyle='#131621a0';for(let i=30;i<179;i+=22)c.fillRect(0,i,w,2);
      c.fillStyle='#0d0f17';c.fillRect(0,162,w,31);
      for(const x of [56,518]){c.beginPath();c.roundRect(x,99,194,88,23);c.fill();}
      grain(c,w,h,4600);
    });
    face(mirror,paint('#fff',rear),0,0,.0108,.248,.069);
    for(const [i,tex] of [...layers,demister].entries()){
      const mat=paint('#fff',tex);mat.depthWrite=false;mat.transparent=true;
      face(mirror,mat,0,0,.011+i*.0001,.247,.0688).renderOrder=7+i;
    }
    // Rain beads share the angled glass plane with the two articulated blades.
    const glass=node(group,0,-.165,-.846);
    glass.rotation.x=.54;
    const rw=1.66,rh=.644;
    const drops=texture(1536,576,(c,w,h)=>{
      for(let j=0;j<2200;j++) {
        const x=rnd()*w,y=rnd()*h,r=.64+Math.pow(rnd(),5)*4.5;
        c.save();c.translate(x,y);c.scale(r,r*(1+rnd()*.6));
        c.beginPath();c.arc(0,0,1,0,tau);c.fillStyle='#18253662';c.fill();
        c.strokeStyle='#e4f9ffae';c.lineWidth=.36;c.beginPath();c.arc(0,0,.81,.24,2.12);c.stroke();
        c.fillStyle='#fff9';c.fillRect(-.44,-.54,.48,.38);c.restore();
      }
    });
    const glassMat=own(new T.ShaderMaterial({
      transparent:true,depthWrite:false,uniforms:{beads:{value:drops},sweep:{value:0},time:{value:0},rainfall:{value:0}},
      vertexShader:'varying vec2 v;void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader:`
      varying vec2 v; uniform sampler2D beads;uniform float sweep,time,rainfall;
      float wiped(vec2 d) {
        float r=length(d),a=atan(d.y,-d.x);
        float mask=smoothstep(.136,.144,r)*(1.-smoothstep(.53,.538,r))*smoothstep(.068,.083,a)*(1.-smoothstep(1.15,1.18,a));
        float phase=acos(clamp(1.-2.*(a-.08)/1.08,-1.,1.));
        float age=min(mod(sweep-phase,6.283185),mod(sweep+phase,6.283185));
        return mask*(1.-smoothstep(.16,4.75,age));
      }
      void main(){
        vec2 p=v*vec2(1.66,.644)-vec2(.52,0.);
        float clear=max(wiped(p-vec2(.242,0.)),wiped(p-vec2(.918,0.)));
        vec4 rain=texture2D(beads,v);
        vec4 fine=texture2D(beads,fract(v*1.83+vec2(.38,time*.011)));
        float haze=.037+.14*smoothstep(.36,.55,abs(v.y-.5));
        float amount=rainfall*(rain.a*.71+fine.a*.33)*(1.-.96*clear);
        gl_FragColor=vec4(mix(vec3(.085,.137,.19),mix(rain.rgb,fine.rgb,fine.a),amount/(haze+amount)),haze+amount);
        #include <colorspace_fragment>
      }`
    }));
    face(glass,glassMat,.31,rh*.5,-.004,rw,rh);
    const wipers=[.242,.918].map(x=>{
      const p=node(glass,x,0,0);
      beam(p,ink,[0,0,0],[-.34,.009,.008],.008,.009);
      box(p,ink,-.337,0,.003,.394,.009,.009);
      box(p,trim,-.337,.004,.01,.393,.002,.004);
      for(const s of [-1,1])beam(p,rubber,[-.355,.008,.011],[-.355+s*.154,0,.005],.007);
      box(p,ink,-.355,.006,.012,.047,.014,.01);
      return p;
    });
    let lastTick=0,stroke=0,pause=0;
    function update(seconds,speed=0,steer=0,pose,wet=1,engine=.84) {
      if(pose){
        for(const [i,layer] of layers.entries()){
          const d=Math.hypot(pose.x-1,pose.z-13);
          const k=i?1:.24;
          layer.repeat.x=1+k*.44/(1+d*.038);
          layer.offset.x=(1-layer.repeat.x)*.5+k*(pose.x*.008+pose.z*.003+Math.sin(pose.yaw)*.27);
          layer.offset.y=.014*k*Math.sin(pose.x*.32);
        }
      }
      const velocity=Math.abs(speed),motion=Math.min(1,velocity*.15);
      rim.rotation.z=steering(steer).angle;hands(steer);
      mph(velocity*2.237);rpm(engine+.026*Math.sin(seconds*8.1));
      if(seconds<lastTick){stroke=0;pause=0;}
      const delta=Math.min(.15,Math.max(0,seconds-lastTick));lastTick=seconds;
      glassMat.uniforms.rainfall.value=ease((wet-.38)/.42);
      if(pause>0)pause-=delta;
      else if(wet>.38||stroke>0){
        stroke+=delta/(1.49-.46*wet);
        if(stroke>=1){stroke=0;pause=.18+3.35*(1-wet)**2;}
      }
      const phase=stroke*Math.PI*2;
      for(const p of wipers)p.rotation.z=-(.08+.54*(1-Math.cos(phase)));
      glassMat.uniforms.sweep.value=phase;glassMat.uniforms.time.value=seconds;
      group.position.y=motion*(.0012*Math.sin(9.1*seconds)+.0006*Math.sin(21.4*seconds));
    }
    update(0);
    return {group,update};
  }
  window.GosterCabin={create,wheel,steering};
})();
