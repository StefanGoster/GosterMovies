/* The cassette in the glove box. Staged entirely on the live Cedar River road. */
(() => {
  'use strict';
  const lines = [
    [1.0,3.64,'c58abaf9','Rain gets into everything.'],
    [4.06,7.24,'1cf70bcf','Even the parts you swear you forgot.'],
    [7.85,10.68,'32990dad','That bridge went down in ninety-nine.'],
    [11.6,14.38,'a65acf9e','My tires were still wet from crossing it.'],
    [17.46,20.58,'01bead3c','Gost’s car. With my keys in my pocket.'],
  ];
  // Keep a single timebase for camera motion, gauges and engine pitch.
  // Blend the two rate changes inside the parking shot over a full second.
  function routeAt(t) {
    const scale=(9.52-2.89)/9.52;
    if(t<3.9)return 2.89+t*.42*scale;
    if(t<7.6)return 2.89+(1.638+(t-3.9)*.4)*scale;
    const u=t-7.6, bend=(9.52-3.118)/.94;
    const ramp=x=>x<-.5?0:x>.5?x:.5*(x+.5)**2;
    return Math.min(14.14,2.89+(3.118+.94*u)*scale+.94*(1-scale)*ramp(u-bend)+.43*ramp(u-6.9));
  }
  function build({THREE:T,scene,own,texture,light,element,shell,sound,river,listen,skip,browse}) {
    const frame=element('div','cedar-movie'), supers=element('div','cedar-titles');
    const location=element('div','cedar-location','Cedar River, WA  •  October 31, 2026');
    const line=element('div','cedar-voice'), leave=element('button','cedar-cut','Skip to arrival  ›');
    const cases=element('button','cedar-browse','Browse movies');
    leave.type=cases.type='button';
    supers.append(element('small','','GOSTLUM   /   A GOSTBUSTERS STORY'),element('strong','','SIDE B'),element('span','','THE LAST RETURN'));
    line.setAttribute('aria-live','polite');
    frame.hidden=true;
    frame.append(location,supers,line,leave,cases);shell.append(frame);
    listen(leave,'click',skip);
    listen(cases,'click',browse);
    const lens=new T.PerspectiveCamera(62,1,.044,144);
    const facing=new T.Vector3();
    scene.add(lens);
    const road=new T.Group();scene.add(road);
    // Narrow riveted steel through-truss on the old highway.
    const cube=own(new T.BoxGeometry(1,1,1));
    const steel=own(new T.MeshStandardMaterial({color:0x283537,metalness:.53,roughness:.39}));
    const rail=own(new T.MeshStandardMaterial({color:0x818480,metalness:.51,roughness:.53}));
    const marker=own(new T.MeshBasicMaterial({color:new T.Color(1.8,.49,.048)}));
    const groups=new Map();
    function beam(mat,x,y,z,w,h,d,tilt=0) {
      const node=new T.Object3D();
      node.position.set(x,y,z);node.scale.set(w,h,d);node.rotation.z=tilt;
      node.updateMatrix();
      if(!groups.has(mat)) groups.set(mat,[]);
      groups.get(mat).push(node.matrix);
    }
    for (const z of [14.18,20.82]) {
      for(const y of [.19,.59,4.56])beam(y===.59?rail:steel,49,y,z,21,.145,.18);
      for(let i=0;i<6;i++) {
        const x=39+4*i;
        beam(steel,x,2.25,z,.208,4.7,.24);
        beam(rail,x,.58,z,.23,1.15,.26);
        beam(marker,x+.13,.77,z,.028,.11,.14);
        if(i!==5)beam(steel,x+2,2.43,z,.157,5.68,.147,(i%2?-1:1)*.7854);
        for(const y of [.22,.93,4.43])beam(steel,x,y,z,.29,.18,.31);
        if(z<17) beam(steel,x,4.55,17.5,.21,.24,6.8);
      }
    }
    for(const [mat,items] of groups) {
      const pieces=own(new T.InstancedMesh(cube,mat,items.length));
      items.forEach((item,i)=>pieces.setMatrixAt(i,item));road.add(pieces);
    }
    const plate=own(new T.MeshStandardMaterial({map:texture(768,384,(c,w,h)=>{
      c.fillStyle='#154938';c.fillRect(0,0,w,h);
      c.strokeStyle='#e1dac7';c.lineWidth=12;c.strokeRect(12,12,w-24,h-24);
      c.fillStyle='#f7f0e5';c.font='700 94px Arial';c.textAlign='center';
      c.fillText('Cedar River',384,146);c.font='bold 56px Arial';c.fillText('ELEV   328   FT',384,249);
      c.font='bold 33px Arial';c.fillText('BRIDGE  7     •     1961',384,322);
    }),emissive:'#192223'}));
    const legend=new T.Mesh(own(new T.PlaneGeometry(2.3,1.15)),plate);
    legend.position.set(37,1.89,13.37);legend.rotation.y=1.48;road.add(legend);
    for(const z of [12.6,14.08]) {
      const pole=new T.Mesh(cube,rail);pole.scale.set(.069,2.28,.069);pole.position.set(36.92,1.04,z);road.add(pole);
    }
    // The crossing belongs to the memory and vanishes when the tape stops.
    let shifted=false;
    let warmUp=0, cabin, running=false, last=0, t=0, previous=-1, playing=null, cooling=0;
    road.visible=false;
    function hush() {
      if(playing) { playing.pause();playing=null; }
    }
    function start() {
      if(running)return;
      if(!cabin) {cabin=window.GosterCabin.create({THREE:T,own,texture,light});lens.add(cabin.group);}
      running=true;warmUp=0;last=t=0;previous=-1;cooling=0;
      frame.hidden=false;shell.classList.add('cedar-playing');
      road.visible=true;lens.visible=true;
      sound?.soften(true);sound?.street?.('tune',.3);
    }
    function stop() {
      if(!running)return;
      running=false;hush();
      // Leaving a camera attached to the seat is a cut, not a door slam.
      if(cabin.group.visible) placeListener(false);
      sound?.soften(false);river.filming(null,false);
      lens.visible=road.visible=false;frame.hidden=true;
      shell.classList.remove('cedar-playing');
    }
    listen(document,'visibilitychange',()=>{if(document.hidden)hush();last=0;});
    function placeListener(inside) {
      lens.getWorldDirection(facing);
      sound?.place?.(lens.position.x,lens.position.z,Math.atan2(-facing.x,-facing.z),inside,true);
    }
    function shoot(now,aspect) {
      if (!warmUp) warmUp=now;
      const early=!river.ready && now-warmUp<10000;
      t+=last&&!early?Math.min(.14,(now-last)*.001):0;last=now;
      if (early) {
        location.textContent='GOSTBUSTERS VIDEO CLUB    /    DECK 02';
        location.style.zIndex=2;
      } else {
        location.textContent='Cedar River, WA  •  October 31, 2026';
        location.style.zIndex=0;
      }
      const idx=lines.findIndex(([a,b])=>t>=a&&t<b);
      if(idx!==previous) {
        previous=idx;hush();line.textContent=idx===-1?'':lines[idx][3];
        if(idx!==-1 && sound?.on) {
          playing=new Audio('/lot/h-'+lines[idx][2]+'.ogg');playing.volume=.85;
          playing.play().catch(()=>{});
        }
      }
      if (!sound?.on) hush();
      const clamp=v=>Math.max(0,Math.min(1,v));
      location.style.opacity=early?1:clamp((t-.25)*2)*clamp((4-t)*2);
      supers.style.opacity=clamp((t-20.56)*1.45);
      frame.classList.toggle('cedar-credit',t>=20.58);
      line.hidden=idx===-1;
      // A bridge, the driver's seat, roadside compression, the turn,
      // then a match cut from the mystery slip to the light over the store.
      const route=routeAt(t);
      const car=window.GosterCedarRiver.journey(route);
      const velocity=window.GosterCedarRiver.instruments(route)*(routeAt(t+.01)-routeAt(t-.01))/.02;
      const power=window.GosterCedarRiver.powertrain(route,velocity);
      if(route<7.02)shifted=false;
      else if(!shifted&&route<7.71){shifted=true;sound?.street?.('downshift',.63);}
      if(t>=cooling){
        if(t<16)sound?.street?.('engine',.55*power.load,.39+power.rpm*.39);
        if(t>=13&&t<13.92)sound?.street?.('horn',.6);
        cooling=t+.851;
      }
      const inside=(t>=3.9 && t<7.6)||(t>=11.2 && t<17.96);
      river.filming(route,inside);
      cabin.group.visible=inside;
      lens.aspect=aspect;
      const narrow=aspect<1;
      function shot(fov,x,y,z,tx,ty,tz) {
        lens.fov=fov+(narrow?12:0);lens.position.set(x,y,z);lens.lookAt(tx,ty,tz);
      }
      if (t<3.9) {
        shot(35,39.43,.64+t*.088,20.18-t*.036,car.x,1.19,car.z);
      } else if (inside) {
        const dir=car.yaw, ahead=Math.cos(dir), left=Math.sin(dir), shake=.006*Math.sin(t*12)*(1-clamp((t-15)/2));
        const x=car.x-.28*left, z=car.z-.28*ahead;
        shot(62,x,1.129+shake,z,x+ahead*9,1.46,z-left*9);
        cabin.update(t,velocity,car.steer,car,river.wet,power.rpm);
      } else if(t<11.2) {
        // Track the driver's window in car-local metres so neither mirror
        // nor pillar wipes across the speaker as the road bends.
        const c=Math.cos(car.yaw),s=Math.sin(car.yaw),along=.71-(t-7.6)*.124;
        shot(27,car.x+along*c-1.94*s,1.19+.037*Math.sin(t-7.6),car.z-along*s-1.94*c,
          car.x+.223*c-.37*s,1.07,car.z-.223*s-.37*c);
      } else if(t<20.58) {
        const u=t-17.96;
        shot(29,2.65-.31*u,1.58-.10*u,10.27+.16*u,1.14,.851,12.39);
      } else {
        const u=t-20.58;
        shot(51,4.3+.3*u,1.19+.12*u,16.42+.14*u,0,2.1,8.3);
      }
      lens.updateProjectionMatrix();lens.updateMatrixWorld();
      placeListener(inside);
      frame.style.setProperty('--cut',Math.max(1-clamp(t*1.5),clamp((t-24.75)*1.47)));
      return t<25.5 ? lens : null;
    }
    return {start,stop,shoot,get running(){return running;},get at(){return t;}};
  }
  window.GosterOpening={build,routeAt};
})();
