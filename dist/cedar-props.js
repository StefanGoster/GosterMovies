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
      mesh.name=name; mesh.rotation.y=angle; mesh.position.set(x,0,z); scene.add(mesh);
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
    box(-.08,1.343,.36,.021,.026,.026,'#34373b');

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
    flush('Cedar River • late editions',-6.14,9.2,0);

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
    return ending=>{
      cups.visible=ending==='stay';
      glow.visible=ending==='send';
      if(warned===(ending==='warn')) return;
      warned=ending==='warn';
      // Reuse the original scaled canvas. Both sides of the same rack update.
      print(map.image.getContext('2d'),warned,true);
      map.needsUpdate=true;
    };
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

  window.GosterCedarProps={build,directoryFace};
})();
