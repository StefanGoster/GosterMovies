/* Cedar River espresso hut. All dimensions are metres in the counter's frame.
   +u points to the side entrance, +d through the open service hatch. */
(() => {
  'use strict';
  function build({THREE,scene,own,texture,shown,board,frame,quad,facing,plank,roof,timber,curb,warm,dark,metal,ink,cloth,chromed,teal,green}) {
    const angle=-2.35,c=Math.cos(angle),s=Math.sin(angle);
    const hut=frame(15.2,14.47,angle),{at,box}=hut;
    const up=[0,1,0],along=hut.along;
    const solid=(color,glow=.22,roughness=.69)=>own(new THREE.MeshStandardMaterial({
      color,roughness,emissive:new THREE.Color(color).multiplyScalar(glow)
    }));
    const oak=solid('#965431'),brass=solid('#b88648',.21,.37),red=solid('#8a2518',.32);
    const cream=solid('#efd8af',.41),coffee=solid('#361b12'),enamel=solid('#275149',.32);
    const map=shown(texture(1024,1024,(p)=>{
      const rect=(x,y,w,h,col)=>{p.fillStyle=col;p.fillRect(x,y,w,h)};
      const type=(str,x,y,size,width,col='#f6e9d2',font='Arial')=>{
        p.font='700 '+size+'px '+font;p.textAlign='center';p.textBaseline='middle';p.fillStyle=col;p.fillText(str,x,y,width);
      };
      const paper='#f6e7c7',night='#173634',chalk='#c6dac1';
      let seed=991;
      const random=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
      rect(0,0,1024,1024,paper);rect(0,0,322,550,night);
      rect(8,8,306,534,'#d8ac64');rect(11,11,300,528,night);
      type('ESPRESSO',161,58,43,274,paper,'Georgia');
      type('TALL   •   12 FL OZ',161,104,17,260,chalk);
      ['Latte','Mocha','Drip','Double drip','Chai','Cocoa','Scones'].forEach((name,k)=>{
        const y=149+k*46;
        type(name,100,y,26,149,paper,'Georgia');
        type(['1.95','2.25','.95','1.25','2.10','1.25','1.10'][k],241,y,28,95);
        rect(33,y+24,255,1,'#ffffff47');
      });
      type('6 AM   —   7 PM',161,496,22,250,'#f1bf71');
      // A carbon copy of an order, pinned over the prep sink.
      for(let i=0;i<13;i++)rect(342,119+i*30,295,1,'#aeaa96');
      rect(370,91,1,423,'#c98367');
      type('DRIVE THRU',493,36,32,280,night);
      type('CEDAR RIVER     31 OCT 99',493,76,16,283,night);
      ['11:58    TRE 911','DOUBLE DRIP','1 BLACK  $1.25','1 MILK   $1.25','TOTAL    $2.50','Paid in advance'].forEach((line,i)=>{
        p.save();p.translate(494,133+i*61);p.rotate(-.027-.026*random());
        type(line,0,0,30,259,'#243863','Segoe Print, cursive');p.restore();
      });
      for(let i=0;i<3;i++) {
        const x=660+120*i;
        rect(x,0,118,211,['#6c3320','#145049','#273348'][i]);
        type('ROAST',x+59,30,21,106);
        p.fillStyle='#ccaa65';p.beginPath();p.ellipse(x+59,89,23,33,.53,0,Math.PI*2);p.fill();
        type(['JAVA','HOUSE','DECAF'][i],x+59,148,24,104,paper,'Georgia');
        type('NET WT 12 OZ',x+59,185,13,105);
      }
      rect(660,217,364,118,night);
      type('COME IN',842,260,51,311,paper,'Georgia');type('PLEASE WATCH THE STEP',842,309,17,310,chalk);
      rect(660,341,364,95,'#612619');type('C A S C A D E    •    E 2',842,390,30,332);
      rect(660,442,364,105,night);type('PICK UP   ↓',842,491,39,305);
      rect(0,554,484,149,'#5f211b');type('HOT COFFEE',242,606,55,446,paper,'Georgia');
      type('FRESH BREW   •   SINCE 1986',242,666,24,452);
      rect(492,554,532,149,'#212420');
      type('WELCOME TO THE NIGHT SHIFT',758,594,27,510,paper);
      type('KCRV  91.1    •    ON AIR',758,657,36,456,'#ec995b','Consolas');
      rect(0,711,1024,313,'#eed9b7');
      for(let y=712;y<1024;y+=54) for(let x=-48;x<1024;x+=102) {
        const xx=x+((y-712)%108?48:0);
        rect(xx,y,99,51,['#dfc59a','#ead8bb','#eedac0','#e8d1af'][Math.floor(random()*4)]);
        rect(xx+1,y+1,96,2,'#ffffff62');
      }
      for(let i=0;i<21000;i++)rect(random()*1024,random()*1024,random()*2+.3,random()*2+.3,i%3?'#24180c18':'#ffffff1e');
    }),.93);
    const uv=([x,y,w,h])=>[[x,y+h],[x+w,y+h],[x+w,y],[x,y]].map(([a,b])=>[a/1024,1-b/1024]);
    function label(u,y,d,w,h,cell){
      quad([at(u-w/2,y-h/2,d),at(u+w/2,y-h/2,d),at(u+w/2,y+h/2,d),at(u-w/2,y+h/2,d)],uv(cell),map,false);
    }
    const sidePrint=(u,y,d,w,h,cell)=>quad([at(u,y-h/2,d+w/2),at(u,y-h/2,d-w/2),at(u,y+h/2,d-w/2),at(u,y+h/2,d+w/2)],uv(cell),map,false);
    const plain=[[0,0],[1,0],[1,1],[0,1]];
    // Batch the curved profiles into the existing plaza meshes. Axis z is
    // used for the face of the boiler, dial, knobs and portafilter handles.
    function lathe(x,y,z,profile,mat,axis='y',n=18) {
      const point=(radius,h,a)=>axis==='y'?at(x+radius*Math.cos(a),y+h,z+radius*Math.sin(a)):
        at(x+radius*Math.cos(a),y+radius*Math.sin(a),z+h);
      for(let i=0;i<n;i++) {
        const a=i*Math.PI*2/n,b=(i+1)*Math.PI*2/n;
        for(let j=1;j<profile.length;j++) {
          const [r0,h0]=profile[j-1],[r1,h1]=profile[j];
          const p=[point(r0,h0,a),point(r1,h1,a),point(r1,h1,b),point(r0,h0,b)];
          quad(axis==='y'?p:p.reverse(),plain,mat,false);
        }
      }
    }
    const drum=(x,y,z,r,h,m,axis,n)=>lathe(x,y,z,[[r,0],[r,h],[.0001,h]],m,axis,n);

    const shadow=shown(texture(128,128,p=>{
      const shade=p.createRadialGradient(64,64,0,64,64,64);
      shade.addColorStop(0,'#100904dc');shade.addColorStop(.43,'#10090485');shade.addColorStop(1,'#10090400');
      p.fillStyle=shade;p.fillRect(0,0,128,128);
    }),1,{transparent:true,depthWrite:false});
    const contact=(x,y,d,w,h=w)=>quad([
      at(x-w,y,d+h),at(x+w,y,d+h),at(x+w,y,d-h),at(x-w,y,d-h)
    ],plain,shadow,false);
    const dial=shown(texture(192,192,p=>{
      p.fillStyle='#ffebbd';p.fillRect(0,0,192,192);
      for(let i=0;i<25;i++) {
        p.save();p.translate(96,96);p.rotate((i-12)*.194);
        p.fillStyle=i>19?'#94291a':'#281808';p.fillRect(-2,-85,4,i%4===0?20:10);
        p.restore();
      }
      p.fillStyle='#321c11';p.font='bold 23px Arial';p.textAlign='center';
      p.fillText('BAR',96,142);p.fillText('9',96,52);
      p.beginPath();p.arc(96,96,8,0,Math.PI*2);p.fill();
    }),.72,{transparent:false});
    const labelDial=(x,y,z,r)=>{
      const center=at(x,y,z);
      for(let k=0;k<24;k++) {
        const edge=a=>[Math.cos(a*Math.PI/12),Math.sin(a*Math.PI/12)];
        const [a,b]=edge(k),[m,n]=edge(k+1);
        quad([center,at(x+a*r,y+b*r,z),at(x+m*r,y+n*r,z),center],
          [[.5,.5],[.5+.5*a,.5+.5*b],[.5+.5*m,.5+.5*n],[.5,.5]],dial,false);
      }
    };
    // Cedar siding, kick boards and an open door on the right-hand gable.
    box(0,0,0,4.4,.16,3.6,curb);
    box(0,.091,0,2.9,.022,2.04,timber);
    box(.48,.107,.02,1.84,.009,.82,ink);
    for(let i=0;i<28;i++)box(-.405+i*.065,.113,.02,.014,.005,.792,dark);
    box(0,1.34,-1,2.9,2.52,.103,oak);
    facing([at(1.45,.08,-1.06),at(-1.45,.08,-1.06),at(-1.45,2.6,-1.06),at(1.45,2.6,-1.06)],plain,plank,hut.out.map(v=>-v));
    box(-1.45,1.34,0,.104,2.52,2.04,oak);
    hut.end(-1.505,.08,2.6,-1.04,1.04,plank,1.6,-1);
    for(const [left,right,bottom,top] of [[-1.45,1.45,.08,1.08],[-1.45,1.45,2.15,2.6],[-1.45,-.95,1.08,2.15],[.95,1.45,1.08,2.15]]) {
      box((left+right)/2,(bottom+top)/2,.945,right-left,top-bottom,.11,oak);
      hut.wall(left,bottom,right,top,1.004,plank,1.58);
    }
    for(const [back,front,bottom,top] of [[-1.04,-.59,.08,2.6],[.59,1.04,.08,2.6],[-.59,.59,2.23,2.6]]) {
      box(1.45,(bottom+top)/2,(back+front)/2,.104,top-bottom,front-back,oak);
      hut.end(1.505,bottom,top,back,front,plank,1.58,1);
    }
    box(0,3.546,0,3.553,.076,.106,dark);
    for(const side of [-1,1]) {
      const gable=[at(side*1.45,2.6,1.20),at(side*1.45,2.6,-1.20),at(side*1.45,3.53,-.001),at(side*1.45,3.53,.001)];
      facing(gable,[[0,0],[1.4,0],[.7,.55],[.7,.55]],plank,along.map(v=>v*side));
      hut.slope(-1.75,1.75,2.48,side*1.45,3.55,0,roof,1.7);
      // Finish the overhang underneath and carry the fascia up both rakes.
      facing([at(-1.75,2.415,side*1.45),at(1.75,2.415,side*1.45),
        at(1.75,3.485,0),at(-1.75,3.485,0)],plain,timber,[0,-1,0]);
      for(const e of [-1,1]){
        const pt=(y,d)=>at(e*1.75,y,side*d);
        facing([pt(2.391,1.48),pt(2.482,1.48),pt(3.567,0),pt(3.476,0)],plain,green,along.map(v=>v*e));
      }
      box(0,2.448,side*1.45,3.52,.108,.085,green);
      box(0,2.494,side*1.482,3.55,.026,.046,metal);
      for(let i=-2;i<=2;i++)box(i*.693,2.426,side*1.45,.022,.093,.099,dark);
      box(side*1.45,1.347,1.01,.126,2.54,.127,timber);
      box(side*.947,1.62,1.012,.071,1.12,.09,green);
      box(1.475,1.155,side*.596,.132,2.148,.073,timber);
    }
    box(-1.341,1.284,-1.079,.076,2.39,.081,metal);
    box(-1.341,2.403,-1.256,.078,.082,.441,metal);
    for(const h of [.35,1.4,2.25])box(-1.341,h,-1.083,.113,.032,.101,dark);
    box(0,2.59,0,2.9,.094,2.12,timber);
    for(let i=0;i<11;i++)box(-1.20+i*.24,2.496,0,.053,.087,1.878,timber);
    // Warm white subway tile returns around the prep wall. The wood rails
    // below the window carry handwritten orders and a spare dishtowel.
    sidePrint(-1.393,1.373,.022,1.767,.70,[2,716,1018,305]);
    box(-1.359,1.742,.003,.073,.042,1.83,timber);
    for(let i=0;i<5;i++)box(-1.036+i*.516,.56,.864,.502,.917,.041,timber);
    box(0,.99,.841,2.70,.047,.091,metal);
    for(let i=0;i<7;i++)box(-.74+.035*i,.835+.003*Math.sin(i),.791,.037,.319,.025,i===1||i===5?red:cream);
    box(0,2.52,0,1.16,.058,.23,cream);
    box(0,2.487,0,1.132,.014,.19,warm);
    box(1.474,2.226,0,.132,.098,1.242,timber);
    box(1.473,.109,0,.155,.018,1.11,metal);
    box(2.02,1.157,-.614,1.092,2.106,.069,enamel);
    for(const y of [.255,.895,1.958])box(2.02,y,-.575,.962,.073,.022,timber);
    for(const x of [1.527,2.51])box(x,1.154,-.574,.059,2.07,.028,timber);
    for(const y of [.37,1.246,1.977])drum(1.493,y,-.577,.018,.107,brass);
    box(2.409,1.085,-.558,.082,.204,.016,brass);
    drum(2.409,1.085,-.551,.023,.045,metal,'z');drum(2.409,1.085,-.509,.041,.035,brass,'z');
    label(2.023,1.586,-.573,.704,.229,[662,219,358,113]);
    sidePrint(1.552,2.308,0,.713,.208,[1,555,480,146]);
    box(1.514,2.308,0,.073,.238,.773,dark);
    box(0,1.06,1.2,2.2,.06,.42,timber);
    box(0,1.059,1.414,2.2,.063,.016,brass);
    box(0,2.24,1.3,2.4,.06,.6,green);
    box(0,2.194,1.31,1.85,.023,.064,warm);
    box(0,3.35,1,2.7,.62,.07,dark);
    for(const x of [-.72,.72])box(x,2.97,.936,.066,.649,.069,dark);
    board(hut,'starbucks','STARBUCKS COFFEE','#5fe0a0',0,3.35,2.6,.54,1.06);
    box(1.2,1.586,1.044,.437,.752,.052,timber);
    label(1.2,1.586,1.073,.398,.703,[2,2,318,546]);
    label(0,.86,1.01,.81,.234,[662,443,358,101]);
    for(let i=0;i<13;i++) {
      const u=-1.6+i*.267,y=2.43-Math.sin((i%4)/4*Math.PI)*.07;
      box(u,(2.49+y)/2,1.487,.014,2.49-y,.016,dark);
      drum(u,y-.043,1.487,.024,.06,warm,'y',10);
    }

    // Work bench and clipped service docket, visible from both approaches.
    for(const x of [-1.016,-.34,.338,1.014]) {
      box(x,.508,-.771,.663,.817,.355,enamel);
      box(x,.522,-.582,.61,.722,.026,green);
      box(x,.818,-.553,.183,.016,.047,brass);
    }
    box(0,.952,-.743,2.78,.064,.424,timber);
    box(0,.989,-.743,2.78,.012,.424,metal);
    label(0,1.349,-.944,2.78,.725,[2,714,1018,306]);
    box(.88,1.495,-.92,.30,.497,.041,timber);
    label(.88,1.495,-.897,.278,.471,[325,3,331,545]);
    box(.88,1.736,-.886,.092,.039,.024,metal);
    box(0,1.78,-.845,2.754,.047,.255,timber);
    box(0,1.752,-.78,2.67,.013,.025,warm);
    for(const x of [-1.16,.012,1.17]) {
      box(x,1.672,-.927,.025,.2,.021,dark);
      box(x,1.722,-.835,.024,.035,.195,dark);
    }
    for(let i=0;i<13;i++) {
      const u=-1.237+i*.202,d=-.825+.018*Math.sin(i*7.621);
      const bag=[oak,teal,ink][i%3];
      box(u,1.924,d,.15,.239,.115,bag);
      box(u,2.054,d-.013,.157,.026,.091,bag);
      box(u,2.071,d-.011,.153,.014,.042,brass);
      label(u,1.927,d+.059,.106,.171,[662+i%3*120,3,114,206]);
    }
    // Stainless two-group machine. Leave room for the ceramic on the tray.
    const machine=-.48;
    box(machine,1.043,-.72,.794,.094,.384,ink);
    box(machine,1.191,-.816,.766,.338,.181,metal);
    box(machine,1.35,-.708,.789,.154,.392,chromed);
    box(machine,1.348,-.504,.76,.122,.027,enamel);
    label(machine,1.352,-.489,.25,.065,[662,342,358,93]);
    box(machine,1.439,-.708,.804,.022,.405,dark);
    const needles=[];
    const pointer=own(new THREE.BoxGeometry(.0023,.025,.0016));
    pointer.translate(0,.0095,0);
    for(const s of [-1,1]) {
      const u=machine+s*.168;
      box(machine+s*.381,1.223,-.716,.042,.366,.341,red);
      drum(u,1.217,-.61,.051,.061,metal);
      drum(u,1.201,-.61,.058,.025,brass);
      drum(u,1.216,-.562,.013,.044,metal,'z');
      drum(u,1.216,-.521,.017,.127,ink,'z');
      drum(u,1.179,-.61,.009,.023,chromed);
      for(const k of [-1,0,1])drum(u+k*.026,1.355,-.486,.01,.015,k===1?warm:metal,'z',12);
      const knob=machine+s*.30;
      drum(knob,1.349,-.491,.043,.025,dark,'z');
      drum(knob,1.349,-.463,.035,.008,cream,'z');
      labelDial(knob,1.349,-.4545,.0343);
      const hand=new THREE.Mesh(pointer,ink);
      hand.name=s<0?'Left pressure needle':'Right pressure needle';
      hand.position.set(...at(knob,1.349,-.4524));
      hand.rotation.set(0,angle,2.328);
      scene.add(hand);needles.push(hand);
      drum(knob,1.349,-.4515,.003,.002,metal,'z',10);
      box(knob,1.21,-.534,.011,.129,.012,chromed);
      drum(knob,1.185,-.534,.013,.039,ink);
    }
    for(let k=-17;k<=17;k++)box(machine+.019*k,1.092,-.626,.013,.009,.179,chromed);
    function cup(x,y,d,drink=false) {
      lathe(x,y,d,[[.031,0],[.044,.112],[.046,.113],[.046,.118],[.041,.118],[.041,.103]],cloth);
      if(drink)drum(x,y+.099,d,.041,.005,coffee);
      else drum(x,y+.11,d,.048,.016,ink);
      lathe(x,y,d,[[.036,.023],[.042,.079]],oak);
      contact(x,y+.001,d,.073,.068);
      drum(x,y+.052,d+.040,.016,.004,enamel,'z',16);
      drum(x,y+.052,d+.044,.009,.002,cream,'z',12);
      if(drink) {
        drum(x,y+.104,d,.039,.001,oak);
        drum(x,y+.105,d,.033,.001,coffee);
      }
    }
    contact(machine,1.000,-.745,.56,.212);
    contact(.123,.999,-.75,.187,.17);
    contact(1.016,.999,-.792,.314,.157);
    contact(.021,1.092,1.193,.155,.133);
    cup(machine-.165,1.45,-.672);cup(machine-.046,1.45,-.67);cup(machine+.118,1.45,-.736);
    const pours=[],flow=own(new THREE.CylinderGeometry(.0015,.002,1,8));
    const foam=own(new THREE.MeshStandardMaterial({map:texture(128,128,c=>{
      c.fillStyle='#91451a';c.fillRect(0,0,128,128);
      for(let k=0;k<1300;k++){
        const a=k*2.4,d=Math.sqrt(k/1300)*65;
        c.fillStyle=d>50?'#e8af6ebd':k%5?'#c4782a96':'#5a291577';
        c.beginPath();c.arc(64+d*Math.cos(a),64+d*Math.sin(a),k%4*.65+.6,0,6.29);c.fill();
      }
    }),roughness:.42,emissive:0x271004}));
    for(const s of [-1,1]) {
      const u=machine+s*.168;
      drum(u,1.097,-.611,.06,.006,cloth);
      lathe(u,1.102,-.611,[[.022,0],[.031,.013],[.036,.051],[.035,.054],[.032,.054],[.028,.015],[.019,.005],[.0001,.005]],cream);
      const liquid=new THREE.Mesh(own(new THREE.CylinderGeometry(.032,.026,.002,24)),foam);
      liquid.name=s<0?'Left crema':'Right crema';
      liquid.position.set(...at(u,1.108,-.611));liquid.visible=false;
      const stream=new THREE.Mesh(flow,coffee);stream.name='Extraction';stream.visible=false;
      stream.position.set(...at(u,1.154,-.611));scene.add(liquid,stream);
      pours.push({liquid,stream});
    }
    // Dosing grinder, syrup pumps, a radio and engraved brass service bell.
    box(.123,1.01,-.75,.194,.036,.197,ink);
    drum(.123,1.026,-.75,.074,.246,red);
    drum(.123,1.268,-.75,.09,.04,metal);
    const hopper=own(new THREE.MeshStandardMaterial({color:'#e3ebee',transparent:true,opacity:.38,depthWrite:false,roughness:.13}));
    lathe(.123,1.307,-.75,[[.057,0],[.105,.09],[.106,.194]],hopper);
    lathe(.123,1.307,-.75,[[.048,0],[.092,.091],[.093,.135],[.001,.138]],coffee);
    lathe(.123,1.307,-.75,[[.057,0],[.064,.013],[.064,.014]],metal);
    lathe(.123,1.307,-.75,[[.106,.178],[.108,.19]],metal);
    for(const k of [-1,1])box(.123+.103*k,1.446,-.75,.005,.104,.007,chromed);
    const beans=new THREE.InstancedMesh(own(new THREE.SphereGeometry(1,8,6)),solid('#643622',.21,.44),394);
    beans.name='Roasted beans';beans.frustumCulled=false;scene.add(beans);
    const bean=new THREE.Object3D();
    function dose(turn){
      for(let j=0;j<beans.count;j++){
        const f=(j*.51131+turn*(.8+.1*(j%4)))%1,a=j*2.41+.18*f;
        const y=.135*(1-f),r=.054+.045*Math.min(1,y/.09);
        bean.position.set(...at(.123+r*Math.sin(a),1.314+y,-.75+r*Math.cos(a)));
        bean.rotation.set(j*11+turn,j,1.2*f+j*.4);
        bean.scale.set(.0043,.007,.0038);bean.updateMatrix();beans.setMatrixAt(j,bean.matrix);
      }
      beans.instanceMatrix.needsUpdate=true;
    }
    dose(0);
    const grounds=new THREE.Mesh(own(new THREE.BoxGeometry(.066,1,.002)),coffee);
    grounds.position.set(...at(.123,1.185,-.611));grounds.rotation.y=angle;
    grounds.name='Doser level';grounds.visible=false;scene.add(grounds);
    box(.123,1.211,-.616,.073,.047,.006,metal);
    box(.123,1.211,-.612,.068,.042,.002,oak);
    drum(.123,1.498,-.75,.113,.022,dark);
    drum(.123,1.181,-.663,.051,.068,ink);
    for(let i=0;i<3;i++) {
      const x=.402+i*.10;
      lathe(x,.996,-.812,[[.04,0],[.04,.184],[.016,.212],[.016,.27]],i===1?green:oak);
      drum(x,1.035,-.812,.041,.095,cream);
      label(x,1.080,-.770,.058,.083,[662+i*120,4,114,201]);
      contact(x,.999,-.81,.079,.08);
      drum(x,1.259,-.812,.023,.015,metal);box(x,1.288,-.812,.007,.039,.007,ink);
      box(x,1.31,-.784,.015,.008,.081,ink);
    }
    box(1.016,1.104,-.792,.435,.212,.177,ink);
    label(1.016,1.136,-.701,.379,.099,[494,555,526,144]);
    for(let i=0;i<13;i++)box(.88+i*.023,1.046,-.70,.013,.045,.016,dark);
    for(const x of [.85,1.182])drum(x,1.052,-.688,.022,.014,chromed,'z');
    cup(-.757,1.09,1.222);cup(-.625,1.09,1.214);
    drum(.021,1.09,1.193,.089,.025,ink);
    lathe(.021,1.114,1.193,[[.081,0],[.075,.03],[.062,.056],[.035,.072],[.003,.078]],brass);
    const plunger=new THREE.Group();
    plunger.name='Hatch bell plunger';
    plunger.position.set(...at(.021,1.216,1.193));
    for(const [radius,h,y,mat] of [[.007,.039,-.0195,chromed],[.024,.008,.004,brass],[.022,.002,.009,brass]]){
      const part=new THREE.Mesh(own(new THREE.CylinderGeometry(radius,radius,h,20)),mat);
      part.position.y=y;plunger.add(part);
    }
    scene.add(plunger);
    cup(.714,1.09,1.24,true);
    // Service-side stock and the painted floor lip around the open doorway.
    box(-1.256,.556,.111,.287,.883,1.223,enamel);
    box(-1.226,1.017,.111,.344,.047,1.223,timber);
    for(let i=0;i<3;i++) {
      const d=-.303+i*.235;
      drum(-1.224,1.04,d,.084,.195,metal);
      drum(-1.224,1.232,d,.087,.023,green);
      drum(-1.224,1.251,d,.021,.023,brass);
      sidePrint(-1.139,1.139,d,.083,.115,[662+i*120,3,114,205]);
      contact(-1.224,1.042,d,.153,.114);
    }
    const inside=(x,z)=>{
      const u=(x-15.2)*c-(z-14.47)*s, d=(x-15.2)*s+(z-14.47)*c;
      return Math.abs(u)<1.45&&Math.abs(d)<1.03;
    };
    function allows(x,z) {
      const u=(x-15.2)*c-(z-14.47)*s,d=(x-15.2)*s+(z-14.47)*c;
      if(u< -1.76||u>2.78||Math.abs(d)>1.69)return null;
      if(u>1.196&&u<2.766&&d>-.867&&d<-.361)return false;
      if(u>1.73||u< -1.73||d>1.304||d< -1.31)
        return !(Math.abs(u)<1.294&&d>1.28&&d<1.619);
      if(u>1.18)return Math.abs(d)<.34;
      return u>-.828&&d>-.242&&d<.601;
    }
    // A cold pane beside the open hand-off window. The traced route
    // emerges in steam from the wand and clears as the glass dries.
    const paneU=-.468;
    for(const u of [-.907,-.025])box(u,1.61,.936,.041,1.064,.076,metal);
    for(const y of [1.107,2.115])box(paneU,y,.935,.876,.044,.071,green);
    const geometry=own(new THREE.PlaneGeometry(.855,1));
    const glass=own(new THREE.MeshStandardMaterial({color:'#d4e0de',roughness:.17,transparent:true,opacity:.16,side:THREE.DoubleSide,depthWrite:false}));
    const layer=(mat,d)=>{
      const mesh=new THREE.Mesh(geometry,mat);
      mesh.rotation.y=angle+Math.PI;mesh.position.set(...at(paneU,1.61,d));scene.add(mesh);return mesh;
    };
    layer(glass,.936);
    // The writing was drawn on the inside face. Through the opposite
    // pane, only a faint broad track is visible in the condensation.
    const steamMap=inside=>texture(512,600,c=>{
      const g=c.createRadialGradient(248,284,50,257,298,380);
      g.addColorStop(0,'#e1e9ddd9');g.addColorStop(.75,'#dce6e0a0');g.addColorStop(1,'#dce6e039');
      c.fillStyle=g;c.fillRect(0,0,512,600);
      let seed=118;
      for(let k=0;k<6200;k++){
        seed=(Math.imul(seed,1664525)+1013904223)>>>0;
        const x=seed%512,y=(seed>>>11)%600;
        c.fillStyle=k%3?'#18222429':'#faffff77';c.fillRect(x,y,k%3+1,k%33===0?16:2);
      }
      c.save();c.lineCap='round';c.lineJoin='round';c.lineWidth=15;
      const trace=()=>{
        c.beginPath();
        c.moveTo(84,422);c.lineTo(86,501);c.lineTo(152,494);c.lineTo(156,425);c.lineTo(77,427);c.lineTo(117,386);c.lineTo(166,423);
        c.moveTo(178,457);c.lineTo(338,462);c.quadraticCurveTo(379,461,373,409);c.lineTo(361,284);
        c.moveTo(320,329);c.lineTo(361,275);c.lineTo(407,330);
        c.moveTo(79,198);c.bezierCurveTo(99,132,192,111,198,181);c.bezierCurveTo(199,243,98,261,64,247);
        c.moveTo(78,143);c.lineTo(89,327);
        c.moveTo(310,120);c.bezierCurveTo(407,48,442,106,356,151);c.bezierCurveTo(462,144,396,260,313,213);c.stroke();
      };
      if(inside){
        c.strokeStyle='#1a282a9c';trace();c.translate(1,-3);
        c.globalCompositeOperation='destination-out';c.strokeStyle='#000c';trace();
      }else{
        c.strokeStyle='#ffffff39';c.lineWidth=27;
        c.beginPath();c.moveTo(103,451);c.quadraticCurveTo(346,490,370,404);c.lineTo(359,301);c.stroke();
      }
      c.restore();
    });
    const mist=[true,false].map(inside=>{
      const fog=own(new THREE.MeshBasicMaterial({transparent:true,depthWrite:false,
        side:inside?THREE.FrontSide:THREE.BackSide,map:steamMap(inside)}));
      const mesh=layer(fog,inside?.93:.942);mesh.visible=false;mesh.renderOrder=3;
      mesh.name=inside?'Map to pump 03':'Outer condensation';
      return mesh;
    });
    let age=30,bellAge=1,grindAge=3,last,extracted=false;
    const ramp=t=>{t=Math.max(0,Math.min(1,t));return t*t*(3-2*t);};
    function update(now,still){
      const dt=Math.max(0,Math.min(.12,(now-(last??now))/1000));last=now;
      age=Math.min(30,age+dt);bellAge=Math.min(.42,bellAge+dt);
      if(grindAge<2.5){
        grindAge=still?2.5:Math.min(2.5,grindAge+dt);
        const progress=ramp(grindAge/2.5);
        dose(progress);
        grounds.visible=progress>0;grounds.scale.y=.04*progress;grounds.position.y=1.191+.02*progress;
      }
      const opacity=still?.93:Math.min(.96,age*1.7,(22-age)*.25);
      for(const [i,mesh] of mist.entries()){
        mesh.visible=age<22;
        if(mesh.visible)mesh.material.opacity=opacity*(i?.54:1);
      }
      for(let j=0;j<2;j++){
        const t=Math.max(0,age-.1*j);
        const pressure=still?Number(t<3.25):ramp(t/.58)*(1-ramp((t-2.85)/.76))*(1+.024*Math.sin(t*27+4*j));
        needles[j].rotation.z=2.328*(1-pressure*(j?.91:1.02));
        const {liquid,stream}=pours[j];
        const level=still?1:ramp((t-.26)/3.25);
        liquid.visible=extracted&&level>0;
        liquid.position.y=1.108+level*.04;
        liquid.scale.x=liquid.scale.z=.72+.28*level;
        stream.visible=extracted&&!still&&pressure>.27;
        stream.position.y=(liquid.position.y+1.179)*.5;
        stream.scale.set(Math.sqrt(pressure),1.179-liquid.position.y,Math.sqrt(pressure));
      }
      const strike=still?0:ramp(bellAge/.062)*(1-ramp((bellAge-.062)/.109));
      const ring=bellAge>.171&&!still?Math.sin((bellAge-.171)*51)*Math.exp(-18*(bellAge-.171)):0;
      plunger.position.y=1.216-.019*strike+.002*ring;
    }
    return {allows,inside,update,steam(){age=0;extracted=true;},ring(hour){bellAge=0;if(hour<6||hour>=19)grindAge=0;}};
  }
  window.GosterCoffee={build};
})();
