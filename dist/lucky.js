/* Local only. Dealing a ticket does not open a source or change the archive. */
(function (global) {
  function candidates(movies, state, limit, seen, random = Math.random) {
    const affinities = new Map();
    const tags = (m) => [...new Set([...(m.genres || []), m.category].filter(Boolean))];
    for (const m of movies) {
      const vote = state[m.id]?.rating;
      const delta = vote === 'liked' ? 1 : vote === 'disliked' ? -1 : 0;
      for (const tag of tags(m)) affinities.set(tag, (affinities.get(tag) || 0) + delta);
    }
    const rows = [];
    for (const m of movies) {
      const v = state[m.id] || {};
      if (
        m.year < 1990 ||
        m.year > 2012 ||
        m.type === 'series' ||
        seen.has(m.id) ||
        ['watched', 'possible'].includes(v.status) ||
        v.rating ||
        (limit && !(m.runtimeMinutes > 0 && m.runtimeMinutes <= limit))
      )
        continue;
      const best = tags(m).sort((a, b) => (affinities.get(b) || 0) - (affinities.get(a) || 0))[0];
      const match = affinities.get(best) || 0;
      const reason = v.watchlist
        ? 'Waiting on your watchlist'
        : match > 0
          ? 'A match for your likes'
          : 'A find from the back shelves';
      const weight =
        1 +
        (v.watchlist ? 3 : 0) +
        (v.status === 'unwatched' ? 1 : 0) +
        (m.year >= 1995 && m.year <= 2005 ? 1 : 0) +
        Math.max(-0.5, Math.min(3, match));
      rows.push({ m, reason, rank: Math.pow(random(), 1 / weight) });
    }
    return rows.sort((a, b) => b.rank - a.rank);
  }
  if (typeof module !== 'undefined') {
    module.exports = { candidates };
    return;
  }
  function mount({ counter, options, state, open }) {
    const doc = counter.ownerDocument;
    const seen = new Set();
    const button = doc.createElement('button');
    button.type = 'button';
    button.className = 'lucky-draw';
    button.textContent = 'Surprise me';
    const modal = doc.createElement('dialog');
    modal.className = 'lucky-ticket';
    modal.setAttribute('aria-labelledby', 'luckyTitle');
    modal.innerHTML =
      '<header><b>GOSTBUSTERS</b><span>STAFF PICK</span></header>' +
      '<section><h2 id="luckyTitle">Hero’s mystery rental</h2><p>Choose a length. Flip the case to reveal your pick.</p>' +
      '<label>Time tonight <select><option value="0">Any length</option><option value="100">Up to 100 min</option><option value="120">Up to 2 hours</option></select></label>' +
      '<div role="status"><strong></strong><span></span><small></small></div><div class="lucky-stamp" aria-hidden="true">BE KIND<br>REWIND</div>' +
      '<footer><button type="button">Flip the case</button><button type="button">Another pick</button><button type="button">Close</button></footer></section>';
    counter.append(button);
    doc.body.append(modal);
    const [flip, next, close] = modal.querySelectorAll('button');
    const limit = modal.querySelector('select');
    const [detail, meta, reason] = modal.querySelector('[role="status"]').children;
    let movie;
    function draw() {
      const pick = candidates(options(), state(), +limit.value, seen)[0];
      movie = pick?.m;
      flip.disabled = !pick;
      next.disabled = !pick && !seen.size;
      next.textContent = pick ? 'Another pick' : 'Shuffle again';
      if (movie) seen.add(movie.id);
      detail.textContent = movie
        ? movie.genres?.slice(0, 2).join(' / ') || 'Mystery selection'
        : 'Out of fresh picks';
      meta.textContent = movie
        ? [movie.year, movie.runtimeMinutes ? movie.runtimeMinutes + ' min' : null]
            .filter(Boolean)
            .join(' · ')
        : 'Change the time limit or browse more shelves.';
      reason.textContent = pick?.reason || '';
    }
    button.onclick = () => {
      draw();
      modal.showModal();
      (movie ? flip : limit).focus();
    };
    limit.onchange = draw;
    flip.onclick = () => {
      if (movie) {
        modal.close();
        open(movie, button);
      }
    };
    next.onclick = () => {
      if (!movie) seen.clear();
      draw();
      if (next.disabled) limit.focus();
    };
    close.onclick = () => modal.close();
  }
  global.GmLucky = { mount };
})(globalThis);
