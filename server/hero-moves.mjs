// Both typed requests and reviewed voice drafts take this path. Only a
// bounded vocabulary can trigger a local performance. No model output,
// article, filename or profile note is ever interpreted as a command.
import {onBoard,tricks} from '../tools/wallpaper/hero-tricks.js';

const calls={
  spin:['Backside 360','Full three. Watch the shoulders.','A full three? Bet. Coffee’s in the splash zone.'],
  front:['Frontside 360','Front three. Coming around the other way.','Front three. Save me a little room.'],
  half:['Backside 180','Back one eighty. Rolling out switch.','Back one. Watch the catch.'],
  fsHalf:['Frontside 180','Front one eighty. Watch the landing.','Front one. I like your taste.'],
  tre:['Tre flip','Tre flip. Back foot does the work.','Scoop, flick, catch. That’s the tre.'],
  skate:['Kickflip','One kickflip. Right over the bolts.','Fine, one kickflip. Try to act surprised.'],
  heel:['Heelflip','Heelflip. Watch the front heel.','Heel side this time. Keep that cup still.'],
  ollie:['Ollie','Straight ollie. Let’s level it out.','No spin. Just pop.'],
  shuv:['Pop shove-it','Pop shuv. Just the deck turns.','Quick little pop shuv.'],
  shuv3:['360 shove-it','Three shuv. Board goes all the way around.','One full scoop. No flip.'],
  varial:['Varial kickflip','Varial flip. Pop shuv and a flick.','A little scoop, a little flick.'],
  bigspin:['Bigspin','Bigspin. Three for the board, half for me.','Bigspin. Try to follow the back foot.'],
  fsFlip:['Frontside flip','Frontside flip. Shoulders first, then the flick.','Frontside flip. Try to catch the grip tape.'],
  gazelle:['Gazelle spin','Gazelle. I turn once, the deck goes another half.','Gazelle spin. Hope you brought the wide lens.'],
  under:['360 inward heel','Three sixty inward heel. Watch the scoop.','Inward heel, all the way around.'],
  display:['Show the deck','Check the scuffs on this one.','Look at that tail. That’s mileage.']
};
export const moves=Object.keys(calls);
export const moveLabel=name=>Object.hasOwn(calls,name)?calls[name][0]:'';
export const moveLines=moves.flatMap(pose=>calls[pose].slice(1).map((text,i)=>({
  id:'move-'+pose+'-'+i,pose,text,kind:'move',topic:'media_and_game_dev'
})));
const clean=raw=>raw.toLowerCase().normalize('NFKC')
  .replace(/[’']/g,'').replace(/[^a-z0-9]+/g,' ').trim()
  .replace(/\b(?:three hundred (?:and )?sixty|three six(?:ty| zero)|3 60|360 degrees?)\b/g,'360')
  .replace(/\b(?:one eighty|one hundred (?:and )?eighty|1 80|180 degrees?)\b/g,'180')
  .replace(/\b(?:tres?|trey|tray|three|3|360) ?flips?\b/g,'treflip')
  .replace(/\b(?:shov|shuv)(?:e)?(?: it|it| its|its|s)?\b/g,'shuv')
  .replace(/\bback ?side\b/g,'bs').replace(/\bfront ?side\b/g,'fs');
const patterns=[
  ['fsFlip',/^(?:fs|front) (?:flip|kick ?flip)$/],['gazelle',/^gazelle(?: spin)?$/],
  ['under',/^(?:360|three|3) inward heel(?: ?flip)?$/],
  ['display',/^(?:(?:your|the|that|my|our|this|new|real|actual|original|other|red|aperture|reel|skate) )*(?:deck|board|skateboard)(?: graphic| art| up close)?$/],
  ['tre',/^(?:treflip|tre|trey|tray|360 kick ?flip)$/],
  ['shuv3',/^(?:360|3|three) (?:pop ?)?shuv$/],['shuv',/^(?:pop ?)?shuv$/],
  ['bigspin',/^big ?spin$/],['varial',/^varial(?: kick)? ?flip$/],
  ['front',/^(?:fs|front) (?:360|3|three)(?: spin)?$/],['fsHalf',/^(?:fs|front) (?:180|one|1)$/],
  ['half',/^(?:(?:bs|back) )?(?:180|one eighty)(?: spin)?$/],
  ['spin',/^(?:(?:bs|back) )?(?:360|a full spin|full spin|3|three)(?: spin| turn| on your board)?$/],
  ['ollie',/^oll(?:ie|y)s?$/],['heel',/^heel ?flips?$/],['skate',/^(?:kick ?flips?|flips?)$/],
  ['trick',/^(?:skate(?:board)?(?: trick)?|tricks?|something (?:cool|sick)|something on (?:your|the) board)$/],
  ['hop',/^(?:parkour|do parkour|jump|jump around|hop|back ?flip)$/],
  ['seat',/^(?:sit|chill|sit down|take a seat|sit on (?:the )?camera|take five)$/]
];
export function moveRequest(raw,last=''){
  let s=clean(raw);
  if(!s||s.length>160)return '';
  // Keep negation, questions about technique and creative briefs in chat.
  if(/\b(?:dont|cant|not|never|explain|teach|how|what|who|why|when|should|meaning|movie|film|news|price)\b/.test(s))return '';
  s=s.replace(/^(?:(?:hey|yo+|ay+|aye|heyoo?|hero|bro+|bruh|man|dude|aight|okay|ok|now|please|pls|plz|can (?:you|u|ya)|could (?:you|u|ya)|would (?:you|u|ya)|will (?:you|u|ya)|lets see(?: you)?|lemme see|let me see|i wanna see|i want (?:you|u) to|go ahead(?: and)?|go on|go) )+/,'')
    .replace(/(?: (?:bro+|man|dude|hero|please|pls|plz|for me|now|rn|real quick|right now|lol|lmao|on the desk|on the table|on (?:the|your) (?:skate)?board))+$/,'');
  if(/^(?:again|do (?:it|that) again|one more(?: time)?|another one|run (?:it|that) back|same (?:one|trick)|send it|do another(?: one)?|run it again)$/.test(s))
    return Object.hasOwn(calls,last)?last:'';
  if(/^(?:other way|the other way|now the other way|other direction|reverse it)$/.test(s))
    return ({spin:'front',front:'spin',half:'fsHalf',fsHalf:'half',skate:'heel',heel:'skate'})[last]||'';
  if(/^(?:what else you got|mix it up|switch it up|another trick|surprise me on (?:the|your) board)$/.test(s))return 'trick';
  const verb=/^(?:do|show(?: me| us)?|try|pop|hit(?: me with)?|throw(?: down)?|bust(?: out)?|pull(?: off)?|land|drop|send|rip|give (?:us|me)|whip out|spin|bring(?: out)?|hold up|flip over|run|gimme|make) /;
  const request=verb.test(s);
  if(!/^(?:pop ?shuv|pop 360 shuv)$/.test(s))s=s.replace(verb,'');
  if(/^(?:a |the |your |the new |your new )?(?:new )?(?:board|deck|skateboard|skate)$/.test(s)&&/\b(?:show|bring|see|hold|deck|check)\b/.test(clean(raw)))return 'display';
  s=s.replace(/^(?:(?:a|an|another|some|that|clean|steezy|sick|proper|nice|little|quick|fat|huge) )+/,'')
     .replace(/ (?:again|for once|real slow)$/,'');
  if(!request&&/^(?:your |the )?(?:skateboard|three|3)$/.test(s))return s==='skateboard'?'trick':'';
  for(const [name,pattern] of patterns)if(pattern.test(s))return name;
  if(request&&/\b(?:grind|boardslide|crook|darkslide|hardflip|laser flip|kickflip|flips?|manual|impossible|nollie|fakie|switch|shuv|540|720|900|1080|rail|half cab|halfcab)\b/.test(s))return 'unlearned';
  return '';
}
export function nextRide(last,random){
  const list=Object.keys(tricks).filter(name=>name!==last);
  return list[Math.floor(random()*list.length)];
}
export function requestCue(pose,style,lastId){
  const choices=moveLines.filter(item=>item.pose===pose);
  if(style==='plain')return {pose,kind:'move',text:moveLabel(pose)+'.'};
  return lastId?choices.find(c=>c.id!==lastId)||choices[0]:choices[style==='bold'?1:0];
}
export function moveChoices(pose){
  if(!onBoard(pose)&&pose!=='display')return;
  const ids=pose==='display'?['tre','spin','skate','trick']:[pose,pose==='spin'?'tre':'spin','display','trick'];
  return ids.map((id,i)=>({id,label:i===0&&pose!=='display'?'Run it back':id==='trick'?'Surprise me':moveLabel(id)}));
}
