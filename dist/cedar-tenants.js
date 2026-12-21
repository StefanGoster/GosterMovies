/* Cedar River Plaza. The shell, walking limits, sensors and interactive
   objects all share the same local metres. The player faces +Z at the door. */
(() => {
  'use strict';
  const FRONT=27.4, DEPTH=17.96, BAY=6.3, OFFSET=-.7625, names=['Pizza Hut','Taco Time','Tower Records','Maytag Laundry','Kodak 1 Hour Photo','Ace Hardware'];
  const hours=[[11,23],[10,22],[9,24],[0,24],[9,20],[8,19]];
  const centre=i=>18.75-i*BAY;
  const index=x=>Math.floor((21.9-x)/BAY);
  const here=(x,z)=>z>=FRONT && z<FRONT+DEPTH && x>-15.9 && x<21.9 ? index(x):-1;
  const clamp=n=>Math.max(0,Math.min(1,n));
  const smooth=n=>clamp(n)**2*(3-2*clamp(n));
  const whole=[[0,0],[1,0],[1,1],[0,1]];
  // A jamb can never be stepped through diagonally. Use the edge of the
  // sliding panel as the clearance, including on a very slow frame.
  function free(room,x,z) {
    if (!room||z>DEPTH-.28||Math.abs(x)>2.79) return false;
    if (z<.33 && (Math.abs(x-OFFSET)>.405 || x>OFFSET-.94+smooth(room.travel)*1.415)) return false;
    return !room.solids.some(([a,b,c,d])=>Math.hypot(Math.max(0,a-x,x-b),Math.max(0,c-z,z-d))<.247);
  }
  function build({THREE:T,scene,own,texture,materials,riverHour,light,sun,circuit,models}) {
    // Reuse the local concrete, wood and brushed metal channels used by
    // the street. A single mipmapped tile serves all six interiors.
    const grainImage=models?.picture('grains');
    const grain=texture(light?512:1024,light?512:1024,(c,w,h)=>{
      if(grainImage)c.drawImage(grainImage,0,0,w,h);
      else if(window.GosterStoreMaterials?.grains)window.GosterStoreMaterials.grains(c,w,h);
      else {c.fillStyle='#808080';c.fillRect(0,0,w,h);}
    });
    grain.wrapS=grain.wrapT=T.RepeatWrapping;
    grain.colorSpace=T.NoColorSpace;
    grain.anisotropy=light?1:4;
    // Occupancy mip levels cast soft contact shadows at three physical scales.
    function occluders(){
      const n=light?56:96,h=n/2,long=light?144:256;
      const data=new Uint8Array(n*long*h);
      const map=own(new T.Data3DTexture(data,n,h,long));
      map.format=T.RedFormat;
      map.magFilter=T.LinearFilter;map.minFilter=T.LinearMipmapLinearFilter;
      map.generateMipmaps=true;map.needsUpdate=true;
      const write=(x,y,z,w,t,d)=>{
        if(y>2.69 || w*t*d<.000085)return;
        const dim=(v,r,scale,max)=>[Math.max(0,Math.round((v-r*.5)*scale)),Math.min(max,Math.max(Math.round((v-r*.5)*scale)+1,Math.round((v+r*.5)*scale)))];
        const [x0,x1]=dim(x+3.1,w,n/6.2,n),[y0,y1]=dim(y,t,h/3,h),[z0,z1]=dim(z,d,long/18,long);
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
    const activities=[],resets=[];
    let last,player=-1,panel,litCount=0,restored=false,tick=0;
    // The circuit order is the order the player found the shops in.
    // All timing lives on the scene clock, so pause and teardown are safe.
    const energized=new Set();
    function rewind(){
      visits.clear();energized.clear();restored=false;litCount=tick=0;
      if(circuit)circuit.value=0;
      panel?.(visits,energized);
      // Rewind can be triggered from the other side of the lot, where
      // distance culling would otherwise leave props in their last pose.
      for(const reset of resets)reset();
      for(const {fn,room} of activities)fn(last??0,0,true,room.lit.value,[],false);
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
      const slidePrint=inside=>own(new T.MeshBasicMaterial({map:texture(512,280,(c,w,h)=>{
        c.fillStyle='#d0c6a9';c.fillRect(0,0,w,h);c.fillStyle='#132432';c.fillRect(6,6,w-12,h-12);
        c.textAlign='center'; c.fillStyle='#f7cf62'; c.font='bold 37px Georgia';c.fillText('H O U R S',256,51);
        c.fillStyle='#fff5e3'; c.font='bold 55px Arial';
        c.fillText(['11 AM – 11 PM','10 AM – 10 PM','9 AM – MIDNIGHT','OPEN 24 HOURS','9 AM – 8 PM','8 AM – 7 PM'][i],256,124,475);
        c.font='bold 25px Arial';c.fillText(i===4?'AFTER HOURS PICKUP':'SEVEN DAYS A WEEK',256,173);
        c.fillStyle='#ffcc44';c.fillRect(6,201,w-12,73);c.fillStyle='#17191a';c.font='bold 32px Arial';
        c.fillText(inside?'◀   AUTOMATIC  DOOR':'AUTOMATIC  DOOR   ▶',256,249,461);
      })}));
      piece(.158,1.597,-.016,.414,.227,0,slidePrint(false)).rotation.y=Math.PI;
      piece(.158,1.597,.016,.414,.227,0,slidePrint(true));
      door.position.set(centre(i)-OFFSET,0,FRONT-.148);
    }
    // All furniture in a room shares one indexed buffer and one pool of
    // finish colours. Labels are individual surfaces and are frustum culled.
    for (let i=0;i<6;i++) {
      const room={i,name:names[i],travel:0,solids:[],contacts:[],items:[],opaque:[],lit:{value:1}},mid=centre(i);
      rooms.push(room);slide(room,i);
      room.interior=new T.Group();
      room.interior.name='Inside '+names[i];
      scene.add(room.interior);
      const batches=new Map(),volume=occluders();
      // Keep every point on a fixture in the same six-metre bay:
      // surfaces, contact field, collision and its interaction target.
      let offset=0;
      const bay=(n,shift=0)=>{offset=n*6+shift;};
      const worldZ=z=>FRONT+offset+z;
      let seed=7249+i;
      const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
      function shade(mat,mode='paint') {
        mat.side=T.DoubleSide;
        mat.customProgramCacheKey=()=> 'shop-light-7-'+mode+'-'+(light?1:0);
        mat.onBeforeCompile=shader=>{
          Object.assign(shader.uniforms,{
            shadowField:{value:volume.map},tenantLight:room.lit,centreX:{value:mid},day:sun,
            roomGrain:{value:grain},shopIndex:{value:i},
            roomTint:{value:new T.Vector3(...[
              [1.02,.795,.59],[.99,.879,.679],[.946,.938,.918],
              [.823,.933,1],[1.0,.915,.771],[.995,.886,.736]
            ][i])}
          });
          const pass='varying vec3 roomP; varying vec4 edgeM, surface;\n';
          shader.vertexShader=pass+'attribute vec4 roomEdge, roomSurface;\n'+shader.vertexShader.replace(
            '#include <begin_vertex>','#include <begin_vertex>\nroomP=position;edgeM=roomEdge*.00025;surface=roomSurface;');
          shader.fragmentShader=pass+`
            uniform highp sampler3D shadowField;
            uniform sampler2D roomGrain;
            uniform float tenantLight,centreX,day,shopIndex;
            uniform vec3 roomTint;
            // Distance to a luminous rectangle, softened by the finish.
            float fixtureMask(vec2 p,vec2 halfSpan,float blur){
              vec2 q=abs(p)-halfSpan;
              float d=length(max(q,vec2(0.)))+min(max(q.x,q.y),0.);
              return 1.-smoothstep(-blur,blur,d);
            }
          `+shader.fragmentShader.replace('#include <opaque_fragment>',`
            vec3 p=vec3(centreX-roomP.x,roomP.y,roomP.z-27.4);
            vec3 eye=vec3(centreX-cameraPosition.x,cameraPosition.y,cameraPosition.z-27.4);
            vec3 viewDir=normalize(eye-p);
            vec3 N=normalize(cross(dFdx(p),dFdy(p)));
            N*=dot(N,viewDir)<0.?-1.:1.;
            float metalness=surface.x,wood=surface.y,polish=surface.z,litPanel=surface.w;
            float isFloor=1.-step(.117,p.y);
            float onSide=step(.7,abs(N.x));
            float flatTop=step(.7,abs(N.y));
            vec3 axisU=mix(vec3(1.,0.,0.),vec3(0.,0.,1.),onSide);
            vec3 axisV=mix(vec3(0.,1.,0.),vec3(0.,0.,1.),flatTop);
            vec2 st=vec2(dot(p,axisU),dot(p,axisV));
            if(wood>.5 && edgeM.w>edgeM.z)st=st.yx;
            vec3 grainA=texture2D(roomGrain,st*vec2(.84,1.11)+.136*shopIndex).rgb-.5;
            vec3 grainB=texture2D(roomGrain,st.yx*.348+vec2(.23,.62)).rgb-.5;
            float pores=mix(grainA.r,grainA.g,wood);
            pores=mix(pores,grainA.b,metalness);
            // Each box carries signed distances in real metres. Roll its
            // normal over the last few mm, keeping lettering and seams flat.
            vec2 edgeDist=edgeM.zw-abs(edgeM.xy);
            float radius=clamp(.17*min(edgeM.z,edgeM.w),.001,.007);
            float pixel=max(.0003,length(fwidth(p))*.46);
            vec2 bevel=1.-smoothstep(vec2(.0),vec2(radius+pixel),max(edgeDist,vec2(0.)));
            bevel*=sign(edgeM.xy)*radius/(radius+pixel*.6);
            vec3 normalShop=normalize(N+.86*(bevel.x*axisU+bevel.y*axisV));
            float worn=max(abs(bevel.x),abs(bevel.y))*clamp(.56+grainB.r*3.,0.,1.);
            float patina=pores*(.32+.86*wood+.34*isFloor)+grainB.r*(.23+.16*isFloor);
            outgoingLight*=clamp(1.+patina,.65,1.23);
            outgoingLight+=worn*(.016+.044*metalness+.021*wood);
            // Measure contact, shelter under the counter and occlusion
            // towards the closest overhead tube using one volume per shop.
            vec3 invScale=1./vec3(6.2,3.,18.);
            vec3 uvw=vec3(p.x+3.1,p.y,p.z)*invScale;
            vec2 centreLamp=vec2(p.x<0.?-1.47:1.47,clamp(floor((p.z+.04)*.5)*2.+.96,.96,16.96));
            vec3 toLamp=vec3(centreLamp.x-p.x,2.757-p.y,centreLamp.y-p.z);
            vec3 lampDir=normalize(toLamp);
            float tight=textureLod(shadowField,uvw+invScale*N*${light?'.108':'.057'},.64).r;
            float soft=textureLod(shadowField,uvw+invScale*N*.145,2.26).r;
            float overhead=textureLod(shadowField,uvw+invScale*(N*.083+lampDir*.214),1.93).r;
            ${light?'':'overhead+=.52*textureLod(shadowField,uvw+invScale*(N*.097+lampDir*.565),2.77).r;'}
            float ao=clamp(1.-tight*.57-soft*.78,.24,1.);
            float shelter=max(.15,1.-overhead*.86);
            float rim=smoothstep(0.,.37,3.08-abs(p.x))*smoothstep(0.,.48,18.-p.z);
            ao*=mix(.77,1.,rim)*mix(.72,1.,smoothstep(.08,.34,p.y));
            // Broad wrap from the opposite row and the long diffuse falloff
            // of the fixture nearest this fragment. No glint between panels.
            vec2 separation=max(abs(toLamp.xz)-vec2(.47,.147),vec2(.0));
            float direct=1./(1.+1.68*dot(separation,separation)+.23*toLamp.y*toLamp.y);
            float cell=smoothstep(0.,.32,abs(p.x))*(1.-smoothstep(.74,1.,abs(toLamp.z)));
            float angle=mix(max(normalShop.y,0.),max(dot(normalShop,lampDir),0.),cell);
            shelter=mix(1.-soft*.79,shelter,cell);
            float cone=smoothstep(-.08,.44,lampDir.y);
            float roomFill=.43+.139*normalShop.y+.055*smoothstep(.24,1.9,p.y);
            vec3 diffuseLamp=roomTint*(roomFill+direct*cone*(.285+.58*angle)*shelter);
            diffuseLamp+=roomTint*(.23*direct*smoothstep(2.6,2.84,p.y));
            diffuseLamp*=1.+.052*cos(3.14159*p.z+.834*shopIndex);
            // A separate strip of task lighting under the menu or over
            // the work bench. Match its falloff to the actual lit strip.
            if(p.z>14.) {
              vec2 strip=shopIndex<2.5?vec2(-.56,2.16):
                (shopIndex<3.5?vec2(0.,2.83):(shopIndex<4.5?vec2(1.1,1.68):vec2(1.78,1.14)));
              float lampY=shopIndex<1.5?1.754:(shopIndex<2.5?2.089:(shopIndex<3.5?2.625:(shopIndex<4.5?1.91:2.36)));
              float lampZ=shopIndex<1.5?17.21:(shopIndex<2.5?17.48:(shopIndex<3.5?17.31:(shopIndex<4.5?17.64:17.43)));
              vec3 delta=vec3(clamp(p.x,strip.x-strip.y,strip.x+strip.y)-p.x,lampY-p.y,lampZ-p.z);
              float pool=smoothstep(14.,15.,p.z)*smoothstep(-.015,.128,delta.y)/(1.+4.*dot(delta.xz,delta.xz)+1.56*delta.y*delta.y);
              diffuseLamp+=mix(vec3(1.,.684,.396),vec3(.915,.973,1.),step(1.5,shopIndex))*pool*
                (.38+.76*max(dot(normalShop,delta*inversesqrt(dot(delta,delta)+.002)),0.));
            }
            // The two dining booths have their own low suspended shades.
            if(shopIndex<1.5) {
              vec2 centreShade=p.x<0.?vec2(-2.285,1.395):vec2(shopIndex<.5?2.045:1.48,1.18);
              float row=clamp(floor((p.z-centreShade.y)/3.+.5),0.,4.);
              // No table pendant above the arcade or soda island.
              if(p.x>0. && row==3.)row=p.z<10.18?2.:4.;
              float dz=min(abs(p.z-6.04),min(abs(p.z-11.43),abs(p.z-14.85)));
              vec3 spill=vec3((abs(p.x)-2.8)*1.51,(p.y-1.747)*.76,dz);
              float rr=dot(spill,spill);
              diffuseLamp+=vec3(1.015,.486,.138)*(1.-smoothstep(.23,1.6,rr))/(1.+8.6*rr);
              vec3 delta=vec3(centreShade.x-p.x,2.03-p.y,centreShade.y+row*3.-p.z);
              float pool=1./(1.+3.3*dot(delta.xz,delta.xz)+.44*delta.y*delta.y);
              diffuseLamp+=vec3(1.,.653,.337)*pool*(.39+.51*max(dot(normalize(delta),normalShop),0.))*smoothstep(-.14,.27,delta.y);
            }
            float skyFacing=.42+.42*max(-normalShop.z,0.)+.135*max(normalShop.y,0.);
            float windowFalloff=1./(1.+.58*p.z+.44*p.z*p.z);
            vec3 skyColour=mix(vec3(.19,.265,.37),vec3(.715,.836,1.0),day);
            vec3 sunlight=skyColour*windowFalloff*skyFacing*(.61+.75*day);
            vec3 unlit=vec3(.042,.063,.096)*(.8+.56*day);
            vec3 bounce=mix(unlit,diffuseLamp,tenantLight);
            // Project the reflected ray onto the ceiling grid and storefront
            // planes. Rougher surfaces blur the fluorescent tubes and glass.
            float gloss=clamp(polish+grainA.b*.17+grainB.r*.11,.035,.98);
            vec3 ray=reflect(-viewDir,normalShop);
            vec2 cap=p.xz+ray.xz*((2.756-p.y)/max(.06,ray.y));
            float blur=.037+(1.-gloss)*(1.-gloss)*.917+pixel;
            vec2 reflected=vec2(abs(cap.x)-1.47,mod(cap.y+.04,2.)-1.);
            float lampSpec=fixtureMask(reflected,vec2(.535,.176),blur)*smoothstep(.04,.19,ray.y);
            lampSpec*=smoothstep(.02,.3,cap.y)*smoothstep(.02,.3,17.96-cap.y);
            vec2 through=p.xy+ray.xy*(p.z/max(.06,-ray.z));
            float skySpec=fixtureMask(through-vec2(0.,1.596),vec2(2.949,.922),1.67*blur);
            float bar=abs(mod(through.x+.7625,1.525)-.7625);
            skySpec*=smoothstep(.04,.21,-ray.z)*mix(.44,1.,smoothstep(.0,.053+blur*.33,bar));
            float incidence=1.-clamp(dot(viewDir,normalShop),0.,1.);
            float fresnel=.31+.69*incidence*incidence;
            float strength=(.48*gloss*gloss+.286*metalness)*fresnel;
            if(isFloor>.5)strength*=.95;
            vec3 spec=(roomTint*lampSpec*tenantLight*shelter+skyColour*skySpec*(.25+.6*day))*strength;
            spec+=metalness*(.012+.069*pow(abs(dot(ray,normalize(vec3(.23,.7,.58)))),4.))*tenantLight;
            float luminosity=dot(outgoingLight,vec3(.213,.715,.072));
            outgoingLight=mix(outgoingLight,vec3(luminosity),.054);
            vec3 lightMix=(bounce+sunlight)*ao;
            lightMix=mix(lightMix,vec3(1.54,1.49,1.382)*tenantLight+unlit,litPanel);
            outgoingLight=outgoingLight*lightMix+spec*ao*(1.-litPanel);
            #include <opaque_fragment>`);
        };
        return mat;
      }
      const base=shade(own(new T.MeshBasicMaterial({vertexColors:true})));
      const print=(w,h,draw,finish)=>{
        const mat=shade(own(new T.MeshBasicMaterial({map:texture(w,h,draw)})),'print');
        mat.userData.shopFinish=finish;
        return mat;
      };
      const paints={};
      for(const [k,v] of Object.entries(materials))paints[k]=v.color?.clone()||new T.Color(0x777777);
      Object.assign(paints,{cloth:new T.Color('#e9e2d2'),plaster:new T.Color('#d8ceb4'),redSeat:new T.Color('#a3201c'),
        teal:new T.Color('#1d6a63'),mustard:new T.Color('#d99b1f'),alloy0:new T.Color('#a7a6a4'),warm:new T.Color('#ffddac'),
        oak:new T.Color('#955734'),timber:new T.Color('#5a3521'),metal:new T.Color('#69675e'),
        chromed:new T.Color('#bcc2c5'),ink:new T.Color('#232324'),dark:new T.Color('#17191c'),plank:new T.Color('#71402a')});
      const ink=new T.Color();
      // Store edge coordinates in quarters of a millimetre, finishes in
      // bytes. The batch count stays independent of the number of props.
      const finishes=new Map();
      const setSurface=(types,metal,wood,gloss,emit=0)=>{
        for(const m of types)if(m)finishes.set(m,[metal,wood,gloss,emit]);
      };
      setSurface([paints.chromed],222,0,213);
      setSurface(['#ceb283','#dfcaa6'],243,0,217);
      setSurface([paints.metal,paints.alloy0],168,0,156);
      setSurface([paints.oak,paints.timber,paints.beam,paints.plank],0,255,93);
      setSurface([paints.teal,paints.redSeat,paints.mustard],0,0,132);
      setSurface([paints.warm,'#fffdf2'],0,0,0,239);
      setSurface([paints.ink,paints.dark],15,0,88);
      setSurface(['#7ce7a5','#66bba2'],0,0,0,208);
      const matte=[0,0,53,0],printFinish=[0,0,72,0];
      function quad(points,uv,mat,f=1,edges) {
        const solid=!mat?.isMaterial,m=solid?base:mat;
        let b=batches.get(m);
        if(!b)batches.set(m,b={pos:[],uv:[],indices:[],colors:[],edges:[],finish:[]});
        const start=b.pos.length/3;
        const finish=solid?(finishes.get(mat)||matte):(mat.userData.shopFinish||printFinish);
        if(solid)ink.set(mat||'#b6b1a2').multiplyScalar(f);
        for(let j=0;j<4;j++){
          const [x,y,z]=points[j];b.pos.push(mid-x,y,worldZ(z));b.uv.push(...uv[j]);
          if(solid)b.colors.push(ink.r,ink.g,ink.b);
          b.finish.push(...finish);
          if(edges) {
            const [u,v,w,h]=edges;
            b.edges.push(u*(j===0||j===3?-1:1),v*(j<2?-1:1),w,h);
          }else b.edges.push(0,0,0,0);
        }
        b.indices.push(start,start+1,start+2,start,start+2,start+3);
      }
      // The artwork must read left to right from the intended side.
      function face(x,y,z,w,h,mat,side='front',uv=whole,easeEdge=false) {
        const W=w/2,H=h/2;
        const a=Math.round(W*4000),b=Math.round(H*4000);
        const edges=easeEdge?[(side==='left'||side==='back')?-a:a,side==='bottom'?-b:b,a,b]:null;
        const point=(u,v)=>side==='top'?[x+u,y,z+v]:side==='bottom'?[x+u,y,z-v]:
          side==='left'?[x,y+v,z-u]:side==='right'?[x,y+v,z+u]:[x+(side==='back'?-u:u),y+v,z];
        quad([point(-W,-H),point(W,-H),point(W,H),point(-W,H)],uv,mat,
          ({front:.98,back:.91,left:.91,right:.94,top:1.04,bottom:.73})[side],edges);
      }
      function box(x,y,z,w,h,d,m) {
        volume.write(x,y,z+offset,w,h,d);
        const roll=Math.min(w,h,d)>.013;
        face(x,y,z-d/2,w,h,m,'front',whole,roll);face(x,y,z+d/2,w,h,m,'back',whole,roll);
        face(x-w/2,y,z,d,h,m,'left',whole,roll);face(x+w/2,y,z,d,h,m,'right',whole,roll);
        face(x,y+h/2,z,w,d,m,'top',whole,roll);if(y-h/2>.115)face(x,y-h/2,z,w,d,m,'bottom',whole,roll);
      }
      function round(x,y,z,r0,r1,h,m,n=12){
        volume.write(x,y+h/2,z+offset,(r0+r1)*.79,h,(r0+r1)*.79);
        const at=(k,a)=>[x+Math.cos(k*2*Math.PI/n)*(a?r1:r0),y+h*a,z+Math.sin(k*2*Math.PI/n)*(a?r1:r0)];
        for(let k=0;k<n;k++){
          quad([at(k,0),at(k+1,0),at(k+1,1),at(k,1)],whole,m,.74+.22*Math.sin((k+.5)*6.283/n));
          quad([at(k,1),at(k+1,1),[x,y+h,z],[x,y+h,z]],whole,m,1.08);
        }
      }
      function block(x,z,w,d,shadow=true){
        const area=[x-w/2,x+w/2,z+offset-d/2,z+offset+d/2];
        room.solids.push(area);
        if(shadow)room.contacts.push(area);
      }
      function clue(id,label,x,y,z,radius,title,body,action) {
        room.items.push({id,x:mid-x,y,z:worldZ(z),radius});
        if (!title)return;
        prompts[id]=label; actions.set(id,{title,body,i,action});
      }
      function opaque(x,z,w,d,height) {
        room.opaque.push(new T.Box3(new T.Vector3(mid-x-w/2,0,worldZ(z)-d/2),
          new T.Vector3(mid-x+w/2,height,worldZ(z)+d/2)));
      }
      const ctx={i,bay,worldZ,light,box,face,round,block,clue,materials:paints,print,quad,own,texture,T,mid,scene:room.interior,
        opaque,onRewind:fn=>resets.push(fn),circuit:fn=>{panel=fn;},animate:fn=>activities.push({room,fn})};
      if(i<3)window.GosterDining?.build(ctx);
      else window.GosterWorkshops?.build(ctx);
      bay(0);
      const [id,x,y,z,r]=[['pizza',1.92,.99,1.18,.52],['taco',1.24,.98,1.14,.44],['record',-2.57,1.61,2.03,.46],
        ['laundry',0,.79,10.96,.31],['photo',1.81,1.33,15.46,.52],['hardware',1.83,1.59,17.74,.56]][i];
      clue(id,'',x,y,z,r);
      decorate(ctx,room,rand);
      for(const [mat,b] of batches) {
        const geometry=own(new T.BufferGeometry());
        geometry.setAttribute('position',new T.Float32BufferAttribute(b.pos,3));
        geometry.setAttribute('uv',new T.Float32BufferAttribute(b.uv,2));
        geometry.setAttribute('roomEdge',new T.Int16BufferAttribute(b.edges,4));
        geometry.setAttribute('roomSurface',new T.Uint8BufferAttribute(b.finish,4,true));
        if(b.colors.length)geometry.setAttribute('color',new T.Float32BufferAttribute(b.colors,3));
        geometry.setIndex(b.indices);
        const mesh=new T.Mesh(geometry,mat);
        room.interior.add(mesh);
      }
    }

    const sight=new T.Ray(),contact=new T.Vector3();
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
        // Aim assist expands a button's hit radius. Trace to the actual
        // control so an off-centre ray cannot slip around the cabinet.
        if(room.opaque.length){
          sight.origin.copy(o);sight.direction.set(x,y,z).normalize();
          const distanceSq=x*x+y*y+z*z;
          if(room.opaque.some(box=>sight.intersectBox(box,contact)&&o.distanceToSquared(contact)<distanceSq))continue;
        }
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
          'The switches click in the order you came. On the tape, a boy crosses the bridge, one light at a time. '+names[firstShop]+' was first. '+memory[firstShop]+
          ' Under CROSSING, a note in his hand. “I left the instructions in the top pizza box.”'];
      }
      const progress=first?'  ·  '+visits.size+' / 6':'';
      return [a.title+progress,(line||a.body)+(first?' On the back, '+stamps[a.i]+'.':'')+
        (visits.size===6&&!restored?' Follow the hum to the breaker at Ace.':'')];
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
        // Once inside, the continuous party walls hide the other five
        // rooms. The glass frontage and automatic doors remain visible.
        room.interior.visible=inside<0||inside===i||dz<.06;
        const [a,b]=hours[i],open=i===3?1:smooth((h-a+.04)*25)*smooth((b-h)*25);
        const approach=Math.abs(dx)<.99 && Math.abs(dz)<1.77 ||
          customers.some(n=>n.next<0&&Math.abs(n.x-centre(i)+OFFSET)<.89&&n.z>26.24&&n.z<28.74);
        const amount=clamp(room.travel+(approach?1:-1)*dt*(approach?3:1.65));
        room.travel=still?Number(approach):amount;
        room.door.position.x=centre(i)-OFFSET-1.415*smooth(room.travel);
        const brightness=energized.has(i)?1:Math.max(open,(approach||inside===i)?.7:0);
        room.lit.value=still||!dt?brightness:room.lit.value+(brightness-room.lit.value)*(1-Math.exp(-dt*7));
      }
      for(const {fn,room} of activities)if(Math.abs(p.x-centre(room.i))<11&&p.z>15)fn(now,dt,still,room.lit.value,customers,inside===room.i,sound);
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
  // Service doors line up with the outside receiving apron. The
  // hardware and kick plate stay inside the wall collision margin.
  function receiving({i,box,face,print,light,materials:m},rand) {
    const side=i===5,center=i===4?-1.26:2.4;
    const point=(u,y,d)=>side?[3.066-d,y,16.03-u]:[center+u,y,17.941-d];
    const part=(u,y,d,w,h,t,c)=>box(...point(u,y,d),side?t:w,h,side?w:t,c);
    const frame=i<2?m.timber:i===2?m.ink:m.metal;
    const leaf=['#7f5345','#457262','#525761',null,'#b8b599','#6e8077'][i];
    // One atlas for the old embossed push plate, enamel sign and wired
    // vision glass. Light enters through the mottled reinforced pane.
    const sheet=print(light?256:384,light?256:384,(c,w,h)=>{
      c.scale(w/384,h/384);
      const fill=(x,y,a,b,col)=>{c.fillStyle=col;c.fillRect(x,y,a,b);};
      const stamp=(s,y,size,w,col)=>{
        c.fillStyle=col;c.textAlign='center';c.font='bold '+size+'px Arial';c.fillText(s,192,y,w);
      };
      fill(0,0,384,384,'#c5c1af');
      const g=c.createLinearGradient(0,0,171,221);
      for(const [t,col] of [[0,'#41565b'],[.32,'#829ea6'],[.46,'#687c82'],[.84,'#273436'],[1,'#435158']])g.addColorStop(t,col);
      fill(0,0,187,235,g);
      for(let j=0;j<3500;j++)fill(rand()*183,rand()*234,rand()*4,rand()*3,j%2?'#0a263333':'#d8eee937');
      c.strokeStyle='#142a2f9d';c.lineWidth=1.35;
      for(let j=-245;j<425;j+=18){
        c.beginPath();c.moveTo(j,0);c.lineTo(j+235,235);c.moveTo(j,0);c.lineTo(j-235,235);c.stroke();
      }
      for(let y=0;y<236;y++)fill(187,y,201,1,'rgb('+(144+32*Math.sin(y*.084))+',154,154)');
      for(let k=0;k<1100;k++)fill(190+rand()*189,rand()*236,rand()*53,.8,k%2?'#fcffff24':'#36271522');
      fill(0,237,384,147,'#342a23');fill(2,239,380,143,'#ebdec0');fill(7,244,370,66,'#942c25');
      stamp('EMPLOYEES ONLY',294,44,351,'#fff4e2');
      stamp(['DELIVERIES','RECEIVING','STOCK ROOM','','KEEP CLOSED','LOADING BAY'][i],359,45,337,'#171818');
      for(const x of [13,371])for(const y of [249,370])fill(x-2,y-2,5,5,'#484539');
    });
    const patch=(x,y,d,w,h,u,v,a,b)=>face(...point(x,y,d),w,h,sheet,side?'left':'front',
      whole.map(([s,t])=>[(u+s*a)/384,1-(v+(1-t)*b)/384]));
    part(0,1.173,.027,1.057,2.128,.051,m.dark);
    part(0,1.136,.053,.929,2.017,.024,leaf);
    for(const s of [-1,1]){
      part(s*.502,1.171,.057,.059,2.114,.094,frame);
      part(s*.471,1.141,.069,.009,2.04,.007,m.metal);
    }
    part(0,2.198,.063,1.059,.076,.096,frame);
    part(0,.124,.085,1.054,.023,.165,m.alloy0);
    part(0,.273,.069,.884,.247,.007,m.metal);
    patch(0,.273,.074,.876,.238,195,6,182,224);
    for(const x of [-.417,-.145,.145,.417])for(const y of [.17,.372])part(x,y,.075,.009,.009,.004,m.dark);
    for(const y of [.345,1.124,1.963]){
      part(.464,y,.092,.027,.152,.023,m.metal);
      part(.464,y+.019,.101,.019,.051,.013,m.chromed);
    }
    part(0,1.696,.074,.347,.485,.042,m.metal);
    part(0,1.696,.091,.318,.456,.017,m.dark);
    patch(0,1.696,.102,.296,.43,4,4,178,224);
    part(0,1.317,.073,.445,.169,.019,m.metal);
    patch(0,1.317,.084,.439,.163,2,239,380,142);
    part(.251,2.08,.099,.321,.086,.064,m.metal);
    part(.172,2.118,.136,.031,.059,.076,m.alloy0);
    part(.075,2.149,.167,.213,.012,.022,m.metal);
    part(-.017,2.173,.141,.022,.056,.061,m.alloy0);
    part(0,1.064,.092,.813,.105,.048,m.dark);
    part(0,1.064,.117,.728,.093,.041,m.alloy0);
    part(0,1.064,.153,.537,.061,.039,m.chromed);
    for(const x of [-.388,.388])part(x,1.064,.128,.069,.118,.089,m.metal);
    part(0,.564,.078,.444,.178,.024,m.metal);
    part(0,.564,.092,.424,.156,.019,m.ink);
    for(let k=0;k<8;k++)part(0,.492+.02*k,.108,.41,.013,.026,m.alloy0);
  }
  function decorate({i,face,box,print,materials:m,light},room,rand) {
    const palette=[['#b58460','#613222','#993628'],['#dec498','#b68c64','#235942'],['#43424b','#383a44','#732629'],
      ['#b7b8b1','#afada0','#27577d'],['#bcad8f','#af9e7d','#b4381b'],['#a19b8c','#867e71','#8c211f']][i];
    const floor=print(light?512:768,light?1536:2304,(c,width,height)=>{
      const w=1024,h=3072;
      c.scale(width/w,height/h);
      c.fillStyle='#54483c';c.fillRect(0,0,w,h);
      const size=i===5?128:64;
      for(let y=0;y<h;y+=size)for(let x=0;x<w;x+=size){
        c.fillStyle=palette[((x+y)/size)%2];c.fillRect(x,y,size-1,size-1);
        c.fillStyle='rgba(255,255,255,'+(rand()*.052)+')';c.fillRect(x,y,size-2,size-2);
        c.fillStyle='#fff6c824';c.fillRect(x,y,size-1,1);
      }
      for(let k=0;k<41000;k++) {c.fillStyle=k%3?'#20130014':'#efead416';c.fillRect(rand()*w,rand()*h,rand()*4,rand()*3);}
      for(let k=0;k<250;k++) {const x=rand()*w,y=rand()*h;c.strokeStyle='#32231820';c.beginPath();c.moveTo(x,y);c.lineTo(x+rand()*41,y-12-rand()*29);c.stroke();}
      // Contact shadows derive from the same footprints used by collision.
      for (const [l,r,a,b] of room.contacts){
        const x=(l+3.07)/6.14*w,y=(1-b/17.94)*h;
        for(let f=20;f>=0;f-=4){
          c.fillStyle='rgba(14,8,5,'+(.03+(.10-f*.005))+')';
          c.fillRect(x-f,y-f,(r-l)/6.14*w+2*f,(b-a)/17.94*h+2*f);
        }
      }
      for (const x of [0,w]) {
        const g=c.createLinearGradient(x,0,x?x-70:70,0);g.addColorStop(0,'#31190068');g.addColorStop(1,'#31190000');c.fillStyle=g;c.fillRect(0,0,w,h);
      }
      c.translate(0,h-1024);
      c.fillStyle='#242527';c.fillRect(277,850,225,171);
      c.fillStyle='#736b5f';c.fillRect(281,854,217,163);
      for(let k=0;k<51;k++){c.fillStyle=k%3?'#3f392e':'#26231e';c.fillRect(284,858+3*k,211,2);}
      c.textAlign='center';c.fillStyle='#eadcc0c0';c.font='bold 21px Arial';c.fillText('WELCOME',389,948);
      for(let n=0;n<7;n++){
        const direction=[-1,1,1,-1,0,1][i],heel=(n+i)%2?-1:1;
        c.save();c.translate(385+heel*14+direction*n*n*1.62,970-(46+i%3*4)*n);
        c.rotate(.133*heel+direction*.054*n+.12*rand());
        c.scale(.86+(i%3)*.09,.94+(i%2)*.13);
        c.fillStyle='rgba(13,19,21,'+(.35-n*.04)+')';
        c.beginPath();c.ellipse(0,0,8,13,0,0,Math.PI*2);c.ellipse(0,20,6.5,6,0,0,Math.PI*2);c.clip();
        for(let j=-14;j<26;j+=3.4)c.fillRect(-9,j,18,2.7);
        c.restore();
      }
    });
    floor.userData.shopFinish=[0,0,i===2?32:i===5?66:146,0];
    face(0,.112,8.953,6.14,17.994,floor,'top');
    const wall=print(1024,512,(c,w,h)=>{
      c.fillStyle=['#be9968','#dec294','#b3a990','#adc7c5','#e3d3b4','#b7a78c'][i];c.fillRect(0,0,w,h);
      c.fillStyle=palette[2];c.fillRect(0,35,w,26);c.fillRect(0,68,w,4);
      for(let k=0;k<16000;k++){c.fillStyle=k%2?'#fcf5e017':'#3a290e15';c.fillRect(rand()*w,rand()*h,rand()*3,rand()*3);}
      c.fillStyle=['#5d321e','#85583f','#4a4141','#ece6d8','#bea47a','#81705c'][i];c.fillRect(0,347,w,165);
      for(let x=0;x<w;x+=32) { c.fillStyle='#35290f49';c.fillRect(x,347,1.8,165);if(i<3)for(let k=0;k<6;k++){c.fillStyle='#c8874216';c.fillRect(x+rand()*30,347,rand()*4,rand()*160);}}
      if (i===3)for(let y=347;y<h;y+=32)c.fillRect(0,y,w,1.8);
      c.fillStyle='#281f18';c.fillRect(0,341,w,7);c.fillRect(0,490,w,22);
    });
    wall.userData.shopFinish=[0,0,29,0];
    face(0,1.49,17.941,6.14,2.77,wall);
    // Overlap the return behind the back wall. A six millimetre gap
    // was enough for the white sky to shine through behind the cutter.
    for(const s of [-1,1]){
      for(let j=0;j<3;j++)face(s*3.066,1.49,2.975+5.99*j,5.991,2.77,wall,s===1?'left':'right');
      box(s*3.057,1.486,17.933,.022,2.735,.024,i<3?m.timber:m.metal);
    }
    // Rubber cove base, cap rail and the narrow L-trim that takes the
    // weight of the suspended ceiling along the perimeter.
    for(const [y,t,d,moulding] of [[.167,.112,.019,m.dark],[1.015,.031,.015,i<3?m.timber:m.metal],
      [2.844,.048,.021,m.metal],[2.822,.009,.044,m.plaster]]) {
      box(0,y,17.941-d*.5,6.13,t,d,moulding);
      if(i>=3||y>2.8)for(const s of [-1,1])for(let j=0;j<3;j++)box(s*(3.066-d*.5),y,2.99+5.976*j,d,t,5.976,moulding);
    }
    const ceiling=print(1024,1024,(c,w,h)=>{
      c.fillStyle='#b0ab98';c.fillRect(0,0,w,h);
      for(let x=0;x<10;x++)for(let z=0;z<10;z++){
        const a=x*w/10,b=z*h/10;
        c.fillStyle='#514f42';c.fillRect(a+1,b+1,w/10-2,h/10-2);
        c.fillStyle=['#dad7c9','#c9c4b4','#dedaca'][Math.floor(rand()*3)];c.fillRect(a+1.8,b+2.3,w/10-3.7,h/10-3.9);
        if(rand()<.08){
          const g=c.createRadialGradient(a+12,b+8,1,a+12,b+8,48);
          g.addColorStop(0,'#81440c25');g.addColorStop(.69,'#a2601a20');g.addColorStop(.75,'#91471240');g.addColorStop(.91,'#78340a00');
          c.fillStyle=g;c.fillRect(a+2,b+2,77,78);
        }
      }
      for(let k=0;k<31600;k++){c.fillStyle=k%5?'#322a2538':'#fffdeb71';c.fillRect(rand()*w,rand()*h,.72+rand()*2,.9);}
    });
    ceiling.userData.shopFinish=[0,0,7,0];
    for(let j=0;j<3;j++)face(0,2.866,2.982+5.99*j,6.14,5.99,ceiling,'bottom');
    for(const s of [-1,1])for(const z of [2.67,8.67,14.67]){
      const x=2.44*s;
      box(x,2.85,z,.589,.027,.573,m.cloth);
      box(x,2.831,z,.532,.015,.523,m.dark);
      for(let j=-6;j<=6;j++)box(x,2.814,z+j*.039,.508,.019,.023,m.alloy0);
      box(x,2.805,z,.012,.009,.517,m.metal);
    }
    const lens=print(512,192,(c,w,h)=>{
      c.fillStyle=i===3?'#929997':'#aa9678';c.fillRect(0,0,w,h);
      for(let j=0;j<3;j++){
        const g=c.createLinearGradient(0,64*j,0,64*(1+j));
        for(const [k,v] of [[0,'#fffcef08'],[.24,'#fffee7a6'],[.46,'#fffefa'],[.61,'#fdfff3f1'],[.95,'#fffaf626'],[1,'#fffcef08']])g.addColorStop(k,v);
        c.fillStyle=g;c.fillRect(0,64*j,w,64);
      }
      const g=c.createLinearGradient(0,0,w,0);
      for(const [k,v] of [[0,'#371f0dce'],[.063,'#584d2e23'],[.22,'#22190f00'],[.8,'#22190f00'],[.94,'#9b651425'],[1,'#2b2418b3']])g.addColorStop(k,v);
      c.fillStyle=g;c.fillRect(0,0,w,h);
      for(let y=0;y<h;y+=5)for(let x=0;x<w;x+=5){
        c.fillStyle='#574d3b27';c.fillRect(x,y,3,1.2);c.fillRect(x,y,1,3);
        c.fillStyle='#fffdf49d';c.fillRect(x+2,y+2,2,2);
      }
      for(let n=0;n<50;n++){c.fillStyle='#3b250e7a';c.fillRect(rand()*w,h-rand()**3*h,rand()*3,rand()*2);}
    },[0,0,11,233]);
    for(const x of [-1.47,1.47])for(const z of [.96,2.96,4.96,6.96,8.96,10.96,12.96,14.96,16.96]) {
      box(x,2.834,z,1.22,.056,.485,m.alloy0);
      box(x,2.796,z,1.193,.022,.46,m.metal);
      box(x,2.773,z,1.161,.028,.434,'#fffdf2');
      face(x,2.758,z,1.157,.432,lens,'bottom');
      for(const s of [-1,1]){
        box(x,2.764,z+s*.216,1.197,.042,.018,m.cloth);
        box(x+s*.584,2.764,z,.029,.045,.449,m.plaster);
        for(const t of [-1,1])box(x+s*.584,2.739,z+t*.127,.008,.006,.009,m.metal);
      }
    }
    if(i!==3)receiving({i,face,box,print,materials:m,light},rand);
    const exit=print(256,96,(c,w,h)=>{c.fillStyle='#144e35';c.fillRect(0,0,w,h);c.fillStyle='#edffe5';c.font='bold 79px Arial';c.textAlign='center';c.fillText('EXIT',128,78);});
    exit.userData.shopFinish=[0,0,58,169];
    box(OFFSET,2.417,.104,.573,.244,.147,m.dark);
    face(OFFSET,2.417,.182,.539,.212,exit,'back');
  }
  window.GosterTenants=Object.freeze({build,centre,free,here,names,hours,depth:DEPTH});
})();
