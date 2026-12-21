/* Cedar River, Washington. Game time advances only while the store is open. */
(() => {
  'use strict';
  const clamp = v => Math.max(0, Math.min(1, v));
  function ease(a, b, v) { const t = clamp((v - a) / (b - a)); return t*t*(3-2*t); }
  const hours = v => ((v % 24) + 24) % 24;
  const phoneHours=h=>hours(h)>=22||hours(h)<6;
  function weather(h) {
    const day = ease(5, 8.5, h) * (1 - ease(16.6, 20.4, h));
    const rim = Math.max(0, 1 - Math.min(Math.abs(h-6.5), Math.abs(h-18.6))/2.2);
    // Smooth cyclic weather fronts. The road drains more slowly than
    // rain stops. Seeking time, returning and reloading give the same sky.
    const front=t=>{
      t=hours(t);
      const base=Math.max(ease(14.3,18.1,t),1-ease(6.5,10.7,t));
      const squall=Math.sin((t-17.74)*Math.PI*8/12);
      const lull=ease(19.7,21.13,t)*(1-ease(21.13,22.65,t));
      return .085+.91*base*(.85+.15*squall)*(1-.81*lull);
    };
    const wet=front(h);
    const water=Math.max(wet,.74*front(h-.43),.46*front(h-1.21));
    return { day, rim: rim*rim, wet,water, open: h >= 7 && h < 21.5 };
  }
  // Distance along the straight becomes distance along a quarter circle.
  // The centreline, curbs, shoulder plants and vehicle all use this survey.
  const road = { start:57.5, radius:13.35, middle:17.5,
    at(s,lane=0) {
      const r=this.radius-lane, a=clamp((s-this.start)/(Math.PI*.5*r))*Math.PI*.5;
      const beyond=Math.max(0,s-this.start-r*Math.PI*.5);
      return {x:Math.min(s,this.start)+r*Math.sin(a),
        z:this.middle+this.radius-r*Math.cos(a)+beyond,a};
    },
    offset(x,z) {
      return x<this.start?z-this.middle:this.radius-Math.hypot(x-this.start,Math.min(0,z-this.middle-this.radius));
    }
  };
  // Times are seconds of travel. Steering is tangent to the path. A departing
  // wagon backs into the lane before pulling forward towards the highway.
  function journey(t) {
    const stop = 14, reverse = 45;
    if (t < 0 || t >= 64) return null;
    const backing = t >= reverse;
    const out = t > 50;
    const bend = t > 7;
    let x, z, yaw, steer=0;
    if (t < 9.52 || out) {
      const left=9.52-t, a=Math.max(0,t-50.8);
      const approach=1+10.35*left-(10.35-2.93)*(left<3.32?left-left*left/6.64:1.66);
      // Ease off before the second bend, then regain cruising speed.
      // The timing adjustment and its first two derivatives vanish at
      // each end, preserving the parking sequence and highway timing.
      const phase=2*Math.PI*clamp((a-1.8)/7.8);
      const depart=-3.84+9.19*(a<6.25?a*a/12.5:a-3.125)+.95*Math.sin(phase)*(1-Math.cos(phase));
      const s=out?depart:approach;
      // The two quintic Hermite spans approach a common tangent between
      // the deck and the planter at (16.7,18.14). Match slope (-.29)
      // and second derivative (-.01/m) there, with both zero at the
      // straight ends. This keeps the full-body clearance above 35 cm.
      const lane=out?1.61:-1.61;
      const start=s<16.7?1:35, from=s<16.7?.71:lane;
      const span=16.7-start, u=clamp((s-start)/span);
      const delta=.64-from, v=-.29*span, w=-.01*span*span/2;
      const A=10*delta-4*v+w, B=-15*delta+7*v-2*w, C=6*delta-3*v+w;
      const offset=from+u**3*(A+u*(B+u*C));
      const slope=u*u*(3*A+u*(4*B+5*u*C))/span;
      const curvature=u*(6*A+u*(12*B+20*u*C))/(span*span);
      const path=road.at(s,offset);
      x=path.x; z=path.z;
      yaw=(out?0:Math.PI)-path.a-Math.atan(slope);
      const arcEnd=road.start+(road.radius-lane)*Math.PI*.5;
      steer=Math.atan((out?-1:1)*2.617*curvature/Math.pow(1+slope*slope,1.5))+
        (out?-1:1)*Math.atan(2.69/(road.radius-lane))*ease(road.start-1,road.start+1,s)*(1-ease(arcEnd-1,arcEnd+1,s));
    } else {
      const b = backing ? 1-ease(45,50,t) : clamp((t-9.52)/4.48);
      const v = (backing ? b : 1-(1-b)*(1-b)) * (Math.PI*.5*2.42 + 2.74);
      const angle = Math.min(Math.PI/2,v/2.42);
      x = backing ? -3.84 + 2.42*Math.sin(angle) : 1 - 2.42*Math.sin(angle);
      z = 15.79 + 2.42*Math.cos(angle) - Math.max(0,v-Math.PI*.5*2.42);
      yaw = backing ? angle : Math.PI-angle;
    }
    // Take up steering play before the tight arcs. Unwind while rolling
    // straight so the hand-over-hand action has time to complete.
    if(t>9.02&&t<12.36)steer=-.55*ease(9.02,9.96,t)*(1-ease(10.81,11.78,t));
    if(t>47.31&&t<=50)steer=.55*ease(47.31,48.21,t)*(1-ease(49.05,50,t));
    return {x,z,yaw,steer,braking:false, reverse:backing && !out, parked:t>=stop && !backing, turn:bend && t<14};
  }
  // The same hinge drives the inner pull, exterior latch and reflected leaf.
  function doorPose(t){
    return -.817*ease(-.12,.56,t)*(1-ease(1.36,2.06,t));
  }

  // Predict in path time, since both steering and wheel travel are keyed to
  // that clock. Check each swept slice including the reverse manoeuvre.
  function approachRate(t,rate,dt,obstacle) {
    let target=1;
    if(t<14 || t>=44.8&&t<64){
      for(let i=1;i<=32;i++){
        const ahead=i*.04,p=journey(t+ahead);
        if(!p)break;
        if(!obstacle(p,ahead))continue;
        // Reserve the final 0.12 s of path time as a stand-off. The
        // square-root approach keeps deceleration nearly constant.
        target=Math.sqrt(Math.max(0,(ahead-.12)/1.16));
        break;
      }
    }
    return Math.max(0,rate+Math.max(-dt*.95,Math.min(dt*.54,target-rate)));
  }
  function rearTravel(a,b){
    const dx=b.x-a.x-1.18324*(Math.cos(b.yaw)-Math.cos(a.yaw));
    const dz=b.z-a.z+1.18324*(Math.sin(b.yaw)-Math.sin(a.yaw));
    const length=Math.hypot(dx,dz);
    return length<2?(b.reverse?-length:length):0;
  }
  function powertrain(t,speed){
    const blip=ease(7.02,7.21,t)*(1-ease(7.28,7.79,t));
    const ratio=.118+.065*ease(7.07,7.31,t);
    return {rpm:.84+speed*ratio+.48*blip,load:1+.21*blip-.12*ease(7.33,8.19,t)};
  }
  function instruments(t){
    const a=Math.max(0,t-.035),b=Math.min(63.999,t+.035);
    const p=journey(a),q=journey(b);
    return Math.hypot(p.x-q.x,p.z-q.z)/(b-a);
  }
  const stops = [
    ['bench','Wait for a different hour',-4.1,.67,8.7,.98],
    ['press','Read the late edition',-6.17,.86,9.22,.86],
    ['phone','Pick up the payphone',-3.3,1.5,27.07,.6],
    ['soda','Put a dollar in',5.32,1.22,26.68,.78],
    ['gum','Turn the handle',2.18,1,26.95,.55],
    ['cafeNote','Read the shift note',17.451,1.495,14.08,.24],
    ['steam','Pull a shot',17.172,1.27,12.721,.36],
    ['pump','Check the last fill',27.25,1.16,5.8,.57],
    ['pump4','Read the gauge',27.25,1.16,7.8,.57],
    ['roadSlip','Read the fuel receipt',window.GosterMarket?.receipt??33.37,1.03,1.02,.42],
    ['freezer','Check the cooler',window.GosterMarket?.cooler??41.81,1.26,3.5,.88],
    ['espresso','Ring the service bell',15.307,1.225,13.221,.78],
    ['car','Check the radio',1.42,1.0,12.95,1.42],
    ['record','Listen at Tower Records',6.15,1.7,27.35,1.65],
    ['laundry','Inspect dryer three',-.15,1.42,27.3,1.55],
    ['photo','Check the photo envelopes',-6.45,1.5,27.29,1.52],
    ['register','Look up the rental',5.39,1.57,4.27,.38],
    ['dial','Check the wall clock',7.12,2.91,3.98,.37],
    ['tapes','Read the returned cases',6.22,1.35,4.36,.32],
    ['taxi','Check the meter',8.72,1,22.94,1.35],
    ['wagon','Look through the back window',-4.12,1,13.15,1.43],
    ['pickup','Check the truck bed',-9.6,.96,13.14,1.28],
    ['coupe','Read the service tag',6.9,1,13.05,1.28],
    ['hardware','Read the key board',-11.96,1.52,27.28,1.65],
    ['pizza','Check tonight’s orders',17.98,1.48,27.27,1.7],
    ['taco','Look in the window',12.92,1.51,27.27,1.63],
    ['tower','Check the plaza directory',-11.4,2.52,18.6,1.87],
    ['bridge','Read the detour',17.967,1.58,15.498,.69],
    ['wash','Check the coin return',15.93,1.36,-18.22,.46],
    ['loading','Look at the manifest',-4.22,1.51,45.59,.37],
    ['rider','Say hello',0,0,0,.42],
    ['clipping','Read the folded page',-5.43,1.122,9.229,.145],
    ['mill','Talk to Annie',0,0,0,.38],
    ['dj','Talk to Jules',0,0,0,.38],
    ['runner','Talk to Sam',0,0,0,.38],
  ];
  const prompts = { slot:'Check the return slot', ...Object.fromEntries(stops.map(([id,label])=>[id,label])),takeCan:'Take the cold drink',projector:'Knock on the projector case' };
  // Intersect both real cabinet faces, including the instruction plaques
  // and lower lips. Aiming from behind cannot select a slot through wood.
  function returnFace({origin:o,direction:v},reach){
    if(Math.abs(o.x)>7.95||o.z>=8.3||o.z<=-7.97)return '';
    const limit=Math.min(2.6,reach);
    if(o.z>4.87&&v.z<-.03){
      const t=(4.87-o.z)/v.z,h=o.y+t*v.y,x=Math.abs(o.x+t*v.x-3.55);
      if(t<=limit&&h>.612&&h<1.016&&x<(h>.855?.422:.295))return 'front';
    }
    if(o.x<2.935&&v.x>.03){
      const t=(2.935-o.x)/v.x,h=o.y+t*v.y,z=Math.abs(o.z+t*v.z-4.39);
      if(t<=limit&&h>.548&&h<.96&&z<(h>.79?.388:.295))return 'side';
    }
    return '';
  }
  // Physical boundaries in metres. Keep the open path through both rows.
  const barriers = [
    [5.5,8.25,10.2,15.6],[-11,-8.24,10.4,16.1],[9.9,11.9,10.02,15.55],
    // Parallel parking opposite the nose-in row leaves a continuous through lane.
    [-8.92,-3.69,21.79,24.11],[6.09,11.34,21.72,24.15],[12.56,17.88,21.71,24.09],
    [23.26,28.42,26.76,29.16],[-8.72,-7.64,9.93,11.07],[-15.02,-14.01,11.98,13.02],
    [-14.39,-12.41,9.87,15.35],[-14.39,-12.41,18.46,23.97],[19.41,21.39,18.46,23.97],
    [9.73,14.96,.13,2.64],[9.78,14.99,-5.32,-2.88],[7.74,8.99,-3.79,-.72],
    [21.91,22.96,30.65,32.06],[-16.87,-15.83,35.03,36.29],
    [2.12,3.49,45.28,46.48],[11.17,12.63,45.28,46.27],[-12.5,-10.39,45.28,46.34],
    [1.3,3.94,-9.43,-7.88],[-8.92,-7.82,-5.92,-4.21],
    [5.61,6.46,9.22,10.12],
    [10.69,11.8,7.75,8.77],[17,19.28,7.6,9.75],[17.32,18.64,14.94,15.92],
    [-8.67,-6.98,26.02,27.5],[7.5,9.24,26.02,27.5],[4.6,6.05,26.03,27.5],[1.36,2.85,26.35,27.5],
    [-3.85,-2.8,26.5,27.5],[16.03,17.85,25.52,27.5],[-15.91,-12.72,25.89,27.5],[-11.26,-10.01,26.12,27.5],[10.12,11.43,26.08,27.5],
  ];
  function crossing(x,z){
    const north=z>20, edge=north?24.65:9.96;
    const run=(z-edge)*(north?1:-1),depth=north?1.33:.92;
    const left=north?3.48:3.19;
    if(x<left||x>5.65||run<0||run>depth+.00001)return null;
    const flare=x<3.64?(3.64-x)/(3.64-left):x>5.22?(x-5.22)/.43:0;
    return -.101+(north?.205:.097)*(flare+(1-flare)*run/depth);
  }
  const signCos=Math.cos(2.62),signSin=Math.sin(2.62);
  function bounds(x,z) {
    // Public paths wrap around both buildings. Keep the player inside
    // surfaced land or the road, with a margin at corners for the camera.
    const road=x>=35.12 && x<54.5 && z>14.43 && z<20.57;
    const lot=x> -16.37&&x<35.18&&z> -17.98&&z<32;
    const lane=z>24 && z<49.16 && x> -19.64 && x<27.05;
    const east=x>30&&x<45.43&&z> -3.9&&z<10.86;
    const wash=x>11.02 && x<24.98 && z> -23.90 && z< -15.57;
    if(!lot&&!road&&!lane&&!east&&!wash)return false;
    if(x> -8.21&&x<8.21&&z> -8.24&&z<=8.38)return false;
    if(x> -16.25&&x<22.25&&z>=27.1&&z<45.69)return false;
    if(z< -16.04 && x>10.01 && x<25.99){
      if(!wash)return false;
      // Match the four columns, then allow for the projecting pay stations,
      // holsters and coiled hoses on the side walls of each 5 m bay.
      const u=x-(13+5*Math.round((x-13)/5));
      if(Math.abs(u)>1.98)return false;
      if(u< -1.72&&z< -17.64&&z> -19.04)return false;
      if(u>1.62&&z< -17.98&&z> -19.82)return false;
      if(u>.48&&u<1.89&&z< -23.51)return false;
    }
    if(x>31.33&&x<42.78&&z> -1.71&&z<8.72)return false;
    // The market's open electrical door sticks out across the service path.
    if(x>=42.78&&x<43.30&&z>.84&&z<1.93)return false;
    // Use the directory frame itself: the two 86 cm square feet project
    // beyond the narrower overhead sign. Keep shoulder room to the posts.
    const dx=x+11.4,dz=z-18.6;
    if(Math.abs(dx)<2.2&&Math.abs(dz)<2){
      const along=Math.abs(dx*signCos-dz*signSin),across=Math.abs(dx*signSin+dz*signCos);
      if(along<1.86&&across<.5)return false;
      if(Math.hypot(Math.max(0,Math.abs(along-1.3)-.43),Math.max(0,across-.43))<.24)return false;
    }
    if(z>45.7&&z<46.74&&[-9,7,23].some(p=>Math.abs(p-x)<.69))return false;
    // Only the core is off limits when there is no detailed kiosk. The
    // service counter and doorway have their own local clearance.
    if (Math.abs(x-16.5)<1.31&&Math.abs(z-13.2)<1.73) return false;
    // Timber posts on the north arcade stand on projecting stone feet.
    const bay=Math.round((x+15.9)/6.3);
    if (bay>=0&&bay<=6&&z>24.62 && z<25.76 && Math.abs(x-(-15.9+bay*6.3))<.57) return false;
    return !barriers.some(([a,b,c,d])=> x>a && x<b && z>c && z<d);
  }

  function create({ THREE:T, scene, own, texture, light, air, warm, halo, spill, sun, duskLight, showers, traffic, finishes, shiny, real, clock, shapes, cars, pool, consequence, vending, washCycle, flow, ground }) {
    const amber = warm.color.clone(), cold = new T.Color('#24344b'), blue = new T.Color('#abbcc9'), peach = new T.Color('#e1a682');
    const skyBlue = new T.Color(.079,.114,.196), skylight = new T.Color(1.54,1.66,1.68);
    // Keep the local cloud panorama. Scatter evening light through the low
    // clouds and move the disc along the horizon without rotating the forest.
    air.onBeforeCompile = shader => {
      Object.assign(shader.uniforms,{sun,duskLight,skyTime:time,skyWet:showers,skyMist:{value:scene.fog.color}});
      shader.vertexShader = 'varying vec3 riverSky;\n' + shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nriverSky = (modelMatrix * vec4(position,1.)).xyz;');
      shader.fragmentShader = 'varying vec3 riverSky; uniform float sun,duskLight,skyTime,skyWet; uniform vec3 skyMist;\n' + shader.fragmentShader.replace('#include <map_fragment>',`
        #include <map_fragment>
        vec3 d = normalize(riverSky - cameraPosition);
        float a = (skyTime - 6.) * .261799;
        vec3 disk = normalize(vec3(cos(a),.12 + sin(a)*.61,.42));
        float arc = max(0., dot(disk,d));
        float mist = exp(-abs(d.y - .07) * 10.);
        float cirrus = smoothstep(.027,.33,d.y);
        // An azimuth map has no meaningful longitude at the zenith.
        // Sample a planar cloud field across the crown with one continuous UV.
        vec2 sheet=(riverSky.xz-vec2(9.,7.))*vec2(.00192,.0051)+vec2(.36,.76);
        float cap=smoothstep(45.,68.,abs(riverSky.y));
        vec3 high=texture2D(map,sheet+.039*vec2(cos(a),sin(a))).rgb*diffuse;
        vec3 cloud = mix(diffuseColor.rgb,high,cap);
        cloud=mix(cloud,skyMist,(.17+.39*skyWet)*(1.-smoothstep(.0,.27,abs(d.y))));
        cloud*=1.-.14*skyWet;
        diffuseColor.rgb = cloud + vec3(.5,.182,.045) * duskLight * (mist*.52+pow(arc,9.)*2.1)
          + vec3(.97,.78,.54) * (sun + duskLight) * pow(arc,380.) * smoothstep(.04,.15,d.y)
          + vec3(.13,.28,.41) * sun * cirrus * max(.05,cloud.b);
      `);
    };
    const time = {value:18.35};
    air.customProgramCacheKey = ()=>'river-clouds-v2';
    let seconds = 0, last = null, hold = null, hour = 18.35, prevLight = -10, offset = 0, nextBird = 10, passing = -1;
    const label = () => {
      const h = Math.floor(hour), mins = Math.floor(hour*60)%60;
      return (h%12||12)+':'+String(mins).padStart(2,'0')+(h<12?' AM':' PM')+' · '+(showers.value>.68?'Rain':showers.value>.3?'Drizzle':'Overcast');
    };
    const wheel = [6.5,12,18.35,23.5];
    function wait(still) {
      const to = wheel.find(h=>h > hour+.6) ?? wheel[0];
      offset += hours(to-hour);
      hour = to;
      hold = still ? to : null;
      prevLight = -10;
    }
    const road = new T.Group();
    scene.add(road);
    cars.push(road);
    const carBody = new T.Group();
    road.add(carBody);
    const mesh = (shape,material,parent,x,y,z)=>{
      const part = new T.Mesh(shape,material);
      part.position.set(x,y,z);
      parent.add(part);
      return part;
    };
    const cube = own(new T.BoxGeometry(1,1,1));
    const black = own(new T.MeshStandardMaterial({color:'#15191a',roughness:.77}));
    const rear = own(new T.MeshBasicMaterial({color:'#bd241b'}));
    const front = own(new T.MeshBasicMaterial({color:'#ffefd2'}));
    const blink = own(new T.MeshBasicMaterial({color:'#ff9f38'}));

    const fixture = (x,y,z,w,h,l,material,parent=road)=>{
      const p=mesh(cube,material,parent,x,y,z);
      p.scale.set(w,h,l);
      return p;
    };
    const shade = own(new T.MeshBasicMaterial({map:texture(128,64,(ctx,w,h)=>{
      ctx.save();ctx.scale(w,h);
      const g=ctx.createRadialGradient(.5,.5,.012,.5,.5,.486);
      g.addColorStop(0,'#000c');g.addColorStop(.48,'#02050b6a');g.addColorStop(.83,'#02050b19');g.addColorStop(1,'#0000');
      ctx.fillStyle=g;ctx.fillRect(0,0,1,1);ctx.restore();
    }),transparent:true,depthWrite:false}));
    const plane=own(new T.PlaneGeometry(1,1));
    const under=mesh(plane,shade,road,0,.007,0);
    under.rotation.x=-Math.PI/2;under.scale.set(6.5,2.85,1);under.renderOrder=2;
    const wheelRubber=own(new T.CylinderGeometry(.31,.31,.19,16));
    if (!real) {
      const paint = own(new T.MeshStandardMaterial({color:'#274a4d',roughness:.3,metalness:.4}));
      for (const geometry of shapes.wagon) mesh(geometry,paint,carBody,0,0,0);
      fixture(0,1.07,0,2.65,.48,1.63,black,carBody);
      for(const x of [-1.42,1.42]) for(const z of [-.84,.84]) mesh(wheelRubber,black,carBody,x,.31,z).rotation.x=Math.PI/2;
    }
    let loaded = !real, reflection, axles, seatedProxy, travel=0;
    const signal={value:0},backingLamp={value:0};
    function fitLens(mesh,tail){
      // Animate only the outboard turn section and inner clear insert.
      // Clone this material so the parked Volvos stay independent.
      const m=mesh.material=own(mesh.material.clone());
      m.emissiveMap=m.map;m.emissive=tail?rear.color:front.color;
      m.customProgramCacheKey=()=>tail?'240-tail-mask':'240-head-mask';
      m.onBeforeCompile=shader=>{
        Object.assign(shader.uniforms,{signal,backingLamp});
        shader.vertexShader='varying vec3 lensPosition;\n'+shader.vertexShader.replace('#include <begin_vertex>',
          '#include <begin_vertex>\nlensPosition=position;');
        shader.fragmentShader='varying vec3 lensPosition; uniform float signal,backingLamp;\n'+shader.fragmentShader.replace(
          '#include <emissivemap_fragment>',`
          #include <emissivemap_fragment>
          float edge=abs(lensPosition.z);
          float indicator=smoothstep(${tail?'.667,.685':'.656,.672'},edge)*step(lensPosition.z,0.);
          totalEmissiveRadiance=mix(totalEmissiveRadiance,vec3(.024,.009,.002)+signal*vec3(4.3,1.16,.017),indicator);
          ${tail?`
          // Only the clear squares in the original lens atlas light up.
          float white=min(diffuseColor.g,diffuseColor.b)/max(.002,diffuseColor.r);
          float clearPanel=smoothstep(.35,.72,white)*smoothstep(.009,.079,diffuseColor.g)
            *smoothstep(.472,.5,edge)*(1.-smoothstep(.657,.673,edge));
          totalEmissiveRadiance=mix(totalEmissiveRadiance,vec3(.019)+backingLamp*vec3(2.1,1.93,1.73),clearPanel);` : ''}
        `);
      };
    }
    function vehicle(model,length) {
      if (model) {
        axles=window.GosterAxles?.fit({THREE:T,model,own});
        seatedProxy=model.getObjectByName('Driver at wheel');
        carBody.add(model);
      }
      // The PC model already has shaped lamp lenses and fluted reflectors.
      // Use the original maps, including the light transmitted through them.
      if (model) model.traverse(part=>{
        if (!part.isMesh) return;
        const m=part.material;
        if (/^headlights_texture/.test(m.name))fitLens(part,false);
        if (/^tail_lights/.test(m.name))fitLens(part,true);
      });
      else for(const side of [-1,1]) {
        fixture(length/2-.07,.62,.59*side,.094,.12,.31,front);
        fixture(-length/2+.05,.72,.65*side,.083,.2,.22,rear);
        fixture(length/2-.08,.6,.78*side,.092,.1,.075,blink);
      }
      if (!light) {
        reflection=road.clone();
        axles?.mirror?.(reflection);
        reflection.scale.y=-1;
        cars.push(reflection);
        scene.add(reflection);
      }
      loaded=true;
    }
    if (!real) vehicle(null,4.6);


    const intensity = new Map(), paintSky = new T.Color(), back = new T.Color(), skyRim = new T.Color('#d59976');
    function expose(pos,daylight) {
      const {day,rim,wet,water} = weather(hour);
      sun.value = day;
      duskLight.value = rim;
      showers.value = wet;
      if(showers.retained)showers.retained.value=water;
      time.value = hour;
      const blend = Math.max(ease(7.6,11.8,pos.z),ease(7.79,10.7,Math.abs(pos.x)));
      if (daylight) {
        // Use the same arc as the solar disc. Fade to the ceiling bounce
        // inside, and keep the moon above the tree line after sunset.
        const phase = (hour-6)*Math.PI/12;
        const east = Math.cos(phase), high = .12 + Math.sin(phase)*.61;
        const x = day*east-.37*(1-day), y = day*Math.max(.125,high)+.65*(1-day);
        daylight.position.set(-2+blend*(10*x+2),3+blend*(10*y-3),10-blend*5.8);
        daylight.intensity = .5 + blend*(day*1.095*(1-.22*wet)-.328);
        daylight.color.set('#ffc9a0').lerp(paintSky.set('#d5ebff'),blend * (1-rim*.8));
      }
      // Blur distant hills into the air, keeping the store clear through the glass.
      scene.fog.color.copy(cold).lerp(blue,day).lerp(peach,rim*.34);
      scene.fog.density = .011 + .010*wet + .005*rim;
      air.color.copy(skyBlue).lerp(skylight,day).lerp(skyRim,rim*.32);
      warm.color.copy(amber).multiplyScalar(1.18-day*.84);
      halo.opacity = .8*(1-day);
      pool.opacity = .89*(1-day*.93);
      spill.opacity = .84*(1-day*.86);
      back.setRGB(.56+day*2.1+rim*.32,.69+day*2.34+rim*.09,.91+day*2.27);
      for (const [mat,original] of finishes) mat.color.copy(original).multiply(back);
      for (const mat of shiny) {
        if (!intensity.has(mat)) intensity.set(mat,mat.envMapIntensity);
        if(mat.userData?.parking)mat.emissiveIntensity=.038+.5*(1-day);
        mat.envMapIntensity = intensity.get(mat)*(.49+day*.98+rim*.27);
      }
    }

    // A moving car yields to the customer. Use the same oriented rectangle
    // in both directions so they can always step away from a stopped car.
    const overlaps = (p,x,z,margin=0) => {
      if (!p) return false;
      const a = x-p.x, b = z-p.z, c = Math.cos(p.yaw), s = Math.sin(p.yaw);
      return Math.abs(c*a-s*b)<2.61+margin && Math.abs(s*a+c*b)<1.17+margin;
    };
    let rate=1, yielding=false, brakeCue=false, lastX, lastZ, driverPace=1;
    let route = 0, car = null, delay = 0, nextNoise = 0;
    const doorSpace=(t,x,z)=>{
      if (!real || t<14.45 || t>44.15 || t>17.06 && t<41.54) return false;
      const dx=-2.247-x,dz=z-12.251;
      return dx>-.12 && dz>-.16 && Math.hypot(dx,dz)<1.19;
    };
    // Reserve the sweep and both boot prints before either transfer.
    const transfer=t=>t>=14.06&&t<=17.39||t>=41.13&&t<=43.92;
    const landing=(x,z)=>doorSpace(15,x,z)||Math.hypot(x+2.709,z-13.303)<.691;
    const blocked = (x,z)=>washCycle?.blocked(x,z) || overlaps(car,x,z) || (transfer(route)&&landing(x,z)) ||
      (rider && Math.hypot(rider[0]-x,rider[2]-z)<.39);
    road.visible=false;
    let filmTime=null, interior=false;
    function filming(t,inside) {
      if (t===null && filmTime!==null) {route=filmTime>=14?14:65;delay=route===14?0:weather(hour).open?13:95;}
      filmTime=t;interior=inside;
    }
    let dive=0,diveRate=0;
    function drive(dt,pos,sound) {
      const previousRoute=route;
      const obstructed=(p,ahead)=>p&&towns.some(n=>{
        if(n.next>=0)return false;
        const stride=n.speed*Math.min(.7,ahead);
        return overlaps(p,n.x+Math.sin(n.heading)*stride,n.z+Math.cos(n.heading)*stride,.19)||
          overlaps(p,n.x,n.z,.12);
      });
      // Ignore camera cuts. Sweep each actual walking velocity across the
      // approach, including someone waiting between the two fast lanes.
      const vx=dt&&lastX!==undefined?(pos.x-lastX)/dt:0;
      const vz=dt&&lastZ!==undefined?(pos.z-lastZ)/dt:0;
      const pedestrian=Math.hypot(vx,vz)<6.1;
      lastX=filmTime===null?pos.x:undefined;lastZ=pos.z;
      const occupiedAhead=(p,ahead)=>{
        const horizon=Math.min(1.52,ahead/Math.max(.34,rate));
        return overlaps(p,pos.x,pos.z,.15)||obstructed(p,ahead)||
          (pedestrian&&overlaps(p,pos.x+vx*horizon,pos.z+vz*horizon,.33))||
          (p.x>35&&p.x<57.5&&Math.abs(pos.z-17.5)<1.4&&
            Math.abs(p.x-pos.x)<3.36&&rate>.22);
      };
      const inBay=route>=14&&route<44.8;
      const nextRate=filmTime!==null||!loaded||inBay?1:approachRate(route,rate,dt,occupiedAhead);
      const next=route+(loaded?dt*(inBay?1:(rate+nextRate)*.5):0);
      const held=obstructed(journey(next),dt)||overlaps(journey(next),pos.x,pos.z,.09)||
        (transfer(next)?!transfer(route)&&landing(pos.x,pos.z):meetingDriver(next,pos));
      if (filmTime!==null) route=filmTime;
      else if (!held) {
        route=next;
        // This is one personal errand per story, not a bus route.
        if (route>=64 && !delay) delay=Infinity;
        if (delay && route>=64+delay) { route=0;delay=0; }
      }
      // The path can pause, but the planted leg must finish accepting weight.
      driverPace+=Math.max(-dt*4.1,Math.min(dt*2.7,(filmTime===null&&held?0:1)-driverPace));
      const intent=filmTime===null&&held?0:nextRate;
      const slowing=intent<rate-.0001;
      if(slowing&&!yielding)nextNoise=seconds;
      yielding=slowing||intent<.025;
      if(!yielding)brakeCue=false;
      rate=intent;
      const before = car;
      car = loaded ? journey(route) : null;
      road.visible = Boolean(car) && !interior;
      if (reflection) reflection.visible = road.visible;
      traffic.value.set(100,100,1,0);
      if(!car||interior)sound?.traffic?.();
      if (!car) return;
      const {x,z,yaw,reverse,parked,turn}=car;
      const heldBrake=route>=14&&route<14.86||route>=50&&route<=50.8;
      car.rate=rate;
      car.route=route;
      if(before)travel+=rearTravel(before,car);
      const speed=instruments(route)*rate;
      const acceleration=dt&&before?(speed-(before.speed??speed))/dt:0;
      car.speed=speed;
      const braking=car.braking=heldBrake||(!parked&&(yielding||
        (acceleration<-.36&&before&&Math.abs(route-previousRoute)<.23)));
      const aim=(reverse?-1:1)*Math.max(-.017,Math.min(.012,acceleration*.0032));
      // Damped suspension. Integrate small substeps even at low frame rates.
      let remaining=dt;
      while(remaining>.000001){
        const h=Math.min(remaining,1/90);
        diveRate+=((aim-dive)*218-diveRate*21)*h;
        dive+=h*diveRate;remaining-=h;
      }
      axles?.(travel,car.steer,route,Boolean(cast),dive,car);
      if(!interior)sound?.traffic?.(x,z,speed);
      road.position.set(x,ground,z);
      road.rotation.y=yaw;
      if (reflection) {
        reflection.position.copy(road.position);
        reflection.rotation.y=yaw;
      }
      signal.value=turn&&seconds%.81<.39?1:0;
      backingLamp.value=reverse?1:0;
      const beams=Math.max(1-ease(.21,.49,sun.value),ease(.58,.82,showers.value));
      rear.color.set(braking?'#ff3724':parked?'#541211':'#af1e13').multiplyScalar(braking?3:1);
      front.color.set(parked?'#7c7873':'#ffefd2').multiplyScalar(parked?.15:.57+3.19*beams);
      blink.color.set(signal.value?'#ffc35b':'#824519');
      // Keep the rain mask on the parked roof. Shortening the direction
      // vector tells the pavement shader that both beams are off.
      const beam=parked?.92:.947+.053*beams;
      traffic.value.set(x,z,beam*Math.cos(yaw),-beam*Math.sin(yaw));
      const shutDoor=(previousRoute<17.06 && route>=17.06) || (previousRoute<43.72 && route>=43.72);
      if (dt && (shutDoor || seconds>=nextNoise)) {
        const d = Math.hypot(x-pos.x,z-pos.z);
        if (d<15) {
          const gain = Math.max(0,1-d/15)*(.17+.83*ease(4.5,9.3,pos.z));
          if(!parked&&!interior){
            const squeal=braking&&!brakeCue&&rate>.09;
            const rev=.35+powertrain(route,speed).rpm*.42;
            sound?.street?.(squeal?'brake':'engine',gain*(.49+.51*rate),rev,x,z);
            brakeCue=braking;
          }
          if (shutDoor) sound?.street?.('door',gain,1,x,z);
          nextNoise=seconds+.84;
        }
      }
    }
    function update(now,pos,still,sound,daylight) {
      // The accessibility setting governs presentation, not story deadlines.
      const dt=last===null ? 0 : Math.min(.125, Math.max(0,(now-last)/1000));
      last=now;
      seconds+=dt;
      if (!still || dt>0) hold=null;
      hour=hold??hours(18.35+seconds/75+offset);
      if (Math.abs(prevLight-hour)>.006 || !dt || intensity.size<shiny.length || pos.z<12) {
        expose(pos,daylight);
        prevLight=hour;
      }
      if(flow)flow.value=seconds;
      consequence?.tick?.(seconds,still);
      vending?.update(seconds,still);
      drive(dt,pos,sound);
      people(dt,still,pos,sound);
      // Two matching chimes, then one unbroken dip in the power on this row.
      const elapsed=seconds-lastCall;
      const dip=still ? 0 : ease(1.15,1.75,elapsed)*(1-ease(4,5.85,elapsed));
      // Compute from the current exposure on every frame, even on a slow
      // device where several game frames share one daylight update.
      halo.opacity=.8*(1-sun.value)*(1-dip);
      spill.opacity=.84*(1-sun.value*.86)*(1-dip);
      warm.color.copy(amber).multiplyScalar((1.18-sun.value*.84)*(1-.97*dip));
      const mystery=phoneHours(hour)&&!call;
      if (mystery && !still && pos.z>9 && seconds>=nextRing) {
        nextRing=seconds+37;
        sound?.street?.('ring',Math.max(.14,1-Math.hypot(pos.x+3.3,pos.z-27)/27));
      }
      const ringing=mystery && !still && nextRing-seconds>32;
      const sinceRing=seconds-(nextRing-37);
      answer.color.set(ringing && (sinceRing<.82 || sinceRing>=2.2&&sinceRing<3.02)?'#fff288':'#185739');
      radio.visible=real && (found || seconds<glowUntil);
      if (radio.visible) clue.opacity=still?.84:.76+.18*Math.sin(seconds*4);
      if (dt && seconds>nextBird && pos.z>8.3) {
        nextBird=seconds+34+(seconds%12);
        sound?.street?.(mystery?'horn':'gull',.49);
      }
      if (Math.abs(passing-showers.value)>.025) {
        passing=showers.value;
        sound?.rainfall?.(pos.x,pos.z,passing);
      }
      return label();
    }

    // Pooled parts share one skin per mesh type across the whole street.
    // Shoulders swing against the hips. Each boot stays on its mark until toe-off.
    const sphere = own(new T.SphereGeometry(1,14,10));
    const coat = own(new T.CylinderGeometry(.88,1,1,18,6));
    const dome = own(new T.SphereGeometry(1,10,6,0,Math.PI*2,0,1.51));
    const fabric = own(new T.MeshStandardMaterial({roughness:.78,side:T.DoubleSide}));
    const populations = new Map(), joint = new T.Object3D(), dye = new T.Color();
    for (const geo of [sphere,dome,coat,cube,plane]) {
      const parts = own(new T.InstancedMesh(geo,geo===plane?shade:fabric,geo===sphere?132:64));
      parts.instanceMatrix.setUsage(T.DynamicDrawUsage);
      parts.frustumCulled=false;
      parts.count=0;
      populations.set(geo,parts);
      scene.add(parts);
    }
    let rider = null, cast = null;
    const staff=window.GosterStaff?.create({T,scene,own,texture,plane,shade});
    function dress(group,camera) {
      cast=window.GosterPeople?.create({THREE:T,scene,own,group,light,camera,ground});
    }
    const locals = [
      ['#bc7327','#252c38','#33251e','#b68364','#172732'],
      ['#334742','#343335','#291e19','#956449','#813329'],
      ['#7a3b33','#263342','#463433','#dfad93','#242f37'],
      ['#2c3543','#272632','#241f1d','#a9795a','#c19e6b'],
    ];
    // Local forward is +Z. Sizes on round parts are radii.
    function person(id,x,y,z,heading,dist,speed,rain,scale=1,seated=0,doorTime=-1,browse=0,context={}) {
      const [jacket,denim,hair,skin,cap] = locals[id], s=Math.sin(heading),c=Math.cos(heading);
      const length=window.GosterPeople?.strides?.[id]??1.34;
      const stride = dist / (length*scale), phase = stride*Math.PI*2;
      const breath = .006*Math.sin(seconds*2.73+id), rise = (.016-.016*Math.cos(phase*2))*speed;
      function add(g,col,l,h,f,w,t,d,pitch=0,roll=0) {
        const list=populations.get(g), index=list.count++;
        joint.position.set(x+(l*c+f*s)*scale,y+h*scale,z+(f*c-l*s)*scale);
        joint.scale.set(w*scale,t*scale,d*scale);
        joint.rotation.set(pitch,heading,roll,'YXZ');joint.updateMatrix();
        list.setMatrixAt(index,joint.matrix);
        list.setColorAt(index,dye.set(col));
      }
      function limb(col,l,h1,f1,h2,f2,width) {
        const len=Math.hypot(h2-h1,f2-f1);
        add(sphere,col,l,(h1+h2)/2,(f1+f2)/2,width,len/2+.052,width,Math.atan2(f2-f1,h2-h1));
      }
      if(cast&&context.car&&doorTime<2.59){
        // Independent contact patches from the animated soles. Do not
        // project a dark second shoe through the cabin onto the road.
        context.sole=(px,py,pz,yaw)=>{
          const size=1-ease(.014,.164,py-ground);
          if(size<.01||px> -2.25)return;
          const parts=populations.get(plane),index=parts.count++;
          joint.position.set(px,ground+.009,pz);
          joint.rotation.set(-Math.PI/2,yaw,0,'YXZ');
          joint.scale.set(.213*size,.404*size,1);joint.updateMatrix();
          parts.setMatrixAt(index,joint.matrix);parts.setColorAt(index,dye.set('#fff'));
        };
      }else if(seated<.3){
        add(plane,'#fff',0,.006,0,1.3,.89,1,-Math.PI/2);
        const weight=ease(0,.84,speed);
        for(const sign of [-1,1]){
          const t=(stride+(sign<0?.5:0))%1;
          const flight=clamp((t-.56)/.44);
          const planted=1-.92*weight*Math.pow(Math.sin(Math.PI*flight),2);
          const where=length*(.247-t+ease(0,1,flight))*weight;
          add(plane,'#fff',sign*(.17-.073*weight),.009,.064+where+.033*weight*ease(.39,.56,t),
            .213*planted,.411*planted,1,-Math.PI/2);
        }
      }
      if (cast?.person(id,x,y,z,heading,dist,speed,rain,scale,seconds,seated,doorTime,browse,context)) return;
      for (const side of [-1,1]) {
        const a = (stride+(side===1?.5:0))%1;
        const swing = Math.max(0,Math.sin((a-.5)*2*Math.PI))*speed;
        const reach = (a<.5?length*(.25-a):length*(.5*ease(.5,1,a)-.25))*speed;
        const knee = reach*.48+.175*swing+.065;
        const l = side*.093;
        limb(denim,l,.88+rise,0,.493+swing*.067,knee,.095);
        limb(denim,l,.5+swing*.067,knee,.13+.123*swing,reach,.079);
        add(coat,denim,l,.187+.115*swing,reach,.085,.093,.09,-swing*.2);
        add(sphere,'#221f1d',l,.078+.115*swing,reach+.058,.088,.076,.161,swing*.36);
        add(sphere,'#100f0e',l,.031+.115*swing,reach+.058,.087,.031,.163,swing*.36);
        const carry=rain && side===1, arm=carry?.15:-.14*Math.cos(phase)*speed*side;
        limb(jacket,side*.209,1.364+rise,.046,1.134+rise,arm-.047,.091);
        limb(jacket,side*.225,1.134+rise,arm-.047,carry?1.265:.923+rise,carry?.29:arm*1.55+.076,.075);
        add(sphere,'#272222',side*.225,carry?1.27:.882+rise,carry?.29:arm*1.6+.1,.057,.079,.057);
      }
      const b=rise+breath;
      add(coat,jacket,0,1.09+b,.03,.231,.595,.17,.091);
      add(sphere,jacket,0,1.324+b,.046,.274,.149,.164,.043);
      for (const side of [-1,1]) add(cube,jacket,side*.122,.951+b,.152,.108,.119,.039,.07,side*.08);
      add(cube,'#262a26',0,1.121+b,.193,.012,.553,.014,.079);
      add(sphere,cap,0,1.433+b,.031,.181,.086,.166);
      add(sphere,jacket,0,1.55+b,-.012,.156,.185,.152,.27);
      add(sphere,hair,0,1.59+b,.062,.116,.148,.132);
      add(sphere,skin,0,1.557+b,.112,.101,.126,.1,.1);
      add(sphere,skin,0,1.557+b,.209,.018,.024,.02);
      for (const side of [-1,1]) add(sphere,hair,side*.044,1.585+b,.203,.023,.007,.006);
      add(sphere,hair,0,1.509+b,.202,.023,.004,.007);
      add(sphere,cap,0,1.684+b,.072,.136,.106,.15);
      add(coat,cap,0,1.65+b,.078,.136,.066,.154);
      add(sphere,cap,0,1.637+b,.18,.119,.017,.116,.107);
      if (rain) {
        add(coat,'#322e28',.225,1.628+b,.25,.009,.88,.009,-.112);
        add(dome,cap,.158,1.817+b,.164,.65,.236,.66,.086,.054);
        add(sphere,cap,.158,2.05+b,.19,.021,.028,.021);
      } else {
        add(sphere,'#322820',0,1.205+b,-.14,.154,.225,.113);
        for (const side of [-1,1]) add(cube,'#3b3936',side*.146,1.262+b,.171,.046,.32,.029,.1,side*-.12);
      }
    }

    // Round trips share door and curb locations with the geometry. These
    // people have a destination even if the player never speaks to them.
    const towns=[
      {name:'mill',v:1.08,id:1,next:0,route:[[-17.5,25.81],[-13.06,25.83],[-9.51,25.94],[-6.49,25.86],[-3.32,25.815],[-1.29,26.07],[.22,26.14],[.61,26.51],[.61,28.95],[.765,30.96],[1.49,31.37]]},
      // Step down at the sidewalk sign and around the column. The gap
      // between the two is narrower than a shoulder, even on the return.
      {name:'dj',v:1.18,id:2,next:2,route:[[23.5,25.94],[19.46,25.96],[18.58,25.78],[17.73,25.15],[16.83,24.88],[16.22,24.34],[15.02,24.32],[14.4,24.89],[13.85,25.73],[13.29,25.94],[10.5,25.87],[8.12,25.9],[7.21,26.01],[6.913,26.41],[6.913,28.6],[6.615,29.18],[5.21,29.42]]},
      {name:'runner',v:1.31,id:3,next:16,route:[[-17.65,25.81],[-15.8,25.83],[-12.7,25.82],[-10.96,25.85],[-9.66,25.97],[-7.5,25.91],[-5.68,26.02],[-4.11,26.06],[-3.3,26.46]]},
    ];
    // Round each turn once, keeping the straight sections. Slow for the
    // actual destination or a hazard, never for every sample of a curve.
    for(const n of towns){
      const way=n.route, path=[way[0]];
      for(let i=1;i<way.length-1;i++){
        const [x,z]=way[i];
        const inset=([a,b])=>{
          const f=Math.min(.42,.48/Math.hypot(a-x,b-z));
          return [(a-x)*f,(b-z)*f];
        };
        const [a,b]=inset(way[i-1]), [c,d]=inset(way[i+1]);
        for(let j=0;j<=4;j++){
          const t=j/4, m=(1-t)*(1-t);
          path.push([x+a*m+c*t*t,z+b*m+d*t*t]);
        }
      }
      path.push(way[way.length-1]);
      n.route=path;
    }
    // Let a visitor slip past in the doorway, or back out when blocked.
    const occupied=(x,z,from)=>towns.some(n=>{
      if(n.next>=0&&!n.resting)return false;
      const margin=n.z>26.32&&n.z<28.5?.335:.49;
      const dist=Math.hypot(x-n.x,z-n.z);
      return dist<margin&&(!from||dist<Math.hypot(from.x-n.x,from.z-n.z));
    });
    function passPlayer(n,pos){
      if(n.z>26.24 || n.z<25.65 || Math.abs(n.x-pos.x)<.62)return null;
      const direction=Math.sign(pos.x-n.x);
      const clear=(ax,az,bx,bz)=>{
        const count=Math.ceil(Math.hypot(ax-bx,az-bz)/.036);
        for(let i=1;i<=count;i++){
          const x=ax+(bx-ax)*i/count,z=az+(bz-az)*i/count;
          if(z<24.91||z>26.8||Math.hypot(x-pos.x,z-pos.z)<.54)return false;
          for(const a of [-.02,.02])for(const b of [-.02,.02])if(!bounds(x+a,z+b))return false;
        }
        return true;
      };
      for(const dz of [-.76,.76,-.6,.6]){
        const z=pos.z+dz, a=pos.x-direction*.37,b=pos.x+direction*.37;
        if(!clear(n.x,n.z,a,z)||!clear(a,z,b,z))continue;
        for(let i=n.goal;i>=0&&i<n.route.length;i+=n.direction){
          const [x,r]=n.route[i];
          if((x-b)*direction<.18)continue;
          if(r>26.66||r<25.55||!clear(b,z,x,r))break;
          return {points:[[a,z],[b,z]],goal:i};
        }
      }
      return null;
    }
    const pavement=(x,z)=>crossing(x,z)??ground+(.105-ground)*ease(-.17,.17,Math.min(x+16.2,22.2-x,z-24.65));
    // A sightline through the storefront remains valid. Do not track a
    // customer through a tenant partition, the rear wall or a service door.
    function sight(n,pos){
      const dx=pos.x-n.x,dz=pos.z-n.z;
      if(Math.hypot(dx,dz)>6.2)return false;
      if(Math.max(n.z,pos.z)<27.4)return true;
      if(pos.z>45.36)return false;
      for(let bay=0;bay<=6;bay++){
        const wall=-15.9+6.3*bay;
        if((n.x-wall)*(pos.x-wall)<0 && n.z+dz*(wall-n.x)/dx>=27.4)return false;
      }
      return true;
    }
    // Keep the side streets in the same simulation. A walker rounds the
    // corner, continues down the service walk, rests, then walks back.
    // The next shopping trip always starts from that person's last pose.
    function onBreak(n,dt,pos,still){
      const home=n.route[0], east=n.id===2, lane=east?23.47:n.id===1?-17.48:-18.31;
      const returning=seconds>=n.next-12&&weather(hour).open;
      const tx=returning?home[0]:lane,tz=returning?home[1]:n.id===3?39.2:35.6;
      const dx=tx-n.x,dz=tz-n.z,dist=Math.hypot(dx,dz);
      const talk=n.chat>seconds&&Math.hypot(pos.x-n.x,pos.z-n.z)<4.1&&sight(n,pos);
      const turn=talk?Math.atan2(pos.x-n.x,pos.z-n.z):dist>.01?Math.atan2(dx,dz):east?-1.32:1.32;
      const diff=Math.atan2(Math.sin(turn-n.heading),Math.cos(turn-n.heading));
      n.heading+=Math.min(dt*5.1,Math.max(-dt*5.1,diff*.16));
      const path=Math.min(n.v,Math.sqrt(3.2*dist))*Math.max(0,Math.cos(diff));
      const near=Math.hypot(pos.x-n.x,pos.z-n.z)<.77&&dx*(pos.x-n.x)+dz*(pos.z-n.z)>0;
      n.speed+=Math.max(-dt*3.2,Math.min(dt*1.9,(near||talk?0:path)-n.speed));
      const stride=Math.min(dist,n.speed*dt);
      if(dist>0){n.x+=stride*dx/dist;n.z+=stride*dz/dist;n.travel+=stride;}
      const clear=n.id===2||!towns.some(m=>m!==n&&m.id!==2&&m.next<0&&m.z<27.4);
      if(returning&&dist<=.01&&seconds>=n.next&&!talk&&clear)return false;
      const wet=showers.value>.62;
      person(n.id,n.x,pavement(n.x,n.z),n.z,n.heading,n.travel,clamp(n.speed/n.v),
        wet&&n.id===3&&(!returning||dist>1.06),.91+n.id*.041,0,-1,0,
        {ground:pavement,still,rain:showers.value,visible:sight(n,pos),talking:talk,remaining:n.chat-seconds,speech:n.speech});
      return true;
    }
    function advance(n,dt,pos,still){
      if(n.resting){
        if(onBreak(n,dt,pos,still))return;
      }else if(n.next>seconds)return;
      if(n.next>=0){
        if(!weather(hour).open)return;
        const home=n.route[0];
        if(!n.resting&&Math.hypot(pos.x-home[0],pos.z-home[1])<1.15)return;
        // Avoid spawning into the umbrella on the western approach.
        if(n.id!==2&&towns.some(m=>m!==n&&m.id!==2&&m.next<0&&m.z<27.4))return;
        Object.assign(n,{next:-1,resting:false,x:n.route[0][0],z:n.route[0][1],direction:1,goal:1,wait:0,speed:0,
          heading:n.id===2?-1.57:1.57,travel:n.travel||0,chat:0,aside:null,blocked:0});
      }
      const dx=pos.x-n.x,dz=pos.z-n.z,nearest=Math.hypot(dx,dz);
      const visible=sight(n,pos);
      const talking=seconds<n.chat&&nearest<4.1&&visible, waiting=seconds<n.wait;
      if(talking&&waiting){n.wait+=dt;n.arrived+=dt;}
      n.inspectReach=0;
      const [tx,tz]=n.route[n.goal],mag=Math.hypot(tx-n.x,tz-n.z)||1;
      const projected=(dx*(tx-n.x)+dz*(tz-n.z))/mag;
      if(!n.aside&&!talking&&!waiting&&nearest<1.8&&projected>.76&&nearest*nearest-projected*projected<.34){
        n.aside=passPlayer(n,pos);
      }
      const [x,z]=n.aside?.points[0]||[tx,tz], d=Math.hypot(x-n.x,z-n.z)||.000001;
      let pace=1+.036*Math.sin(.81*seconds+n.id)+.028*Math.sin(n.travel*2.11);
      if(n.z>26.4||n.x>14&&n.x<16.85)pace*=.83;
      let desired=n.v*pace;
      const end=n.route[n.direction>0?n.route.length-1:0];
      desired=Math.min(desired,Math.sqrt(3.4*Math.hypot(n.x-end[0],n.z-end[1])));
      let gap=Infinity;
      const yieldTo=(a,b,r)=>{
        const rx=a-n.x, rz=b-n.z;
        const along=(rx*(x-n.x)+rz*(z-n.z))/d;
        if(along<=0||along>2)return;
        const side=(rx*(z-n.z)-rz*(x-n.x))/d;
        if(Math.abs(side)<r)gap=Math.min(gap,Math.max(0,along-Math.sqrt(r*r-side*side)));
      };
      yieldTo(pos.x,pos.z,.52);
      for(const other of towns)if(other!==n&&other.next<0)yieldTo(other.x,other.z,.61);
      // A blocked outward trip is abandoned after a short wait. An
      // indoor customer waits for the player to release the doorway.
      n.blocked=gap<.1&&!talking&&!waiting?n.blocked+dt:0;
      if(n.blocked>4.5&&n.direction===1&&n.z<27.75){
        n.direction=-1;
        n.goal=Math.max(0,n.goal-1);
        n.aside=null;
        n.blocked=0;
      }
      if(talking||waiting)desired=0;
      else desired=Math.min(desired,Math.sqrt(4.4*Math.max(0,gap-.06)));
      // Face the dryer controls, front record sleeve or payphone throughout
      // the inspection. The exit waypoint is behind the visitor by now.
      const facing=talking ? Math.atan2(dx,dz):waiting ?
        n.id===1?Math.atan2(2.04-n.x,31.37-n.z):n.id===2?Math.atan2(5.32-n.x,30.13-n.z):0 :
        gap<.08?Math.atan2(dx,dz):Math.atan2(x-n.x,z-n.z);
      const delta=facing-n.heading;
      const angle=Math.atan2(Math.sin(delta),Math.cos(delta));
      const lead=talking?ease(.12,.34,seconds-n.addressed):1;
      n.heading+=Math.max(-dt*5.1,Math.min(dt*5.1,angle*(1-Math.exp(-dt*(talking?5.5:8)))))*lead;
      if(Math.abs(angle)>.93)desired*=Math.max(0,Math.cos(angle));
      n.speed+=Math.max(-dt*3.4,Math.min(dt*2.25,desired-n.speed));
      let remaining=Math.min(n.speed*dt,gap);
      // A reversal at the spawn point has no remaining distance. Retire
      // reached goals even at zero speed, with a bound for repeated points.
      for(let budget=n.route.length+(n.aside?.points.length||0);budget>0;budget--){
        const [a,b]=n.aside?.points[0]||n.route[n.goal], dist=Math.hypot(a-n.x,b-n.z);
        if(remaining<=0&&dist>1e-6)break;
        const step=dist<1e-6?dist:Math.min(dist,remaining);
        if(dist>0){n.x+=(a-n.x)*step/dist;n.z+=(b-n.z)*step/dist;}
        n.travel+=step;remaining-=step;
        if(step<dist)break;
        if(n.aside){
          n.aside.points.shift();
          if(!n.aside.points.length){n.goal=n.aside.goal;n.aside=null;}
        }else if(n.goal===0){
          n.next=seconds+39+n.id*9+7*Math.sin(seconds);
          n.resting=true;n.speed=0;break;
        }else if(n.goal===n.route.length-1){
          n.direction=-1;n.goal--;n.arrived=seconds;n.wait=seconds+(n.id===3?7.4:10+n.id*2);n.speed=0;break;
        }else n.goal+=n.direction;
      }
      const y=pavement(n.x,n.z);
      const target=n.id===1?[1.936,1.276,31.402]:[5.3155,1.31,30.128];
      person(n.id,n.x,y,n.z,n.heading,n.travel,clamp(n.speed/n.v),showers.value>.62&&n.id===3&&n.x< -17.15,.91+n.id*.041,0,-1,
        waiting&&!talking&&!still&&n.id!==3?seconds-n.arrived:0,{
          visible,talking,remaining:Math.max(0,n.chat-seconds),speech:n.speech||'',ground:pavement,
          rain:n.z<24.36||n.x< -16.11||n.x>22.11?showers.value:0,still,target,onReach:amount=>{n.inspectReach=amount;}
        });
    }
    // One folded edition. It remains on the rack after its reader leaves.
    let pageLeft=false;
    const news=texture(512,640,(c,w,h)=>{
      c.fillStyle='#d4c9aa';c.fillRect(0,0,w,h);
      c.fillStyle='#332f26';c.textAlign='center';c.font='900 56px Georgia';
      c.fillText('The River Record',256,69,470);c.fillRect(15,82,482,6);
      c.font='bold 22px Georgia';c.fillText('SUNDAY      •      OCTOBER 31, 1999      •      50¢',256,116,465);
      c.fillRect(15,126,482,2);c.font='bold 47px Georgia';c.fillText('BRIDGE REOPENS',256,183,473);
      c.textAlign='left';
      for(let i=0;i<3;i++)for(let j=0;j<42;j++){
        const cut=i===2&&j<17;if(cut)continue;
        for(let k=0;k<6;k++)c.fillRect(19+161*i+25*k,207+j*9,12+9*Math.abs(Math.sin(j*7+k+i)),4);
      }
      c.fillStyle='#8c3626';c.font='italic bold 34px Georgia';
      c.fillText('2026?',348,272);c.fillText('Call Kit.',337,318);
      c.fillRect(337,329,136,3);c.fillStyle='#433b3052';c.fillRect(0,381,w,6);
    });
    // Bind both grab points to the folded page. Taper the crease towards
    // the headline, letting the unsupported corners lift independently.
    const sheet=own(new T.BoxGeometry(.238,.279,.005,22,18,1));
    const fold=(x,y)=>.019*(.119-Math.abs(x))/.119
      +.018*Math.sign(x)*(x/.119)**4*(y/.1395)**3+.005*Math.sin(x*44+y*9);
    const paperVertices=sheet.attributes.position;
    for(let i=0;i<paperVertices.count;i++){
      const x=paperVertices.getX(i),y=paperVertices.getY(i);
      paperVertices.setZ(i,paperVertices.getZ(i)+fold(x,y));
    }
    sheet.computeVertexNormals();
    const leafPage=mesh(sheet,
      own(new T.MeshStandardMaterial({map:news,roughness:.92})),scene,-5.43,1.118,9.229);
    leafPage.name='The River Record';leafPage.rotation.set(-Math.PI/2,1.06,0,'YXZ');
    function readEdition(){
      const reach=ease(23,23.63,route)*(1-ease(34.51,35.38,route));
      const lift=ease(23.63,24.8,route)*(1-ease(33.26,34.51,route));
      const compare=ease(26.3,27.7,route)*(1-ease(29,30.5,route));
      const turn=ease(30,31,route)*(1-ease(32,33.2,route));
      leafPage.position.set(-5.43+.058*lift,1.118+.134*lift+.078*compare,9.229+.031*lift);
      leafPage.rotation.set(-Math.PI/2+.922*lift+.257*compare,1.06-.28*compare,.085*compare+.135*turn,'YXZ');
      if(route>34.52)pageLeft=true;
      const edge=sign=>new T.Vector3(sign*.108,-.061,.007+fold(sign*.108,-.061)).applyQuaternion(leafPage.quaternion).add(leafPage.position).toArray();
      return {left:edge(-1),right:edge(1),reach,lift,turn};
    }
    function riderAt(t){
      // Integrate a linear acceleration over the first step. Recover the
      // same route distance at cruising speed without a launch at toe-off.
      const elapsed=Math.max(0,t-2.13);
      const foot=clamp((elapsed<.38?elapsed*elapsed/.76:elapsed-.19)/3.08),path=clamp((t-5.29)/2.35);
      const edge=ease(.21,1.14,t),level=ease(.835,.96,foot);
      const lean=ease(1.49,2,t)*(1-ease(2.22,2.57,t));
      const x=-1.79-.954*edge-2.287*path+.158*lean;
      const z=12.944+.332*ease(.32,1.03,t)+.211*ease(.91,1.29,t)-3.853*foot-.07*path-.13*ease(1.01,1.32,t);
      return {x,z,edge,level,foot,path};
    }
    function meetingDriver(next,pos){
      if(next<15||next>43.6)return false;
      const {x,z}=riderAt(Math.min(next-15,43.6-next));
      // A person already standing in the narrow gap must be able to walk
      // away before the driver steps through the door or across their feet.
      return Math.hypot(x-pos.x,z-pos.z)<.43;
    }
    function people(dt,still,pos,sound) {
      for (const batch of populations.values()) batch.count=0;
      cast?.begin(pos,showers.value);
      rider=null;
      if (car && !interior && (route<15 || route>43.6)) {
        // Anchor the same person to the steering wheel through both turns.
        const {x,z,yaw}=car, c=Math.cos(yaw), s=Math.sin(yaw);
        const seated=cast?.person(0,x+.106*c-.37*s,ground-.378,z-.106*s-.37*c,yaw+Math.PI/2,0,0,false,.906,seconds,1,Math.min(route-15,43.6-route),0,{steering:car.steer,car,returning:route>30,still});
        if(seatedProxy) seatedProxy.visible=!seated;
      }
      if (car && !interior && route>=15 && route<=43.6) {
        const outward=route<30;
        const t=Math.min(route-15,43.6-route);
        // Step back past the latch before walking forward. When returning,
        // leave the same space for the leaf to swing clear of the shoulder.
        const {x,z,edge,level,foot,path}=riderAt(t);
        const groundY=ground+level*(-ground);
        const rise=ease(.62,1.19,t), seated=1-ease(.32,1.04,t);
        const turn=ease(.94,1.49,t);
        const heading=Math.PI+.81*ease(.03,.48,t)*(1-turn)-.445*turn-.854*ease(1.38,2.04,t);
        const walkYaw=Math.PI+.5*Math.PI*ease(4.95,5.74,t)+.5*Math.PI*ease(7.48,8.06,t);
        const stepYaw=outward?walkYaw:walkYaw-Math.PI;
        const direction=stepYaw+(4.20-stepYaw)*ease(7.18,8.01,t);
        const edition=readEdition();
        const facing=heading+(direction-heading)*ease(2.06,2.69,t);
        const brace=ease(.11,.38,t)*(1-ease(.68,1.12,t));
        const settle=outward?0:ease(.42,.69,t)*(1-ease(.74,1.23,t));
        const height=groundY-.378*(1-rise)+.157*brace-.038*settle;
        const d=edge*.97+foot*3.853+path*2.287;
        const moving=driverPace*ease(2.1,2.68,t)*(1-ease(7.36,7.89,t));
        rider=[x,height+1.24,z];
        person(0,x,height,z,facing,outward?d:14.22-d,moving,false,.906+.08*rise,seated,t,0,{car,edition,returning:!outward,still,rain:showers.value,ground:(x,z)=>z>10.04?ground:ground*(1-ease(10.04,10.4,20.08-z))});
      }
      for (const npc of towns) advance(npc,dt,pos,still);
      washCycle?.tick(cast,seconds,still,pos,sound);
      runScreen(dt,still,pos);
      staff?.update(cast,pos,seconds,hour,dt,still);
      cast?.end();
      for (const list of populations.values()) {
        list.instanceMatrix.needsUpdate=true;
        if (list.instanceColor) list.instanceColor.needsUpdate=true;
      }
    }

    const look = new T.Vector3(), point = new T.Vector3();
    // Clip the segment to the actual target in the moving Volvo frame.
    // Separate the greenhouse from the lower bonnet. The car in front
    // blocks a hidden clue even when only its broad touch area was hit.
    const body=new T.Box3(new T.Vector3(-2.4,.14,-.9),new T.Vector3(2.4,.94,.9));
    const cabin=new T.Box3(new T.Vector3(-2.12,.90,-.8),new T.Vector3(.98,1.48,.8));
    const sightLine=new T.Ray(),contact=new T.Vector3();
    const leaf=new T.Box3(new T.Vector3(-.977,.244,-.058),new T.Vector3(0,1.344,.067));
    function wagonBlocks(origin,target,distance) {
      if(!car || interior || Math.abs(car.x-origin.x)>distance+2.6 || Math.abs(car.z-origin.z)>distance+2.6)return false;
      const c=Math.cos(car.yaw),s=Math.sin(car.yaw),a=origin.x-car.x,b=origin.z-car.z;
      const u=target.x-origin.x,v=target.z-origin.z;
      sightLine.origin.set(c*a-s*b,origin.y-ground,s*a+c*b);
      sightLine.direction.set(c*u-s*v,target.y-origin.y,s*u+c*v).normalize();
      const strikes=box=>sightLine.intersectBox(box,contact)&&contact.distanceTo(sightLine.origin)<distance-.008;
      if(strikes(body)||strikes(cabin))return true;
      const hinge=doorPose(Math.min(route-15,43.6-route));
      if(!hinge)return false;
      const rotate=p=>{
        const a=p.x,b=p.z;
        p.x=a*Math.cos(hinge)-b*Math.sin(hinge);
        p.z=b*Math.cos(hinge)+a*Math.sin(hinge);
      };
      sightLine.origin.x-=.799;sightLine.origin.z+=.827;
      rotate(sightLine.origin);rotate(sightLine.direction);
      return !!strikes(leaf);
    }
    const dryer=scene.getObjectByName('Third dryer start');
    let gumBay=0,atDryer=false,slotSide='front';
    function hit(ray,reach) {
      atDryer=false;
      const o=ray.origin,v=ray.direction;
      const selected=returnFace(ray,reach);
      if(selected){slotSide=selected;return 'slot';}
      if(festival?.rig.visible){
        const subject=screenHit(ray,reach);
        if(subject)return subject;
      }
      const clerk=staff?.hit(ray,reach);
      if(clerk)return clerk;
      if(dryer&&o.z>27.4&&o.x> -3.3&&o.x<dryer.position.x&&v.x>.05){
        const t=(dryer.position.x-o.x)/v.x;
        const dy=o.y+t*v.y-dryer.position.y,dz=o.z+t*v.z-dryer.position.z;
        if(t<=reach&&(Math.hypot(dy,dz)<.17||Math.hypot(dy+.516,dz+.032)<.415)){
          atDryer=true;
          return 'laundry';
        }
      }
      if(ray.origin.z<26.8&&vending?.inTray?.(ray,reach))return 'takeCan';
      let best=Infinity, found='';
      for (const [id,,x,y,z,r] of stops) {
        if ((ray.origin.z<8.3 && ray.origin.z> -7.97 && Math.abs(ray.origin.x)<7.95)!==['register','dial','tapes'].includes(id)) continue;
        if(id==='clipping'&&!pageLeft)continue;
        if(id==='rider'&&(!rider||Math.min(route-15,43.6-route)<1.26))continue;
        const citizen=towns.find(n=>n.name===id);
        if(citizen){
          if(citizen.next>=0&&!citizen.resting)continue;
          if(citizen.resting&&Math.abs(ray.origin.x-3)<19.1&&o.z>27.4)continue;
          if(!citizen.resting&&(citizen.z>27.39)!==(ray.origin.z>27.39))continue;
          if (!citizen.resting && citizen.z>27.39 && Math.floor((21.9-citizen.x)/6.3)!==Math.floor((21.9-ray.origin.x)/6.3))continue;
          point.set(citizen.x,1.55,citizen.z);
        } else if(ray.origin.z>27.39 && id!=='loading') continue;
        else if(id==='rider') point.fromArray(rider); else point.set(x,y,z);
        if((id==='cafeNote'||id==='steam') && Math.hypot(ray.origin.x-16.5,ray.origin.z-13.2)>1.75)continue;
        if((id==='roadSlip'||id==='freezer') && !(o.x>31.64&&o.x<42.48&&o.z> -1.46&&o.z<8.47))continue;
        const d=point.distanceTo(ray.origin);
        if (d>reach+r*.56) continue;
        ray.closestPointToPoint(point,look);
        const error=look.distanceTo(point)/r;
        if (error>1 || look.distanceTo(ray.origin)<.09) continue;
        if(wagonBlocks(o,point,d))continue;
        if(!citizen&&towns.some(n=>{
          if(n.next>=0)return false;
          const a=point.x-o.x,b=point.z-o.z;
          const t=((n.x-o.x)*a+(n.z-o.z)*b)/(a*a+b*b||1);
          if(t<=0||t>=1)return false;
          const h=o.y+(point.y-o.y)*t-pavement(n.x,n.z);
          return h>.18&&h<1.74&&Math.hypot(o.x+a*t-n.x,o.z+b*t-n.z)<(h>1.51?.147:.235);
        }))continue;
        const score=d*.12+error+(r>1?.14:0);
        if (score<best) {
          best=score;found=id;
          if(id==='gum')gumBay=look.x<2.17?1:0;
        }
      }
      if(found==='soda')vending?.select(ray);
      return found;
    }
    const detour=own(new T.MeshStandardMaterial({metalness:.14,roughness:.57,color:'#86775d'}));
    const notice=own(new T.MeshStandardMaterial({map:texture(512,384,(ctx,w,h)=>{
      ctx.fillStyle='#de771b';ctx.fillRect(0,0,w,h);ctx.strokeStyle='#211e19';ctx.lineWidth=8;
      ctx.strokeRect(11,11,w-22,h-22);ctx.textAlign='center';ctx.fillStyle='#191b19';ctx.font='900 84px Arial';
      ctx.fillText('BRIDGE',256,100);ctx.fillText('CLOSED',256,187);ctx.font='bold 34px monospace';ctx.fillText('DETOUR  27 MI',256,254);
      ctx.fillRect(115,295,282,18);ctx.beginPath();ctx.moveTo(72,303);ctx.lineTo(138,268);ctx.lineTo(138,342);ctx.fill();
      for(let i=0;i<1750;i++){ctx.fillStyle=i%3?'#432a0926':'#ffeaad66';ctx.fillRect((i*7879)%512,(i*i*41+i)%384,i%7+1,1);}
    }),roughness:.55}));
    fixture(17.95,.956,15.43,.075,1.746,.075,detour,scene);
    const warning=mesh(plane,notice,scene,17.967,1.58,15.498);
    warning.rotation.y=.24;warning.scale.set(.9,.675,1);
    // Front face only. A solid galvanized back, straps and socket remain
    // legible even when the viewer walks up behind the detour sign.
    const zinc=own(new T.MeshStandardMaterial({color:'#858f94',roughness:.61,metalness:.41}));
    const backing=new T.Group();scene.add(backing);
    backing.position.copy(warning.position);backing.rotation.y=warning.rotation.y;
    fixture(0,0,-.013,.912,.688,.023,zinc,backing);
    for (const y of [-.213,.213]){
      fixture(0,y,-.039,.757,.041,.035,zinc,backing);
      for(const x of [-.34,.34])fixture(x,y,-.062,.021,.021,.015,black,backing);
      fixture(0,y,-.091,.122,.036,.028,detour,backing);
    }
    fixture(17.95,.113,15.43,.295,.066,.295,black,scene);
    fixture(17.95,.191,15.43,.112,.126,.112,zinc,scene);
    let knows=false, call=false, found=false, flavour=0, playlist=0, nextRing=0, glowUntil=-1;
    const clue = own(new T.MeshBasicMaterial({color:'#b1e5ff',transparent:true,depthWrite:false,blending:T.AdditiveBlending,
      map:texture(128,64,(ctx,w,h)=>{
        ctx.fillStyle='#111f27';ctx.fillRect(0,0,w,h);
        ctx.font='bold 32px monospace';ctx.fillStyle='#98f1ff';ctx.fillText('10.31',13,28);ctx.fillText('2026',29,58);
      })}));
    const radio=mesh(plane,clue,scene,1.42,.795,12.048);
    radio.scale.set(.28,.14,1);
    radio.rotation.set(.48,Math.PI,0,'YXZ');
    radio.visible=false;
    const answer = own(new T.MeshBasicMaterial({color:'#44bb69'}));
    fixture(-3.338,1.636,27.092,.032,.018,.026,answer,scene);
    const returns=window.GosterReturns.create();
    // The gravel apron east of the detour is outside the through lane.
    // All placements below are local to the fabric screen, in metres.
    const showX=22.4,showZ=10.75;
    // The first field selects a skeleton. Costume, name and slot identify
    // each visitor independently of the four people working in town.
    const watchers=[
      [1,-1.94,3.41,.994,'Kit',['#94492e','#26313e','#c98952','#ffebdc']],
      [0,-.91,2.44,1.023,'Ed',['#233f53','#463934','#69523e','#efc9a9']],
      // Rae's near sleeve grazes the right edge of the beam. Keep her
      // clear of the reserved chair and leave the centre titles readable.
      [3,.80,2.33,.965,'Rae',['#365c46','#30353c','#912d29','#cfad91']],
      [2,1.84,2.84,1.007,'Meg',['#826330','#354556','#252d37','#ffe2cb']],
    ];
    let festival=null,knockUntil=-1,spliceUntil=-1;
    function screenHit(ray,reach){
      const o=ray.origin;
      if(Math.abs(o.x-showX)>5||Math.abs(o.z-showZ-2)>5)return '';
      point.copy(festival.casework.position).add(festival.rig.position);
      let nearest=point.distanceTo(o),who='';
      if(nearest<=Math.min(1.72,reach)&&ray.distanceSqToPoint(point)<.235**2)who='projector';
      else nearest=Math.min(2.15,reach);
      for(const [,u,v,size,name] of festival.guests){
        // A head or torso intercepts the hand before a more distant target.
        for(const height of [1.68,1.42,1.15]){
          point.set(showX+u,ground+height*size,showZ+v);
          const d=point.distanceTo(o);
          if(d<nearest&&ray.distanceSqToPoint(point)<(height>1.5?.184:.235)**2){
            who='ask'+name;nearest=d;
          }
        }
      }
      for(const [i,[u,v]] of festival.seats.entries()){
        for(const [y,d] of [[.72,.25],[.46,0]]){
          point.set(showX+u,ground+y,showZ+v+d);
          const distance=point.distanceTo(o);
          if(distance<Math.min(1.96,nearest)&&ray.distanceSqToPoint(point)<.254**2){
            who='seat'+i;nearest=distance;
          }
        }
      }
      return who;
    }
    function screenSeat(id){
      const seat=festival?.rig.visible&&festival.seats[id==='seat0'?0:id==='seat1'?1:-1];
      if(!seat)return null;
      const [x,z]=seat;
      return {eye:new T.Vector3(showX+x,ground+1.205,showZ+z+.075),
        target:new T.Vector3(showX+x*.39,ground+1.64,showZ+.04),name:x<0?'Gost':'Kit'};
    }
    function screeningPrompt(id){
      if(!festival?.rig.visible)return '';
      if(id==='stand')return 'Stand up';
      if(id==='seat0'||id==='seat1')return 'Sit in '+screenSeat(id).name+'’s chair';
      if(id==='projector'){
        if(festival.phase==='motor')return 'Start the projector';
        if(festival.phase==='focus')return 'Focus the lens';
        if(festival.phase==='setup')return 'Watch Kit thread the reel';
        if(festival.phase==='waiting')return 'Inspect the projector';
        if(seconds<=knockUntil)return 'Knock once more';
      }
      const guest=festival.guests.find(g=>'ask'+g[4]===id);
      return guest?'Whisper to '+guest[4]:'';
    }
    function whisper(name){
      const f=festival,live=f.phase==='playing',revealed=seconds<spliceUntil;
      const lines={
        Kit:['Papa said, “Keep the end loose.” Took me twenty-seven years to work out he meant the film.',
          'I used to knock on the booth so he’d know it was me. Try it on the case. Twice.',
          'That’s his handwriting. He got home too. I never knew that part.'],
        Ed:['I set the camera on the rail. Who’s holding it in the reflection?',
          'See the red in the corner? My thumb. And there’s my coat, across the road.',
          'He wrote that on the back of a bus ticket. I held it up to the lens.'],
        Rae:['They were selling tickets to an empty bridge. I bought two.',
          'You can cut a person out of a picture. Try cutting them out of the sound.',
          'I reviewed this film in 1999. I called the ending sentimental. I’d give anything to take it back.'],
        Meg:['I kept two seats. Every year. Even the year the river took the road.',
          'Two dents by the switch. Same distance apart as a little boy’s knuckles.',
          'First time in twenty-seven years I can put those chairs away.']
      };
      const reply=live&&!revealed&&f.blocker===name?'A little to the side, please. This is the bit I came back for.':
        name==='Kit'&&f.phase==='setup'?'Give me a second. The teeth have to catch the little holes.':
        lines[name][revealed?2:live?1:0];
      f.speaker=name;f.speech=reply;f.until=seconds+1.1+reply.length*.042;
      return [name+'  /  In a whisper','“'+reply+'”'];
    }
    function atScreen(x,z){
      if(!festival?.rig.visible)return false;
      x-=showX;z-=showZ;
      return Math.abs(x)<2.28 && Math.abs(z)<.48 ||
        festival.privateTable.visible && Math.hypot(x,z-1.67)<.47 ||
        Math.hypot(x-.32,z-3.13)<.53 ||
        festival.seats.some(([u,v])=>Math.abs(u-x)<.47&&Math.abs(v-z)<.51) ||
        festival.guests.some(([id,u,v])=>Math.hypot(x-u,z-v)<.47);
    }
    // Project a small optical matte from the moving lens onto the fabric.
    // The negative and title canvas stay untouched. A nearby head subtends
    // a larger angle and the soft edge grows with distance from the cloth.
    function projectionMask(rig,panel){
      const w=192,h=108,pixels=new Uint8Array(w*h*4);
      const map=own(new T.DataTexture(pixels,w,h));
      map.magFilter=map.minFilter=T.LinearFilter;
      const patch=mesh(plane,own(new T.MeshBasicMaterial({map,transparent:true,depthWrite:false})),
        rig,panel.position.x,panel.position.y,panel.position.z+.001);
      patch.scale.copy(panel.scale);patch.name='Projector silhouettes';
      let last='';
      return (on,lens,guests,x,eye,z)=>{
        if(!on){patch.visible=false;last='';return;}
        const key=[lens.z,x.toFixed(3),eye.toFixed(3),z.toFixed(3),...guests.map(g=>g[4]+g[1].toFixed(3))].join('/');
        if(key===last)return;
        last=key;patch.visible=false;pixels.fill(0);
        const density=w/panel.scale.x;
        function project(u,v,size){
          if(v<=panel.position.z||v>=lens.z||size<=0)return;
          const ratio=(lens.z-panel.position.z)/(lens.z-v);
          const cx=w/2+(lens.x+(u-lens.x)*ratio)*density;
          const unit=density*ratio*size;
          if(cx<-.33*unit||cx>w+.33*unit)return;
          const soft=Math.min(.44,.05+.035*(ratio-1));
          function oval(y,radius,height,shift=0){
            const a=radius*unit,b=height*unit;
            const mid=cx+shift*unit;
            const cy=h/2+(lens.y+(y*size-lens.y)*ratio-panel.position.y)*density;
            const right=Math.min(w,mid+a),top=Math.min(h,cy+b);
            for(let j=Math.max(0,Math.floor(cy-b));j<top;j++){
              const dy=((j+.5-cy)/b)**2;
              for(let i=Math.max(0,Math.floor(mid-a));i<right;i++){
                const shade=(1-dy-((i+.5-mid)/a)**2)/soft;
                if(shade<=0)continue;
                const index=4*(j*w+i)+3;
                pixels[index]=Math.max(pixels[index],218*Math.min(1,shade));
                patch.visible=true;
              }
            }
          }
          oval(1.62,.116,.157);oval(1.46,.079,.139);
          oval(1.31,.254,.134);oval(1.015,.219,.407);
          for(const side of [-1,1]){oval(1.056,.070,.335,.203*side);oval(.487,.098,.56,.095*side);}
        }
        for(const [,u,v,size] of guests)project(u,v,size);
        project(x,z,eye/1.62);
        if(patch.visible)map.needsUpdate=true;
      };
    }
    function buildFestival(){
      const rig=new T.Group();
      rig.name='Side B • detour screening';
      rig.position.set(showX,ground,showZ);
      scene.add(rig);
      const alloy=own(new T.MeshStandardMaterial({color:'#b0a998',metalness:.6,roughness:.39}));
      const cloth=own(new T.MeshStandardMaterial({color:'#35302c',roughness:.9}));
      const rod=(x,y,z,w,h,d,m=alloy)=>fixture(x,y,z,w,h,d,m,rig);
      const face=own(new T.MeshBasicMaterial({color:'#ecdfc5',map:texture(896,504,(ctx,w,h)=>{
        ctx.fillStyle='#e1d6b9';ctx.fillRect(0,0,w,h);
      })}));
      const panel=mesh(plane,face,rig,0,1.71,.04);
      panel.scale.set(3.68,2.07,1);
      const mask=projectionMask(rig,panel);
      rod(0,1.71,0,3.8,2.19,.067,cloth);
      for(const side of [-1,1]){
        rod(1.945*side,1.423,0,.052,2.846,.055);
        rod(0,1.71+side*1.119,0,3.98,.048,.07);
        rod(1.945*side,.029,0,.19,.058,.62,black);
        for(const z of [-.13,.13])rod(1.945*side,.245,z,.026,.49,.029).rotation.x=-Math.sign(z)*.54;
      }
      function shadow(x,z,w,d){
        const castShadow=mesh(plane,shade,rig,x,.008,z);
        castShadow.scale.set(w,d,1);castShadow.rotation.x=-Math.PI/2;
        return castShadow;
      }
      const seats=[[-.51,1.69],[.51,1.71]];
      for(const [x,z] of seats){
        shadow(x,z,.93,.82);
        const sling=own(new T.MeshStandardMaterial({color:x<0?'#7d3b2b':'#334c49',roughness:.93}));
        rod(x,.435,z,.48,.04,.43,sling);
        rod(x,.713,z+.249,.476,.225,.045,sling).rotation.x=.15;
        for(const side of [-1,1]){
          rod(x+.253*side,.41,z+.095,.024,.89,.024).rotation.x=.42;
          rod(x+.253*side,.241,z-.018,.025,.65,.025).rotation.x=-.771;
          rod(x+.25*side,.253,z,.045,.046,.047,black);
        }
        rod(x,.052,z-.092,.5,.027,.025);
        const reservation=own(new T.MeshStandardMaterial({map:texture(384,156,(c,w,h)=>{
          c.fillStyle='#eee2bf';c.fillRect(0,0,w,h);c.fillStyle='#192730';
          c.textAlign='center';c.font='bold 30px monospace';c.fillText('RESERVED',w/2,43);
          c.font='bold 70px Georgia';c.fillText(x<0?'GOST':'KIT',w/2,122);
        }),roughness:.93}));
        const card=mesh(plane,reservation,rig,x,.711,z+.278);
        card.scale.set(.283,.115,1);card.rotation.x=.15;
      }
      const px=.32,pz=3.13;
      shadow(px,pz,1.17,1.18);
      for(let i=0;i<3;i++){
        const a=i*2*Math.PI/3;
        rod(px+.154*Math.sin(a),.53,pz+.154*Math.cos(a),.028,1.104,.028).rotation.set(-.284,a,0,'YXZ');
      }
      rod(px,1.09,pz,.38,.042,.47);
      const casework=rod(px,1.232,pz,.261,.27,.382,black);
      casework.name='Projector case';
      for(let j=0;j<8;j++)rod(px,1.157+j*.019,pz+.194,.135,.006,.005);
      const disc=own(new T.CylinderGeometry(1,1,1,28));
      const brass=own(new T.MeshStandardMaterial({color:'#b38a4e',roughness:.34,metalness:.7}));
      const stud=mesh(disc,brass,rig,px-.14,1.249,pz+.063);
      stud.scale.set(.041,.022,.041);stud.rotation.z=Math.PI/2;
      const key=rod(px-.158,1.249,pz+.063,.018,.062,.014,black);
      key.name='Projector motor switch';
      const feed=[];
      for(const side of [-1,1]){
        // Film leaves the inner edge of each spool and runs into the gate.
        const strip=rod(px-.064,1.421,pz+side*.039,.008,.128,.003,black);
        strip.rotation.x=-side*.27;feed.push(strip);
      }
      const privateTable=new T.Group();rig.add(privateTable);
      fixture(0,.438,1.67,.462,.042,.322,cloth,privateTable);
      for(const s of [-1,1])for(const d of [-1,1])
        fixture(.167*s,.211,1.67+.117*d,.025,.433,.025,alloy,privateTable).rotation.x=-.213*d;
      const enamel=own(new T.MeshStandardMaterial({color:'#304849',roughness:.44,metalness:.25}));
      for(const [x,r,h] of [[-.14,.054,.28],[.014,.047,.1],[.148,.047,.1]]){
        const cup=mesh(disc,enamel,privateTable,x,.461+h/2,1.67);
        cup.scale.set(r,h,r);
        const lid=mesh(disc,alloy,privateTable,x,.461+h,1.67);
        lid.scale.set(r+.002,.009,r+.002);
        const top=mesh(disc,x<0?black:cloth,privateTable,x,.467+h,1.67);
        top.scale.set(r-.006,x<0?.026:.006,r-.006);
      }
      const reels=[];
      // A matched pair of stamped plates on each spool. Aligned holes
      // leave a clear sight line through both flanges, even with no maps.
      const flange=new T.Shape();
      flange.absarc(0,0,.155,0,Math.PI*2,false);
      for(let j=0;j<5;j++){
        const angle=j*Math.PI*2/5, port=new T.Path();
        port.absellipse(.095*Math.cos(angle),.095*Math.sin(angle),.038,.043,0,Math.PI*2,true,angle);
        flange.holes.push(port);
      }
      const stamping=own(new T.ExtrudeGeometry(flange,{depth:.0015,bevelThickness:.0007,
        bevelSize:.0008,bevelSegments:2,curveSegments:13}).translate(0,0,-.00075).rotateY(Math.PI/2));
      for(const side of [-1,1]){
        const axle=new T.Group();axle.position.set(px-.064,1.509,pz+side*.178);rig.add(axle);
        const spool=mesh(disc,cloth,axle,0,0,0);
        spool.rotation.z=Math.PI/2;spool.scale.set(.051,.029,.051);
        for(const s of [-1,1]){
          mesh(stamping,alloy,axle,.016*s,0,0).name='Projector reel flange';
          const hub=mesh(disc,black,axle,.021*s,0,0);
          hub.rotation.z=Math.PI/2;hub.scale.set(.028,.017,.028);
          const pin=mesh(disc,brass,axle,.03*s,0,0);
          pin.rotation.z=Math.PI/2;pin.scale.set(.012,.006,.012);
        }
        reels.push(axle);
      }
      rod(px,1.28,pz-.217,.115,.114,.085);
      const focus=mesh(disc,brass,rig,px,1.28,pz-.262);
      focus.scale.set(.056,.038,.056);focus.rotation.x=Math.PI/2;
      const lightBox=own(new T.MeshBasicMaterial({color:'#ffedba'}));
      const lamp=mesh(disc,lightBox,rig,px,1.28,pz-.277);
      lamp.scale.set(.051,.018,.051);lamp.rotation.x=Math.PI/2;
      // A slight pool of bounced light ties the screen to the wet apron.
      const wash=mesh(plane,own(new T.MeshBasicMaterial({map:texture(128,64,(c,w,h)=>{
        c.save();c.scale(w,h);
        const g=c.createRadialGradient(.5,.5,0,.5,.5,.5);
        g.addColorStop(0,'#fff');g.addColorStop(1,'#fff0');c.fillStyle=g;c.fillRect(0,0,1,1);c.restore();
      }),color:'#ffdfa4',transparent:true,
        blending:T.AdditiveBlending,opacity:.23,depthWrite:false})),rig,0,.009,.42);
      wash.rotation.x=-Math.PI/2;wash.scale.set(5.9,2.58,1);
      const guests=[];
      const feet=watchers.map(([,x,z])=>shadow(x,z,1.1,.68));
      return {rig,seats,guests,face,lamp,reels,wash,feet,privateTable,casework,key,focus,feed,mask,
        seen:new Set(),turns:[],until:-1,operator:null};
    }
    function runScreen(dt,still,pos){
      const feature=returns.screening;
      if(!feature){if(festival){festival.rig.visible=false;festival.operator=null;}return;}
      if(!festival)festival=buildFestival();
      const f=festival,{rig,guests,face,lamp,reels,wash,feet,privateTable}=f;
      privateTable.visible=!feature.invited;
      for(const foot of feet)foot.visible=false;
      rig.visible=true;
      const kit=feature.operator==='kit',px=pos.x-showX,pz=pos.z-showZ;
      if(f.operator!==feature.operator){
        f.operator=feature.operator;
        f.phase=!feature.projecting?'waiting':kit?'setup':feature.running?'playing':'motor';
        f.began=seconds;f.arrival=0;f.spinning=0;f.started=false;
        f.until=-1;f.seen.clear();f.turns.length=0;
        knockUntil=spliceUntil=-1;
      }
      // Kit waits at the edge of the crowd until someone approaches. Pause
      // his stride before collision, never walk through a visitor to hit a cue.
      const path=t=>watchers[0][1]+1.61*ease(0,2,t);
      const advance=kit&&f.arrival<8.6;
      if(advance){
        if(Math.hypot(px,pz-3.1)<6)f.started=true;
        const next=f.arrival+dt,range=t=>Math.hypot(px-path(t),pz-watchers[0][2]);
        f.paused=f.started&&f.arrival<2&&range(next)<=.54&&range(next)<=range(f.arrival);
        if(f.started&&!f.paused)f.arrival=next;
        if(f.phase==='setup'&&f.arrival>5.06){f.phase='playing';f.began=seconds;}
      }
      const live=f.phase==='playing',motor=live||f.phase==='focus';
      const play=(seconds-f.began)%24;
      // Six seconds of untouched black leader or the missing ending,
      // depending on the cut made in chapter nine.
      const frame=!live?0:seconds<spliceUntil?2:play<4?0:play<11?1:play<15?3:play<21?(feature.embrace?4:5):6;
      const exposure=frame===1&&evidence&&!still&&Math.hypot(px,pz)<10?Math.floor(play*6):0;
      const key=[feature.invited,feature.operator,f.phase,frame,!!evidence,exposure,journeyLog.ending].join('/');
      if(f.imageKey!==key){
        f.imageKey=key;
        // The phone canvas is already scaled by the shared texture helper.
        // Paint the entire logical frame on every cut, including the negative.
        const canvas=face.map.image, c=canvas.getContext('2d'),w=896,h=504;
        c.save();
        c.fillStyle='#111817';c.fillRect(0,0,w,h);
        c.textAlign='center';c.fillStyle='#eedcac';
        c.font='600 25px monospace';c.fillText('CEDAR RIVER    •    31 OCT 1999',w/2,83);
        if(f.phase==='focus'){
          c.filter='blur(7px)';
          c.font='bold 122px Georgia';c.fillText('6    5    4',w/2,249);
          for(let i=-9;i<=9;i++)c.fillRect(w/2+i*24,298,7,49);
          c.filter='none';c.font='24px monospace';c.fillText('TURN LENS TO FOCUS',w/2,432);
        }else if(frame===2){
          c.font='italic 54px Georgia';c.fillText('Two knocks meant',w/2,194);
          c.font='bold 68px Georgia';c.fillText('“I made it home.”',w/2,283);
          c.fillRect(w*.26,333,w*.48,2);
          c.font='24px monospace';c.fillText(feature.operator==='kit'?'FOR PAPA    /    KIT':'FOR KIT    /    PAPA',w/2,408);
        }else if(frame===1&&evidence){
          const size=h*(1+.0011*Math.max(0,exposure-24));
          c.drawImage(evidence,(w-size)/2,(h-size)/2,size,size);
        }else if(frame===5){
          c.fillStyle='#100f0d';c.fillRect(0,0,w,h);
        }else if(frame){
          const [line,credit]=frame===1?['The phone rang twice.','11:58 PM   /   THE NEGATIVE']:
            frame===3?['Then I heard running.','KIT   /   AGE 7']:
            frame===4?['His coat went around me.','SIX SECONDS   /   RESTORED']:
            ['He kept the light on.','END OF REEL   /   A FILM BY KIT'];
          c.font='italic 59px Georgia';c.fillText(line,w/2,251);
          c.fillRect(w*.26,306,w*.48,2);
          c.font='23px monospace';c.fillText(credit,w/2,389);
        }else{
          c.font='italic 86px Georgia';c.fillText(live?'The other side':'Side B',w/2,237);
          c.fillRect(w*.23,275,w*.54,2);
          c.font='30px Georgia';c.fillText(live?(feature.operator==='kit'?'A film by Kit':'The last six seconds'):
            feature.invited?'Admission free   /   Bring a blanket':'Private screening',w/2,342);
          c.font='20px monospace';c.fillText(live?'REEL  02    •    8 mm':
            f.phase==='motor'?'START THE MOTOR AT THE PROJECTOR':
            f.phase==='setup'?'THREADING   /   KIT':'PLEASE TAKE YOUR SEATS',w/2,435);
        }
        c.restore();face.map.needsUpdate=true;
      }
      lamp.visible=motor;wash.visible=motor&&frame!==5;
      f.key.rotation.x=motor?1.38:0;
      f.focus.position.z=3.13-(live?.262:.251);
      lamp.position.z=f.focus.position.z-.015;
      for(const strip of f.feed)strip.visible=motor||kit&&f.arrival>4.67;
      if(motor&&!still)f.spinning+=dt*2.6;
      for(const reel of reels)reel.rotation.x=f.spinning;
      guests.length=0;f.blocker='';
      if(cast)for(const [i,guest] of watchers.entries()){
        const [id,start,v,size,name,colors]=guest,operator=kit&&i===0;
        if(!feature.invited&&!operator)continue;
        const u=operator?path(f.arrival):start,range=Math.hypot(px-u,pz-v);
        if(range<.47&&!f.seen.has(i))continue;
        const working=operator&&f.arrival<8.6;
        const blocked=live&&pz>.2&&pz<v&&Math.abs(px-u*pz/v)<.34;
        if(blocked)f.blocker=name;
        const talking=name===f.speaker&&seconds<f.until&&range<3;
        const base=Math.atan2(-u,-v);
        const aim=Math.atan2(px-u,pz-v)-base;
        const turn=talking?Math.max(-1.61,Math.min(1.61,Math.atan2(Math.sin(aim),Math.cos(aim)))):0;
        const old=f.turns[i]||0;
        f.turns[i]=old+Math.max(-dt*2.4,Math.min(dt*2.4,turn-old));
        const forward=base+f.turns[i];
        const heading=working?Math.PI/2+.858*ease(1.45,2.27,f.arrival)+
          (forward-2.429)*ease(7.88,8.6,f.arrival):forward;
        const moving=working&&f.started&&!f.paused&&f.arrival<2;
        const speed=moving?1.2075*f.arrival*(2-f.arrival):0;
        const target=[showX+.147,ground+1.249,showZ+3.193];
        const x=showX+u,z=showZ+v;
        const posed=cast.person(id,x,ground,z,heading,u-start,speed,false,size,seconds+id*.783,0,-1,
          working?Math.max(0,f.arrival-2):0,{slot:'screening '+name,costume:i+1,fabric:colors,still,
            visible:talking||blocked||range<1.9,rain:showers.value,target,talking,
            speech:f.speech,remaining:f.until-seconds});
        if(!posed)continue;
        f.seen.add(i);guests.push([id,u,v,size,name]);
        feet[i].position.x=u;feet[i].visible=true;
      }
      f.mask(wash.visible&&Math.hypot(px,pz)<18,lamp.position,guests,px,pos.y-ground,pz);
    }
    let journeyLog=window.GosterCedarStory.visit(returns.resume), stamp, evidence=null, lastCall=-100;
    if (journeyLog.read) {
      knows=call=found=true;
      setHour(journeyLog.hour,false);
      consequence?.(journeyLog.ending);
    }
    function setHour(to,still) {
      offset+=hours(to-hour);hour=to;hold=still?to:null;prevLight=-10;
    }
    // A frame from the world itself, looking over the customer's shoulder.
    // The print exists only in memory in this visit and never reads the screen.
    function develop(renderer,daylight) {
      if (evidence || !cast || !call) return evidence;
      const n=light?368:576;
      const target=new T.WebGLRenderTarget(n,n,{colorSpace:T.SRGBColorSpace});
      const old=renderer.getRenderTarget(), lens=new T.PerspectiveCamera(47,1,.065,42);
      lens.position.set(-5.13,1.58,25.59);
      lens.lookAt(-3.27,1.32,26.68);lens.rotateZ(-.048);
      // A fixed negative, independent of collection time or the active NPC rig.
      const when=hour, handset=consequence?.liftForPrint?.();
      try {
        hour=23+58/60;
        expose(lens.position,daylight);
        cast.begin();
        cast.person(3,-2.99,.104,26.69,-.12,0,0,false,.956,4,0,-1,0,
          {still:true,visible:false,slot:'caller',phone:handset?.grip,
            fabric:['#514238','#283542','#333c41','#ffe7d2']});
        cast.end();
        renderer.setRenderTarget(target);renderer.render(scene,lens);
        const frame=new Uint8Array(n*n*4);
        renderer.readRenderTargetPixels(target,0,0,n,n,frame);
        const paper=document.createElement('canvas');paper.width=paper.height=n;
        const ctx=paper.getContext('2d');
        const image=ctx.createImageData(n,n);
        for(let i=0;i<n;i++) image.data.set(frame.subarray(i*n*4,(i+1)*n*4),(n-1-i)*4*n);
        ctx.putImageData(image,0,0);
        const thumb=ctx.createRadialGradient(.032*n,.061*n,.03*n,0,.04*n,.243*n);
        thumb.addColorStop(0,'#672017');thumb.addColorStop(.6,'#a64126ef');thumb.addColorStop(1,'#ffc99b00');
        ctx.fillStyle=thumb;ctx.fillRect(0,0,n,n);
        ctx.font='bold '+Math.floor(.044*n)+'px monospace';ctx.fillStyle='#ffab5b';ctx.textAlign='right';
        ctx.fillText("10 31 ’99   23:58",.94*n,.927*n);
        evidence=paper;
      } finally {
        renderer.setRenderTarget(old);target.dispose();cast.begin();
        handset?.restore();
        hour=when;
        expose(lens.position,daylight);
        prevLight=-10;
      }
      return evidence;
    }
    function resolve(id,still,sound) {
      if (!found) return;
      const to=journeyLog.decide(id);
      if (to===undefined) return;
      setHour(to,still);
      sound?.street?.(id==='send'?'ring':id==='stay'?'service':id==='warn'?'horn':'receiver',.51);
      stamp?.(journeyLog.receipt(false));
      consequence?.(id);
    }
    function act(id,still,sound,shelved) {
      if(id==='espresso'&&hour>=6&&hour<19)staff?.ring(seconds);
      if(id.startsWith('staff')){
        const reply=staff?.act(id,seconds,festival?.phase==='playing');
        if(reply)return reply;
      }
      if(festival?.rig.visible&&festival.guests.some(g=>'ask'+g[4]===id))return whisper(id.slice(3));
      if(id==='projector'){
        if(!festival?.rig.visible||!returns.screening?.projecting){
          knockUntil=-1;
          return ['House lights','Cold metal. Wait for the reels to start, then knock twice.'];
        }
        if(festival.phase==='setup')return ['Kit  /  Super 8','“The leader goes under this roller. Keep the light off till the film moves or you’ll burn a hole in it.”'];
        if(festival.phase==='motor'){
          festival.phase='focus';sound?.street?.('relay',.65,1,showX+.32,showZ+3.13);
          return ['Motor on','The film catches. The numbers blur into each other. Turn the lens on the projector to focus.'];
        }
        if(festival.phase==='focus'){
          festival.phase='playing';festival.began=seconds;sound?.slide?.();
          const saved=returns.focus();
          return ['In focus','The first frame settles. Two little dents by the switch.'+
            (saved?'':' Start the motor again if you reload this screening.')];
        }
        sound?.knockOn?.();
        // Both knocks use game time. A pause cannot eat the second tap.
        if(seconds>knockUntil){
          knockUntil=seconds+8;
          return ['One knock','A click from inside the case. Knock once more.'];
        }
        knockUntil=-1;spliceUntil=seconds+15;
        return ['Two knocks  /  A splice in the leader','A title card fills the screen. “I made it home.” Two little dents in the case, just the width of a child’s knuckles.'];
      }
      if(id==='takeCan'){
        const name=vending?.drink;
        if(!vending?.take?.())return ['Sold out','The tray is empty.'];
        sound?.slide();return [name+'  /  Ice cold','Your thumb lifts the tab. Scratched beneath it, in tiny letters, is the word “CALL.”'];
      }
      consequence?.act?.(id,seconds,still);
      if(id==='laundry'&&atDryer)dryer.userData.press(still);
      if (id==='car' && journeyLog.read) {
        returns.rewind();pageLeft=false;
        if(route>=64)delay=route-64+12;
        for(const n of towns)Object.assign(n,{chat:0,addressed:0,spoken:false,speech:'',inspectReach:0});
        journeyLog=window.GosterCedarStory.visit();
        knows=call=found=false;glowUntil=-1;evidence=null;lastCall=-100;
        knockUntil=spliceUntil=-1;
        if(festival){festival.rig.visible=false;festival.seen?.clear();}
        staff?.rewind();
        setHour(18.35,still);vending?.reset();consequence?.('');stamp?.(null);sound?.slide();
        return ['Rewind  /  Sunday, Oct 31','The car is cold again. What if you start somewhere else?'];
      }
      if(id==='wash'){
        journeyLog.notice(id);
        sound?.street?.('coin',.74,1,15.93,-18.22);
        return ['Bay 02  /  Coin return',hour>=22||hour<6?'The quarter is dry. The paper folded around it is still warm. “Deliver to the rear of One Hour Photo. No negatives.”':'There’s a quarter taped inside the return. Someone scratched TRE 911 on its face. Look again after ten.'];
      }
      if(id==='loading'){
        journeyLog.notice(id);
        sound?.slide();
        return ['Kodak  /  Receiving','Two prints. One envelope. The driver signed your name thirty seconds before the Porsche arrived. Somebody has drawn an arrow back to the wash.'];
      }
      // The mechanisms still work when the clue changes between chapters.
      if(id==='soda'&&vending?.busy){
        sound?.street?.('relay',.81,1,5.32,26.68);
        return ['One at a time',vending.drink+' is already on its way. Check the tray.'];
      }
      const drink=(id==='gum'||id==='soda') && vending?.use(id,seconds,still,gumBay,flavour%3);
      const message=returns.visit(id,hour);
      if (message) {sound?.slide();return message;}
      if ((id!=='photo'||!call) && (id!=='espresso'||hour>=6&&hour<19)) journeyLog.notice(id);
      const night=phoneHours(hour);
      if (id==='bench') {
        nextRing=seconds;
        wait(still);
        showers.value=weather(hour).wet;
        sound?.shelve();
        return [label(),phoneHours(hour)?(call?'A truck downshifts on the highway. The phone stays quiet.':'Even the highway has gone quiet. Across the lot, the phone is ringing.'):hour<8?'First pot is on at the drive-through.':hour<15?'Rain lets up. The paper boy has already been.':'The last bus pulls away. Someone left the porch lights on.'];
      }
      if (id==='car') {
        knows=true;glowUntil=seconds+9;sound?.street?.('tune');
        if (journeyLog.ending) {
          const slip=journeyLog.receipt();
          slip.next=returns.start(journeyLog.ending,journeyLog.snapshot());
          return [slip.stamp,slip.change,slip];
        }
        if (found) return ['Cedar River  /  Side B','A little boy laughs in the hiss. “Again, Papa.” Show Gost the photograph before you turn the key.'];
        return call ? ['TRE 911  /  preset 03','Your own voice comes through the speakers. “I left the print at the one-hour photo. Don’t turn it over.”'] :
          ['Gost’s Porsche  /  TRE 911','A wet ticket under the wiper. Paid in 1999. Due back in 2026. The radio plays a phone ringing across the lot.'];
      }
      if (id==='phone') {
        sound?.street?.('receiver');
        if(call)return ['Cedar River  /  555-0911',found?'One click, then another. Someone is winding the film back into its canister.':'No operator this time. In the pause between tones, a camera shutter clicks next door.'];
        if (knows && night) {
          call=true; glowUntil=seconds+19;lastCall=seconds;
          sound?.street?.('echo');
          return ['Collect call  /  31 Oct 2026','“Tell Gost I got home safe.” Two identical chimes. “There’s a picture of you next door. They took it before you arrived.”'];
        }
        return ['Cedar River  /  555-0911',knows?'The line opens after ten. Try waiting on the bench by the video store.':'A voice whispers, “Read the ticket. The red car.” Then the quarters fall back out.'];
      }
      if (id==='record' && journeyLog.read) return ['Side B','Gost left the case under the counter for you.'];
      if (id==='register') {
        sound?.sale();
        return ['Customer 0911  /  No balance',returns.progress.active?returns.hint():found?'Kit developed the print. The register says you paid tomorrow. Show Gost.':call?'Envelope 911 ready at the photo shop. The pickup signature matches yours.':'There are two rentals on this account. They were checked out twenty-seven years apart, on the same night.'];
      }
      if (id==='slot') {
        sound?.shelve();
        return ['Returns  /  Found inside',journeyLog.ending?returns.hint()||'One more errand. Read the ticket on the red car.':knows?'A note in a seven-year-old’s writing. “Dad, when it rings this time, please answer.”':'A film can runs against your fingers. On the lid someone has written TRE 911. It’s the plate outside.'];
      }
      if (id==='dial') {
        sound?.knockOn();
        return ['Stockroom clock  /  '+label().split(' · ')[0],call?'The minute hand shivers. Two knocks come from the photo shop.':'A pinhole in the glass. Stand here and the hands frame the bridge through the window.'];
      }
      if (id==='tapes') return ['Returns  /  9 cases',knows
        ? 'A Super 8 reel inside the last case. Hold it to a lamp. Frame by frame, you reach under the wiper. The camera’s inside the car.'
        : 'The last tape is labelled “Top rentals of the 2000s.” Just like the wall. The return slip says October 1999. In the rewind window, a strip of red paint.'];
      if (id==='taxi') {window.GosterMotors?.receive?.();sound?.street?.('tune');return ['Cab 420  /  $19.99','The fare is frozen. Dispatch calls for a pickup from the bridge. “Just a kid. He has a camera.”'];}
      if (id==='wagon') return ['Volvo  /  back seat','A mitten and an empty film cartridge. There’s a circle in the fog on the glass, just high enough for a child to see out.'];
      if (id==='pickup') return ['County roads  /  lost property','Old bolts in a paint tin. Two of them have polished grooves where they used to knock together.'];
      if (id==='coupe') return ['Service due  /  10 31 99','The mileage reads 27. Every invoice in the glove box is for water damage.'];
      if (id==='hardware') return ['Key cutting  /  While you wait','One key still hanging. A little red plastic tag says SIDE B. It looks just like the one in your pocket.'];
      if (id==='pizza') return ['A booth for two','One slice is missing. The napkin says “Kit, look into the camera just once so I can remember you.”'];
      if (id==='taco') return ['Order 27  /  To go','Two paper cups tied with red thread. A child’s telephone. Someone on the other side has drawn a bridge in ketchup.'];
      if (id==='tower') return ['Cedar River Plaza  /  est. 1986',found?
        'Envelope 911 is crossed out. The pickup signature is yours. Under it, a new instruction. “Show Gost the print.”':
        call?'The night clerk left a blue tick beside Kodak. “911 ready. Pickup any hour.”':
        'Someone scratched a message by the photo shop. “911. Check the red car. Answer the payphone between 10 pm and 6 am.”'];
      if (id==='bridge') return ['DOT  /  River crossing','No through traffic. The detour adds twenty-seven miles. An old coupe cuts two tracks in the moss.'];
      if (id==='press' && journeyLog.ending==='warn') return ['Monday  /  Nov 1','Last car takes detour. All safe. Page B6 is here now. You are in the picture.'];
      if (id==='press') {
        sound?.slide();
        return ['Sunday  /  October 31, 1999','Cedar River bridge still out. Trooper swears he saw a red coupe cross it last night. Page B6 is missing.'];
      }
      if (id==='photo') {
        sound?.lift();
        if (call) {
          found=true;journeyLog.remember();
          return ['Envelope 911  /  Show Gost','It’s you, at the payphone. On the back, in Gost’s hand, “First friend I made here.” A key to his radio falls out.'];
        }
        return ['Kodak  /  Pickups','A single envelope for TRE 911. The clerk needs a call from the owner first.'];
      }
      const citizen=towns.find(n=>n.name===id);
      if(citizen){
        citizen.chat=seconds+6.8;
        citizen.addressed=seconds;
        const answer=()=>{
          const again=citizen.spoken;citizen.spoken=true;
        if(id==='mill')return ['Annie  /  North Bend Woolen Mills',found?'“Turn the print sideways. You see the line in the sky? That’s the crease from his wallet. He carried that thing for years.”':
          again?'“Try the soap counter. My sister pinned a note on the board above the machines.”':'“His dad used to bring one tiny sock in a bag. Twice a week. Always paid for a full load.”'];
        if(id==='dj')return ['Jules  /  Tower Records',call?'“There’s silence after the dial tone. Put on the headphones. You’ll hear a second person holding their breath.”':
          again?'“Ask for the test pressing. If the needle sticks, leave it. That groove is all we have of him.”':'“I cut a record for Gost once. Didn’t have any music on it. He wanted the room before the band walked out.”'];
        return ['Sam  /  Night Run Club',knows?'“I know that plate. Had the fastest time across the bridge. Twenty-seven years. I beat him on foot.”':
          again?'“If the phone rings twice I start running. I can get to the store before the third one.”':'“You hear that bell? I’m the one who pulled the wire out. Two summers ago.”'];
        };
        const reply=answer();
        citizen.speech=reply[1];return reply;
      }
      if(id==='clipping')return ['The River Record  /  Oct 31, 1999',
        'The headline says the bridge reopened. In red pencil, somebody wrote “2026? Call Kit.” The ink still comes off on your thumb.'];
      if (id==='rider') {
        sound?.knockOn();
        return ['The driver',knows?'“When I was little, I watched that car roll in. Gost hasn’t aged a day.”':'“You’re new here. If it rings after ten, let it ring.”'];
      }
      if(id==='cafeNote')return ['Shift change  /  11:58','Two drips. One black, one with milk. Paid in advance. The pickup name is a license plate.'];
      if(id==='steam'){
        sound?.street?.('steam',.86,1,16.015,14.601);
        return ['Double shot','Steam clouds the service window. Someone drew a map in the condensation, a line from here to pump three.'];
      }
      if(id==='pump'||id==='pump4') {
        sound?.knockOn();
        if(id==='pump4')return ['Pump 04  /  No sale','The meter reads zero. Beneath the nozzle is a clean outline in the dust, the size of a photograph. Try the pump with the red handle.'];
        return ['Last sale  /  8.992 gallons','Twelve dollars and forty cents. No car in the bay. The paper trail leads to the counter inside Food Mart.'];
      }
      if(id==='roadSlip'){
        sound?.slide();return ['Food Mart  /  Pump 03','A full tank for a car with twenty-seven miles on the odometer. Paid with the same number as your rental account. The cashier has drawn a little star over the cold drinks.'];
      }
      if(id==='freezer'){
        sound?.street?.('echo');return ['Cold drinks','For three seconds the compressor stops. A voice on the other side of the wall counts down. You know when it reaches zero before you hear the bell.'];
      }
      if (id==='espresso') {
        sound?.street?.('service');
        if(hour<6||hour>=19)sound?.street?.('grinder',.58,1,16.5,13.2);
        return hour>=6 && hour<19 ? ['Drive-through  /  $1.25','Double drip, sleeve on the house. “Gost still owes me two tapes and a ride to Seattle.”']:['Back at six','Someone’s still grinding beans in there.'];
      }
      if (id==='laundry') {
        sound?.knockOn();return atDryer
          ? ['Maytag  /  Dryer 03','There’s a groove in the rubber seal. Just wide enough for a strip of film.']
          : ['Maytag  /  25¢','Third dryer from the front. A red thread is caught in the door.'];
      }
      if (id==='gum') {
        sound?.street?.('gum',.73,1,2.18,26.95);return ['25¢  /  '+['Sour apple','Blue raspberry','Cinnamon'][flavour++%3],'Your quarter comes back warm. It’s dated 2026.'];
      }
      sound?.street?.(id==='soda'?'can':'tune');
      const titles=Object.values(shelved||{}).flat().filter(m=>m?.title && (!m.year || Number(m.year)<=1999));
      const pick=titles[playlist++%titles.length];
      return [id==='record'?'Tower Records  /  Staff soundtrack':(drink||'Ice cold')+'  /  Under the tab',pick?'Tonight’s double feature starts with '+pick.title+'.':'Side B is just the sound of rain on a metal roof.'];
    }
    return {vehicle, dress, wait,update,blocked,hit,act, resolve, filming,occupied,
      customers:towns,
      get drink(){return vending?.drink;},
      develop, memory:()=>journeyLog.remember(),
      ticket(draw) { stamp=draw; if (journeyLog.ending) stamp?.(journeyLog.receipt(false)); },
      get ending() {return journeyLog.ending;},
      get slotSide(){return slotSide;},
      get read() {return journeyLog.read;},
      get trail() {return returns.progress;},
      prompt:id=>screeningPrompt(id)||staff?.prompt(id)||returns.prompt(id),
      atStaff:staff?.blocked,
      get needsPrint(){return !!(festival?.rig.visible&&call&&cast&&!evidence&&festival.phase==='playing');},
      get screening(){return returns.screening;},
      atScreen,screenSeat,
      get checkout(){return staff?.checkout;},
      hint() {return returns.hint();},
      get chapter() {return found?'print':call?'call':knows?'ticket':'';},
      get hour() {return hour;},
      get wet() {return showers.value;},
      get ready() {return loaded;},
      get recommended() {return journeyLog.read?journeyLog.receipt(false)?.film:null;},
      get state() { return {hour, label:label(), trail:returns.progress, seconds, route, loaded, open:weather(hour).open, car:car&&{...car}, pedestrians:towns.filter(p=>p.next<0).length+(rider?1:0)}; }};
  }
  window.GosterCedarRiver = {create, returnFace, weather, journey, instruments, rearTravel, powertrain, approachRate, bounds, prompts, road, crossing, phoneHours, doorPose};
})();
