/* Cedar River employees share the pedestrian skeleton and keep individual shifts. */
(()=>{
  'use strict';
  const people=[
    ['Lou','Pizza Hut',.967,.97,['#852622','#323034','#241f19','#efc29e'],
      'Three larges, no onions. Your boy drew a map on the box and wouldn’t let me fold it.',
      'That box on the side table? Check the lid before you go.',
      'He sent a slice back for the projectionist. Cold by now, but I kept it warm as long as I could.'],
    ['Cory','Taco Time',1.004,1.028,['#266350','#23303c','#d89e45','#f3d3b3'],
      'Dinner for two, two hours apart. First the father, then the boy. Both ordered for the other one.',
      'Try the high scores by the window. See who’s been using your quarters.',
      'Two chairs, right? I’ve got two burritos wrapped in foil. They’ll keep till the credits.'],
    ['Pip','Tower Records',.955,1.02,['#75212b','#3a3d45','#29202e','#e5b999'],
      'All our tapes have two sides. The one he left spins for six seconds before anybody breathes.',
      'Flip the record here. Kit left the sleeve in the bins, but he put the needle down himself.',
      'I hear the scissors every time the reel goes round. Funny what a microphone keeps.'],
    ['Val','Maytag Laundry',.97,.965,['#35667a','#313446','#c5b59b','#ffe3c6'],
      'Leave a coat on a chair and I’ll wash it. Leave it long enough and I’ll start to worry.',
      'Look in the folds on the table. Two tickets, same seat. Check the years.',
      'Tell Kit I got the river out of his coat. The number on the cuff stayed.'],
    ['Fran','Kodak 1 Hour Photo',1.013,1.046,['#ad7030','#2a3131','#793224','#e9b28e'],
      'I remember your roll. Every frame was dry except the one with the bridge.',
      'The last negative is still in the machine. It takes a moment to come through.',
      'There’s a red thumbprint in that corner. Whoever was holding the camera was shaking.'],
    ['Hank','Ace Hardware',.984,1.066,['#8e342f','#3b3742','#28384c','#d4a080'],
      'Two keys cut from one blank. I’d have charged him twice if it hadn’t been for the kid.',
      'There’s a yellow coat on the lost property board. Check the pocket.',
      'If the lamp ever dies, bring it here. I kept a spare for his father.'],
    ['Nora','Espresso hut',.954,1.006,['#224937','#3f312b','#bf8e71','#f5cdad'],
      'Gost takes his black. Kit used to ask me for an empty cup so he could blow across it, just like his dad.',
      'Use the bell at the window. You can still see his route in the steam.',
      'Two chairs, two cups. Everybody thinks I made the second one for Kit. It was for you.'],
    ['Art','Food Mart',1.018,1.034,['#264c74','#24252e','#c24f32','#ffcdb3'],
      'Somebody paid for pump three in quarters. I counted them twice. Same year on every one.',
      'The receipt’s still curled up on the counter. The last line isn’t mine.',
      'I saw the lamp catch from this window. For a second every moth in the lot headed east.'],
    ['Jo','Gostbusters',.948,1.047,['#284259','#44352f','#a08341','#ecba9a'],
      'I was putting the returns away when the phone rang. Gost ran out with the rewind key in his hand.',
      'Try the return slot. Sometimes there’s still a note inside the case.',
      'He always left the last tape halfway through. He wanted an excuse to watch the ending with his kid.']
  ];
  function create({T,scene,own,texture,plane,shade}){
    const tenants=window.GosterTenants,coffee=window.GosterCoffee;
    const angle=coffee.angle,c=Math.cos(angle),s=Math.sin(angle);
    const hut=(u,d)=>[coffee.x+u*c+d*s,coffee.z-u*s+d*c];
    // Each register faces +Z toward its cashier. Enter the real countertop
    // centre and height in the same frame as the corresponding till model.
    function till(i,u,d,y){
      const x=tenants.centre(i)-u,z=27.4+d;
      return [x+(i%4===0?-.18:.18),.112,z+.756,Math.PI,[x,y+.214,z+.134]];
    }
    const [hx,hz]=hut(.29,-.079);
    const [gx,gz]=hut(.123,-.61);
    const desks=[
      till(0,-.92,16,1.131),till(1,-.92,16,1.131),till(2,-1.47,16.16,1.131),
      [tenants.centre(3)-.51,.112,30.86,Math.PI,[tenants.centre(3)-.677,1.022,30.243]],
      till(4,.53,15.63,.965),till(5,-2.364,2.575,.961),
      [hx,.115,hz,angle,[gx,1.212,gz]],[32.535,.059,.715,Math.PI/2,[33.02,1.214,.531]],
      [-5.24,0,2.699,Math.PI,[-5.068,1.235,2.102]]
    ];
    const shifts=[...tenants.hours,[6,19],[0,24],[0,24]];
    const stations=desks.map(([x,y,z,yaw,point],i)=>{
      const [name,shop,size,build,fabric]=people[i];
      const shadow=new T.Mesh(plane,shade);
      shadow.name=shop+' • staff shadow';
      shadow.rotation.x=-Math.PI/2;shadow.scale.set(1.05,.72,1);
      shadow.position.set(x,y+.007,z);shadow.visible=false;scene.add(shadow);
      const badge=chest=>{
        // A laminate badge clipped beside the zip. Parent it to the animated
        // chest so that the corner follows each turn and reach.
        const map=texture(384,152,(p,w,h)=>{
          p.fillStyle='#e8dfc3';p.fillRect(0,0,w,h);
          p.fillStyle=fabric[0];p.fillRect(0,0,w,53);
          p.fillStyle='#fff5dd';p.font='bold 36px Arial';p.textAlign='center';
          p.fillText(shop.toUpperCase(),w*.5,40,w-22);
          p.fillStyle='#242123';p.font='italic bold 80px Georgia';p.fillText(name,w*.5,129,w-36);
        });
        const plaque=new T.Mesh(own(new T.BoxGeometry(.086,.034,.003)),
          own(new T.MeshStandardMaterial({map,roughness:.43})));
        plaque.name=name+' • badge';plaque.position.set(.103,.044,.1165);
        plaque.rotation.set(-.09,.32,-.039);
        chest.add(plaque);
      };
      const slot='shop '+name;
      return {x,y,z,yaw,point,size,shop,name,i,id:'staff'+i,shadow,shown:false,
        context:{slot,costume:i+5,build,badge,staff:true,fabric,rain:0},visits:0,turn:0,
        next:0,task:0,until:0};
    });
    const sample=new T.Vector3();
    function update(cast,pos,seconds,hour,dt,still){
      if(!cast)return;
      const room=tenants.here(pos.x,pos.z);
      for(const a of stations){
        const {i,x,y,z,yaw,size,context,shadow,point}=a;
        const [open,close]=shifts[i];
        const dx=pos.x-x,dz=pos.z-z,range=Math.hypot(dx,dz);
        const visible=i<6?room===i||room<0&&Math.abs(dx)<4.3&&pos.z>23&&pos.z<27.4:
          i===8?Math.abs(pos.x)<8&&Math.abs(pos.z)<8.45:range<12;
        // Leave a late shopper free to walk away before a new shift begins.
        // A clerk still serving the customer stays until both are out of sight.
        if(!visible||!a.shown&&(hour<open||hour>=close||range<.49)||
          (hour<open||hour>=close)&&range>6){
          a.shown=shadow.visible=false;continue;
        }
        if(!a.shown){a.next=seconds+1.1+.51*(i%5);a.task=0;a.turn=0;}
        const talking=seconds<a.until&&range<3.3;
        const diff=Math.atan2(dx,dz)-yaw;
        const turn=Math.atan2(Math.sin(diff),Math.cos(diff));
        if(seconds>=a.next&&!talking&&point){
          a.task=seconds;a.next=seconds+10.2+(i*1.745+seconds*.13)%6;
        }
        // Reach for three keys, pause to read the display, then serve the line.
        const elapsed=a.task?seconds-a.task:0;
        const work=talking||elapsed>7.72?0:elapsed;
        a.work=work;
        // Face the doser behind the hatch before touching it. Never
        // sweep Nora's arm across the customer during the half turn.
        const preparing=i===6&&work>0&&work<6.95;
        const request=talking?Math.max(-1.72,Math.min(1.72,turn)):
          preparing?Math.PI:work>0?0:.14*Math.sin(seconds*.91+i);
        a.turn+=Math.max(-dt*2,Math.min(dt*2,request-a.turn));
        context.still=still;context.talking=talking;context.remaining=a.until-seconds;
        context.visible=range<3.1;
        if(point){
          const phase=Math.max(0,Math.min(3,(work-2.72)*1.54));
          const axis=i===7?2:0;
          context.target=point.slice();
          context.target[1]+=.026*Math.sin(phase*Math.PI)**2;
          if(i!==6)context.target[axis]+=(i===7?.042:.0332)*Math.floor(phase+.5);
        }
        a.shown=shadow.visible=!!cast.person([1,0,3,2][i%4],x,y,z,yaw+a.turn,0,0,false,
          size,seconds+i*.713,0,-1,work,context);
      }
    }
    function hit(ray,reach){
      const o=ray.origin;
      for(const {shown,i,id,x,y,z,size} of stations){
        if(!shown||i<6&&tenants.here(o.x,o.z)!==i)continue;
        if(i===7&&o.x<31.64)continue;
        if(i===6){
          const u=(o.x-coffee.x)*c-(o.z-coffee.z)*s,d=(o.x-coffee.x)*s+(o.z-coffee.z)*c;
          // Restrict the exterior conversation to the open serving hatch.
          if(d>.93){
            const at=.29+(u-.29)*(1.009/(d+.079));
            if(at<.01||at>.93)continue;
          }else if(d<-.95||u< -1.4||u>1.45&&Math.abs(d)>.56)return '';
        }
        for(const h of [1.676,1.467]){
          sample.set(x,y+h*size,z);
          if(sample.distanceTo(o)<Math.min(2.44,reach)&&ray.distanceSqToPoint(sample)<.181**2)
            return id;
        }
      }
      return '';
    }
    function find(id){return stations.find(a=>a.id===id&&a.shown);}
    function prompt(id){
      const a=find(id);return a?'Talk to '+a.name:'';
    }
    function act(id,seconds,screening){
      const a=find(id);if(!a)return null;
      for(const other of stations)other.until=-1;
      const line=people[a.i][screening&&a.visits%3===0?7:5+a.visits%2];
      a.visits++;a.context.speech=line;a.until=seconds+1.03+line.length*.043;
      a.next=a.until+1.77;a.task=a.work=0;
      return [a.name+'  /  '+a.shop,'“'+line+'”'];
    }
    const blocked=(x,z)=>stations.some(a=>a.shown&&Math.hypot(x-a.x,z-a.z)<.43);
    function rewind(){
      for(const a of stations){a.task=a.visits=a.until=0;a.shown=a.shadow.visible=false;}
    }
    function ring(seconds){
      const nora=stations[6];
      if(nora.shown){
        nora.task=0;nora.next=seconds+2.4;nora.until=seconds+2.3;
        nora.context.speech='Double drip. Sleeve on the house.';
      }
    }
    return {update,blocked,hit,act,prompt,rewind,ring,
      get checkout(){const art=stations[7];return art.shown?art.work||0:0;}
    };
  }
  window.GosterStaff={create};
})();
