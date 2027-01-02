// Shared by the local displays and the Settings window. Old profiles keep
// their existing choices. Defaults cover only missing or unsupported keys.
(()=>{
  'use strict';
  const rooms={reading:'After Hours',kowloon:'Kowloon',dossier:'Case Files',north:'Northern Lights',cirrus:'Cloud Nine',punchline:'Laugh Track'};
  const names={classic:'Classic',deck:'Cassette',vinyl:'Turntable',room:'Room only',auto:'Automatic'};
  const fonts={
    Cambria:['Cambria,Georgia,serif',400,'-.062em'],
    'Segoe Display':['"Segoe UI Variable Display","Segoe UI",sans-serif',520,'-.074em'],
    'Palatino':['"Palatino Linotype",serif',400,'-.07em'],
    'Bahnschrift':['Bahnschrift,sans-serif',450,'-.05em'],
    'Consolas':['Consolas,monospace',400,'-.087em'],
    'Georgia':['Georgia,serif',400,'-.065em'],
    'Segoe Light':['"Segoe UI Light","Segoe UI",sans-serif',300,'-.054em'],
    'Constantia':['Constantia,serif',400,'-.051em'],
  };
  const itinerary=['teton','fuji','giza','picchu','amalfi','matterhorn'];
  const original=itinerary.join(',');
  const world=!!(window.gosterWorld||window.gosterFeatures?.world);
  if(world)itinerary.push('bled','milford','goreme','valley','halong','reine');
  const landmarks={teton:'Grand Teton',fuji:'Mount Fuji',giza:'Giza',picchu:'Machu Picchu',amalfi:'Positano',matterhorn:'Matterhorn',
    bled:'Lake Bled',milford:'Milford Sound',goreme:'Göreme',valley:'Monument Valley',halong:'Hạ Long Bay',reine:'Reine'};
  const choices=['smooth','120','90','60','30','still'];
  const defaults={layout:'auto',calendar:true,clock:true,clock24:false,seconds:false,lamp:true,
    showmedia:false,speed:'smooth',room:'reading',font:'Segoe Display',shortcuts:true,models:true,
    captions:false,alcove:true,passage:true,windowShelf:false,black:false,idle:true,curtain:true,wires:true,weather:true,
    sky:'home',daylight:'here',timber:'walnut',couch:false,lava:true,
    expanded:world,route:itinerary.join(','),savedRoute:'',dwell:'144'};
  const key=portrait=>'desk-options-'+(portrait?'portrait':'wide')+'-v2';
  function normalize(saved){
    const p={...defaults};
    for(const k of Object.keys(p))if(typeof saved?.[k]===typeof p[k])p[k]=saved[k];
    for(const [k,list] of Object.entries({room:rooms,font:fonts,layout:names}))
      if(!Object.hasOwn(list,p[k]))p[k]=defaults[k];
    if(!['home','route','clear','cloud','fog','rain','shower','snow'].includes(p.sky))p.sky='home';
    if(!['here','local','noon','dusk','night'].includes(p.daylight))p.daylight='here';
    if(!['walnut','smoke','oak'].includes(p.timber))p.timber='walnut';
    if(!choices.includes(p.speed))p.speed=defaults.speed;
    if(!['24','72','144','288'].includes(p.dwell))p.dwell=defaults.dwell;
    // Upgrade the original All stops preset once. A custom selection
    // or a subsequent deliberate return to just these six stays intact.
    if(world&&!saved?.expanded&&p.route===original)p.route=defaults.route;
    p.expanded=world;
    const route=p.route.length<=110?p.route.split(',').filter(x=>itinerary.includes(x)):[];
    p.route=route.length?[...new Set(route)].join(','):defaults.route;
    // A custom itinerary survives a detour to a single view or All stops.
    // Keep only identifiers in this build. Paths and unknown IDs are dropped.
    const selected=p.route!==defaults.route&&p.route.includes(',')?p.route:p.savedRoute;
    const savedStops=selected.length<=110?[...new Set(selected.split(',').filter(x=>itinerary.includes(x)))]:[];
    p.savedRoute=savedStops.length>1&&savedStops.join(',')!==defaults.route?savedStops.join(','):'';
    return p;
  }
  function read(portrait){
    try{return normalize(JSON.parse(localStorage.getItem(key(portrait))));}
    catch{return normalize();}
  }
  function save(portrait,patch){
    const p=normalize({...read(portrait),...patch});
    localStorage.setItem(key(portrait),JSON.stringify(p));
    return p;
  }
  window.gosterOptions={rooms,fonts,names,choices,itinerary,landmarks,defaults,key,normalize,read,save};
})();
