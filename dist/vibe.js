/* VIBE keeps its mood choices and unshown picks in memory. Neither drawing a
 * movie nor changing the weather creates a watch entry or a player session. */
(function (root) {
  'use strict';
  const discovery = typeof module === 'object' ? require('./discovery.js') : root.GosterDiscovery;
  const moods = [
    {category:'symbols', name:'Lost worlds', line:'Ancient clues and daring escapes', color:'#ffda92',
      path:'M12 2v3m0 14v3M2 12h3m14 0h3M8 16l2-6 6-2-2 6z M12 4a8 8 0 1 1-.01 0'},
    {category:'detectives', name:'Rainy noir', line:'Cold cases and crooked alibis', color:'#95d5ff',
      path:'M5 12a4 4 0 0 1 1-8 6 6 0 0 1 11 2 3 3 0 0 1 1 6M8 12l-3 5m9-5-5 9m11-9-5 9'},
    {category:'twists', name:'Mind games', line:'Unreliable memories and hidden motives', color:'#d4b5ff',
      path:'M21 13A9 9 0 1 0 12 21a7 7 0 1 0-7-7 5 5 0 1 0 5-5 3 3 0 1 0 3 3'},
    {category:'atmospheric', name:'After midnight', line:'Slow dread and eerie places', color:'#aac1ff',
      path:'M20 15A9 9 0 0 1 9 3a9.5 9.5 0 1 0 11 12M17 3v7m-3.5-3.5h7'},
    {category:'conspiracies', name:'Undercover', line:'Dangerous secrets and double lives', color:'#ffab9f',
      path:'M14 2 4 14h7l-1 8 10-12h-7z'},
    {category:'character', name:'Human nature', line:'Complicated people and unexpected bonds', color:'#ffc2d6',
      path:'M8 5a7 7 0 1 1 0 14A7 7 0 1 1 8 5m8 0a7 7 0 1 1 0 14A7 7 0 1 1 16 5'}
  ];

  // The original "symbols" theme covers both expeditions and occult horror.
  // Keep those apart when the selected cloud promises an adventure.
  function theme(movie) {
    if (discovery.moodsFor(movie,{}).includes('adventure')) return 'symbols';
    if (movie.category !== 'symbols') return movie.category;
    const words = [movie.title,movie.description,...(movie.genres || [])].join(' ');
    if (/^(The Da Vinci Code|Angels & Demons|Inferno)$/.test(movie.title)) return 'symbols';
    if (/\b(detective|inspector|investigation|investigator)\b/i.test(words)) return 'detectives';
    if (/\b(illusionist|magician|mathematician|riddle)\b/i.test(words)) return 'twists';
    return 'atmospheric';
  }

  function recommendations(movies, state) {
    const affinity = discovery.preferences(movies, state);
    const liked = movies.filter(m => state[m.id]?.status === 'watched' && state[m.id].rating === 'liked');
    const buckets = moods.map(mood => ({...mood, picks:[]}));
    const byTheme = new Map(buckets.map(group => [group.category,group]));
    for (const movie of movies) {
      const entry = state[movie.id] || {};
      const group = byTheme.get(theme(movie));
      if (!group || movie.type === 'series' || !discovery.recommendable(entry)) continue;
      const sharedCast = liked.find(film => film.cast?.some(actor => movie.cast?.includes(actor)));
      const similar = liked.find(film => theme(film) === group.category);
      const score = affinity(movie) + (entry.watchlist ? 7 : 0) + (entry.status === 'unwatched' ? 2 : 0)
        + (sharedCast ? 2 : 0) + (similar ? 2 : 0) + (movie.year >= 1995 && movie.year <= 2005 ? 1 : 0);
      const reason = entry.watchlist ? 'From your watchlist'
        : sharedCast ? 'Shares a cast member with ' + sharedCast.title
        : similar ? 'Because you liked ' + similar.title : group.line;
      group.picks.push({movie, score, reason});
    }
    for (const bucket of buckets) bucket.picks.sort((a,b) => b.score-a.score);
    return buckets;
  }
  function draw(picks, seen, random=Math.random) {
    let fresh = picks.filter(({movie}) => !seen.has(movie.id));
    if (!fresh.length) {
      for (const {movie} of picks) seen.delete(movie.id);
      fresh = picks;
    }
    if (!fresh.length) return null;
    // A little variety among close matches without losing a strong preference.
    const options = fresh.slice(0,6).filter(p => fresh[0].score - p.score < 4);
    const pick = options[Math.floor(random() * options.length)];
    seen.add(pick.movie.id);
    return pick;
  }
  if (typeof module === 'object') {
    module.exports = {recommendations,draw};
    return;
  }

  function el(tag, cls, text) {
    const element = document.createElement(tag);
    if (tag === 'button') element.type = 'button';
    element.className = cls;
    if (text) element.textContent = text;
    return element;
  }
  function icon(path) {
    const svg = document.createElementNS('http://www.w3.org/2000/svg','svg');
    svg.setAttribute('aria-hidden','true');
    svg.setAttribute('viewBox','0 0 24 24');
    const stroke = document.createElementNS(svg.namespaceURI,'path');
    stroke.setAttribute('d',path);
    svg.append(stroke);
    return svg;
  }

  function mount(container, {movies,getState,metadata,openFilm,posterURL,browse}) {
    const stage = el('div','vibe-sky');
    stage.setAttribute('aria-hidden','true');
    const heading = el('header','vibe-heading');
    const wordmark = el('h1','vibe-title','VIBE');
    heading.append(wordmark,el('p','vibe-subtitle','Choose a cloud. Find a movie.'));
    const choices = el('div','vibe-choices');
    choices.setAttribute('role','group');
    choices.setAttribute('aria-label','Movie moods');
    const buttons = moods.map((mood,index) => {
      const button = el('button','vibe-cloud');
      button.dataset.vibe = String(index);
      button.style.setProperty('--cloud-color',mood.color);
      button.title = mood.line;
      const name = el('span','vibe-name');
      name.append(icon(mood.path),el('span','',mood.name));
      button.append(name);
      button.addEventListener('click', () => choose(index));
      choices.append(button);
      return button;
    });

    const tray = el('div','vibe-tray');
    const cover = el('img','vibe-poster');
    cover.alt = '';
    cover.referrerPolicy = 'no-referrer';
    cover.onerror = () => { cover.hidden=true; };
    const info = el('div','vibe-info');
    info.setAttribute('role','status');
    info.setAttribute('aria-atomic','true');
    const eyebrow = el('p','vibe-eyebrow');
    const name = el('h2','vibe-movie');
    const reason = el('p','vibe-reason');
    info.append(eyebrow,name,reason);
    const actions = el('div','vibe-actions');
    const open = el('button','vibe-open');
    const openLabel = el('span','','Open movie');
    open.append(openLabel,icon('M4 12h16m-7-7 7 7-7 7'));
    const next = el('button','vibe-next');
    next.append(icon('M20 5v6h-6M4 19v-6h6m-6 1a8 8 0 0 0 15 2M5 8a8 8 0 0 1 15 2'),el('span','','Another pick'));
    const shuffle = el('button','vibe-random');
    shuffle.append(icon('M10 3c1 6 2 7 8 8-6 1-7 2-8 8-1-6-2-7-8-8 6-1 7-2 8-8Zm9-1v5m-2.5-2.5h5M18 15v6m-3-3h6'),el('span','','Surprise me'));
    actions.append(open,next,shuffle);
    tray.append(cover,info,actions);
    container.append(stage,heading,choices,tray);

    const seen = new Set();
    let sky, groups, selected = -1, current, active = false;
    function display() {
      const group = groups[selected];
      const movie = current?.movie;
      container.style.setProperty('--vibe-accent',group.color);
      buttons.forEach((button,i) => button.setAttribute('aria-pressed',String(i === selected)));
      sky?.select(selected);
      const duration = movie && (metadata[movie.id]?.runtimeMinutes || movie.runtimeMinutes);
      eyebrow.textContent = [group.name, movie?.year, duration && duration+' min'].filter(Boolean).join('   ·   ');
      name.textContent = movie?.title || 'No fresh picks in this cloud';
      reason.textContent = current?.reason || 'Explore another mood or add a new movie in Browse.';
      name.title = name.textContent;
      reason.title = reason.textContent;
      cover.hidden = !movie;
      if (movie) {
        const url = posterURL(movie);
        if (cover.getAttribute('src') !== url) cover.src = url;
      } else cover.removeAttribute('src');
      next.disabled = group.picks.length < 2;
      shuffle.disabled = !groups.some(g=>g.picks.length);
      openLabel.textContent = movie ? 'Open movie' : 'Browse';
      open.setAttribute('aria-label',movie ? 'Open ' + movie.title : 'Browse movies');
    }
    function choose(index) {
      if (!active || !groups[index]) return;
      selected = index;
      const picks = groups[index].picks;
      const eligible = picks.length > 1 ? picks.filter(p => p.movie.id !== current?.movie.id) : picks;
      current = draw(eligible,seen);
      display();
    }
    open.onclick = () => current ? openFilm(current.movie.id) : browse();
    next.onclick = () => choose(selected);
    shuffle.onclick = () => {
      const available = groups.map((group,i) => group.picks.length && i !== selected ? i : -1).filter(i => i >= 0);
      choose(available.length ? available[Math.floor(Math.random()*available.length)] : selected);
    };

    function updateMotion() {
      sky?.setActive(active && !document.hidden && !document.querySelector('dialog[open]'));
    }
    const dialogs = new MutationObserver(updateMotion);
    document.addEventListener('visibilitychange',updateMotion);
    window.addEventListener('pagehide',() => sky?.setActive(false));
    window.addEventListener('pageshow',updateMotion);
    return {
      show() {
        groups = recommendations(movies,getState());
        if (!active) {
          active = true;
          if (!sky) {
            try { sky = root.GosterVibeSky?.mount(stage,{buttons,onSelect:choose,count:buttons.length}); }
            catch { /* The fallback sky and every mood button remain interactive. */ }
          }
          dialogs.observe(document.body,{subtree:true,attributes:true,attributeFilter:['open']});
          updateMotion();
        }
        if (selected < 0) {
          const best = groups.reduce((winner,group,i) =>
            (group.picks[0]?.score ?? -Infinity) > (groups[winner].picks[0]?.score ?? -Infinity) ? i : winner,0);
          choose(best);
        } else {
          const retained = groups[selected].picks.find(p=>p.movie.id===current?.movie.id);
          if (retained) { current=retained; display(); }
          else choose(selected);
        }
      },
      hide() {
        if (!active) return;
        active=false;
        dialogs.disconnect();
        updateMotion();
      }
    };
  }
  root.GosterVibe={mount};
})(globalThis);
