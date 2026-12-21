/* Three trades on the north row. Dimensions in metres. A repaired washer,
   a tabletop minilab and a key counter with a live switchboard. */
(() => {
  'use strict';
  function build({i,bay,worldZ,light,box:b,face:f,round,clue,block,materials:m,print,quad,T,mid,own,scene,texture,animate,circuit,opaque,onRewind}) {
    const {ink,dark,metal,chromed,cloth,teal,oak,redSeat:red,mustard:gold}=m, paper='#f1e8d4', navy='#16304d', slate='#232526';
    const poster=(w,h,fn)=>print(w,h,c=>{
      const rect=(x,y,w,h,fill)=>{c.fillStyle=fill;c.fillRect(x,y,w,h)};
      const type=(s,x,y,size,width,color=paper,family='Arial',weight='bold')=>{
        c.font=weight+' '+size+'px '+family;c.textAlign='center';c.textBaseline='middle';c.fillStyle=color;c.fillText(s,x,y,width);
      };
      const circle=(x,y,r,fill)=>{c.fillStyle=fill;c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.fill();};
      fn(rect,type,circle,c);
      for(let k=0;k<w*1.4;k++)rect(k*37.1%w,((k+3)*k*11.31)%h,k%3+1,1,k%4?'#150b051d':'#ffffff25');
    });
    const notice=(name,sub,slogan,col,light=paper)=>poster(608,260,(r,t)=>{
      r(0,0,608,260,light);r(7,7,594,246,col);r(15,15,578,230,light);r(15,15,578,101,col);
      t(name,304,68,68,556,light); t(sub,304,166,46,555,col);t(slogan,304,216,25,556,col,'Courier New');
    });
    // The two curved forms have no box in the shadow grid.
    const grounded=print(96,96,c=>{
      if(i===3){
        for(let j=0;j<14;j++){
          c.fillStyle='rgba(15,13,9,'+(.006+j*.012)+')';
          c.fillRect(j+2,j+2,92-j*2,92-j*2);
        }
      }else{
        const g=c.createRadialGradient(48,48,1,48,48,48);
        g.addColorStop(0,'#201812bf');g.addColorStop(.71,'#1d1913a4');g.addColorStop(1,'#1c140c00');
        c.fillStyle=g;c.fillRect(0,0,96,96);
      }
    });
    if(grounded){grounded.transparent=true;grounded.depthWrite=false;}
    const rails=(cx,z,w,depth,ys)=>{
      for(const dx of [-1,1])for(const dz of [-1,1])b(cx+dx*(w/2-.034),1.117,z+dz*(depth/2-.024),.047,2.01,.042,metal);
      for(const y of ys){
        b(cx,y,z,w,.035,depth,cloth);b(cx,y-.012,z-depth/2,.013+w,.058,.023,metal);
      }
      block(cx,z,w,depth);
    };
    // The writing desk opens along its long side. Keep the original
    // footprints for navigation and recess the plinth under each carcass.
    const cabinet=(x,y,z,w,h,d,col,side=false)=>{
      block(x,z,w,d);
      const run=side?d:w,deep=side?w:d;
      const part=(u,v,n,l,t,p,c)=>side?
        b(x+w/2-n,y+v,z+u,p,t,l,c):b(x+u,y+v,z-d/2+n,l,t,p,c);
      part(0,.055,deep/2+.044,run-.118,.11,deep-.162,dark);
      part(0,h/2+.028,deep/2+.014,run-.055,h-.151,deep-.07,col);
      b(x,y+h-.033,z,w,.066,d,ink);b(x,y+h-.009,z,w+.01,.022,d+.01,cloth);
      const n=Math.ceil(run/.54),width=(run-.06)/n;
      for(let j=0;j<n;j++){
        const u=(j+.5-n/2)*width;
        part(u,h-.159,.023,width-.009,.17,.03,col);
        part(u,h*.5-.064,.023,width-.009,h-.373,.03,col);
        for(const [a,v] of [[u,h-.159],[u+(j%2?-1:1)*(width/2-.116),h-.313]]){
          for(const s of [-1,1])part(a+s*.052,v,-.005,.012,.017,.031,metal);
          part(a,v,-.023,.125,.014,.014,chromed);
        }
      }
    };
    function counter(x,z,w,h,top){
      block(x,z,w,.68);b(x,h/2+.05,z,w-.07,h-.12,.61,oak);
      for(const s of [-1,1]){
        b(x,.207,z+s*.312,w-.055,.17,.026,ink);b(x,h-.085,z+s*.311,w-.008,.054,.023,metal);
        if(i===5&&s===1){
          // Three banks of shallow drawers, with brass label holders.
          const slips=poster(432,864,(r,t,o,c)=>{
            const labels=['K01 – K10','K11 – K20','BRASS BLANKS','SPLIT RINGS','MACHINE BOLTS','KEY TAGS','HEX NUTS','WASHERS','BRASS SCREWS'];
            labels.forEach((name,k)=>{
              const y=96*k;
              r(0,y,432,96,k===3?'#eeddaf':'#eee1c4');
              r(0,y,432,6,'#542c17');r(0,y+84,432,3,'#b66542');
              t(name,192,y+50,46,334,slate,'Courier New');
              c.save();c.translate(382,y+51);c.rotate(-.14);
              if(k===1||k===5){
                t('4',-10,4,34,26,'#79594b','Georgia');
                r(-26,2,31,3,slate);
                t('9',18,-2,38,27,navy,'Georgia');
              }else t(String(12+k*2),0,2,31,49,navy,'Georgia');
              c.restore();
            });
          });
          b(x,.571,z+.308,w-.115,.551,.014,ink);
          for(let c=-1;c<=1;c++)for(let j=0;j<3;j++){
            const a=x+c*.444,v=.393+.18*j;
            b(a,v,z+.321,.437,.171,.024,oak);
            b(a,v+.029,z+.336,.154,.044,.008,gold);
            b(a,v+.029,z+.341,.139,.031,.004,cloth);
            const index=(2-j)*3+1-c;
            f(a,v+.029,z+.344,.138,.03,slips,'back',
              [[0,0],[1,0],[1,1],[0,1]].map(([u,w])=>[u,1-(index+.985-.97*w)/9]));
            for(const s of [-1,1])b(a+s*.063,v-.025,z+.347,.015,.023,.034,metal);
            b(a,v-.025,z+.365,.147,.018,.018,chromed);
          }
        }else for(let k=0;k<Math.round(w/.099);k++)b(x-w*.47+k*.098,h/2+.105,z+s*.309,.009,h-.366,.014,'#623720');
      }
      b(x,h-.029,z,w,.058,.678,top);
    }
    // Small moving parts reuse only two triangles per dial or disc.
    function disc(x,y,z,r,draw) {
      const map=texture(384,384,draw),mat=own(new T.MeshBasicMaterial({map,transparent:true,alphaTest:.12,side:T.DoubleSide}));
      const mesh=new T.Mesh(own(new T.PlaneGeometry(r*2,r*2)),mat);
      mesh.rotation.y=Math.PI;mesh.position.set(mid-x,y,worldZ(z));scene.add(mesh);
      return mesh;
    }
    function pinboard(x,y,z,w,h){
      b(x,y,z,w,.034+h,.059,'#603820');
      const board=poster(768,512,(r,t,circle,c)=>{
        r(0,0,768,512,'#965631');
        for(let j=0;j<3500;j++)r((j*39.24)%768,(j*81.87)%512,3,4,j%3?'#e9b3734a':'#411b1850');
        for(let j=0;j<6;j++){
          c.save();c.translate(129+(j%3)*244,136+229*Math.floor(j/3));c.rotate(Math.sin(41*j)*.095);
          r(-100,-104,211,220,'#37241938');r(-103,-110,206,217,[paper,'#ffd175','#cad8da','#f4f2eb','#f0b299',paper][j]);
          t(['MISSING','PIANO','RIDE HOME','BAKE SALE','FOUND','ROOM FOR RENT','LESSONS','CAMERA CLUB','PORTRAITS','FILM SWAP','DARKROOM','WANTED','LOCKSMITH','HELP WANTED','ODD JOBS','TOOL RENTAL','LOST KEYS','CARPENTER'][j+(i-3)*6],0,-74,32,189,slate);
          if(j===0||j===4){
            r(-65,-48,130,78,slate);circle(0,-21,19,'#c8a585');circle(0,15,25,'#d3aa42');r(-19,-43,38,15,'#cf6429');
          } else for(let k=0;k<10;k++)r(-83,-48+7*k,167-(k*13)%51,2.2,slate);
          t(['TRE 911','$15 A LESSON','AFTER 11 PM','SUNDAY','YELLOW COAT','$285 / MONTH','35 MM','TUESDAYS','2 FOR $20','MEET HERE','FOR HIRE','VINTAGE LENSES','CALL BOB','NIGHT SHIFT','ASK FOR KIT','BY THE HOUR','SET OF TWO','FREE QUOTES'][j+(i-3)*6],0,57,21,189,navy);
          for(let q=0;q<11;q++){
            const at=-88+q*17;
            r(at,76,1.5,31,slate);
            if(i===3&&j===2){
              c.save();c.translate(at+9,92);c.rotate(-Math.PI/2);t('0118',0,0,9,26,navy,'Courier New');c.restore();
            }
          }
          if(i===3&&j===2){
            // Someone has taken the far-right tab. A scrap remains caught
            // against the second layer, still white where the paper tore.
            c.beginPath();c.moveTo(82,76);c.lineTo(89,82);c.lineTo(94,78);c.lineTo(103,83);
            c.lineTo(103,108);c.lineTo(82,108);c.closePath();c.fillStyle='#fff9de';c.fill();
            r(82,90,21,17,'#eedbb1');r(82,107,21,3,'#3d211a66');
            for(let q=0;q<18;q++)r(82+q,79+4*Math.sin(q*.48),1,3,'#ba975c');
          }
          circle(0,-98,6,'#a7221e');circle(-2,-100,2,'#ffafa1');c.restore();
        }
      });
      f(x,y,z-.032,w-.054,h-.03,board);
    }
    if(i===3) {
      const faceplate=dryer=>poster(768,256,(r,t,circle)=>{
        r(0,0,768,256,'#bbbcb6');r(6,6,756,244,'#ece9dd');r(16,21,739,218,'#1b242b');
        r(32,43,258,66,dryer?'#722723':'#334b61');t('MAYTAG',161,77,48,229);
        t(dryer?'COMMERCIAL   /   TUMBLE DRY':'COMMERCIAL   /   EXTRA CAPACITY',169,136,18,269);
        t(dryer?'HIGH      LOW      AIR FLUFF':'WHITES     COLORS     DELICATE',165,193,16,265);
        r(306,34,231,185,'#adaca0');
        r(319,51,203,74,slate);
        t(dryer?'25¢    /    10 MIN':'QUARTERS ONLY',422,80,25,187,'#fcd869');
        t(dryer?'ONE QUARTER':'75¢   •   PUSH TO START',420,110,14,177);
        for(const x of dryer?[400]:[352,400,448])r(x,144,19,53,'#18232a');
        if(dryer){
          t('HIGH',588,32,16,61);t('LOW',672,32,16,57);t('AIR',730,73,16,52);
          t('HEAT',648,230,17,118);
        }
        circle(648,129,81,'#b3b5ad');circle(648,129,68,'#373f3e');circle(648,129,35,'#b5b3ad');
        for(let k=0;k<18;k++)circle(648+Math.sin(k*.28)*61,129+Math.cos(k*.28)*61,3,paper);
        r(642,99,10,42,'#2d2f30');
      });
      const plate=faceplate(false),dryPlate=faceplate(true);
      // Curved pressed-steel rim. The rolled lip, black gasket and latch
      // project in front of the drum, including in the low-detail build.
      const ring=(x,y,z,profile,segments=40,side=false)=>{
        const at=(a,r,d)=>side?[x-d,y+Math.cos(a)*r,z+Math.sin(a)*r]:[x+Math.sin(a)*r,y+Math.cos(a)*r,z+d];
        for(let j=1;j<profile.length;j++){
          const [r0,d0]=profile[j-1],[r1,d1,color]=profile[j];
          for(let k=0;k<segments;k++){
            const a=k*2*Math.PI/segments,e=a+2*Math.PI/segments;
            const h=Math.cos((a+e)*.5);
            const reflection=.35+.55*Math.abs(h+.17)+.84*Math.pow(Math.cos(a*3+.63),12);
            quad([at(a,r0,d0),at(e,r0,d0),at(e,r1,d1),at(a,r1,d1)],[[0,0],[1,0],[1,1],[0,1]],color,reflection);
          }
        }
      };
      // The opening is cut all the way through the enameled front panel.
      // Two curved cloth layers sit in a perforated steel basket behind it.
      const perforation=poster(256,256,(r,t,o,c)=>{
        for(let k=0;k<256;k++){
          const gray=66+17*Math.cos(k*.081)+4*Math.cos(k*47);
          r(k,0,1,256,'rgb('+gray+','+(gray+11)+','+(gray+20)+')');
        }
        for(let j=0;j<11;j++)for(let k=0;k<12;k++){
          const x=(k+.25+.5*(j%2))*21,y=11+j*23;
          o(x,y+1,5,'#758190');o(x,y,4,'#18212c');o(x,y-2,3,'#11171b');
        }
      });
      perforation.userData.shopFinish=[138,0,176,0];
      const unit=[[0,0],[1,0],[1,1],[0,1]];
      const spinning=[];
      function machine(x,y,z,size,side,k){
        const p=(u,v,d)=>side?[x-d,y+v,z+u]:[x+u,y+v,z+d];
        const pad=(u,v,d,w,h,t,col)=>b(...p(u,v,d),side?t:w,h,side?w:t,col);
        const r=side?.267:.236, hw=side?.471:.411, height=side?.677:.74,centre=side?.029:.085;
        const pale=k%2?cloth:'#dfdfd6', depth=side?.821:.881;
        pad(0,centre,(depth+.35)*.5,hw*2,height*2,depth-.35,pale);
        for(const s of [-1,1])pad(s*(hw-.013),centre,.192,.026,height*2,.374,pale);
        pad(0,centre+height-.024,.192,hw*2,.048,.374,pale);
        pad(0,(centre+height+size)*.5,.028,hw*2,centre+height-size,.047,pale);
        pad(0,(centre-height-size)*.5,.028,hw*2,height-centre-size,.047,pale);
        const seg=light?24:40;
        const at=(a,t,d)=>p(Math.sin(a)*t,Math.cos(a)*t,d);
        const sheet=a=>p(hw*Math.sin(a)/Math.max(Math.abs(Math.sin(a)),Math.abs(Math.cos(a))),size*Math.cos(a)/Math.max(Math.abs(Math.sin(a)),Math.abs(Math.cos(a))),.004);
        for(let j=0;j<seg;j++){
          const a=j*2*Math.PI/seg,e=a+2*Math.PI/seg;
          quad([sheet(a),sheet(e),at(e,r,0),at(a,r,0)],unit,pale);
          quad([at(a,r,0),at(e,r,0),at(e,r,.332),at(a,r,.332)],[[j%5/5,0],[j%5/5+.2,0],[j%5/5+.2,1],[j%5/5,1]],perforation);
          quad([at(a,r,.332),at(e,r,.332),p(0,0,.332),p(0,0,.332)],[[.5+.49*Math.sin(a),.5+.49*Math.cos(a)],[.5+.49*Math.sin(e),.5+.49*Math.cos(e)],[.5,.5],[.5,.5]],perforation,.53);
        }
        for(const s of [-1,1])for(const t of [-1,1])pad(s*(hw-.054),t*size*.885,-.001,.012,.012,.007,metal);
        if(k%4===0)return;
        const active=!side&&k===1, vertex=[],colors=[];
        const fabrics=['#6e7780','#6d4736','#353e51','#98a8a8','#294856','#6a2f22','#536886'];
        const loops=light?10:15,bands=light?4:6;
        for(let j=0;j<5;j++){
          const fabric=fabrics[(j+k*2)%7],twist=Math.sin(k*2+j*31.4)*.278;
          const point=(u,v)=>{
            const a=u*Math.PI*2/loops, b=(v/bands-.5)*Math.PI;
            const d=.024*Math.sin(4*a+2*b+j*k)+.018*Math.cos(3*a-b+k);
            const q=Math.sin(a)*(.157-.03*(j%2)+d)*Math.cos(b)+.029*Math.cos(j*k);
            const t=.079*Math.sin(b)-.138+.052*(j%3)+twist*q+.018*Math.sin(a*3+b)+.012*Math.sin((j+2)*a-2*b);
            const scale=Math.max(1,Math.hypot(q,t)/(r-.014));
            const depth=.096+.077*(j%3)+(.053+d*.5)*Math.cos(a)*Math.cos(b);
            return active?[-q/scale,t/scale,depth]:p(q/scale,t/scale,depth);
          };
          for(let a=0;a<loops;a++)for(let h=0;h<bands;h++){
            const pts=[point(a,h),point(a+1,h),point(a+1,h+1),point(a,h+1)];
            const shade=(.51+.53*h/bands+.23*Math.sin(a*7+k+h*2))*(j%3===2?.78:1);
            if(active){
              const ink=new T.Color(fabric).multiplyScalar(.59*shade);
              for(const v of [0,1,2,0,2,3]){vertex.push(...pts[v]);colors.push(ink.r,ink.g,ink.b);}
            }else quad(pts,unit,fabric,shade);
          }
        }
        if(active){
          const geom=own(new T.BufferGeometry());
          geom.setAttribute('position',new T.Float32BufferAttribute(vertex,3));
          geom.setAttribute('color',new T.Float32BufferAttribute(colors,3));
          const load=new T.Mesh(geom,own(new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide})));
          load.name='03 laundry';
          load.position.set(mid-x,y,worldZ(z));scene.add(load);
          // Keep one draw for the whole basket. Each folded piece has
          // its own attachment angle and centre of mass in the wet load.
          const positions=geom.getAttribute('position');
          geom.boundingSphere=new T.Sphere(new T.Vector3(0,0,.17),.369);
          spinning.push({positions,rest:positions.array.slice()});
        }
      }
      for(let k=0;k<10;k++){
        bay(k<3?1:2);
        const x=(k<3?k-1:k-6)*.844;
        machine(x,.767,5.017,.402,false,k);
        b(x,1.61,5.47,.831,.036,.89,metal);
        b(x,.17,5.027,.812,.124,.015,ink);
        f(x,1.381,5.008,.795,.264,plate);
        ring(x,.767,5.017,[[.336,.002],[.327,-.017,'#555859'],[.318,-.057,'#c7cdce'],[.305,-.068,'#dee1de'],[.286,-.069,'#8c979e'],[.265,-.049,'#dfe4e5'],[.249,-.048,'#242833'],[.237,-.012,'#13191c']]);
        b(x-.308,.77,4.953,.068,.161,.064,metal);
        for(const dy of [-.06,.06])b(x-.308,.77+dy,4.92,.058,.02,.008,chromed);
        for(const dy of [-.09,.09])b(x+.299,.77+dy,4.925,.041,.036,.079,ink);
        b(x+.299,.77,4.884,.043,.207,.034,'#393431');b(x+.299,.77,4.865,.034,.173,.008,chromed);
        b(x+.021,1.303,4.975,.176,.024,.069,metal);
        for(const p of [-.042,.009,.059])b(x+p,1.318,4.951,.033,.012,.065,chromed);
        ring(x+.274,1.381,5.003,[[.051,0],[.049,-.036,'#999d99'],[.043,-.043,'#d0d9db'],[0,-.043,'#424647']],18);
        b(x+.274,1.396,4.951,.012,.049,.017,cloth);
        if(k===1)f(x,1.203,5.01,.52,.077,poster(432,64,(r,t)=>{r(0,0,432,64,'#ffdc4c');t('3    •    LEAVE ON',216,32,44,404,slate);}));
      }
      block(0,5.47,5.912,.918);
      bay(1);
      block(0,5.47,2.548,.918);
      opaque(0,5.47,2.548,.918,1.63);
      // Utility chase sits behind the island and carries the drain hoses.
      b(0,.824,5.968,2.522,1.424,.111,metal);
      b(0,1.555,5.973,2.557,.053,.157,chromed);
      for(const x of [-.844,0,.844]){
        b(x,.811,6.035,.808,1.294,.027,'#8f918d');
        for(let j=0;j<8;j++)b(x,1.254-j*.034,6.055,.566,.015,.017,ink);
      }
      block(0,5.978,2.566,.213);
      opaque(0,5.978,2.566,.213,1.58);
      const sock=disc(0,.767,4.999,.246,c=>{
        // Only the sock is pressed to the glass, leaving a view into the basket.
        c.save();c.translate(151,175);c.rotate(.28);
        const wool=c.createLinearGradient(-14,7,73,124);
        for(const [a,v] of [[0,'#a13023'],[.3,'#ea6949'],[.55,'#852017'],[.64,'#c74332'],[.8,'#7d221a'],[1,'#b44130']])wool.addColorStop(a,v);
        c.beginPath();c.moveTo(-26,0);c.lineTo(25,-7);c.bezierCurveTo(36,27,10,71,46,85);
        c.bezierCurveTo(72,94,101,71,110,98);c.bezierCurveTo(115,135,43,134,-1,126);
        c.bezierCurveTo(-36,118,-13,84,-23,58);c.quadraticCurveTo(-31,48,-26,0);c.closePath();c.fillStyle=wool;c.fill();c.clip();
        c.rotate(-.13);c.fillStyle='#e5ceb0';for(const y of [6,17])c.fillRect(-28,y,60,5);
        c.font='bold 17px monospace';c.fillText('0911',-23,41);
        for(let k=0;k<40;k++){c.fillStyle=k%2?'#ffffff18':'#330e083b';c.fillRect(-30+2*k,-8,1,83);}
        c.restore();
      });
      sock.name='03 red sock';
      // The impossible second image lives on the empty neighbour's glass.
      const reflection=new T.Mesh(sock.geometry,own(sock.material.clone()));
      reflection.name='Reflected sock';reflection.position.copy(sock.position);reflection.position.x+=.844;
      reflection.position.z-=.063;reflection.rotation.y=Math.PI;reflection.scale.x=-1;
      reflection.material.depthWrite=false;reflection.material.opacity=.34;
      reflection.material.alphaTest=.025;reflection.renderOrder=3;scene.add(reflection);
      // The overhead tubes and beads stay fixed to the window while the
      // contents rotate behind them.
      const sheen=own(new T.MeshBasicMaterial({map:texture(256,256,c=>{
        c.beginPath();c.arc(128,128,127,0,Math.PI*2);c.clip();
        for(let k=0;k<154;k++){
          const x=(k*57.77)%256,y=(k*k*7.749)%256;
          c.beginPath();c.ellipse(x,y,1,1+k%3,.15,0,6.29);c.fillStyle='#00071362';c.fill();c.fillStyle='#caf1ff82';c.fillRect(x-1,y-1,1.4,1.6);
        }
        c.translate(121,30);c.rotate(-.25);
        for(let k=0;k<3;k++){c.fillStyle='#ecffff47';c.fillRect(-55,k*9,99,4);}
        c.fillStyle='#c9e4ff13';c.fillRect(-105,-27,209,100);
      }),transparent:true,depthWrite:false}));
      const lens=own(new T.PlaneGeometry(.49,.49,14,14));
      const glassP=lens.attributes.position;
      for(let j=0;j<glassP.count;j++){
        const depth=Math.max(0,1-(glassP.getX(j)**2+glassP.getY(j)**2)/.06);
        glassP.setZ(j,.024*depth);
      }
      for(let k=0;k<10;k++){
        const mesh=new T.Mesh(lens,sheen);mesh.rotation.y=Math.PI;
        mesh.position.set(mid-(k<3?k-1:k-6)*.844,.767,worldZ(4.977)+(k<3?0:6));scene.add(mesh);
      }
      for(const z of [2.05,3.01,3.97,5.02,5.98,6.94,7.9,13.04,14,14.96]){
        const glass=new T.Mesh(lens,sheen);glass.rotation.y=-Math.PI*.5;
        glass.position.set(mid+2.173,.76,27.4+z);glass.scale.setScalar(1.096);scene.add(glass);
      }
      let spin=0;
      onRewind(()=>{spin=0;tumble(0);reflection.rotation.z=0;});
      const smooth=x=>(x=Math.min(1,Math.max(0,x)),x*x*(3-2*x));
      function tumble(t){
        const rotation=-Math.PI*6*smooth(t);
        // The camera faces +Z and the sock was painted facing -Z. Give
        // it the drum's world rotation until its cuff sticks to the glass.
        const snag=smooth((t-.84)/.091);
        sock.rotation.order='ZXY';
        sock.rotation.z=rotation*(1-snag)-6*Math.PI*snag;
        sock.position.y=.767-.017*snag;
        for(const {positions,rest} of spinning){
          const size=positions.count/5;
          for(let j=0;j<5;j++){
            const pick=smooth((t-.025*j)/.29);
            const fall=smooth((t-.713-.024*j)/.186);
            const grip=pick*(1-fall);
            const phi=rotation+grip*(.119*Math.sin(rotation*1.4-j)+.098*(j-2));
            const cs=Math.cos(phi),sn=Math.sin(phi);
            const drop=.159*(1-grip),offset=.009*Math.sin(2*phi+j)*grip;
            for(let n=size*j;n<size*(j+1);n++){
              const x=rest[n*3],y=rest[n*3+1];
              // Gravity pulls the free layers toward the bottom. Keep
              // seams inside the 236 mm basket even at the peak of a fold.
              const u=(x*cs-y*sn)*(.56+.44*grip)+x*(.44-.44*grip)+offset;
              const v=(x*sn+y*cs)*grip+y*(1-grip)-drop*grip;
              const r2=u*u+v*v,s=r2>.049729?.223/Math.sqrt(r2):1;
              positions.setXY(n,u*s,v*s);
            }
          }
          positions.needsUpdate=true;
        }
      }
      animate((now,dt,still)=>{
        if(spin<=0)return;
        spin=still?0:Math.max(0,spin-dt);
        tumble(1-spin/3.95);reflection.rotation.z=-sock.rotation.z;
      });
      clue('cycle','Run the spin cycle',0,1.368,4.96,.217,'Machine 03  /  75¢','',(sound,still)=>{
        if(!spin||still){
          spin=still?0:3.95;tumble(still?1:0);reflection.rotation.z=-sock.rotation.z;sound?.street?.('spin');
        }
        return 'Three turns. A child’s sock catches on the glass. The number sewn into its cuff is the same one scratched on the phone.';
      });
      bay(2);
      // Sheet-metal plenum over the washer bank, with a continuous
      // inspection light and the service risers visible at the far end.
      b(0,2.744,5.571,6.025,.229,.723,m.alloy0);
      b(0,2.741,5.208,6.047,.163,.027,navy);
      for(let j=0;j<3;j++){
        const a=(j-1)*1.946;
        b(a,2.62,5.367,1.904,.051,.212,metal);
        b(a,2.591,5.339,1.851,.017,.127,'#fffdf2');
        for(let q=0;q<4;q++)b(a,2.696+q*.029,5.188,1.824,.012,.012,metal);
      }
      b(0,2.105,5.837,2.414,.847,.147,metal);
      f(0,2.105,5.761,2.387,.82,notice('MAYTAG','WASH 75¢    DRY 25¢','OPEN   •   24 HOURS',navy));
      for(const x of [1.449,1.587,2.768]){
        round(x,1.623,5.796,.038,.038,1.017,'#b97f52',8);
        for(const y of [1.671,1.948,2.513])round(x,y,5.796,.046,.046,.055,metal,10);
        b(x,2.006,5.762,.038,.04,.166,metal);
        b(x,2.006,5.674,.104,.035,.039,x===1.587?red:navy);
      }
      b(2.179,2.146,5.782,.761,.789,.213,metal);
      b(2.179,2.146,5.662,.687,.714,.039,m.alloy0);
      for(let j=0;j<9;j++)b(2.179,1.896+j*.038,5.639,.536,.015,.017,ink);
      f(2.179,2.38,5.636,.49,.146,notice('CAUTION','MAIN SHUTOFF','STAFF ONLY',navy));
      pinboard(-2.17,2.134,5.869,1.48,.86);
      clue('ride','Read the notices',-2.17,2.22,5.78,.53,'Ride home  /  After 11','The last tab is gone. The paper under it is still white. “No questions,” someone wrote. “We’re already driving that way.”');
      bay(0);
      block(-2.23,.66,1.42,.93);block(1.8,.58,1.46,.84);
      for(const z of [2.05,3.01,3.97,5.02,5.98,6.94,7.9,13.04,14,14.96]){
        machine(-2.204,.76,z,.445,true,Math.round(z));
        b(-2.626,1.487,z,.839,.042,.95,metal);
        f(-2.203,1.339,z,.872,.238,dryPlate,'right');
        b(-2.196,.237,z,.033,.181,.804,ink);
        b(-2.176,.237,z,.029,.165,.791,metal);
        b(-2.159,.249,z,.012,.084,.247,dark);
        b(-2.143,.272,z,.038,.029,.237,chromed);
        for(const s of [-1,1])for(let j=0;j<3;j++)
          b(-2.16,.214+.023*j,z+s*.262,.009,.008,.183,ink);
        ring(-2.204,.76,z,[[.375,0],[.364,-.037,metal],[.346,-.057,chromed],[.318,-.057,m.alloy0],[.298,-.041,chromed],[.273,-.009,ink]],32,true);
        ring(-2.203,1.339,z+.299,[[.054,0],[.048,-.029,metal],[.039,-.035,chromed],[0,-.035,ink]],16,true);
        b(-2.161,1.349,z+.299,.013,.045,.008,cloth);
        b(-2.167,1.27,z+.032,.075,.027,.087,metal);
        b(-2.146,1.289,z+.032,.071,.013,.045,chromed);
        b(-2.106,1.276,z+.032,.017,.045,.083,dark);
        if(z===3.97){
          const key=new T.Mesh(own(new T.BoxGeometry(.0115,.026,.053)),own(new T.MeshBasicMaterial({color:'#a03925'})));
          key.name='Third dryer start';key.position.set(mid+2.09175,1.276,worldZ(z+.032));scene.add(key);
          let press=0;
          onRewind(()=>{press=0;});
          key.userData.press=still=>{press=still?0:.36;};
          animate((ms,dt,still,lit,customers)=>{
            const reach=customers.find(n=>n.id===1&&n.next<0)?.inspectReach||0;
            press=still?0:Math.max(0,press-dt);
            const down=still?0:Math.max(smooth((reach-.93)/.07),smooth(press/.17)*smooth((.36-press)/.08));
            key.position.x=mid+2.09175+.004*down;
            key.material.color.setRGB(.39+.32*down,.054+.081*down,.021).multiplyScalar(.32+.68*lit);
          });
        }else b(-2.092,1.276,z+.032,.0115,.026,.053,red);
        b(-2.147,.76,z-.34,.06,.161,.053,metal);
        for(const dy of [-.096,.096])b(-2.122,.76+dy,z+.336,.089,.036,.04,ink);
        b(-2.079,.76,z+.336,.032,.222,.042,metal);
        b(-2.059,.76,z+.336,.009,.199,.031,chromed);
      }
      block(-2.62,4.97,.86,6.835);
      block(-2.62,14,.86,2.9);
      const table=(x,z,w,d)=>{
        b(x,.969,z,w,.054,d,metal);b(x,1.004,z,w+.005,.018,d+.016,cloth);
        for(const dx of [-1,1])for(const dz of [-1,1])b(x+dx*(w/2-.08),.53,z+dz*(d/2-.084),.062,.838,.063,metal);
        block(x,z,w,d);
      };
      for(const z of [5.612,8.338,14.644]){
        table(2.347,z,.926,2.033);
        b(2.836,1.064,z,.023,.122,2.051,metal);
      }
      for(const z of [6.426,14.251]){
        f(3.047,1.902,z,1.916,.736,notice(z>7?'PLEASE FOLD':'NO DYE','WATCH YOUR CLOTHES','NOT RESPONSIBLE FOR LOST ITEMS',navy),'left');
      }
      for(const z of [4.017,6.677,13.666]){
        f(-3.045,2.147,z,1.964,.68,notice('TUMBLE DRY','25¢    •    TEN MINUTES','CLEAN LINT FILTER FIRST',navy),'right');
      }
      table(1.145,2.68,1.94,.91);
      f(1.657,1.015,2.691,.748,.511,grounded,'top');
      // Soft oval folds share one woven cotton print. The sections are
      // slightly skewed so the hems don't stack in a perfectly straight line.
      const towel=poster(512,512,(r,t,o,c)=>{
        for(let j=0;j<2;j++){
          const v=j*256;
          r(0,v,512,256,j?'#e4d9bf':'#34847d');
          for(const u of [19,25,33,468,478,486])r(u,v,5,256,j?'#668079':'#e7ddbd');
          for(let n=0;n<256;n+=3)r(0,v+n,512,1,'#3116022a');
          for(let n=0;n<512;n+=3)r(n,v,1,256,'#ffffec36');
          for(let n=0;n<18011;n++)r(n*39.17%512,v+n*n*.713%256,1.3,2.6,n%2?'#34200c3b':'#fcffdf51');
          for(const u of [2,503]){
            r(u,v,7,256,'#38281844');
            for(let n=0;n<256;n+=5)r(u+1,v+n,5,2,'#fffbe088');
          }
          const g=c.createLinearGradient(0,v,0,v+256);
          for(const [k,col] of [[0,'#190e02cc'],[.18,'#301a0330'],[.38,'#fffddd16'],[.81,'#eeeedd15'],[.97,'#2917068a'],[1,'#150811bf']])g.addColorStop(k,col);
          r(0,v,512,256,g);
        }
      });
      towel.userData.shopFinish=[0,0,16,0];
      for(const [cx,cz,count,k] of [[1.631,2.669,6,0],[2.198,5.925,4,1],[2.235,14.47,3,2]]){
        for(let j=0;j<count;j++){
          const x=cx+.026*Math.cos(j*3.67+k),z=cz+.022*Math.cos(j*1.19+3*k);
          const w=.55-.012*j,v=(j+k)%3===0?.5:0,angle=Math.sin(j*5.6+k)*.105;
          const draped=k>0&&j===count-1;
          for(let layer=0;layer<2;layer++){
            const y=1.012+j*.094+layer*.047;
            const path=[[-.16,0],[-.18,.004],[-.19,.012],[-.195,.026],[-.19,.039],[-.17,.046],
              [0,.051],[.158,.048],[.174,.039],[.18,.022],[.172,.007],[.16,0],[-.16,0]];
            const p=(u,n)=>{
              const [d,h]=path[n],a=(u-.5)*(w+(layer ? .003 : 0))+.009*layer;
              const offset=.002*Math.sin(u*7+j)+.0016*Math.sin(u*11+j*.4);
              const over=draped?Math.max(0,(.35-u)/.35):0;
              const edge=.296*over**2.72;
              return [x+a-d*angle-.202*Math.sin(1.57*over)-.014*layer*over,
                y+h*(1-.68*over)+offset-edge*(k===2?.72:.99),z+d+a*angle+.005*Math.sin(u*8+j)+layer*.009];
            };
            for(let n=0;n<12;n++){
              const map=(s,t)=>[.005+.99*s,v+.006+.488*t/12];
              for(let a=0;a<8;a++){
                const u=a/8,q=(a+1)/8;
                quad([p(u,n),p(q,n),p(q,n+1),p(u,n+1)],[map(u,n),map(q,n),map(q,n+1),map(u,n+1)],towel);
              }
              for(const s of [0,1]){
                const a=p(s,3),b=p(s,9),core=a.map((v,i)=>(v+b[i])*.5);
                quad([p(s,n),p(s,n+1),core,core],[map(.14,n),map(.14,n+1),map(.87,5),map(.87,5)],towel);
              }
            }
          }
        }
      }
      f(.677,1.019,2.68,.472,.34,notice('FOUND','ASK AT THE COUNTER','ONE PAIR   /   NO MATCH',navy),'top');
      const scraps=[];
      for(const side of [-1,1]){
        const ticket=poster(288,224,(r,t)=>{
          r(0,0,288,224,side<0?'#dd9967':'#f4d599');r(9,11,270,7,slate);r(9,205,270,7,slate);
          t('CEDAR RIVER',144,41,25,247,slate);
          t(side<0?'OCT 31 1999':'OCT 31 2026',144,100,42,252,navy,'Courier New');
          t(side<0?'ADMIT ONE':'RE-ENTRY',144,147,31,252,slate,'Courier New');
          t('9:11 PM  /  027',144,183,22,248,'#7b2320');
          for(let j=0;j<460;j++)r(j*36.13%288,j*j*.374%224,j%4,1,j%2?'#230e20a8':'#f7f3dec1');
        });
        const g=own(new T.PlaneGeometry(.119,.093,1,20)),pos=g.attributes.position;
        for(let j=0;j<pos.count;j++){
          if(Math.sign(pos.getX(j))!==side)pos.setX(j,pos.getX(j)+.003*Math.cos(Math.floor(j/2)*7.92));
        }
        const piece=new T.Mesh(g,own(new T.MeshBasicMaterial({map:ticket.map,side:T.DoubleSide})));
        piece.name=side<0?'1999 stub':'2026 stub';piece.rotation.order='YXZ';
        piece.rotation.x=-Math.PI*.5;scene.add(piece);scraps.push(piece);
      }
      let unfolded=8;
      onRewind(()=>{unfolded=8;});
      animate((ms,dt,still,lit)=>{
        unfolded=Math.min(8,unfolded+dt);
        const show=still?Number(unfolded<7):smooth(unfolded/.81)*(1-smooth((unfolded-6.75)/.91));
        for(const [j,piece] of scraps.entries()){
          const sign=j?1:-1;
          piece.rotation.y=Math.PI+sign*.245*(1-show);
          piece.position.set(mid-.677-sign*(.168-.107*show),1.016+(.014+.002*j)*Math.sin(show*Math.PI),
            27.4+2.56-.131*show+sign*.014*(1-show));
          piece.material.color.setScalar(.32+.55*lit);
        }
      });
      clue('fold','Unfold the note',.673,1.024,2.68,.31,'Pockets  /  Please empty','Two halves of a movie ticket turn up in the same wash. Each half has a different year.',()=>{unfolded=0;});
      b(2.785,1.103,3.07,.486,1.98,1.41,red);block(2.78,3.07,.49,1.42);
      f(2.531,1.642,3.07,1.33,.56,notice('SOAP  50¢','BLEACH   •   SOFTENER','NO CHANGE GIVEN','#991916'),'left');
      const vend=poster(768,288,(r,t,o,c)=>{
        for(let k=0;k<4;k++){
          const x=k*192,base=['#df5c1d','#1c5287','#805297','#146a63'][k];
          r(x,0,192,288,'#25262b');r(x+6,5,180,278,'#e4d7b9');
          r(x+9,9,174,102,base);o(x+57,63,42,'#ffdf8d');o(x+57,63,34,base);
          const col=[navy,'#00447c','#763c72','#bf330f'][k];
          if(!k){o(x+77,60,49,'#ffdf37');o(x+77,60,36,'#ea5121');o(x+77,60,23,'#ffed59');}
          t(['Tide','CLOROX 2','Downy','Bounce'][k],x+97,62,53,158,paper,'Arial','italic 900');
          t(['Tide','CLOROX 2','Downy','Bounce'][k],x+94,59,49,154,k===2?navy:col,'Arial','italic 900');
          t(['POWDER','BLEACH','SOFTENER','DRYER SHEET'][k],x+96,132,20,166,slate);
          r(x+15,158,162,51,'#2d3641');t('50¢',x+96,182,40,144,paper);
          t('2 QUARTERS',x+96,228,23,164,slate);t('PUSH IN',x+96,261,22,164,'#923024');
        }
      });
      // Unattended. A note validator, return button and recessed coin
      // cup are aimed at people arriving from the folding tables.
      const change=poster(520,288,(r,t,o)=>{
        r(0,0,520,288,navy);r(6,5,508,277,'#cdab4b');r(13,12,494,264,navy);
        t('CHANGE',260,85,115,461,'#fcd870','Arial','900');
        t('QUARTERS ONLY',260,167,51,458);
        r(29,198,462,3,paper);t('$1   •   $5   •   $10',260,242,39,412,paper,'Courier New');
      });
      const q=4.169;
      block(2.785,q,.486,.649);
      b(2.785,1.052,q,.486,1.88,.649,navy);
      b(2.545,1.226,q,.05,1.459,.609,metal);
      b(2.517,1.231,q,.032,1.406,.562,m.alloy0);
      f(2.496,1.728,q,.53,.303,change,'left');
      b(2.474,1.329,q,.099,.338,.324,dark);
      b(2.407,1.287,q,.073,.051,.249,metal);
      b(2.368,1.29,q,.013,.021,.186,ink);
      b(2.417,1.427,q,.019,.015,.136,'#7ce7a5');
      b(2.475,.903,q,.085,.231,.286,ink);
      b(2.409,.798,q,.168,.034,.248,metal);
      for(const s of [-1,1])b(2.414,.849,q+s*.125,.178,.131,.021,metal);
      b(2.319,.82,q,.024,.079,.266,chromed);
      b(2.484,.979,q+.208,.046,.058,.05,red);
      for(const z of [2.389,3.751])b(2.522,1.107,z,.047,1.892,.02,metal);
      for(const y of [.165,.859,1.318,2.056])b(2.525,y,3.07,.055,.021,1.358,metal);
      for(let k=0;k<4;k++){
        const z=2.58+.328*k;
        b(2.523,1.089,z,.049,.423,.29,metal);b(2.495,1.089,z,.012,.403,.272,m.alloy0);
        f(2.487,1.166,z,.247,.221,vend,'left',[[k/4,0],[(k+1)/4,0],[(k+1)/4,1],[k/4,1]]);
        b(2.481,.982,z,.023,.108,.208,ink);
        b(2.436,.985,z,.089,.024,.166,chromed);
        for(const s of [-1,1]){
          b(2.441,1.004,z+s*.037,.068,.017,.051,dark);
          b(2.441,1.011,z+s*.037,.064,.006,.034,metal);
          for(const y of [.909,1.265])b(2.484,y,z+s*.129,.014,.009,.009,ink);
        }
        b(2.377,.978,z,.038,.065,.189,metal);b(2.354,.979,z,.013,.054,.17,ink);
        b(2.346,.979,z,.006,.006,.152,chromed);
      }
      b(2.521,.69,3.07,.091,.171,1.07,ink);
      b(2.451,.604,3.07,.165,.032,1.126,metal);
      b(2.363,.631,3.07,.022,.082,1.12,chromed);
      for(const s of [-1,1])b(2.446,.641,3.07+s*.561,.179,.087,.022,metal);
      // A vend left in the return trough. Small sealed paper cartons,
      // with a second one opened on top of the running washer.
      for(const [x,y,z,k] of [[2.426,.62,2.871,0],[.177,1.628,5.187,0],[.291,1.628,5.219,3]]){
        bay(x<1?1:0);
        const base=k?'#146a63':'#df5c1d';
        const st=[[0,0],[1,0],[1,1],[0,1]].map(([u,v])=>[(k+.052+.896*u)/4,.482+.489*v]);
        b(x,y+.041,z,.102,.082,.035,base);
        b(x,y+.082,z,.097,.002,.032,paper);
        f(x,y+.041,z-.018,.101,.081,vend,'front',st);
        f(x,y+.041,z+.018,.101,.081,vend,'back',st);
        if(x===.177)quad([[x-.049,y+.083,z+.017],[x+.049,y+.083,z+.017],[x+.049,y+.11,z+.037],[x-.049,y+.11,z+.037]],st,base);
      }
    }

    if(i===4){
      const yellow='#f3b820',ruby='#a21a1b';
      const packs=poster(512,504,(r,t,o,c)=>{
        [ruby,'#34588c','#20493c'].forEach((col,j)=>{
          c.save();c.translate(0,j*168);
          r(0,0,512,168,yellow);r(0,89,512,79,col);
          r(13,8,209,75,ruby);t('Kodak',118,47,57,189,yellow);
          t(['GOLD  200','MAX  400','ADVANTIX  400'][j],164,131,47,295,paper,'Arial','italic 900');
          t(j===2?'APS':'35 mm',273,35,24,87,slate);t('COLOR',273,64,17,87,slate);
          r(323,6,4,154,paper);
          t(j===2?'25 EXP':'24 EXP',381,51,27,91,slate);
          t('3 PACK',382,131,22,90,paper);
          r(436,8,69,152,paper);
          for(let m=0;m<21;m++)r(442+m*2.8,19,1+(m*5)%3*.41,92,slate);
          t('02 / 01',470,136,19,60,slate,'Courier New');c.restore();
        });
      });
      function stockFilm(x,y,z,n){
        const area=[[0,0],[1,0],[1,1],[0,1]].map(([u,v])=>[.005+.99*u,1-(n+.99-.98*v)/3]);
        b(x,y,z,.146,.064,.049,gold);
        for(const s of [-1,1])f(x,y,z+s*.025,.145,.063,packs,s>0?'back':'front',area);
        f(x,y+.0326,z,.145,.048,packs,'top',area);
        b(x+.064,y,z,.003,.065,.05,paper);
      }
      const strip=poster(896,368,(r,t,o,c)=>{
        r(0,0,896,368,'#221817');
        for(let j=0;j<32;j++){r(7+28*j,5,15,24,paper);r(7+j*28,337,15,24,paper);}
        for(let k=0;k<4;k++){
          c.save();c.translate(13+221*k,39);
          c.beginPath();c.rect(0,0,208,269);c.clip();
          const g=c.createLinearGradient(31,1,146,263);
          g.addColorStop(0,'#9b7761');g.addColorStop(1,'#e4c38f');r(0,0,210,272,g);
          o(112,98,34,'#dcc7b8');
          for(let a=0;a<15;a++){
            const x=a*17-k*13;
            for(let n=0;n<8;n++){const w=4+n*2;c.fillStyle='#44322a98';c.beginPath();c.moveTo(x-w,136+n*8);c.lineTo(x+w,136+n*8);c.lineTo(x,71+n*8+Math.cos(17*a)*23);c.fill();}
          }
          r(0,165,220,111,'#755f49');for(let s=0;s<14;s++)r((s*71)%162,172+s*7,50,2,'#b69e74');
          r(0,142,208,15,slate);r(0,120,208,4,slate);
          for(let p=0;p<5;p++)r(11+47*p,119,5,29,slate);
          for(let p=0;p<2;p++)r(14+118*p,153,13,68,slate);
          if(k!==3){const x=37+k*52;o(x,107,9,slate);r(x-8,117,16,24,'#a76d17');}
          c.restore();t('0'+(k+3),65+221*k,316,18,46,'#f39236','Courier New');
        }
      });
      bay(2);
      b(1.104,2.323,5.725,3.447,.796,.246,ink);
      const labSign=notice('ONE HOUR PHOTO','COLOR PRINTS    •    E-6','SAME DAY IF IN BY 5 PM',ruby,yellow);
      labSign.userData.shopFinish=[0,0,82,115];
      f(1.104,2.323,5.595,3.397,.756,labSign);
      b(1.104,1.91,5.698,3.382,.031,.192,m.warm);
      bay(1);
      f(-3.046,1.898,3.12,2.78,1.148,strip,'right');
      bay(0);
      f(3.037,1.976,2.194,2.26,1.022,notice('DOUBLE PRINTS','2 SETS FOR THE PRICE OF 1','OFFER EXPIRES OCT 31, 1999',ruby,yellow),'left');
      counter(1.56,.549,2.365,.915,gold);
      counter(-2.395,.643,1.152,.907,gold);
      for(let k=0;k<5;k++)for(let j=0;j<1+k%3;j++){
        const x=-2.805+.204*k,y=.941+.069*j;
        for(let t=0;t<3;t++)stockFilm(x,y-.002*j,.554+t*.056,[0,1,2,1,0][k]);
      }
      // Order forms, loose film and envelopes have their own writing rail,
      // well clear of the pickup line and passport portrait alcove.
      const deskSign=notice('FILM DROP','PRINT SIZE  •  FINISH  •  SETS','WRITE NAME AND PHONE ON EACH ROLL',ruby,yellow);
      f(-3.043,1.889,4.218,2.043,.781,deskSign,'right');
      const order=poster(256,320,(r,t,o)=>{
        r(0,0,256,320,'#eee5c4');r(0,0,256,62,yellow);t('Kodak',68,33,36,116,ruby);
        t('ONE HOUR',185,33,20,99,slate);t('NAME    /    TELEPHONE',124,83,18,214,slate);
        r(14,148,228,2,slate);
        for(let j=0;j<4;j++){r(16,172+29*j,14,14,slate);r(19,175+29*j,8,8,paper);t(['4 x 6    MATTE','4 x 6    GLOSS','TWO SETS','DO NOT CUT'][j],130,181+j*29,18,174,slate);}
        t('CR  0911   /   LAB COPY',127,302,14,213,ruby,'Courier New');
      });
      cabinet(-2.531,.112,4.189,.91,.94,3.14,oak,true);
      for(const z of [3.227,4.249,5.26]){
        b(-2.548,1.065,z,.447,.024,.344,cloth);
        f(-2.548,1.079,z,.431,.331,order,'top',[[1,0],[1,1],[0,1],[0,0]]);
        b(-2.48,1.061,z+.24,.169,.014,.013,gold);b(-2.388,1.061,z+.24,.018,.014,.013,red);
        b(-2.888,1.121,z,.185,.148,.347,ink);
        for(let j=0;j<5;j++)b(-2.821-j*.026,1.249+.013*j,z,.021,.125,.29,j%2?gold:paper);
      }
      // Frames of varying size, with corner samples and a stepped shelf.
      const sizes=notice('FRAMES','WOOD   •   METAL','5 × 7     /     8 × 10',ruby,yellow);
      // A single contact sheet of local postcard stock for the frame racks.
      const cards=poster(768,768,(r,t,o,c)=>{
        for(let k=0;k<12;k++){
          c.save();c.translate((k%4)*192,Math.floor(k/4)*256);
          c.beginPath();c.rect(0,0,192,256);c.clip();
          const g=c.createLinearGradient(0,0,0,210);
          g.addColorStop(0,['#37485c','#5b7483','#48433f','#aa6940','#654452'][k%5]);g.addColorStop(1,'#f5d798');
          r(0,0,192,256,g);o(32+(k*37)%136,62+(k%3)*18,32-1.4*k,'#fff3ce');
          for(let j=0;j<3;j++)for(let q=0;q<192;q+=2){
            const high=131+20*Math.cos(q*.031+k*3+j)+12*Math.cos(k+q*.069+1.3*j)+19*j;
            r(q,high,2,163,['#7d7671','#465460','#193b46'][j]);
          }
          if(k%2===0){
            r(0,179,192,77,'#798b8d');
            for(let j=0;j<180;j++)r((j*51.17+k)%192,179+(j*33.4)%76,2+(j%18),1,j%2?'#e6b673':'#475964');
          }
          for(let j=0;j<4;j++){
            const x=(k%2?148:23)+17*j-15,y=112+(k*43+j*29)%78;
            r(x,250-y,3,y,'#142933');
            for(let a=0;a<32;a++){
              const w=2+.55*a+.14*a*Math.sin(a*5+k);
              r(x-w,253-y+a*3,w*2,4,'#122a34');
            }
          }
          c.restore();
        }
      });
      for(const z of [4.89,12.335]){
        const side=z<8?1:-1;
        block(2.768*side,z,.546,2.824);
        f(3.044*side,2.282,z,1.527,.535,sizes,side>0?'left':'right');
        for(const d of [-1.112,0,1.112])b(side*3.019,1.014,z+d,.064,1.738,.035,metal);
        for(let j=0;j<4;j++){
          const y=.315+j*.414;
          for(const d of [-1.112,0,1.112])b(side*2.832,y-.046,z+d,.388,.041,.035,metal);
          b(2.787*side,y,z,.49,.052,2.825,oak);
          for(let k=0;k<8;k++){
            if((k+j*3)%19===1)continue;
            const a=z+(k-3.5)*.342,h=.256+.04*((k+j)%4),w=h*.812,cy=y+.027+h*.5;
            b(side*2.702,cy,a,.052,h,w,[ink,oak,metal][(j+k)%3]);
            b(side*2.672,cy,a,.011,h-.034,w-.034,cloth);
            const n=(k*5+j*3+side+1)%12;
            f(side*2.661,cy,a,w-.059,h-.074,cards,side>0?'left':'right',[[0,0],[1,0],[1,1],[0,1]].map(([u,v])=>[(n%4+.02+.96*u)/4,1-(Math.floor(n/4)+.98-.96*v)/3]));
          }
        }
      }
      // A portrait corner. A real rolled paper sweep runs down the wall
      // and bends onto the floor under the stool. The tripod faces it.
      const passport=notice('PASSPORTS','TWO PRINTS   $7.95','READY IN FIVE MINUTES',ruby,yellow);
      f(3.041,2.318,7.451,1.686,.661,passport,'left');
      const backdrop=poster(512,512,(r,t,o,c)=>{
        const g=c.createRadialGradient(256,152,70,256,190,389);g.addColorStop(0,'#b5c7d0');g.addColorStop(1,'#516a84');r(0,0,512,512,g);
        for(let j=0;j<340;j++)r(j*513.4%512,0,1,512,j%3?'#28211a0a':'#fbefe809');
      });
      const z=9.95;
      block(2.37,z,1.32,2.15);
      for(const e of [-1,1]){
        b(2.86,1.31,z+e*1.027,.043,2.38,.045,metal);
        b(2.85,2.53,z+e*1.027,.175,.2,.064,ink);
      }
      b(2.847,2.551,z,.113,.12,2.046,metal);
      f(2.849,1.447,z,1.99,2.115,backdrop,'left');
      for(let j=0;j<9;j++){
        const p=(n,s)=>[2.575+.274*Math.cos(n*Math.PI/18),.389-.274*Math.sin(n*Math.PI/18),z+s*.995];
        quad([p(j,-1),p(j,1),p(j+1,1),p(j+1,-1)],[[0,.003],[1,.003],[1,.003],[0,.003]],backdrop);
      }
      f(2.12,.115,z,.912,1.99,backdrop,'top',[[0,0],[0,.001],[1,.001],[1,0]]);
      round(2.18,.116,z,.247,.223,.044,ink,20);
      round(2.18,.16,z,.062,.048,.473,chromed);
      round(2.18,.633,z,.218,.229,.072,ink,24);
      const X=-.825;
      block(X,z,.814,.893,false);
      const map=[[0,0],[1,0],[1,1],[0,1]];
      function tube(a,d,r0,r1,color,n=12){
        const u=new T.Vector3(...d).sub(new T.Vector3(...a)).normalize();
        const v=u.clone().cross(Math.abs(u.y)>.91?new T.Vector3(0,0,1):new T.Vector3(0,1,0)).normalize();
        const w=v.clone().cross(u);
        const p=(j,h)=>{const r=h?r1:r0,t=j*2*Math.PI/n;
          return new T.Vector3(...(h?d:a)).addScaledVector(v,r*Math.cos(t)).addScaledVector(w,r*Math.sin(t)).toArray();};
        for(let j=0;j<n;j++){
          quad([p(j,0),p(j+1,0),p(j+1,1),p(j,1)],map,color,.73+.25*Math.cos(j*.7));
          quad([p(j,1),p(j+1,1),d,d],map,color,.9);
        }
      }
      for(let j=0;j<3;j++){
        const point=h=>[X+Math.cos(j*2.094)*(.49-.45*h),.115+h*1.13,z+Math.sin(j*2.094)*(.49-.45*h)];
        tube(point(.02),point(.53),.011,.011,chromed);
        tube(point(.53),point(1),.017,.017,metal);
        tube(point(.51),point(.55),.023,.023,dark);
        tube(point(.94),point(1),.022,.027,ink);
        const [fx,,fz]=point(0);
        f(fx,.1135,fz,.139,.139,grounded,'top');
        round(fx,.112,fz,.025,.024,.01,ink,8);
        tube(point(0),point(.04),.021,.016,ink);
        tube(point(.62),[X,.596,z],.009,.009,metal,7);
      }
      round(X,.552,z,.016,.016,.826,metal);
      round(X,.564,z,.034,.034,.073,ink);
      round(X,1.185,z,.061,.061,.083,ink);
      round(X,1.272,z,.025,.025,.132,chromed);
      round(X,1.337,z,.057,.057,.083,ink);
      tube([X,1.388,z+.04],[X-.207,1.304,z+.11],.009,.009,metal);
      tube([X-.204,1.305,z+.11],[X-.292,1.266,z+.144],.02,.023,ink);
      b(X,1.476,z,.108,.127,.195,'#313236');
      b(X-.016,1.422,z,.128,.009,.205,metal);
      b(X+.039,1.48,z-.082,.081,.119,.061,ink);
      b(X,1.522,z,.134,.079,.072,ink);
      b(X-.071,1.512,z,.022,.036,.053,dark);
      round(X,1.538,z-.068,.019,.019,.017,metal);
      round(X+.005,1.557,z-.068,.013,.013,.005,ink);
      round(X,1.532,z+.067,.022,.022,.023,ink);
      for(const [a,d,r,c] of [[.042,.062,.059,metal],[.062,.143,.056,dark],[.139,.151,.058,metal],[.152,.159,.057,ink],[.159,.161,.043,'#122635'],[.161,.162,.022,'#28423d']]){
        tube([X+a,1.473,z],[X+d,1.473,z],r,r,c,24);
      }
      for(let j=0;j<6;j++)tube([X+.08+j*.008,1.473,z],[X+.084+j*.008,1.473,z],.057,.057,'#484847',20);
      b(X,1.589,z,.045,.073,.061,ink);
      b(X,1.652,z,.083,.061,.119,'#373637');
      b(X+.042,1.651,z,.009,.047,.107,cloth);
      for(let j=0;j<11;j++)b(X+.048,1.651,z-.041+j*.008,.003,.041,.001,'#a9aba6');
      const proof=notice('PORTRAIT','CR   •   27','35mm   /   AUTO',slate);
      f(X-.059,1.469,z,.121,.056,proof,'left');
      f(X,1.465,z-.102,.081,.037,proof);
      let shutterAge=4,shots=0;
      const flash=new T.Mesh(own(new T.BoxGeometry(.003,.045,.101)),own(new T.MeshBasicMaterial({color:0xfff8ea})));
      flash.name='Passport strobe';flash.position.set(mid-X-.052,1.651,worldZ(z));flash.visible=false;scene.add(flash);
      const iris=new T.Mesh(own(new T.CircleGeometry(.021,10)),own(new T.MeshBasicMaterial({color:0x0d151d})));
      iris.name='Portrait iris';iris.rotation.y=-Math.PI/2;iris.position.set(mid-X-.163,1.473,worldZ(z));scene.add(iris);
      const release=new T.Mesh(own(new T.CylinderGeometry(.011,.011,.006,12)),own(new T.MeshBasicMaterial({color:0x949693})));
      release.position.set(mid-X-.005,1.564,worldZ(z-.068));scene.add(release);
      onRewind(()=>{
        shutterAge=4;shots=0;
        release.position.y=1.564;flash.visible=false;iris.scale.setScalar(1);
      });
      animate((now,dt,still,lit,customers,inside,sound)=>{
        if(shutterAge>=4)return;
        shutterAge=still?4:Math.min(4,shutterAge+dt);
        const phase=shutterAge-(shutterAge>=.83?.83:0);
        const press=phase>.13&&phase<.31;
        release.position.y=press?1.559:1.564;
        flash.visible=phase>.17&&phase<.285;
        iris.scale.setScalar(flash.visible?.33:press?.68:1);
        const n=shutterAge>1?2:shutterAge>.17?1:0;
        if(shots<n&&inside&&!still)sound?.street?.('shutter',.46,1,flash.position.x,flash.position.z);
        shots=n;
      });
      clue('portrait','Check the portrait camera',X,1.49,z,.323,'Passport photographs','Two poses. One stamp. In the second photograph you are looking over your shoulder, straight at the door you came through. Pick them up at Q – Z.',()=>{shutterAge=0;shots=0;});
      // Preserve the printer tray and leave 91 cm for the operator.
      bay(2,-.22);
      // Drawer pulls stay on the staff side. The front is a wood panel
      // with an inset film processing strip at counter height.
      const color='#ad9166';
      block(.95,3.85,3.892,.735);
      b(.95,.536,3.85,3.823,.848,.637,oak);
      b(.95,.192,3.85,3.845,.158,.652,ink);
      b(.95,.914,3.85,3.901,.096,.736,ink);
      b(.95,.948,3.85,3.918,.032,.746,cloth);
      for(let j=0;j<7;j++){
        const x=-.668+j*.54;
        b(x,.561,4.18,.526,.575,.045,color);
        b(x+.173,.745,4.212,.112,.031,.042,metal);
        b(x,.563,3.525,.528,.576,.029,color);
      }
      b(.95,.813,3.505,3.814,.054,.022,ruby);
      b(.95,.761,3.506,3.814,.034,.021,gold);
      b(-.044,.57,3.477,1.536,.331,.041,ink);
      f(-.044,.57,3.452,1.50,.299,poster(848,168,(r,t)=>{
        r(0,0,848,168,yellow);r(0,0,283,168,ruby);t('Kodak',141,85,79,248,yellow);
        t('PHOTO PICKUP',566,85,72,518,slate);
      }));
      window.GosterDining.till({box:b,face:f,quad,print,materials:m,i},.53,.965,3.85);
      const slots=['A – F','G – P','Q – Z'].map(range=>poster(512,96,(r,t)=>{
        r(0,0,512,96,'#edd8a4');r(0,0,512,11,ruby);
        t('PRINTS    •    '+range,256,55,47,444,slate);
      }));
      const envelope=poster(288,304,(r,t)=>{
        r(0,0,288,304,paper);r(0,0,288,68,yellow);t('Kodak',68,34,34,116,ruby);
        t('PRINTS',213,36,25,123,slate);t('ORDER NO.',75,94,17,115,slate);
        for(let j=0;j<6;j++)r(18,114+j*32,251,2,'#94765c');
      });
      for(let k=0;k<3;k++){
        const x=1.49+k*.47;
        b(x,.987,3.797,.468,.044,.425,dark);
        for(const s of [-1,1])b(x+s*.227,1.067,3.797,.012,.201,.425,metal);
        b(x,1.081,3.998,.449,.229,.024,metal);
        b(x,1.043,3.599,.45,.139,.025,metal);
        f(x,1.055,3.584,.417,.078,slots[k]);
        for(let n=0;n<16;n++){
          const h=.231+.027*Math.sin(n*43+k),d=3.627+n*.023;
          b(x,1.009+h/2,d,.408,h,.019,n%4?paper:'#ffcc6e');
          b(x-.136+.092*(n%4),1.017+h,d,.082,.023,.015,n%3?'#934126':'#7a9688');
          if(n===0)f(x,1.009+h/2,d-.011,.401,h-.004,envelope);
        }
      }
      // Two backlit prints. The second turns into the cold light of the
      // entrance. No camera access or player images are used.
      b(2.431,1.199,3.591,.319,.014,.026,metal);
      for(const j of [0,1]){
        const paperStock=poster(270,342,(r,t,o,c)=>{
          r(0,0,270,342,'#f8f4dd');
          const glow=c.createRadialGradient(208,60,26,131,124,207);
          glow.addColorStop(0,'#e2e7ed');glow.addColorStop(.63,'#647583');glow.addColorStop(1,'#273648');
          r(12,12,246,282,glow);
          if(j){r(206,12,43,280,'#91b3d6');r(216,14,27,280,'#e9e7d0');r(217,156,29,9,'#736a57');}
          c.save();c.beginPath();c.rect(12,12,246,282);c.clip();c.fillStyle='#242129';
          c.beginPath();
          c.moveTo(11,301);c.quadraticCurveTo(14,234,89,220);
          c.lineTo(90,193);
          if(j){
            c.bezierCurveTo(34,107,79,65,118,63);
            c.bezierCurveTo(155,56,182,86,178,119);
            c.lineTo(190,143);c.lineTo(179,148);c.lineTo(179,158);c.lineTo(174,159);
            c.lineTo(178,163);c.quadraticCurveTo(181,194,147,189);c.lineTo(137,213);
          }else{
            c.bezierCurveTo(59,155,57,65,126,63);c.bezierCurveTo(193,59,199,151,163,193);
            c.lineTo(161,218);
          }
          c.quadraticCurveTo(240,223,264,300);c.fill();
          for(let n=0;n<1700;n++)r(n*26.7%270,n*n*.671%294,1,2,n%2?'#3c121e52':'#dfd4af49');
          c.restore(); t('CR 27     ·    0'+(1+j),135,316,19,223,slate,'Courier New');
        });
        const printout=new T.Mesh(own(new T.PlaneGeometry(.113,.143)),own(new T.MeshBasicMaterial({map:paperStock.map})));
        printout.name='Passport proof '+(j+1);printout.visible=false;
        printout.rotation.y=Math.PI;printout.position.set(mid-2.431+(j?-.063:.063),1.12,worldZ(3.568));scene.add(printout);
        const x=2.431+(j?.063:-.063);
        b(x,1.19,3.568,.029,.022,.015,ink);b(x,1.195,3.558,.024,.005,.007,chromed);
        animate((now,dt,still,lit)=>{
          printout.visible=shots>j&&shutterAge>=1.92+.31*j;
          printout.material.color.setScalar(.21+.76*lit);
        });
      }
      const claim=notice('911','HOLD FOR PICKUP','SIGNATURE REQUIRED',ruby);
      b(1.801,1.232,3.598,.018,.31,.029,metal);
      b(1.801,1.296,3.573,.378,.208,.023,cloth);
      f(1.801,1.296,3.559,.372,.19,claim);
      b(1.801,1.396,3.575,.083,.014,.071,metal);
      b(1.801,1.381,3.548,.083,.029,.013,chromed);
      // Loose 35 mm stock and a set of returned canisters by the camera.
      for(let n=0;n<3;n++){
        const x=-.797+.19*n;
        for(let j=0;j<[2,3,1][n];j++){
          const y=.998+j*.068,z=3.796+.013*Math.cos(j*7+n);
          stockFilm(x,y-.003*j,z,n);
        }
      }
      for(const [x,z] of [[-.309,3.77],[-.368,3.787],[-.326,3.71]]){
        round(x,.964,z,.023,.023,.055,slate,14);round(x,1.019,z,.026,.026,.008,cloth,14);
      }
      b(-.035,.998,3.791,.309,.07,.24,navy);
      f(-.035,.998,3.668,.294,.064,poster(458,100,(r,t)=>{
        r(0,0,458,100,navy);t('USED   /   50 mm     $89.00',227,52,31,403,paper,'Courier New');
      }));
      // Shutter, knurled grip, viewfinder and two nested lens barrels.
      const camera=(x,z)=>{
        const scale=.43;
        const local=([u,y,v])=>[x+(u-x)*scale,1.034+(y-.965)*scale,z+(v-z)*scale];
        const detail=(x,y,z,w,h,d,col)=>b(...local([x,y,z]),w*scale,h*scale,d*scale,col);
        const surface=(p,uv,c,h)=>quad(p.map(local),uv,c,h);
        detail(x,1.088,z,.393,.246,.183,ink);detail(x+.162,1.088,z-.091,.116,.23,.059,slate);
        detail(x,1.224,z,.181,.062,.126,metal);detail(x-.121,1.214,z,.058,.042,.059,chromed);
        detail(x-.12,1.142,z-.096,.104,.038,.013,cloth);
        for(const [r,d,col] of [[.108,.108,metal],[.099,.144,ink],[.096,.173,metal],[.084,.196,ink],[.063,.208,'#163245']]){
          for(let q=0;q<24;q++){
            const p=(a,t)=>[x+.006+r*Math.sin(a*Math.PI/12),1.085+r*Math.cos(a*Math.PI/12),z-t];
            const c0=[x+.006,1.085,z-d];
            surface([p(q,d),p(q+1,d),c0,c0],[[0,0],[1,0],[1,1],[0,1]],col);
            surface([p(q,d-.07),p(q+1,d-.07),p(q+1,d),p(q,d)],[[0,0],[1,0],[1,1],[0,1]],col,.56+.33*Math.cos(q*Math.PI/12));
          }
        }
        detail(x+.028,1.104,z-.212,.022,.012,.004,'#8293a3');
        for(const dx of [-.052,.058]){
          round(x+dx,1.14,z,.011,.011,.012,metal);
          round(x+dx,1.152,z,.009,.009,.003,ink);
        }
        detail(x-.02,1.094,z-.212,.011,.01,.003,'#d7e8d7');
        detail(x-.028,1.089,z-.212,.074,.047,.003,'#111522');
      };
      camera(-.029,3.795);
      bay(2,.135);
      const film=poster(768,384,(r,t,o)=>{
        r(0,0,768,384,'#333938');r(15,27,394,324,'#151d20');r(25,36,374,306,'#8fac88');
        t('FRAME  06',211,121,56,328,'#20363a','Courier New');t('C-41   37.8',216,193,46,332,slate,'Courier New');
        t('PAPER  4×6   [MATTE]',211,276,28,347,slate,'Courier New');
        r(36,231,349,5,'#304634');
        for(let j=0;j<61;j++)r(25,36+j*5,374,1,'#11272646');
        for(let a=0;a<4;a++)for(let j=0;j<4;j++){
          const x=463+a*80,y=64+j*83;
          r(x-34,y-31,69,65,'#141615');r(x-31,y-29,62,56,a===3?(j===3?'#579d89':'#ce633e'):'#d4ccbb');
          r(x-31,y-29,62,4,'#fffede83');
          t(['7','8','9','C','4','5','6','+','1','2','3','–','0','.','F','OK'][a+j*4],x,y,28,51,slate);
        }
        for(const a of [8,759])for(const j of [9,375])o(a,j,4,'#a7ac9d');
      });
      film.userData.shopFinish=[0,0,105,32];
      cabinet(1.648,.112,5.258,2.36,1.075,.962,'#b7bdba');
      b(1.217,1.472,5.312,1.405,.573,.814,'#566068');
      for(let n=0;n<12;n++)b(.624+n*.044,1.477,4.901,.015,.197,.014,dark);
      b(1.217,1.752,5.312,1.416,.021,.826,dark);
      b(1.217,1.785,5.312,1.426,.058,.832,m.alloy0);
      b(1.213,1.819,5.31,1.396,.017,.811,cloth);
      b(1.217,1.253,4.894,1.399,.019,.022,metal);
      b(1.489,1.472,4.882,.719,.363,.049,dark);
      f(1.489,1.472,4.854,.686,.342,film);
      f(.854,1.677,4.901,.476,.089,poster(480,92,(r,t)=>{
        r(0,0,480,92,'#24292d');r(0,0,9,92,yellow);r(10,0,9,92,ruby);
        t('COLOR  LAB   1600',256,38,39,427,paper,'Arial','italic 900');
        t('AUTOMATIC   FILM   PROCESSOR',250,74,16,425,paper,'Courier New');
      }));
      for(const x of [.545,1.881])for(const y of [1.289,1.711])b(x,y,4.901,.015,.013,.013,chromed);
      for(let j=0;j<4;j++){
        b(.636+j*.119,1.813,5.069,.089,.038,.193,metal);
        b(.636+j*.119,1.835,5.069,.064,.004,.157,dark);
      }
      b(2.344,1.361,5.31,.803,.346,.832,cloth);b(2.36,1.36,4.881,.716,.078,.037,ink);
      b(2.36,1.31,4.746,.714,.037,.314,metal);
      for(const x of [2.024,2.696])b(x,1.335,4.733,.026,.057,.304,m.alloy0);
      for(let j=0;j<9;j++)b(2.125+j*.057,1.329,4.751,.014,.005,.296,dark);
      b(2.36,1.532,5.31,.811,.021,.845,metal);
      b(2.36,1.558,5.31,.807,.032,.84,m.plaster);
      b(2.36,1.468,4.885,.722,.038,.041,metal);
      b(2.36,1.453,4.855,.596,.012,.025,chromed);
      const indicator=disc(1.882,1.497,4.878,.03,c=>{c.beginPath();c.arc(192,192,185,0,6.29);c.fillStyle='#a5e278';c.fill()});
      const frameSix=poster(660,440,(r,t,o,c)=>{
        r(0,0,660,440,'#eeebdf');c.save();c.beginPath();c.rect(16,16,628,392);c.clip();
        const sky=c.createLinearGradient(0,0,0,402);sky.addColorStop(0,'#425372');sky.addColorStop(.44,'#f2ac76');sky.addColorStop(.64,'#505a62');sky.addColorStop(1,'#344957');
        r(12,12,640,401,sky);o(504,169,51,'#fee4a5');
        for(let j=0;j<155;j++){
          const x=j*4.5,base=244+34*Math.sin(j*.056);
          for(let k=0;k<8;k++)r(x-k,base-58+4*k+Math.cos(j*44)*19,2*k+1,30,k%2?'#21282e':'#262732');
        }
        for(let j=0;j<240;j++)r((j*71)%603,271+(j*27.2)%128,7+j%53,1,j%3?'#fcb7726b':'#0b1b2551');
        r(13,237,642,39,'#22242c');r(13,205,644,8,'#241e1e');
        for(let j=0;j<13;j++)r(20+51*j,203,6,41,'#292329');
        for(const x of [118,472])r(x,259,32,110,'#161820');
        r(310,230,101,6,'#101527');r(305,229,5,14,slate);r(315,229,5,14,slate);
        o(313,174,13,'#221d22');r(299,185,26,45,'#c78c22');r(318,189,7,31,'#f9bc4d');r(300,203,15,4,'#864929');
        for(let j=0;j<7700;j++)r(j*19.07%660,j*j*.671%410,1+j%3,1.5,j%2?'#1612293d':'#fed49931');
        c.restore();t('06   •   31 OCT 99',528,422,16,229,slate,'Courier New');
      });
      const tray=own(new T.MeshBasicMaterial({map:frameSix.map}));
      const slip=new T.Mesh(own(new T.PlaneGeometry(.1524,.1016)),tray);
      slip.name='Frame 06 matte';const output=worldZ(4.711);
      slip.position.set(mid-2.35,1.334,output+.218);slip.rotation.order='YXZ';slip.rotation.set(-Math.PI/2,Math.PI,0);scene.add(slip);
      let advance=0;
      onRewind(()=>{advance=0;});
      animate((now,dt,still)=>{
        advance=still?0:Math.max(0,advance-dt);
        slip.position.z=output+Math.max(0,advance-.17)*.185;
        indicator.visible=advance===0||Math.sin(now*.026)>0;
      });
      clue('minilab','Run the last negative',1.64,1.471,4.858,.51,'C-41  /  Frame six','',(sound,still)=>{
        advance=still?0:1.5;sound?.street?.('print');
        return 'A second copy slides into the tray. Kit is standing on the closed bridge. His shadow falls toward the sunset.';
      });
      bay(1);
      clue('negative','Study the contact strip',-2.992,1.88,3.17,.81,'Five seconds apart','Kit moves from left to right through three frames. In the fourth the bridge is empty. The ripples on the river have not moved an inch.');
      bay(2);
      rails(-2.45,5.33,1.08,.533,[.341,.866,1.376,1.885]);
      const mailers=['MATTE','GLOSSY','SLIDES'].map((name,i)=>poster(256,256,(r,t)=>{
        r(0,0,256,256,i===1?yellow:paper);r(0,4,256,60,ruby);t('Kodak',127,35,47,211);
        t(name,128,112,43,237,slate);t(['5 x 7','4 x 6','E-6'][i],128,168,41,214,ruby,'Georgia');
        r(0,204,256,52,'#332c28');t('PROFESSIONAL',128,230,24,207);
      }));
      for(let k=0;k<3;k++)for(let j=0;j<4;j++){
        if(k===1&&j===2)continue;
        const x=-2.833+.256*j,y=[.359,.884,1.394][k],h=.232+.018*((k+j)%3);
        const z=5.314+.035*Math.sin(j*.7+k*4.5);
        b(x,y+h/2,z,.223,h,.31,[cloth,gold,metal][k]);f(x,y+h/2,z-.156,.221,h-.004,mailers[k]);
        b(x,y+h-.014,z,.226,.012,.313,ink);
      }
      pinboard(-2.45,2.404,5.882,1.024,.573);
    }
    if(i===5){
      const vermilion='#ad271c',paint=['#34618a','#d09734','#913934','#776b5e','#284e42','#ded8ca'];
      const uv=[[0,0],[1,0],[1,1],[0,1]];
      // Shafts and rings are drawn into the room's shared metal batch.
      function shaft(x,y,z,r,h,c,axis='x',n=16){
        const p=(j,s)=>{
          const a=Math.cos(j*2*Math.PI/n)*r,d=Math.sin(j*2*Math.PI/n)*r;
          return axis==='x'?[x+s*h*.5,y+a,z+d]:[x+d,y+a,z+s*h*.5];
        };
        for(let j=0;j<n;j++){
          quad([p(j,-1),p(j+1,-1),p(j+1,1),p(j,1)],uv,c);
          for(const s of [-1,1]){
            const core=axis==='x'?[x+s*h*.5,y,z]:[x,y,z+s*h*.5];
            quad([p(j,s),p(j+1,s),core,core],uv,c);
          }
        }
      }
      // One atlas for both paint aisles, including the back of the tins.
      const label=poster(1024,1152,(r,t,o,c)=>{
        for(let k=0;k<6;k++){
          const y=k*192,col=paint[k],contrast=k===5?slate:paper;
          r(0,y,1024,192,'#e2d9bc');r(0,y+5,1024,180,col);
          for(const x of [89,601]){
            r(x,y+9,319,173,'#f4ead3');r(x+4,y+60,311,80,col);
            t('ACE',x+158,y+35,56,209,vermilion,'Arial','italic 900');
            t(['MARINE','SATIN','BRICK','PRIMER','FOREST','BIRCH'][k],x+158,y+90,43,284,contrast,'Arial','900');
            t(['SPAR FINISH','ACRYLIC LATEX','MASONRY SEAL','STAIN BLOCK','SEMI GLOSS','FLAT ENAMEL'][k],x+158,y+124,16,267,contrast);
            t('EXTERIOR   •   1 U.S. GAL',x+160,y+160,17,299,slate);
          }
          for(const x of [419,931]){
            c.save();c.translate(x,y);r(0,9,160,173,paper);
            t('DIRECTIONS',79,24,16,143,slate);
            for(let j=0;j<9;j++)r(10,38+j*7,111+(17*j)%32,2.3,'#504439');
            for(let j=0;j<43;j++)r(11+j*3.15,109,1+j*3%2,44,slate);
            t('0 2880 9044'+k,78,167,11,140,slate,'Courier New');
            c.restore();
          }
          r(7,y+9,67,173,paper);
          for(let j=0;j<17;j++)r(12,y+19+j*9,41+(j*7)%18,3,'#524737');
          for(let j=0;j<76;j++)r((j*193)%1024,y+(j*67)%192,j%19+1,1,'#fff5dc69');
        }
      });
      label.userData.shopFinish=[0,0,134,0];
      const prices=poster(576,152,(r,t)=>{
        r(0,0,576,152,'#fff2ce');r(0,0,576,45,'#ae291d');t('ACE     •     VALUE BUYS',287,23,35,544);
        t('EXTERIOR',116,83,40,218,slate);t('1 GAL    BASE  A',117,124,23,209,slate);
        t('$16.99',396,103,87,281,slate);
        for(let j=0;j<18;j++)r(535+j*2,60,1+j%2,76,slate);
      });
      const rack=(x,z,w,n)=>{
        const levels=[.224,.649,1.074,1.499,1.924];
        rails(x,z,w,.56,levels);
        for(let j=0;j<4;j++){
          const y=levels[j]+.018;
          for(const s of [-1,1]){
            const a=x+(j%2?-.288:.19)*w;
            b(a,y-.039,z+s*.284,.263,.073,.029,metal);
            f(a,y-.039,z+s*.301,.249,.064,prices,s===1?'back':'front');
          }
          for(let k=0;k<n;k++){
            if((k*3+j*7)%19===6)continue;
            const a=x+(k-(n-1)/2)*.264,depth=z+.124*Math.cos(j*33+k*.92),v=(j+k+2)%6;
            f(a,y+.001,depth,.31,.31,grounded,'top');
            const turn=.29*Math.cos(k*7+j*2.33)+(k===3&&j===2 ? .82 : 0);
            const at=(u,h,r)=>[a+r*Math.sin(turn+(u-.244)*Math.PI*2),y+h,depth-r*Math.cos(turn+(u-.244)*Math.PI*2)];
            for(let l=0;l<16;l++){
              const p=l/16,q=(l+1)/16;
              const band=(h1,h2,r1,r2,mat,map=uv)=>quad([at(p,h1,r1),at(q,h1,r1),at(q,h2,r2),at(p,h2,r2)],map,mat);
              const lo=1-(v+.988)/6,hi=1-(v+.012)/6;
              band(0,.011,.121,.121,metal);
              band(.011,.259,.118,.118,label,[[p,lo],[q,lo],[q,hi],[p,hi]]);
              band(.259,.274,.121,.121,chromed);
              band(.274,.274,.121,.101,metal);
              band(.274,.269,.101,.095,dark);
              band(.269,.268,.095,0,m.alloy0);
            }
            // Loose wire bail draped against the label, attached at both ears.
            for(let l=0;l<12;l++){
              const pos=(n,h)=>[a+.121*Math.cos(n*Math.PI/12),y+.218-.139*Math.sin(n*Math.PI/12)+h,depth-.124*Math.sin(n*Math.PI/12)];
              quad([pos(l,0),pos(l+1,0),pos(l+1,.004),pos(l,.004)],uv,metal);
            }
            for(const s of [-1,1])b(a+.119*s,y+.217,depth,.013,.022,.024,metal);
          }
        }
      };
      // Keep the centre a clear through aisle. The fastener bins have
      // raised fronts, stock varying by size and a few empty drawers.
      const fittings=poster(768,384,(r,t,o)=>{
        for(let j=0;j<6;j++){
          const y=j*64;r(0,y,768,64,'#f2ebd6');r(0,y,128,64,vermilion);
          t('ACE',64,y+32,49,112,paper,'Arial','italic 900');
          t(['BRASS WOOD SCREWS','HEX NUTS','DECK SCREWS','WASHERS','FINISH NAILS','MACHINE BOLTS'][j],345,y+31,38,401,slate);
          t(['#8  ×  1¼','⅜ – 16','#10  ×  3','½  IN','8d','¼ – 20'][j],661,y+32,33,183,slate,'Courier New');
        }
      });
      const hardwareSign=notice('HARDWARE','SOLD BY WEIGHT','SEE FRONT COUNTER FOR ASSISTANCE',vermilion);
      for(const side of [-1,1]){
        const z=side<0?6.018:4.65;
        block(side*2.788,z,.521,2.74);
        b(side*2.92,1.058,z,.174,1.891,2.736,ink);
        f(side*2.964,2.274,z,1.917,.522,hardwareSign,side>0?'left':'right');
        for(let row=0;row<6;row++){
          const y=.369+row*.254;
          b(side*2.74,y,z,.505,.063,2.745,metal);
          for(let j=0;j<7;j++){
            const a=z+(j-3)*.39,k=(j+row*2)%6;
            b(side*2.704,y+.1,a,.387,.141,.369,j%2?'#595856':'#454746');
            b(side*2.697,y+.176,a,.339,.02,.314,dark);
            b(side*2.491,y+.104,a,.039,.152,.369,side===1?red:oak);
            f(side*2.467,y+.107,a,.333,.054,fittings,side===1?'left':'right',uv.map(([u,v])=>[u,1-(k+1-v)/6]));
            if((j*13+row)%11!==0)for(let h=0;h<3;h++)
              b(side*(2.623+.083*h),y+.19,a+.087*Math.sin(row+j*h),.04,.029,.132,k===0?'#ceb283':m.alloy0);
          }
        }
      }
      // Palleted boxes and a rack of stock lengths beside the workshop.
      const timberSign=notice('MOULDING','OAK  •  PINE  •  CEDAR','CUT TO LENGTH AT THE BENCH',vermilion);
      f(3.037,2.294,13.282,1.744,.537,timberSign,'left');
      for(const d of [12.13,13.35,14.57])b(2.891,1.035,d,.102,1.845,.087,metal);
      for(let j=0;j<5;j++){
        const y=.319+j*.327;
        for(const d of [12.13,13.35,14.57])b(2.724,y,d,.551,.068,.094,metal);
        for(let h=0;h<4;h++)b(2.596+h*.073,y+.071,13.34+.092*Math.sin(h+j),.067,.069,2.81+.133*Math.cos(j+h),[m.timber,oak,'#ceaa78'][j%3]);
      }
      block(2.711,13.35,.53,3.143);
      rails(-2.032,13.797,1.97,.765,[.214,.771,1.328,1.885]);
      const freight=notice('ACE','SHIP TO  /  CEDAR RIVER','DO NOT BREAK CASE   •   27',vermilion);
      for(let j=0;j<3;j++)for(let k=0;k<3;k++){
        if(j===2&&k===1)continue;
        const x=-2.61+.579*k,y=.228+.557*j;
        b(x,y+.213,13.775,.548,.425,.593,'#b99362');
        b(x,y+.213,13.474,.086,.425,.013,'#b27740');
        f(x,y+.21,13.465,.372,.154,freight);
      }
      bay(1);
      rack(-2.149,4.69,1.7,6);
      rack(1.829,2.311,1.979,7);
      bay(0);
      block(-2.24,.62,1.451,1.031);block(2.259,.543,1.48,.775);
      bay(2);
      cabinet(1.813,.112,5.433,2.377,.818,.826,red);
      const keys=poster(832,448,(r,t,o,c)=>{
        r(0,0,832,448,'#816751');
        for(let a=0;a<38;a++)for(let j=0;j<21;j++)o(9+a*22,9+j*22,2.8,'#392519');
        r(0,0,832,66,vermilion);t('KEYS CUT WHILE YOU WAIT',416,34,42,798);
        for(let j=0;j<2;j++)for(let k=0;k<10;k++){
          const x=54+k*81,y=107+174*j;
          r(x-28,y-23,56,19,paper);t('K'+(j*10+k+1),x,y-13,16,54,slate);
          c.save();c.translate(x,y+7);c.rotate(.08+.13*Math.sin(k*15));o(0,1,7,'#222428');
          if(k!==2||!j){
            o(4,26,24,'#352b23');r(-4,42,17,66,'#352b23');
          }c.restore();
        }
      });
      b(1.786,1.667,5.885,2.296,1.236,.074,oak);f(1.786,1.668,5.839,2.249,1.195,keys);
      // Stamped blanks hanging on wire hooks. Keep K13's empty place.
      for(let j=0;j<2;j++)for(let k=0;k<10;k++){
        const x=.6615+(54+k*81)*2.249/832,y=2.2655-(114+j*174)*1.195/448;
        shaft(x,y-.033,5.791,.008,.095,metal,'z',7);
        round(x,y-.038,5.744,.008,.008,.041,chromed,8);
        if(k===2&&j===1)continue;
        const mat=k%3?'#ceb283':chromed,angle=.08+.13*Math.sin(k*15),z=5.771+.018*Math.cos(k);
        const p=(a,b,d=0)=>[x+a*Math.cos(angle)-b*Math.sin(angle),y-a*Math.sin(angle)-b*Math.cos(angle),z+d];
        const plane=(a,b,c,d,color,offset=0)=>quad([p(a,b,offset),p(c,b,offset),p(c,d,offset),p(a,d,offset)],uv,color);
        const rim=(n,outer,d=0)=>p(Math.cos(n*Math.PI/8)*(outer ? .063 : .016),Math.sin(n*Math.PI/8)*(outer ? .061 : .017)+(outer ? .058 : .039),d);
        for(let n=0;n<16;n++){
          quad([rim(n,true),rim(n+1,true),rim(n+1,false),rim(n,false)],uv,mat,.93+.18*Math.sin(n));
          quad([rim(n,true),rim(n+1,true),rim(n+1,true,.008),rim(n,true,.008)],uv,mat,.6);
        }
        plane(-.018,.11,.016,.29,mat);plane(-.011,.118,-.006,.286,metal,-.002);
        plane(-.005,.116,.001,.283,mat,-.003);plane(-.047,.071,.042,.089,mat,-.002);
        for(let tooth=0;tooth<4;tooth++)plane(.016,.169+tooth*.031,.028+.002*((tooth+k)%5),.186+tooth*.031,mat);
      }
      b(1.83,1.615,5.746,.173,.284,.038,red);
      f(1.83,1.614,5.721,.168,.141,notice('SIDE B','911','BRASS',vermilion));
      b(1.83,1.822,5.753,.023,.145,.017,chromed);
      shaft(1.83,1.887,5.792,.012,.121,chromed,'z');
      shaft(1.83,1.705,5.72,.018,.019,chromed,'z');
      shaft(1.83,1.705,5.709,.008,.008,ink,'z');
      shaft(1.83,1.493,5.717,.036,.023,'#dfcaa6','z');
      b(1.83,1.393,5.717,.032,.15,.014,'#ceb283');
      for(let j=0;j<4;j++)b(1.852,1.336+j*.024,5.717,.019,.014,.014,'#ceb283');
      b(1.823,1.398,5.708,.004,.149,.004,metal);
      // Belt cover, finned motor, tracing pin, brass cutting wheel and
      // two hand-tightened jaws on a single steel carriage.
      // Task light for cutting keys. Adjustable slotted uprights under the
      // wall canopy, with a real supply conduit to the switch and sockets.
      for(const x of [.595,2.967]){
        b(x,1.656,5.797,.046,1.427,.079,metal);
        b(x,2.393,5.596,.059,.061,.537,m.alloy0);
        for(let k=0;k<14;k++)b(x,1.056+k*.086,5.754,.016,.041,.013,ink);
      }
      b(1.779,2.412,5.614,2.47,.083,.518,metal);
      b(1.779,2.393,5.341,2.478,.109,.037,red);
      b(1.779,2.348,5.442,2.313,.031,.096,'#fffdf2');
      round(.349,.114,5.901,.017,.017,2.226,metal,8);
      for(const y of [.335,1.006,1.83,2.238])b(.349,y,5.887,.083,.025,.053,m.alloy0);
      b(.349,1.346,5.863,.232,.194,.134,metal);
      b(.349,1.346,5.786,.218,.178,.027,cloth);
      for(const x of [.295,.398])for(const dy of [-.039,.039]){
        for(const t of [-1,1])b(x+t*.018,1.356+dy,5.77,.008,.026,.011,dark);
        b(x,1.324+dy,5.77,.013,.013,.01,ink);
      }
      // Grounded rubber plug and cord loop behind the key cutter.
      b(.398,1.303,5.746,.067,.069,.052,ink);
      b(.398,1.302,5.712,.036,.037,.026,dark);
      const lead=new T.CatmullRomCurve3([[.398,1.302,5.714],[.406,1.285,5.669],[.458,1.063,5.625],
        [.555,.968,5.585],[.645,.981,5.542],[.714,1.114,5.532]].map(p=>new T.Vector3(...p)));
      const frames=lead.computeFrenetFrames(22,false);
      const cable=(j,k)=>lead.getPointAt(j/22)
        .addScaledVector(frames.normals[j],.008*Math.cos(k*Math.PI/3))
        .addScaledVector(frames.binormals[j],.008*Math.sin(k*Math.PI/3)).toArray();
      for(let j=0;j<22;j++)for(let k=0;k<6;k++)
        quad([cable(j,k),cable(j+1,k),cable(j+1,k+1),cable(j,k+1)],uv,dark);
      b(.71,1.114,5.532,.039,.031,.036,ink);
      for(const x of [.723,1.235])for(const z of [5.267,5.57])round(x,.932,z,.026,.03,.027,dark);
      b(.977,.98,5.413,.592,.052,.409,metal);
      b(.977,1.008,5.413,.586,.017,.401,m.alloy0);
      b(.977,1.041,5.549,.582,.069,.129,red);
      b(.977,1.02,5.339,.568,.014,.222,ink);
      shaft(.916,1.156,5.553,.103,.286,metal,'x',20);
      for(let j=0;j<10;j++)shaft(.799+j*.024,1.156,5.553,.108,.007,m.alloy0);
      shaft(1.062,1.156,5.553,.083,.033,dark);
      shaft(1.087,1.156,5.553,.064,.022,metal);
      b(.781,1.114,5.448,.132,.184,.244,red);
      for(const z of [5.353,5.53])shaft(.781,1.194,z,.068,.131,red);
      b(.781,1.221,5.441,.131,.074,.181,red);
      shaft(1.053,1.174,5.366,.018,.434,chromed);
      b(1.05,1.132,5.427,.063,.199,.139,metal);
      shaft(1.058,1.175,5.351,.041,.093,metal);
      shaft(.937,1.174,5.364,.088,.012,'#dfcaa6','x',32);
      shaft(.94,1.174,5.364,.057,.026,metal);
      shaft(.938,1.174,5.364,.035,.046,chromed);
      shaft(1.168,1.176,5.352,.028,.061,metal);
      shaft(1.168,1.176,5.307,.009,.085,chromed,'z');
      for(let j=0;j<11;j++){
        const p=(k,t)=>[.937+t*.051,1.174+.101*Math.cos(k*.217-.94),5.364+.101*Math.sin(k*.217-.94)];
        quad([p(j,-1),p(j,1),p(j+1,1),p(j+1,-1)],uv,red);
      }
      shaft(1.045,1.058,5.257,.021,.473,chromed);
      for(const x of [.937,1.168]){
        b(x,1.091,5.229,.131,.078,.089,metal);
        b(x,1.139,5.229,.138,.016,.094,chromed);
        b(x,1.155,5.229,.142,.011,.091,ink);
        b(x,1.166,5.229,.139,.012,.091,chromed);
        round(x,1.17,5.211,.018,.017,.061,metal);
        round(x,1.211,5.211,.042,.042,.027,ink);
        round(x,1.238,5.211,.017,.017,.005,m.alloy0);
        for(let j=0;j<3;j++)b(x,1.217+j*.006,5.211,.093,.002,.011,metal);
      }
      shaft(1.056,1.062,5.181,.013,.166,chromed,'z');
      shaft(1.056,1.062,5.119,.024,.097,ink,'z');
      const badge=poster(400,128,(r,t,o)=>{
        r(0,0,400,128,'#161d1e');r(5,4,390,120,'#c7bf9d');r(11,11,378,105,slate);
        t('DUPLICATOR',200,50,54,333,paper,'Arial','italic 900');t('MODEL   K–80    •    115 V',200,93,23,336,'#e3c667','Courier New');
        for(const x of [21,379])o(x,64,6,'#bcb8ad');
      });
      f(.781,1.093,5.324,.126,.044,badge);
      for(let j=0;j<71;j++)b(1.295+.21*Math.sin(j*9.12),.933,5.39+.183*Math.cos(j*19.7),.002+j%4*.002,.002,.003,j%3?'#ceb283':metal);
      f(-3.043,2.221,2.601,2.476,.927,notice('PAINT','MATCH ANY COLOR','BRING A SAMPLE',vermilion),'right');
      b(-1.69,2.549,5.811,2.289,.553,.143,metal);
      f(-1.69,2.549,5.734,2.215,.523,notice('ACE  HARDWARE','CEDAR RIVER','FAMILY OWNED SINCE 1968',vermilion));
      const panel=poster(432,648,(r,t,o)=>{
        r(0,0,432,648,'#5d625d');r(12,13,407,622,'#b5b6aa');
        r(26,22,381,109,'#e1b237');
        t('CAUTION',110,62,32,151,slate);t('PANEL 27  /  240 V',110,101,16,151,slate);
        r(191,29,210,94,slate);
        t('CROSSING',270,65,28,138,paper,'Courier New');
        t('ALL  SIX  LINES',270,97,14,132,'#ffdc78','Courier New');
        for(let k=0;k<6;k++){
          const a=158+k*74;
          r(37,a,176,66,'#222627');r(202,a,191,65,paper);
          t('OFF',74,a+10,14,47,'#e4c7ab');t('ON',166,a+10,14,47,'#d8e9cd');
          r(61,a+26,118,17,'#070709');r(61,a+43,118,2,'#6c6963');
          r(202,a,188,3,'#938771');r(208,a+56,182,1,'#cabaac');
          t(['PIZZA','KITCHEN','RECORDS','LAUNDRY','PHOTO','KEYS'][k],299,188+k*74,31,172,slate,'Courier New');
        }
        for(const x of [22,410])for(const y of [20,625]){o(x,y,6,'#3e3c38');r(x-4,y,8,1,paper);}
        t('LINE   27     •     SERVICE   10 / 89',216,618,16,319,slate,'Courier New');
      });
      b(-.382,1.556,5.832,.876,1.317,.184,metal);f(-.382,1.556,5.733,.829,1.252,panel);
      for(const x of [-.811,.047])b(x,1.556,5.724,.021,1.305,.037,m.alloy0);
      for(const y of [.91,2.202])b(-.382,y,5.724,.861,.024,.037,m.alloy0);
      // The pencil message hangs from the lower lip of the panel. Two
      // folds carry the bottom edge forward, clear of the service conduit.
      const pencilled=poster(512,224,(r,t,o,c)=>{
        r(0,0,512,224,'#ead9b1');
        for(let y=48;y<224;y+=52)r(0,y,512,1,'#8d9b9c');
        r(38,0,2,224,'#bf8d7c');
        c.translate(265,97);c.rotate(-.043);
        t('I left the instructions',0,-5,36,436,'#43403d','"Segoe Print", cursive');
        t('in the top pizza box.',0,47,36,436,'#43403d','"Segoe Print", cursive');
        t('Kit',153,98,37,97,'#43403d','"Segoe Print", cursive');
      });
      const fold=(top,base,v0,v1)=>quad([[-.411,...base],[-.032,...base],[-.032,...top],[-.411,...top]],
        [[0,v1],[1,v1],[1,v0],[0,v0]],pencilled);
      fold([.921,5.704],[.817,5.698],1,.37);
      fold([.817,5.698],[.757,5.687],.37,0);
      b(-.221,.911,5.7,.049,.021,.015,ink);
      b(-.221,.924,5.696,.027,.007,.017,chromed);
      for(const y of [1.136,1.951])round(-.819,y,5.712,.021,.021,.123,metal);
      for(const x of [-.617,-.486]){
        round(x,.112,5.827,.035,.035,.79,metal);
        for(const y of [.155,.787,.846])round(x,y,5.827,.041,.041,.028,m.alloy0);
      }
      const switches=[],indicators=[];
      const toggle=own(new T.BoxGeometry(.109,.059,.101));
      const bakelite=own(new T.MeshBasicMaterial({map:texture(128,72,c=>{
        const g=c.createLinearGradient(0,0,0,72);
        for(const [k,v] of [[0,'#1e1816'],[.07,'#8c8073'],[.19,'#574e43'],[.77,'#393431'],[1,'#141215']])g.addColorStop(k,v);
        c.fillStyle=g;c.fillRect(0,0,128,72);
        for(let j=0;j<12;j++){
          c.fillStyle='#2d2525';c.fillRect(7+j*10,14,4,47);
          c.fillStyle='#706759';c.fillRect(11+j*10,14,2,47);
        }
      })}));
      const lamp=own(new T.SphereGeometry(.022,10,7));
      // A single green pilot in the stamped header. Keep it separate
      // from the six amber branch indicators even at full daylight.
      shaft(-.105,2.036,5.719,.062,.031,ink,'z',20);
      shaft(-.105,2.036,5.701,.055,.017,chromed,'z',20);
      const master=new T.Mesh(own(new T.SphereGeometry(.043,16,10)),
        own(new T.MeshBasicMaterial({color:0x23332b})));
      master.name='CROSSING pilot';
      master.position.set(mid+.105,2.036,worldZ(5.692));master.scale.z=.57;scene.add(master);
      for(let k=0;k<6;k++){
        const y=1.817-k*.144;
        const sw=new T.Mesh(toggle,bakelite);
        sw.position.set(mid+.634,y,worldZ(5.676));sw.rotation.y=.19;
        scene.add(sw);switches.push(sw);
        b(-.73,y,5.713,.072,.072,.039,ink);
        shaft(-.73,y,5.693,.031,.009,chromed,'z',12);
        b(-.548,y-.066,5.72,.321,.009,.035,m.alloy0);
        const light=new T.Mesh(lamp,own(new T.MeshBasicMaterial({color:0x39352e})));
        light.position.set(mid+.73,y,worldZ(5.688));scene.add(light);indicators.push(light);
      }
      circuit((visits,energized)=>{
        master.material.color.set(energized.size===6?0x75ffab:0x23332b);
        switches.forEach((s,i)=>{
          const on=energized.has(i);
          s.position.x=mid+(on?.491:.634);s.rotation.y=on?-.19:.19;
          indicators[i].material.color.set(on?0xcaffad:visits.has(i)?0xffae30:0x39352e);
        });
      });
      clue('fuse','Test the breaker',-.382,1.543,5.597,.61,'Breaker 27  /  Six circuits','',(sound)=>{
        sound?.street?.('breaker');
        return 'Six lines in pencil, one for each shop. Someone wired the whole block to a single lamp marked CROSSING. Each line has a space for a mark.';
      });
      pinboard(-2.12,1.636,5.886,1.59,.932);
      // The lost-property envelope has a frayed piece of yellow oilskin
      // pinned over it. Shape the pocket into a pouch on the cork.
      const clothPatch=poster(384,402,(r,t,o,c)=>{
        const shade=c.createLinearGradient(0,0,350,0);
        ['#93510f','#e09b25','#bd7917','#e6a727','#a4580a'].forEach((col,k)=>shade.addColorStop(k/4,col));
        r(0,0,384,402,shade);
        for(let j=0;j<1380;j++)r(j*37.47%384,j*j*.492%401,2,1+j%13,j%3?'#5f341215':'#ffe09025');
        for(let j=0;j<54;j++)r(j*7,21,4,2,'#643609');
        for(let j=0;j<44;j++)for(const x of [14,362])r(x,4+j*9,2,6,'#ffe8a2');
        for(let j=0;j<48;j++)r(23+j*7,382,4,2,'#ffe8a2');
        r(96,123,192,72,'#54291386');r(92,120,192,68,'#262d31');
        t('RAIN • PROOF',188,155,24,172,'#e7d6a7','Courier New');
      });
      f(-2.102,1.62,5.848,.452,.582,clothPatch,'front',[[.004,0],[.18,0],[.18,1],[.004,1]]);
      const scrap=poster(160,420,(r,t,o,c)=>{
        r(0,0,160,420,'#2c1815');
        for(let j=0;j<22;j++)for(const x of [6,144])r(x,4+j*19,10,11,'#e7ac5a');
        for(let j=0;j<4;j++){r(25,7+j*100,98,91,'#704130');r(44,63+j*100,56,26,'#9f735a');o(72,42+j*100,18,'#241b19');}
        c.save();c.translate(131,91);c.rotate(-Math.PI*.5);t('11/01/99',0,0,15,158,'#ffbb72','Courier New');c.restore();
      });
      f(-2.018,1.751,5.833,.071,.184,scrap);
      const tag=notice('FOUND','YELLOW COAT','CLAIM 027   /   ASK AT ACE',navy);
      f(-2.2,1.813,5.825,.202,.097,tag);
      for(const x of [-2.3,-2.112,-1.914])b(x,1.899,5.839,.012,.014,.024,red);
      for(let k=0;k<10;k++){
        const patch=(u,v)=>[-2.1+(u-.5)*(.337+.049*v),1.377+.335*v+.008*Math.cos(7*u)*v,5.842-.063*Math.sin(Math.PI*u)*(.54+.46*v)];
        const coords=[[k/10,0],[(k+1)/10,0],[(k+1)/10,1],[k/10,1]];
        quad(coords.map(q=>patch(...q)),coords,clothPatch);
        const [x,y,z]=patch(k/10,1);b(x,y+.003,z,.002,.006+.013*Math.sin(k*8)**2,.003,'#ffde8f');
      }
      clue('missing','Check the lost property board',-2.064,1.756,5.753,.566,'Found  /  Yellow coat','A scrap of film in the pocket. The picture is too small to make out, but someone has written a date on the perforations. Tomorrow.');
      bay(0);
      counter(-2.146,2.56,1.48,.961,metal);
      window.GosterDining.till({box:b,face:f,quad,print,materials:m,i},-2.364,.961,2.575);
      // Display cards and individually modelled batteries. Leave a clear
      // slip-width beside the till for the receipt and the key blank.
      const cells=poster(448,384,(r,t,o)=>{
        r(0,0,448,384,'#221e1b');r(0,0,448,74,'#bd6e43');
        r(183,19,79,19,slate);o(222,22,13,slate);
        t('DURACELL',225,111,64,405,paper,'Arial','900');
        t('AA    •    ALKALINE    •    1.5 V',223,161,23,397,'#ecc899');
        r(0,285,448,99,'#bc291c');t('ACE',102,337,66,169,paper,'Arial','italic 900');
        t('4 PACK',320,341,43,186,paper);
      });
      b(-1.586,.968,2.57,.246,.014,.138,ink);
      for(let j=0;j<2;j++){
        const x=-1.635+j*.097;
        for(let q=0;q<(j?3:2);q++){
          const z=2.541+.024*q;
          b(x,1.04,z,.089,.13,.003,slate);
          f(x,1.04,z-.002,.088,.129,cells,'front',[[0,.26],[1,.26],[1,1],[0,1]]);
          for(let h=0;h<4;h++){
            const a=x+(h-1.5)*.016;
            round(a,.982,z-.009,.007,.007,.036,dark,8);
            round(a,1.018,z-.009,.007,.007,.013,'#bf754f',8);
            round(a,1.031,z-.009,.003,.003,.0015,metal,8);
          }
        }
      }
      b(-1.586,.982,2.505,.239,.029,.008,red);
      f(-1.586,.982,2.5,.166,.027,cells,'front',[[0,0],[1,0],[1,.25],[0,.25]]);
      clue('invoice','Check the receipt',-1.847,.996,2.45,.326,'One spare key  /  99¢','Somebody wanted two copies. The clerk charged him for one. “The other is for your boy. Just bring the blank back when he gets home.”');
      bay(1);
      // Slip-resistant garden spades with stamped scoops and D-grips.
      b(3.003,1.433,3.813,.112,.125,1.752,oak);
      b(2.924,.136,3.813,.219,.049,1.761,ink);
      const spade=poster(256,192,(r,t)=>{
        r(0,0,256,192,'#ecdaaa');r(5,4,246,69,'#ac2118');t('ACE',126,40,60,179,paper,'Arial','italic 900');
        t('GARDEN SPADE',128,102,30,237,slate);t('$12.99',121,153,59,210,slate);
      });
      for(let j=0;j<6;j++){
        const z=3.082+j*.284,x=2.889,h=1.682+.061*(j%3),color=j%2?metal:red;
        round(x,.481,z,.032,.025,h-.481,oak);
        round(x,.365,z,.061,.034,.223,color);
        round(x,.561,z,.036,.036,.048,metal);
        round(x,h-.059,z,.032,.041,.075,color);
        shaft(x,h+.164,z,.026,.212,ink,'z');
        for(const s of [-1,1]){
          b(x,1.457,z+s*.047,.171,.027,.022,metal);
          shaft(x,h+.164,z+s*.107,.031,.018,color,'z');
          const p=(u,v,w)=>[x+w,h+v,z+s*u];
          for(const t of [-.017,.017])quad([p(.013,0,t),p(.042,0,t),p(.119,.169,t),p(.089,.169,t)],uv,color);
          for(const [a,d] of [[.013,.089],[.042,.119]])quad([p(a,0,-.017),p(a,0,.017),p(d,.169,.017),p(d,.169,-.017)],uv,color);
        }
        for(let k=-5;k<5;k++){
          const p=(n,t)=>[x-.023-.071*(n/5)**2,.16+.049*(n/5)**2+t*(.331-.047*(n/5)**2),z+.023*n];
          for(const [a,d,c] of [[0,.106,chromed],[.106,1,color]])quad([p(k,a),p(k+1,a),p(k+1,d),p(k,d)],uv,c);
          quad([p(k,1),p(k+1,1),[p(k+1,1)[0]-.026,...p(k+1,1).slice(1)],[p(k,1)[0]-.026,...p(k,1).slice(1)]],uv,metal);
        }
        b(x-.036,1.344,z,.013,.114,.146,cloth);
        f(x-.044,1.344,z,.142,.106,spade,'left');
      }
      block(2.896,3.797,.342,1.742);
    }
  }
  window.GosterWorkshops={build};
})();
