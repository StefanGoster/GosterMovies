/* Street-facing joinery, period graphics and backlit acrylic. */
(() => {
  'use strict';
  const shops=[
    ['PIZZA HUT','11 AM – 11 PM','PAN PIZZA','$9.99','Two toppings • Large','Lunch buffet 11–2','#973328','#efbd70'],
    ['TACO TIME','10 AM – 10 PM','TACO PLATE','$3.49','With rice and beans','Crisp beef taco  99¢','#15513e','#ffbb4d'],
    ['TOWER RECORDS','9 AM – MIDNIGHT','NEW CDs','$11.99','Every Tuesday','Import vinyl in back','#2a2427','#ffd73c'],
    ['MAYTAG','OPEN 24 HOURS','WASH  •  DRY','75¢','Drying  25¢ / 10 min','Change inside','#16406c','#b0e1ed'],
    ['KODAK','9 AM – 8 PM','DOUBLE PRINTS','FREE','With any 35mm roll','Same-day pickup','#903126','#ffc336'],
    ['ACE HARDWARE','8 AM – 7 PM','KEYS CUT','99¢','While you wait','Brass house keys','#83221b','#dfcea8'],
  ];
  function paint(c) {
    let seed=122;
    const r=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
    const rect=(x,y,w,h,s)=>{c.fillStyle=s;c.fillRect(x,y,w,h)};
    const type=(text,x,y,sz,width,ink='#fff2d7',font='Arial')=>{
      c.font='900 '+sz+'px '+font;c.textBaseline='middle';c.textAlign='center';c.fillStyle=ink;c.fillText(text,x,y,width);
    };
    const ring=(x,y,R,s)=>{c.fillStyle=s;c.beginPath();c.arc(x,y,R,0,Math.PI*2);c.fill()};
    const dark='#211e1d',paper='#f3e9cc';
    shops.forEach(([name,hours,title,price,caption,extra,bg,ink],i)=>{
      c.save();c.translate(i*320,0);
      rect(0,0,320,450,paper);rect(8,8,304,434,bg);
      rect(16,16,288,418,paper);rect(16,16,288,86,bg);type(name,160,58,38,262,ink);
      type(title,160,151,46,262,bg);
      rect(34,188,252,3,bg);type(price,160,260,95,251,bg,'Georgia');
      type(caption,160,338,24,270,dark);rect(16,374,288,60,bg);type(extra,160,404,23,263,ink);
      rect(0,454,320,185,'#191d20');type('H O U R S',160,485,31,276,ink);
      type(hours,160,541,34,282);type(i===4?'24 HR PICKUP SLOT':'SEVEN DAYS A WEEK',160,600,19,264);
      rect(0,644,320,102,bg);
      type(['DINE IN   •   TAKE OUT','FRESH DAILY','CDs   •   TAPES   •   LPs','COIN LAUNDRY','FILM   •   PROCESSING','TOOLS   •   PAINT'][i],160,697,31,289,paper);
      for(let k=0;k<870;k++)rect(318*r(),r()*740,r()*2+.5,r()*3+.2,k%3?'#2c1f151d':'#ffffed22');
      c.restore();
    });
    // A real glazed drum, the change slot and safety sticker.
    const bright='#efede6';
    rect(0,750,360,480,'#c5c6c0');rect(6,756,348,466,'#dadbd4');
    rect(20,772,320,79,'#263141');type('MAYTAG',94,810,25,126,bright);
    rect(188,775,74,69,'#afb1ac');rect(194,789,53,11,dark);
    ring(298,809,28,'#d1cbbc');ring(298,809,21,'#525861');
    for(const [R,s] of [[157,'#696862'],[152,'#b7b6af'],[144,bright],[133,'#898e8d'],[128,'#39414a'],[119,'#15191d']])ring(180,1026,R,s);
    const g=c.createLinearGradient(62,942,240,1084);
    g.addColorStop(0,'#8fa4b6');g.addColorStop(.4,'#393e42');g.addColorStop(.42,'#1c2025');g.addColorStop(1,'#101216');
    ring(180,1026,107,g);rect(309,963,27,123,'#dfe0d8');type('75¢    QUARTERS ONLY',180,1201,16,210,dark);
    // Individual LP sleeves and merchandise labels in the windows.
    const palette=['#302d36','#b34928','#276569','#223858','#7a2921','#b19038'];
    for(let i=0;i<6;i++){
      const x=370+250*i;
      rect(x,750,242,242,palette[i]);ring(x+120,857,85,'#12161c');
      for(let k=0;k<9;k++) {c.lineWidth=1;c.beginPath();c.arc(x+120,857,44+k*4,0,6.29);c.strokeStyle='#414648';c.stroke()}
      ring(x+120,857,34,palette[(i+2)%6]);ring(x+120,857,6,paper);
      type(['THE SOUND','OCTOBER','JET LAG','ECHOES','SOUL CITY','IN STEREO'][i],x+121,953,28,218);
      rect(x,1000,243,210,paper);rect(x,1023,243,117,palette[i]);
      type(['SATIN','MATTE','PRIMER','GLOSS','OAK','LATEX'][i],x+121,1083,48,217);
      type('INTERIOR  •  1 GAL',x+121,1170,19,215,dark);
    }
    rect(0,1235,554,128,'#f3bc32'); type('Kodak',116,1295,66,205,'#ab2821');type('GOLD   200',378,1297,42,268,dark);
    rect(560,1235,700,128,'#3a3024');type('ENVELOPE PICKUP    •    24 HOURS',910,1298,41,643);
    rect(1268,1235,448,128,paper);type('P U L L',1492,1297,78,410,dark);
    rect(1724,1235,191,128,'#164536');type('EXIT',1820,1298,62,160);
  }

  function build(options) {
    const {THREE,own,texture,sun,riverHour,strip,models,pictured,units,reach,wide,quad,shown,materials}=options;
    const {metal,dark,alloy0,beam,timber,ink,curb,stone}=materials;
    const box=strip.box;
    const circuit={value:0};
    // One schedule shared by opaque prints, lights, the pane and each
    // illuminated fascia. Fade over two game minutes, with the laundry 24/7.
    function timed(mat,type='room') {
      const effect={
        room:'outgoingLight *= mix(0.085, 0.94 - 0.21 * plazaSun, isOpen);',
        letters:'outgoingLight *= mix(0.18 + 0.52 * plazaSun, 1.18 - 0.32 * plazaSun, isOpen);',
        glow:'outgoingLight *= mix(0.045,1.28,isOpen);',
        neon:'outgoingLight *= isOpen; diffuseColor.a *= isOpen;',
        glass:'outgoingLight += vec3(0.012,0.018,0.021); diffuseColor.a = mix(0.87 - .08*plazaSun,0.23 + 0.045*plazaSun,isOpen);',
      }[type];
      mat.customProgramCacheKey=()=> 'cedarShop'+type;
      mat.onBeforeCompile=shader=>{
        shader.uniforms.circuit=circuit;shader.uniforms.cedarHour=riverHour;shader.uniforms.plazaSun=sun;
        shader.vertexShader='varying float shopX;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nshopX=position.x;');
        shader.fragmentShader='varying float shopX; uniform float cedarHour, plazaSun, circuit;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',[
          'float a=floor((21.9-shopX)/6.3);',
          'vec2 times = a < 0.5 ? vec2(11.,23.) : a<1.5 ? vec2(10.,22.) : a<2.5 ? vec2(9.,24.) : a<3.5 ? vec2(-1.,25.) : a<4.5 ? vec2(9.,20.) : vec2(8.,19.);',
          'float isOpen=smoothstep(times.x-.034,times.x,cedarHour)*(1.-smoothstep(times.y-.034,times.y,cedarHour));',
          type==='glass'?'isOpen=max(isOpen,circuit);':'',
          effect,'#include <opaque_fragment>'
        ].join('\n'));
      };
      return mat;
    }
    materials.window_.side=THREE.DoubleSide;
    timed(materials.window_,'glass');
    const atlas=texture(1920,1368,paint);
    const printing=shown(atlas,.77),inside=timed(shown(atlas,.79));
    const face=(x,y,z,w,h,a,b,d,e,mat=printing)=>{
      const p=(u,v)=>strip.at(x+u*w,y+v*h,z);
      quad([p(-.5,-.5),p(.5,-.5),p(.5,.5),p(-.5,.5)],[[a,b+e],[a+d,b+e],[a+d,b],[a,b]].map(([s,t])=>[s/1920,1-t/1368]),mat);
    };
    // A single filtered tube atlas keeps the six hanging signs in one draw.
    const bulbs=texture(1536,448,c=>{
      const labels=['CARRY OUT','Open','VINYL','24 HRS','1 HOUR','KEYS CUT'];
      const tints=['#fb4033','#32ff98','#ff4c3d','#38efff','#ffbb18','#ff5132'];
      labels.forEach((label,i)=>{
        c.save();c.translate(i%3*512+256,Math.floor(i/3)*224+112);
        c.beginPath();c.rect(-254,-110,508,220);c.clip();
        c.lineCap='round';c.lineJoin='round';
        const trace=(colour,draw)=>{
          for(const [line,blur] of [[10,24],[7,8],[3,1]]){
            c.strokeStyle=blur===1?'#fff4cf':colour;
            c.shadowColor=colour;c.shadowBlur=blur;c.lineWidth=line;
            c.beginPath();draw();c.stroke();
          }
        };
        const mark=tints[i];
        trace(mark,()=>{
          if(i===1)c.ellipse(0,0,213,82,0,0,2*Math.PI);
          if(i===0){c.moveTo(-192,-45);c.lineTo(-117,-50);c.lineTo(-86,-84);c.lineTo(86,-84);c.lineTo(117,-50);c.lineTo(192,-45);c.moveTo(-190,74);c.lineTo(190,74);}
          if(i===2||i===3){
            c.arc(-143,0,68,0,2*Math.PI);c.moveTo(-125,0);c.arc(-143,0,18,0,2*Math.PI);
            if(i===3){c.moveTo(-202,16);c.bezierCurveTo(-176,-29,-114,60,-85,4);}
          }
          if(i===4){c.rect(-209,-76,418,152);for(let j=-178;j<200;j+=47)for(const y of [-56,56]){c.moveTo(j,y);c.lineTo(j+16,y);}}
          if(i===5){c.arc(-140,-55,28,0,2*Math.PI);c.moveTo(-110,-55);c.lineTo(163,-55);c.lineTo(163,-27);c.lineTo(133,-27);c.lineTo(133,-45);c.lineTo(109,-45);c.lineTo(109,-25);}
        });
        c.textAlign='center';c.textBaseline='middle';
        c.font=i===1?'italic bold 126px Georgia':'bold '+[80,0,96,95,79,86][i]+'px Arial';
        const loop=i===2||i===3;
        trace(['#ffc373','#ff563f','#ffda33','#48a6ff','#ff5536','#ff9922'][i],()=>{
          c.strokeText(label,loop?74:0,[19,-3,3,4,3,36][i],loop?278:364);
        });
        c.restore();
      });
    });
    const light=timed(shown(bulbs,1.12,{transparent:true,depthWrite:false}),'neon');
    // Wrap every pier as a continuous sleeve. A reduced copy of the
    // fieldstone scan gives the beds of mortar shallow physical relief.
    const profile=document.createElement('canvas');
    profile.width=profile.height=96;
    const pc=profile.getContext('2d');
    pc.drawImage(stone.map.image,0,0,96,96);
    const samples=pc.getImageData(0,0,96,96).data;
    const relief=(u,v)=>{
      const x=Math.floor((u-Math.floor(u))*96),y=95-Math.floor((v-Math.floor(v))*96);
      return samples[(x+y*96)*4+1]/255;
    };
    const sides=options.light?11:20,rows=options.light?15:28;
    const xyz=[],uvs=[],indices=[];
    function pier(l,id){
      const width=sides*4,offset=xyz.length/3;
      for(let j=0;j<=rows;j++)for(let k=0;k<=width;k++){
        const face=Math.floor(k/sides)%4,q=2*(k%sides)/sides-1,t=j/rows;
        const x=[-1,q,1,-q][face],z=[q,1,-q,-1][face];
        const u=id*.381+k/width*2,v=id*.269+t*.694;
        const h=relief(u,v);
        const radius=(.27+.026*Math.min(1,h*1.81))/(Math.abs(x)**12+Math.abs(z)**12)**(1/12);
        xyz.push(...strip.at(l+x*radius,.184+.773*t,2.15+z*radius));
        uvs.push(u,v);
        if(k<width&&j<rows){
          const a=offset+k+j*(width+1),b=a+width+1;
          indices.push(a,a+1,b,a+1,b+1,b);
        }
      }
    }
    units.forEach(([name,color,kind,wall,photo],i)=>{
      const l=-reach+i*wide,u=l+wide/2,r=l+wide,bay=(wide-.2)/4,door=l+.1+1.5*bay;
      if(i===4){
        box(l+.79,.852,.17,.72,.515,.245,metal);box(l+.79,.854,.303,.64,.425,.029,dark);
        face(l+.79,.962,.32,.596,.103,560,1235,700,128);
        box(l+.79,.806,.337,.52,.047,.084,metal);
        box(l+.79,.782,.327,.487,.034,.041,ink);
      }
      face(door,2.415,.115,.854,.274,i*320,644,320,102);
      for(const side of [-1,1]) {
        const x=side<0?l+.1:r-.1;
        box(x,.657,.107,.08,.094,.062,metal);
        for(const y of [.84,2.07,2.46])box(x,y,.104,.014,.014,.01,alloy0);
      }
      const posterX=(i===5||i===3||i===2)?l+.83:r-.84;
      box(posterX,1.474,-.019,.598,.812,.018,ink);
      face(posterX,1.474,-.007,.565,.78,i*320,0,320,450,inside);
      face(posterX,1.474,-.031,-.565,.78,i*320,0,320,450,printing);
      for(const e of [-1,1])box(posterX+e*.211,2.029,-.019,.005,.324,.005,dark);
      const nx=i===2?r-.86:u+.826;
      const sy=[1.82,1.89,1.76,1.83,1.94,1.79][i], sw=[1.02,.754,.96,1.056,.86,.928][i], sh=sw*.419;
      for(const e of [-1,1]){
        const hang=2.25-sy-sh/2,px=nx+e*sw*.357;
        box(px,2.25-hang/2,-.086,.006,hang,.006,metal);
        box(px,sy+sh/2,-.086,.031,.032,.028,alloy0);
        box(nx,sy+e*sh/2,-.089,sw+.008,.011,.04,metal);
      }
      box(nx,sy,-.095,sw,sh,.032,ink);
      face(nx,sy,-.116,-sw*.94,sh*.85,i*320,644,320,102,printing);
      const s=i%3/3,b=1-Math.floor(i/3)*.5;
      const corners=[[-1,-1],[1,-1],[1,1],[-1,1]];
      quad(corners.map(([x,y])=>strip.at(nx+x*sw*.5,sy+y*sh*.5,-.061)),
        corners.map(([x,y])=>[s+(x<0?.002:.331),b-(y<0?.495:.005)]),light);
      // Metal returns and narrow rain cap around a shaped light box.
      const logo=models?.picture('sign-'+photo);
      const ratio=logo?logo.width/logo.height:6.5;
      const w=Math.min(4.46,.881*ratio),h=w/ratio;
      const mat=logo?timed(shown(pictured('sign-'+photo),1,{transparent:true,depthWrite:false}),'letters'):
        timed(shown(texture(672,128,(ctx,W,H)=>{ctx.fillStyle=color;ctx.font='900 68px Arial';ctx.textBaseline='middle';ctx.textAlign='center';ctx.fillText(name,W/2,H/2,W*.95)}),1,{transparent:true,depthWrite:false}),'letters');
      strip.wall(u-w/2,3.82-h/2,u+w/2,3.82+h/2,2.695,mat);
      box(u,3.82,2.604,w+.105,h+.087,.158,dark);
      for(const e of [-1,1])box(u,3.82+e*(h/2+.037),2.688,w+.137,.021,.049,metal);
      box(u,3.82,2.471,4.85,1.093,.101,beam);
      for(let j=0;j<5;j++)box(u,3.414+.204*j,2.53,4.784,.187,.034,timber);
      for(const e of [-1,1])box(u+e*2.416,3.82,2.549,.053,1.075,.061,metal);
      box(u,4.392,2.608,4.985,.046,.448,dark);
      // Painted metal drip edge and a timber soffit backing the elevated sign.
      box(u,3.24,2.455,wide,.105,.196,beam);
      for(const a of [-1.62,1.62])box(u+a,3.004,1.2,.45,.033,.47,dark);
    });
    // Share the milled post section, washers and hex bolts along the arcade.
    const handles=new THREE.Object3D(),n=units.length+1;
    const cross=new THREE.Shape();
    const half=.5,flat=.458;
    cross.moveTo(-flat,-half);
    for(const point of [[flat,-half],[half,-flat],[half,flat],[flat,half],[-flat,half],[-half,flat],[-half,-flat]])
      cross.lineTo(...point);
    cross.closePath();
    const section=new THREE.ExtrudeGeometry(cross,{depth:1,bevelEnabled:false});
    section.translate(0,0,-.5);section.rotateX(-Math.PI/2);
    function batch(name,g,m,count){
      const mesh=own(new THREE.InstancedMesh(own(g),m,count));
      mesh.name=name;options.scene.add(mesh);
      let k=0;
      return (x,y,z,w,h,d,tilt=0)=>{
        handles.position.set(...strip.at(x,y,z));
        handles.rotation.set(tilt,0,0);
        handles.scale.set(w,h,d);
        handles.updateMatrix();
        mesh.setMatrixAt(k++,handles.matrix);
      };
    }
    const post=batch('Chamfered cedar posts',section,timber,n*(options.light?1:2));
    const washer=batch('Post washers',new THREE.CylinderGeometry(1,1,1,14),metal,n*12);
    const bolt=batch('Anchor bolts',new THREE.CylinderGeometry(.91,1,1,6),alloy0,n*12);
    for(let i=0;i<=units.length;i++) {
      const l=-reach+i*wide;
      post(l,1.996,2.15,.216,1.962,.216);
      if(!options.light)post(l,options.ground*2-1.996,2.15,.216,1.962,.216);
      box(l,2.948,2.15,.492,.136,.424,beam);
      box(l,2.83,2.15,.325,.1,.323,metal);
      box(l,1.12,2.15,.254,.14,.255,dark);
      box(l,.145,2.15,.616,.084,.611,curb);
      box(l,1.023,2.15,.644,.078,.647,curb);
      box(l,.969,2.15,.598,.031,.603,metal);
      pier(l,i);
      box(l,1.068,2.15,.329,.019,.329,metal);
      for(const a of [-.137,.137])for(const b of [-.137,.137]){
        washer(l+a,1.08,2.15+b,.018,.006,.018);
        bolt(l+a,1.091,2.15+b,.011,.016,.011);
      }
      for(const e of [-1,1]){
        for(const y of [1.137,2.828]){
          for(const end of [-1,1]){
            const reach=y<2?.1275:.1615;
            washer(l+e*.064,y,2.15+end*(reach+.003),.024,.006,.024,-end*Math.PI/2);
            bolt(l+e*.064,y,2.15+end*(reach+.015),.015,.019,.015,-end*Math.PI/2);
          }
        }
      }
    }
    const jacket=own(new THREE.BufferGeometry());
    jacket.setAttribute('position',new THREE.Float32BufferAttribute(xyz,3));
    jacket.setAttribute('uv',new THREE.Float32BufferAttribute(uvs,2));
    jacket.setIndex(indices);jacket.computeVertexNormals();
    const piers=new THREE.Mesh(jacket,stone);
    piers.name='River rock • arcade piers';
    options.scene.add(piers);
    return window.GosterTenants?.build({...options,circuit});
  }
  window.GosterShops={build};
})();
