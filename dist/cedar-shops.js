/* Cedar River tenant fit-outs. Shared print sheets, backlit acrylic,
   interior perspective boxes and storefront joinery. */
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

  function build({THREE,own,texture,sun,riverHour,strip,models,pictured,units,reach,wide,deep,quad,shown,interior,neon,materials}) {
    const {metal,dark,alloy0,warm,beam,timber,ink,cloth,chromed,oak,redSeat,mustard,plaster,teal,curb,stone,plank}=materials;
    const T=THREE;
    const box=strip.box;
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
        shader.uniforms.cedarHour=riverHour;shader.uniforms.plazaSun=sun;
        shader.vertexShader='varying float shopX;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nshopX=position.x;');
        shader.fragmentShader='varying float shopX; uniform float cedarHour, plazaSun;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',[
          'float a=floor((21.9-shopX)/6.3);',
          'vec2 times = a < 0.5 ? vec2(11.,23.) : a<1.5 ? vec2(10.,22.) : a<2.5 ? vec2(9.,24.) : a<3.5 ? vec2(-1.,25.) : a<4.5 ? vec2(9.,20.) : vec2(8.,19.);',
          'float isOpen=smoothstep(times.x-.034,times.x,cedarHour)*(1.-smoothstep(times.y-.034,times.y,cedarHour));',
          effect,'#include <opaque_fragment>'
        ].join('\n'));
      };
      return mat;
    }
    timed(materials.window_,'glass');
    const atlas=texture(1920,1368,paint);
    const printing=shown(atlas,.77),inside=timed(shown(atlas,.79));
    const face=(x,y,z,w,h,a,b,d,e,mat=printing)=>{
      const p=(u,v)=>strip.at(x+u*w,y+v*h,z);
      quad([p(-.5,-.5),p(.5,-.5),p(.5,.5),p(-.5,.5)],[[a,b+e],[a+d,b+e],[a+d,b],[a,b]].map(([s,t])=>[s/1920,1-t/1368]),mat);
    };
    const ceiling=timed(own(new T.MeshBasicMaterial({color:'#fcf2dd'})),'glow');
    const light=timed(shown(texture(512,224,neon),1.4,{transparent:true,depthWrite:false}),'neon');
    const whole=[[0,0],[1,0],[1,1],[0,1]];
    const pin=(x,y,z)=>strip.at(x,y,z);
    // Unlike screen-space room projections, these five planes occupy a fixed
    // volume. The image folds continuously onto the four returns, while
    // physical foreground objects and window frames provide parallax.
    function room(i,u,l,r,photo,kind,wall) {
      const source=models?.picture('in-'+photo);
      const map=source?pictured('in-'+photo):texture(768,288,interior(kind,wall,31+i*7));
      const mat=timed(shown(map,.98));
      const left=l+.088,right=r-.088,low=.111,high=2.858;
      const outer=[[left,low],[right,low],[right,high],[left,high]];
      const crop=source?Math.max(0,.5-.5*(right-left)/(high-low)*source.height/source.width):0;
      const uv=(t)=>whole.map(([s,v])=>[crop+(t+s*(1-2*t))*(1-2*crop),t+v*(1-2*t)]);
      const front=outer.map(([x,y])=>pin(x,y,-1.23)),back=outer.map(([x,y])=>pin(x,y,-deep+.025));
      const near=uv(0),far=uv(.102);
      quad(back,far,mat);
      // Keep the real floor beneath the displays, not the photographed
      // counters and seats that reach the bottom of some source images.
      for(let k=1;k<4;k++) {
        const j=(k+1)%4;
        quad([front[k],front[j],back[j],back[k]],[near[k],near[j],far[j],far[k]],mat);
      }
      for(const side of [-1,1]) {
        const a=side<0?left:right;
        for(const h of [.14,.77,2.37])box(a,h,-.61,.058,.052,1.23,h===.77?oak:ink);
      }
      for(const d of [-.35,-.95]){
        for(const a of [-1.92,0,1.92]) {
          box(u+a,2.85,d,1.27,.036,.46,metal);
          quad([pin(u+a-.58,2.829,d-.2),pin(u+a+.58,2.829,d-.2),pin(u+a+.58,2.829,d+.2),pin(u+a-.58,2.829,d+.2)],whole,ceiling);
        }
        box(u,2.868,d+.29,wide-.14,.012,.019,metal);
      }
    }
    // Faceted turned shapes share the existing material batches.
    function round(x,y,z,r0,r1,h,mat,n=12) {
      const at=(k,high)=>pin(x+(high?r1:r0)*Math.cos(6.283185*k/n),y+(high?h:0),z+(high?r1:r0)*Math.sin(6.283185*k/n));
      for(let k=0;k<n;k++) {
        quad([at(k+1,false),at(k,false),at(k,true),at(k+1,true)],whole,mat,false);
        quad([at(k,true),pin(x,y+h,z),pin(x,y+h,z),at(k+1,true)],whole,mat,false);
      }
    }
    function display(i,l,r) {
      const counter=(x,w,t,depth=-.62,h=.91)=>{
        box(x,h/2+.04,depth,w,h-.14,.61,oak);
        box(x,h-.089,depth,w+.012,.054,.632,ink);
        box(x,h-.026,depth,w+.04,.052,.66,t);
        for(const a of [-.38,0,.38])box(x+a*w,h/2,depth+.311,.018,h-.18,.019,ink);
      };
      if(i<2) {
        for(const x of [l+.92,r-1.55]) {
          const z=-.71;
          box(x,.81,z,.92,.045,.78,i?oak:cloth);box(x,.78,z,.91,.027,.77,ink);
          box(x,.458,z,.096,.62,.096,chromed);box(x,.14,z,.53,.049,.5,ink);
          for(const s of [-1,1]) {
            const bx=x+s*.655,seat=i?teal:redSeat;
            box(bx,.347,z,.36,.382,.83,seat);box(bx,.54,z,.39,.083,.85,seat);
            box(bx+s*.166,.82,z,.11,.79,.854,seat);
            box(bx+s*.166,1.211,z,.12,.033,.865,oak);
            for(const y of [.715,.91,1.097])box(bx+s*.166,y,z+.431,.091,.006,.009,ink);
          }
          box(x+.22,.918,z,.124,.178,.112,chromed);box(x+.22,.917,z+.06,.087,.018,.016,ink);
          for(const d of [-.19,-.08]){
            round(x+d,.832,z,.033,.025,.12,d===-.19?redSeat:mustard,8);
            round(x+d,.952,z,.022,.006,.048,cloth,8);
          }
          box(x,2.51,z,.012,.69,.012,ink);
          round(x,2.044,z,.238,.086,.172,i?teal:redSeat);
          round(x,2.026,z,.245,.237,.023,mustard);
          round(x,2.015,z,.194,.194,.011,ceiling);
        }
      }
      if(i===2) {
        counter(l+.86,1.31,ink,-.55,.93);counter(r-1.58,2.56,ink,-.63,.93);
        for(let k=0;k<6;k++) {
          const x=r-2.34+k*.318;
          box(x,1.01,-.633,.305,.16,.59,ink);
          for(let j=0;j<5;j++)box(x,1.102+.025*j,-.407-.083*j,.292,.276,.023,j===3?cloth:ink);
          face(x,1.111,-.392,.293,.267,370+k*250,750,242,242,inside);
          box(x,1.02,-.33,.315,.055,.033,oak);
        }
      }
      if(i===3) {
        for(const x of [l+.64,l+1.406,r-.585,r-1.35]){
          box(x,.807,-1.55,.739,1.39,.702,cloth);
          box(x,1.512,-1.55,.75,.029,.718,metal);
          face(x,.965,-1.193,.73,1.032,0,750,360,480,inside);
        }
        box(r-1.45,.824,-.666,1.8,.058,.52,cloth);
        for(const e of [-.81,.81])box(r-1.45+e,.46,-.666,.056,.679,.47,metal);
      }
      if(i===4) {
        counter(l+.86,1.23,mustard,-.65,.915);counter(r-1.61,2.42,mustard,-.6,.915);
        for(let k=0;k<7;k++){
          const x=r-2.61+.286*k;
          for(let j=0;j<=k%3;j++) {
            box(x,.948+j*.062,-.335,.261,.061,.106,mustard);
            face(x,.948+j*.062,-.279,.261,.061,0,1235,554,128,inside);
          }
        }
        box(l+.79,.852,.17,.72,.515,.245,metal);box(l+.79,.854,.303,.64,.425,.029,dark);
        face(l+.79,.962,.32,.596,.103,560,1235,700,128);
        box(l+.79,.806,.337,.52,.047,.084,metal);
        box(l+.79,.782,.327,.487,.034,.041,ink);
      }
      if(i===5) {
        for(const x of [l+.39,l+1.46,r-2.7,r-1.62])box(x,1.017,-.829,.042,1.811,.51,metal);
        for(const x of [l+.924,r-2.163])for(let j=0;j<4;j++) {
          const y=.445+j*.402;
          box(x,y,-.829,1.09,.051,.535,oak);
          for(let k=0;k<4;k++){
            const a=x-.384+.256*k;
            round(a,y+.026,-.81,.12,.12,.293,cloth,8);
            round(a,y+.319,-.81,.124,.124,.02,metal,8);
            face(a,y+.173,-.686,.203,.222,370+(k+j)%6*250,1000,243,210,inside);
          }
        }
      }
    }

    units.forEach(([name,color,kind,wall,photo],i)=>{
      const l=-reach+i*wide,u=l+wide/2,r=l+wide,bay=(wide-.2)/4,door=l+.1+1.5*bay;
      room(i,u,l,r,photo,kind,wall);display(i,l,r);
      for(const d of [-.56,.56]) {
        box(door+d,1.172,.105,.013,1.883,.016,metal);
        for(const y of [.558,1.78])box(door+d,y,.123,.036,.106,.034,chromed);
      }
      box(door,.13,.154,1.26,.013,.119,metal);
      box(door+.446,1.4,.119,.091,.235,.027,dark);
      face(door+.446,1.415,.136,.077,.206,0,0,0,0,ink);
      quad([[.408,1.312],[.485,1.312],[.485,1.518],[.408,1.518]].map(([dx,y])=>pin(door+dx,y,.138)),
        [[1268,1235],[1268,1363],[1716,1363],[1716,1235]].map(([x,y])=>[x/1920,1-y/1368]),printing);
      for(const y of [.93,1.3])box(door+.45,y,.145,.042,.04,.088,chromed);
      face(door-.087,1.598,.108,.393,.23,i*320,454,320,185);
      face(door,2.415,.115,.854,.274,i*320,644,320,102);
      for(const side of [-1,1]) {
        const x=side<0?l+.1:r-.1;
        box(x,.657,.107,.08,.094,.062,metal);
        for(const y of [.84,2.07,2.46])box(x,y,.104,.014,.014,.01,alloy0);
      }
      const posterX=(i===5||i===3||i===2)?l+.83:r-.84;
      box(posterX,1.474,-.019,.598,.812,.018,ink);
      face(posterX,1.474,-.007,.565,.78,i*320,0,320,450,inside);
      for(const e of [-1,1])box(posterX+e*.211,2.029,-.019,.005,.324,.005,dark);
      const nx=i===2?r-.86:u+.826;
      for(const e of [-1,1])box(nx+e*.331,2.112,-.074,.005,.277,.005,metal);
      box(nx,1.859,-.095,.913,.337,.032,ink);
      strip.wall(nx-.48,1.669,nx+.48,2.049,-.057,light);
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
    for(let i=0;i<=units.length;i++) {
      const l=-reach+i*wide;
      box(l,1.996,2.15,.216,1.962,.216,timber);
      box(l,2.948,2.15,.492,.136,.424,beam);
      box(l,2.83,2.15,.325,.1,.323,metal);
      box(l,1.12,2.15,.254,.14,.255,dark);
      box(l,.145,2.15,.616,.084,.611,curb);
      box(l,1.023,2.15,.644,.078,.647,curb);
      box(l,.969,2.15,.598,.031,.603,metal);
      for(const e of [-1,1]){
        strip.end(l+e*.28,.183,.958,1.87,2.43,stone,1.5,e);
        const a=pin(l-.28,.183,2.15+e*.28),b=pin(l+.28,.183,2.15+e*.28);
        const c=pin(l+.28,.958,2.15+e*.28),d=pin(l-.28,.958,2.15+e*.28);
        quad(e>0?[a,b,c,d]:[b,a,d,c],[[0,0],[.41,0],[.41,.56],[0,.56]],stone);
        for(const y of [1.137,2.828])box(l+e*.064,y,2.313,.033,.029,.025,alloy0);
      }
    }
  }
  window.GosterShops={build};
})();
