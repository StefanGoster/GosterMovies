/* Three trades on the north row. Dimensions in metres. A repaired washer,
   a tabletop minilab and a key counter with a live switchboard. */
(() => {
  'use strict';
  function build({i,box:b,face:f,round,clue,block,materials:m,print,quad,T,mid,own,scene,texture,animate,circuit}) {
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
    const rails=(cx,z,w,depth,ys)=>{
      for(const dx of [-1,1])for(const dz of [-1,1])b(cx+dx*(w/2-.034),1.117,z+dz*(depth/2-.024),.047,2.01,.042,metal);
      for(const y of ys){
        b(cx,y,z,w,.035,depth,cloth);b(cx,y-.012,z-depth/2,.013+w,.058,.023,metal);
      }
      block(cx,z,w,depth);
    };
    const cabinet=(x,y,z,w,h,d,col)=>{
      block(x,z,w,d);
      b(x,y+h/2,z,w-.055,h,d-.052,col);b(x,y+h-.033,z,w,.066,d,ink);b(x,y+h-.009,z,w+.01,.022,d+.01,cloth);
      b(x,y+.063,z,w-.08,.12,d-.039,dark);
      const n=Math.ceil(w/.58);
      for(let j=0;j<n;j++){
        const a=x-w/2+(j+.5)*w/n;
        b(a,y+h*.51,z-d/2+.014,w/n-.028,h-.218,.043,col);
        b(a+.09,y+h-.20,z-d/2-.017,.114,.029,.035,metal);
      }
    };
    function counter(x,z,w,h,top){
      block(x,z,w,.68);b(x,h/2+.05,z,w-.07,h-.12,.61,oak);
      for(const s of [-1,1]){
        b(x,.207,z+s*.312,w-.055,.17,.026,ink);b(x,h-.085,z+s*.311,w-.008,.054,.023,metal);
        for(let k=0;k<Math.round(w/.099);k++)b(x-w*.47+k*.098,h/2+.105,z+s*.309,.009,h-.366,.014,'#623720');
      }
      b(x,h-.029,z,w,.058,.678,top);
    }
    // Small moving parts reuse only two triangles per dial or disc.
    function disc(x,y,z,r,draw) {
      const map=texture(384,384,draw),mat=own(new T.MeshBasicMaterial({map,transparent:true,alphaTest:.12,side:T.DoubleSide}));
      const mesh=new T.Mesh(own(new T.PlaneGeometry(r*2,r*2)),mat);
      mesh.rotation.y=Math.PI;mesh.position.set(mid-x,y,27.4+z);scene.add(mesh);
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
          for(let q=0;q<11;q++)r(-88+q*17,76,1.5,31,slate);
          circle(0,-98,6,'#a7221e');circle(-2,-100,2,'#ffafa1');c.restore();
        }
      });
      f(x,y,z-.032,w-.054,h-.03,board);
    }
    if(i===3) {
      const plate=poster(768,256,(r,t,circle)=>{
        r(0,0,768,256,'#bbbcb6');r(6,6,756,244,'#ece9dd');r(16,21,739,218,'#1b242b');
        r(32,43,258,66,'#334b61');t('MAYTAG',161,77,48,229);t('COMMERCIAL   /   EXTRA CAPACITY',169,136,18,269);
        t('WHITES     COLORS     DELICATE',165,193,16,265);r(306,34,231,185,'#adaca0');
        r(319,51,203,74,slate);t('QUARTERS ONLY',422,80,25,187,'#fcd869');t('75¢   •   PUSH TO START',420,110,14,177);
        for(let k=0;k<3;k++)r(352+k*48,144,19,53,'#18232a');
        circle(648,129,81,'#b3b5ad');circle(648,129,68,'#373f3e');circle(648,129,35,'#b5b3ad');
        for(let k=0;k<18;k++)circle(648+Math.sin(k*.28)*61,129+Math.cos(k*.28)*61,3,paper);
        r(642,99,10,42,'#2d2f30');
      });
      // Curved pressed-steel rim. The rolled lip, black gasket and latch
      // project in front of the drum, including in the low-detail build.
      const ring=(x,y,z,profile,segments=40)=>{
        const at=(a,r,d)=>[x+Math.sin(a)*r,y+Math.cos(a)*r,z+d];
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
      const fold=(c,x,y,angle,width,color)=>{
        c.save();c.translate(x,y);c.rotate(angle);c.scale(width,.9);
        const g=c.createLinearGradient(0,-56,0,53);
        for(const [p,v] of [[0,color],[.26,'#23292d'],[.43,color],[.71,'#303536'],[.82,color],[1,'#0b151e']])g.addColorStop(p,v);
        c.fillStyle=g;c.beginPath();c.moveTo(-105,14);c.bezierCurveTo(-84,-91,-34,-40,35,-54);c.bezierCurveTo(93,-72,129,-3,72,60);
        c.quadraticCurveTo(-17,74,-105,14);c.fill();c.restore();
      };
      function glass(n) {
        return poster(512,512,(r,t,o,c)=>{
          r(0,0,512,512,n%2?'#deded2':'#dbd9cf');
          for(const [radius,col] of [[213,'#8d8c82'],[206,'#f5f5ee'],[191,'#666963'],[185,'#bbc2c5'],[174,'#303936'],[168,'#14212b']])o(256,254,radius,col);
          const g=c.createRadialGradient(252,244,48,277,254,169);
          g.addColorStop(0,'#101920');g.addColorStop(.77,'#34434c');g.addColorStop(.93,'#57616b');g.addColorStop(1,'#14181b');
          o(256,254,157,g);
          c.save();c.beginPath();c.arc(256,254,155,0,Math.PI*2);c.clip();
          for(let a=0;a<108;a++)for(let j=0;j<5;j++){
            const angle=(a+.5*(j%2))*Math.PI/54;
            o(256+Math.sin(angle)*(110+j*10),254+Math.cos(angle)*(110+j*10),2,'#14212b');
          }
          if(n)for(let k=0;k<11;k++)fold(c,152+k*79%227,390-k*11,(k%3-1)*.44,.6+(k%4)*.2,['#a6b1b9','#9e7f75','#626c79','#9baca5'][k%4]);
          c.fillStyle='#b9d7e53a';c.beginPath();c.ellipse(252,158,108,16,-.23,0,6.29);c.fill();
          c.restore();r(37,202,41,108,'#747774');r(41,208,27,93,'#bcc2c3');
          for(const dx of [61,451])for(const y of [59,448]){o(dx,y,5,'#5b5d55');r(dx-3,y,6,1,'#bbbbaf');}
        });
      }
      const fronts=[0,1,2].map(glass);
      for(let k=0;k<7;k++){
        const x=(k-3)*.844;
        b(x,.852,5.47,.822,1.48,.874,k%2?cloth:'#dfdfd6');b(x,1.61,5.47,.831,.036,.89,metal);
        b(x,.17,5.027,.812,.124,.015,ink);f(x,.767,5.017,.804,.805,fronts[k%3]);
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
        if(k===3)f(x,1.203,5.01,.52,.077,poster(432,64,(r,t)=>{r(0,0,432,64,'#ffdc4c');t('3    •    LEAVE ON',216,32,44,404,slate);}));
      }
      block(0,5.47,5.912,.918);
      const sock=disc(0,.767,4.999,.246,c=>{
        c.beginPath();c.arc(192,192,191,0,Math.PI*2);c.clip();c.fillStyle='#142330';c.fillRect(0,0,384,384);
        for(let k=0;k<18;k++)fold(c,55+k*79%302,367-k*10,(k%3-1)*.5,.65+(k%4)*.2,['#a2a196','#738a8d','#596a7a','#988877'][k%4]);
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
        const glass=c.createRadialGradient(192,192,78,192,192,194);glass.addColorStop(0,'#233a4909');glass.addColorStop(1,'#01111dbb');
        c.fillStyle=glass;c.fillRect(0,0,384,384);
      });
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
      const lens=own(new T.PlaneGeometry(.49,.49));
      for(let k=-3;k<=3;k++){
        const mesh=new T.Mesh(lens,sheen);mesh.rotation.y=Math.PI;mesh.position.set(mid-k*.844,.767,32.377);scene.add(mesh);
      }
      let spin=0;
      animate((now,dt,still)=>{if(spin>0){spin=still?0:Math.max(0,spin-dt);sock.rotation.z=Math.PI*6*(1-spin/3.95)**2*(1+2*spin/3.95);}});
      clue('cycle','Run the spin cycle',0,1.368,4.96,.217,'Machine 03  /  75¢','',(sound,still)=>{
        spin=still?0:3.95;sound?.street?.('spin');
        return 'Three turns. A child’s sock catches on the glass. The number sewn into its cuff is the same one scratched on the phone.';
      });
      f(0,2.23,5.924,2.4,.99,notice('MAYTAG','WASH 75¢    DRY 25¢','LAST LOAD   •   24 HOURS',navy));
      pinboard(-2.17,2.23,5.869,1.48,.92);
      clue('ride','Read the notices',-2.17,2.22,5.78,.53,'Ride home  /  After 11','The last tab is gone. The paper under it is still white. “No questions,” someone wrote. “We’re already driving that way.”');
      block(-2.23,.66,1.42,.93);block(1.8,.58,1.46,.84);
      for(const z of [2.05,3.01,3.97]){
        b(-2.626,.795,z,.824,1.354,.945,cloth);b(-2.626,1.487,z,.839,.042,.95,metal);
        f(-2.204,.76,z,.907,.914,fronts[1],'right');f(-2.203,1.339,z,.872,.238,plate,'right');
      }
      block(-2.62,3,.86,2.89);
      const table=(x,z,w,d)=>{
        b(x,.969,z,w,.054,d,metal);b(x,1.004,z,w+.005,.018,d+.016,cloth);
        for(const dx of [-1,1])for(const dz of [-1,1])b(x+dx*(w/2-.08),.53,z+dz*(d/2-.084),.062,.838,.063,metal);
        block(x,z,w,d);
      };
      table(1.145,2.68,1.94,.91);
      for(let j=0;j<6;j++){
        b(1.651,1.064+j*.103,2.66,.562-j*.013,.102,.384,j%3===0?teal:cloth);
        b(1.651,1.042+j*.103,2.465,.542-j*.013,.017,.01,j%3===0?navy:'#bebaa9');
      }
      f(.677,1.019,2.68,.472,.34,notice('FOUND','ASK AT THE COUNTER','ONE PAIR   /   NO MATCH',navy),'top');
      clue('fold','Unfold the note',.673,1.024,2.68,.31,'Pockets  /  Please empty','Two halves of a movie ticket turn up in the same wash. Each half has a different year.');
      b(2.785,1.103,3.07,.486,1.98,1.41,red);block(2.78,3.07,.49,1.42);
      f(2.531,1.642,3.07,1.33,.56,notice('SOAP  50¢','BLEACH   •   SOFTENER','NO CHANGE GIVEN','#991916'),'left');
      for(let k=0;k<4;k++){b(2.523,1.089,2.58+.328*k,.049,.423,.266,cloth);b(2.466,1.137,2.58+.328*k,.077,.076,.142,metal);}
      b(2.521,.69,3.07,.091,.171,1.07,ink);
    }

    if(i===4){
      const yellow='#f3b820',ruby='#a21a1b';
      const packs=poster(512,168,(r,t)=>{
        r(0,0,512,168,yellow);r(0,96,512,72,ruby);r(282,0,8,168,paper);
        t('Kodak',146,56,75,252,ruby);t('GOLD  200',145,133,49,239);t('35mm',401,57,53,160,slate);t('24 EXP',401,131,42,172);
      });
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
      f(0,2.39,5.921,3.16,.824,notice('ONE HOUR PHOTO','COLOR PRINTS    •    E-6','SAME DAY IF IN BY 5 PM',ruby,yellow));
      f(-3.046,1.898,3.12,2.78,1.148,strip,'right');
      f(3.037,1.976,2.194,2.26,1.022,notice('DOUBLE PRINTS','2 SETS FOR THE PRICE OF 1','OFFER EXPIRES OCT 31, 1999',ruby,yellow),'left');
      counter(1.56,.549,2.365,.915,gold);
      counter(-2.395,.643,1.152,.907,gold);
      for(let k=0;k<5;k++)for(let j=0;j<1+k%3;j++){
        const x=-2.805+.204*k,y=.941+.069*j;
        b(x,y,.587,.19,.066,.128,gold);f(x,y,.519,.188,.064,packs);
        f(x,y,.656,.188,.064,packs,'back');
      }
      cabinet(.95,.112,3.85,3.892,.85,.735,'#ad9166');
      const slots=['A – F','G – P','Q – Z'].map(range=>poster(512,192,(r,t)=>{
        r(0,0,512,192,'#473c34');for(let k=0;k<16;k++){
          r(k*31+7,12+(13*k)%32,26,166,[paper,'#d8b871','#dfd4be','#fcce70'][k%4]);
          r(k*31+10,54,21,11,k%3?ruby:slate);
        }
        r(0,137,512,51,'#a58759');t('PRINTS    •    '+range,256,164,37,444,slate);
      }));
      for(let k=0;k<3;k++){
        const x=1.49+k*.47;
        b(x,1.094,3.797,.469,.241,.425,metal);
        f(x,1.109,3.581,.468,.214,slots[k]);
        for(let n=0;n<16;n++) {
          const height=.046+.031*Math.sin(n*43+k);
          b(x,1.21+height/2,3.63+n*.021,.381,height,.017,n%4?paper:'#ffcc6e');
          b(x-.096+.055*(n%4),1.219+height,3.63+n*.021,.068,.027,.015,n%3?'#934126':'#7a9688');
        }
      }
      const claim=notice('911','HOLD FOR PICKUP','SIGNATURE REQUIRED',ruby);
      b(1.801,1.296,3.632,.378,.245,.031,cloth);f(1.801,1.302,3.611,.372,.219,claim);
      // Loose 35 mm stock and a set of returned canisters by the camera.
      for(let n=0;n<3;n++){
        const x=-.797+.19*n;
        for(let j=0;j<[2,3,1][n];j++){
          const y=.998+j*.068,z=3.796+.013*Math.cos(j*7+n);
          b(x,y,z,.177,.066,.071,gold);f(x,y,z-.036,.176,.064,packs);
          b(x-.073,y+.033,z,.009,.002,.064,paper);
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
      const film=poster(512,256,(r,t,o)=>{
        r(0,0,512,256,'#262a2b');r(12,17,261,220,'#7da386');t('FRAME  06',148,75,40,228,'#20363a','Courier New');t('C-41   37.8',148,156,36,228,slate,'Courier New');
        for(let a=0;a<4;a++)for(let j=0;j<3;j++)o(324+a*46,55+j*65,17,j?'#c5c0ac':'#a65a39');
      });
      cabinet(1.648,.112,5.258,2.36,1.075,.962,'#b7bdba');
      b(1.217,1.472,5.312,1.405,.573,.814,'#566068');
      for(let n=0;n<12;n++)b(.624+n*.044,1.508,4.893,.015,.228,.022,dark);
      f(1.489,1.472,4.897,.686,.342,film);
      b(2.344,1.361,5.31,.803,.346,.832,cloth);b(2.36,1.36,4.881,.716,.078,.037,ink);
      b(2.36,1.249,4.746,.714,.037,.314,metal);
      const indicator=disc(1.882,1.497,4.878,.03,c=>{c.beginPath();c.arc(192,192,185,0,6.29);c.fillStyle='#a5e278';c.fill()});
      const tray=own(new T.MeshBasicMaterial({map:strip.map}));
      const slip=new T.Mesh(own(new T.PlaneGeometry(.52,.19)),tray);
      slip.position.set(mid-2.35,1.334,27.4+4.957);slip.rotation.x=-Math.PI/2;scene.add(slip);
      let advance=0;
      animate((now,dt,still)=>{
        advance=still?0:Math.max(0,advance-dt);
        slip.position.z=27.4+4.721+Math.max(0,advance-.17)*.185;
        indicator.visible=advance===0||Math.sin(now*.026)>0;
      });
      clue('minilab','Run the last negative',1.64,1.471,4.858,.51,'C-41  /  Frame six','',(sound,still)=>{
        advance=still?0:1.5;sound?.street?.('print');
        return 'A second copy slides into the tray. Kit is standing on the closed bridge. His shadow falls toward the sunset.';
      });
      clue('negative','Study the contact strip',-2.992,1.88,3.17,.81,'Five seconds apart','Kit moves from left to right through three frames. In the fourth the bridge is empty. The ripples on the river have not moved an inch.');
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
      pinboard(-1.182,1.455,5.882,1.21,.84);
    }
    if(i===5){
      const vermilion='#ad271c',paint=['#34618a','#d09734','#913934','#776b5e','#284e42','#ded8ca'];
      const label=paint.map((c,i)=>poster(232,240,(r,t)=>{
        r(0,0,232,240,paper);r(3,3,226,232,c);r(7,8,218,66,paper);
        t('ACE',116,42,54,192,vermilion,'Arial','italic 900');t(['MARINE','SATIN','BRICK','PRIMER','FOREST','BIRCH'][i],116,123,38,210,i===5?slate:paper);
        r(7,171,218,61,paper);t('EXTERIOR   •   1 GAL',116,199,19,208,slate);
      }));
      const rack=(x,z,w,n)=>{
        const levels=[.224,.649,1.074,1.499,1.924];
        rails(x,z,w,.56,levels);
        for(let j=0;j<4;j++)for(let k=0;k<n;k++){
          if((k*3+j*7)%19===6)continue;
          const a=x+(k-(n-1)/2)*.264,y=levels[j]+.018;
          round(a,y,z,.119,.12,.292,cloth,10);round(a,y+.29,z,.124,.124,.017,metal,10);
          // The labels follow the curve of the tins, even when viewed down the aisle.
          for(let side=0;side<2;side++)for(let k0=0;k0<8;k0++){
            const p=(u,v)=>[a+.122*Math.sin(side*Math.PI+(u-.5)*2.05),y+.026+.238*v,z-.122*Math.cos(side*Math.PI+(u-.5)*2.05)];
            const l=k0/8,r=(k0+1)/8;
            quad([p(l,0),p(r,0),p(r,1),p(l,1)],[[l,0],[r,0],[r,1],[l,1]],label[(j+k+2)%6]);
          }
        }
      };
      rack(-2.149,4.69,1.7,6);
      rack(1.829,2.311,1.979,7);
      block(-2.24,.62,1.451,1.031);block(2.259,.543,1.48,.775);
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
            const brass=k%3?'#e3b86b':'#b7bdc0';
            o(4,26,24,'#352b23');o(0,23,23,brass);o(0,17,7,slate);
            r(-8,39,16,76,brass);for(let tooth=0;tooth<4;tooth++)r(6,64+tooth*12,6+(tooth+k)%5,8,brass);
            r(-5,41,3,71,'#674b2b');
          }c.restore();
        }
      });
      b(1.786,1.667,5.885,2.296,1.236,.074,oak);f(1.786,1.668,5.839,2.249,1.195,keys);
      b(1.83,1.615,5.746,.173,.284,.038,red);
      f(1.83,1.614,5.721,.168,.141,notice('SIDE B','911','BRASS',vermilion));
      b(1.83,1.822,5.76,.023,.145,.017,chromed);
      b(1.83,1.479,5.69,.032,.14,.032,gold);
      b(.971,1.029,5.36,.43,.196,.339,metal);b(.862,1.167,5.37,.171,.193,.186,red);
      for(const x of [1.011,1.156])b(x,1.156,5.31,.079,.105,.154,metal);
      f(-3.043,2.221,2.601,2.476,.927,notice('PAINT','MATCH ANY COLOR','BRING A SAMPLE',vermilion),'right');
      f(0,2.502,5.909,2.232,.62,notice('ACE  HARDWARE','CEDAR RIVER','FAMILY OWNED SINCE 1968',vermilion));
      const panel=poster(432,648,(r,t)=>{
        r(0,0,432,648,'#5d625d');r(12,13,407,622,'#b5b6aa');
        r(26,22,381,109,'#e1b237');t('CAUTION',216,62,50,360,slate);t('PANEL  27    /    240 V',216,108,24,350,slate);
        for(let k=0;k<6;k++){
          r(37,158+k*74,176,66,'#222627');r(202,158+k*74,191,65,paper);
          t(['PIZZA','KITCHEN','RECORDS','LAUNDRY','PHOTO','KEYS'][k],299,188+k*74,31,172,slate,'Courier New');
        }
      });
      b(-.382,1.556,5.832,.876,1.317,.184,metal);f(-.382,1.556,5.733,.829,1.252,panel);
      const switches=[],indicators=[];
      const toggle=own(new T.BoxGeometry(.132,.074,.101));
      const bakelite=own(new T.MeshBasicMaterial({color:0x4b4035}));
      const lamp=own(new T.SphereGeometry(.022,10,7));
      for(let k=0;k<6;k++){
        const y=1.817-k*.144;
        const sw=new T.Mesh(toggle,bakelite);
        sw.position.set(mid+.634,y,33.076);sw.rotation.y=.19;
        scene.add(sw);switches.push(sw);
        b(-.73,y,5.713,.072,.072,.039,ink);
        const light=new T.Mesh(lamp,own(new T.MeshBasicMaterial({color:0x39352e})));
        light.position.set(mid+.73,y,33.088);scene.add(light);indicators.push(light);
      }
      circuit((visits,energized)=>{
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
      clue('missing','Check the lost property board',-2.064,1.756,5.753,.566,'Found  /  Yellow coat','A scrap of film in the pocket. The picture is too small to make out, but someone has written a date on the perforations. Tomorrow.');
      counter(-2.146,2.56,1.48,.961,metal);
      b(-2.364,1.155,2.575,.441,.379,.342,cloth);b(-2.364,1.173,2.395,.387,.149,.043,ink);
      f(-2.365,1.172,2.367,.35,.119,poster(364,116,(r,t)=>{r(0,0,364,116,'#161b19');t('$   0.99',182,58,76,345,'#8dcc95','Courier New');}));
      b(-1.824,.971,2.513,.314,.018,.264,paper);
      clue('invoice','Check the receipt',-1.847,.996,2.45,.326,'One spare key  /  99¢','Somebody wanted two copies. The clerk charged him for one. “The other is for your boy. Just bring the blank back when he gets home.”');
      for(let j=0;j<6;j++){
        const z=3.082+j*.284;
        b(2.938,1.109,z,.075,1.96,.069,oak);
        b(2.846,1.922,z,.228,.302,.158,j%2?metal:red);
      }
      block(2.896,3.797,.342,1.742);
    }
  }
  window.GosterWorkshops={build};
})();
