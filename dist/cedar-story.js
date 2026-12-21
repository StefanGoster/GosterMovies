/* The visit stays in memory. Only the completed ending and one of three
   staff-pick rows go to the story bookmark, never the route or library. */
(() => {
  'use strict';
  const voices = {
    watch: {
      warn:['You looked for proof. In the end, you took the risk of being wrong.','Apollo 13','Listen to the room after the last transmission.'],
      stay:['You kept asking what happened. What you offered him was company.','Good Will Hunting','Watch the two men on the bench.'],
      send:['You chased a date on a piece of paper. Then you trusted a voice.','Contact','What would count as proof if you made the trip alone?'],
      leave:['You got close enough to change the ending and left it his.','Gattaca','Look for the last thing the doctor decides to overlook.'],
    },
    stay: {
      warn:['You took time for strangers. Then you tried to give a stranger more time.','Speed','Listen to the passengers once they learn each other’s names.'],
      stay:['You made a habit of staying a little longer. He noticed.','Groundhog Day','Which day would you keep if you could go home?'],
      send:['You listened to other people long enough to hear the words he couldn’t say.','Sleepless in Seattle','A boy gets his father on the radio. The rest can wait.'],
      leave:['You got close to him. You still let him tell the story in his own time.','The Iron Giant','Someone has to trust the giant with his own ending.'],
    },
    reach: {
      warn:['You ran toward the ringing. You spoke before you could be certain.','Back to the Future Part III','Would you put another date into that machine?'],
      stay:['You came for the impossible. You stayed for a cup of tea.','Toy Story','Watch who comes back when leaving would be easier.'],
      send:['You picked up a strange phone. In the end, you made the call.','You’ve Got Mail','Who are you when the other person can’t see you?'],
      leave:['You crossed twenty-seven years for an answer. Then you let the silence stand.','The Matrix','Remember the steak. What would you trade to forget?'],
    },
  };
  const changes={
    warn:['6:03 AM  /  The detour','The morning paper has changed. The last car took the long way home.',6.05],
    stay:['7:16 AM  /  Two cups','The coffee window opens early. Two cups have your name on them.',7.27],
    send:['11:58 PM  /  The other end','Three rings. A click. A small voice says, “I know, Papa.”',23.967],
    leave:['5:22 AM  /  Blank leader','The tape runs out. For the first time you can hear the river.',5.37],
  };
  const details = {
    press:'the missing page', record:'the listening booth', laundry:'dryer three',
    rider:'the driver', gum:'a quarter from the future', espresso:'a coffee', soda:'a bottle cap',
    tower:'the directory', bridge:'the detour', photo:'an unclaimed photo', phone:'the ringing', car:'a ticket', bench:'the bench',
    pump:'the last fill',pump4:'the fuel gauge',roadSlip:'the fuel receipt',freezer:'the cooler',
    taxi:'the taxi meter',wagon:'the mitten',pickup:'the truck bed',coupe:'the service tag',
    tapes:'the returned tapes',register:'the rental ledger',dial:'the wall clock',slot:'the return slot',
    loading:'the delivery manifest',wash:'the coin return',hardware:'the spare key',pizza:'the order slip',
    taco:'the takeout window',cafeNote:'the shift note',mill:'Annie',dj:'Jules',runner:'Sam',
  };
  const companyStops=new Set(['espresso','bench','rider','soda','gum','record','mill','dj','runner']);
  function visit(saved) {
    const order=[], visited=new Set();
    let trace='', ending='',echo='',read=false;
    if(saved && Object.hasOwn(changes,saved.ending) && Object.hasOwn(voices,saved.trace)) {
      ending=saved.ending;trace=saved.trace;read=true;
    }
    function notice(id) {
      if (ending || trace || !Object.hasOwn(details,id)) return;
      if (visited.has(id)) {
        if (!echo && order.at(-1)!==id) echo=id;
        return;
      }
      visited.add(id);order.push(id);
    }
    function remember() {
      if (trace) return trace;
      const stops=order.filter(id=>id!=='phone'&&id!=='car');
      const company=stops.filter(id=>companyStops.has(id)).length;
      const evidence=stops.length-company;
      const spoke=stops.some(id=>['rider','espresso','mill','dj','runner'].includes(id));
      trace=company>evidence && (company>1 || spoke)?'stay':evidence?'watch':'reach';
      return trace;
    }
    function decide(id) {
      if (ending || !Object.hasOwn(changes,id)) return;
      remember();
      ending=id;
      return changes[ending][2];
    }
    function receipt(take=true) {
      if (!ending) return null;
      if (take) read=true;
      const [line,title,reason]=voices[trace][ending];
      const key=title.replaceAll('’',"'");
      const film=window.GosterStoreStock?.movies.find(m=>m.title.replaceAll('’',"'")===key);
      const lead=echo?'You came back for '+details[echo]+'.':order.length?'It started with '+details[order[0]]+'.':'';
      return {title,film,reason,line,lead,change:changes[ending][1],stamp:changes[ending][0]};
    }
    return {notice,remember,decide,receipt,get read(){return read;},get ending(){return ending;},
      snapshot:()=>read?{ending,trace}:null,get hour(){return changes[ending]?.[2];},
      get first(){return details[order[0]]||'';},get repeat(){return echo;}};
  }
  window.GosterCedarStory={visit};
})();
