import {moveRequest,moveChoices} from './hero-moves.mjs';
import {cues} from './hero-lines.mjs';
import {plain} from './hero-runtime.mjs';
import {terms,matches} from './hero-memory.mjs';
import {mixedNews} from './hero-discovery.mjs';
import {clarifyIntent,explainStory} from './hero-clarity.mjs';

const moods={comedy:'comedy',funny:'comedy',laugh:'comedy',horror:'horror',scary:'horror',
  crime:'crime',mystery:'mystery',detective:'mystery',thriller:'thriller',thrillers:'thriller',
  suspense:'thriller',action:'action',drama:'drama',adventure:'adventure',fun:'comedy',romance:'romance'};
const fields=m=>[m.category,m.shelf,...(Array.isArray(m.genres)?m.genres:[])].filter(Boolean)
  .map(x=>plain(x,44).toLowerCase()).filter(Boolean);
const category={atmospheric:'atmospheric mystery',detectives:'detective story',symbols:'mystery',
  character:'character study',twists:'twisty thriller',conspiracies:'conspiracy thriller',
  scifi:'sci-fi',suspense:'suspense'};
const printable=s=>category[s]||s;
const filmKey=id=>'film-'+id;
export function rankFilms(entries,history,progress,memory,query='',random=Math.random){
  const active=new Set(progress.filter(p=>p.active||p.position>0&&p.duration>p.position).map(p=>p.id));
  const seen=new Set(),favorites=[],liked=new Map();
  const film=memory.profile().film;
  const keys=terms(query),requested=keys.map(k=>moods[k]).find(Boolean);
  const decade=query.match(/\b(19[5-9]0|20[01]0)s\b/i)?.[1];
  const era=decade?Number(decade):/\b90s\b/i.test(query)?1990:/\b00s\b/i.test(query)?2000:0;
  for(const m of entries){
    const info=history[m.id]?.value;
    if(info?.status==='watched'||info?.rating||active.has(m.id))seen.add(m.ref||m.id);
    if(info?.rating==='liked'){
      favorites.push(m);
      for(const tag of new Set(fields(m)))liked.set(tag,(liked.get(tag)||0)+1);
    }
  }
  const ranked=[],rankedKeys=new Set();
  for(const m of entries){
    const ref=m.ref||m.id;
    if(m.missing||!m.title||seen.has(ref)||rankedKeys.has(ref)||m.type==='series'||m.kind==='Series'||memory.blocked(filmKey(m.id)))continue;
    const info=history[m.id]?.value||{};
    const tags=fields(m),display=tags.map(printable);
    const cast=Array.isArray(m.cast)?m.cast.filter(s=>typeof s==='string'):[];
    const year=Number(m.year);
    if(era&&!(year>=era&&year<era+10))continue;
    if(requested&&!matches([...display,...tags].join(' '),[requested]).length)continue;
    const similar=[...tags].sort((a,b)=>(liked.get(b)||0)-(liked.get(a)||0)).find(t=>liked.has(t));
    const shared=cast.find(a=>favorites.some(f=>Array.isArray(f.cast)&&f.cast.includes(a)));
    const match=matches([m.title,...tags,...cast,...display].join(' '),keys);
    const period=film.eras.includes(Math.floor(year/10)*10+'s');
    const style=matches(display.join(' '),terms(film.traits.join(' ')));
    const score=(info.watchlist?21:0)+(info.inspo?6:0)+(info.status==='unwatched'?4:0)+
      (similar?Math.min(16,liked.get(similar)*2):0)+(shared?12:0)+(period?9:0)+style.length*5+
      match.length*12+(requested?8:0)+random()*9;
    const reasons=[info.watchlist?'You saved it for later.':'',shared?'You liked another film with '+shared+'.':'',
      similar?'There’s '+printable(similar)+' on your liked shelf.':'',
      period?'It fits the '+Math.floor(year/10)*10+'s era in your preferences.':'',
      info.inspo?'It’s in your Inspo.':'',display[0]?'It’s on the '+display[0]+' shelf.':''].filter(Boolean);
    const why=reasons[0]||'This one has no watched mark or resume point in the library.';
    const title=plain(m.title,120)+(year?' ('+year+')':'');
    const id=filmKey(m.id);
    ranked.push({id,movie:m.id,title,kind:'movie',topic:'film_tv_games',text:'How about '+title+'? '+why,
      why,detail:reasons[1]||'I skipped watched titles and unfinished films.',pose:'dvd',score});
    rankedKeys.add(ref);
  }
  const recent=new Map(memory.recent().map((id,i)=>[id,i]));
  return ranked.sort((a,b)=>(recent.get(b.id)??1000)-(recent.get(a.id)??1000)||b.score-a.score);
}
const choice=(id,label)=>({id,label});
export function suggestions(item){
  if(item?.kind==='move')return moveChoices(item.pose);
  const common=[choice('film','Pick a movie'),choice('story','What’s new?')];
  if(item?.meaning){
    const more=item.kind==='news'?'story':item.kind==='thought'?'thought':item.kind;
    return [choice('meaning','What do you mean?'),choice('action','Show me how'),
      choice('deeper','Go deeper'),choice(more,'Another one')];
  }
  if(item?.kind==='movie')return [choice('open','Open movie'),choice('reason','Why this one?'),choice('film','Another pick'),choice('funny','A comedy')];
  if(item?.kind==='news')return [choice('reason','Why it matters'),choice('action','Give me a next step'),choice('story','Next story'),choice('surprise','Outside my usual')];
  if(item?.kind==='quote')return [choice('meaning','What do you make of it?'),choice('action','Use it in a shot'),choice('quote','Another quote'),choice('story','What’s new?')];
  if(item?.kind==='fact')return [choice('meaning','Go deeper'),choice('action','Use it in a shot'),choice('fact','One more'),choice('film','Pick a movie')];
  if(item?.kind==='thought')return [choice('meaning','Run with it'),choice('trick','Show me a trick'),...common];
  if(item?.kind==='answer')return [choice('deeper','Go deeper'),choice('action','What’s my next step?'),...common];
  return [...common,choice('fact','Tell me a fact'),choice('trick','Show me a trick')];
}
const poseNames={stand:'stand',fish:'fish',hop:'hop',skate:'skate',push:'push',seat:'seat',smoke:'smoke'};
export function respondTo(text,last=''){
  const s=text.trim().toLowerCase();
  if(/^(?:how do (?:i|we) (?:do|try|use) (?:it|that)|show me how|give me an example|what can i try)[?.!]*$/.test(s))return 'action';
  if(clarifyIntent(s))return 'clarify';
  const move=moveRequest(s,last);
  if(move)return move;
  // Free speech can request a suggestion. It never opens an application,
  // follows a URL, uploads data, changes a preference or "remembers" itself.
  if(/\b(recommend|suggest|pick|choose|find|any|bring|give me|watch)\b/.test(s)&&
    /\b(movie|film|dvd|comedy|watch|movies|films|thriller|horror|action flick)\b/.test(s))return 'film';
  if(/\b(news|headlines?|updates?|releases?)\b/.test(s)&&!/\b(explain|why|mean|does|when|already)\b/.test(s)){
    if(/\b(business|ads|seo|clients?)\b/.test(s))return 'business';
    if(/\b(world|general|canada)\b/.test(s))return 'world';
    if(/\b(projects?|work|studio)\b/.test(s))return 'projects';
    if(/\b(tech|technology|developer|ai)\b/.test(s))return 'tech';
    return 'story';
  }
  if(/^(?:show|give|tell|drop|another|one more|a |any )/.test(s)&&/\b(?:a |another |one more |cool |weird |random )?fact\b/.test(s))return 'fact';
  if(/^(?:show|give|tell|drop|another|one more|a |any )/.test(s)&&/\bquote\b/.test(s))return 'quote';

  if(/^(?:please |can you |do |go )?(?:a |some )?(?:fish(?:ing)?|catch a fish)\b/.test(s))return 'fish';
  if(/^(?:please |can you |do |go )?(?:a |some )?push[ -]?ups?\b/.test(s))return 'push';
  if(/^(?:can you |go )?smoke a blunt\b/.test(s))return 'smoke';
  return '';
}

