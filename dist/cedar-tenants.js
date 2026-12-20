/* Cedar River Plaza. The shell, walking limits, sensors and interactive
   objects all share the same local metres. The player faces +Z at the door. */
(() => {
  'use strict';
  const FRONT=27.4, BAY=6.3, OFFSET=-.7625, names=['Pizza Hut','Taco Time','Tower Records','Maytag Laundry','Kodak 1 Hour Photo','Ace Hardware'];
  const hours=[[11,23],[10,22],[9,24],[0,24],[9,20],[8,19]];
  const centre=i=>18.75-i*BAY;
  const index=x=>Math.floor((21.9-x)/BAY);
  const here=(x,z)=>z>=FRONT && z<33.36 && x>-15.9 && x<21.9 ? index(x):-1;
  const clamp=n=>Math.max(0,Math.min(1,n));
  const smooth=n=>clamp(n)**2*(3-2*clamp(n));
  const whole=[[0,0],[1,0],[1,1],[0,1]];
  // A jamb can never be stepped through diagonally. Use the edge of the
  // sliding panel as the clearance, including on a very slow frame.
  function free(room,x,z) {
    if (!room||z>5.68||Math.abs(x)>2.79) return false;
    if (z<.33 && (Math.abs(x-OFFSET)>.405 || x>OFFSET-.94+smooth(room.travel)*1.415)) return false;
    return !room.solids.some(([a,b,c,d])=>Math.hypot(Math.max(0,a-x,x-b),Math.max(0,c-z,z-d))<.247);
  }
  function build({THREE:T,scene,own,texture,materials,riverHour,light,sun,circuit}) {
    // Occupancy mip levels cast soft contact shadows at three physical scales.
    function occluders(){
      const n=light?64:112,h=n/2;
      const data=new Uint8Array(n*n*h);
      const map=own(new T.Data3DTexture(data,n,h,n));
      map.format=T.RedFormat;
      map.magFilter=T.LinearFilter;map.minFilter=T.LinearMipmapLinearFilter;
      map.generateMipmaps=true;map.needsUpdate=true;
      const write=(x,y,z,w,t,d)=>{
        if(y>2.69 || w*t*d<.0003)return;
        const dim=(v,r,scale,max)=>[Math.max(0,Math.round((v-r*.5)*scale)),Math.min(max,Math.max(Math.round((v-r*.5)*scale)+1,Math.round((v+r*.5)*scale)))];
        const [x0,x1]=dim(x+3.1,w,n/6.2,n),[y0,y1]=dim(y,t,h/3,h),[z0,z1]=dim(z,d,n/6,n);
        for(let j=z0;j<z1;j++)for(let k=y0;k<y1;k++){
          const a=(j*h+k)*n;data.fill(255,a+x0,a+x1);
        }
      };
      return {map,write};
    }
    const rooms=[],prompts={},actions=new Map(),visits=new Set();
    const cube=own(new T.BoxGeometry(1,1,1)),pane=own(new T.PlaneGeometry());
    const steel=own(new T.MeshStandardMaterial({color:0x767978,roughness:.35,metalness:.5}));
    const windowPane=own(new T.MeshStandardMaterial({color:0x384446,roughness:.085,transparent:true,opacity:.23,depthWrite:false,side:T.DoubleSide}));
    const activities=[];
    let last,player=-1,panel,litCount=0,restored=false,tick=0;
    // The circuit order is the order the player found the shops in.
    // All timing lives on the scene clock, so pause and teardown are safe.
    const energized=new Set();
    function rewind(){
      visits.clear();energized.clear();restored=false;litCount=tick=0;
      panel?.(visits,energized);
    }
    function slide(room,i) {
      const door=new T.Group();
      scene.add(door); room.door=door;
      const piece=(x,y,z,w,h,d,mat)=>{
        const p=new T.Mesh(d?cube:pane,mat);
        p.position.set(-x,y,z);p.scale.set(w,h,d||1);door.add(p);return p;
      };
      // Combine equal frame finishes so each moving leaf costs three draws.
      const bars=[[-.651,1.152,0,.061,2.038,.051],[.651,1.152,0,.061,2.038,.051],[0,.231,0,1.26,.185,.046],
        [0,2.12,0,1.26,.094,.046],[0,1.046,0,1.26,.046,.046]];
      const bar=new T.InstancedMesh(cube,steel,bars.length),m=new T.Matrix4();
      bars.forEach(([x,y,z,w,h,d],j)=>bar.setMatrixAt(j,m.makeScale(w,h,d).setPosition(x,y,z)));
      own(bar);door.add(bar);
      piece(0,1.199,0,1.26,1.764,0,windowPane);
      const print=own(new T.MeshBasicMaterial({map:texture(512,280,(c,w,h)=>{
        c.fillStyle='#d0c6a9';c.fillRect(0,0,w,h);c.fillStyle='#132432';c.fillRect(6,6,w-12,h-12);
        c.textAlign='center'; c.fillStyle='#f7cf62'; c.font='bold 37px Georgia';c.fillText('H O U R S',256,51);
        c.fillStyle='#fff5e3'; c.font='bold 55px Arial';
        c.fillText(['11 AM – 11 PM','10 AM – 10 PM','9 AM – MIDNIGHT','OPEN 24 HOURS','9 AM – 8 PM','8 AM – 7 PM'][i],256,124,475);
        c.font='bold 25px Arial';c.fillText(i===4?'AFTER HOURS PICKUP':'SEVEN DAYS A WEEK',256,173);
        c.fillStyle='#ffcc44';c.fillRect(6,201,w-12,73);c.fillStyle='#17191a';c.font='bold 32px Arial';c.fillText('AUTOMATIC  DOOR   ▶',256,249,461);
      })}));
      piece(.158,1.597,-.016,.414,.227,0,print).rotation.y=Math.PI;
      piece(.158,1.597,.016,.414,.227,0,print);
      door.position.set(centre(i)-OFFSET,0,FRONT-.148);
    }
    // All furniture in a room shares one indexed buffer and one pool of
    // finish colours. Labels are individual surfaces and are frustum culled.
    for (let i=0;i<6;i++) {
      const room={i,name:names[i],travel:0,solids:[],items:[],lit:{value:1}},mid=centre(i);
      rooms.push(room);slide(room,i);
      const batches=new Map(),volume=occluders();
      let seed=7249+i;
      const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
      function shade(mat,mode='paint') {
        mat.side=T.DoubleSide;
        mat.customProgramCacheKey=()=> 'shops-ambient-2-'+mode;
        mat.onBeforeCompile=shader=>{
          Object.assign(shader.uniforms,{shadowField:{value:volume.map},tenantLight:room.lit,centreX:{value:mid},day:sun});
          shader.vertexShader='varying vec3 roomP;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nroomP=position;');
          shader.fragmentShader='varying vec3 roomP; uniform highp sampler3D shadowField; uniform float tenantLight,centreX,day;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',`
            vec3 p=vec3(centreX-roomP.x,roomP.y,roomP.z-27.4);
            vec2 off=vec2(abs(p.x)-1.47,mod(p.z+0.04,2.)-1.);
            float direct=exp(-dot(off,off)*.84);
            float rim=smoothstep(0.,.25,3.07-abs(p.x))*smoothstep(0.,.27,5.96-p.z);
            float occlusion=(.73+.27*rim)*(.58+.42*smoothstep(.1,.49,p.y));
            vec3 cold=vec3(.31,.47,.65)*(.24+day*.31);
            vec3 phosphor=mix(vec3(1.,.864,.678),vec3(.95,1.,1.),step(2.,floor((21.9-centreX)/6.3)));
            vec3 bulb=phosphor*(.74+.46*direct+.18*smoothstep(1.1,2.78,p.y));
            vec3 spill=vec3(.48,.58,.75)*(.14+day*.56)*exp(-max(0.,p.z)*.73);
            vec3 eye=vec3(centreX-cameraPosition.x,cameraPosition.y,cameraPosition.z-27.4);
            vec3 v=normalize(eye-p);
            vec3 n=normalize(cross(dFdx(p),dFdy(p)));
            n*=dot(n,v)<0.?-1.:1.;
            vec3 scale=1./vec3(6.2,3.,6.);
            vec3 uvw=vec3(p.x+3.1,p.y,p.z)*scale;
            float tight=textureLod(shadowField,uvw+n*scale*.082,1.08).r;
            float soft=textureLod(shadowField,uvw+n*scale*.155,2.55).r;
            float over=textureLod(shadowField,uvw+scale*(n*.115+vec3(0.,.254,0.)),2.35).r;
            float ao=max(.24,1.-tight*.67-soft*.67-over*.51);
            vec3 toBulb=vec3(-off.x*sign(p.x),2.76-p.y,-off.y);
            float spec=pow(max(0.,dot(normalize(toBulb),reflect(-v,n))),18.)*.096;
            if(n.y<-.85 && p.y>2.72 && p.y<2.798) {ao=1.; bulb*=1.5;}
            float detail=fract(52.982*fract(dot(floor((p.xy+p.z*vec2(.48,.77))*285.),vec2(.06711,.00584))))-.5;
            outgoingLight*= (mix(cold,bulb,tenantLight)+spill)*occlusion*ao*(.98+detail*.095);
            outgoingLight+=vec3(spec*ao*tenantLight);
            #include <opaque_fragment>`);
        };
        return mat;
      }
      const base=shade(own(new T.MeshBasicMaterial({vertexColors:true})));
      const print=(w,h,draw)=>shade(own(new T.MeshBasicMaterial({map:texture(w,h,draw)})),'print');
      const paints={};
      for(const [k,v] of Object.entries(materials))paints[k]=v.color?.clone()||new T.Color(0x777777);
      Object.assign(paints,{cloth:new T.Color('#e9e2d2'),plaster:new T.Color('#d8ceb4'),redSeat:new T.Color('#a3201c'),
        teal:new T.Color('#1d6a63'),mustard:new T.Color('#d99b1f'),alloy0:new T.Color('#a7a6a4'),warm:new T.Color('#ffddac'),
        oak:new T.Color('#955734'),timber:new T.Color('#5a3521'),metal:new T.Color('#69675e'),
        chromed:new T.Color('#bcc2c5'),ink:new T.Color('#232324'),dark:new T.Color('#17191c'),plank:new T.Color('#71402a')});
      const ink=new T.Color();
      function quad(points,uv,mat,f=1) {
        const solid=!mat?.isMaterial,m=solid?base:mat;
        let b=batches.get(m);
        if(!b)batches.set(m,b={pos:[],uv:[],indices:[],colors:[]});
        const start=b.pos.length/3;
        if(solid)ink.set(mat||'#b6b1a2').multiplyScalar(f);
        for(let j=0;j<4;j++){
          const [x,y,z]=points[j];b.pos.push(mid-x,y,FRONT+z);b.uv.push(...uv[j]);
          if(solid)b.colors.push(ink.r,ink.g,ink.b);
        }
        b.indices.push(start,start+1,start+2,start,start+2,start+3);
      }
      // The artwork must read left to right from the intended side.
      function face(x,y,z,w,h,mat,side='front',uv=whole) {
        const W=w/2,H=h/2;
        const point=(u,v)=>side==='top'?[x+u,y,z+v]:side==='bottom'?[x+u,y,z-v]:
          side==='left'?[x,y+v,z-u]:side==='right'?[x,y+v,z+u]:[x+(side==='back'?-u:u),y+v,z];
        quad([point(-W,-H),point(W,-H),point(W,H),point(-W,H)],uv,mat,
          ({front:.96,back:.78,left:.71,right:.82,top:1.08,bottom:.58})[side]);
      }
      function box(x,y,z,w,h,d,m) {
        volume.write(x,y,z,w,h,d);
        face(x,y,z-d/2,w,h,m);face(x,y,z+d/2,w,h,m,'back');
        face(x-w/2,y,z,d,h,m,'left');face(x+w/2,y,z,d,h,m,'right');
        face(x,y+h/2,z,w,d,m,'top');if(y-h/2>.115)face(x,y-h/2,z,w,d,m,'bottom');
      }
      function round(x,y,z,r0,r1,h,m,n=12){
        volume.write(x,y+h/2,z,(r0+r1)*.79,h,(r0+r1)*.79);
        const at=(k,a)=>[x+Math.cos(k*2*Math.PI/n)*(a?r1:r0),y+h*a,z+Math.sin(k*2*Math.PI/n)*(a?r1:r0)];
        for(let k=0;k<n;k++){
          quad([at(k,0),at(k+1,0),at(k+1,1),at(k,1)],whole,m,.74+.22*Math.sin((k+.5)*6.283/n));
          quad([at(k,1),at(k+1,1),[x,y+h,z],[x,y+h,z]],whole,m,1.08);
        }
      }
      function block(x,z,w,d){room.solids.push([x-w/2,x+w/2,z-d/2,z+d/2]);}
      function clue(id,label,x,y,z,radius,title,body,action) {
        room.items.push({id,x:mid-x,y,z:z+FRONT,radius});
        if (!title)return;
        prompts[id]=label; actions.set(id,{title,body,i,action});
      }
      const ctx={i,box,face,round,block,clue,materials:paints,print,quad,own,texture,T,mid,scene,
        circuit:fn=>{panel=fn;},animate:fn=>activities.push({room,fn})};
      if(i<3)window.GosterDining?.build(ctx);
      else window.GosterWorkshops?.build(ctx);
      const [id,x,y,z,r]=[['pizza',1.92,.99,1.18,.52],['taco',1.24,.98,1.14,.44],['record',-2.57,1.61,2.03,.46],
        ['laundry',0,.79,4.96,.31],['photo',1.81,1.33,3.68,.52],['hardware',1.83,1.59,5.74,.56]][i];
      clue(id,'',x,y,z,r);
      decorate(ctx,room,rand);
      for(const [mat,b] of batches) {
        const geometry=own(new T.BufferGeometry());
        geometry.setAttribute('position',new T.Float32BufferAttribute(b.pos,3));
        geometry.setAttribute('uv',new T.Float32BufferAttribute(b.uv,2));
        if(b.colors.length)geometry.setAttribute('color',new T.Float32BufferAttribute(b.colors,3));
        geometry.setIndex(b.indices);
        const mesh=new T.Mesh(geometry,mat);
        scene.add(mesh);
      }
    }

    function hit(ray,reach) {
      const {origin:o,direction:v}=ray,room=rooms[here(o.x,o.z)];
      if(!room)return '';
      let best=Infinity,id='';
      for(const item of room.items){
        const x=item.x-o.x,y=item.y-o.y,z=item.z-o.z;
        const d=x*v.x+y*v.y+z*v.z;
        if(d<.12 || d>Math.min(reach,2.62))continue;
        const error=Math.hypot(x-v.x*d,y-v.y*d,z-v.z*d)/item.radius;
        const score=error+d*.19;
        if(error>1||score>=best)continue;
        best=score;id=item.id;
      }
      return id;
    }
    // Six businesses on the same breaker. A replayable answer at the meter.
    function inspect(id,sound,still) {
      const a=actions.get(id);if(!a)return;
      const first=!visits.has(a.i);
      if(first)visits.add(a.i);
      panel?.(visits,energized);
      const line=a.action?.(sound,still);
      if(!line)sound?.slide();

      const stamps=['a floury handprint','a red thread','a strip of leader','a laundry tag','a blue negative','a key blank'];
      if(id==='fuse' && visits.size===6){
        const firstShop=[...visits][0];
        if(!restored){restored=true;tick=.39;}
        const memory=[
          'He said the kitchen light meant somebody had saved him dinner.',
          'He knew that red thread. His mother tied it to his sleeve so he could find the other mitten.',
          'He walked to the rhythm of a needle ticking in an empty groove.',
          'He counted the white sheets turning. Three turns and he could take another step.',
          'He waited for a flash. In the afterimage he could see the missing rail.',
          'He held his house key so tight the teeth left a mark.'
        ];
        return ['Breaker 27  /  The borrowed light',
          'The switches click in the order you came. On the tape, a boy crosses the bridge, one light at a time. '+names[firstShop]+' was first. '+memory[firstShop]];
      }
      const progress=first?'  ·  '+visits.size+' / 6':'';
      return [a.title+progress,(line||a.body)+(first?' On the back, '+stamps[a.i]+'.':'')+
        (visits.size===6?' Follow the hum to the breaker at Ace.':'')];
    }
    function update(now,p,still,sound,customers=[]) {
      const dt=Math.min(.12,Math.max(0,(now-(last??now))/1000)); last=now;
      if(restored&&litCount<6){
        tick+=dt;
        if(still||tick>=.39){
          const order=[...visits];
          const end=still?6:litCount+1;
          while(litCount<end)energized.add(order[litCount++]);
          tick=0;
          panel?.(visits,energized);
          sound?.street?.(litCount===6?'service':'breaker',.4,1+litCount*.047);
        }
      }
      if(circuit)circuit.value=restored&&litCount===6?1:0;
      const h=riverHour.value;
      const inside=here(p.x,p.z);
      if(inside!==player && (player!==-1||inside!==-1))sound?.door();
      player=inside;
      for(const room of rooms) {
        const i=room.i,dx=p.x-centre(i)+OFFSET,dz=p.z-FRONT;
        const [a,b]=hours[i],open=i===3?1:smooth((h-a+.04)*25)*smooth((b-h)*25);
        const approach=Math.abs(dx)<.99 && Math.abs(dz)<1.77 ||
          customers.some(n=>n.next<0&&Math.abs(n.x-centre(i)+OFFSET)<.89&&n.z>26.24&&n.z<28.74);
        const amount=clamp(room.travel+(approach?1:-1)*dt*(approach?3:1.65));
        room.travel=still?Number(approach):amount;
        room.door.position.x=centre(i)-OFFSET-1.415*smooth(room.travel);
        const brightness=energized.has(i)?1:Math.max(open,(approach||inside===i)?.7:0);
        room.lit.value=still||!dt?brightness:room.lit.value+(brightness-room.lit.value)*(1-Math.exp(-dt*7));
      }
      for(const {fn,room} of activities)if(Math.abs(p.x-centre(room.i))<11&&p.z>15)fn(now,dt,still,room.lit.value);
    }
    function allows(x,z){
      if(z<FRONT-.302)return true;
      const i=index(x);
      return free(rooms[i],centre(i)-x,z-FRONT);
    }
    return {prompts,hit,inspect,update,allows,rewind,
      get power(){return restored && litCount===6;},
      get current(){return names[player]||'';},
      get collected(){return visits.size;},
      get travel(){return rooms.map(r=>r.travel);}};
  }
  function decorate({i,face,box,print,materials:m},room,rand) {
    const palette=[['#b58460','#613222','#993628'],['#dec498','#b68c64','#235942'],['#43424b','#383a44','#732629'],
      ['#b7b8b1','#afada0','#27577d'],['#bcad8f','#af9e7d','#b4381b'],['#a19b8c','#867e71','#8c211f']][i];
    const floor=print(1024,1024,(c,w,h)=>{
      c.fillStyle='#54483c';c.fillRect(0,0,w,h);
      const size=i===5?128:64;
      for(let y=0;y<h;y+=size)for(let x=0;x<w;x+=size){
        c.fillStyle=palette[((x+y)/size)%2];c.fillRect(x,y,size-1,size-1);
        c.fillStyle='rgba(255,255,255,'+(rand()*.052)+')';c.fillRect(x,y,size-2,size-2);
        c.fillStyle='#fff6c824';c.fillRect(x,y,size-1,1);
      }
      for(let k=0;k<28000;k++) {c.fillStyle=k%3?'#20130014':'#efead416';c.fillRect(rand()*w,rand()*h,rand()*4,rand()*3);}
      for(let k=0;k<108;k++) {const x=rand()*w,y=rand()*h;c.strokeStyle='#32231820';c.beginPath();c.moveTo(x,y);c.lineTo(x+rand()*41,y-12-rand()*29);c.stroke();}
      // Contact shadows derive from the same footprints used by collision.
      for (const [l,r,a,b] of room.solids){
        const x=(l+3.07)/6.14*w,y=(1-b/5.94)*h;
        for(let f=20;f>=0;f-=4){
          c.fillStyle='rgba(14,8,5,'+(.03+(.10-f*.005))+')';
          c.fillRect(x-f,y-f,(r-l)/6.14*w+2*f,(b-a)/5.94*h+2*f);
        }
      }
      for (const x of [0,w]) {
        const g=c.createLinearGradient(x,0,x?x-70:70,0);g.addColorStop(0,'#31190068');g.addColorStop(1,'#31190000');c.fillStyle=g;c.fillRect(0,0,w,h);
      }
      c.fillStyle='#242527';c.fillRect(277,850,225,171);
      c.fillStyle='#736b5f';c.fillRect(281,854,217,163);
      for(let k=0;k<51;k++){c.fillStyle=k%3?'#3f392e':'#26231e';c.fillRect(284,858+3*k,211,2);}
      c.textAlign='center';c.fillStyle='#eadcc0c0';c.font='bold 21px Arial';c.fillText('WELCOME',389,948);
      for(let n=0;n<7;n++){
        c.save();c.translate(380+(n%2?-15:15)+n*6,959-49*n);c.rotate(.12*rand());
        c.fillStyle='rgba(13,19,21,'+(.31-n*.04)+')';c.beginPath();c.ellipse(0,0,7,13,0,0,Math.PI*2);c.fill();c.fillRect(-6,15,12,10);c.restore();
      }
    });
    face(0,.112,2.953,6.14,5.994,floor,'top');
    const wall=print(1024,512,(c,w,h)=>{
      c.fillStyle=['#be9968','#dec294','#b3a990','#adc7c5','#e3d3b4','#b7a78c'][i];c.fillRect(0,0,w,h);
      c.fillStyle=palette[2];c.fillRect(0,35,w,26);c.fillRect(0,68,w,4);
      for(let k=0;k<16000;k++){c.fillStyle=k%2?'#fcf5e017':'#3a290e15';c.fillRect(rand()*w,rand()*h,rand()*3,rand()*3);}
      c.fillStyle=['#5d321e','#85583f','#4a4141','#ece6d8','#bea47a','#81705c'][i];c.fillRect(0,347,w,165);
      for(let x=0;x<w;x+=32) { c.fillStyle='#35290f49';c.fillRect(x,347,1.8,165);if(i<3)for(let k=0;k<6;k++){c.fillStyle='#c8874216';c.fillRect(x+rand()*30,347,rand()*4,rand()*160);}}
      if (i===3)for(let y=347;y<h;y+=32)c.fillRect(0,y,w,1.8);
      c.fillStyle='#281f18';c.fillRect(0,341,w,7);c.fillRect(0,490,w,22);
    });
    face(0,1.49,5.941,6.14,2.77,wall);
    for(const s of [-1,1])face(s*3.066,1.49,2.96,5.95,2.77,wall,s===1?'left':'right');
    const ceiling=print(1024,1024,(c,w,h)=>{
      c.fillStyle='#948f7a';c.fillRect(0,0,w,h);
      for(let x=0;x<10;x++)for(let z=0;z<10;z++){
        c.fillStyle=['#dfdbca','#d2cebd','#dad7c9'][Math.floor(rand()*3)];c.fillRect(x*w/10+1,z*h/10+1,w/10-3,h/10-3);
      }
      for(let k=0;k<14040;k++){c.fillStyle='#322a2538';c.fillRect(rand()*w,rand()*h,1.5,.9);}
      for(const x of [102,716]){c.fillStyle='#737066';c.fillRect(x,410,102,102);for(let k=0;k<14;k++){c.fillStyle='#262720';c.fillRect(x+4,415+6.74*k,94,4);}}
    });
    face(0,2.866,2.964,6.14,5.96,ceiling,'bottom');
    for(const x of [-1.47,1.47])for(const z of [.96,2.96,4.96]) {
      box(x,2.821,z,1.207,.071,.487,m.metal);
      box(x,2.778,z,1.161,.018,.434,'#eeeade');
      for (const t of [-.122,0,.122])box(x,2.76,z+t,1.093,.026,.074,'#fffdf2');
      for(let k=-3;k<=3;k++)box(x+k*.144,2.743,z,.008,.008,.434,m.chromed);
    }
    const exit=print(256,96,(c,w,h)=>{c.fillStyle='#144e35';c.fillRect(0,0,w,h);c.fillStyle='#edffe5';c.font='bold 79px Arial';c.textAlign='center';c.fillText('EXIT',128,78);});
    box(OFFSET,2.417,.104,.573,.244,.147,m.dark);
    face(OFFSET,2.417,.182,.539,.212,exit,'back');
  }
  window.GosterTenants=Object.freeze({build,centre,free,here,names});
})();
