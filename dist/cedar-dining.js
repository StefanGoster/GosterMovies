/* Walk-in tenants at the river end of Cedar Plaza. All distances are in
   metres from each storefront. Prints are created once, alongside the shell. */
(() => {
  'use strict';
  function build({i,bay,box:b,face:f,round:r,block,clue,materials,print,quad,animate,scene,mid,worldZ,own,T,texture,onRewind}) {
    const {metal,dark,alloy0,warm,beam,timber,ink,cloth,chromed,oak,redSeat:red,mustard:gold,plaster,teal}=materials;
    const taco=i===1, music=i===2, seat=taco?teal:red, trim=taco?gold:oak;
    const paper='#ffefcc', black='#1c191c', yellow='#ffd039', wine='#a6221c', pine='#005743';
    const both=[-1,1], tau=2*Math.PI, uv=[[0,0],[1,0],[1,1],[0,1]];
    let seed=321+i;
    const rand=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
    function art(w,h,bg,paint) {
      return print(w,h,c=>{
        const rect=(x,y,w,h,s)=>{c.fillStyle=s;c.fillRect(x,y,w,h)};
        const dot=(x,y,r,s)=>{c.fillStyle=s;c.beginPath();c.arc(x,y,r,0,tau);c.fill()};
        const poly=(s,...p)=>{c.fillStyle=s;c.beginPath();for(let k=0;k<p.length;k+=2)c.lineTo(p[k],p[k+1]);c.closePath();c.fill()};
        const type=(s,x,y,size,width,color=paper,font='900',family='Arial',align='center')=>{
          c.fillStyle=color;c.font=font+' '+size+'px '+family;c.textBaseline='middle';c.textAlign=align;c.fillText(s,x,y,width);
        };
        rect(0,0,w,h,bg);
        paint({c,rect,dot,poly,type});
        for(let j=0;j<w*h/56;j++)rect(rand()*w,rand()*h,rand()*3+.5,rand()*2+1,j%3?'#23181117':'#ffffec26');
      });
    }
    // Only the UV transform changes at runtime. The cabinet road and meter
    // strips cost one small texture each, with no canvas uploads per frame.
    function loop(w,h,n,interval,paint) {
      const sheet=print(w,h*n,c=>{
        for(let j=0;j<n;j++) {
          c.save();c.translate(0,j*h);c.beginPath();c.rect(0,0,w,h);c.clip();
          paint(c,j/n);c.restore();
        }
      });
      if(sheet?.map) {
        sheet.userData.shopFinish=[0,0,143,191];
        sheet.map.repeat.y=1/n;
        animate?.((ms,dt,still,lit)=>{
          sheet.map.offset.y=still||lit<.1?0:Math.floor(ms/interval)%n/n;
        });
      }
      return sheet;
    }
    function disc(x,y,z,radius,mat,n=24,count=n) {
      const p=k=>[Math.sin(k*tau/n),-Math.cos(k*tau/n)];
      const pos=k=>[x+p(k)[0]*radius,y,z+p(k)[1]*radius],tex=k=>p(k).map(v=>.5+v*.5);
      for(let k=0;k<count;k++)quad([[x,y,z],pos(k),pos(k+1),[x,y,z]],[[.5,.5],tex(k),tex(k+1),[.5,.5]],mat);
    }
    function register(x,z) {
      till({box:b,face:f,quad,print,materials,i},x,1.131,z);
    }
    function counter(x,z,w,m) {
      block(x,z,w,.69);b(x,.6,z,w-.1,.972,.585,m);
      b(x,.19,z,w-.076,.15,.6,ink);
      b(x,1.05,z,w,.08,.69,music?gold:trim);
      b(x,1.107,z,w,.047,.694,music?ink:cloth);
      if(!taco)for(let k=0;k<w-.15;k+=.48)b(x-w/2+.08+k,.642,z-.297,.019,.748,.025,music?metal:trim);
      register(x-.45,z);
      // Rubber runner and a recessed toe board on the employee side.
      b(x,.119,z+.812,w-.259,.012,.731,'#343333');
      b(x,.234,z+.303,w-.127,.169,.021,dark);
      for(const s of both)b(x+s*(w*.5-.072),.655,z+.318,.034,.776,.048,trim);
      const n=Math.ceil((w-.2)/.53),width=(w-.19)/n;
      b(x,.668,z+.294,w-.184,.683,.009,ink);
      for(let k=0;k<n;k++){
        const a=x+width*(k-(n-1)*.5),finish=music?timber:taco?teal:oak;
        b(a,.565,z+.311,width-.009,.463,.026,finish);
        b(a,.904,z+.311,width-.009,.194,.026,finish);
        for(const [u,y] of [[a,.902],[a+(k%2?-1:1)*(width/2-.105),.737]]){
          for(const s of both)b(u+s*.048,y,z+.333,.013,.019,.023,metal);
          b(u,y,z+.349,.121,.013,.015,chromed);
        }
      }
    }
    function walls(j) {
      const left=j?0:.085,right=j<2?6:5.917;
      for(const s of both) {
        b(3.012*s,.63,(left+right)/2,.045,1.03,right-left,music?ink:taco?teal:beam);
        for(const y of [.2,1.11,2.75])b(2.982*s,y,(left+right)/2,.063,.071,right-left,music?gold:trim);
        if(j)b(2.98*s,.653,0,.049,.841,.043,music?gold:trim);
        if(!music)for(let k=0;k<28;k++)b(2.987*s,.655,.24+k*.2,.017,.83,.023,taco?'#0b5c54':timber);
      }
    }
    for(let j=0;j<3;j++){bay(j);walls(j);}
    bay(0);
    // A continuous central aisle divides the table groups. The right
    // side at the middle crossing belongs to the arcade or soda fountain.
    const tables=[];
    if(!music)for(const s of both)for(const row of [0,1,2,3,4]){
      if(s>0&&row===3)continue;
      const x=s<0?-2.285:taco?1.48:2.045,w=s<0?1.305:1.65;
      tables.push({s,x,z:(s<0?1.395:1.18)+row*3,w,row});
    }
    // Shakers and straws are smaller than the shared shadow grid. A single
    // feathered decal batch keeps them grounded on the table.
    const contact=!music&&print(96,96,(c,w,h)=>{
      const g=c.createRadialGradient(48,48,0,48,48,48);
      for(const [k,v] of [[0,'#130c08ed'],[.34,'#130c08d9'],[.51,'#130c0866'],[.74,'#130c082a'],[1,'#130c0800']])g.addColorStop(k,v);
      c.fillStyle=g;c.fillRect(0,0,w,h);
    },[0,0,0,0]);
    const shade=(x,z,w,d=w,y=.884)=>f(x,y,z,w,d,contact,'top');
    let lidAge=20,slipAge=7,arcadeRead=false,sleeveAge=6;
    onRewind(()=>{lidAge=20;slipAge=7;arcadeRead=false;sleeveAge=6;});
    const ease01=v=>(v=Math.min(1,Math.max(0,v)),v*v*(3-2*v));
    // Upholstered seats have a large rolled sitting edge and a narrow
    // welt on the outside. Reuse the vinyl finish for the cushion field.
    function cushion(x,y,z,w,h,d,back){
      const roll=back?.016:.033;
      const radius=back?.049:.076;
      const welt=back?.036:.052;
      const section=(inset,dy)=>{
        const ring=[];
        for(let j=0;j<4;j++)for(let n=0;n<=3;n++){
          const t=(j+n/3)*Math.PI*.5;
          const px=(j===0||j===3?1:-1)*(w*.5-radius)+Math.cos(t)*(radius-inset);
          const pz=(j<2?1:-1)*(d*.5-radius)+Math.sin(t)*(radius-inset);
          ring.push([x+px,y+dy,z+pz]);
        }
        return ring;
      };
      const edge=h/2;
      const levels=[[roll,-edge,.61],[.005,-edge+.011,.71],[0,-edge+.022,.87],
        [0,edge-welt-.006,.9],[-.003,edge-welt,1.1],[0,edge-welt+.004,.85],
        [0,edge-roll,1],[roll*.25,edge-.009,1.13],[roll,edge,1.25]];
      const top=[x,y+edge-(back?0:.006),z];
      let prev;
      for(const [j,[inset,dy,shade]] of levels.entries()){
        const ring=section(inset,dy);
        for(const [k,p] of ring.entries()){
          const next=(k+1)%ring.length;
          if(prev)quad([prev[k],prev[next],ring[next],p],uv,j===4?'#cd6d5a':seat,shade);
          if(!j)quad([p,ring[next],[x,y-edge,z],[x,y-edge,z]],uv,seat,.62);
          if(j===levels.length-1)quad([p,ring[next],top,top],uv,seat,1.17);
        }
        prev=ring;
      }
    }
    if(!music) {
      contact.transparent=true;contact.depthWrite=false;
      const menu=art(1536,320,taco?pine:wine,({c,rect,type,dot,poly})=>{
        const groups=taco?[
          ['TACO TIME','Crisp Beef Taco    .99','Soft Chicken     1.89','Taco Salad      3.29'],
          ['BURRITOS','Crisp Pinto Bean   1.19','Crisp Beef      1.69','Soft Chicken     2.39'],
          ['PLATES','Two Tacos     3.49','Enchilada      3.99','Add a drink      .59'],
          ['EXTRAS','Mexi-Fries      1.09','Cinnamon Crustos   .89','Large Soda      1.19']
        ]:[
          ['Pizza Hut','Personal Pan    2.99','Large Pan       9.99','Stuffed Crust   10.99'],
          ['SPECIALTY','Big New Yorker    9.99','Veggie Lover’s  10.99','Supreme        11.99'],
          ['SIDES','Breadsticks     1.99','Garlic Bread    1.49','Salad Bar       3.49'],
          ['DRINKS','Pitcher         3.49','Soft Drink        .99','Iced Tea         .89']
        ];
        groups.forEach(([name,...list],j)=>{
          const x=384*j;
          rect(x,0,6,320,black);rect(x+14,12,362,296,paper);rect(x+19,17,352,82,taco?'#145342':'#7e2722');
          rect(x+20,99,349,5,taco?'#ff9430':'#c78542');
          type(name,x+192,60,j?48:68,332,j?paper:yellow,j?'900':'italic 900',taco?'Arial':'Georgia');
          list.forEach((t,k)=>{
            const price=t.trim().split(/\s+/).at(-1);
            const txt=t.slice(0,t.lastIndexOf(price)).trim();
            type(txt,x+33,140+k*63,32,229,black,'bold',taco?'Arial':'Georgia','left');
            type(price,x+353,140+k*63,31,84,wine,'bold','Arial','right');
            if(k<2)rect(x+34,170+k*63,319,1,'#92604577');
          });
          const glow=c.createRadialGradient(x+189,157,14,x+189,157,251);
          glow.addColorStop(0,'#fffceb0f');glow.addColorStop(.61,'#e58e1706');
          glow.addColorStop(1,j===1?'#502d1991':'#502d1960');
          rect(x,0,384,320,glow);
        });
      });
      menu.userData.shopFinish=[0,0,87,117];
      bay(2);
      const signX=-.56,signW=4.573,signH=.852;
      b(signX,2.226,5.36,signW+.071,signH+.071,.55,ink);
      f(signX,2.226,5.078,signW,signH,menu);
      for(const x of [-.25,0,.25])b(signX+signW*x,2.226,5.063,.032,signH+.01,.032,dark);
      b(signX,2.18-signH*.5,5.24,signW,.03,.31,warm);
      b(signX,2.752,5.49,signW+.11,.21,.781,taco?teal:beam);
      b(signX,2.734,5.089,signW+.121,.027,.031,trim);
      // Tiled splashback with a brushed steel upstand behind the cook line.
      const tile=art(576,136,'#9e9687',({rect})=>{
        for(let j=0;j<3;j++)for(let k=0;k<15;k++){
          const x=k*42-(j%2)*21,y=j*45;
          rect(x+1,y+1,40,43,['#e4e2d8','#d8d6c9','#e9e7d7'][(k*11+j*5)%3]);
          rect(x+2,y+2,37,1,'#fff8ed');rect(x+38,y+2,2,42,'#95806457');
        }
      });
      for(const x of [-1.72,.597])f(x,1.52,5.921,2.317,.78,tile);
      b(-.56,1.183,5.883,4.615,.108,.042,alloy0);
      for(let j=0;j<6;j++){
        const x=-2.431+j*.745;
        b(x,.621,5.26,.724,.812,.037,alloy0);
        b(x,.901,5.218,.476,.029,.063,metal);
        b(x,.921,5.188,.475,.009,.013,chromed);
        if(j%2===0)for(let k=0;k<6;k++)b(x,.292+k*.028,5.237,.491,.014,.019,ink);
      }
      b(-.56,.604,5.575,4.578,.979,.609,metal);b(-.56,1.105,5.559,4.64,.048,.663,chromed);
      block(-.56,5.55,4.64,.68);
      // 86 cm of clear prep space, with a separate passage to receiving.
      counter(-.47,4,4.81,taco?teal:beam);
      const smoked=!taco&&art(512,288,'#17192837',({c,rect})=>{
        const g=c.createLinearGradient(72,0,453,280);
        for(const [a,col] of [[0,'#ffefdc30'],[.31,'#cac6bb0d'],[.32,'#fff7c52b'],[.59,'#c0c1be22'],[.61,'#120c1831'],[1,'#1306095e']])g.addColorStop(a,col);
        rect(0,0,512,288,g);
        for(let y=3;y<288;y+=5)rect(0,y,512,1,'#341c1473');
        for(let x=3;x<512;x+=5)rect(x,0,1,288,'#39141555');
        for(let i=0;i<530;i++)rect(rand()*512,288-rand()**3*288,rand()*5,rand()*4,'#69341299');
      });
      if(smoked){smoked.transparent=true;smoked.depthWrite=false;smoked.userData.shopFinish=[0,0,165,0];}
      for(let j=0;j<(taco?2:4);j++) {
        const x=-2.55+j*.594;
        if(taco){
          b(x,1.36,5.59,.556,.46,.47,alloy0);
          b(x,1.364,5.343,.502,.309,.026,ink);
          b(x,1.349,5.327,.49,.013,.012,warm);
        }else{
          const active=j===1;
          b(x,1.36,5.799,.556,.46,.052,metal);
          b(x,1.364,5.761,.486,.269,.02,active?'#a84b1a':dark);
          for(const side of both){
            b(x+side*.254,1.36,5.556,.048,.46,.405,alloy0);
            b(x,1.364+side*.172,5.553,.49,side<0?.124:.108,.402,metal);
            b(x+side*.242,1.364,5.342,.025,.309,.028,ink);
            b(x,1.364+side*.142,5.342,.472,.025,.028,ink);
            for(const y of [1.292,1.411])b(x+side*.219,y,5.552,.025,.012,.362,chromed);
          }
          for(let k=0;k<9;k++)b(x,1.299,5.381+.041*k,.445,.006,.007,active?'#e5ae64':metal);
          if(active){
            b(x,1.463,5.556,.412,.012,.056,warm);
            r(x,1.302,5.556,.147,.172,.035,'#703214',24);
            r(x,1.337,5.556,.174,.174,.006,'#e8a450',24);
            r(x,1.342,5.556,.163,.139,.014,'#f2b659',24);
          }
          f(x,1.364,5.347,.462,.268,smoked);
        }
        b(x,1.532,5.284,.387,.035,.062,chromed);
        b(x,1.183,5.336,.523,.071,.024,metal);
        for(const u of [-.173,-.075,.026]){
          b(x+u,1.183,5.316,.055,.048,.025,ink);
          b(x+u,1.194,5.301,.006,.022,.005,plaster);
        }
        b(x+.161,1.186,5.323,.114,.047,.009,dark);
        b(x+.127,1.186,5.316,.021,.021,.009,j%2?red:'#7ce7a5');
      }
      if(!taco)for(let j=0;j<6;j++){
        const x=.65+.53*(j%2),y=1.166+Math.floor(j/2)*.071,z=4.01;
        if(j===4){
          b(x,y-.032,z,.477,.006,.448,plaster);
          b(x,y-.028,z,.466,.003,.438,'#bb8c66');
          for(const side of both){
            b(x+side*.235,y-.004,z,.007,.056,.448,plaster);
            b(x,y-.004,z+side*.221,.468,.056,.006,plaster);
          }
        }else{
          b(x,y,z,.477,.069,.448,plaster);b(x,y+.022,z,.486,.015,.452,seat);
        }
      }
      bay(0);
      for(const {s,x,w,z,row} of tables) {
        block(x,z,w,1.85);
        b(x,.141,z,.63,.059,.54,ink);r(x,.162,z,.061,.061,.65,metal);
        b(x,.816,z,w-.06,.07,.858,oak);
        b(x,.865,z,w-.065,.032,.847,cloth);
        for(const a of both) {
          const q=z+a*.69;
          if(taco) {
            for(const k of both){
              const cx=x+k*w*.244;
              r(cx,.113,q,.199,.157,.037,ink);
              r(cx,.15,q,.043,.043,.368,metal);
              r(cx,.508,q,.201,.233,.042,oak);
              r(cx,.55,q,.227,.213,.05,seat);
              for(const t of both) {
                b(cx+t*.128,.775,q+a*.184,.026,.483,.03,chromed);
                b(cx+t*.128,1.017,q+a*.184,.029,.023,.032,ink);
              }
              for(let k=0;k<3;k++)b(cx,.859+k*.064,q+a*.193,.404,.048,.038,k===2?teal:oak);
            }
          }else{
            b(x,.299,q,w-.08,.37,.424,beam);
            cushion(x,.52,q-a*.051,w,.13,.36,false);
            cushion(x,.861,q+a*.165,w,.752,.126,true);
            b(x,1.244,q+a*.165,w-.044,.019,.119,trim);
          }
        }
        const nx=x+s*(w/2-.2);
        shade(nx,z,.335,.319);
        b(nx,.98,z,.134,.21,.14,chromed);
        b(nx,.988,z-.072,.104,.048,.008,ink);b(nx,.976,z-.078,.084,.018,.009,cloth);
        for(const t of both){
          b(nx+t*.069,.986,z,.006,.033,.112,metal);
          b(nx+t*.073,.985,z,.003,.024,.104,ink);
          b(nx+t*.076,.982,z,.004,.016,.093,cloth);
          b(nx+t*.077,.975,z-.003,.006,.009,.089,plaster);
        }
        b(nx,1.086,z,.115,.003,.118,alloy0);
        for(let j=0;j<2;j++) {
          shade(nx-s*(.148+.086*j),z+.076,.164);
          r(nx-s*(.148+.086*j),.881,z+.076,.038,.029,.112,j?seat:plaster);
          r(nx-s*(.148+.086*j),.993,z+.076,.032,.022,.026,chromed);
          if(!row)for(let k=0;k<5;k++)
            r(nx-s*(.148+.086*j)+.013*Math.sin(k*tau/5),1.019,z+.076+.013*Math.cos(k*tau/5),.002,.002,.001,ink,5);
        }
        // Where the ceiling grid would put the rosette over a troffer,
        // a short rigid arm supports the plumb pendant below the housing.
        if(s>0&&row%2===0){
          r(x,2.217,z,.011,.011,.459,ink,6);
          b(x,2.664,z+.127,.029,.028,.284,ink);
          r(x,2.654,z+.254,.014,.014,.15,ink,8);
          for(const t of [0,.254])r(x,2.638,z+t,.022,.022,.053,metal,8);
        }else r(x,2.217,z,.011,.011,.65,ink,6);
        if(taco){
          r(x,2.093,z,.252,.069,.176,seat,20);
          r(x,2.068,z,.254,.254,.025,gold,20);
          r(x,2.054,z,.221,.221,.016,warm,20);
        }else{
          r(x,1.995,z,.304,.09,.245,seat,16);
          r(x,1.969,z,.309,.309,.044,trim,16);
          r(x,1.96,z,.262,.262,.01,warm,16);
        }
      }
      if(taco) {
        bay(2);
        clue('order27','Unfold the order slip',-.92,1.31,3.67,.39,'No. 27  /  Keep warm','“Hold for the little boy in the yellow coat.” Inside is a pencil rubbing of a key marked SIDE B.',()=>{slipAge=0;});
        bay(0);
        clue('crayon','Check the paper placemat',-2.10,.9,1.39,.41,'The long way home','A child has drawn a route through the trees. A red crayon line stops at the road sign, then goes the long way round.');
      } else {
        const line='KIT and DAD keep trading first place. The newest score reads YOU. Two quarters sit on a folded ticket.';
        bay(1);
        clue('arcade','Check the high scores',2.37,1.49,3.17,.5,'One more game',line,sound=>{
          arcadeRead=true;sound?.street?.('tune');return line;
        });
        bay(2);
        clue('piebox','Lift the top box',.66,1.33,3.87,.45,'Special delivery  /  Side B','A note has left an imprint on the lid. “At the screening east of the detour. Knock twice on the projector case once the picture starts.”',()=>{
          lidAge=0;
        });
      }
      bay(0);
      restaurant();
    } else {
      bay(1);
      clue('sleeve','Lift the empty sleeve',.683,1.37,1.64,.42,'Hold for Kit  /  One copy','No record inside. A pencil arrow points to the turntable on the returns counter at the back. “Turn it over. You left something on Side B.”',()=>{sleeveAge=0;});
      bay(0);
      clue('wallshow','Read the show bill',2.91,2.18,4.26,.52,'All ages  /  October 31','Under the band names someone has written “Dad, you can bring your work. There’s a projector here.”');
      records();
    }

    function restaurant() {
      // The light under each pendant is baked into the checked cloth.
      const linen=art(768,384,paper,({rect,c})=>{
        if(taco){
          for(let j=0;j<5800;j++)rect(rand()*768,rand()*384,rand()*3,rand()*2,'#8a573e2c');
          for(const j of [3,8,378])rect(0,j,768,1,'#b9774480');
        }else for(let j=0;j<20;j++)for(let k=0;k<10;k++){
          if(j%2)rect(j*38.4,k*38.4,38.4,38.4,'#ae181886');
          if(k%2)rect(j*38.4,k*38.4,38.4,38.4,'#bb221c9a');
        }
        const light=c.createRadialGradient(384,194,33,384,194,431);
        light.addColorStop(0,'#fff7d353');light.addColorStop(1,'#50201680');rect(0,0,768,384,light);
      });
      // Amber and ruby panes in copper foil. The tapered facets are
      // shared between shades, including the little leaded crown.
      const pane=!taco&&art(144,256,black,({rect,poly,dot})=>{
        rect(4,3,136,250,'#d22b12');
        for(const y of [12,207,226])rect(5,y,134,13,'#ffd469');
        poly(black,3,121,72,15,141,121,72,211);
        poly('#ffc34a',9,121,72,26,135,121,72,201);
        poly('#fff0b5',23,121,72,46,120,121,72,178);
        dot(72,119,34,black);dot(72,119,29,'#b72711');dot(66,111,7,'#f9a02f');
        for(let j=0;j<700;j++)dot(rand()*144,rand()*256,1+rand()*7,j%2?'#5e160b0e':'#ffdc8618');
      });
      linen.userData.shopFinish=[0,0,151,0];
      if(pane)pane.userData.shopFinish=[0,0,109,169];
      for(const {s,x,w,z,row} of tables){
        if(row>0&&((row+(s>0?1:0))%3===1)){
          b(x,.886,z,.502,.006,.346,plaster);
          b(x,.891,z,.495,.005,.337,seat);
          for(let j=0;j<3;j++)b(x-.143,.896,z-.064+j*.029,.119,.006,.012,cloth);
          r(x+.108,.893,z+.054,.057,.071,.154,cloth);
          r(x+.108,1.047,z+.054,.073,.072,.006,seat);
          r(x+.108,1.053,z+.054,.005,.005,.103,red,6);
        }
        f(x,.883,z,w-.069,.844,linen,'top');
        if(!taco)for(let j=0;j<16;j++) {
          const at=(k,h)=>[x+Math.sin(tau*k/16)*(h?.097:.318),h?2.243:2.011,z-Math.cos(tau*k/16)*(h?.097:.318)];
          quad([at(j,0),at(j+1,0),at(j+1,1),at(j,1)],uv,pane);
          const a=tau*(j+.5)/16;
          r(x+.293*Math.sin(a),1.944,z-.293*Math.cos(a),.014,.025,.04,gold,5);
        }
        r(x,2.24,z,.113,.041,.049,ink,12);r(x,2.28,z,.036,.021,.076,trim);
        r(x,2.79,z+(s>0&&row%2===0?.254:0),.043,.089,.072,ink);
      }
      const mural=art(1024,384,taco?'#ec9b4a':'#d0bd94',({type,poly,rect,dot})=>{
        dot(713,158,124,taco?'#ffe68d':'#eee0ad');
        for(let j=0;j<4;j++) {
          const p=[0,384];
          for(let k=0;k<=48;k++)p.push(k*22,136+j*52+rand()*30+45*Math.sin(k*.32+j*2)-Math.max(0,123-j*25-Math.abs(k-24)*15));
          poly((taco?['#dc6638','#be533b','#594854','#0f594c']:['#afae92','#86918a','#4a6660','#213b36'])[j],...p,1024,384);
        }
        if(taco) {
          for(const x of [74,870,977]) {
            const h=x===870?230:144;
            rect(x,342-h,28,h,pine);dot(x+14,342-h,14,pine);
            for(const s of both) {
              rect(x+s*46,415-h+s*27,19,74,pine);rect(s<0?x-46:x,475-h+s*27,63,17,pine);
              dot(9+x+s*46,416-h+s*27,9,pine);
            }
          }
          type('Fresh every day.',449,117,82,645,wine,'italic 900','Georgia');
          type('C E D A R    R I V E R',463,309,37,525,paper);
        } else {
          for(let j=0;j<57;j++) {
            const x=rand()*1024,y=rand()*65+323,h=rand()*99+49;
            for(let k=0;k<4;k++)poly('#172b2a',x-h*.24,y-k*h*.2,x,y-(k*.2+.57)*h,x+h*.24,y-k*h*.2);
          }
          type('C E D A R   R I V E R',508,91,91,934,'#73231a','900','Georgia');
          type('W A S H I N G T O N',513,189,31,548,paper);
          type('LITTLE LEAGUE  •  1999 SEASON',516,337,39,805,paper);
        }
      });
      const offer=feature();
      for(const s of both) {
        const side=s===1?'left':'right';
        for(const z of [1.51,4.34,13.45]) {
          b(s*2.974,1.961,z,.081,.967,2.453,beam);
          b(s*2.928,1.961,z,.018,.897,2.38,plaster);
          if(z<2||z>12)f(2.915*s,1.961,z,2.29,.838,mural,side);
          else f(2.915*s,1.961,z,2.29,.838,offer,side,uv.map(([u,v])=>[u,(v+(s<0?1:0))*.5]));
        }
      }
      for(const s of both){
        for(const j of [6.04,11.43,14.85]){
          b(2.942*s,1.411,j,.131,2.648,.094,trim);
          b(2.842*s,1.747,j,.099,.355,.047,metal);
          b(2.765*s,1.747,j,.089,.302,.112,warm);
          for(const a of both){
            b(2.764*s,1.747+a*.157,j,.121,.026,.148,trim);
            b(2.764*s,1.747+a*.139,j,.106,.009,.134,gold);
            b(2.716*s,1.747,j+a*.048,.013,.288,.009,trim);
          }
          b(2.716*s,1.747,j,.011,.011,.106,trim);
        }
      }
      // A local team wall in the pizza dining room, a landscape triptych
      // at the taco shop. Both leave daylight between frames.
      const scenes=art(1024,480,'#bba575',({rect,dot,poly,type})=>{
        for(let k=0;k<3;k++){
          const x=342*k;
          rect(x+5,6,326,465,paper);
          rect(x+22,26,292,353,['#534244','#7e4f36','#516863'][k]);
          dot(x+201,143,56,taco?'#eebb5c':'#a57b51');
          poly('#baa078',x+22,225,x+98,128,x+173,228,x+201,205,x+314,262,x+314,378,x+22,378);
          poly('#51382d',x+22,291,x+95,297,x+227,249,x+314,302,x+314,378,x+22,378);
          if(!taco)for(let q=0;q<6;q++){
            const xx=x+55+q*45;dot(xx,284,15,'#cb966d');rect(xx-15,302,32,40,k===1?wine:'#ddd0ad');rect(xx-18,261,36,16,wine);rect(xx-18,340,36,12,wine);
          }
          type(taco?['SONORA','BAJA','PUEBLA'][k]:'CEDAR   •   '+(1997+k),x+166,425,34,265,wine,'bold','Georgia');
        }
      });
      for(let j=0;j<3;j++){
        const z=7+j*1.29;b(-2.927,1.881,z,.046,1.245,.897,beam);
        f(-2.897,1.881,z,.82,1.17,scenes,'right',uv.map(([u,v])=>[(j+u)/3,v]));
      }
      bay(2);
      fixtures();
      bay(0);
      if(taco) cups();else pizza();
      function fixtures() {
        const chits=art(896,576,paper,({c,rect,type,dot})=>{
          const entries=taco?['CRISP BEEF','PINTO BEAN','TACO SALAD','SOFT CHICKEN','MEXI-FRIES','LARGE SODA']:
            ['LARGE PAN','STUFFED CRUST','PERSONAL PAN','BREADSTICKS','GARLIC BREAD','PITCHER'];
          const prices=taco?[99,119,329,189,109,119]:[999,1099,299,199,149,349];
          for(let j=0;j<8;j++){
            c.save();c.translate(j%4*224,Math.floor(j/4)*288);
            rect(0,0,224,288,j%2?'#f4f0dc':'#ffdfa1');
            for(let q=0;q<47;q++)rect(q*5,3,2,3,'#0000004d');
            const stamp=(s,x,y,h,w,col=black)=>type(s,x,y,h,w,col,'bold','Courier New');
            stamp(taco?'TACO TIME':'PIZZA HUT',80,26,20,136);
            stamp('#'+(428+j),183,25,19,62,wine);
            stamp('10/31/99     08:'+(13+j)+' PM',112,51,14,192);
            stamp(j%3?'DINE IN  /  TABLE '+(2+j):'TO GO    •    PICKUP',112,77,15,183,wine);
            rect(11,93,202,1,black);rect(146,95,1,110,'#89241455');
            let cents=0;
            for(let k=0;k<2+j%3;k++){
              const id=(j+2*k)%entries.length,count=j%3===2&&k===0?2:1;
              cents+=count*prices[id];
              stamp(count,19,109+k*23,16,17);
              stamp(entries[id],86,109+k*23,14,108);
              stamp((count*prices[id]/100).toFixed(2),178,109+k*23,16,55);
            }
            rect(11,207,202,1,black);
            stamp('SUBTOTAL',61,225,18,110);stamp('$'+(cents/100).toFixed(2),178,225,18,68);
            stamp(j%2?'*** NO ONIONS ***':'ORDER   •   '+(428+j),112,259,14,186,'#1b4473');
            if(j===7)dot(39,196,25,'#b6692f20');
            c.restore();
          }
        });
        const ticket=(x,y,z,w,h,side,id)=>f(x,y,z,w,h,chits,side,
          uv.map(([u,v])=>[(id%4+.009+.982*u)/4,1-(Math.floor(id/4)+.993-.986*v)/2]));
        // Keep vinyl, wall tiles, printed packaging and the pickup lightbox
        // on one map. Each crop has a gutter for the smaller mip levels.
        const sheet=art(1024,1024,paper,({c,rect,dot,type,poly})=>{
          function ramp(x,y,w,h,colors) {
            const g=c.createLinearGradient(x,y,x+w,y);
            colors.forEach((s,j)=>g.addColorStop(j/(colors.length-1),s));
            rect(x,y,w,h,g);
          }
          if(taco) {
            rect(0,0,524,446,'#64584e');
            for(let j=0;j<6;j++)for(let k=0;k<5;k++){
              const x=j*87,y=k*89;
              const color=k===1?(j%2?'#ce592f':'#eca83b'):['#367969','#256855','#317764'][Math.floor(rand()*3)];
              rect(x+1,y+1,84,86,color);rect(x+2,y+1,82,3,'#f7ffc336');rect(x+84,y+1,2,84,'#14261b41');
              if(k===1)poly(paper,x+43,y+9,x+77,y+43,x+43,y+74,x+12,y+43);
            }
          }else{
            ramp(0,0,250,444,['#3d0e12','#901110','#ad1c1a','#b63224','#b6261a','#a0231c','#7e1513','#59100e']);
            for(let x=8;x<240;x+=228)for(let y=3;y<440;y+=6)rect(x,y,1.5,4,'#f8c89966');
            const g=c.createLinearGradient(0,0,0,444);
            for(const [pos,value] of [[0,'#320502b7'],[.1,'#f2a59103'],[.14,'#ffddd332'],[.17,'#f2a59109'],[.75,'#ffdda410'],[1,'#2109029c']])g.addColorStop(pos,value);
            rect(0,0,249,444,g);
            ramp(256,0,268,444,['#452114','#694028','#542d1a','#72472c','#693f23','#422415']);
            for(let k=0;k<250;k++){
              const x=256+rand()*259,y=rand()*423;
              rect(x,y,rand()*3+.45,rand()*(444-y),k%3?'#1d0e0834':'#ffda992c');
            }
          }
          const color=taco?pine:wine;
          rect(531,0,493,445,taco?'#d9bf88':'#e8d6b8');
          for(let j=0;j<18;j++)for(const k of [0,1,14,15])if((k+j)%2)rect(531+j*27,k*27,27,27,color);
          if(taco){
            dot(775,162,83,'#db6a2c');
            for(let k=0;k<4;k++)rect(688,147+k*14,176,5,'#d9bf88');
            rect(734,91,18,128,color);dot(743,90,9,color);rect(711,130,10,38,color);rect(711,164,32,10,color);
            dot(716,130,5,color);rect(773,110,11,35,color);rect(747,139,37,10,color);dot(778,110,5,color);
          }else{
            poly(color,613,189,675,161,705,116,825,116,868,158,911,172,814,194,741,176);
            poly(color,785,121,785,85,812,85,812,121);
          }
          type(taco?'TACO TIME':'Pizza Hut',774,260,87,423,color,'italic 900',taco?'Arial':'Georgia');
          type(taco?'NORTHWEST':'THE BIG NEW YORKER',774,332,taco?26:35,373,black);
          type(taco?'CRISP BURRITOS':'16″   •   SIX FOLDABLE SLICES',774,386,23,367,color);
          rect(0,453,642,150,color);
          type(taco?'P I C K   U P':'TO GO  •  555-0127',321,530,76,596,paper,'900',taco?'Arial':'Georgia');
          rect(650,453,375,153,black);rect(656,459,361,141,taco?'#287563':'#47331f');
          type(taco?'SOFT DRINKS':'FRESH FROM',837,500,47,342,paper);
          type(taco?'Free refills':'OUR OVEN',837,562,50,315,yellow,'italic 900','Georgia');
          const soda=['PEPSI','DIET PEPSI','MUG','7UP','Orange','ICED TEA'];
          for(let j=0;j<6;j++){
            const x=j*171;
            rect(x,614,166,161,['#c52522','#a32926','#60352a','#13714f','#ec7f28','#1e5779'][j]);
            for(let k=0;k<24;k++)dot(x+5+rand()*149,620+rand()*144,rand()*7,'#faf5d024');
            type(soda[j],x+83,685,66,150,paper,'italic 900',j%2?'Arial':'Georgia');
            type('P U S H',x+83,748,20,96,paper);
          }
          rect(0,784,490,239,'#f6efd8');
          type(taco?'EXTRA MILD':'Kit, look into the',244,828,42,460,black,'italic bold','Georgia');
          type(taco?'Please take one':'camera just once so',245,899,43,460,black,'italic bold','Georgia');
          type(taco?'SAUCE   •   27':'I can remember you.',245,967,42,460,black,'italic bold','Georgia');
          rect(500,784,524,240,'#efe0bb');
          type(taco?'TACO TIME':'Pizza Hut',762,865,76,492,color,'italic bold','Georgia');
          type(taco?'CRISP BURRITO':'BIG NEW YORKER',762,954,44,402,black);
        });
        function label(x,y,z,w,h,side,u,v,sw,sh) {
          f(x,y,z,w,h,sheet,side,uv.map(([a,b])=>[(u+2+a*(sw-4))/1024,1-(v+2+(1-b)*(sh-4))/1024]));
        }
        if(taco) {
          for(let j=0;j<5;j++)label(-2.35+j*.94,.634,3.702,.94,.742,'front',0,0,522,444);
          bay(1);
          for(let j=0;j<2;j++)label(2.144,.641,2.741+j*.737,.736,.919,'left',0,0,522,444);
          bay(2);
          // The folded top and gusset of each sack are visible from the aisle.
          for(let j=0;j<3;j++){
            const x=.613+j*.345,z=3.968+(j%2)*.069,H=.313+j*.043;
            b(x,1.13+H*.5,z,.224,H,.156,'#d4b683');
            b(x,1.115+H,z-.052,.238,.059,.066,'#b68857');
            b(x,1.147+H,z-.025,.24,.016,.043,plaster);
            for(const s of both)b(x+s*.113,1.128+H*.47,z,.003,H*.83,.031,'#a57751');
            label(x,1.29,z-.082,.222,.204,'front',531,0,493,444);
          }
          // A basket of crisp burritos still in their printed sleeves.
          shade(.089,4.022,.412,.33,1.132);
          b(.089,1.141,4.022,.292,.018,.191,red);
          for(const s of both){
            b(.089,1.161,4.022+.093*s,.292,.033,.009,red);
            b(.089+.142*s,1.161,4.022,.009,.033,.193,red);
          }
          for(let j=0;j<3;j++){
            const z=3.969+j*.053,x=.074+j*.009;
            const pt=(u,v,r)=>[x+u,1.172+Math.cos(v)*r,z+Math.sin(v)*r];
            for(let k=0;k<16;k++){
              const a=k*tau/16,d=(k+1)*tau/16;
              for(const [lo,hi,r0,r1,col] of [[-.115,-.104,.014,.021,oak],[-.104,-.049,.021,.02,'#cf8236'],[-.05,.105,.022,.023,cloth],[.105,.11,.023,.022,teal],[.11,.119,.022,.022,cloth]]){
                quad([pt(lo,a,r0),pt(hi,a,r0),pt(hi,d,r1),pt(lo,d,r1)],uv,col,.76+.24*Math.cos(a+j*.3));
              }
              for(const [u,rad,col] of [[-.115,.014,beam],[.119,.022,cloth]])quad([pt(u,a,rad),pt(u,d,rad),pt(u,d,0),pt(u,a,0)],uv,col);
            }
            for(let k=0;k<5;k++){
              const st=uv.map(([u,v])=>[u,(v+k)/5]);
              quad(st.map(([u,v])=>pt(-.047+u*.148,(v-.5)*2.56,.0226+u*.001)),
                st.map(([u,v])=>[(502+u*520)/1024,1-(789+(1-v)*230)/1024]),sheet);
            }
            for(let k=0;k<18;k++){
              const a=2.95*Math.sin(k*553+j*20),u=-.101+k*.00285;
              quad([[u,a],[u+.002,a],[u+.003,a+.13],[u,a+.1]].map(([p,v])=>pt(p,v,.0212)),uv,k%3?beam:gold);
            }
          }
          // Shallow cold rail, rolled steel lips above the food. The rear
          // shelf and the 86 cm working lane remain clear of the handles.
          b(.169,1.19,5.607,3.01,.122,.473,alloy0);
          b(.169,1.245,5.575,3.055,.021,.543,chromed);
          b(.169,1.306,5.812,3.024,.146,.051,metal);
          b(.169,1.376,5.8,3.04,.019,.078,chromed);
          const fillings=art(768,288,black,({c,rect,dot,poly})=>{
            const colors=[['#982919','#e55b2d','#bf371f','#f28954'],['#558535','#97b73b','#b6ce67','#eaeea3'],
              ['#ac834a','#edb544','#febf28','#ffeb96'],['#62321a','#80401e','#ae6332','#cf9968'],
              ['#452117','#672821','#8a4632','#ab5942'],['#305521','#72a849','#438133','#98c053'],
              ['#c6bea1','#f1e4c8','#ffefd7','#926d85'],['#823421','#b44821','#581a16','#b86429']];
            for(let j=0;j<8;j++){
              c.save();c.translate(j%4*192,Math.floor(j/4)*144);c.beginPath();c.rect(0,0,192,144);c.clip();
              rect(0,0,192,144,colors[j][0]);
              for(let l=0;l<735;l++){
                const x=rand()*192,y=rand()*144,s=colors[j][Math.floor(rand()*4)];
                c.save();c.translate(x,y);c.rotate(rand()*tau);
                if(j===1||j===2) {
                  rect(-1,0,21,5,'#20130555');rect(0,-2,20,4,s);
                } else if(j===3||j===4){
                  dot(0,1,7,'#2b0f0a72');dot(0,-1,5,s);dot(-1,-3,1,'#ffc98565');
                }else{
                  poly('#301b0e6b',-5,7,-4,-3,6,-5,7,7);
                  poly(s,-6,5,-5,-6,6,-7,7,5);rect(-4,-5,9,1,'#fff3dd84');
                }
                c.restore();
              }
              const g=c.createRadialGradient(96,72,27,96,72,112);
              g.addColorStop(0,'#2e180900');g.addColorStop(.72,'#281b0d21');g.addColorStop(1,'#150907e0');
              rect(0,0,192,144,g);c.restore();
            }
          });
          for(let j=0;j<8;j++){
            const x=-1.121+j*.368,z=5.523;
            b(x,1.259,z,.342,.009,.331,dark);
            for(const s of both){
              b(x+s*.163,1.279,z,.017,.051,.325,metal);
              b(x,1.279,z+s*.154,.314,.051,.017,metal);
              b(x+s*.165,1.306,z,.023,.009,.341,chromed);
              b(x,1.306,z+s*.159,.313,.009,.023,chromed);
            }
            if(j===4||j===7){
              b(x,1.317,z,.347,.013,.334,alloy0);
              for(const s of both)b(x+s*.041,1.335,z,.01,.03,.015,metal);
              b(x,1.349,z,.098,.013,.019,chromed);
            }else {
              const y=1.28+.008*Math.sin(2.1*j);
              f(x,y,z,.317,.3,fillings,'top',uv.map(([u,v])=>[(j%4+.011+.978*u)/4,1-(Math.floor(j/4)+.99-.98*v)/2]));
              if(j===0||j===3||j===5){
                const point=(u,t)=>[x+u-.03+t*.113,y+.008+t*.163,z+.017-t*.213];
                const edge=(u,t)=>{const p=point(u,t);p[1]+=.006;return p;};
                quad([edge(-.012,0),edge(.012,0),edge(.012,1),edge(-.012,1)],uv,chromed);
                for(const s of both){
                  const u=.012*s;
                  quad([point(u,0),point(u,1),edge(u,1),edge(u,0)],uv,metal);
                }
                quad([point(-.012,1),point(.012,1),edge(.012,1),edge(-.012,1)],uv,metal);
                r(x-.03,y+.001,z+.015,.038,.051,.013,metal,10);
                r(x-.03,y+.014,z+.015,.041,.041,.003,dark,10);
              }
            }
            for(let k=0;k<5;k++)b(x-.061+k*.029,1.188,5.369,.011,.064,.011,ink);
          }
          b(2.95,2.017,4.056,.156,.423,1.095,teal);
          label(2.867,2.017,4.056,1.03,.38,'left',650,455,373,148);
          bay(1);
          label(2.193,1.94,3.181,1.134,.129,'left',650,455,373,148);
          for(let j=0;j<6;j++){
            const z=2.71+j*.184;
            label(2.156,1.78,z,.164,.146,'left',171*(5-j),616,165,157);
            for(let k=0;k<6;k++)b(2.242,1.178,z-.063+.025*k,.148,.01,.005,metal);
          }
        }else{
          for(let j=0;j<10;j++)label(-2.556+j*.464,.636,3.703,.465,.743,'front',258,0,266,444);
          // Draw the vinyl over each curved upholstered rib. Turn the
          // top and bottom edges into the seams by the welt cord.
          sheet.userData.shopFinish=[0,0,159,0];
          const profile=[[-.5,0],[-.448,.028],[-.31,.043],[0,.049],[.31,.043],[.448,.028],[.5,0]];
          bay(0);
          for(const {s,w,x,z} of tables) {
            for(const a of both){
              for(let k=0;k<5;k++){
                const cx=x+w*(k-2)*.197;
                const point=(t,h)=>[cx+w*.195*t[0],.585+.62*h,z+a*(.793-t[1]*(h===0||h===1 ? .23 : 1))];
                const tex=(t,h)=>[(2+246*(.5+a*t[0]))/1024,1-(441-h*438)/1024];
                for(let j=1;j<profile.length;j++){
                  const l=profile[j-1],r=profile[j];
                  for(const [b,t] of [[0,.061],[.061,.95],[.95,1]]){
                    quad([point(l,b),point(r,b),point(r,t),point(l,t)],[tex(l,b),tex(r,b),tex(r,t),tex(l,t)],sheet);
                  }
                }
              }
              b(x,.589,z+a*.782,w,.009,.023,'#cb8371');
              b(x,1.206,z+a*.782,w,.009,.023,'#cb8371');
            }
          }
          bay(2);
          // Top box opens away from the customer. The original art moves
          // with the board, and the handwriting lives on the inner face.
          const hinge=new T.Group();
          hinge.name='Delivery box lid';
          hinge.position.set(mid-.65,1.338,worldZ(4.234));
          const board=own(new T.MeshBasicMaterial({color:'#9e2c1e'}));
          const lid=new T.Mesh(own(new T.BoxGeometry(.483,.009,.451)),board);
          lid.position.z=-.224;hinge.add(lid);
          const note=texture(512,480,(c,w,h)=>{
            c.fillStyle='#d6ad80';c.fillRect(0,0,w,h);
            for(let i=0;i<3900;i++){
              c.fillStyle=i%2?'#74421930':'#fff9dd33';c.fillRect(i*67.91%512,i*i*.743%480,i%5+.3,1.2);
            }
            c.fillStyle='#976434';for(const y of [19,455])c.fillRect(8,y,496,3);
            c.translate(252,213);c.rotate(-.077);c.textAlign='center';
            c.font='bold 43px "Segoe Print", cursive';c.fillStyle='#372221';
            ['East of the detour.','Knock twice on the','projector case when','the picture starts.'].forEach((line,k)=>c.fillText(line,0,65*k-59,434));
            c.fillRect(-181,30,191,3);
          });
          for(const outside of [true,false]){
            const g=own(new T.PlaneGeometry(.467,.438));
            const coords=g.getAttribute('uv');
            for(let n=0;n<coords.count;n++){
              const u=1-coords.getX(n),v=1-coords.getY(n);
              coords.setXY(n,outside?(533+489*u)/1024:u,outside?1-(442-440*v)/1024:v);
            }
            const mat=own(new T.MeshBasicMaterial({map:outside?sheet.map:note,color:'#f3d8c2'}));
            const side=new T.Mesh(g,mat);
            side.rotation.x=outside?-Math.PI/2:Math.PI/2;
            side.position.set(0,outside?.005:-.005,-.224);hinge.add(side);
          }
          scene.add(hinge);
          const prints=hinge.children.slice(1);
          const ease=t=>(t=Math.max(0,Math.min(1,t)),t*t*(3-2*t));
          animate((ms,dt,still,lit)=>{
            lidAge=Math.min(6,lidAge+dt);
            hinge.rotation.x=1.759*(still?Number(lidAge<5.4):ease(lidAge/.53)*(1-ease((lidAge-5.28)/.72)));
            for(const side of prints)side.material.color.setRGB(.94,.81,.73).multiplyScalar(.38+.62*lit);
          });
          for(const x of [.65,1.18]){
            if(x>.7)label(x,1.349,4.01,.45,.426,'top',531,0,493,444);
            for(let j=0;j<3;j++)label(x,1.156+j*.071,3.782,.19,.039,'front',502,789,520,230);
          }
          bay(0);
          label(1.484,.895,1.081,.193,.169,'top',0,788,490,230);
          bay(2);
          // Cut station, rack of pans, service tickets.
          for(const x of [.274,1.561]){
            for(const z of [5.275,5.674])b(x,1.408,z,.035,.57,.035,chromed);
          }
          for(let j=0;j<3;j++){
            const y=1.142+j*.175;
            b(.916,y,5.488,1.353,.027,.491,metal);
            for(let k=0;k<2;k++){
              const x=.626+k*.572;
              r(x,y+.015,5.483,.181,.211,.042,ink,16);
              r(x,y+.057,5.483,.182,.177,.022,gold,16);
              r(x,y+.079,5.483,.161,.155,.006,red,16);
            }
          }
          b(-1.473,1.658,5.183,1.913,.036,.032,chromed);
          for(let j=0;j<7;j++){
            const x=-2.274+j*.18+(j>3?.136:0),y=1.579+rand()*.033;
            // Pin the top margin under the stainless spring. A vertical
            // crease curls the right corner out of contact with the glass.
            const strips=[0,.13,.45,.72,.91,.973,1],width=.122,height=1.667-y+.073;
            const p=(u,v)=>{
              const fold=j===2&&v>.91?Math.sin((v-.91)/.09*Math.PI/2)*.042:0;
              const curl=((1-v)**3)*(u**2)*(.009+.024*((j+2)%4)/3);
              return [x+(u-.5)*width+(1-v)*.008*Math.sin(j*4),
                1.667+height*(v-1)-.008*fold/.042+.13*curl,
                5.161+fold-curl-.008*(1-v)**2];
            };
            for(let a=1;a<strips.length;a++)for(let b=1;b<strips.length;b++){
              const st=uv.map(([u,v])=>[strips[a-1+u],strips[b-1+v]]);
              quad(st.map(q=>p(...q)),st.map(([u,v])=>[(j%4+.009+.982*u)/4,1-(Math.floor(j/4)+.993-.986*v)/2]),chits,.88+.12*strips[b]);
            }
            b(x,1.655,5.159,.033,.033,.015,metal);
          }
        }
        bay(2);
        const signX=taco ? .984 : -1.983;
        for(const t of both)b(signX+t*.39,2.731,3.59,.009,.26,.009,metal);
        b(signX,2.503,3.59,1.105,.283,.056,ink);
        label(signX,2.503,3.556,1.064,.25,'front',0,455,641,146);
        label(signX,2.503,3.624,1.064,.25,'back',0,455,641,146);
        // A till roll and tub of wrapped straws near the counter edge.
        for(const x of [-2.41,-2.193]){
          shade(x,3.912,.292,.32,1.132);
          r(x,1.131,3.912,.074,.081,.133,seat);
          for(let k=0;k<9;k++){
            const a=tau*k/9;
            b(x+.051*Math.cos(a),1.305,3.912+.051*Math.sin(a),.012,.132+rand()*.041,.012,k%2?plaster:cloth);
          }
        }
        b(-1.747,1.137,4.008,.181,.013,.234,plaster);
        ticket(-1.747,1.145,4.008,.179,.232,'top',7);
        b(-1.747,1.146,4.121,.181,.004,.01,seat);
        b(-1.627,1.137,4.015,.012,.012,.146,'#1b4473');
        b(-1.627,1.137,4.07,.014,.014,.05,metal);
        shade(-.214,3.825,.315,.322,1.132);
        r(-.214,1.131,3.825,.086,.082,.022,ink,24);
        r(-.214,1.153,3.825,.076,.076,.018,'#ceb283',24);
        r(-.214,1.171,3.825,.076,.069,.024,'#ceb283',24);
        r(-.214,1.195,3.825,.069,.052,.016,'#dfcaa6',24);
        r(-.214,1.211,3.825,.052,.023,.007,'#dfcaa6',24);
        r(-.214,1.218,3.825,.009,.009,.021,ink);
        r(-.214,1.239,3.825,.021,.022,.009,chromed);
      }
      function feature() {
        return art(768,576,taco?'#e5bf75':'#963620',({rect,dot,poly,type})=>{
          const bg=taco?pine:paper,ink=taco?'#fff2c0':wine;
          for(let k=0;k<2;k++)for(let j=0;j<32;j++)rect(j*24,k*264,24,24,j%2?bg:ink);
          dot(145,143,107,bg);dot(145,143,98,ink);
          type(taco?'$1.19':'$9.99',145,151,77,183,bg,'italic 900','Georgia');
          type(taco?'CRISP BURRITO':'BIG NEW YORKER',502,105,77,468,bg);
          type(taco?'Pinto bean & cheddar':'16″   •   Six foldable slices',502,195,41,451,bg,'italic bold','Georgia');
          rect(0,288,768,288,black);rect(10,298,748,268,paper);
          rect(16,304,736,256,taco?pine:'#7f281c');
          type(taco?'MEXI-FRIES':'PIZZA & A MOVIE',384,388,81,679,yellow,'italic 900','Georgia');
          type(taco?'Golden & crispy    $1.09':'Show your ticket for a free soda',384,486,41,652,paper);
        });
      }
      function pizza() {
        const pie=art(384,384,'#e3994c',({dot,rect})=>{
          dot(192,192,191,'#9e4518');dot(192,192,181,'#edaa51');dot(192,192,168,'#ad3817');dot(192,192,159,'#ffd573');
          for(let j=0;j<3000;j++){
            const a=tau*rand(),d=Math.sqrt(rand())*188;
            dot(192+d*Math.cos(a),192+d*Math.sin(a),rand()*5,['#8d321539','#fff5c554','#cd671b78'][j%3]);
          }
          for(let j=0;j<340;j++){
            const a=tau*rand(),d=Math.sqrt(rand())*176;
            const x=192+d*Math.cos(a),y=192+d*Math.sin(a);
            dot(x,y,rand()*12+1,j%3?'#9b330e32':'#fff2ae68');
            dot(x,y,1+rand()*4,j%3?'#902a155f':'#fff6bf8d');
          }
          for(let j=0;j<18;j++){
            const a=tau*j/(j<12?12:6)+rand()*.12,d=(j<12?123:57)+rand()*11,x=192+d*Math.cos(a),y=192+d*Math.sin(a);
            dot(x,y+1,26,'#9a3d235c');dot(x,y,23,'#8d2b11');dot(x-2,y-2,20,'#ba3a18');
            for(let k=0;k<12;k++)dot(x+rand()*24-12,y+rand()*24-12,rand()*2.1,'#ffb353');
          }
          for(let j=0;j<6;j++)for(let k=0;k<186;k++)rect(192+k*Math.sin(tau*j/6),192+k*Math.cos(tau*j/6),2,2,'#652f18');
        });
        pie.userData.shopFinish=[0,0,141,0];
        const x=1.92,z=1.18;
        shade(x,z,.634);
        r(x,.884,z,.12,.089,.065,metal);r(x,.949,z,.231,.236,.022,ink,24);
        const p=k=>[Math.sin(k*tau/24),-Math.cos(k*tau/24)];
        const pos=(k,y)=>[x+p(k)[0]*.203,y,z+p(k)[1]*.203];
        for(let k=0;k<20;k++){
          quad([pos(k,.97),pos(k+1,.97),pos(k+1,1.002),pos(k,1.002)],uv,gold);
        }
        disc(x,1.002,z,.203,pie,24,20);
        bay(2);
        for(let j=0;j<3;j++)for(const x of [.626,1.198])disc(x,1.229+j*.175,5.483,.169,pie,16);
        bay(0);
        for(const k of [0,20])quad([[x,.97,z],pos(k,.97),pos(k,1.002),[x,1.002,z]],uv,plaster);
        b(1.484,.888,1.081,.202,.006,.187,cloth);
        for(let k=0;k<4;k++)b(1.486,.893,1.044+k*.019,.131-k*.009,.002,.003,ink);
        for(const x of [1.51,2.48]) {
          shade(x,1.45,.213);
          r(x,.884,1.45,.046,.058,.15,red,16);
          r(x,1.028,1.45,.059,.059,.007,'#e0644a',16);
          r(x,1.035,1.45,.054,.054,.002,'#482018',16);
          for(let k=0;k<4;k++){
            const t=k*tau/4;
            b(x+.026*Math.sin(t),1.039,1.45+.026*Math.cos(t),.02,.008,.019,'#ae885d');
          }
          r(x+.022,1.036,1.45,.004,.004,.095,cloth,6);
          r(x+.022,1.13,1.45,.0041,.0041,.001,ink,6);
        }
        bay(1);
        arcade();
      }
      function arcade() {
        // An upright cabinet. The lightbox and CRT share the high score initials.
        const game=art(480,640,black,({dot,type,poly,rect})=>{
          for(let k=0;k<146;k++)dot(rand()*480,rand()*300,rand()*2,'#e6ebff');
          dot(240,239,102,'#fe864a');
          for(let j=0;j<9;j++)rect(134,168+j*17,224,j+1,black);
          poly('#372043',0,201,54,138,175,209,222,199,310,143,412,189,480,133,480,323,0,323);
          rect(0,224,480,134,'#212032');
          type('D E T O U R',241,72,72,409,'#ff336f','italic 900');
          type('D E T O U R',236,66,72,409,'#ffe46f','italic 900');
          for(let k=0;k<512;k+=4)rect(0,k,480,1,'#09092264');
          rect(0,515,480,125,'#100f28');
          type('D E T O U R',244,584,84,431,'#c8326b','italic 900');
          type('D E T O U R',238,576,84,431,yellow,'italic 900');
        });
        const scores=print(480,160*4,c=>{
          for(let state=0;state<4;state++) {
            c.save();c.translate(0,state*160);c.fillStyle=black;c.fillRect(0,0,480,160);
            c.textAlign='center';c.font='bold 36px Courier New';
            const initials=state%2?['DAD','KIT']:['KIT','DAD'];
            const players=state<2?[...initials,'JOE']:['YOU',...initials];
            players.forEach((name,k)=>{
              c.fillStyle=k===0?yellow:'#67edf0';
              c.fillText('0'+(k+1)+'   '+name+'    '+[262700,261000,250400][k],240,43+46*k,412);
            });
            c.fillStyle='#09092264';for(let y=0;y<160;y+=4)c.fillRect(0,y,480,1);c.restore();
          }
        },[0,0,143,191]);
        scores.map.repeat.y=.25;
        let visits=0,present=false;
        onRewind(()=>{visits=0;present=false;});
        animate((ms,dt,still,lit,customers,inside)=>{
          if(inside&&!present)visits++;
          present=inside;
          scores.map.offset.y=(3-((Math.max(1,visits)-1)%2+(arcadeRead?2:0)))/4;
        });
        const road=loop(256,56,16,77,(c,t)=>{
          const base=(x,y,w,h,s)=>{c.fillStyle=s;c.fillRect(x,y,w,h)};
          for(let y=0;y<56;y++){
            const w=7+y*1.79,bend=Math.sin(t*tau)*(56-y)*.087;
            base(0,y,256,1,'#212032');
            base(126-w+bend,y,w*2+4,1,'#fd4087');
            base(129-w*.88+bend,y,w*1.76,1,'#483b6d');
          }
          for(let j=0;j<5;j++){
            const q=(j+(1-t)*2)%5/5,w=2+Math.round(q*q*6);
            base(129-w*.5,Math.floor(55*q*q),w,Math.round(w*1.3),yellow);
          }
          const x=92+Math.round(24*Math.cos(t*tau));
          base(x,39,65,14,black);base(x+8,26,50,11,wine);
          base(x+12,29,41,9,'#1d1737');base(x+4,36,57,9,'#e13350');
          base(x+1,41,63,7,'#902441');base(x+7,41,11,3,'#ffdf86');
          base(x+46,41,11,3,'#ffdf86');base(x+27,44,11,4,paper);
          for(let y=0;y<56;y+=2)base(0,y,256,1,'#12052233');
        });
        game.userData.shopFinish=[0,0,138,188];
        const z=3.17;
        block(2.571,z,.818,.826);
        b(2.586,.609,z,.691,.986,.774,ink);
        b(2.505,1.136,z,.81,.094,.78,red);
        for(const s of both){
          b(2.57,1.519,z+s*.38,.692,.905,.04,ink);
          b(2.21,1.527,z+s*.38,.022,.884,.042,gold);
        }
        b(2.68,1.512,z,.442,.692,.741,dark);
        f(2.453,1.523,z,.564,.542,game,'left',uv.map(([u,v])=>[u,.2+.8*v]));
        f(2.45,1.339,z,.562,.166,scores,'left',uv.map(([u,v])=>[u,.009+.982*v]));
        f(2.451,1.503,z,.563,.108,road,'left',uv.map(([u,v])=>[u,.027+.946*v]));
        b(2.539,1.995,z,.746,.225,.805,ink);
        f(2.162,1.995,z,.704,.175,game,'left',uv.map(([u,v])=>[u,.192*v]));
        b(2.229,.757,z,.036,.36,.254,metal);
        b(2.14,1.185,z,.059,.004,.102,plaster);
        for(const s of both){
          b(2.205,.838,z+.054*s,.024,.071,.059,red);
          b(2.19,.84,z+.054*s,.009,.042,.009,ink);
          r(2.14,1.188,z+s*.022,.015,.015,.004,chromed);
        }
        r(2.244,1.182,z+.203,.047,.034,.009,ink);
        r(2.244,1.191,z+.203,.018,.014,.081,metal);
        for(let h=0;h<8;h++){
          const radius=k=>.036*Math.sin(k*Math.PI/8);
          r(2.244,1.254+h*.009,z+.203,radius(h),radius(h+1),.009,red,14);
        }
        for(let j=0;j<3;j++){
          const q=z-.213+j*.071;
          r(2.221,1.182,q,.029,.029,.007,ink,16);
          r(2.221,1.189,q,.024,.023,.012,j?gold:cloth,16);
          r(2.221,1.201,q,.023,.019,.003,j?gold:cloth,16);
        }
      }
      function cups() {
        // Thread between two waxed paper cups, ketchup bridge, matching number.
        for(const x of [.974,1.501]){
          shade(x,1.14,.207);
          const p=(j,y,w)=>[x+w*Math.cos(j*tau/16),y,1.14+w*Math.sin(j*tau/16)];
          r(x,.889,1.14,.043,.043,.003,'#997353',16);
          r(x,.892,1.14,.005,.005,.001,ink,8);
          r(x,.893,1.14,.002,.002,.009,red,8);
          for(const a of [-1,1])b(x+.004*a,.901,1.14,.008,.005,.006,red);
          for(let k=0;k<16;k++){
            const panel=(y,h,a,d,m)=>quad([p(k,y,a),p(k+1,y,a),p(k+1,h,d),p(k,h,d)],uv,m,.82+.17*Math.sin((k+.5)*tau/16));
            if(k!==(x<1?0:8))panel(.884,.889,.042,.043,'#b4936b');
            panel(.889,.944,.043,.05,cloth);panel(.944,.99,.05,.056,teal);
            panel(.99,1.049,.056,.064,cloth);panel(1.049,1.056,.064,.067,plaster);
            panel(1.056,1.059,.067,.062,cloth);panel(1.059,.887,.062,.04,'#ba9676');
          }
        }
        const thread=(k,h)=>[.974+.527*k/24,.884+h+(k===0||k===24?.007:0),1.14+.022*Math.sin(k*tau/24)];
        for(let k=0;k<24;k++) {
          const a=thread(k,0),d=thread(k+1,0);
          quad([a,d,thread(k+1,.005),thread(k,.005)],uv,red);
          quad([a,d,[d[0],d[1],d[2]+.005],[a[0],a[1],a[2]+.005]],uv,red);
        }
        b(1.25,.89,.972,.285,.007,.181,cloth);
        for(let j=0;j<13;j++)b(1.125+j*.02,.897,.944+(.5+.5*Math.cos(Math.PI*(j-3)/3))*.065,.023,.005,.009,red);
        for(let j=0;j<2;j++)b(1.19+.115*j,.896,.976,.009,.005,.095,red);
        b(1.246,.896,.944,.258,.005,.009,red);
        const order=art(192,252,paper,({rect,type})=>{
          type('TAKE OUT',96,27,26,158,black);rect(10,52,172,2,black);
          type('27',96,121,102,163,wine,'bold','Courier New');
          type('10 / 31 / 99',96,206,21,160,black,'bold','Courier New');
        });
        bay(2);
        b(-.92,1.269,3.682,.199,.266,.015,plaster);f(-.92,1.27,3.671,.199,.263,order);
        b(-.92,1.146,3.676,.225,.029,.059,ink);
        const copy=texture(448,320,c=>{
          c.fillStyle='#f7e3b9';c.fillRect(0,0,448,320);
          c.fillStyle='#473b32';c.textAlign='center';c.font='bold 32px Courier New';
          c.fillText('27     •    KITCHEN',224,48);
          c.font='bold 28px Segoe Print, cursive';c.fillText('For the little boy',224,96);c.fillText('in the yellow coat',224,133);
          const pencil=(x,y,w,h)=>{c.fillStyle='#3f4248a1';c.fillRect(x,y,w,h)};
          c.save();c.translate(69,201);c.rotate(-.049);
          for(let k=0;k<7800;k++){
            const x=rand()*307,y=rand()*91-45;
            const bowl=Math.hypot(x-46,y);
            if(bowl<44&&bowl>16||x>84&&x<277&&Math.abs(y)<11||x>205&&x<276&&x%29>6&&y>0&&y<23)pencil(x,y,1+rand()*5,.8);
          }
          c.restore();c.fillStyle='#5a5145';c.fillText('SIDE B',220,290);
        });
        const flap=new T.Mesh(own(new T.PlaneGeometry(.188,.134).translate(0,.067,0)),
          own(new T.MeshBasicMaterial({map:copy,side:T.DoubleSide,color:'#e3d9c4'})));
        flap.name='Order 27 carbon';flap.position.set(mid+.92,1.147,worldZ(3.644));
        flap.rotation.order='YXZ';flap.rotation.y=Math.PI;
        scene.add(flap);
        animate((ms,dt,still,lit)=>{
          slipAge=Math.min(7,slipAge+dt);
          const open=still?Number(slipAge<6):ease01(slipAge/.56)*(1-ease01((slipAge-5.77)/.78));
          flap.rotation.x=Math.PI*(.49-.4*open);
          flap.material.color.setRGB(.86,.8,.69).multiplyScalar(.38+.62*lit);
        });
        // The duplicate stays folded face-down until its free edge is lifted.
        const back=new T.Mesh(flap.geometry,own(new T.MeshBasicMaterial({color:'#cdb78d',side:T.BackSide})));
        back.position.z=-.0007;flap.material.side=T.FrontSide;flap.add(back);
        const map=art(512,300,'#fff4d8',({type,dot,poly,rect})=>{
          type('Help Paco find the trail!',244,31,30,425,pine,'italic bold','Georgia');
          for(let j=0;j<70;j++){
            const x=rand()*473+15,y=23+rand()*201;
            if(y<83)continue;
            rect(x,y+6,4,17,'#61402d');poly(pine,x-13,y+11,x,y-15,x+13,y+11);
          }
          const trail=[[22,214],[63,211],[124,154],[148,165],[202,146],[213,143],[179,157],[186,211],
            [239,257],[332,232],[354,188],[421,149],[478,156]];
          for(let k=1;k<trail.length;k++) {
            const [x,y]=trail[k-1],[u,v]=trail[k];
            for(let j=0;j<65;j++)dot(x+(u-x)*j/65+rand()*3,y+(v-y)*j/65+rand()*4,1+rand()*2.1,'#a51c14c9');
          }
          for(let j=0;j<90;j++)dot(211-rand()*20,141+rand()*14,.5+rand()*2,'#a51c1433');
          rect(243,108,6,56,black);rect(201,80,91,44,black);rect(204,83,85,38,yellow);
          type('DETOUR',246,94,16,76,black);poly(black,217,106,252,106,252,102,266,109,252,116,252,112,217,112);
        });
        bay(0);
        f(-2.1,.89,1.394,.54,.329,map,'top');
        b(-1.788,.894,1.414,.017,.018,.147,red);
        bay(1);
        // Postmix soda dispenser and tray return.
        block(2.568,3.11,.841,1.48);b(2.568,.613,3.11,.841,.99,1.48,teal);
        b(2.568,1.122,3.11,.872,.051,1.519,alloy0);
        b(2.701,1.524,3.18,.44,.752,1.176,ink);
        b(2.422,1.842,3.18,.449,.358,1.201,red);
        for(let j=0;j<6;j++){
          const z=2.71+j*.184;
          b(2.18,1.78,z,.041,.153,.172,[teal,gold,ink,cloth,red,oak][j]);
          r(2.284,1.601,z,.031,.041,.086,ink);b(2.339,1.523,z,.018,.184,.03,metal);
          b(2.242,1.163,z,.153,.026,.158,ink);
        }
      }
    }

    function records() {
      // One sheet of original jacket designs, shared by discs, posters,
      // LPs and the retail divider tabs. No remote art or cover lookups.
      const bands=['SALT LICK','paper moon','The Wires','HOLLOW','TEMPLE ROAD','5:12 AM',
        'Static Field','VALE','wax & wane','Petrol','GOING WEST','THE SUNDAYS OFF',
        'S T I L T S','Low tide','VOLT','Poppy','LITTLE VICTORIES','SIDE B',
        'NIGHT FERRY','PAPER CUT','Air Waves','swim','FIRE SEASON','TRANSMISSION'];
      const palettes=[
        ['#182635','#e58976','#cc9940'],['#822b28','#f3ceb4','#334a57'],['#111215','#e6e8dd','#ad260e'],
        ['#9aaaa5','#253444','#ffd680'],['#512a40','#d6ae72','#1d202a'],['#145462','#c69996','#efe3b2']
      ];
      const records=art(1536,1024,black,({c,rect,dot,type,poly})=>{
        bands.forEach((band,k)=>{
          c.save();c.translate(256*(k%6),256*Math.floor(k/6));c.beginPath();c.rect(0,0,256,256);c.clip();
          const [bg,fg,accent]=palettes[(k*3+Math.floor(k/6)*2+Math.floor(k/2))%6];
          const grad=c.createLinearGradient(0,0,0,254);
          grad.addColorStop(0,bg);grad.addColorStop(.76,accent);grad.addColorStop(1,bg);rect(0,0,256,256,grad);
          if(k===17) {
            rect(0,0,256,256,'#b09970');dot(128,128,122,'#141216');
            for(let j=0;j<232;j++){
              c.strokeStyle=j%4?'#55535c':'#25242c';c.lineWidth=.52;
              c.beginPath();c.arc(128,128,42+rand()*76,-1.7+rand()*3,2.6+rand());c.stroke();
            }
            dot(128,128,42,paper);dot(128,128,2,black);
            type('SIDE B',128,112,17,52,black,'bold','Courier New');
            type('TEST • 1/1',128,147,11,56,black,'bold','Courier New');
          } else {
            switch(k%6) {
              case 0:
                dot(166,101,55,fg);
                for(let j=0;j<4;j++) {
                  const edge=[0,260];
                  for(let t=0;t<40;t++)edge.push(t*7,111+j*35+10*rand()+32*Math.sin(t*.13+j+k*.2));
                  poly([accent,bg,'#1b2a30','#101113'][j],...edge,260,260);
                }
                for(let t=0;t<46;t++) {
                  const x=rand()*260,y=255,h=rand()*123;
                  for(let p=0;p<4;p++)poly('#101113',x-h*.14,y-h*.19*p,x,y-h*(p*.19+.486),x+h*.14,y-h*.19*p);
                }
                break;
              case 1:
                rect(0,0,256,256,bg);
                for(let j=20;j>0;j--)dot(71+rand()*4,147+rand()*3,j*6,j%2?bg:accent);
                for(let j=0;j<21;j++)rect(96+rand()*80,80+j*5,rand()*103,3,fg);
                break;
              case 2:
                for(let j=0;j<260;j++)dot(rand()*256,rand()*256,rand()*1.35,fg);
                dot(131,121,79,fg);dot(125,118,77,black);
                for(let j=0;j<200;j++)rect(rand()*251,195+rand()*63,rand()*18,rand()*2,rand()<.4?fg:bg);
                break;
              case 3:
                for(let n=0;n<40;n++) {
                  const x=rand()*265-14,h=16+rand()*143;
                  rect(x,256-h,34,h,bg);
                  for(let j=0;j<h/9;j++)for(let l=0;l<4;l++)if(rand()>.64)rect(x+l*7+3,260-h+j*9,3,5,fg);
                }
                break;
              case 4:
                for(let j=0;j<11;j++){
                  const shift=rand()*60-30;
                  poly(j%3===0?accent:j%2?fg:bg,40+j*17,0,135+shift+j*19,256,j*19-110,256);
                }
                rect(36,87,184,64,bg);
                break;
              case 5:
                for(let j=0;j<8;j++)for(let t=0;t<64;t++){
                  const a=t*4,r=Math.sin(t*.2+j*.6)*14*rand();
                  rect(a,69+j*18-r,3,3+Math.abs(r),j%2?fg:accent);
                }
                break;
            }
            const y=k%6===4?119:k%3===0?216:36;
            type(band,128,y,36+(k%3)*12,226,'#121213',k%2?'italic 900':'900',k%3?'Arial':'Georgia');
            type(band,126,y-2,36+(k%3)*12,226,k%3===0?paper:fg,k%2?'italic 900':'900',k%3?'Arial':'Georgia');
            for(let j=0;j<800;j++)rect(rand()*256,rand()*256,rand()*2+1,rand()*2,j%2?'#ffffff27':'#12121734');
          }
          rect(0,0,256,3,'#ffffff5a');rect(0,252,256,4,'#201d2382');
          rect(0,0,6,256,'#16161cbe');rect(8,0,2,256,'#fff6e458');
          if(k%3===0) {
            rect(193,205,54,36,yellow);type('$11.99',220,224,18,49,black);
          }
          c.restore();
        });
      });
      records.userData.shopFinish=[0,0,161,0];
      function sleeve(x,y,z,w,k,side=0,lean=0,proof=false) {
        if(!proof&&k===17)k=12;
        const ax=side===0?1:side===2?-1:0,az=side===2?0:side;
        const p=(u,v)=>[x+ax*u-az*lean*v,y+v,z+az*u+ax*lean*v];
        const d=w/2;
        quad([p(-d,-d),p(d,-d),p(d,d),p(-d,d)],
          uv.map(([u,v])=>[(k%6+.006+.988*u)/6,1-(Math.floor(k/6)+.994-.988*v)/4]),records);
      }
      const sign=art(1408,192,yellow,({type,rect})=>{
        type('TOWER RECORDS',702,105,169,1329,'#c4221c','italic 900');
        rect(0,6,1408,6,wine);rect(0,180,1408,6,wine);
      });
      const tags=art(768,384,yellow,({type,rect})=>{
        ['ALTERNATIVE','CHART CDs','LOCAL BANDS','IMPORTS','ROCK / POP','VINYL • USED'].forEach((t,k)=>{
          const x=k%2*384,y=Math.floor(k/2)*128;
          rect(x+4,y+4,376,120,black);rect(x+9,y+9,366,110,k%2?wine:black);
          type(t,x+192,y+66,56,338,k%2?paper:yellow);
        });
      });
      function tag(x,y,z,w,h,k) {
        quad([[x-w/2,y-h/2,z],[x+w/2,y-h/2,z],[x+w/2,y+h/2,z],[x-w/2,y+h/2,z]],
          uv.map(([u,v])=>[(k%2+u)*.5,1-(Math.floor(k/2)+1-v)/3]),tags);
      }
      // Store-made title cards. These do not reproduce the record sleeves.
      const charts=art(1024,256,paper,({c,rect,type,dot,poly})=>{
        const titles=[['SANTANA','SUPERNATURAL','#cb4123','#ffd452'],['BACKSTREET BOYS','MILLENNIUM','#b7e1ec','#112e5e'],
          ['Britney Spears','…Baby One More Time','#e9c0d8','#a50d62'],['T L C','FanMail','#232740','#b0cedd']];
        titles.forEach(([artist,title,bg,fg],j)=>{
          c.save();c.translate(j*256,0);c.beginPath();c.rect(0,0,256,256);c.clip();
          rect(0,0,256,256,bg);
          if(!j){
            for(let k=0;k<28;k++){
              c.save();c.translate(135,137);c.rotate(k*tau/28);poly(k%2?'#f88026':fg,0,0,-9,102,4,76);c.restore();
            }
            dot(135,137,45,'#36488a');dot(135,137,38,fg);dot(135,137,14,wine);dot(135,137,6,black);
          }else if(j===1){
            for(let k=0;k<14;k++)poly('#fffef965',104+k*5,131,-40+k*32,0,-11+k*32,250);
            for(let k=0;k<5;k++)dot(59+k*37,132+12*Math.cos(k*1.56),12,fg);
          }else if(j===2){
            for(let k=0;k<22;k++)dot(156,133,101-k*4,k%2?'#efdce3':'#f3b2bc');
            type('…',127,106,154,172,fg,'900','Georgia');
          }else{
            for(let k=0;k<102;k++)rect((k*33)%256,66+k*13%114,1+k%3,4+k%21,'#85b1d656');
            type('@',128,128,112,140,fg);
          }
          type(artist,126,42,39,219,fg,'italic 900',j===2?'Georgia':'Arial');
          rect(0,201,256,55,fg);type(title,127,228,29,234,bg);
          rect(183,160,65,33,yellow);type('$11.99',215,177,22,58,black,'900','Courier New');
          rect(0,0,256,3,'#fff8ef99');poly('#ffffff28',143,0,164,0,48,256,27,256);
          c.restore();
        });
      });
      function compactDiscs(a,d,j,row){
        const base=1.016+.061*row;
        b(a,(base+.993)/2,d+.081,.311,base-.993,.252,ink);
        b(a,base+.029,d+.081,.006,.058,.252,metal);
        for(let p=0;p<2;p++){
          const x=a+(p-.5)*.153,idx=(j*3+p+row*2)%4;
          const label=uv.map(([u,v])=>[(idx+.003+.994*u)/4,.004+.992*v]);
          const count=9+(j*7+p*5+row*3)%10;
          for(let k=0;k<count;k++){
            const z=d-.028+.011*k;
            if(k===0||k===count-1){
              b(x,base+.063,z,.143,.126,.010,metal);
              b(x-.066,base+.063,z-.005,.01,.126,.003,dark);
              f(x+.004,base+.063,z-.006,.131,.122,charts,'front',label);
              if(k)f(x,base+.063,z+.006,.135,.123,charts,'back',label);
            }else {
              b(x,base+.062,z,.142,.123,.01,k%3===1?metal:dark);
              b(x,base+.124,z,.128,.002,.009,[cloth,'#7f5c53','#5a6676','#977140'][idx]);
            }
          }
        }
      }
      // Endcaps step toward the checkout. Give each row a little space
      // before the next so the spines stay legible at grazing angles.
      const bin=(x,z,n,tagIndex)=>{
        const w=.317*n+.058;
        b(x,.561,z,w-.073,.863,.873,'#332822');
        b(x,.211,z,w-.046,.19,.908,dark);
        b(x,.891,z,w,.204,.922,beam);
        b(x,.883,z-.469,w,.199,.023,red);
        tag(x,.881,z-.484,w*.79,.158,tagIndex);
        for(const s of both){
          const edge=x+s*(w-.035)*.5;
          b(edge,1.058,z,.033,.309,.915,ink);
          for(const h of [.397,.747,1.15])b(edge,h,z,.05,.032,.916,'#825436');
        }
        for(let j=0;j<n;j++){
          const a=x+.317*(j-(n-1)*.5);
          for(let row=0;row<3;row++) {
            const d=z-.35+.266*row, y=1.127+.053*row;
            if(tagIndex===1&&j!==2){compactDiscs(a,d,j,row);continue;}
            const test=tagIndex===1&&j===2&&row===0;
            const k=(j*7+row*5+tagIndex*2)%24;
            b(a,y,d+.093,.302,.281,.141,'#37312d');
            const rise=test?.127:rand()*.048;
            if(!test)b(a,y+rise,d+.012,.302,.302,.012,cloth);
            if(test||tagIndex===2&&j===0&&row===0){
              // The first jacket hinges on its bottom hem. Follow the DJ's
              // actual reach instead of firing an independent timer.
              const g=own(new T.PlaneGeometry(.304,.304).translate(0,.152,0));
              const st=g.attributes.uv;
              const artIndex=test?17:k;
              for(let m=0;m<st.count;m++)st.setXY(m,(artIndex%6+.006+.988*st.getX(m))/6,1-(Math.floor(artIndex/6)+.994-.988*st.getY(m))/4);
              const cover=new T.Mesh(g,own(new T.MeshBasicMaterial({map:records.map,side:T.DoubleSide})));
              cover.name=test?'Test pressing sleeve':'First record sleeve';
              const baseY=test?y+rise-.152:1.006,baseZ=worldZ(d-.027);
              cover.position.set(mid-a,baseY,baseZ);
              cover.rotation.order='YXZ';cover.rotation.y=Math.PI;cover.rotation.x=-.084;
              scene.add(cover);
              let tilt=0,velocity=0;
              animate((ms,dt,still,lit,customers)=>{
                if(test){
                  sleeveAge=Math.min(6,sleeveAge+dt);
                  const lift=still?Number(sleeveAge<5.4):ease01(sleeveAge/.54)*(1-ease01((sleeveAge-5.37)/.63));
                  cover.position.set(mid-a,baseY+.134*lift,baseZ-.042*lift);
                  cover.rotation.x=-.084+.319*lift;
                  cover.material.color.setScalar(.31+.64*lit);
                  return;
                }
                const reach=customers.find(v=>v.id===2&&v.next<0)?.inspectReach||0;
                const target=still?0:ease01((reach-.88)/.12);
                // Fingertips drive the outward stroke. Card stock has a
                // short, compliant return once those fingers let go.
                if(target>=tilt||still){tilt=target;velocity=0;}
                else for(let left=dt;left>0;left-=.012){
                  const h=Math.min(left,.012);
                  velocity+=h*((target-tilt)*780-velocity*43);
                  tilt=Math.max(0,tilt+velocity*h);
                }
                cover.rotation.x=-.084+.219*tilt;
                cover.material.color.setScalar(.22+.63*lit);
              });
            }else sleeve(a,y+rise,d-.014,.304,test?17:k,0,.084,test);
            for(let q=0;q<7;q++)
              b(a,y+.13+rand()*.026,d+.04+q*.019,.301,.035,.016,[plaster,'#62494b',metal,'#c9c8bf',ink][(q+j+row)%5]);
            if(row===2){
              b(a,y+.178,d+.128,.283,.112,.013,j%2?cloth:gold);
              tag(a,y+.2,d+.119,.245,.069,(j+tagIndex)%6);
              sleeve(a,y,d+.173,.301,(5*j+7*tagIndex+3)%17,2);
            }
          }
          b(a,1.02,z-.429,.317,.118,.038,ink);
        }
      };
      // A loop of low bins with cross aisles, then listening stations,
      // then a clear service area at the rear. Keep the test pressing unique.
      for(const [x,z,n,k] of [[1.31,3.08,4,2],[-.214,5.293,6,0],[-.38,11.799,6,4],[.72,14.066,5,3]]){
        bin(x,z,n,k);block(x,z,.317*n+.058,.967);
      }
      bay(1);
      block(.683,2.49,1.677,2.044);
      bin(.683,1.982,5,1);bin(.683,2.996,5,5);
      for(const s of both){
        const x=.683+s*.745;
        b(x,2.566,1.947,.009,.594,.009,metal);
      }
      b(.683,2.245,1.947,1.697,.321,.064,ink);
      tag(.683,2.245,1.911,1.657,.291,1);
      f(.683,2.245,1.982,1.66,.263,sign,'back');
      bay(2);
      b(-.595,2.44,5.722,4.29,.646,.228,ink);
      f(-.595,2.44,5.601,4.22,.585,sign);
      b(-.595,2.099,5.601,4.34,.048,.331,ink);
      b(-.595,2.068,5.493,4.287,.02,.058,'#fffdf2');
      for(let j=0;j<4;j++)b(-.59,.711+j*.342,5.498,4.482,.019,.016,'#ceb283');
      b(-.59,1.193,5.741,4.57,1.765,.223,ink);
      for(let j=0;j<4;j++){
        for(let k=0;k<13;k++)sleeve(-.59+(k-6)*.333,.862+j*.342,5.603,.321,(k+9*j)%24);
        b(-.59,.713+j*.342,5.563,4.473,.046,.123,oak);
      }
      for(const x of [-2.829,1.649])b(x,1.194,5.69,.063,1.86,.335,ink);
      block(-.59,5.71,4.57,.367);
      counter(-1.02,4.160,3.53,ink);
      // The returns counter holds jewel cases, a dealer catalogue, and a
      // used turntable. The slip mat is visible beside the acrylic riser.
      const returns=art(1008,150,'#251f21',({type,rect,dot})=>{
        for(let j=0;j<2;j++)rect(0,j*143,1008,7,yellow);
        type('WE BUY USED CDs',347,73,81,637,yellow,'italic 900');
        for(let j=0;j<3;j++){
          const x=733+j*94;
          dot(x,75,58,black);dot(x,75,56,j===1?'#efe7d4':'#829ca9');dot(x,75,29,wine);dot(x,75,9,black);
        }
      });
      f(-1.02,.674,3.845,3.264,.452,returns);
      b(.264,1.18,4.163,.549,.097,.394,metal);
      r(.205,1.226,4.160,.183,.183,.024,ink,32);
      // Keep the label and lacquer on one moving disc. Handling the test
      // pressing stops the motor, parks the arm and exposes the B side.
      clue('acetate','Turn the test pressing over',.205,1.253,4.16,.255,'One copy  /  Do not sell','',sound=>{
        if(flipTime<1.96)return 'The needle lifts clear. Wait for the arm to settle.';
        flipTime=0;sound?.lift?.();
        return sideB?'Side A. A boy laughs, then whispers, “His hands used to be bigger than mine.”':
          'The needle keeps falling into the same groove. Side B has a fingerprint in the soft black lacquer. It fits your thumb.';
      });
      const arm=new T.Group();
      arm.name='Tower tonearm';arm.position.set(mid-.448,1.276,worldZ(4.263));scene.add(arm);
      function piece(w,h,d,y,z,color){
        const mesh=new T.Mesh(own(new T.BoxGeometry(w,h,d)),own(new T.MeshBasicMaterial({color})));
        mesh.position.set(0,y,z);arm.add(mesh);
      }
      const rail=new T.Mesh(own(new T.CylinderGeometry(.005,.005,.271,16)),own(new T.MeshStandardMaterial({color:'#d3d2cb',metalness:.6,roughness:.32,emissive:'#483e34'})));
      rail.position.z=-.085;rail.rotation.x=Math.PI/2;arm.add(rail);
      piece(.032,.031,.035,0,.044,'#454243');
      piece(.023,.016,.031,-.011,-.212,'#251f29');
      piece(.004,.006,.004,-.021,-.22,'#efe1bd');
      r(.448,1.222,4.263,.035,.034,.057,ink);
      r(.448,1.231,4.053,.011,.011,.033,metal);
      r(.205,1.25,4.160,.004,.004,.016,chromed,6);
      const pressing=new T.Group();scene.add(pressing);
      pressing.name='Tower test pressing';pressing.position.set(mid-.205,1.252,worldZ(4.16));
      const rim=own(new T.CircleGeometry(.171,48));
      for(const side of [0,1]){
        const surface=art(512,512,'#15171a',({c,dot,rect,type})=>{
          for(let k=78;k<256;k+=2){
            c.beginPath();c.strokeStyle=k%5===0?'#434049':'#262933';c.arc(256,256,k,0,tau);c.stroke();
          }
          const cone=c.createConicGradient(.2,256,256);
          for(const t of [0,.5]){
            cone.addColorStop(t,'#ffffff00');cone.addColorStop(t+.1,'#888fb648');cone.addColorStop(t+.18,'#ffffff00');
          }
          rect(0,0,512,512,cone);
          dot(256,256,78,side?pine:wine);dot(256,256,58,side?'#287e63':'#db522f');dot(256,256,5,black);
          type(side?'TEST • B':'TEST • A',256,225,21,104,paper);rect(228,278,56,4,paper);
          if(side){
            c.save();c.translate(166,423);c.rotate(.38);c.lineWidth=1.3;
            for(let j=1;j<12;j++){
              c.beginPath();c.ellipse(0,j*.35,j*2,j*2.46,-.3,.3,6.02-j*.053);c.strokeStyle='#cec5a795';c.stroke();
            }
            c.restore();
          }
        });
        const face=new T.Mesh(rim,own(new T.MeshBasicMaterial({map:surface.map})));
        face.rotation.x=side?Math.PI/2:-Math.PI/2;
        pressing.add(face);
      }
      let travel=2.8,sideB=false,flipTime=Infinity;
      const platterZ=pressing.position.z;
      onRewind(()=>{
        flipTime=Infinity;travel=2.8;sideB=false;
        pressing.position.set(mid-.205,1.252,platterZ);pressing.rotation.x=0;
        for(const side of pressing.children)side.rotation.z=0;
      });
      const clamp=t=>Math.max(0,Math.min(1,t));
      function setArm(turn,lift){
        arm.rotation.order='YXZ';
        arm.rotation.y=-turn;arm.rotation.x=lift;
      }
      setArm(.55,0);
      animate((ms,dt,still,lit)=>{
        const changed=flipTime<1.96;
        if(changed){
          flipTime=still?1.96:Math.min(1.96,flipTime+dt);
          const raised=ease01((flipTime-.66)/.33)*(1-ease01((flipTime-1.56)/.4));
          pressing.position.y=1.252+.219*raised;
          pressing.position.z=platterZ-.151*raised;
          const turn=ease01((flipTime-.96)/.62);
          pressing.rotation.x=Math.PI*(sideB?1-turn:turn);
          if(flipTime===1.96){sideB=!sideB;travel=0;}
        }
        if(!still&&lit>.1&&!changed)travel=Math.min(43,travel+dt);
        const playing=travel<43&&!changed;
        const engage=ease01((travel-.42)/.94)*(1-ease01((travel-40.2)/.94));
        const load=changed?1-ease01((flipTime-.19)/.45):1;
        const inward=clamp((travel-1.47)/38.12);
        const lift=changed?ease01(flipTime/.18)*(1-ease01((flipTime-.66)/.26)):
          ease01(travel/.29)*(1-ease01((travel-1.36)/.28))+ease01((travel-39.84)/.29)*(1-ease01((travel-41.2)/.27));
        setArm(-.026+(.53+.408*inward)*engage*load,.091*lift);
        const rate=playing?ease01(travel/.87)*(1-ease01((travel-41.44)/1.49)):0;
        if(!still&&lit>.1)for(const [j,face] of pressing.children.entries())face.rotation.z=(face.rotation.z+(j?1:-1)*dt*tau/1.8*rate)%tau;
        for(const face of pressing.children)face.material.color.setScalar(.31+.61*lit);
      });
      b(.448,1.235,4.018,.093,.018,.038,metal);
      b(.448,1.243,4.018,.051,.006,.008,'#c5321e');
      for(let j=0;j<3;j++)b(.415+j*.031,1.236,4.074,.028,.019,.026,j?ink:alloy0);
      for(let j=0;j<12;j++) {
        const x=-.532+(j%3)*.165,y=1.139+.014*Math.floor(j/3),z=4.086;
        b(x,y,z,.147,.012,.127,j%2?alloy0:dark);
        if(j>=9)f(x,y+.007,z,.143,.124,records,'top',uv.map(([u,v])=>[(j%6+u)/6,(2+v)/4]));
      }
      const jackets=art(768,256,paper,({c,rect,type,dot})=>{
        const tracks=['Little Beast','Burned Out','Lock & Key','Morning News','Northbound','The Quarry',
          'Riptide','Cold Snap','New Year','Seven Miles','Turbines','Crush','Four Wheels','Blackout','One More Night'];
        for(let j=0;j<3;j++){
          c.save();c.translate(256*j,0);
          const k=12+j,[bg,fg,accent]=palettes[(k*3+Math.floor(k/6)*2+Math.floor(k/2))%6];
          rect(0,0,256,256,bg);rect(12,12,232,40,accent);
          type(bands[k],128,32,30,212,j===2?black:paper);
          for(let q=0;q<2;q++){
            const x=67+q*120;
            type(q?'SIDE B':'SIDE A',x,75,13,89,fg);
            for(let t=0;t<5;t++)type(tracks[(j*5+q*5+t)%15],x,96+t*16,12,98,fg,'bold','Georgia');
          }
          rect(12,174,232,2,accent);
          type('CEDAR SOUND     •     CR  -  10'+k,128,189,11,206,fg);
          rect(164,204,80,39,paper);
          for(let t=0;t<22;t++)rect(168+t*3.3,207,1.1+rand()*1.6,24,black);
          type('8  012986  0'+k+'  4',204,237,7,74,black);
          dot(31,224,16,accent);dot(31,224,7,bg);dot(31,224,2,fg);
          type('℗ 199'+(5+j)+'   /   STEREO',103,220,10,98,fg);
          type('BELLINGHAM, WA',103,233,9,98,fg);
          c.restore();
        }
      });
      // A shallow counter stand keeps these jackets upright, clear of the till.
      b(-2.268,1.141,4.145,.973,.02,.194,metal);
      for(const s of both)b(-2.268,1.168,4.145+s*.016,.966,.04,.01,ink);
      for(let j=0;j<3;j++){
        const x=-2.589+j*.321;
        b(x,1.306,4.145,.31,.31,.017,cloth);
        sleeve(x,1.306,4.135,.309,12+j);
        f(x,1.306,4.155,.309,.309,jackets,'back',uv.map(([u,v])=>[(j+.004+.992*u)/3,v]));
      }
      bay(0);
      // The radio in the window sits on a stack of separates.
      block(-2.30,.44,1.079,.565);
      b(-2.30,.51,.44,1.031,.796,.514,ink);
      b(-2.30,.921,.44,1.082,.058,.567,oak);
      for(let j=0;j<3;j++){
        const y=.337+j*.211;
        b(-2.30,y,.44,.882,.188,.545,j===1?metal:'#323336');
        for(const side of ['front','back']){
          const z=side==='front'?.163:.717;
          f(-2.3,y,z,.583,.1,ink,side);
          for(let k=0;k<21;k++)f(-2.531+k*.022,y,z+(side==='front'?-.003:.003),.01,.007+(j===2 ? (.007*k)%.066 : .006),k>17?gold:'#66bba2',side);
        }
      }
      // Keep a clear route from the returns desk to receiving.
      for(const s of both){
        const z=s===1?7.864:8.86,n=s===1?43:34,w=n*.338;
        block(s*2.783,z,.456,w+.103);
        b(2.83*s,.897,z,.295,1.523,w+.061,dark);
        b(2.76*s,.343,z,.394,.44,w+.088,ink);
        for(let j=0;j<3;j++){
          const y=.738+j*.364;
          b(2.716*s,y-.152,z,.345,.057,w+.104,oak);
          for(let k=0;k<n;k++){
            const d=z+(k-(n-1)*.5)*.338;
            b(2.665*s,y,d,.104,.316,.314,ink);
            sleeve(2.603*s,y,d,.314,(k+9*j+11+s*2)%24,-s,.043);
          }
          b(s*2.548,y-.128,z,.019,.047,w+.104,gold);
        }
        for(let k=0;k<3;k++){
          b(2.918*s,2.272,6.39+3.2*k,.112,.439,2.225,ink);
          f(2.855*s,2.272,6.39+3.2*k,2.12,.376,tags,s===1?'left':'right',uv.map(([u,v])=>[(u+(s>0?1:0))/2,1-(k+1-v)/3]));
        }
        for(let j=0;j<(s===1?6:3);j++){
          const d=s===1?.564+j*.741:3.57+j*.742;
          b(s*2.962,2.181,d,.049,.718,.718,ink);
          sleeve(s*2.934,2.181,d,.684,[0,2,9,16,20,3,7,14,1][j+(s===1?0:6)],-s);
        }
      }
      const poster=art(448,512,'#f0c4ae',({rect,poly,type,dot})=>{
        rect(9,9,430,493,black);rect(15,15,418,482,'#ded9b2');
        type('OCTOBER 31',224,65,77,389,black);
        rect(26,107,396,225,black);dot(224,215,104,'#b83a29');
        for(let j=0;j<79;j++){
          const x=26+rand()*388,h=rand()*123;
          poly(black,x-8,332,x+3,326-h,x+14,332);
        }
        type('NIGHT FERRY',224,215,72,375,paper,'italic 900');
        type('+  SALT LICK  +  THE WIRES',224,373,35,397,black);
        type('RIVER HALL  •  $5',224,423,39,385,wine);
        type('ALL AGES  /  DOORS AT DUSK',224,468,24,377,black);
      });
      f(2.929,2.181,4.269,.682,.684,poster,'left');
      const listen=art(640,144,wine,({type,rect})=>{
        type('LISTEN HERE',320,58,83,606,yellow,'italic 900');
        type('LOCAL ARTISTS   /   FREE PREVIEW',320,116,23,598,paper);
      });
      block(-2.745,1.91,.546,1.855);
      b(-2.798,1.136,1.91,.323,2.027,1.807,'#443735');
      b(-2.732,2.299,1.91,.484,.377,1.836,gold);
      f(-2.48,2.299,1.91,1.723,.321,listen,'right');
      b(-2.654,1.146,1.91,.483,.058,1.851,metal);
      const meters=loop(384,32,12,88,(c,t)=>{
        c.fillStyle='#0f181b';c.fillRect(0,0,384,32);
        for(let m=0;m<3;m++)for(let k=0;k<16;k++){
          const h=14+Math.sin(m*2+k*.49+t*tau)*6+Math.cos(m+k*1.3+t*tau*2)*5;
          c.fillStyle=k<13?'#49d6ae':'#f2b43d';
          c.fillRect(m*128+1+k*8,28-h,6,h);
        }
        for(let j=0;j<8;j++){c.fillStyle='#0f181b';c.fillRect(0,j*4,384,1)}
      });
      for(let j=0;j<3;j++){
        const z=1.41+j*.57;
        sleeve(-2.602,1.917,z,.346,[12,20,18][j],1);
        b(-2.574,1.269,z,.177,.173,.457,alloy0);
        b(-2.478,1.292,z-.084,.019,.05,.188,ink);
        f(-2.467,1.292,z-.084,.172,.044,meters,'right',uv.map(([u,v])=>[(j+u)/3,.04+.92*v]));
        b(-2.479,1.299,z+.108,.011,.025,.152,metal);
        b(-2.471,1.299,z+.108,.008,.007,.131,dark);
        for(let k=0;k<5;k++)b(-2.472,1.229,z+.02+k*.039,.034,.031,.023,k?ink:red);
        b(-2.531,1.717,z,.222,.029,.061,metal);
        for(let k=0;k<12;k++) {
          const a=Math.PI*k/12,d=Math.PI*(k+1)/12;
          const p=(v,x)=>[x,1.615+Math.sin(v)*.136,z+Math.cos(v)*.136];
          quad([p(a,-2.563),p(d,-2.563),p(d,-2.485),p(a,-2.485)],uv,metal);
        }
        for(const s of both) {
          b(-2.525,1.567,z+.129*s,.067,.152,.026,metal);
          r(-2.525,1.444,z+.102*s,.029,.046,.03,ink,8);
          r(-2.525,1.474,z+.102*s,.046,.046,.075,ink,8);
          r(-2.525,1.549,z+.102*s,.046,.029,.029,ink,8);
          b(-2.525,1.512,z+.155*s,.089,.095,.022,red);
        }
        for(let k=0;k<26;k++){
          const at=n=>[-2.42-.07*Math.pow(n/13-1,2),1.329+n*.0051,z-.131+.007*Math.sin(n*Math.PI*.5)];
          const p=at(k),q=at(k+1);
          quad([p,q,[q[0],q[1],q[2]+.009],[p[0],p[1],p[2]+.009]],uv,dark);
        }
      }
    }
  }
  // Same model as the key counter. The insert carries the till tape,
  // fluorescent customer display, product keys and service plates.
  function till({box,face,quad,print,materials:m,i},x,y,z){
    const {chromed,ink,dark,plaster,cloth,metal}=m;
    const boxAt=(a,b,c,w,h,d,color)=>box(x+a,y+b,z+c,w,h,d,color);
    const owner=['PIZZA HUT','TACO TIME','TOWER RECORDS','','KODAK PHOTO','ACE HARDWARE'][i];
    const strip=print(512,512,c=>{
      const rect=(x,y,w,h,color)=>{c.fillStyle=color;c.fillRect(x,y,w,h);};
      const type=(s,x,y,size,w,col)=>{c.fillStyle=col;c.font='bold '+size+'px Courier New';c.textAlign='center';c.fillText(s,x,y,w);};
      const g=c.createLinearGradient(0,0,0,144);
      for(const [t,v] of [[0,'#131f1e'],[.3,'#2e4140'],[.32,'#1a2525'],[1,'#091417']])g.addColorStop(t,v);
      rect(0,0,512,146,g);
      type('AMOUNT        TAX    CHANGE',238,28,20,411,'#b6c0aa');
      const [item,amount,cash]=[
        ['PAN PIZZA',299,500],['TACO SALAD',329,500],['CD',1199,2000],null,['PASSPORTS',795,1000],['KEY CUT',99,100]
      ][i];
      const money=cents=>(cents/100).toFixed(2),price=money(amount);
      type('$',61,106,61,48,'#8ceca8');
      c.shadowColor='#67f3aa';c.shadowBlur=11;
      type(price,362,114,92,243,'#a4ffcb');c.shadowBlur=0;
      for(let k=0;k<144;k+=4)rect(0,k,512,1,'#030d183f');
      rect(0,146,330,166,'#40433f');
      const keys=[['VOID','RF','PLU','1','2','7','8','9','×','C','NO SALE'],
        ['SUB','TAX','OFF','3','4','4','5','6','÷','%','CHECK'],
        ['RCPT','R/A','VAT','5','6','1','2','3','–','±','CARD'],
        ['FEED','P/O','CLK','7','8','0','00','.','+','=','CASH']];
      keys.forEach((row,k)=>row.forEach((name,l)=>{
        const a=5+29*l,b=151+39*k;
        rect(a,b,26,34,l<2?'#689695':l>8?'#bb6757':l>4?'#d7d0bd':'#b2a78a');
        rect(a+1,b+2,24,2,'#fffad7a3');type(name,a+13,b+24,18,22,'#1f2021');
      }));
      rect(0,314,330,80,'#262b2b');type('ECR   4500',152,358,43,288,'#ece7d6');
      type('ELECTRONIC  CASH  REGISTER',159,385,18,289,'#ebd6b8');
      rect(0,396,330,116,'#d9d0bc');type('SERVICE  •  206 555 0118',161,427,21,306,'#362a24');
      for(let j=0;j<57;j++)rect(10+j*5.4,436,1+(j*19)%4,42,'#23201e');
      type('S/N  94-0'+(i+3)+'4519',164,503,22,275,'#191614');
      rect(332,146,180,366,'#fff8dc');type(owner,422,182,22,158,'#30312e');
      const entry=(title,value)=>title.padEnd(10)+value.padStart(5);
      const lines=['911 RIVER RD','CEDAR RIVER, WA','10/31/99   21:16','REG 0'+(i+1)+'   CL 07','---------------',
        entry(item,price),entry('CASH',money(cash)),entry('CHANGE',money(cash-amount)),'','THANK YOU'];
      lines.forEach((s,k)=>type(s,422,213+30*k,17,153,'#3c3b39'));
      for(let j=0;j<1500;j++)rect(j*127.8%512,j*j*.917%512,2,1,'#683d2b30');
    },[0,0,119,0]);
    const cut=(a,b,w,h)=>[[a,b+h],[a+w,b+h],[a+w,b],[a,b]].map(([u,v])=>[u/512,1-v/512]);
    const faceAt=(a,b,c,w,h,...uv)=>face(x+a,y+b,z+c,w,h,strip,'front',cut(...uv));
    // Rubber feet, split drawer, key lock and stamped steel top.
    for(const s of [-1,1])for(const t of [-1,1])boxAt(.186*s,.006,.158*t,.056,.012,.051,dark);
    boxAt(0,.062,0,.455,.101,.414,ink);
    // The till stands between customer (-Z) and cashier (+Z). The plain
    // drawer back faces the queue. Lock, handle and drawer parting lines
    // belong on the worker side, with the same orientation in all shops.
    boxAt(0,.065,-.209,.424,.069,.008,'#262529');
    boxAt(0,.114,0,.457,.009,.413,metal);
    boxAt(0,.062,.208,.444,.084,.006,dark);
    boxAt(0,.063,.214,.433,.077,.009,'#474644');
    boxAt(0,.066,.222,.19,.021,.017,metal);
    boxAt(0,.071,.231,.182,.007,.011,chromed);
    boxAt(-.168,.065,.221,.03,.029,.01,chromed);
    boxAt(-.168,.065,.228,.004,.018,.004,ink);
    boxAt(0,.141,.011,.401,.045,.345,plaster);
    boxAt(0,.165,.011,.396,.006,.338,metal);
    boxAt(0,.177,.011,.401,.018,.342,cloth);
    // Overhanging paper hood with angled front and rear shoulders.
    const profile=[[-.16,.185],[-.16,.287],[-.147,.302],[-.131,.309],[-.014,.309],[.003,.301],[.016,.282],[.029,.185]];
    const at=(s,j)=>[x+s*.2,y+profile[j][1],z+profile[j][0]],uv=[[0,0],[1,0],[1,1],[0,1]];
    for(let j=1;j<profile.length;j++){
      quad([at(-1,j-1),at(1,j-1),at(1,j),at(-1,j)],uv,cloth);
      for(const s of [-1,1])quad([at(s,0),at(s,j-1),at(s,j),at(s,0)],uv,plaster);
    }
    boxAt(0,.193,-.163,.383,.007,.007,plaster);
    for(let j=0;j<14;j++)boxAt(.051+j*.009,.244,-.162,.004,.057,.005,metal);
    for(const s of [-1,1]){
      for(let j=0;j<7;j++)boxAt(s*.201,.204+j*.01,-.071,.003,.004,.103,metal);
      for(const dx of [-.183,.183])boxAt(dx,.238+.038*s,-.162,.006,.006,.003,metal);
    }
    faceAt(-.08,.263,-.161,.135,.031,3,316,323,76);
    faceAt(-.108,.217,-.161,.075,.027,2,397,326,113);
    boxAt(-.116,.337,-.079,.054,.084,.049,dark);
    boxAt(-.116,.404,-.074,.239,.095,.064,ink);
    boxAt(-.116,.404,-.107,.222,.075,.007,metal);
    for(let j=0;j<5;j++)boxAt(-.151,.385+j*.009,-.041,.109,.004,.003,metal);
    for(const s of [-1,1])boxAt(-.116+s*.105,.405,-.041,.005,.005,.004,metal);
    strip.userData.shopFinish=[0,0,103,168];
    faceAt(-.116,.404,-.112,.216,.07,1,1,510,143);
    strip.userData.shopFinish=[0,0,69,0];
    boxAt(.108,.312,-.08,.126,.009,.077,plaster);
    boxAt(.108,.318,-.067,.096,.004,.017,ink);
    const tape=cut(335,150,174,357);
    const curl=(s,t)=>[x+.108-s*.038,y+.32+.115*t-.024*t*t,z-.066+.032*t*t];
    for(let k=0;k<6;k++){
      const a=k/6,b=(k+1)/6;
      quad([curl(-1,a),curl(1,a),curl(1,b),curl(-1,b)],
        [[0,a],[1,a],[1,b],[0,b]].map(([u,v])=>[(335+u*174)/512,(5+357*v)/512]),strip);
    }
    // Operator display above a bank of separate tilted, moulded keys.
    boxAt(-.027,.253,.027,.286,.066,.053,dark);
    boxAt(-.027,.253,.055,.269,.056,.007,metal);
    strip.userData.shopFinish=[0,0,91,166];
    face(x-.027,y+.253,z+.059,.254,.051,strip,'back',cut(1,1,510,143));
    strip.userData.shopFinish=[0,0,49,0];
    boxAt(0,.19,.115,.379,.008,.142,dark);
    for(let j=0;j<4;j++)for(let k=0;k<11;k++){
      const a=.166-.0332*k,d=.067+j*.033,h=.215-j*.004;
      boxAt(a,(h+.187)*.5,d,.031,h-.193,.03,k>8?'#803f30':metal);
      quad([[x+a+.015,y+h-.002,z+d+.014],[x+a-.015,y+h-.002,z+d+.014],
        [x+a-.015,y+h+.002,z+d-.014],[x+a+.015,y+h+.002,z+d-.014]],cut(5+k*29,151+j*39,26,34),strip);
    }
    // Strain relief and a short lead into the counter grommet.
    boxAt(.231,.066,-.114,.012,.017,.021,metal);
    boxAt(.279,.002,-.117,.045,.004,.041,dark);
    for(let j=0;j<8;j++){
      const p=(n,h,d)=>[x+.232+.047*Math.sin(n*Math.PI/16),y+.066*Math.cos(n*Math.PI/16)+h,z-.115+d];
      quad([p(j,0,0),p(j+1,0,0),p(j+1,.006,0),p(j,.006,0)],uv,dark);
      quad([p(j,0,0),p(j+1,0,0),p(j+1,0,.006),p(j,0,.006)],uv,dark);
    }
    if(i===5)face(x+.54,y+.003,z-.04,.127,.26,strip,'top',tape);
  }
  window.GosterDining={build,till};
})();
