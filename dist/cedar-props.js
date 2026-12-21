/* Detail pass for the phone opposite the store and the three news boxes.
   Two static batches, one shared texture. Local +Z points at the reader. */
(() => {
  'use strict';

  const atlasW = 2048, atlasH = 1536;
  const racks = ['#225380', '#ac3023', '#cc8f18'];
  const papers = ['THE SEATTLE TIMES', 'AUTO TRADER', 'SEATTLE WEEKLY'];
  const phone = [0,694,680,838], panel = [692,694,500,838], sign = [1200,694,838,222];
  const flyer = [1524,0,508,680], directory = [1490,930,546,480], coins = [1200,1266,272,190];
  const paper = i => [508*i,0,500,680], key = i => [1200+i%3*90,930+Math.floor(i/3)*82,80,78];
  const shade = '#171b20', cream = '#eee6c9';

  function print(c,warned=false,frontOnly=false) {
    // Every mark stays in place when the scene is reopened.
    let seed = 911;
    const rng = () => ((seed = Math.imul(1664525,seed) + 1013904223 >>> 0) / 4294967296);
    function rect(x,y,w,h,ink) { c.fillStyle=ink; c.fillRect(x,y,w,h); }
    function plate([x,y,w,h],fill,draw) {
      c.save(); c.translate(x,y); c.beginPath(); c.rect(0,0,w,h); c.clip();
      rect(0,0,w,h,fill); draw(w,h); c.restore();
    }
    function grad(x,y,w,h,colors,vertical=false) {
      const g=c.createLinearGradient(x,y,x+(vertical?0:w),y+(vertical?h:0));
      colors.forEach((v,i)=>g.addColorStop(i/(colors.length-1),v));
      rect(x,y,w,h,g);
    }
    function type(text,x,y,size,width,ink=shade,font='Arial',weight='900') {
      c.font=weight+' '+size+'px '+font; c.textAlign='center'; c.textBaseline='middle';
      c.fillStyle=ink; c.fillText(text,x,y,width);
    }
    function circle(x,y,r,ink) { c.beginPath(); c.arc(x,y,r,0,Math.PI*2); c.fillStyle=ink; c.fill(); }
    function bolt(x,y) {
      circle(x,y+2,8,'#373739'); circle(x,y,7,'#bec3bc');
      rect(x-5,y-1,10,2,shade); rect(x-1,y-5,2,10,shade);
    }
    function wear(w,h,n) {
      for(let i=0;i<n;i++) {
        const x=rng()*w, y=rng()*h;
        rect(x,y,rng()*4+1,rng()*2+.7,rng()<.5?'#eee5cc42':'#291b1663');
        if(i%16===0) rect(x,y,1+rng()*3,rng()*60,'#281d190e');
        if(i%8===0) {
          const edge=rng()<.5?0:w-7;
          rect(edge,y,rng()*8,rng()*11,'#401e1375'); rect(edge,y,rng()*6,2,'#e4e0dca0');
        }
      }
      grad(0,0,w,h,['#15111452','#0000','#fff1','#0000','#371c0866'],true);
    }
    function coupe(x,y,s,body) {
      c.save(); c.translate(x,y); c.scale(s,s);
      rect(-174,29,348,7,'#201e1e55');
      c.fillStyle=body; c.beginPath(); c.moveTo(-164,15); c.lineTo(-153,-18);
      c.bezierCurveTo(-110,-25,-69,-66,-20,-66);
      c.bezierCurveTo(28,-66,35,-46,68,-28);
      c.lineTo(138,-18); c.lineTo(146,-23); c.lineTo(162,9); c.lineTo(155,21); c.lineTo(-152,22); c.fill();
      c.fillStyle='#7a8790'; c.beginPath(); c.moveTo(-93,-29); c.quadraticCurveTo(-12,-90,52,-29); c.fill();
      rect(-26,-59,6,35,body); rect(-159,-16,18,9,'#cc5032'); rect(140,-14,12,8,cream);
      rect(-50,-18,19,4,'#939693');
      for(const a of [-104,99]) {
        circle(a,12,31,'#141419'); circle(a,12,21,'#bac0bd'); circle(a,12,14,'#37373a'); circle(a,12,5,'#a0a49d');
      }
      c.restore();
    }
    for(let i=0;i<(frontOnly?1:3);i++) plate(paper(i),racks[i],(w,h)=>{
      const free=i===2;
      grad(0,0,w,h,['#0004','#fff2','#fff0','#0004']);
      type(papers[i],250,58,free?53:56,456,free?shade:'#fffae8');
      rect(16,110,468,548,'#171a1b'); rect(26,120,448,527,'#716658');
      c.save();if(!i){c.translate(250,140);c.rotate(.026);c.translate(-250,-140);}
      rect(37,128,426,511,free?'#dfc99d':'#e0dcca');
      type(['The Seattle Times','AUTO TRADER','WEEKLY'][i],250,177,free?89:63,399,i===1?'#a62917':shade,i?'Arial':'Georgia');
      rect(48,216,404,3,shade);
      type((warned?'NOVEMBER 1, 1999':'OCTOBER 31, 1999')+'     •     '+['LATE EDITION     •     50¢','PUGET SOUND     •     $1.00','SEATTLE     •     FREE'][i],250,233,17,393);
      rect(48,246,404,2,shade);
      type([warned?'LAST CAR TAKES DETOUR':'Cedar River bridge out','911 • PRIVATE SALE','AFTER MIDNIGHT'][i],250,280,43,399,shade,i?'Arial':'Georgia');
      // A two-colour woodcut of the tree line, or a classified listing.
      grad(51,311,398,164,free?['#e24f21','#efa852']:['#495061','#afb4a9'],true);
      if(i===1) coupe(250,405,1.05,'#aa2e21');
      else {
        circle(314,380,46,'#ede8cb');
        for(let j=0;j<55;j++) {
          const x=56+rng()*384, y=321+rng()*120;
          c.fillStyle=free?'#241f21':'#31383d'; c.beginPath();
          c.moveTo(x,y); c.lineTo(x-10,474); c.lineTo(x+10,474); c.fill();
        }
        if(!free) {
          circle(183,391,71,shade); circle(183,391,65,cream);
          for(let j=0;j<12;j++) circle(183+Math.sin(j*Math.PI/6)*55,391+Math.cos(j*Math.PI/6)*55,3,shade);
          rect(180,342,6,52,shade); rect(155,388,33,6,shade);
        }
      }
      if(warned) type('ALL SAFE    •    B6',250,497,32,397,'#791e17','Georgia');
      else type(['Trooper sees red coupe cross at midnight • B6','One owner. Call after dark. Ask for Gost.','Ten records to play when the rain sets in'][i],250,497,19,397,shade,'Georgia');
      for(let col=0;col<3;col++) for(let row=0;row<15;row++)
        rect(52+col*134,519+row*7,127-rng()*(row===14?96:16),3.7,'#38342fbd');
      c.restore();
      if(!i){
        c.save();c.translate(148,140);c.rotate(-.11);
        rect(-54,-18,114,37,'#bca56b70');rect(-53,14,112,3,'#7256246c');
        for(let j=0;j<31;j++)rect(-46+91*rng(),-15+rng()*29,2,6,'#fff9c82c');
        c.restore();
      }
      grad(27,120,446,527,['#171517aa','#0000','#fff1','#0000','#0b0e1377']);
      c.save(); c.beginPath(); c.rect(27,120,446,527); c.clip();
      c.transform(1,0,-.42,1,0,0); rect(373,120,74,528,'#cedffd28'); rect(456,120,14,528,'#cedffd1d'); c.restore();
      for(const x of [12,488]) for(const y of [17,659]) bolt(x,y);
      wear(w,h,1850);
    });
    if(frontOnly) return;
    const chrome=['#444849','#a9b5b9','#7f898f','#d5d6c9','#798790','#494f54'];
    plate(phone,'#797a73',(w,h)=>{
      grad(0,0,w,h,chrome);
      for(let i=0;i<940;i++) rect(rng()*w,rng()*h,rng()*400,1,rng()<.5?'#ffffff1c':'#2224201c');
      rect(147,175,395,449,'#1417188a');
      for(const x of [28,w-28]) for(const y of [31,260,585,h-30]) bolt(x,y);
      for(let i=0;i<12;i++) rect(28,106+i*6,93,3,'#303537');
      type('P T   3 9 4',78,207,21,100);
      wear(w,h,2750);
    });
    plate(panel,shade,(w,h)=>{
      grad(5,5,w-10,h-10,chrome); rect(17,15,466,100,shade);
      type('LOCAL CALLS    25¢',251,48,47,428,cream);
      type('5¢   10¢   25¢',225,94,24,109,cream);
      rect(249,181,224,71,cream); type('(425) 555-0911',361,216,33,211);
      rect(249,268,224,286,'#393d40');
      rect(181,584,288,121,'#e4e1ce'); rect(181,584,288,42,'#842d22');
      type('EMERGENCY   911',325,606,29,271,cream);
      type('Operator  0   •   Directory  411',325,649,21,266);
      type('NO COIN NEEDED',325,682,19,255);
      type('COIN RETURN',321,739,26,228);
      for(const x of [26,w-26]) for(const y of [140,740,h-20]) bolt(x,y);
      wear(w,h,1550);
    });
    for(let i=0;i<12;i++) plate(key(i),'#45474b',()=>{
      grad(3,3,74,72,['#f0f0e9','#ced4d1','#7c8383'],true);
      type('123456789*0#'[i],40,30,50,65);
      type(['','ABC','DEF','GHI','JKL','MNO','PQRS','TUV','WXYZ','','OPER',''][i],40,62,17,58);
    });
    plate(sign,'#154993',(w,h)=>{
      grad(0,0,w,h,['#102d60','#246ab4','#184c90']);
      type('PHONE',516,118,176,580,'#f1f6ec');
      circle(110,111,90,'#f1f6ec');
      c.save(); c.translate(110,111); c.rotate(-.55);
      rect(-28,-57,26,114,'#174582');
      for(const y of [-49,49]) rect(-25,y-17,57,34,'#174582');
      c.restore(); wear(w,h,400);
    });
    plate(flyer,'#e9d7ae',(w,h)=>{
      type('HAVE YOU',254,96,79,458);
      type('SEEN THIS?',254,180,82,464,'#90321f');
      rect(28,237,452,195,'#a1927e'); coupe(253,352,1.25,'#942d21');
      type('TRE 911',254,493,83,419,shade,'Courier New');
      type('LEAVE WORD AT THE VIDEO STORE',254,559,26,452);
      for(let k=1;k<10;k++) rect(51*k,592,2,88,'#5d5045');
      wear(w,h,1900);
    });
    plate(directory,'#e7b529',(w,h)=>{
      rect(0,0,54,480,'#2b2c28'); type('CEDAR RIVER',300,77,67,462);
      type('YELLOW',300,201,96,457); type('PAGES',300,305,102,454);
      type('1999  /  2000',300,416,54,413); wear(w,h,860);
    });
    plate(coins,'#53595e',(w,h)=>{
      grad(0,0,w,h,chrome); rect(23,19,226,70,shade);
      type('INSERT COIN',136,55,30,207,cream); rect(117,94,38,80,shade);
      for(const x of [25,247]) bolt(x,156);
      wear(w,h,180);
    });
    plate([1200,1460,272,72],shade,()=>type('FREE',136,36,57,227,cream));
    plate([1490,1416,542,116],'#c0c7c8',(w,h)=>{
      grad(0,0,w,h,['#7a7872','#d6d8dd','#bfb9ab']);
      wear(w,h,650);
    });
    rect(2036,1522,12,14,'#fff');
  }

  function build({THREE,scene,own,texture,light}) {
    const map=texture(atlasW,atlasH,c=>print(c));
    const material=own(new THREE.MeshBasicMaterial({map,vertexColors:true,side:THREE.DoubleSide}));
    const pos=[], colors=[], uv=[], idx=[];
    const white=[2042,1529,0,0];
    const color=new THREE.Color();
    function vertex(p,x,y,tint) {
      pos.push(...p); uv.push(x/atlasW,1-y/atlasH); colors.push(color.r*tint,color.g*tint,color.b*tint);
    }
    function quad(points,[x,y,w,h]=white,ink='#fff',tint=1) {
      const i=pos.length/3;
      color.set(ink);
      vertex(points[0],x,y+h,tint); vertex(points[1],x+w,y+h,tint);
      vertex(points[2],x+w,y,tint); vertex(points[3],x,y,tint);
      idx.push(i,i+1,i+2,i,i+2,i+3);
    }
    function front(x,y,z,w,h,pic,ink='#d1d7dc') {
      const a=x-w/2,b=x+w/2,l=y-h/2,u=y+h/2;
      quad([[a,l,z],[b,l,z],[b,u,z],[a,u,z]],pic,ink);
    }
    function box(x,y,z,w,h,d,ink,pic) {
      const a=x-w/2,b=x+w/2,l=y-h/2,u=y+h/2,f=z+d/2,r=z-d/2;
      front(x,y,f,w,h,pic,pic?'#e2e4e4':ink);
      quad([[a,l,r],[b,l,r],[b,u,r],[a,u,r]],white,ink,.38);
      quad([[a,u,f],[b,u,f],[b,u,r],[a,u,r]],white,ink,1.36);
      quad([[a,l,f],[b,l,f],[b,l,r],[a,l,r]],white,ink,.25);
      for(const X of [a,b]) quad([[X,l,r],[X,l,f],[X,u,f],[X,u,r]],white,ink,X===a?.71:.5);
    }
    function flush(name,x,z,angle) {
      const geometry=own(new THREE.BufferGeometry());
      for(const [key,values,n] of [['position',pos,3],['uv',uv,2],['color',colors,3]]) {
        geometry.setAttribute(key,new THREE.Float32BufferAttribute(values,n));
        values.length=0;
      }
      geometry.setIndex(idx.slice()); idx.length=0;
      const mesh=new THREE.Mesh(geometry,material);
      mesh.name=name; mesh.rotation.y=angle; mesh.position.set(x,0,z); scene.add(mesh);return mesh;
    }

    // Handset, cradle and coin chute project from the original chrome cabinet.
    front(0,1.415,.223,.496,.928,phone);
    front(0,1.46,.302,.28,.46,panel);
    front(0,1.96,.517,.506,.144,sign,'#fff');
    // Preserve the line indicator driven by cedar-river.js, with a metal lip.
    for(const s of [-1,1]) {
      box(.038,1.636+s*.009,.321,.039,.006,.007,'#747975');
      box(.038+s*.016,1.636,.321,.006,.019,.007,'#444a48');
    }
    box(-.002,1.605,.312,.056,.044,.019,'#82878b',coins);
    box(-.002,1.595,.324,.006,.017,.006,'#101319');
    box(.046,1.251,.315,.093,.038,.025,'#53595e');
    box(.046,1.251,.329,.081,.026,.004,'#101317');
    box(.046,1.262,.334,.086,.004,.015,'#9da3a2');
    for(let i=0;i<12;i++) {
      const x=.035+(i%3)*.036,y=1.54-Math.floor(i/3)*.036;
      box(x,y,.313,.028,.028,.011,'#767981',key(i));
    }
    box(-.08,1.562,.326,.111,.015,.046,'#798282');
    for(const sign of [-1,1]) box(-.08+sign*.048,1.572,.356,.014,.036,.033,'#919a9f');
    flush('Cedar River • payphone cabinet',-3.3,27.4,Math.PI);
    box(-.08,1.49,.338,.041,.194,.034,'#191c21');
    // Radiused rubber shells around both of the blockout earpieces.
    const tau=2*Math.PI;
    function shell(x,y,rings,n) {
      for(let i=0;i<n;i++) {
        const a=tau*i/n,b=tau*(i+1)/n;
        const point=([r,z],t)=>[x+Math.cos(t)*r,y+Math.sin(t)*r,z];
        for(let j=1;j<rings.length;j++) {
          const p=rings[j-1],q=rings[j];
          quad([point(p,a),point(p,b),point(q,b),point(q,a)],white,q[2],.72+Math.sin(a)*.44);
        }
      }
    }
    for(const y of [1.39,1.6]) {
      shell(-.08,y,[[.03,.304],[.05,.326,'#263038'],[.05,.363,'#141a20'],[.046,.372,'#4b5255'],
        [.044,.375,'#16191f'],[.038,.383,'#353c42'],[0,.383,'#191e24']],light?12:18);
      for(let k=0;k<7;k++) {
        const a=k*tau/6,r=k===6?0:.017;
        front(-.08+Math.cos(a)*r,y+Math.sin(a)*r,.384,.006,.006,white,'#090d10');
      }
    }
    for(let i=0;i<8;i++) {
      const point=(k,y)=>[-.08+.031*Math.cos(Math.PI*k/8),y,.337+.028*Math.sin(Math.PI*k/8)];
      quad([point(i,1.42),point(i+1,1.42),point(i+1,1.57),point(i,1.57)],white,'#363e45',.28+.74*Math.pow(Math.sin(i*.48),6));
    }

    box(-.08,1.343,.36,.021,.026,.026,'#34373b');
    const receiver=flush('Cedar River • handset',-3.3,27.4,Math.PI);
    receiver.geometry.translate(.08,-1.343,-.36);
    // An actual helical cord winds around the hanging cable path. Keep its
    // lowest turn forward of the book ledge. Bake the tube into this batch.
    const v=(...p)=>new THREE.Vector3(...p);
    const path=new THREE.CatmullRomCurve3([v(-.08,1.35,.36),v(-.075,1.24,.412),
      v(-.107,.97,.447),v(-.158,.919,.432),v(-.198,.967,.399),v(-.195,1.212,.318),v(-.17,1.296,.227)]);
    const turns=26, steps=turns*(light?6:9), points=[];
    for(let i=0;i<=steps;i++) {
      const t=i/steps, a=tau*turns*t, r=.011*Math.min(1,12*t,12*(1-t));
      const normal=path.getTangentAt(t).cross(v(0,0,1)).normalize();
      const center=path.getPointAt(t).addScaledVector(normal,r*Math.cos(a));
      center.z+=r*Math.sin(a); points.push(center);
    }
    const tube=new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points),steps,.0038,light?3:5,false);
    const base=pos.length/3,attr=tube.attributes;
    color.set('#4c5051');
    for(let i=0;i<attr.position.count;i++) {
      const p=v().fromBufferAttribute(attr.position,i);
      vertex(p.toArray(),2042,1529,.54+.42*attr.normal.getY(i));
    }
    for(const j of tube.index.array) idx.push(base+j);
    tube.dispose();
    box(-.17,1.296,.237,.032,.034,.026,'#4b5050');
    const coil=flush('Cedar River • cable',-3.3,27.4,Math.PI);
    const wire=coil.geometry.attributes.position,rest=wire.array.slice();
    let phoneAt=-100,spreadAt=-100,raised=-1;
    let previousSwing=0;
    function lift(k,swing=0){
      if(k===raised&&swing===previousSwing)return;
      previousSwing=swing;
      raised=k;
      const dx=-.081*k,dy=.117*k,dz=.288*k;
      receiver.position.set(-3.22-dx,1.343+dy,27.04-dz);
      receiver.rotation.set(-.17*k,Math.PI-.47*k,-.29*k,'YXZ');
      // The first ring follows the plug, the last stays at the cabinet.
      const plug=v(0,.007,0).applyQuaternion(receiver.quaternion);
      for(let i=0;i<attr.position.count;i++){
        const t=Math.floor(i/((light?3:5)+1))/steps;
        const weight=1-t,belly=4*weight*t;
        wire.setXYZ(i+base,rest[3*(i+base)]+(dx-plug.x)*weight+swing*belly,
          rest[3*(i+base)+1]+(dy+plug.y-.007)*weight+.094*k*belly,
          rest[3*(i+base)+2]+(dz-plug.z)*weight+(.023*k-.24*swing)*belly);
      }
      wire.needsUpdate=true;
    }
    lift(0);

    // Dog-eared notice. The free lower edge and tape stand clear of the steel.
    quad([[.124,1.719,.229],[.243,1.712,.229],[.236,1.862,.229],[.117,1.869,.229]],[1524,0,508,556],'#ebe0c6');
    quad([[.131,1.687,.246],[.244,1.688,.265],[.243,1.712,.229],[.124,1.719,.229]],[1524,556,508,124],'#b8ae97');
    front(.173,1.862,.231,.057,.016,white,'#a9a184');
    box(.054,1.115,.321,.238,.05,.187,'#b99e60');
    for(let i=0;i<8;i++) front(.063,1.095+.0058*i,.415,.215,.003,white,'#d6c897');
    quad([[-.065,1.141,.415],[.173,1.141,.415],[.173,1.141,.227],[-.065,1.141,.227]],directory,'#eee0c7');
    front(.054,1.138,.416,.238,.006,white,'#d7a72e');
    flush('Cedar River • public telephone',-3.3,27.4,Math.PI);

    for(let i=0;i<3;i++) {
      const x=(i-1)*.56;
      front(x,.81,.21,.408,.529,paper(i),'#c7c6bd');
      // The backs can be seen through the store window.
      quad([[x+.204,.546,-.21],[x-.204,.546,-.21],[x-.204,1.074,-.21],[x+.204,1.074,-.21]],paper(i),'#b2b5b5');
      for(const s of [-1,1]) {
        box(x+s*.211,.81,.209,.012,.548,.028,racks[i]);
        box(x, .81+s*.27,.21,.432,.012,.031,racks[i]);
        box(x+s*.169,.62,.235,.019,.032,.054,'#6b6b64');
        box(x+s*.16,.565,.224,.061,.014,.026,'#898881');
      }
      box(x,.62,.263,.357,.021,.018,'#989a90');
      box(x,.62,.274,.206,.026,.024,'#313639');
      for(let j=0;j<2;j++) {
        box(x+.182,.68+j*.148,.219,.026,.07,.029,'#a4a09c');
        box(x+.182,.68+j*.148,.236,.022,.004,.009,'#49403b');
      }
      if(i===2) box(x,1.16,.109,.126,.052,.023,'#9d9d91',[1200,1460,272,72]);
      else {
        box(x,1.16,.109,.126,.093,.023,'#9d9d91',coins);
        box(x,1.143,.125,.013,.039,.01,'#171a1a');
      }
      box(x,1.102,.007,.469,.014,.426,racks[i]);
      box(x,1.109,.008,.46,.005,.406,'#686b69');
      box(x,1.112,.008,.445,.004,.392,racks[i]);
      quad([[x-.222,1.115,.204],[x+.222,1.115,.204],[x+.222,1.115,-.188],[x-.222,1.115,-.188]],[1490,1416,542,116],racks[i]);
      for(const s of [-1,1]) {
        const a=x+s*.232;
        quad([[a,.496,.197*s],[a,.496,-.197*s],[a,1.1,-.197*s],[a,1.1,.197*s]],[1490,1416,542,116],racks[i],.69);
        const b=x+s*.233;
        quad([[b,.766,.191*s],[b,.766,-.191*s],[b,.859,-.191*s],[b,.859,.191*s]],[i*508,0,500,104],'#b3b2b0');
      }
    }
    box(-.56,1.085,.224,.345,.023,.009,'#282426');
    box(-.56,1.104,.231,.363,.012,.026,'#8f8779');
    flush('Cedar River • late editions',-6.14,9.2,0);

    const spread=new THREE.Group();scene.add(spread);
    spread.position.set(-6.695,1.115,9.508);
    const pages=[];
    for(const half of [0,1]){
      const art=texture(512,624,(c,w,h)=>{
        c.fillStyle='#dfd7c4';c.fillRect(0,0,w,h);
        c.fillStyle='#252427';c.font='bold 27px Georgia';
        c.fillText(half?'B7     •    LOCAL':'B5     •    LOCAL',31,45);
        c.fillRect(30,62,450,4);
        c.font='bold 45px Georgia';c.fillText(half?'A light on Route 9':'The missing mile',28,124,450);
        c.font='italic 23px Georgia';c.fillText(half?'From B6   /   just past the bridge':'Continued on B6',33,167,445);
        const copy=half?[
          'The patrolman saw the red car first. Its lights came up the grade, then stopped at the rail. He was close enough to read the plate.',
          '“I went to wave him back,” said Deputy Hunt. “That is when I saw the lights on the other bank. Same car. Same plate.”',
          'The county left the barricade in place. Both calls came in at 11:58.']:
          ['CEDAR RIVER, Oct. 31 — For the second time in a week the county has sent a survey crew to the old bridge on Route 9.',
          'Road crews say there are 27 miles from the fuel stop to the bridge. Three drivers made the trip on Saturday. All three came back a mile short.',
          'A ticket clerk at the ferry kept the first receipt. “He asked for a return. Then he asked if it had to be today.”'];
        c.font='19px Georgia';c.fillStyle='#332f29';
        let y=198,col=0;
        function write(line){
          if(y>594){col++;y=198;}
          if(col<2)c.fillText(line,31+col*232,y,215);
          y+=21;
        }
        for(const paragraph of copy){
          let line='';
          for(const word of paragraph.split(' ')){
            if(c.measureText(line+' '+word).width>210&&line){write(line);line='';}
            line+=(line?' ':'')+word;
          }
          write(line);y+=8;
          if(half&&!col)y=602;
        }
        const grad=c.createLinearGradient(0,0,w,0);
        grad.addColorStop(half?0:1,'#483e2a99');grad.addColorStop(half?.11:.89,'#49371800');c.fillStyle=grad;c.fillRect(0,0,w,h);
      });
      const page=new THREE.Mesh(own(new THREE.PlaneGeometry(.277,.327).translate(half?.1385:-.1385,.1635,0)),own(new THREE.MeshBasicMaterial({map:art,side:THREE.DoubleSide,color:'#d7ccb2'})));
      spread.add(page);pages.push(page);
    }
    spread.visible=false;
    // Two takeaways left on the cedar slats. The sleeves face the car park.
    const cups=new THREE.Group();
    cups.name='Cedar River • coffee for two';
    cups.visible=false;
    scene.add(cups);
    const sides=light?18:32;
    const paperCup=own(new THREE.CylinderGeometry(.046,.031,.132,sides));
    const lid=own(new THREE.CylinderGeometry(.043,.048,.009,sides));
    const lip=own(new THREE.TorusGeometry(.046,.0028,6,sides));
    const opening=own(new THREE.CircleGeometry(.004,12));
    const dark=own(new THREE.MeshBasicMaterial({color:'#17151c'}));
    const cap=own(new THREE.MeshStandardMaterial({color:'#f1e3bf',roughness:.42,emissive:'#9b866a'}));
    const rim=own(new THREE.MeshStandardMaterial({color:'#cfb78d',emissive:'#65503a'}));
    const steam=own(new THREE.PlaneGeometry(.078,.113));
    const mist=own(new THREE.MeshBasicMaterial({transparent:true,depthWrite:false,side:THREE.DoubleSide,
      map:texture(96,144,c=>{
        const g=c.createLinearGradient(0,0,0,144);
        g.addColorStop(0,'#fff0');g.addColorStop(.72,'#fff6');g.addColorStop(1,'#fff0');
        c.strokeStyle=g;c.filter='blur(4px)';
        for(let k=0;k<3;k++) {
          c.lineWidth=6-k;c.beginPath();c.moveTo(39+k*8,144);
          c.bezierCurveTo(85+k*8,66+k*14,-32+k*20,56,42+k*22,0);c.stroke();
        }
      })}));
    for(const i of [0,1]) {
      const sleeve=texture(512,256,c=>{
        c.fillStyle='#ffefca';c.fillRect(0,0,512,256);
        c.fillStyle='#19534e';c.fillRect(0,13,512,9);c.fillRect(0,231,512,6);
        c.fillStyle='#54361c';c.fillRect(0,73,512,125);
        c.fillStyle='#dba166';c.fillRect(0,73,512,119);
        c.fillStyle='#42241522';
        for(let x=0;x<512;x+=4)c.fillRect(x,73,1,119);
        c.fillStyle='#152329';c.textAlign='center';c.textBaseline='middle';
        c.font='bold 17px Georgia';c.fillText('CEDAR   •   COFFEE',256,48,166);
        c.translate(256,132);c.rotate(i?-.095:-.16);
        c.font='italic bold '+(i?48:76)+'px "Segoe Print", "Comic Sans MS", cursive';
        c.fillText(i?'Tomorrow':'G.',0,0,170);
      });
      const body=own(new THREE.MeshStandardMaterial({map:sleeve,emissiveMap:sleeve,emissive:'#a09b90',roughness:1}));
      const cup=new THREE.Group();
      cup.position.set(-4.36+i*.147,.435,8.755-i*.085);
      cup.rotation.y=i?-.08:.17;cups.add(cup);
      function part(geometry,mat,y,z=0) {
        const piece=new THREE.Mesh(geometry,mat);piece.position.set(0,y,z);cup.add(piece);return piece;
      }
      part(paperCup,body,.066).rotation.y=Math.PI;
      part(lid,cap,.1365);
      part(lip,rim,.133).rotation.x=Math.PI/2;
      const sip=part(opening,dark,.1414,.034);
      sip.rotation.x=-Math.PI/2;sip.scale.x=2.3;
      const curl=part(steam,mist,.196,.034);
      curl.scale.x=i?-1:1;
    }
    const halo=texture(144,180,c=>{
      for(let i=0;i<12;i++) {
        const x=36+(i%3)*36,y=36+Math.floor(i/3)*36;
        const g=c.createRadialGradient(x,y,0,x,y,34);
        g.addColorStop(0,'#defcff99');g.addColorStop(.48,'#8eeaff80');g.addColorStop(1,'#66dcff00');
        c.fillStyle=g;c.fillRect(x-34,y-34,68,68);
      }
    });
    const glow=new THREE.Mesh(own(new THREE.PlaneGeometry(.144,.18)),
      own(new THREE.MeshBasicMaterial({map:halo,transparent:true,blending:THREE.AdditiveBlending,depthWrite:false})));
    glow.name='Cedar River • keypad afterglow';
    glow.position.set(-3.3-.071,1.486,27.4-.3195);glow.rotation.y=Math.PI;
    glow.visible=false;scene.add(glow);
    let warned=false;
    const changeEnding=ending=>{
      cups.visible=ending==='stay';
      glow.visible=ending==='send';
      if(warned===(ending==='warn')) return;
      warned=ending==='warn';
      // Reuse the original scaled canvas. Both sides of the same rack update.
      print(map.image.getContext('2d'),warned,true);
      map.needsUpdate=true;
    };
    const smooth=x=>{x=Math.max(0,Math.min(1,x));return x*x*(3-2*x)};
    changeEnding.tick=(now,still)=>{
      const t=now-phoneAt,u=now-spreadAt;
      const swing=a=>a<0||a>2?0:Math.sin(10.2*a)*Math.exp(-a*2.74);
      lift(still?0:smooth(t/.39)*(1-smooth((t-4.36)/.57)),still?0:.045*(swing(t-.27)-swing(t-4.69)));
      spread.visible=u>=0&&u<7;
      if(spread.visible){
        const feed=still?1:smooth(u/.48)*(1-smooth((u-6.59)/.41));
        const a=still?1:smooth((u-.39)/.46)*(1-smooth((u-6.13)/.46));
        spread.position.set(-6.56-.135*a,1.085+.03*feed,9.437+.071*feed);
        spread.scale.y=.012+.988*feed;
        spread.rotation.x=-.22-(1-a)*1.22;pages[1].rotation.y=-.09-2.82*(1-a);
      }
    };
    // The Kodak negative catches the receiver at the caller’s ear.
    changeEnding.liftForPrint=()=>{
      const k=raised,swing=previousSwing;
      lift(1);
      const grip=v(0,.15,.002).applyQuaternion(receiver.quaternion).add(receiver.position);
      return {grip:grip.toArray(),restore:()=>lift(k,swing)};
    };
    changeEnding.act=(id,now,still)=>{
      if(id==='press'&&!warned)spreadAt=now;
      if(id==='phone')phoneAt=now;
      changeEnding.tick(now,still);
    };
    return changeEnding;
  }

  // Paint once, from the very same local cuts as the shop fascias. Each
  // translucent insert has its own adhesive, dirt line and fluorescent tube.
  function directoryFace(ctx,models) {
    let seed=1031;
    const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
    function fill(x,y,w,h,c) {ctx.fillStyle=c;ctx.fillRect(x,y,w,h);}
    function text(label,x,y,size,wide,color,face='Arial') {
      ctx.fillStyle=color; ctx.font='bold '+size+'px '+face;
      ctx.textAlign='center'; ctx.textBaseline='middle'; ctx.fillText(label,x,y,wide);
    }
    function pane(x,y,w,h,base,draw) {
      ctx.save();ctx.translate(x,y);ctx.beginPath();ctx.rect(0,0,w,h);ctx.clip();
      fill(0,0,w,h,base);draw(w,h);
      // Faint amber at the ballast ends, a trapped tide line and bug flecks.
      const roll=ctx.createLinearGradient(0,0,w,0);
      for(const [t,c] of [[0,'#371d0fc7'],[.023,'#48240c40'],[.1,'#eb991b0e'],[.32,'#fffcea09'],[.68,'#fffdea14'],[.95,'#e599321f'],[1,'#311c10af']]) roll.addColorStop(t,c);
      fill(0,0,w,h,roll);
      const tube=ctx.createLinearGradient(0,0,0,h);
      for(const [t,c] of [[0,'#1c170fa0'],[.07,'#231e1539'],[.31,'#fff3dd04'],[.48,'#fffffb12'],[.79,'#fffffa00'],[.95,'#6e431340'],[1,'#302212c6']]) tube.addColorStop(t,c);
      fill(0,0,w,h,tube);
      for(let i=0;i<1050;i++) {
        const a=rand()*w,b=rand();
        fill(a,i%3?rand()*h:h-16*b*b,rand()*4+1,rand()*3+1,i%3?'#36291b29':'#382e1c60');
        if(i%23===0) fill(a,0,rand()*4+1,rand()*h,'#4f351710');
        if(i%11===0) fill(a,rand()*h,1,rand()*10,'#fff9dd63');
      }
      for(const tx of [19,w-19]) for(const ty of [19,h-19]) {
        fill(tx-2,ty,4,17,'#95341933');
        ctx.fillStyle='#423e38';ctx.beginPath();ctx.arc(tx,ty,4.1,0,Math.PI*2);ctx.fill();
        fill(tx-2,ty-2,4,2,'#bfac94');
      }
      ctx.restore();
    }
    function insert(x,y,w,h,id,label,background,ink,fit=.84) {
      pane(x,y,w,h,background,()=>{
        const image=models?.picture('sign-'+id);
        if(!image) {text(label,w/2,h/2+4,h*.59,w*.88,ink);return;}
        const scale=Math.min((w-40)/image.width,fit*h/image.height);
        const dw=image.width*scale,dh=image.height*scale;
        ctx.drawImage(image,(w-dw)/2,(h-dh)/2,dw,dh);
      });
    }
    pane(0,0,1200,215,'#144337',(w,h)=>{
      const gold='#efcf7c';
      ctx.lineWidth=3;ctx.strokeStyle=gold;ctx.strokeRect(27,23,w-54,h-46);
      text('CEDAR RIVER',600,89,118,842,'#fff0cb','Georgia');
      text('P  L  A  Z  A',600,164,43,430,gold,'Georgia');
      for(const side of [-1,1]) {
        fill(600+side*324-165,161,313,3,gold);
        const x=600+side*490;
        for(const [a,r] of [[x-35,.48],[x+35,.67],[x,1]]) {
          ctx.fillStyle=gold;fill(a-3,116,6,28,gold);
          for(let k=0;k<3;k++) {
            const b=136-(2-k)*24*r,t=(23+k*8)*r;
            ctx.beginPath();ctx.moveTo(a-t,b);ctx.lineTo(a,b-59*r);ctx.lineTo(a+t,b);ctx.fill();
          }
        }
      }
    });
    pane(0,215,1200,330,'#134395',()=>{
      fill(30,17,1140,4,'#e6b948');fill(30,309,1140,4,'#d89f22');
      window.GosterStoreLogo.paint(ctx,600,166,962,{flat:true,club:true});
    });
    insert(0,545,456,195,'pizza','PIZZA HUT','#252322','#fff1d1',.89);
    insert(456,545,744,195,'taco','TACO TIME','#1d302c','#e4bb53');
    insert(0,740,1200,150,'records','TOWER RECORDS','#ffda35','#ad221a',.86);
    insert(0,890,1200,150,'laundry','MAYTAG LAUNDRY','#f2ecd4','#294584',.73);
    insert(0,1040,1200,150,'photo','KODAK 1 HOUR PHOTO','#201e1b','#fce780',.89);
    insert(0,1190,1200,210,'hardware','ACE HARDWARE','#e6e3d6','#b03119',.81);
  }

  // Outdoor dispensers. Local +Z points towards a customer on the sidewalk.
  // One printed sheet for the product keys, tariff cards and freezer doors.
  function vending({T,scene,own,texture,strip,quad,shown,inner,pictured,light,reflections,
    gum,ice,vend,metal,chromed,blue,dark,ink,white}) {
    const {box,at}=strip;
    let seed=3767;
    const random=()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296);
    const drinks=[
      ['PEPSI','#144897'],['Diet Pepsi','#55739b'],['WILD CHERRY','#951e36'],
      ['Mountain Dew','#19532d'],['ROOT BEER','#67381a'],['ORANGE','#c44b10'],
      ['LEMON LIME','#428141'],['SPRING WATER','#296791']
    ];
    const labels=shown(texture(1536,1024,c=>{
      const r=(x,y,w,h,color)=>{c.fillStyle=color;c.fillRect(x,y,w,h)};
      const line=(words,x,y,font,width,color='#fff8e6')=>{
        c.fillStyle=color;c.textAlign='center';c.textBaseline='middle';c.font=font;c.fillText(words,x,y,width);
      };
      const round=(x,y,radius,color)=>{
        c.fillStyle=color;c.beginPath();c.arc(x,y,radius,0,Math.PI*2);c.fill();
      };
      r(0,0,1536,1024,'#11151a');
      drinks.forEach(([name,color],i)=>{
        const y=i*75+3;
        r(6,y,356,66,'#e7d3a3');r(10,y+4,231,58,color);
        line(name,125,y+35,'italic 900 36px Arial',213);
        line('$1.00',301,y+35,'bold 32px Arial',108,'#221f1b');
        r(13,y+9,342,15,'#fffef029');r(10,y+55,346,10,'#341d1055');
      });
      r(6,606,356,87,'#231f1b');r(9,609,350,81,'#ecd589');
      line('INSERT DOLLAR',185,635,'900 34px Arial',325,'#281e1b');
      line('FACE UP    •    ONE AT A TIME',185,671,'bold 22px Arial',325,'#281e1b');
      r(6,709,356,73,'#0d291c');
      line('1.00',184,749,'bold 73px Courier New',309,'#aaf683');
      r(6,796,356,62,'#174a84');line('PUSH   •   TAKE CAN',182,829,'900 34px Arial',327);
      r(6,878,356,111,'#783521');line('CEDAR RIVER',183,906,'bold 39px Georgia',327);
      line('REFRESHMENT SERVICE',183,943,'bold 24px Arial',330);
      line('CR-27     •     555-0118',183,971,'bold 23px Courier New',322);
      for(const [x,y,d,shade] of [[563,193,180,'#72563a'],[563,193,176,'#b49b73'],[563,193,161,'#713a23'],[563,193,155,'#c8af7c']])round(x,y,d,shade);
      line('GUM BALL',563,114,'900 43px Georgia',242,'#72261b');
      line('25¢',563,202,'bold 121px Georgia',268,'#5b2114');
      line('TURN • ONCE',563,282,'bold 32px Arial',230,'#3b2a21');
      round(562,570,177,'#32322e');round(562,570,171,'#a0a19b');round(562,570,156,'#494540');round(562,570,150,'#c4bfae');
      line('LIBERTY',562,484,'bold 43px Georgia',210,'#625d55');
      line('2026',562,572,'bold 81px Georgia',252,'#47423b');
      line('QUARTER',562,659,'bold 31px Georgia',212,'#625d55');
      r(387,772,359,119,'#162946');line('ICE COLD',566,809,'italic 900 58px Arial',335);
      line('12 FL OZ   •   355 mL',566,862,'700 25px Arial',307);
      r(387,908,359,92,'#e6e4d8');line('COIN RETURN',566,955,'bold 42px Arial',318,'#272828');
      r(770,4,756,106,'#163d78');
      line('C A S C A D E    I C E',1148,59,'italic 900 70px Arial',709);
      for(let j=0;j<2;j++){
        const x=776+j*379;
        const enamel=c.createLinearGradient(0,121,0,789);
        enamel.addColorStop(0,'#8b959b');enamel.addColorStop(.065,'#e2e4e4');
        enamel.addColorStop(.68,'#c5d0cf');enamel.addColorStop(1,'#878c8b');
        r(x,121,362,665,enamel);
        for(let k=0;k<87;k++)r(x+random()*360,121,.5+random()*2,random()**3*460,'#41372e12');
        const mid=x+181;
        line('PACKAGED',mid,238,'bold 31px Arial',285,'#183c69');
        for(const [d,col] of [[9,'#f1f3f2'],[0,'#154984']])line('ICE',mid+d,355+d,'italic 900 154px Arial',302,col);
        for(let k=0;k<17;k++){
          const a=x+46+random()*260;
          c.beginPath();c.moveTo(a,283);c.lineTo(a+8,282);c.lineTo(a+2,293+random()*28);c.fillStyle='#e9f1f3';c.fill();
        }
        r(x+56,532,250,86,'#153e70');r(x+61,537,240,76,'#dddfcf');
        line(j?'10 LB    $1.49':'CUBES    99¢',mid,577,'900 33px Arial',221,'#1d4574');
        line('PAY INSIDE',mid,663,'bold 27px Arial',257,'#384345');
        for(let k=0;k<255;k++){
          const a=x+random()*358,b=779-random()**3*135;
          r(a,b,random()*3,random()*6,'#4e281653');
        }
      }
      r(777,808,742,187,'#e3e1d7');
      line('KEEP DOORS CLOSED',1147,872,'900 59px Arial',702,'#963926');
      line('SERVICE   •   555-0127',1147,941,'bold 37px Courier New',672,'#28272a');
      for(let j=0;j<27000;j++)r(random()*1536,random()*1024,.9+random()*2,1.5,j%2?'#100c0a19':'#fffced25');
    }),.86,{side:T.DoubleSide});
    function label(u,y,d,w,h,x0,y0,dx,dy) {
      const a=x0/1536,b=(x0+dx)/1536,l=1-(y0+dy)/1024,t=1-y0/1024;
      quad([at(u-w/2,y-h/2,d),at(u+w/2,y-h/2,d),at(u+w/2,y+h/2,d),at(u-w/2,y+h/2,d)],[[a,l],[b,l],[b,t],[a,t]],labels,false);
    }
    const enamel=inner('#d1d7d4',.38,.13,{metalness:.19});
    // The two doors have individual gaskets and latches. Keep the label
    // inside each seal so the lettering never spans the crack.
    box(ice,.931,.482,1.5,1.55,.724,enamel);
    box(ice,.187,.5,1.454,.16,.686,dark);
    box(ice,1.729,.478,1.548,.128,.817,blue);
    box(ice,1.801,.48,1.562,.034,.836,metal);
    label(ice,1.73,.891,1.397,.108,772,6,751,100);
    for(const s of [-1,1]){
      const x=ice+.361*s;
      box(x,1,.85,.713,1.276,.041,dark);
      box(x,1,.886,.686,1.253,.041,enamel);
      label(x,1,.909,.667,1.235,s<0?778:1157,123,358,659);
      for(const y of [.49,1.502]){
        box(ice+s*.698,y,.913,.098,.053,.034,metal);
        box(ice+s*.708,y,.943,.027,.089,.029,chromed);
        box(ice+s*.664,y,.932,.011,.011,.006,ink);
      }
      const latch=ice+s*.071;
      box(latch,1,.924,.067,.336,.036,metal);
      for(const y of [.891,1.109])box(latch,y,.958,.036,.038,.067,chromed);
      box(latch,1,1.002,.029,.249,.041,ink);
      box(ice+s*.746,.975,.485,.028,1.454,.66,white);
      for(let i=0;i<13;i++)box(ice+s*.766,.48+i*.024,.49,.025,.01,.454,metal);
      box(ice+s*.534,.279,.862,.282,.112,.044,ink);
      for(let j=0;j<4;j++)box(ice+s*.534,.236+.024*j,.89,.271,.009,.029,metal);
    }
    label(ice,.276,.85,.467,.109,779,811,737,181);
    // Keep the original lightbox artwork and replace the photographed
    // button strip with individual raised selectors and a bill validator.
    box(vend,1.025,.425,.945,1.753,.693,blue);
    box(vend,.145,.43,.866,.081,.656,dark);
    box(vend,1.046,.782,.914,1.656,.044,ink);
    const poster=pictured('vend',384,736,(c,w,h)=>{
      c.fillStyle='#103981';c.fillRect(0,0,w,h);
      c.translate(154,h*.5);c.rotate(-Math.PI/2);
      c.textAlign='center';c.textBaseline='middle';c.fillStyle='#e9eeea';c.font='italic 900 149px Arial';
      c.fillText('PEPSI',0,0,644);
    });
    const display=shown(poster,.95);
    const panelX=vend-.104;
    quad([at(panelX-.326,.409,.819),at(panelX+.326,.409,.819),at(panelX+.326,1.836,.819),at(panelX-.326,1.836,.819)],
      [[.011,.003],[.815,.003],[.815,.993],[.011,.993]],display);
    for(const u of [-.443,.234,.441]){
      box(vend+u,1.039,.823,.014,1.662,.056,metal);
      for(const y of [.24,.431,1.342,1.815])box(vend+u,y,.853,.008,.008,.007,chromed);
    }
    for(const y of [.213,.399,1.851])box(panelX,y,.835,.659,.018,.051,metal);
    for(const s of [-1,1]){
      box(vend+s*.475,1.031,.757,.02,1.675,.067,metal);
      for(let j=0;j<12;j++)box(vend+s*.473,.258+.022*j,.354,.019,.014,.348,dark);
    }
    const bank=vend+.337;
    box(bank,1.06,.817,.179,1.486,.039,dark);
    for(let i=0;i<8;i++){
      const y=1.343-i*.082;
      box(bank,y,.841,.168,.068,.011,ink);
      box(bank,y,.852,.15,.055,.02,metal);
      label(bank,y,.863,.137,.041,7,6+i*75,353,62);
      box(bank+.074,y,.864,.008,.022,.004,i===5?ink:white);
    }
    box(bank,1.525,.86,.159,.231,.055,metal);
    box(bank,1.515,.894,.123,.048,.04,ink);
    box(bank,1.53,.916,.116,.005,.009,chromed);
    label(bank,1.599,.89,.137,.036,9,609,351,81);
    label(bank,1.447,.89,.127,.031,9,710,350,69);
    label(bank,1.728,.839,.148,.059,8,879,352,106);
    box(bank,.643,.852,.144,.083,.033,metal);
    box(bank-.021,.644,.873,.009,.05,.013,ink);
    box(bank+.036,.644,.881,.029,.029,.024,chromed);
    box(bank,.463,.859,.143,.104,.041,metal);
    box(bank,.456,.881,.094,.047,.015,ink);
    label(bank,.534,.847,.129,.031,389,909,354,88);
    // A recessed delivery tray, separate from the coin return.
    box(panelX,.317,.82,.426,.137,.031,dark);
    box(panelX,.311,.84,.364,.107,.018,ink);
    box(panelX,.253,.917,.386,.017,.164,metal);
    box(panelX,.265,1,.387,.024,.012,dark);
    for(const s of [-1,1])box(panelX+s*.19,.305,.92,.015,.092,.161,metal);
    box(panelX,.383,.858,.387,.021,.071,metal);
    label(panelX,.386,.896,.245,.024,7,799,351,55);
    for(const s of [-1,1])for(let k=0;k<6;k++)box(panelX+s*.269,.251+k*.019,.829,.088,.008,.029,metal);

    function part(geometry,material,u,y,d) {
      const piece=new T.Mesh(geometry,material);
      piece.position.set(...at(u,y,d));scene.add(piece);
      return piece;
    }
    const [keyX,,keyZ]=at(bank,0,.863);
    let selection=0;
    function select(ray) {
      if(start[2]!==null||can.visible)return;
      selection=0;
      if(ray.direction.z<.001)return;
      const t=(keyZ-ray.origin.z)/ray.direction.z;
      const dx=ray.origin.x+ray.direction.x*t-keyX;
      const row=Math.round((1.343-ray.origin.y-ray.direction.y*t)/.082);
      selection=Math.abs(dx)<.12 && row>=0 && row<drinks.length?row:0;
    }
    const indicator=part(own(new T.BoxGeometry(.009,.024,.006)),
      own(new T.MeshBasicMaterial({color:'#a9f479'})),bank+.074,1.343,.869);
    indicator.visible=false;
    function printCan(c,[name,body]) {
      const band=c.createLinearGradient(0,0,0,256);
      for(const [t,s] of [[0,'#646872'],[.042,'#f6ece0'],[.092,body],[.43,body],[.51,'#ac2823'],[.62,'#e14332'],[.66,'#fbf7e2'],[.85,body],[.96,'#253243'],[1,'#fff']])band.addColorStop(t,s);
      c.fillStyle=band;c.fillRect(0,0,384,256);c.fillStyle='#fffcf1';c.textAlign='center';
      c.font='italic 900 48px Arial';for(const x of [95,285])c.fillText(name,x,113,168);
    }
    const canPrint=texture(384,256,c=>printCan(c,drinks[0]));
    const shell=own(new T.LatheGeometry([[0,-.059],[.026,-.059],[.032,-.05],[.032,.048],[.027,.055],[.028,.06],[.025,.06],[.025,.057],[0,.057]].map(([x,y])=>new T.Vector2(x,y)),light?12:24));
    const can=part(shell,inner('#fff',.23,.13,{map:canPrint,metalness:.29}),panelX,.297,.887);
    can.name='Vending • can';can.rotation.z=Math.PI*.5;can.visible=false;
    // Turned cast-metal bases with a coin slide and a rotating crossbar.
    // Instance all the polished candies together, with real space above
    // them for the lid. Staggered close-packed rows keep the balls apart.
    const gumColors=['#a7c934','#4098e3','#d92b35','#fff1bc','#f5b21b','#eb7195','#783875','#56a26c'];
    const batch=[],dials=[],served=[],quarters=[];
    const center=.423, height=1.106;
    const glass=own(new T.ShaderMaterial({
      transparent:true,depthWrite:false,
      uniforms:{town:reflections.map,ready:reflections.strength},
      vertexShader:`varying vec3 normalW,eyeW;
        void main(){
          vec4 p=modelMatrix*vec4(position,1.);
          normalW=mat3(modelMatrix)*normal;
          eyeW=cameraPosition-p.xyz;
          gl_Position=projectionMatrix*viewMatrix*p;
        }`,
      fragmentShader:`varying vec3 normalW,eyeW;
        uniform samplerCube town; uniform float ready;
        void main(){
          vec3 n=normalize(normalW),v=normalize(eyeW);
          vec3 bounce=reflect(-v,n);
          float edge=pow(1.-clamp(dot(n,v),0.,1.),3.);
          vec3 glint=ready>.5?textureLod(town,bounce,.9).rgb:vec3(.15,.22,.32);
          vec3 a=abs(bounce-vec3(.09,.82,-.56));
          float lamp=(1.-smoothstep(.026,.064,a.y))*(1.-smoothstep(.21,.35,a.x))*step(bounce.z,0.);
          float stripLight=(1.-smoothstep(.014,.042,abs(bounce.x+.58)))*smoothstep(.035,.31,bounce.y)*step(bounce.z,0.);
          gl_FragColor=vec4(glint+.155*edge+vec3(1.55,1.32,.96)*(lamp+stripLight*.55),.148+.58*edge+.41*lamp+.18*stripLight);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`
    }));
    const dome=own(new T.SphereGeometry(.15,light?18:34,light?12:23));
    const bead=own(new T.SphereGeometry(1,light?6:9,light?4:6));
    const crank=own(new T.CapsuleGeometry(.011,.065,3,9));
    const hub=own(new T.CylinderGeometry(.024,.024,.024,16));
    const disc=own(new T.CircleGeometry(.0175,24));
    const coin=own(new T.CircleGeometry(.0123,20));
    for(const [g,x,y,size] of [[disc,563,193,358],[coin,562,570,352]]){
      const uv=g.attributes.uv;
      for(let i=0;i<uv.count;i++)uv.setXY(i,(x+(uv.getX(i)-.5)*size)/1536,1-(y-(uv.getY(i)-.5)*size)/1024);
    }
    const coat=[inner('#be2318',.246,.22,{metalness:.25}),inner('#edac22',.25,.24,{metalness:.27})];
    const pedestal=own(new T.LatheGeometry([[.001,.103],[.14,.103],[.151,.111],[.151,.136],[.14,.144],[.07,.151],[.043,.184],[.038,.217],[.031,.228],[.031,.657],[.05,.681],[.098,.696],[.107,.714]].map(p=>new T.Vector2(...p)),light?14:28));
    const casting=own(new T.LatheGeometry([[0,.705],[.107,.705],[.118,.719],[.118,.731],[.109,.74],[.124,.936],[.14,.948],[.14,.969],[.133,.975],[0,.975]].map(p=>new T.Vector2(...p)),light?14:28));
    const cap=own(new T.LatheGeometry([[0,1.219],[.103,1.219],[.103,1.232],[.081,1.252],[.029,1.265],[.027,1.275],[0,1.275]].map(p=>new T.Vector2(...p)),light?14:28));
    for(let j=0;j<2;j++){
      const u=gum+j*.42;
      part(pedestal,dark,u,0,center);part(casting,coat[j],u,0,center);part(cap,coat[j],u,0,center);
      box(u,1.277,center,.023,.006,.021,chromed);box(u,1.281,center,.013,.003,.003,ink);
      part(dome,glass,u,height,center).renderOrder=3;
      const radius=light?.0213:.0166;
      const step=2.006*radius, pitch=step*Math.sqrt(2/3);
      for(let k=0;k<11;k++){
        const b=-.131+radius+k*pitch;
        if(b>(j?.028:.072))break;
        for(let row=-5;row<=5;row++)for(let col=-5;col<=5;col++){
          const a=step*(col+(row&1)*.5+(k&1)*.5);
          const c=step*(row*Math.sqrt(.75)+(k&1)*Math.sqrt(3)/6);
          if(Math.hypot(a,b,c)>.146-radius)continue;
          const n=.982+.017*random();
          const tint=new T.Color(gumColors[Math.floor(gumColors.length*random())]);
          tint.multiplyScalar((.62+.42*random()+1.77*b)*(.44+Math.min(.7,Math.hypot(a,c)*5.6)));
          batch.push([at(u+a,height+b,center+c),n*radius,tint,j,k]);
        }
      }
      // Recessed coin slide, a crank, chute, and the little coin return.
      box(u,.853,.54,.127,.211,.055,ink);
      box(u,.862,.556,.118,.175,.034,metal);
      box(u,.929,.58,.088,.034,.02,chromed);
      box(u,.932,.591,.033,.005,.007,ink);
      for(const side of [-1,1])for(const y of [.926,.807])box(u+.047*side,y,.575,.008,.008,.009,chromed);
      part(hub,chromed,u,.867,.584).rotation.x=Math.PI/2;
      const handle=part(crank,chromed,u,.867,.607);
      handle.name='Vending • crank '+j;
      handle.rotation.z=Math.PI/2;dials.push(handle);
      const seal=part(disc,labels,u+.083,.883,.522);
      seal.rotation.y=Math.PI+.72;
      box(u,.781,.58,.092,.064,.049,dark);
      box(u,.778,.607,.066,.042,.006,ink);
      box(u,.747,.621,.095,.01,.077,metal);
      box(u,.754,.659,.096,.018,.007,chromed);
      for(const side of [-1,1])box(u+.045*side,.761,.624,.007,.025,.064,metal);
      box(u-.076,.827,.534,.039,.015,.052,metal);
      const change=part(coin,labels,u-.076,.836,.546);
      change.name='Vending • quarter '+j;
      change.rotation.x=-Math.PI/2;change.visible=false;quarters.push(change);
      const ball=part(bead,inner('#96bc53',.21,.11),u,.774,.632);
      ball.name='Vending • candy '+j;
      ball.scale.setScalar(.016);ball.visible=false;served.push(ball);
    }
    const candy=own(new T.InstancedMesh(bead,own(new T.MeshStandardMaterial({
      color:'#fff',roughness:.24,envMapIntensity:.65,metalness:.04
    })),batch.length));
    const shape=new T.Matrix4();
    batch.forEach(([p,r,c],i)=>{
      candy.setMatrixAt(i,shape.makeScale(r,r,r).setPosition(...p));
      candy.setColorAt(i,c);
    });
    candy.name='Vending • reserve';scene.add(candy);
    const missing=new Set(),moving=[null,null];
    const put=(i,p,scale=batch[i][1])=>{
      candy.setMatrixAt(i,shape.makeScale(scale,scale,scale).setPosition(...p));
      candy.instanceMatrix.needsUpdate=true;
    };
    function settle(bay,t){
      const chain=moving[bay];
      if(!chain)return;
      const u=ease((t-.34)/.36);
      if(u===0)return;
      for(let k=0;k<chain.length;k++){
        const i=chain[k],p=batch[i][0];
        if(!k){put(i,p,0);continue;}
        const target=batch[chain[k-1]][0],progress=ease(u*1.54-k*.054);
        const loc=p.map((v,axis)=>v+(target[axis]-v)*progress*progress);
        // Replace the departing lower pellet, keeping the pile packed.
        if(u===1)candy.setColorAt(chain[k-1],batch[i][2]);
        put(i,loc);
      }
      if(u===1){
        const top=chain[chain.length-1];
        missing.add(top);
        for(const i of chain)put(i,batch[i][0],i===top?0:batch[i][1]);
        candy.instanceColor.needsUpdate=true;moving[bay]=null;
      }
    }
    function release(bay){
      settle(bay,2);
      const column=[];
      let x=at(gum+bay*.42,0,0)[0]+(random()-.5)*.062,z=at(0,0,.42)[2];
      for(let row=0;row<11;row++){
        let atIndex=-1,best=Infinity;
        for(const [i,[p,,,j,k]] of batch.entries()){
          if(j!==bay||k!==row||missing.has(i))continue;
          const d=(p[0]-x)**2+(p[2]-z)**2;
          if(d<best){atIndex=i;best=d}
        }
        if(atIndex<0||row&&best>.003)break;
        column.push(atIndex);x=batch[atIndex][0][0];z=batch[atIndex][0][2];
      }
      moving[bay]=column.length?column:null;
    }
    const ease=t=>Math.min(1,Math.max(0,t));
    const start=[null,null,null];
    function update(time,still) {
      for(let i=0;i<3;i++){
        if(start[i]===null)continue;
        const t=still?2:Math.max(0,time-start[i]);
        if(i<2){
          settle(i,t);
          const turn=ease(t/.58),drop=ease((t-.45)/.18);
          dials[i].rotation.z=Math.PI/2+Math.PI*2*turn*turn*(3-2*turn);
          served[i].visible=t>.45;
          const bounce=ease((t-.63)/.148);
          served[i].position.y=.768+.031*(1-drop*drop)+Math.sin(Math.PI*bounce)*.005;
          served[i].position.z=at(0,0,.607+.028*drop)[2];
          quarters[i].visible=t>.53;
          quarters[i].rotation.x=-Math.PI/2+.46*(1-drop);
        }else{
          const drop=ease((t-.18)/.22),roll=ease((t-.39)/.34);
          can.visible=t>.18;
          can.position.y=.294+.064*(1-drop*drop)+.01*Math.abs(Math.sin(roll*8))*(1-roll);
          can.position.x=at(vend-.024-.11*roll,0,0)[0];
          can.position.z=at(0,0,.884+.074*roll)[2];
          can.rotation.x=roll*2.31;
          indicator.visible=t<.67;
        }
        if(t>.78)start[i]=null;
      }
    }
    return {
      select,
      inTray(ray,reach){
        if(!can.visible||start[2]!==null||can.position.distanceTo(ray.origin)>reach)return false;
        return ray.distanceSqToPoint(can.position)<.026;
      },
      take(){if(!can.visible||start[2]!==null)return false;can.visible=false;return true;},
      get busy(){return start[2]!==null||can.visible;},
      get drink(){return drinks[selection][0];},
      use(id,time,still,bay,flavour){
        if(id==='soda'&&(start[2]!==null||can.visible))return drinks[selection][0];
        start[id==='gum'?bay:2]=time;
        if(id==='gum'){
          release(bay);
          const mat=served[bay].material;
          mat.color.set(gumColors[flavour]);mat.emissive.copy(mat.color).multiplyScalar(.11);
        }else{
          printCan(canPrint.image.getContext('2d'),drinks[selection]);
          canPrint.needsUpdate=true;
          indicator.position.y=1.343-selection*.082;
        }
        update(time,still);
        return drinks[selection][0];
      },
      update,
      reset(){
        missing.clear();moving.fill(null);
        batch.forEach(([p,r,c],i)=>{put(i,p,r);candy.setColorAt(i,c)});
        candy.instanceColor.needsUpdate=true;
        start.fill(null);can.visible=indicator.visible=false;
        for(let i=0;i<2;i++){
          dials[i].rotation.z=Math.PI/2;
          quarters[i].visible=served[i].visible=false;
        }
      }
    };
  }
  window.GosterCedarProps={build,directoryFace,vending};
})();
