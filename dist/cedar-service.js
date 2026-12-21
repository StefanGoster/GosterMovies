/* GOSTBUSTERS • receiving, employee parking and Brown Bear bay 03.
   Metres, Y up. Keep the two continuous aisles at x=-11.9 and z=-12.25. */
(()=>{
  'use strict';
  const half=Math.PI/2;
  const parked=[
    [2.27,-15.22,0,'pickup','#325680'],
    [-14.81,-4.29,half,'volvo240','#a3733c'],
    [-14.81,5.12,-half,'civic','#607f89']
  ];
  const lamps=[[-15.88,.34],[-5.71,-16.62]];
  const clamp=t=>Math.min(1,Math.max(0,t));
  const ease=(a,b,t)=>{const f=clamp((t-a)/(b-a));return f*f*(3-2*f);};
  const pockets=[[-1.32,5.84,-16.54,-13.88],[-16.18,-13.44,-7.5,-1.11],[-16.18,-13.44,2.06,8.11]];
  // Use the asphalt atlas so marks inherit the same wear, grit and wet film.
  function paint({ctx,X,Z,m,line,amber,faded}){
    function stencil(x,z,turn,label,wide,high,tone){
      ctx.save();ctx.translate(X(x),Z(z));ctx.rotate(turn);ctx.textAlign='center';
      ctx.font='900 '+(m*high)+'px Arial';ctx.fillStyle=tone;
      ctx.fillText(label,0,high*.31*m,wide*m);ctx.restore();
    }
    for(const [a,b,c,d] of [...pockets,[14.75,19.99,-8.27,-5.54],[25.45,30.68,-8.27,-5.54]]){
      const ink=a<0?(b<0?faded:amber):'#eee8d8aa';
      line(a,c,b,c,.091,ink);line(a,d,b,d,.091,ink);
      line(a,c,a,d,.091,ink);line(b,c,b,d,.091,ink);
    }
    stencil(2.26,-13.32,Math.PI,'LOADING ONLY',4.69,.49,amber);
    stencil(17.37,-6.91,0,'WASH  •  03',3.03,.43,faded);
    stencil(28.06,-6.91,0,'WASH  •  03',3.03,.43,faded);
    stencil(-13.03,-4.3,-half,'STAFF',2.48,.47,faded);
    stencil(-13.03,5,-half,'STAFF',2.48,.47,faded);
    stencil(-10.17,-5.15,-half,'KEEP CLEAR',2.97,.42,amber);
    for(const [a,b,c,d] of [[-9.74,-8.05,-6.36,-3.93],[3.68,5.83,-10.66,-8.26],[-4.68,-1.39,-16.54,-13.88],[-16.18,-13.44,-1.05,1.99]]){
      line(a,c,b,c,.09,amber);line(a,d,b,d,.09,amber);
      line(a,c,a,d,.09,amber);line(b,c,b,d,.09,amber);
      for(let x=a-(d-c)+.53;x<b-.1;x+=.56){
        line(Math.max(a,x),c+Math.max(a-x,0),Math.min(x+d-c,b),Math.min(d,c+b-x),.081,amber);
      }
    }
    line(-10.31,-8.91,-8.74,-10.48,.084,amber);
    for(const [x,z,t] of [[-11.37,2,-half],[-10.98,-10.86,.61],[7.12,-12.4,Math.PI]]){
      ctx.save();ctx.translate(X(x),Z(z));ctx.rotate(t);ctx.scale(m,m);ctx.fillStyle='#ded7bdaf';
      ctx.fillRect(-.86,-.063,1.14,.126);ctx.beginPath();ctx.moveTo(.26,-.299);
      ctx.lineTo(.87,0);ctx.lineTo(.26,.299);ctx.fill();ctx.restore();
    }
    // Two tyre paths from the asphalt to each staging stall.
    for(const side of [-1,1])for(const k of [-1,1])for(let j=0;j<5;j++){
      const band=k*.738+j*.032-.064;
      ctx.strokeStyle='#160f0b15';ctx.lineWidth=.042*m;ctx.beginPath();
      ctx.moveTo(X(22.83+band),Z(-15.34));ctx.lineTo(X(22.83+band),Z(-10.96));
      ctx.bezierCurveTo(X(22.83+band),Z(-8.52),X(22.83+side*2.06),Z(-6.56-side*band),
        X(22.83+side*5.33),Z(-6.56-side*band));ctx.stroke();
    }
  }

  function yard({T,scene,ground:g,frame,both,tube,contact,shown,texture,furnish,plaque,glow,sheet,shadowMaterial,
    dark,metal,alloy0,steelBlue,blue,green,white,red,yellow,ink,timber,beam,plank,curb,warm,cool,cloth,chromed,showers}){
    const solids=[];
    function obstacle(x,z,w,d){
      solids.push([x,z,w/2+.24,d/2+.24]);contact(x,z,w,d);
    }
    for(const [x,z,a,n] of parked){
      const l=n==='pickup'?5.2:4.69;
      solids.push([x,z,a===0?l/2+.25:1.22,a===0?1.26:l/2+.25]);
    }
    for(const [x,z] of lamps)obstacle(x,z,.55,.55);
    function post(x,z){
      tube(x,g,z,.092,.089,1.016,yellow);
      both(x,g+.04,z,.236,.08,.236,dark);
      tube(x,g+.83,z,.092,.092,.095,white);
      tube(x,g+1.014,z,.094,.081,.031,dark);
      obstacle(x,z,.21,.21);
    }
    // The GOSTBUSTERS dock. A corrugated hood on steel hangers, a caged
    // light and the driver's intercom flank the existing shutter and dolly.
    const dock=frame(0,-7.956,Math.PI);
    dock.box(-3.58,3.198,.887,6.46,.085,1.76,steelBlue);
    for(let j=0;j<33;j++)dock.box(-6.69+.194*j,3.257,.889,.045,.043,1.74,metal);
    for(const u of [-6.55,-4.12,-1.34,-.57]){
      dock.box(u,3.106,.878,.078,.109,1.73,dark);
      dock.box(u,2.83,.074,.12,.614,.113,dark);
      for(const y of [2.594,3.03])dock.box(u,y,.135,.038,.038,.022,alloy0);
    }
    dock.box(-3.58,3.114,1.779,6.48,.27,.08,steelBlue);
    dock.box(-3.58,3.009,1.825,6.45,.039,.018,yellow);
    dock.box(-4.65,2.91,1.825,2.16,.56,.102,dark);
    dock.wall(-5.699,2.654,-3.601,3.164,1.884,plaque('RECEIVING','GOSTBUSTERS  •  8 AM – 4 PM'));
    for(const u of [-5.77,-2.36]){
      dock.box(u,3.101,.902,1.305,.087,.239,metal);
      dock.box(u,3.044,.902,1.219,.042,.149,cool);
      glow(-u,-9.43,3.92,4.31,Math.PI,g+.006);
    }
    for(const x of [.65,6.61])post(x,-9.41);
    dock.box(-5.78,1.239,.116,.241,.358,.12,metal);
    dock.box(-5.78,1.17,.19,.069,.054,.031,red);
    for(let k=0;k<6;k++)dock.box(-5.78,1.268+.016*k,.178,.143,.008,.013,ink);
    dock.box(-5.78,2.254,.071,.022,1.73,.027,alloy0);
    dock.wall(-6.06,1.475,-5.50,1.699,.099,plaque('RING BELL','FOR SERVICE','#872f24'));
    // Slatted skids, sealed cartons and distributor labels.
    const label=shown(texture(288,172,(c,w,h)=>{
      c.fillStyle='#e2dec9';c.fillRect(0,0,w,h);c.fillStyle='#302e28';
      c.font='bold 37px Arial';c.fillText('NORTHWEST',9,39,263);
      c.font='bold 20px monospace';c.fillText('VIDEOCASSETTES   24',11,68);
      for(let i=0;i<77;i++)c.fillRect(14+i*3.3,83,1.1+(i*67%11)*.17,46);
      c.fillText('CR  •  31 OCT 99',14,156);
    }),.53);
    function skid(x,z,count){
      for(let i=0;i<count;i++){
        const y=g+i*.144;
        for(const k of [-1,0,1])both(x+.503*k,y+.072,z,.083,.094,1.03,beam);
        for(let k=0;k<8;k++)both(x,y+.131,z+(k-3.5)*.131,1.21,.026,.108,timber);
        for(const k of [-1,0,1])both(x,y+.012,z+k*.437,1.21,.024,.139,timber);
      }
      obstacle(x,z,1.21,1.03);
    }
    function carton(x,y,z,spin){
      const f=frame(x,z,spin);
      f.box(0,y+.169,0,.542,.337,.435,timber);
      f.box(0,y+.339,0,.064,.005,.441,cloth);
      f.box(0,y+.298,.219,.064,.078,.005,cloth);
      f.wall(-.216,y+.063,-.013,y+.187,.22,label);
      for(const side of [-1,1])f.box(side*.258,y+.159,.219,.015,.305,.007,beam);
    }
    skid(-1.06,-8.736,1);skid(-3.87,-15.19,3);
    for(let i=0;i<3;i++)for(let j=0;j<4-i;j++){
      carton(-1.06+(j%2-.5)*.583,g+.144+i*.342,-8.736+(Math.floor(j/2)-.5)*.473,Math.PI+.057*Math.sin(i*8+j));
    }
    // Sorting bench and tape totes. The stock clerk works from the aisle.
    const bench=frame(-5.31,-8.492,Math.PI);
    bench.box(0,.778,0,2.21,.079,.803,timber);
    bench.box(0,.648,0,2.16,.165,.743,metal);
    for(const k of [-1,1])for(const j of [-1,1])
      bench.box(k*.965,.235,j*.289,.069,.681,.076,dark);
    obstacle(-5.31,-8.492,2.2,.803);
    bench.wall(-.62,1.51,.62,1.97,-.451,plaque('RETURNS','SORT BY ROUTE','#7b3024'));
    for(const k of [-1,1]){
      const u=k*.61;
      bench.box(u,.928,0,.675,.224,.46,k<0?blue:green);
      bench.box(u,1.041,0,.705,.045,.491,dark);
      bench.box(u,.959,.235,.146,.036,.009,ink);
      for(let i=0;i<12;i++){
        const a=u+(i-5.5)*.052,b=1.04+Math.cos(i*2.8)*.017;
        bench.box(a,b,-.04,.047,.216,.34,i%3?ink:steelBlue);
        bench.box(a,b+.114,-.056,.038,.013,.21,i%5?white:red);
      }
    }
    // Slatted refuse corral with independent wheel stops and hinged lids.
    const corral=frame(-10.13,-18.55,0);
    corral.wall(-3.57,g,3.57,1.996,0,plank,1.64);
    corral.box(0,2.011,0,7.31,.093,.197,beam);
    for(let k=-3;k<=3;k++)corral.box(k*1.183,.959,.078,.139,2.135,.147,beam);
    obstacle(-10.13,-18.55,7.31,.24);
    for(const side of [-1,1]){
      const x=-10.13+3.56*side;
      for(let j=0;j<21;j++)both(x,.908,-18.486+j*.136,.074,2.032,.129,j%4?timber:beam);
      for(const y of [.279,1.638,1.977])both(x,y,-17.132,.17,.093,2.912,beam);
      obstacle(x,-17.132,.17,2.912);
      post(x,-15.404);
      const bx=-10.13+side*1.52,z=-17.053;
      const bin=frame(bx,z,0),coat=side===1?green:blue;
      bin.box(0,.695,0,2.32,1.225,1.485,coat);
      for(const k of [-1,1]){
        for(const j of [-1,1]){
          bin.box(k*.916,.013,j*.559,.113,.238,.219,ink);
          bin.box(k*.916,.114,j*.559,.134,.091,.241,metal);
        }
        bin.box(k*1.18,.716,0,.207,.216,1.421,coat);
        bin.box(k*1.189,.711,.712,.131,.146,.018,ink);
        bin.box(k*.592,1.377,0,1.147,.14,1.553,dark);
        bin.box(k*.592,1.361,.799,.386,.047,.078,metal);
        for(let j=-2;j<=2;j++)bin.box(k*.592+j*.212,1.469,0,.054,.057,1.421,ink);
      }
      for(const j of [-2,-1,1,2])bin.box(j*.56,.681,.754,.043,1.216,.057,coat);
      for(const y of [.136,1.259])bin.box(0,y,0,2.395,.095,1.545,coat);
      bin.wall(-.443,.588,.443,.914,.75,side===1?plaque('REFUSE','CEDAR RIVER  /  555-0142','#295441'):plaque('CARDBOARD','BREAK BOXES FLAT'));
      obstacle(bx,z,2.537,1.56);
    }
    furnish(corral,'sack',-.124,g,2.724,.94);
    furnish(corral,'sack',.378,g,2.57,.77);
    obstacle(-10.03,-15.881,.921,.57);
    // West side. Keep the meter accessible, connect the cabinet to a pad
    // and roof feed, protect it with posts, and add a condenser on isolators.
    const wall=frame(-7.947,0,-half);
    wall.box(-5.12,g+.057,.332,1.096,.114,.657,curb);
    for(const u of [-5.878,-4.342])post(-8.965,u);
    for(const u of [-5.36,-5.23,-5.10]){
      wall.box(u,1.764,.104,.041,3.137,.044,metal);
      wall.box(u,3.296,.034,.046,.069,.193,dark);
      for(const y of [1.632,2.883])wall.box(u,y,.102,.056,.039,.084,dark);
    }
    wall.box(-4.19,1.341,.052,.323,.505,.094,alloy0);
    wall.box(-4.19,1.426,.141,.201,.218,.105,dark);
    const meter=shown(texture(160,160,c=>{
      c.fillStyle='#d6d2c7';c.fillRect(0,0,160,160);c.fillStyle='#181e23';c.fillRect(9,52,142,36);
      c.font='bold 28px monospace';c.fillText('kWh',54,37);c.fillStyle='#eeede1';c.fillText('8 0 4 2 7',14,80,133);
      c.fillStyle='#4c4440';c.fillRect(21,111,118,8);c.fillStyle='#a13d2a';c.fillRect(74,108,17,13);
    }),.45);
    wall.wall(-4.263,1.344,-4.117,1.508,.197,meter);
    wall.box(-4.19,1.188,.131,.173,.029,.069,red);
    wall.wall(-6.25,1.217,-5.688,1.444,.071,plaque('DANGER','HIGH VOLTAGE','#953922'));
    wall.box(-1.379,g+.052,.453,1.893,.108,.855,curb);
    for(const u of [-1.946,-.827])wall.box(u,g+.144,.493,.12,.084,.702,ink);
    wall.box(-1.379,.523,.474,1.635,.901,.705,metal);
    wall.box(-1.379,1.006,.474,1.707,.069,.76,alloy0);
    wall.box(-1.563,.521,.839,1.158,.681,.041,dark);
    for(let j=0;j<18;j++)wall.box(-1.563,.209+j*.037,.871,1.146,.014,.025,metal);
    wall.box(-.841,.616,.836,.212,.176,.029,white);
    for(const y of [.34,.424])wall.box(-.841,y,.838,.084,.043,.032,ink);
    obstacle(-8.403,-1.379,.856,1.893);
    // Employee break spot, timber seating, an ash can and a paper cup.
    const seat=frame(-8.43,1.97,-half);
    for(const k of [-1,1]){
      seat.box(k*.805,.089,0,.087,.402,.466,dark);
      seat.box(k*.805,.433,-.251,.067,.993,.065,dark);
      seat.box(k*.805,.336,0,.074,.049,.63,metal);
    }
    for(let k=0;k<5;k++)seat.box(0,.38,(k-2)*.108,2.027,.055,.101,timber);
    for(let k=0;k<3;k++)seat.box(0,.593+k*.124,-.22,2.027,.097,.056,timber);
    obstacle(-8.43,1.97,.658,2.027);
    tube(-8.505,.408,2.703,.035,.044,.121,red);
    tube(-8.505,.529,2.703,.047,.047,.012,cloth);
    tube(-8.59,g,3.513,.188,.186,.699,green);
    tube(-8.59,.59,3.513,.201,.192,.067,dark);
    tube(-8.59,.659,3.513,.157,.168,.013,metal);
    obstacle(-8.59,3.513,.398,.398);
    for(const z of [-6.73,7.46]){
      both(-14.81,g+.074,z,1.72,.148,.174,curb);
      for(const x of [-15.41,-14.21])both(x,g+.15,z,.246,.008,.16,yellow);
      obstacle(-14.81,z,1.72,.174);
    }
    const sign=frame(-15.84,.34,half);
    sign.box(0,1.669,.103,1.176,.534,.066,dark);
    sign.wall(-.559,1.423,.559,1.905,.143,plaque('STAFF ONLY','PERMIT REQUIRED','#763421'));
    // Drain set into the low point. Crossbars sit below the lips.
    for(const [x,z] of [[-12.77,.562],[-4.039,-11.294]]){
      both(x,g+.004,z,.721,.009,.519,ink);
      for(const k of [-1,1])both(x+k*.343,g+.013,z,.039,.014,.539,metal);
      for(let j=-5;j<=5;j++)both(x+j*.059,g+.01,z,.019,.013,.509,dark);
    }

    let clock=0,last,clerk;
    const feet=sheet(-5,g+.007,-9.65,.99,.73,shadowMaterial,0,-half);
    feet.renderOrder=1;feet.visible=false;
    function run(cast,seconds,still,eye){
      const dt=Math.min(.125,Math.max(0,seconds-(last??seconds)));last=seconds;
      if(!cast)return;
      const next=clock+dt*(still?.65:1),t=next%23;
      const a=ease(5,10,t),b=ease(16,21,t);
      const x=-4.73+3.62*(a-b),z=-9.647-.325*Math.sin(Math.PI*(a-b));
      const gap=Math.hypot(x-eye.x,z-eye.z);
      if(gap>.571){
        clock=next;
        clerk={x,z,t,d:3.62*(a+b)+7.24*Math.floor(next/23),
          yaw:half*(ease(4.36,5.61,t)-ease(9.4,10.66,t)-ease(15.36,16.61,t)+ease(20.4,21.66,t))};
      }
      if(!clerk||gap>25){feet.visible=false;return;}
      const person=clerk;
      feet.visible=true;feet.position.set(person.x,g+.006,person.z);
      const q=person.t;
      const stride=q>=5&&q<=10?(q-5)/5:q>=16&&q<=21?(q-16)/5:0;
      const speed=gap>.571?4.344*stride*(1-stride):0;
      const bin=q<5||q>=21;
      cast.person(3,person.x,g,person.z,person.yaw,person.d,speed,false,.985,seconds,0,-1,
        bin?q+1:q>10&&q<16?q-10:0,{slot:'Receiving',costume:12,staff:true,
          fabric:['#3e577c','#303638','#3e281e','#deaf8a'],rain:showers.value,still,
          target:bin?[-4.728,1.14,-8.764]:[-1.078,1.081,-9.164]});
    }
    return {run,blocked(x,z){
      return (x<7&&z<8.3&&solids.some(([u,v,w,d])=>Math.abs(u-x)<w&&Math.abs(v-z)<d))||
        !!clerk&&Math.hypot(x-clerk.x,z-clerk.z)<.428;
    }};
  }

  // The wash is closed at the rear. Customers drive forwards to opposite
  // holding spaces, then reverse in. Measure each arc at the rear axle.
  const radius=4.06,turnZ=-10.97,cx=22.83,cz=-20.53;
  const customers=[
    {name:'civic',side:-1,back:1.409,front:1.225,r:.302,seat:-.114,track:.35,dress:10,colour:'#ad8737'},
    {name:'bmw',side:1,back:1.173,front:1.411,r:.307,seat:.041,track:.357,dress:4,colour:'#673856'}
  ];
  const apron=z=>-.108+.176*clamp((-14.73-z)/.86);
  function route(index,progress){
    const {side,back,front}=customers[index],start=cz-back;
    const length=turnZ-start+half*radius;
    const travel=progress*length,arc=Math.max(0,travel-(turnZ-start)),theta=arc/radius;
    const x=cx+side*(radius*(1-Math.cos(theta))+back*Math.sin(theta));
    const z=Math.min(start+travel,turnZ)+radius*Math.sin(theta)+back*Math.cos(theta);
    const nose=apron(z+front),tail=apron(z-back);
    const slope=(nose-tail)/(back+front);
    const steer=side*Math.atan((front+back)/radius)*ease(-.76,.72,travel-turnZ+start)*(1-ease(length-.8,length,travel));
    return {x,z,y:tail+slope*back,pitch:Math.atan(slope),yaw:-half+side*theta,travel,steer};
  }
  function program(t,index){
    const local=t%42,current=Math.floor(t/42)%2===index;
    return route(index,current?ease(19.5,29,local):1-ease(31,41.5,local));
  }
  function nearCar(p,x,z,margin=0){
    const c=Math.cos(p.yaw),s=Math.sin(p.yaw),u=x-p.x,v=z-p.z;
    return Math.abs(c*u-s*v)<2.47+margin&&Math.abs(s*u+c*v)<1.231+margin;
  }

  // Split only complete connected wheel islands on these moving copies.
  // Trim in the same material stays put, and parked shells keep their GLBs.
  function wheels(T,own,model,spec){
    const items=[],pivots=[];
    for(const m of model.children.slice()){
      if(!m.isMesh||!m.geometry.index||(m.name!=='Wheel fittings'&&!['parts','Tire_MAT.001'].includes(m.material.name)))continue;
      const g=m.geometry,p=g.attributes.position,ids=g.index.array;
      const bands=new Uint8Array(p.count),pieces=[[],[],[],[],[]];
      for(let i=0;i<p.count;i++){
        const x=p.getX(i),y=p.getY(i),z=p.getZ(i);
        if(Math.abs(z)>.535&&Math.hypot(x-(x>0?spec.front:-spec.back),y-spec.r)<spec.r+.013)
          bands[i]=1+(x>0?0:2)+(z<0?0:1);
      }
      // Grow the rejection mask through bodywork touching the arch.
      let dirty=true;
      while(dirty){
        dirty=false;
        for(let i=0;i<ids.length;i+=3){
          const a=ids[i],b=ids[i+1],c=ids[i+2];
          if(bands[a]!==bands[b]||bands[b]!==bands[c]){
            bands[a]=bands[b]=bands[c]=0;dirty=true;
          }
        }
      }
      for(let i=0;i<ids.length;i++)pieces[bands[ids[i]]].push(ids[i]);
      if(pieces[0].length===ids.length)continue;
      function subset(list){
        const part=own(new T.BufferGeometry());
        for(const [k,v] of Object.entries(g.attributes))part.setAttribute(k,v);
        part.setIndex(list);return part;
      }
      m.geometry=subset(pieces[0]);m.visible=!!pieces[0].length;
      for(let i=1;i<=4;i++){
        if(!pieces[i].length)continue;
        const axle=i<=2?spec.front:-spec.back,track=(i%2?-1:1)*.74;
        const mesh=new T.Mesh(subset(pieces[i]),m.material);
        if(!pivots[i])pivots[i]=new T.Group();
        const wheel=pivots[i];
        wheel.name='Wash wheel '+i;wheel.position.set(axle,spec.r,track);
        mesh.position.copy(wheel.position).negate();wheel.add(mesh);
        if(wheel.parent)continue;
        model.add(wheel);
        items.push({wheel,front:i<=2,track});
      }
    }
    return p=>{
      const tangent=Math.tan(p.steer);
      for(const {wheel,front,track} of items){
        const inside=1+track*tangent/(spec.front+spec.back);
        wheel.rotation.set(0,front?Math.atan2(tangent,inside):0,-p.travel/spec.r,'YXZ');
      }
    };
  }

  function wash({T,own,rig,sheet,shadowMaterial,texture,shown,frame,dark}){
    // Four incandescent legends in one sign. Change the UV window only
    // when the timer advances, never redraw or re-upload a canvas per frame.
    const strip=texture(512,512,(c,w)=>{
      const labels=['SOAP','RINSE','EXIT','BACK IN'];
      for(let i=0;i<4;i++){
        const y=128*i;
        c.fillStyle='#161e20';c.fillRect(0,y,w,128);
        c.font='900 93px Arial';c.textAlign='center';
        c.fillStyle=['#ffe1a0','#c4f8ff','#98f06b','#ffb447'][i];
        c.fillText(labels[i],w/2,y+99,w-68);
        c.fillStyle='#080f1844';for(let j=0;j<128;j+=5)c.fillRect(0,y+j,w,1);
      }
    });
    strip.repeat.y=.25;
    const sign=frame(22.96,-16.96,0);
    sign.box(0,2.704,0,1.265,.382,.103,dark);
    for(const x of [-.42,.42])sign.box(x,3.023,0,.037,.282,.037,dark);
    sign.wall(-.601,2.553,.601,2.855,.059,shown(strip,1.25));
    const cars=[],feet=sheet(24.54,.077,-17.66,1.11,.72,shadowMaterial,0,-half);
    feet.renderOrder=1;feet.visible=false;
    let elapsed=0,previous,started=false;
    const person=(x,z)=>Math.hypot(x-24.54,z+17.66)<.51||Math.hypot(x-24.18,z+18.16)<.51;
    function install(car,name){
      const index=customers.findIndex(p=>p.name===name),spec=customers[index];
      const roll=wheels(T,own,car,spec);
      const shadow=sheet(cx,.093,cz,3.03,5.47,shadowMaterial,0,-half);
      car.name=index?'Bay 03 BMW':'Bay 03 Civic';
      const targets=[];car.traverseVisible(o=>{if(o.isMesh)targets.push(o);});
      shadow.renderOrder=1;car.visible=shadow.visible=false;rig.add(car);
      cars[index]={car,spec,targets,roll,shadow};
    }
    function tick(cast,seconds,still,eye){
      const dt=Math.min(.125,Math.max(0,seconds-(previous??seconds)));previous=seconds;
      if(!cast||!cars[0]||!cars[1])return;
      // Do not put a new customer around somebody already in the bay.
      if(!started&&person(eye.x,eye.z))return;
      const candidate=elapsed+dt*(still?.65:1);
      let waiting=false;
      for(let i=0;i<2;i++){
        const p=program(candidate,i),old=cars[i].pose;
        if(!started&&nearCar(p,eye.x,eye.z,.03))return;
        if(old&&p.travel!==old.travel&&nearCar(p,eye.x,eye.z,.075))waiting=true;
      }
      if(!waiting)elapsed=candidate;
      const index=Math.floor(elapsed/42)%2,phase=elapsed%42;
      for(let i=0;i<2;i++){
        const entry=cars[i],{car,shadow,roll,spec}=entry;
        const p=entry.pose=program(elapsed,i);
        car.visible=shadow.visible=true;
        car.position.set(p.x,p.y,p.z);car.rotation.set(0,p.yaw,p.pitch,'YXZ');
        roll(p);
        shadow.position.set(p.x,apron(p.z)+.025,p.z);shadow.rotation.z=p.yaw+half;
        const c=Math.cos(p.yaw),s=Math.sin(p.yaw);
        if(Math.hypot(eye.x-p.x,eye.z-p.z)<26){
          cast.person(i?1:3,p.x+c*spec.seat-s*spec.track,p.y-.375,p.z-s*spec.seat-c*spec.track,
            p.yaw+half,0,0,false,.874,seconds,1,-1,0,
            {slot:'Wash '+spec.name,costume:spec.dress,steering:p.steer,still,
              fabric:[spec.colour,'#303030','#614329','#e9b38c']});
        }
      }
      started=feet.visible=true;
      strip.offset.y=phase<9.3?.75:phase<18.75?.5:phase<30?.25:0;
      const soap=phase<9.33;
      const pressure=soap?ease(.39,1.02,phase)*(1-ease(8,8.67,phase)):
        ease(9.7,10.18,phase)*(1-ease(16.51,17.35,phase));
      const rest=ease(17.18,19.26,phase)*(1-ease(40.82,42,phase));
      return {phase,soap,pressure,rest,t:elapsed,targets:cars[index].targets};
    }
    return {install,tick,blocked(x,z){
      return started&&(person(x,z)||cars.some(e=>nearCar(e.pose,x,z)));
    }};
  }
  window.GosterCedarService=Object.freeze({parked,lamps,paint,yard,wash,program,nearCar});
})();
