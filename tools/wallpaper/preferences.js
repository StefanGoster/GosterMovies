// All changes go to this PC. This page never opens the network, launches
// programs or receives cover data, window titles or the user's music.
(()=>{
  'use strict';
  const host=location.origin==='https://desktop.goster.invalid'&&window.chrome?.webview;
  if(!host)return;
  const caps=window.gosterFeatures,prefs=window.gosterOptions;
  const $=id=>document.getElementById(id),body=$('body');
  const tabs=['wide','seat','apps'];
  const places={
    teton:['Grand Teton','Wyoming','Sunset on the water with a passing sailboat and a lighthouse.'],
    fuji:['Mount Fuji','Japan','Autumn maples, a lakeside pagoda and gates on the water.'],
    giza:['Giza Plateau','Egypt','Follow the palms and sandy terraces past the three pyramids.'],
    picchu:['Machu Picchu','Peru','Mountain mist drifts between the terraces as the train crosses the valley.'],
    amalfi:['Amalfi Coast','Italy','Watch sailboats pass the warm hillside villages and tiled domes.'],
    matterhorn:['Matterhorn','Switzerland','Cable cars pass snow-covered chalets in the last light.'],
    bled:['Lake Bled','Slovenia','A wooden pletna crosses the lake below the island bell tower.'],
    milford:['Milford Sound','New Zealand','Look for Mitre Peak between the cliffs of Piopiotahi.'],
    goreme:['Göreme','Türkiye','Drift past the sunrise balloon flights over Cappadocia.'],
    valley:['Monument Valley','Arizona & Utah','Follow the desert floor below the Mittens and Merrick Butte.'],
    halong:['Hạ Long Bay','Vietnam','Sail past the cliffs and islands of the Gulf of Tonkin.'],
    reine:['Reine','Norway','Red fishing cabins beneath the northern lights in Lofoten.']
  };
  const addons={
    dock:['Top dock','Hover over the top edge of the left display. The dock stays hidden if an app covers any part of its strip.'],
    hideMissing:['Hide unavailable shortcuts','Skip broken links in the top dock. Turn this off to see them again. Your original shortcuts stay intact.'],
    bar:['Extra app switcher','Show an extra strip of running apps above the Windows taskbar. Leave this off for the Windows taskbar alone.'],
    all:['All apps in Start','Show the app list below your Windows pins. Turning this off leaves your pins in place.']
  };
  const hint='Point at any setting to see what it does.';
  const issued=new Map(),stats={};
  const channel=typeof BroadcastChannel==='function'?new BroadcastChannel('goster-display-status'):null;
  let seq=0,info={},tab='',cfg,combine=false,options={},busy=false,starting=true,lastReset=0;
  function request(data){
    return new Promise((resolve,reject)=>{
      const ticket=++seq;
      const timer=setTimeout(()=>{issued.delete(ticket);reject(Error('timeout'));},10500);
      issued.set(ticket,message=>{
        clearTimeout(timer);issued.delete(ticket);
        if(message.error)reject(Error('setting'));else resolve(message.result||{});
      });
      host.postMessage(JSON.stringify({seq:ticket,data}));
    });
  }
  const el=(tag,cls='',txt='')=>{
    const n=document.createElement(tag);
    if(cls)n.className=cls;
    if(txt)n.textContent=txt;
    return n;
  };
  function help(t=hint,failure=false){
    $('help').textContent=t;
    $('help').toggleAttribute('data-error',failure);
  }
  function button(text,tip,action,key,active){
    const b=el('button','',text);
    b.dataset.help=tip;
    b.id='set-'+key;
    b.onclick=action;
    if(typeof active==='boolean')b.setAttribute('aria-pressed',String(active));
    return b;
  }
  function group(label,id,values,selected,change){
    const g=el('div','group');
    g.setAttribute('role','group');g.setAttribute('aria-label',label);
    for(const [key,label,tip] of values){
      const b=button(label,tip,()=>change(key),id+'-'+key,key===selected);
      g.append(b);
    }
    return g;
  }
  function row(label,control,tip,description,parent=body){
    const line=el('div','row'),text=el('div','label');
    line.dataset.help=tip;
    text.append(el('h2','',label));
    if(description)text.append(el('small','',description));
    line.append(text,control);parent.append(line);return line;
  }
  function edit(patch,target=tab){
    if(!['wide','seat'].includes(target))return;
    try{cfg=prefs.save(target==='seat',target==='wide'&&patch.route?{...patch,passage:true}:patch);redraw();}
    catch{help('Windows couldn’t save this change. The previous setting is still in use.',true);}
  }
  function toggle(label,id,tip,enabled=cfg[id],action=()=>edit({[id]:!enabled})){
    const b=button('',tip,action,id,!!enabled);
    b.setAttribute('aria-label',label);b.className='switch';
    return b;
  }
  function legend(title,desc){
    const line=el('div','legend'),text=el('div');
    text.append(el('h1','',title));
    if(desc)text.append(el('span','detail',desc));
    const actions=el('div','actions');
    line.append(text,actions);body.append(line);
    return actions;
  }
  function list(label,name,values,tip){
    const select=el('select');select.id='set-'+name;select.dataset.help=tip;
    select.setAttribute('aria-label',label);
    for(const [value,name] of values)select.add(new Option(name,value));
    select.value=cfg[name];select.onchange=()=>edit({[name]:select.value});
    row(label,select,tip);
  }
  function live(){
    const s=stats[tab],d=info[tab],r=$('live'),zone=$('current');
    if(!s||!d||!r)return;
    const stopped={hidden:'Covered',paused:'Paused',away:'Away',game:'Game',movie:'Movie',static:'Still',resting:'Resting',fullscreen:'Full screen',poster:'Still'};
    const value=stopped[s.mode]||(+s.fps>0?Math.round(s.fps)+' fps':'');
    r.textContent=d.width+' × '+d.height+'   ·   '+d.hz+' Hz'+(value?'   ·   '+value:'');
    if(zone&&cfg.passage&&options.wide!==false&&Object.hasOwn(places,s.stop)&&cfg.route.split(',').includes(s.stop)){
      for(const stop of body.querySelectorAll('.stop[id^="set-stop-"]')){
        if(!s.error&&stop.id==='set-stop-'+s.stop)stop.setAttribute('aria-current','location');
        else stop.removeAttribute('aria-current');
      }
      zone.textContent=s.error?'This stop is unavailable. Continuing with the last view.':
        (combine?'Passing '+places[s.stop][0]+'   ·   ':'')+(combine?cfg.route.split(',').length+' stops in a loop':'One continuous view');
    }
  }
  if(channel)channel.onmessage=({data:s})=>{
    if(!s||!['seat','wide'].includes(s.side))return;
    stats[s.side]=s;live();
  };
  function speed(){
    const d=info[tab];
    const tip='Windows is driving this display at '+d.hz+' Hz. A higher target cannot add more visible frames. Auto follows the display up to 120 fps.';
    const values=[['smooth','Auto',tip],...['120','90','60','30'].map(n=>[n,n,
      (+n>d.hz?'This screen can show '+d.hz+' fps now. The '+n+' fps target is kept if its refresh rate increases.':
       'Aim for '+n+' frames per second here. A lower target reduces graphics work.')]),
      ['still','Still','Hold the scene still. The clock updates and the controls still work.']];
    const control=group('Frame rate','speed',values,cfg.speed,n=>edit({speed:n}));
    const r=row('Frame rate',control,tip,d.width+' × '+d.height+'   ·   '+d.hz+' Hz');
    r.querySelector('small').id='live';live();
  }
  function notice(){
    if(options[tab]!==false)return;
    const side=tab;
    const text='The wallpaper chosen on your player is active. Your saved wallpapers stay available in its menu.';
    const restore=button(busy?'Switching…':side==='wide'?'Use train':'Use built-in view',
      'Switch only this display back to Goster Home. Keep all saved wallpaper projects.',async()=>{
        if(busy)return;
        busy=true;redraw();
        try{
          const r=await request({op:'background',side});
          if(!r.local)throw Error('background');
          options[side]=true;
          if(caps.coach&&side==='wide')edit({passage:true},side);
          busy=false;redraw();
        }catch{busy=false;redraw();help('This display could not switch back. Try again from the player menu.',true);}
      },'restore');
    restore.className='accent';restore.disabled=busy;
    row('Saved wallpaper in use',restore,text,text).classList.add('notice');
  }
  function route(){
    const stops=cfg.route.split(',');
    const actions=legend('Train ride',combine?stops.length+' stops in a loop':'One continuous view');
    body.querySelector('.detail').id='current';
    if(!cfg.passage)actions.append(button('Start train','Use this train as the main wallpaper.',()=>edit({passage:true}),'start'));
    if(caps.trip){
      actions.append(group('Journey','play',[
        ['one','Single view','Keep one landscape in view for the whole ride. Choose a picture below.'],
        ['tour','Route','Choose your stops in order. Each change happens inside a tunnel.']
      ],combine?'tour':'one',mode=>{
        if((mode==='tour')===combine)return;
        combine=mode==='tour';
        if(combine&&cfg.savedRoute){
          edit({route:cfg.savedRoute});
          help('Your route is back. Numbers show the order of the stops.');
        }else if(combine){redraw();help('Choose another stop to add it to your route. Select it again to remove it.');}
        else edit({route:stops.includes(stats.wide?.stop)?stats.wide.stop:stops[0]});
      }));
      actions.append(button('All '+prefs.itinerary.length,'Travel through every landscape, then return to the first.',()=>{
        combine=true;edit({route:prefs.defaults.route});
      },'all-stops'));
    }
    if(combine&&caps.trip&&cfg.savedRoute){
      const saved=cfg.savedRoute!==cfg.route;
      const name=saved?'My route':'New route';
      const tip=saved?'Bring back your last custom route in its original order.':
        'Start at the current stop. Choosing a second stop saves a new route.';
      actions.append(button(name,tip,()=>{
        if(saved)edit({route:cfg.savedRoute});
        else edit({route:stops.includes(stats.wide?.stop)?stats.wide.stop:stops[0]});
      },saved?'saved-route':'new-route'));
    }
    const gal=el('div',caps.world?'gallery journey':'gallery');
    for(const id of caps.trip?prefs.itinerary:['teton']){
      const [title,country,desc]=places[id];
      const i=caps.trip?stops.indexOf(id):0;
      const tip=desc+(combine?(i<0?' Click to add this stop.':stops.length>1?' Click to remove it from the route.':' Choose a second stop to begin the route.'):'');
      const b=button('',tip,()=>{
        const next=!combine?[id]:i<0?[...stops,id]:stops.length>1?stops.filter(k=>k!==id):stops;
        edit({route:next.join(',')});
      },'stop-'+id,i>=0);
      b.className='stop';b.setAttribute('aria-label',title+(i>=0&&combine?', stop '+(i+1):''));
      const thumb='stop-'+id+'.jpg';
      if(caps.cards.includes(thumb)||caps.cards.includes('train.jpg')&&id==='teton'){
        const image=el('img');image.src='coach/'+(caps.cards.includes(thumb)?thumb:'train.jpg');
        image.alt='';image.draggable=false;const frame=el('span','artFrame');frame.append(image);b.append(frame);
      }
      const badge=el('span','number',i<0?'':combine?String(i+1):'✓');
      const titleBlock=el('span','title',title);titleBlock.append(el('small','',country));
      b.append(badge,titleBlock);gal.append(b);
    }
    body.append(gal);
    if(combine&&stops.length>1){
      const desc='When this time is up the train enters a short tunnel, then continues in the next landscape.';
      row('Time per stop',group('Time per stop','dwell',[
        ['24','24s','Take a quick tour with 24 seconds at each stop.'],
        ['72','1m 12s',desc],['144','2m 24s','A full loop through each place before moving on.'],['288','4m 48s','Ride through each place twice before the next tunnel.']
      ],cfg.dwell,v=>edit({dwell:v})),desc);
    }
    const extras=el('div','columns');body.append(extras);
    for(const [label,id,tip] of [
      ['Linen curtain','curtain','Let the fabric move gently in the air at the left of the window.'],
      ['Trackside wires','wires','Show passing utility poles at Grand Teton and Mount Fuji. Turn off for an unobstructed skyline.'],
      ['Mist & haze','weather','See mountain mist and changing haze outside the carriage.']
    ])if(id!=='curtain'||caps.linen)row(label,toggle(label,id,tip),tip,'',extras);
    if(caps.world&&caps.credits){
      const credit=el('details','credits');
      credit.append(el('summary','','Landscape credits'));
      credit.dataset.help='Saved photos include the credit for the main window at the instant you take them.';
      for(const key of prefs.itinerary){
        credit.append(el('h2','',places[key][0]),el('p','',caps.credits[key]));
        if(caps.sideCredits?.[key])credit.append(el('h2','','Left window'),el('p','',caps.sideCredits[key]));
      }
      body.append(credit);
    }
  }
  function left(){
    legend('Left display');
    const saved=options.seat===false;
    const room=!cfg.passage&&cfg.layout==='room';
    const view=saved?'seat':caps.coach&&cfg.passage?(caps.ledge&&cfg.windowShelf?'window':'seat'):room?'room':caps.models&&cfg.alcove?'shelf':'table';
    if(!saved){
      const modes=[];
      if(caps.coach)modes.push(['seat','Listening seat','The Classic player and flip clock on the train. The click wheel opens your library.']);
      if(caps.ledge)modes.push(['window','Window shelf','A view to the left of the main train window. The docked Classic tells time. Choose an object below the date to open your library.']);
      if(caps.models)modes.push(['shelf','Shelf','Place a player above a shelf of equipment. Choose an object to open its collection.']);
      modes.push(['table','Table','A close view of your player with a clock and optional library shortcuts.'],
        ['room','Room only','Keep only the room. The player, clock and shortcuts are hidden. Use the top dock to come back.']);
      const choose=v=>edit({passage:v==='seat'||v==='window',windowShelf:v==='window',alcove:v==='shelf',layout:v==='room'?'room':cfg.layout==='room'?'classic':cfg.layout});
      const thumb=id=>id==='seat'?'seat.jpg':'view-'+id+'.jpg';
      if(modes.every(([id])=>caps.cards.includes(thumb(id)))){
        const views=el('div','gallery views');
        views.setAttribute('role','group');views.setAttribute('aria-label','View');
        for(const [id,label,tip] of modes){
          const b=button('',tip,()=>choose(id),'view-'+id,view===id);
          b.className='stop';
          const image=el('img');image.src='coach/'+thumb(id);image.alt='';image.draggable=false;
          const frame=el('span','artFrame');frame.append(image);
          b.append(frame,el('span','title',label));
          if(view===id){const badge=el('span','number','✓');badge.setAttribute('aria-hidden','true');b.append(badge);}
          views.append(b);
        }
        body.append(views);
      }else row('View',group('View','view',modes,view,choose),
        'Choose a layout first. The settings below follow the selected view.');
    }
    const onTrain=view==='seat'||view==='window';
    const device=onTrain?'classic':cfg.layout==='auto'?'classic':cfg.layout;
    if(!onTrain){
      if(!room){
        row('Player',group('Player','layout',[
          ['classic','Classic','Use the click wheel to browse your music, movies, games and wallpapers.'],
          ['deck','Cassette','Click the case to flip it. Turn on Current music to use the four buttons for previous, play, next and pause.'],
          ['vinyl','Turntable','Show the record player with your current artwork when available.']
        ],device,v=>edit({layout:v})),'Switch the player without changing the room.');
      }
      list('Room','room',Object.entries(prefs.rooms),'Change the lighting, materials and colour of this room.');
    }
    if(!room){
      if(device==='classic')row('Finish',group('Finish','black',[
        [false,'Silver','Brushed aluminium with a pale click wheel.'],[true,'Black','Dark face with a matching wheel.']
      ],cfg.black,v=>edit({black:v})),'Change the finish of the Classic player.');
      if(device==='vinyl')row('Calendar',toggle('Calendar','calendar','Replace the clock with a calendar next to the turntable.'),'Use the arrows to browse months.');
      if(device!=='vinyl'||!cfg.calendar){
        const clocks=[['12','12 hour','Use the 12 hour clock.'],['24','24 hour','Use the 24 hour clock.'],['off','Off','Hide the clock.']];
        row('Clock',group('Clock','clock',clocks,cfg.clock?cfg.clock24?'24':'12':'off',k=>edit({clock:k!=='off',clock24:k==='24'})),
          view==='window'?'Display the time in the Classic title bar and the date on the shelf. Off hides both.':'This affects the left display. The main view stays clear.');
        if(!onTrain&&cfg.clock){
          list('Clock typeface','font',Object.keys(prefs.fonts).map(k=>[k,k]),'Choose a Windows font for the date and time.');
          row('Seconds',toggle('Seconds','seconds','Show the seconds beside the time.'),'Include seconds with the time.');
        }
      }
      const pair=el('div','columns pair');body.append(pair);
      for(const [label,id,tip] of [
        ['Current music','showmedia','Show music from Windows. Classic opens Now Playing when music starts. Menu takes you back, and Play brings the track back.'],
        ['Idle motion','idle','Allow small movements while you are away from the controls. Playback and clock hands keep working.']
      ])row(label,toggle(label,id,tip),tip,'',pair);
      if(view!=='seat'){
        const info='Show or hide all three library shortcuts. The Classic menu still works.';
        row('Library',toggle('Library shortcuts','shortcuts',info),info);
        if(cfg.shortcuts){
          if(caps.models)row('Shortcuts',group('Shortcuts','models',[
            [true,'Equipment','Choose the projector, controller or stereo to browse.'],
            [false,'Cases','Use covers from your actual library when available.']
          ],cfg.models,v=>edit({models:v})),'Choose how the library is represented.');
          row('Always show names',toggle('Always show names','captions','Turn off to see shortcut names only when pointing at them.'),'Show the label beneath each object.');
        }
      }
    }
  }
  function apps(){
    legend('Add-ons','Turn on the Windows features you want to use.');
    const rows=el('div','addons');body.append(rows);
    for(const [id,[label,tip]] of Object.entries(addons)){
      const enabled=options[id],can=typeof enabled==='boolean'&&(!['dock','hideMissing'].includes(id)||info.seat);
      const toggleButton=toggle(label,id,tip,enabled===true,async()=>{
        if(busy)return;
        busy=true;redraw();
        try{
          options=await request({op:'change',name:id,value:!enabled});
          busy=false;redraw();
        }catch{busy=false;redraw();help('This setting could not be saved. The previous value is still shown.',true);}
      });
      toggleButton.disabled=!can||busy;
      const line=row(label,toggleButton,tip,can?tip:starting?'Checking this PC…':['dock','hideMissing'].includes(id)&&!info.seat?'Connect a portrait display to the left.':'Unavailable on this version of Windows.',rows);
      line.prepend(el('i','gesture '+id));
    }
  }
  function redraw(){
    const focus=document.activeElement?.id,top=body.scrollTop;
    body.replaceChildren();
    $('reset').hidden=tab==='apps';
    for(const id of tabs)$(id).setAttribute('aria-pressed',String(id===tab));
    if(tab==='apps')apps();
    else{
      cfg=prefs.read(tab==='seat');
      notice();
      if(tab==='wide'){
        if(options.wide!==false){
          if(caps.coach)route();
          else{
            legend('Main display');
            list('Room','room',Object.entries(prefs.rooms),'Choose the background for the main display.');
          }
        }else legend('Main display');
      }else left();
      speed();
    }
    if(focus&&$(focus)&&document.activeElement!==$(focus))$(focus).focus({preventScroll:true});
    body.scrollTop=top;
  }
  function go(page){
    tab=tabs.includes(page)&&(page!=='seat'||info.seat)?page:'wide';
    combine=caps.trip&&prefs.read(false).route.includes(',');
    lastReset=0;$('reset').textContent='Reset display';
    body.scrollTop=0;redraw();help();
  }
  for(const id of tabs)$(id).onclick=()=>go(id);
  const menu=$('libraryList');
  function libraryMenu(show){
    menu.hidden=!show;$('library').setAttribute('aria-expanded',String(show));
    if(show)menu.querySelector('button').focus();
  }
  $('library').onclick=()=>libraryMenu(menu.hidden);
  for(const link of menu.querySelectorAll('button[data-page]'))link.onclick=()=>{
    libraryMenu(false);host.postMessage('library:'+link.dataset.page);
  };
  document.addEventListener('pointerdown',event=>{if(!event.target.closest('.library'))libraryMenu(false);});
  document.addEventListener('focusin',event=>{if(!event.target.closest('.library'))libraryMenu(false);});
  $('done').onclick=()=>host.postMessage('close');
  $('exit').onclick=()=>host.postMessage('exit');
  $('reset').onclick=()=>{
    if(!lastReset||Date.now()-lastReset>4000){
      lastReset=Date.now();$('reset').textContent='Click to reset';
      setTimeout(()=>{if(Date.now()-lastReset>=3950)$('reset').textContent='Reset display';},4100);
    }else{
      lastReset=0;$('reset').textContent='Reset display';combine=!!caps.trip;edit(prefs.defaults);
    }
  };
  document.addEventListener('keydown',e=>{
    if(e.key==='Escape'){
      if(menu.hidden)host.postMessage('close');
      else{libraryMenu(false);$('library').focus();}
    }else if(!menu.hidden&&['ArrowUp','ArrowDown'].includes(e.key)){
      e.preventDefault();const entries=Array.from(menu.querySelectorAll('button'));
      entries[(entries.indexOf(document.activeElement)+(e.key==='ArrowUp'?-1:1)+entries.length)%entries.length].focus();
    }
  });
  function explain(e){
    const tip=e.target.closest('[data-help]');
    if(tip)help(tip.dataset.help);
  }
  document.addEventListener('pointerover',explain);
  document.addEventListener('focusin',explain);
  window.addEventListener('storage',e=>{if(tab&&tab!=='apps'&&prefs.key(tab==='seat')===e.key)go(tab);});
  host.addEventListener('message',async({data})=>{
    if(data?.type==='libraryUnavailable')return help('The library could not open. Check the PC host and try again.',true);
    if(data?.seq)return issued.get(data.seq)?.(data);
    if(data?.type!=='init')return;
    info=data;libraryMenu(false);$('seat').hidden=!info.seat;
    if(/^[0-9a-f]{8}$/.test(info.version)){
      $('version').hidden=false;
      $('version').textContent='Build '+info.version;
      $('version').dataset.help='This is the version of Goster Home running on both displays.';
    }
    go(data.page);
    try{options=await request({op:'options'});}catch{help('Add-ons are unavailable. Display settings still work.',true);}
    starting=false;redraw();
  });
})();
