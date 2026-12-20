/* Driver's eye. Dimensions in metres, +Y up and the road down -Z.
   All moving parts share the cutscene clock, including the swept rain. */
(() => {
  'use strict';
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
    const column=node(group,-.005,-.228,-.355);
    column.rotation.x=-.33;
    const wheel=node(column,0,0,0);
    const leather=paint('#fff',texture(1024,128,(c,w,h)=>{
      gradient(c,w,h,'#292a31','#3c3d48','#1f2129','#090b11','#030609','#10131a','#292a31');grain(c,w,h,23000);
      for(let i=0;i<w;i+=10) {
        c.strokeStyle='#896f58';c.lineWidth=1.6;c.beginPath();c.moveTo(i,37);c.lineTo(i+7,30);c.stroke();
      }
      c.fillStyle='#07080a';for(const x of [71,452])c.fillRect(x,0,3,h);
    }));
    piece(wheel,own(new T.TorusGeometry(.156,.0165,light?12:22,96)),leather,0,0,0);
    for(const s of [-1,1]) {
      beam(wheel,rubber,[s*.055,0,-.018],[s*.155,.021,0],.045,.029);
      beam(wheel,trim,[s*.055,.02,-.007],[s*.15,.035,.007],.006,.014);
      beam(column,ink,[s*.062,-.012,-.053],[s*.196,.034,-.068],.013);
      beam(column,rubber,[s*.15,.018,-.063],[s*.212,.041,-.072],.026);
    }
    box(wheel,vinyl,0,0,-.008,.16,.102,.044);
    box(wheel,trim,0,.03,.015,.07,.017,.002);
    face(wheel,paint('#fff',texture(256,64,(c,w,h)=>{
      gradient(c,w,h,'#334356','#101e29');text(c,'V O L V O',128,32,38,'#c6c7be',222,'Georgia');
    })),0,.03,.0165,.067,.014);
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
      transparent:true,depthWrite:false,uniforms:{beads:{value:drops},sweep:{value:0},time:{value:0}},
      vertexShader:'varying vec2 v;void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader:`
      varying vec2 v; uniform sampler2D beads;uniform float sweep,time;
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
        float amount=(rain.a*.71+fine.a*.33)*(1.-.96*clear);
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
      wheel.rotation.z=steer*12.6+Math.sin(seconds*2.7)*motion*.012;
      mph(velocity*2.237);rpm(engine+.026*Math.sin(seconds*8.1));
      if(seconds<lastTick){stroke=0;pause=0;}
      const delta=Math.min(.15,Math.max(0,seconds-lastTick));lastTick=seconds;
      if(pause>0)pause-=delta;
      else if(wet>.08||stroke>0){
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
  window.GosterCabin={create};
})();
