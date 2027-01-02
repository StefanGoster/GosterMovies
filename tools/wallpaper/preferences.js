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
    hideMissing:['Hide missing links','Skip broken links in the top dock. Turn this off to see them again. Your original shortcuts stay intact.'],
    bar:['App switcher','Show an extra strip of running apps above the Windows taskbar. Leave this off for the Windows taskbar alone.']
  };
  const hint='Point at any setting to see what it does.';
  const issued=new Map(),stats={};
  const channel=typeof BroadcastChannel==='function'?new BroadcastChannel('goster-display-status'):null;
  let seq=0,info={},tab='',cfg,combine=false,options={},busy=false,starting=true,lastReset=0;
  function request(data){
    return new Promise((resolve,reject)=>{
      const ticket=++seq;
      const timer=setTimeout(()=>{issued.delete(ticket);reject(Error('timeout'));},['revert','enforce','release','minimal-rule','reapply-rule'].includes(data.name)?155000:30000);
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
  function forecast(){
    const node=$('forecast');if(!node||!cfg)return;
    if(!['home','route'].includes(cfg.sky)){node.textContent='Manual weather';return;}
    const [source,sky,,place,c,stamp]=(localStorage.getItem('goster-observation')||'').split('|');
    const age=Math.round((Date.now()-Number(stamp))/60000);
    const site=sky==='route'?places[place]?.[0]:'Home';
    if(sky!==cfg.sky||!site||sky==='route'&&!cfg.route.split(',').includes(place)){
      node.textContent='Waiting for the window';return;
    }
    node.textContent=!['live','cached'].includes(source)||!Number.isFinite(age)||age>120||age< -15?
      'Offline · Using a calm sky':site+' · '+c+' °C · '+(source==='cached'||age>85?'Last report · ':'')+
        (age<1?'Just now':age+' min ago');
  }
  let actor={},updatingHero=false;
  async function changeHero(name,value){
    if(updatingHero)return;
    updatingHero=true;
    try{
      actor=await request({op:'heroChange',name,value});
      if(tab==='wide')redraw();
    }catch{help('Couldn’t make that change. Your previous setting is still in use.',true);}
    finally{updatingHero=false;}
  }
  async function readHero(){
    if(info.standalone||updatingHero)return;
    try{
      const response=await request({op:'heroOptions'});
      const changed=JSON.stringify(response)!==JSON.stringify(actor);
      actor=response;
      if(changed&&tab==='wide')redraw();
    }catch{}
  }
  function character(){
    if(!actor.cap&&!Object.keys(actor.looks||{}).length)return;
    const actions=legend('Hero',actor.problem||'');
    const tip='Let Hero use the table on the train. Turn this off to release his voice, shortcut and local model.';
    actions.append(toggle('Hero','hero',tip,actor.enabled,()=>changeHero('enabled',!actor.enabled)));
    if(!actor.enabled)return;
    const open=button('Talk','Open Hero’s conversation, voice, suggestions and editable memory.',()=>{
      request({op:'heroChat'}).catch(()=>help('Hero could not open.',true));
    },'conversation');
    const looks=el('select');
    looks.id='hero-look';looks.setAttribute('aria-label','Outfit');
    looks.dataset.help='Switch between Cinema and the newer Spine rig. Downline looks share one model and change in place.';
    const line=el('optgroup');line.label='Spine 29 · ReSkate';
    for(const [key,title] of Object.entries(actor.looks||{cap:'Beanie'})){
      const option=new Option(title,key);
      (key==='cap'?looks:line).append(option);
    }
    if(line.children.length)looks.append(line);
    looks.value=actor.look;
    looks.onchange=()=>changeHero('look',looks.value);
    row('Outfit',looks,looks.dataset.help);
    const note=actor.shortcut&&actor.registered?'Ctrl + 5 for a voice draft':'Click Hero or his bubble';
    row('Conversation',open,'Choose how often Hero talks, his volume and model, or edit what he remembers.',note);
  }
  function cabin(){
    const actions=legend('Light & weather','');
    const note=el('span','detail');note.id='forecast';actions.parentNode.firstElementChild.append(note);
    const tip='Drag the ticket, coffee or camera across the tabletop. Click once to use it. Reset puts all three back.';
    actions.append(button('Reset table',tip,()=>{
      localStorage.removeItem('carriage-objects-v1');
      help('The camera, coffee and ticket are back in their original positions.');
    },'table-reset'));
    list('Daylight','daylight',[['here','My time'],['local','At each stop'],['noon','Midday'],['dusk','Golden hour'],['night','Night']],
      'My time follows sunrise and sunset at home. At each stop uses the local sun. The last three choices hold the light steady.');
    list('Weather','sky',[['home','At home'],['route','At each stop'],['clear','Clear'],['cloud','Overcast'],['fog','Fog'],['rain','Rain'],['shower','Downpour'],['snow','Snow']],
      'Live weather checks Open-Meteo about every 20 minutes using a city or stop location. Manual weather keeps this choice across the whole route and makes no weather requests.');
    list('Wood','timber',[['walnut','Walnut'],['smoke','Smoked walnut'],['oak','Honey oak']],
      'Change the finish of the table and window frame. Smoked walnut gives the deepest shadows.');
    const byline=el('small','','Weather by Open-Meteo · CC BY 4.0');
    byline.dataset.help='Open-Meteo weather data is translated into light, haze, wind and precipitation on this PC.';
    body.append(byline);
    forecast();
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
      ['Couch view','couch','Move closer to the tabletop and follow Hero. Bigger text is easier to read from six feet away.'],
      ['Lava lamp','lava','A glass lamp with moving wax. It casts more light across the cabin after sunset.'],
      ['Linen curtain','curtain','Let the fabric move gently in the air at the left of the window.'],
      ['Trackside wires','wires','Show passing utility poles at Grand Teton and Mount Fuji. Turn off for an unobstructed skyline.'],
      ['Mist & haze','weather','See mountain mist and changing haze outside the carriage.']
    ])if(id!=='curtain'||caps.linen)row(label,toggle(label,id,tip),tip,'',extras);
    cabin();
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
  // Only the trusted local settings window can request a Windows change.
  // Reread on activation so a change in Start or the tray is reflected here.
  let look=null,reading=false,writing=false,lastLook='',armed='';
  async function windows(name='view'){
    if(writing||busy||(name==='view'&&reading))return;
    const update=name!=='view';
    if(reading&&update)return;
    if(update){
      writing=true;lastLook=document.activeElement?.id||'';
      armed='';redraw();help('Applying the Windows settings…');
    }else reading=true;
    let message='',failed=false;
    try{
      const result=await request({op:'windows',name});
      if(typeof result.available!=='boolean')throw Error('No Windows controls');
      look=result;
      if(update){
        message=name==='reapply'||name==='reapply-rule'?'Appearance reapplied. Windows Update is unchanged.':
          name==='frost'||name==='solid'||name==='acrylic-folders'?'Folder style saved. Check a newly opened folder.':
          name==='glass'||name==='accent'?'Appearance saved. Reopen Start to see the change.':result.changed?'Start is saved. If it looks unchanged, sign out and back in when convenient.':
          'Windows settings saved.';
        if(!result.integrated&&result.finish&&!result.running)message+=' Open TranslucentTB to see the taskbar change.';
        if(!result.integrated&&(name==='minimal'||name==='minimal-rule')&&!result.finish)message='Start preferences saved. Check TranslucentTB for the taskbar.';
      }
    }catch{
      failed=true;
      message=update?'Couldn’t apply those settings. Checking the saved values…':'Windows controls are unavailable. Try opening this page again.';
      look=null;
    }finally{
      writing=false;reading=false;
      if(tab==='apps'){
        redraw();
        if(update&&lastLook&&$(lastLook)&&!$(lastLook).disabled)$(lastLook).focus({preventScroll:true});
        if(message)help(message,failed);
        if(update&&failed)void windows();
      }
    }
  }
  function diagram(){
    const scene=el('div','shell-scene'),cards=caps.cards||[];
    scene.setAttribute('aria-hidden','true');
    const route=prefs.read(false).route?.split(',')[0];
    const cover=['stop-'+route+'.jpg','stop-teton.jpg','train.jpg'].find(name=>cards.includes(name));
    if(cover){
      const img=el('img');img.src='coach/'+cover;img.alt='';img.draggable=false;scene.append(img);
    }
    const menu=el('div','shell-menu');
    menu.classList.toggle('glass',look?.glass===true);
    const compact=!!look?.styles?.height||!look?.pendingLayout&&look?.size===1,full=!look?.pendingLayout&&look?.size===2;
    menu.classList.toggle('compact',compact);menu.classList.toggle('large',full);
    menu.append(el('div','shell-search'));
    const pins=el('div','shell-pins');
    if(look?.pins!==false){
      const count=({586:4,672:5,758:6})[look?.styles?.height];
      if(count)menu.classList.add('fitted');
      for(let i=0;i<(count?count*8-5:compact?10:full?16:12);i++)pins.append(el('i'));
      menu.append(pins);
    }
    if(look?.recent)menu.append(el('div','shell-recent'));
    if(look?.all||(look?.pendingLayout&&look?.rule==='free'))menu.append(el('div','shell-all'));
    menu.append(el('div','shell-foot'));
    const strip=el('div','shell-tray');
    if(look?.running&&look.finish==='clear')strip.classList.add('clear');
    for(let i=0;i<7;i++)strip.append(el('i'));
    scene.append(menu,strip,el('span','shell-hint','Preview'));
    return scene;
  }
  function apps(){
    const ready=!!look?.available,locked=busy||writing||reading;
    const staged=!!look?.pendingLayout,rule=look?.rule||'free',owned=rule==='owned';
    const managed=rule==='managed'||rule==='hidden';
    const minimal=ready&&look.pins&&!look.all&&!look.recent&&look.size===1&&look.finish==='clear'&&look.running&&look.glass!==false&&(!staged||owned);
    const confirming=armed==='reapply-rule'||armed==='minimal-rule'||armed==='release'||armed==='enforce'||(armed==='revert'&&owned);
    const desc=writing?'Saving…':!look&&reading?'Checking Windows…':
      confirming?(armed==='release'||armed==='revert'?'Remove your All apps rule? Windows may ask for approval.':'Hide All with a Windows rule for your account? Approval may be required.'):
      minimal?(staged?'All apps hidden   ·   Clear taskbar':'Compact Start   ·   Clear taskbar'):
      !look?'Windows settings unavailable':'Changes stay in Windows after you exit Goster Home.';
    const actions=legend('Windows',desc);
    const confirm=(cmd,id)=>{
      if(armed===cmd)return windows(cmd);
      armed=cmd;redraw();$(id).focus();
    };
    const reset=button(armed==='revert'?'Confirm restore':'Restore',
      'Undo Windows changes made here, including your All apps rule. Your pins and dock stay in place.',
      ()=>confirm('revert','set-revert'),'revert');
    reset.disabled=locked||!look?.canRestore;
    const apply=button(armed==='minimal-rule'?'Confirm hide':minimal?'✓ Minimal':'Minimal',
      staged?'Keep pins, hide the All list and clear the taskbar.':
      'Use a small Start menu with your pins and no lists. Use your installed clear taskbar style.',
      ()=>staged&&rule==='free'?confirm('minimal-rule','set-minimal'):windows('minimal'),'minimal',minimal);
    apply.classList.add('accent');apply.disabled=locked||!ready||managed;
    actions.append(reset,apply);
    const surface=el('div','shell-surface'),settings=el('div','shell-settings');
    surface.append(diagram(),settings);body.append(surface);
    function option(label,id,tip,value,on,off,note){
      const control=toggle(label,id,tip,value===true,()=>windows(value?off:on));
      control.disabled=locked||typeof value!=='boolean';
      row(label,control,tip,note,settings);
    }
    if(!staged&&!look?.styles?.height){
      const sizes=group('Start size','size',[
        ['compact','Small','Use a smaller Windows Start menu.'],
        ['auto','Auto','Let Windows choose the Start menu size.'],
        ['large','Large','Show a larger Windows Start menu.']
      ],['auto','compact','large'][look?.size],name=>windows(name));
      for(const b of sizes.children)b.disabled=locked||!ready;
      row('Start size',sizes,'Resize the Windows Start menu. Your pins stay in place.',ready?'':reading?'Checking this PC…':'Unavailable on this Windows build.',settings);
      option('Recent','recent','Show recent items in Start. Your file history stays intact.',look?.recent,'recent','no-recent','');
    }else{
      settings.classList.add('staged');
    }
    if(owned||managed||staged){
      const cmd=owned?'release':'enforce';
      const label=owned?'Show':'Hide';
      const text=managed?'Managed outside Goster Home.':owned?'Hidden for your account.':'Hide the category list below your pins.';
      const tip=managed?'This setting belongs to Windows or another administrator. Goster Home leaves it alone.':
        owned?'Remove your rule and show the All apps section. Windows may ask for approval.':
        'Hide All apps for your account. Restore it here at any time. Windows may ask for approval.';
      const control=button(managed?'Managed':armed===cmd?'Confirm '+label.toLowerCase():label+'…',tip,()=>confirm(cmd,'set-all'),'all');
      control.disabled=locked||managed||!ready;
      row('All apps',control,tip,text,settings);
    }else option('All apps','all','Show the All list and category controls below the pins. Search works either way.',look?.all,'list','no-list','');
    const glassTip='Let the wallpaper show through Start with Windows blur. Turn this off for your Windows accent color.'+
      (staged&&!look?.styles?' Windows controls menu size and Recent on this PC.':'');
    option('Frosted Start','glass',glassTip,look?.glass,'glass','accent',
      look?.glass===null?'Check Windows transparency or contrast settings.':staged?'Use the colors behind the menu.':'');
    const state=look?.finish;
    const problem=!look?'':look.integrated?
      (!state?'Check the installed taskbar style.':state==='custom'?'Reapply your look to restore the clear finish.':state==='clear'&&!look.running?'Reapply your look to start desktop styles.':''):!state?'Check TranslucentTB or custom rules.':!look.running?'Open TranslucentTB to see changes.':
      state==='custom'?'Some views have their own appearance.':'';
    option('Clear taskbar','clear','Keep only the icons on the Windows taskbar, including when Start or Search is open. Turn off to use the Windows finish.',
      state?state==='clear':null,'clear','normal',problem);
    const fx=look?.styles;
    if(fx?.unavailable){
      settings.append(el('p','style-warning','Check the installed styles before reapplying this look. Windows and your files are unchanged.'));
    }else if(fx){
      settings.classList.add('extras');
      const rows=group('Pin rows','fit',[
        ['off','Auto','Use the height Windows chooses.'],
        ['four','4','Allow four rows of pinned apps.'],
        ['five','5','Fit five rows of pins with a small gap above the power button.'],
        ['six','6','Make space for one more row of pinned apps.']
      ],({0:'off',586:'four',672:'five',758:'six'})[fx.height],n=>windows('fit-'+n));
      for(const b of rows.children)b.disabled=locked;
      row('Pin rows',rows,'Choose room for your pinned apps. Search keeps its usual size.','',settings);
      const folders=group('Glass folders','folders',[
        ['solid','Off','Use the standard Windows folder background.'],
        ['frost','Blur','Keep frosted glass when you use the tray or switch windows.'],
        ['acrylic','Acrylic','Use Windows acrylic. It turns solid when the folder loses focus.']
      ],!fx.frost?'solid':fx.blur===false?'acrylic':'frost',n=>windows(n==='acrylic'?'acrylic-folders':n));
      for(const b of folders.children)b.disabled=locked;
      row('Glass folders',folders,'Choose how folders look when another window has focus. Check the result in a newly opened folder.','',settings);
      option('One tray icon','tray','Keep the Goster Home sunset. Turn this off to show the styling controls in your tray.',fx.single,'one-icon','all-icons','');
      const needsRule=staged&&rule==='free';
      const recover=button(armed==='reapply-rule'?'Confirm hide':'Reapply my look',
        'Restore your pin rows, glass folders, taskbar and tray choices after an update. Windows Update stays on.',
        ()=>needsRule?confirm('reapply-rule','set-reapply'):windows('reapply'),'reapply');
      recover.disabled=locked||!ready||managed;recover.classList.add('accent');
      const pause=button('Styles off','Use standard Windows styles and show the styling controls in the tray.',()=>windows('styles-off'),'styles-off');
      pause.disabled=locked||!fx.changed;
      const recovery=el('div','style-recovery');
      recovery.append(el('span','',fx.needsApply?'Check your saved look':'After a Windows update'),pause,recover);
      body.append(recovery);
    }
    const section=el('div','dock-section');
    section.append(el('h2','',info.standalone?'Wallpaper off · Applies next time':'Wallpaper add-ons'));
    const rows=el('div','addons');section.append(rows);body.append(section);
    for(const [id,[label,tip]] of Object.entries(addons)){
      const enabled=options[id],can=typeof enabled==='boolean'&&(!['dock','hideMissing'].includes(id)||info.seat);
      const toggleButton=toggle(label,id,tip,enabled===true,async()=>{
        if(busy||writing)return;
        const focus=document.activeElement?.id;
        armed='';busy=true;redraw();
        try{
          options=await request({op:'change',name:id,value:!enabled});
          busy=false;redraw();
          if(focus&&$(focus))$(focus).focus({preventScroll:true});
        }catch{busy=false;redraw();help('This setting could not be saved. The previous value is still shown.',true);}
      });
      toggleButton.disabled=!can||busy||writing;
      const line=row(label,toggleButton,tip,can?'':starting?'Checking this PC…':['dock','hideMissing'].includes(id)&&!info.seat?'Needs a left portrait display.':'Unavailable.',rows);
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
        character();
      }else left();
      speed();
    }
    if(focus&&$(focus)&&document.activeElement!==$(focus))$(focus).focus({preventScroll:true});
    body.scrollTop=top;
  }
  function go(page){
    tab=info.standalone?'apps':tabs.includes(page)&&(page!=='seat'||info.seat)?page:'wide';
    combine=caps.trip&&prefs.read(false).route.includes(',');
    lastReset=0;$('reset').textContent='Reset display';
    armed='';
    if(tab==='apps'&&!writing)void windows();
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
      if(armed){armed='';redraw();help();}
      else if(menu.hidden)host.postMessage('close');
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
  window.addEventListener('blur',()=>{if(armed){armed='';redraw();}});
  window.addEventListener('focus',()=>{if(tab==='apps'&&!busy&&!writing&&!reading)void windows();});
  window.addEventListener('focus',()=>{if(tab==='wide')void readHero();});
  setInterval(forecast,60000);
  window.addEventListener('storage',e=>{if(e.key==='goster-observation')forecast();if(tab&&tab!=='apps'&&prefs.key(tab==='seat')===e.key)go(tab);});
  host.addEventListener('message',async({data})=>{
    if(data?.type==='acrylic'){document.documentElement.classList.add('acrylic');return;}
    if(data?.type==='libraryUnavailable')return help('The library could not open. Check the PC host and try again.',true);
    if(data?.seq)return issued.get(data.seq)?.(data);
    if(data?.type!=='init')return;
    info=data;libraryMenu(false);$('seat').hidden=!info.seat||!!data.standalone;
    if(data.standalone){
      $('wide').hidden=true;$('library').closest('.library').hidden=true;$('exit').hidden=true;
      $('done').dataset.help='Close settings. The wallpaper stays off.';
    }
    if(/^[0-9a-f]{8}$/.test(info.version)){
      $('version').hidden=false;
      $('version').textContent='Build '+info.version;
      $('version').dataset.help='This is the version of Goster Home running on both displays.';
    }
    go(data.page);
    void readHero();
    try{options=await request({op:'options'});}catch{help('Add-ons are unavailable. Display settings still work.',true);}
    starting=false;redraw();
  });
})();