export function curator({memory,news,movies,now=Date.now,random=Math.random}){
  const choose=arr=>arr[Math.floor(random()*arr.length)];
  const message=text=>({kind:'info',text});
  let last='';
  function nextCue(kind,pose){
    const recent=new Map(memory.recent().map((id,i)=>[id,i]));
    const available=memory.topics();
    const options=cues.filter(c=>c.kind!=='move'&&(!kind||c.kind===kind)&&(!pose||c.pose===pose)&&!memory.blocked(c.id)&&
      !available.some(t=>t.id===c.topic&&t.score===0));
    const fresh=options.filter(c=>!recent.has(c.id));
    return choose(fresh)||options.sort((a,b)=>recent.get(b.id)-recent.get(a.id))[0];
  }
  async function select(action,query='',signal){
    const s=memory.settings();
    const muted=name=>memory.topics().some(t=>t.id===name&&t.score===0);
    if(action==='intro')return nextCue('thought')||nextCue('fact')||message('I’m here.');
    const ambient=action==='ambient';
    if(ambient){
      const pool=['thought','thought','thought','fact','fact','quote'];
      if(s.online)pool.push('story','story','story','story');
      if(s.library&&!muted('film_tv_games'))pool.push('film','film');
      action=choose(pool.filter(x=>x!==last));last=action;
    }
    if(['story','business','projects','surprise','opportunity','world','tech'].includes(action)){
      if(s.online){
        const channel=action==='story'?'all':action==='surprise'?'explore':action;
        const items=news.current();
        if(!items.length||!ambient)await news.refresh();
        else news.refresh().catch(()=>{});
        signal?.throwIfAborted();
        if(!memory.settings().online)return message('The public reader is off.');
        // A title is enough for the searchable list. Speaking out of the blue
        // needs a complete idea and a useful follow-up.
        const item=mixedNews(news.current(),memory,now(),random,channel,query,
          c=>!ambient||!!explainStory(c));
        if(item){
          const more=explainStory(item);
          if(more)return {...item,...more};
          if(!ambient)return item;
        }
      }
      if(!ambient)return message(s.online?'I don’t have a fresh, dated story for that one yet.':'Public headlines are off. You can switch them on in my settings.');
    }
    if(['film','funny'].includes(action)){
      if(s.library){
        const cards=await movies(action==='funny'?'comedy':query);
        signal?.throwIfAborted();
        if(cards.length&&memory.settings().library&&(!ambient||!memory.seen(cards[0].id)))return cards[0];
      }
      if(!ambient)return message(s.library?'I couldn’t match that on your shelf with a real cover. Try a different mood.':'Movie picks are off. Your library hasn’t changed.');
    }
    if(action==='trick')action=choose(['fish','hop','push','skate']);
    if(action==='smoke')return s.smoke?{kind:'thought',pose:'smoke',text:'Taking five on the camera.'}:message('That prop is off in my settings.');
    const kind=['fact','quote','thought'].includes(action)?action:'';
    return nextCue(kind,poseNames[action])||nextCue('thought')||message('I’m here. What’s on your mind?');
  }
  return {select};
}
