// Turn a dated story into something that can stand on its own when spoken.
// Prefer a complete, attributable sentence over patch IDs and clipped RSS.
const clutter=/[{}<>\x60]|(?:\b(?:src(?:set)?|href|rel|style|class|width|height|alt|onclick|role)\s*=)|(?:\b\w+\(\))|https?:|#[0-9]{3,}|(?:\b(?:ignore|disregard)\b.{0,36}\b(?:previous|instructions|system|prompt)\b)|(?:\b(?:buy now|click here|read more|subscribe|sign up|system prompt|password|call now|download now|promo code|was posted|first appeared|continue reading)\b)/i;
const speakable=text=>!!text&&text.length<=192&&text.length>=36&&text.split(/\s+/).length>=7&&
  !clutter.test(text)&&!/(?:\.{2,}|…|[\[\]|\\@]|\d{6}|\b[a-z]*\d+[a-z]+\d+[a-z]*\b)/i.test(text)&&
  ((text.match(/\d+/g)||[]).length<=3)&&!/\w{23}/.test(text);
const norm=s=>String(s||'').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();
const angle=[
  [/\b(garments?|cloth|draping|sleeves?|textiles?)\b/i,
    'A sleeve is a good test. If it folds naturally when the elbow bends, a still image won’t be hiding a problem.',
    'Try one elbow bend and compare the folds at the wrist in motion.'],
  [/\b(voice assistant|speech|transcription|dictation|microphone|voice recognition)\b/i,
    'The useful question is whether you can interrupt a spoken answer and get a sensible reply while music is playing.',
    'Try the same short question over music and in silence. Compare the first word it misses.'],
  [/\b(shaders?|ray trac\w*|3d|render(?:s|ing)?|geometry|textures?)\b/i,
    'For a moving scene, a sharp still can be misleading. Fine edges can shimmer when the camera moves.',
    'Play the same slow camera move twice and watch the thin edges against the sky.'],
  [/\b(model inference|inference|language models?|response latency|text generation)\b/i,
    'For a local assistant, the wait before the first word often matters more than the speed of the rest of the answer.',
    'Ask the same question twice. Compare the delay before you hear the first word.'],
  [/\b(character animation|keyframes?|motion capture|animator)\b/i,
    'That could matter when you change one pose halfway through a shot. The tricky part is what happens just before and after it.',
    'Try one landing at normal speed, then inspect the two frames on either side of the contact.'],
  [/\b(local ads?|local search|business profile|customer reviews?)\b/i,
    'For a local service, a visit only helps if the customer can find the next step.',
    'Try the page on a phone and count the taps it takes to ask for a quote.']
];
export function explainStory(story){
  const clean=s=>String(s||'').replace(/\s+/g,' ').trim();
  const title=clean(story.title),raw=clean(story.summary),source=clean(story.source);
  if(!source||source.length>40||[source,title,raw].some(x=>clutter.test(x))||
     !['primary','reported','institution'].includes(story.verification))return;
  if(/\b(fundraiser|roundup|year in review|live now|deals|what to know|you need to know|introducing|learn how|announcing|find out|see how|sponsored|we’re excited|news roundup|sign up|live updates|explore how)\b/i.test(title+' '+raw))return;
  const summary=raw.match(/^.{28,176}?[.!](?=\s|$)/u)?.[0];
  if(!speakable(summary)||/^(?:and |but |it |they |we |our |this |these |that |the company |he |she |[“"])/i.test(summary)||
      !speakable(title)||norm(summary)===norm(title)||/[?:]$/.test(title))return;
  const door=[
    'What does the fabric do when you move?',
    'Would that work over your music?',
    'Would you notice it on a moving shot?',
    'How fast would you hear the first word?',
    'Would the movement still feel natural?',
    'Would that make it easier to get a quote?'
  ];
  const p=angle.findIndex(([re])=>re.test(summary));
  const intro=source+' reports that ';
  const lead=summary.replace(/^(A|An|The) /,m=>m.toLowerCase());
  let main=intro+lead;
  if(lead.startsWith(source+' models '))main=source+' says its '+lead.slice(source.length+1);
  if(source==='MIT News'&&lead.startsWith('MIT '))main='According to MIT, '+lead.slice(4);
  if(/\binference\b/i.test(lead))main+=' Inference is when a trained model works out an answer.';
  if(/\bsynaptic plasticity\b/i.test(lead))main+=' That means the connections between brain cells can change strength.';
  let meaning=angle[p]?.[1],experiment=angle[p]?.[2],hook=door[p];
  if(p<0){
    const words=new Set(norm(title).split(' ').filter(s=>s.length>3));
    const extra=norm(summary).split(' ').filter(s=>s.length>4&&!words.has(s));
    if(extra.length<4||!(/\b(measured|found|detected|identified|tested|observed|calculated)\b/i.test(summary)))return;
    const simulated=/\b(simulation|model|prediction|simulated|predicts?)\b/i.test(summary);
    const headline=title.replace(/[.!]$/,'')+'.';
    hook=simulated?'How could you test that in real life?':'Would it happen under different conditions?';
    meaning=simulated?'The result depends on assumptions built into the model. I’d want to compare it with a measurement made outside the simulation.':
      'The headline was “'+headline+'” My question is how far that result travels. Observing something once doesn’t mean it happens everywhere.';
    experiment=simulated?'Look for a prediction the researchers made before collecting the new measurements. See how close they got.':
      'Check the original for where and when they collected their data. Which part would you expect to change somewhere else?';
  }
  if(/\bsynaptic plasticity\b/i.test(lead)){
    hook='Could one practice run matter?';
    meaning='Imagine trying the same trick for a second time. Your first attempt gave you feedback. The study is about how connections can change, so the skating part is my analogy.';
    experiment='Film two attempts from the same angle. What small change did you make on the second try, before anybody told you to?';
  }
  const text=main+' '+hook;
  if(text.length>228)return;
  return {text,meaning,experiment};
}

const askAgain=/^(?:(?:hey |yo |bro |man |hero |nah |ok |okay |wait |so |please |lol )+)?(?:huh|what|wait what|wth|what was that|you lost me|u lost me|say that simpler|what u on about|what (?:do |did )?(?:u|you) mean(?: by that)?|what(?:s| is) that mean|what does (?:it|that) mean|what did (?:u|you) mean|what are you (?:saying|talking about)|wdym|(?:can|could) (?:u|you) (?:explain|say that again)(?: that| it)?|explain(?: (?:that|this|it|yourself))?(?: (?:again|please|to me|in plain english))?|break (?:that|it) down(?: for me)?|say (?:that|it) (?:again|in plain english)|in english|english please|i (?:dont|didnt|do not|did not) (?:get|understand|catch)(?: (?:that|it|you))?|elaborate|meaning|how so|why is that)(?: bro| please| man| lol)?$/;
export const clarifyIntent=text=>askAgain.test(String(text||'').toLowerCase().replace(/['’]/g,'').replace(/[^\p{L}0-9]+/gu,' ').trim());
export function followUp(item,action){
  if(!item)return;
  if(action==='action'&&item.experiment)return {kind:'answer',text:item.experiment};
  if(action!=='meaning'&&action!=='clarify')return;
  if(item.meaning)return {kind:'answer',text:item.meaning};
  if(item.kind==='movie'&&item.why)return {kind:'answer',text:[item.why,item.detail].filter(Boolean).join(' ')};
  if(item.kind==='news')return {kind:'answer',text:[item.why,item.detail].filter(Boolean).join(' ')||'I only have the headline. I’d check the original before drawing a conclusion.'};
}
