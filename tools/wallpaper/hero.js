(() => {
  'use strict';
  const $=id=>document.getElementById(id);
  const host=location.origin==='https://desktop.goster.invalid'&&window.chrome?.webview;
  if(!host)return;
  const send=(op,id,value)=>host.postMessage(JSON.stringify({op,id,value}));
  const paths={
    volume:'M3 9v6h4l5 4V5L7 9H3m13-1q4 4 0 8m3-11q7 7 0 14',
    mute:'M3 9v6h4l5 4V5L7 9H3m13 0 6 6m0-6-6 6',
    journal:'M5 3h14v18H5q-2 0-2-2V5q0-2 2-2m2 0v18m4-18v8l2.5-2 2.5 2V3',
    adjust:'M3 6h8m4 0h6M3 12h3m4 0h11M3 18h10m4 0h4M11 4v4h4V4zM6 10v4h4v-4zM13 16v4h4v-4z',
    mic:'M9 6a3 3 0 0 1 6 0v6a3 3 0 0 1-6 0zM5 11v1a7 7 0 0 0 14 0v-1m-7 8v3',
    stop:'M6 6h12v12H6Z',explore:'M4 12h16M12 4v16',
    send:'M12 20V4m-7 7 7-7 7 7',back:'M6 6l12 12M6 18 18 6',
    undo:'M3 10a9 9 0 1 1 1.5 7M3 4v6h6M10 9l5 3-5 3Z',
    save:'M6 3h12v18l-6-4-6 4Z',more:'M7 10h-4v11h4m0-11 5-7q2-1 2 2l-1 4h6q3 0 2 3l-2 7q0 2-3 2H7Z',
    less:'M7 14H3V3h4m0 11 5 7q2 1 2-2l-1-4h6q3 0 2-3l-2-7q0-2-3-2H7Z',
    dismiss:'M4 12h16M12 3a9 9 0 1 0 .01 0',link:'M6 18 18 6M7 6h11v11',
    edit:'M4 16 16 4l4 4L8 20l-5 1zM14 6l4 4',
    trash:'M4 6h16M9 6V3h6v3m-9 0 1 15h10l1-15M10 10v7m4-7v7',
    check:'M4 13l5 5L20 6',reset:'M3 11a9 9 0 1 1 2 7M3 5v6h6'
  };
  const el=(tag,cls='',text='')=>{
    const node=document.createElement(tag);
    if(cls)node.className=cls;
    if(text)node.textContent=text;
    return node;
  };
  function icon(parent,name,label){
    const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
    svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('aria-hidden','true');
    const path=document.createElementNS(svg.namespaceURI,'path');
    path.setAttribute('d',paths[name]);svg.append(path);parent.replaceChildren(svg);
    if(label){parent.title=label;parent.setAttribute('aria-label',label);}
    return parent;
  }
  const button=(label,fn,name='',caption='',cls='')=>{
    const b=el('button',cls);
    b.type='button';b.onclick=fn;
    if(name)icon(b,name,label);
    if(!name||caption)b.append(document.createTextNode(caption||label));
    return b;
  };
  const datestamp=stamp=>new Date(stamp).toLocaleDateString(undefined,{day:'numeric',month:'short',year:'numeric'});
  for(const k of ['journal','adjust','mic','explore','back'])icon($(k),k);
  const thread=$('thread'),focus=$('focus'),entry=$('entry'),writer=$('writer');
  const dialog=$('drawer'),body=$('body');
  let state={},full={},page='',editing='',volume='soft',waiting=false,record=null,noticeAt;
  let currentCover='',lastLine=-1,photo='',boot=false,initialRecord=false;
  const status=(text,persistent=false)=>{
    clearTimeout(noticeAt);
    const n=$(dialog.open?'result':'notice');
    n.textContent=text;n.hidden=!text;
    if(!persistent)noticeAt=setTimeout(()=>{n.hidden=true;},5000);
  };
  const closeDrawer=()=>{dialog.close();page=editing='';entry.focus();};
  const settings=(k,v)=>send('configure',k,v);
  function busy(){
    const hold=!!record||state.busy||waiting;
    $('mic').disabled=!!state.busy||waiting||!state.config?.canListen;
    $('explore').disabled=!!hold;
    $('journal').disabled=$('adjust').disabled=!!record;
    for(const b of $('replies').children)b.disabled=!!hold;
    icon($('submit'),hold?'stop':'send',hold?'Cancel':'Send');
    $('submit').disabled=!hold&&!entry.value.trim();
    entry.readOnly=!!record||waiting;
    $('status').textContent=record?'Listening':waiting?'Transcribing on this PC':state.busy?'Thinking…':
      state.speaking||(state.config?.speech==='off'?'Voice off':state.config?.paused?'Voice paused':
        !state.config?.canSpeak?'Voice unavailable':'On this PC');
    document.body.dataset.voice=state.config?.speech==='off'?'muted':state.speaking?'speaking':'ready';
    $('mic').classList.toggle('live',!!record);writer.classList.toggle('pending',!!record);
    icon($('mic'),record?'check':'mic',record?'Finish dictation · Ctrl+5':'Dictate · Ctrl+5');
  }
  function reply(id,value){
    if(waiting||record||state.busy)return;
    if(dialog.open)closeDrawer();
    if(id==='type')entry.value='';
    status('');
    if(id!=='open'){state.busy=true;busy();}
    send('reply',id,value);
  }
  let syllables=[],complete='',captionNode,tickTimer,reveal=0;
  function showWords(){
    const now=Date.now(),follow=thread.scrollHeight-thread.clientHeight-thread.scrollTop<50;
    while(syllables.length&&syllables[0][0]<=now)reveal=syllables.shift()[1];
    if(captionNode)captionNode.textContent=complete.slice(0,reveal)||'…';
    if(follow)thread.scrollTop=thread.scrollHeight;
    if(syllables.length)tickTimer=setTimeout(showWords,Math.max(4,syllables[0][0]-now));
  }
  function drawMessages(){
    const last=state.lines.at(-1)?.key||0;
    const timing=state.caption?.key===last?state.caption:null;
    if(last===lastLine&&captionNode){
      clearTimeout(tickTimer);
      if(timing){
        syllables=(timing.words||[]).map(([ms,to])=>[timing.start+ms,to]);
        showWords();
      }else{
        const follow=thread.scrollHeight-thread.clientHeight-thread.scrollTop<50;
        captionNode.textContent=complete;captionNode=null;
        if(follow)thread.scrollTop=thread.scrollHeight;
      }
      return;
    }
    if(last===lastLine)return;
    clearTimeout(tickTimer);captionNode=null;syllables=[];reveal=0;
    lastLine=last;
    thread.replaceChildren();
    if(!last){
      if(photo){
        const frame=el('img','postcard');frame.src=photo;frame.alt='Hero by the train window';thread.append(frame);
      }
      thread.append(el('p','welcome','What’s on your mind?'));
    }
    for(const m of state.lines){
      if(!m.self&&m.key===timing?.key){
        complete=m.text;captionNode=el('p','them','…');thread.append(captionNode);
        syllables=(timing.words||[]).map(([ms,to])=>[timing.start+ms,to]);
        showWords();
      }else thread.append(el('p',m.self?'me':'them',m.text));
    }
    requestAnimationFrame(()=>{thread.scrollTop=thread.scrollHeight;});
  }
  function drawFocus(item){
    focus.replaceChildren();focus.hidden=!item||state.busy;
    if(focus.hidden)return;
    if(item.hasLink){
      const source=el('div','source');
      source.append(button(item.source,()=>send('source'),'link',item.source));
      if(item.kind==='news'){
        const date=item.published?'Published '+datestamp(item.published):'Updated '+datestamp(item.updated);
        const event=item.event?'Event '+datestamp(item.event):'Event date unknown';
        const label={primary:'Publisher',release:'Project feed',institution:'Institution',reported:'Reported'}[item.verification];
        source.append(el('span','',[label,date,event].filter(Boolean).join(' · ')));
        if(item.related?.length)source.append(el('span','','Related coverage · '+item.related.join(', ')));
      }
      focus.append(source);
    }
    if(item.movie&&currentCover){
      const img=el('img','cover');img.alt='';img.src=currentCover;
      focus.append(img,el('strong','','GosterMovies'));
    }
    const foot=el('div','foot');
    const fb=value=>send('feedback',item.id,value);
    if(state.config.speech!=='off'&&state.config.canSpeak){
      foot.append(state.speaking?button('Stop voice',()=>send('hush'),'stop','Stop'):button('Read aloud',()=>send('repeat'),'undo','Replay'));
    }
    if(item.id){
      const save=button(item.saved?'Remove from saved':'Save for later',()=>fb(item.saved?'undo':'save'),'save',item.saved?'Saved':'Save');
      if(item.saved)save.classList.add('marked');
      foot.append(save,button('More like this',()=>fb('more'),'more'),
        button('Less like this',()=>fb('less'),'less'),button('Dismiss',()=>fb('dismiss'),'dismiss'));
    }
    if(foot.children.length){foot.classList.toggle('textOnly',state.config.speech==='off');focus.append(foot);}
  }
  function draw(v){
    if(v.photo&&v.photo!==photo){photo=v.photo;lastLine=-1;}
    if(v.avatar){$('face').src=v.avatar;$('face').hidden=false;}
    if(v.focus?.movie!==state.focus?.movie)currentCover='';
    if(v.cover)currentCover=v.cover;
    state=v;
    const audible=state.config.speech!=='off';
    if(audible)volume=state.config.speech;
    $('volume').setAttribute('aria-pressed',String(audible));
    icon($('volume'),audible?'volume':'mute',audible?'Mute Hero':'Enable Hero’s voice');
    drawMessages();drawFocus(state.focus);
    $('replies').replaceChildren(...state.chips.map(c=>button(c.label,()=>reply(c.id))));
    busy();
    if(!boot){boot=true;if(initialRecord)toggleMic();else entry.focus();}
    reportIdle();
  }
  $('volume').onclick=()=>settings('speech',state.config.speech==='off'?volume:'off');
  $('journal').onclick=()=>openPage('saved');
  $('adjust').onclick=()=>openPage('settings');
  $('explore').onclick=()=>openPage('explore');
  $('back').onclick=closeDrawer;
  let lastIdle=false;
  function reportIdle(){
    const idle=!document.hasFocus()&&!record&&!waiting&&!state.busy&&!entry.value&&!dialog.open;
    if(idle===lastIdle)return;
    send('rest',undefined,idle);lastIdle=idle;
  }
  window.addEventListener('focus',()=>{if(lastIdle){send('rest',undefined,false);lastIdle=false;}});
  window.addEventListener('blur',()=>setTimeout(reportIdle,80));
  document.addEventListener('visibilitychange',reportIdle);
  entry.oninput=()=>{busy();reportIdle();};
  entry.onkeydown=e=>{
    if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing){e.preventDefault();writer.requestSubmit();}
  };
  writer.onsubmit=e=>{
    e.preventDefault();
    if(record||waiting||state.busy){cancel();return;}
    const text=entry.value.trim();
    if(text)reply('type',text);
  };

  function openPage(id){
    if(!dialog.open)dialog.showModal();
    if(page!==id){page=id;body.scrollTop=0;editing='';$('result').hidden=true;}
    if(page==='explore'||full.settings)drawPage();
    if(page!=='explore')send('details');
  }
  const h=text=>body.append(el('h3','',text));
  const p=text=>body.append(el('p','',text));
  function row(title,small,...elements){
    const node=el('label','row'),name=el('span','',title);
    if(small)name.append(el('small','',small));
    node.append(name,...elements);body.append(node);
    return name;
  }
  function control(title,id,help,choices){
    const value=full.settings[id];
    const n=el(choices?'select':'input');
    if(choices){
      for(const [key,text] of Object.entries(choices)){
        const opt=new Option(text,key);
        opt.disabled=['look','model'].includes(id)&&full.config[key]===false;
        n.add(opt);
      }
      n.value=value;
    }else{n.type='checkbox';n.checked=!!value;}
    n.setAttribute('aria-label',title);n.id='opt-'+id;
    n.onchange=()=>settings(id,choices?n.value:n.checked);
    row(title,help,n);
  }
  function drawPage(){
    if(!dialog.open||(!full.settings&&page!=='explore'))return;
    const scroll=body.scrollTop,active=document.activeElement?.id;
    body.replaceChildren();$('tabs').replaceChildren();
    const titles={explore:'Explore',settings:'Settings',saved:'Saved',notes:'Memory',topics:'Interests'};
    $('title').textContent=titles[page];
    const deck=pairs=>{
      const grid=el('div','grid');
      for(const [id,label] of pairs)grid.append(button(label,()=>reply(id)));
      body.append(grid);
    };
    if(page==='explore'){
      h('What should I look for?');
      deck([['opportunity','Opportunities'],['tech','Emerging tech'],['projects','Your projects'],
        ['surprise','Unexpected'],['business','Business'],['world','Important news']]);
      h('On the desk');
      deck([['film','Pick a movie'],['funny','Find a comedy'],['quote','Offer a quote'],['fact','Tell me a fact'],
        ['skate','Kickflip'],['fish','Fish in the cup'],['hop','Parkour'],['push','Push-ups'],
        ...(state.config.smoke?[['smoke','Smoke break']]:[])]);
      h('On the board');
      deck([['display','Show the deck'],['spin','Backside 360'],['tre','Tre flip'],['front','Frontside 360'],
        ['half','Backside 180'],['fsHalf','Frontside 180'],['shuv','Pop shuv'],['shuv3','360 shuv'],
        ['heel','Heelflip'],['ollie','Ollie'],['varial','Varial flip'],['bigspin','Bigspin'],
        ['fsFlip','Frontside flip'],['gazelle','Gazelle spin'],['under','360 inward heel']]);
      return;
    }
    if(page!=='settings'){
      for(const id of ['saved','notes','topics']){
        const b=button(titles[id],()=>openPage(id));
        b.setAttribute('aria-pressed',String(page===id));$('tabs').append(b);
      }
    }
    if(page==='saved'){
      if(!full.saved.length)p('Tap Save on a line you like. I’ll keep it here, separate from your movie watchlist.');
      for(const s of full.saved){
        const n=el('article','note');
        n.append(el('strong','',s.title));
        if(s.note)n.append(el('p','',s.note));
        if(s.url)n.append(button(s.source||'Source',()=>send('source',s.id),'link',s.source||'Source'));
        if(s.movie&&full.settings.library)n.append(button('Open movie',()=>send('savedFilm',s.id)));
        n.append(button('Remove',()=>send('unsave',s.id),'trash','Remove'));body.append(n);
      }
    }
    if(page==='notes'){
      h('What you’ve told me');
      p('Add or correct something you want me to remember. Skip passwords and private contact details.');
      const n=el('div','row'),field=el('input');
      field.type='text';field.maxLength=250;field.id='noteText';
      field.placeholder='Remember a preference';field.setAttribute('aria-label','Preference');
      field.value=full.notes.find(v=>v.id===editing)?.text||'';
      const save=()=>{if(field.value.trim()){send('note',editing,field.value);editing='';}};
      field.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing)save();};
      n.append(field,button(editing?'Update':'Add',save,'check',editing?'Update':'Add'));body.append(n);
      for(const s of full.notes){
        const b=el('article','note');
        b.append(el('div','',s.text),button('Edit',()=>{editing=s.id;drawPage();$('noteText').focus();},'edit','Edit'),
          button('Forget',()=>send('forget',s.id),'trash','Forget'));body.append(b);
      }
      h('Local files');
      control('Use my profile','profile',full.imported&&full.context?'JSON and Markdown loaded. Edit either in the folder.':'Read the local profile and context for relevant answers.');
      body.append(button('Open folder',()=>send('folder'),'link','Open folder','mini'),
        button('Export memory',()=>send('export'),'save','Export memory','mini'));
      h('Conversation');
      p('Conversation stays in memory until the desktop host exits. Closing this window ends any recording.');
      body.append(button('Clear conversation',()=>{send('clear');closeDrawer();},'trash','Clear conversation','mini'));
    }
    if(page==='topics'){
      control('Learn from feedback','learn','Repeated saves and dismissals can shift a topic. Manual choices always win.');
      p('Move a slider to set a priority. Zero mutes that topic. Reset returns it to its starting weight.');
      for(const t of full.topics){
        const input=el('input');input.type='range';input.min=0;input.max=100;input.value=t.score;
        input.id='topic-'+t.id;input.setAttribute('aria-label',t.name);
        const label=t.manual?'Confirmed':t.change?'Inferred '+(t.change>0?'+':'')+t.change:'Starting weight';
        const reset=button('Reset '+t.name,()=>send('priority',t.id,null),'reset');
        const content=row(t.name,label+' · '+t.score,input,reset);
        input.oninput=()=>{content.lastChild.textContent='Set priority · '+input.value;};
        input.onchange=()=>send('priority',t.id,Number(input.value));
      }
      if(full.signals)body.append(button('Forget inferences',()=>send('clearLearning'),'trash','Forget inferences','mini'));
      if(full.hidden)body.append(button('Show dismissed picks',()=>send('unhide'),'reset','Show dismissed picks','mini'));
    }
    if(page==='settings'){
      h('By the window');
      control('Outfit','look','Choose the original Cinema beanie or the newer Spine rig with a ReSkate outfit.',full.config.looks||{cap:'Beanie'});
      control('Smoking prop','smoke','Include a smoke break in the idle routine.');
      h('Conversation');
      control('Voice','speech','Reads my replies and spontaneous remarks. Changes only my voice.',{off:'Off',quiet:'Whisper',soft:'Soft',regular:'Regular'});
      control('Lift over music','focusVoice','Keep Soft or Regular clearer while a player is running. Whisper stays quiet. Your music and headphone volume stay the same.');
      const sample=button('Try voice',()=>{closeDrawer();send('sample');},'volume','Try voice','mini');
      sample.disabled=full.settings.speech==='off'||!full.config.canSpeak||full.config.paused;
      body.append(sample);
      control('Style','style','How I talk to you. Try “throw a tre” or “run it back”.',{loose:'Easygoing',bold:'More attitude',plain:'Straight talk'});
      control('Chime in','mode','Time between remarks. I stay quiet during games, movies and full screen.',{lively:'2–5 min',chatty:'5–12 min',easy:'18–34 min',occasional:'44–86 min',asked:'Only if asked'});
      control('When','ambient','Choose whether I can talk behind windows or over music. Chat replies always use the voice setting.',{desk:'Desk',work:'Work',music:'Work + music'});
      control('Ctrl + 5','shortcut',full.config.registered?'Press once to start. Press again for an editable draft.':full.settings.shortcut?'Shortcut unavailable here. Use the microphone button.':'Use the button in chat instead.');
      control('Local model','model','Gemma is faster. Muse takes more memory and is experimental.',{gemma:'Gemma 4',muse:'Muse 30B'});
      h('Suggestions');
      control('Movie picks','library','Skip watched and unfinished titles. Keep your movie library unchanged.');
      const reader=full.reader;
      control('Public headlines','online',full.settings.online&&reader.total?
        reader.publishers+' sources · Checked '+datestamp(reader.at):'Check the same public sources for everyone. No personal search requests.');
      body.append(button('Interests',()=>openPage('topics'),'adjust','Interests','mini'),
        button('Memory',()=>openPage('notes'),'journal','Memory','mini'));
    }
    body.scrollTop=scroll;
    if(active&&$(active))$(active).focus({preventScroll:true});
  }

  function release(r){
    clearTimeout(r.deadline);clearInterval(r.meter);clearTimeout(r.stop);
    if(r.node){r.node.port.onmessage=null;r.node.disconnect();r.node.port.close();}
    r.stream?.getTracks().forEach(t=>t.stop());
    if(r.ctx&&r.ctx.state!=='closed')r.ctx.close().catch(()=>{});
    writer.classList.remove('pending');
  }
  function cancel(){
    if(record){release(record);record=null;}
    waiting=false;send('cancel');status('');busy();
  }
  function finish(r){
    if(!r||r!==record)return;
    record=null;release(r);
    if(r.count<3200){cancel();status('Try a slightly longer phrase.');return;}
    const raw=new Int16Array(r.count);
    let at=0;
    for(const x of r.chunks){raw.set(x,at);at+=x.length;}
    const bytes=new Uint8Array(raw.buffer);
    let text='';
    for(let i=0;i<bytes.length;i+=16384)text+=String.fromCharCode(...bytes.subarray(i,i+16384));
    waiting=true;busy();status('Transcribing here…',true);send('draft',null,btoa(text));
  }
  async function toggleMic(){
    if(dialog.open)closeDrawer();
    if(waiting||state.busy||!state.config?.canListen)return;
    if(record){
      const r=record;
      if(!r.node){cancel();return;}
      r.stream.getTracks().forEach(t=>t.stop());
      r.node.port.postMessage('stop');
      r.stop=setTimeout(()=>finish(r),350);
      return;
    }
    const r=record={chunks:[],count:0};
    send('listen');busy();status('Opening your microphone… Esc cancels.',true);
    r.deadline=setTimeout(()=>{if(r===record)cancel();},30000);
    try{
      const stream=await navigator.mediaDevices.getUserMedia({audio:{channelCount:1,echoCancellation:true},video:false});
      if(r!==record){stream.getTracks().forEach(t=>t.stop());return;}
      r.stream=stream;
      const ctx=r.ctx=new AudioContext({sampleRate:16000});
      if(ctx.sampleRate!==16000)throw Error('rate');
      await ctx.audioWorklet.addModule('hero-pcm.js');
      if(record!==r)return;
      await ctx.resume();
      if(record!==r)return;
      const node=r.node=new AudioWorkletNode(ctx,'draft-input',{numberOfInputs:1,numberOfOutputs:1,
        outputChannelCount:[1],channelCount:1,channelCountMode:'explicit'});
      node.port.onmessage=({data})=>{
        if(record!==r)return;
        if(data==='done'){finish(r);return;}
        if(!(data instanceof Int16Array)||r.count+data.length>240000){cancel();return;}
        r.chunks.push(data);r.count+=data.length;
      };
      ctx.createMediaStreamSource(stream).connect(node).connect(ctx.destination);
      const start=performance.now();
      const meter=()=>status('Listening · '+Math.max(0,15-Math.floor((performance.now()-start)/1000))+'s · Esc cancels',true);
      meter();r.meter=setInterval(meter,800);
      clearTimeout(r.deadline);r.deadline=setTimeout(()=>finish(r),15000);
    }catch{
      if(record===r){cancel();status('Microphone unavailable. Check Windows microphone access or type here.');}
    }
  }
  $('mic').onclick=toggleMic;
  document.addEventListener('keydown',e=>{
    if(e.key==='Escape'){
      e.preventDefault();
      if(dialog.open)closeDrawer();
      else if(record||waiting||state.busy)cancel();
      else host.postMessage('close');
    }
  });
  window.addEventListener('pagehide',()=>{if(record)cancel();});
  document.addEventListener('visibilitychange',()=>{if(document.hidden&&record)cancel();});
  window.addEventListener('blur',()=>{if(record?.stream)cancel();});
  host.addEventListener('message',e=>{
    const v=e.data;
    if(!v||typeof v!=='object')return;
    if(v.type==='intro'){initialRecord=!!v.record;send('ready');}
    if(v.type==='acrylic')document.body.classList.add('glass');
    if(v.type==='toggleMic')void toggleMic();
    if(v.type==='pause'&&record)cancel();
    if(v.type==='notice'){
      waiting=false;busy();status(v.text);
    }
    if(v.type==='details'){
      full=v;drawPage();if(v.exported)status('Saved '+v.exported+' in the local folder.');
    }
    if(v.type==='draft'&&waiting){
      waiting=false;
      entry.value=(entry.value.trim()+' '+v.text).trim().slice(0,630);
      busy();entry.focus();status('Check the words, then press Send.');
    }
    if(v.type==='state')draw(v);
  });
})();
