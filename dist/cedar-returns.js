/* The return engagement. A local bookmark holds the original ending and a
   left/right cut per chapter. Nothing here can inspect the user's library. */
(() => {
  'use strict';
  const key='goster.cedar.returns.v1';
  const openings={
    warn:['bridge','The detour saved the last car. Under its wiper was a strip of film with your face on it.'],
    stay:['espresso','Under the spare coffee, a ring of steam clears. Your photograph is printed on a strip of movie film.'],
    send:['record','Your call is on the listening tape. After “Papa” comes the clatter of a projector and your own laugh.'],
    leave:['laundry','You let the tape run out. Dryer three kept turning. A strip of film is caught in the seal.'],
  };
  const places={
    bridge:'the detour sign',espresso:'the coffee window',record:'Tower Records',
    laundry:'dryer three',soda:'the soda machine',gum:'the gum machine',press:'the newspaper boxes',
  };
  const postcards={
    print:['The morning edition','The paper runs your picture. Under it, twenty-seven names. At the very bottom Kit has pencilled another one, in the space you left beside his.'],
    voices:['A full house','The lights go out. Twenty-seven years of laughter pour from the speakers. Halfway through, the room joins in. You can hear exactly where Gost starts.'],
    album:['A family print','Nobody sees the last frame except Kit. Years later, when someone asks who took the photograph, he turns it over. There you are, holding the camera.'],
    duet:['Two seats','Gost puts one earphone against his son’s ear. You take the other. On the tape you both say “Again” at exactly the same time.'],
  };
  // Each scene has a physical clue and two ways to respond. A later scene
  // can follow either cut, including choices many chapters back.
  function scenes(ending,c,previous,hour) {
    const b=i=>c[i-1]==='1';
    const [first,opening]=openings[ending];
    const home=hour>=6&&hour<19?'Nora lifts the blind.':'Nora whispers through the grille.';
    const memory={
      warn:'“That detour brought my boy home,” Gost says.',
      stay:'Gost still has your coffee sleeve.',
      send:'Gost plays your call again.',
      leave:'Gost lets the silence run a little longer.',
    }[ending];
    const repeat={print:'Your old byline is still there.',voices:'You recognize the laugh from the last screening.',album:'There’s another negative tucked inside Kit’s album.',duet:'One earphone is still warm.'}[previous];
    return [
      ['The missing perforation',first,previous?repeat+' This time you catch the little hand at the edge of your photograph.':opening,
        'Read B6 at the papers or magnify it through the gum machine.',
        ['press','B6 lists a free screening on Halloween 1999. Your photograph illustrates it. A boy in the front row has circled your face.'],
        ['gum','Through the red plastic globe you see a boy standing behind you in the photograph. He’s holding a tiny movie camera.']],
      ['A second pair of eyes',b(1)?'record':'laundry',
        b(1)?'The headphones crackle. “I’m Kit. I took it. Can you tell how old I am?”':'The boy’s coat is here, still damp. A name on the tag reads KIT.',
        'Ask Nora at coffee or try Kit’s trick with the soda lever.',
        ['espresso',home+' “Kit was seven. He shot the whole night on Super 8. Gost lent him my camera.”'],
        ['soda','Pull both levers. Out rolls a cassette dated 2026. “I’m thirty-four now. Do you remember being seven?” It’s the boy from your photograph.']],
      ['Sound out of sync',b(2)?'laundry':'record',
        b(2)?'The dryer turns in time with Kit’s cassette. Every revolution brings back another word.':'Nora’s tape box says “Play beside the silent film.” Two sharp chimes mark the start.',
        'Trace the sound to the bridge or check the cinema listings at the papers.',
        ['bridge','Two loose bolts strike the detour sign. You heard them on the call. The boy was right here when the river rose.'],
        ['press','The last show was Cinema Paradiso. Someone clipped out the ending and pasted in a still of Kit waiting for a ride.']],
      ['The empty seat',b(3)?'gum':'espresso',
        b(3)?'A folded stub comes down the chute. Two seats. One half still untorn. Who would you have invited?':'“He saved a seat for his dad.” Nora slides a pair of tickets under the blind.',
        'Save the stub in the soda slot or dedicate a song at Tower Records.',
        ['soda','The machine gives change in ticket halves. Each bears a different year, starting in 1999. He saved that seat every Halloween.'],
        ['record','The clerk records your dedication. “For the man who always missed the feature.” He lets the needle run all the way to the label.']],
      ['The projectionist',b(4)?'press':'bridge',
        b(4)?'A review names the projectionist. While Kit waited downstairs, Gost was running the show.':'In the flood marks, a little drawing of a projection booth. Gost is inside, waving at Kit.',
        'Clean the glass at laundry or ask Nora about the booth over coffee.',
        ['laundry','The glass clears. In the reflection Gost turns a reel by hand, one frame at a time, looking for the moment his son disappeared.'],
        ['espresso','“I took over the projector,” Nora says. “Gost ran out to find Kit. He never saw who kept the kid company.”']],
      ['Reverse angle',b(5)?'soda':'gum',
        b(1)?'The red lens works again. The grown-up crouched beside Kit is wearing your clothes.':'A second print slides out. The face Kit circled in B6 belongs to you, twenty-seven years older.',
        'Follow your footprints to the detour or hear your voice at Tower Records.',
        ['bridge','Two sets of prints lead away from the water. You took the long way round together, counting headlights so Kit wouldn’t be scared.'],
        ['record','You hear yourself telling Kit the ending of E.T. Wrong on purpose. He keeps correcting you until he forgets to cry.']],
      ['A favor for Gost',b(6)?'laundry':'press',
        memory+' He’s found the reel. “Should Kit see what I was doing that night?”',
        'Invite Nora at coffee or leave Kit a note at the soda machine.',
        ['espresso','Nora brings her folding chair. “I’ll sit between them if I have to.” She knows which part Gost always wants to skip.'],
        ['soda','Kit writes back on the underside of a bottle cap. “I thought he chose the movie over me. Give me a minute.”']],
      ['The boy comes back',b(7)?'record':'gum',
        b(4)?'Your dedication plays again. A grown man mouths every word. He holds out the other earphone.':'The matching half of your ticket drops out. A man waits beside you, seven years old around the eyes.',
        'Meet Kit at the detour or tell his story through the papers.',
        ['bridge','Kit counts the headlights with you. He stops at twenty-seven. “I drove this road every year, hoping I could give you a lift back.”'],
        ['press','Kit signs his name beneath your photograph. “Please print the whole frame this time.” Now you can see what’s in your other hand.']],
      ['The scissors',b(8)?'laundry':'espresso',
        b(3)?'A splice curls loose. Kit cut the ending himself, just like the projectionist in Cinema Paradiso.':'The two chimes are scissors closing. Kit cut the last seconds out of his own film.',
        'Keep the cut at Tower Records or splice it back with gum.',
        ['record','You leave the gap. In six seconds of darkness, Kit finally says it aloud. “I thought if the movie ended, he’d go away.”'],
        ['gum','The pieces fit. Gost reaches Kit on the far side of the bridge. His wet jacket goes around the boy before he says a word.']],
      ['The invitation',b(9)?'soda':'bridge',
        b(7)?'Kit’s second bottle cap says “Ready.” Below it he asks who else gets to see a memory like this.':'Nora has set out three folding chairs. There’s room all the way down the road for more.',
        'Keep it small at coffee or invite the town through the papers.',
        ['espresso','Nora flips the sign to CLOSED and puts the kettle on. For once, everyone who needs to be here already is.'],
        ['press','The paper prints a tiny invitation. By dusk, the whole parking lot is full of people carrying blankets and their own missing pieces.']],
      ['House lights',b(10)?'laundry':'record',
        b(6)?'Kit starts telling E.T. wrong on purpose. His father laughs first. Who should run the last reel?':'You count the headlights again. Gost and Kit count with you. Who should run the last reel?',
        'Hand Kit the key at the gum machine or take the controls by the detour.',
        ['gum','Kit fits the little brass key into the projector. “Papa, this time sit down beside me.” Gost folds his coat over the empty chair.'],
        ['bridge','You feed the leader through the gate. The bridge becomes a silver screen. Father and son sit together where the road used to end.']],
      ['After the credits',b(11)?'soda':'espresso',
        (b(11)?'You stop the projector.':'Kit turns the key.')+(b(9)?' The embrace holds on screen.':' The last six seconds pass in darkness.')+' What should survive the night?',
        'Leave one photograph at the papers or a sound recording at Tower Records.',
        ['press'],['record']],
    ];
  }
  function create() {
    let page=null;
    const known=id=>typeof id==='string'&&Object.hasOwn(openings,id);
    try {
      const raw=window.localStorage.getItem(key);
      if(raw && raw.length<256) {
        const p=JSON.parse(raw);
        if(p?.v===1&&known(p.ending)&&typeof p.c==='string'&&/^[01]{0,12}$/.test(p.c)&&
          typeof p.open==='boolean'&&!(p.open&&p.c.length===12)&&
          (p.previous===''||typeof p.previous==='string'&&Object.hasOwn(postcards,p.previous))) {
          page={v:1,ending:p.ending,c:p.c,open:p.open,previous:p.previous};
        }
      }
    } catch { /* A private window can keep the bookmark in memory. */ }
    function save() {
      try {
        if(page)window.localStorage.setItem(key,JSON.stringify(page));
        else window.localStorage.removeItem(key);
      } catch { /* Storage can become full or unavailable mid-story. */ }
    }
    function coda() {
      if(page?.c.length!==12)return '';
      return page.c[9]==='1'?(page.c[11]==='1'?'voices':'print'):(page.c[11]==='1'?'duet':'album');
    }
    function next(hour) {
      return scenes(page.ending,page.c,page.previous,hour)[page.c.length];
    }
    function hint() {
      if(!page)return '';
      if(coda())return 'Another ending at Gost’s counter starts a new screening.';
      const [,place,,choice]=next();
      return page.open?choice:'Look for the next frame at '+places[place]+'.';
    }
    function start(ending) {
      if(!known(ending))return '';
      if(!page||coda()) {
        page={v:1,ending,c:'',open:false,previous:coda()};
        save();
      }
      return hint();
    }
    function visit(id,hour) {
      if(!page)return null;
      if(coda())return id==='tower'?[...postcards[coda()]]:null;
      const [name,place,clue,choice,a,b]=next(hour);
      const title=(page.c.length+1)+' / '+name;
      if(id==='tower')return [title,hint()];
      if(!page.open) {
        if(id!==place)return null;
        page.open=true;save();
        return [title,clue+' '+choice];
      }
      const answer=id===a[0]?a:id===b[0]?b:null;
      if(!answer)return null;
      page.c+=answer===a?'0':'1';
      page.open=false;save();
      if(coda())return [...postcards[coda()]];
      return [title,answer[1]+' Next, try '+places[next()[1]]+'.'];
    }
    return {start,visit,hint,reset(){page=null;save();},
      get progress(){
        const completed=page?.c.length||0,end=coda();
        return {active:!!page&&!end,chapter:page?Math.min(12,completed+1):0,total:12,completed,
          ending:page?.ending||'',done:!!end,coda:end,title:end?postcards[end][0]:page?next()[0]:''};
      },
    };
  }
  window.GosterReturns={create};
})();
