/* The look of the whole app, chosen per device. This file runs before the page
   is drawn, so a chosen look never flashes the standard one first. */
(() => {
  'use strict';
  const KEY = 'gm-look-v1';
  // name: [title, line under it, page, bar, text, accent, poster, layout]
  const LOOKS = {
    cinema: ['Cinema', 'The classic. Dark, calm, a bar on top.', '#0b0c0f', '#1b1d23', '#f4f4f6', '#c8405e', '#39404d', 'top'],
    glass: ['Glass', 'Frosted, round and colourful.', '#18244a', '#4a5f97', '#e9f0ff', '#86b6ff', '#5b6fae', 'round'],
    side: ['Side menu', 'Everything down the left, more room for films.', '#0b0c0f', '#16181e', '#f4f4f6', '#c8405e', '#39404d', 'side'],
    magazine: ['Magazine', 'Warm, with book type and a centred front page.', '#14110e', '#14110e', '#f4ebdc', '#d9a441', '#4b3f30', 'middle'],
    rental: ['Rental', 'Blue and yellow, straight from a 1996 video store.', '#0d2262', '#1436a4', '#ffcf2e', '#ffcf2e', '#fffbea', 'case'],
    blackout: ['Blackout', 'Pure black and big covers, nothing else.', '#000', '#000', '#fff', '#fff', '#3a3a3e', 'big'],
    premiere: ['Premiere', 'A full-width feature and numbered picks for tonight.', '#0c0b0c', '#1b1416', '#fff', '#ff4858', '#62303a', 'rank'],
    panorama: ['Panorama', 'A floating feature and wide film stills.', '#080d16', '#243349', '#f4f8ff', '#aedaff', '#355681', 'wide'],
    lineup: ['Lineup', 'The feature beside a list of quick picks.', '#081715', '#132d29', '#f6fffa', '#70e8b7', '#2a5750', 'list'],
    parallax: ['Parallax', 'Browse floating cases in a coastal gallery at dusk.', '#080b13', '#17181e', '#f5f9ff', '#ffe2b9', '#51648d', 'depth'],
    pressing: ['Pressing', 'Spin a silver disc out of its sleeve.', 'scene'],
    orbit: ['Orbit', 'Turn the collection around a blue eclipse.', 'scene'],
    splice: ['Splice', 'Wind a curved strip of 35 mm film.', 'scene'],
    alcove: ['Alcove', 'Pull a case off a lamplit shelf.', 'scene'],
    passage: ['Passage', 'Glide between illuminated frames at dusk.', 'scene'],
    tuner: ['Tuner', 'Change channels on a vintage studio monitor.', 'scene'],
    mirage: ['Mirage', 'Lift glass spheres from an alpine lake.', 'scene'],
    helix: ['Helix', 'Spin a tower of prints in a cobalt studio.', 'scene'],
    folio: ['Folio', 'Leaf through an illustrated film journal.', 'scene'],
    marquee: ['Marquee', 'Walk the poster line outside a neon cinema.', 'scene'],
    drift: ['Drift', 'Float through a cloud of silver DVDs.', 'world'],
    bloom: ['Bloom', 'Open a flower made of light.', 'world'],
    metro: ['Metro', 'Catch a midnight train of films.', 'world'],
    prism: ['Prism', 'Split the light through crystal.', 'world'],
    motor: ['Motor', 'Load a mechanical disc changer.', 'world'],
    ripple: ['Ripple', 'Unfurl film sails underwater.', 'world'],
    vault: ['Vault', 'Turn the rings of a brass iris.', 'world'],
    polaroid: ['Instant', 'Pull a print from the camera.', 'world'],
    fold: ['Fold', 'Unfold a paper sculpture.', 'world'],
    drive: ['Night Drive', 'Fly through a city of billboards.', 'world'],
    reading: ['After Hours', 'Pull a case from a walnut shelf under warm brass lamps.', 'set'],
    kowloon: ['Kowloon', 'Browse a neon-lit waterfront in the rain.', 'set'],
    punchline: ['Laugh Track', 'Take the stage under a vintage comedy marquee.', 'set'],
    dossier: ['Case Files', 'Follow the clues across a detective’s pinboard.', 'set'],
    north: ['Northern Lights', 'Turn the cases under an aurora over a frozen lake.', 'set'],
    cirrus: ['Cloud Nine', 'Drift through a sunset in the clouds.', 'set'],
  };
  const sets = Object.keys(LOOKS).filter(n => LOOKS[n][2] === 'set');
  const threeD = Object.keys(LOOKS).filter(name => LOOKS[name][2] === 'scene');
  const worlds = Object.keys(LOOKS).filter(name => LOOKS[name][2] === 'world');
  const isWorld = name => worlds.includes(name) || sets.includes(name);
  const groupOf = name => sets.includes(name) ? sets : worlds.includes(name) ? worlds : threeD;
  const FOLLOW = 'gm-match-rooms-v1';
  const roomFor = { home:'reading', comedy:'punchline', all:'kowloon', watchlist:'north', inspo:'cirrus', watched:'dossier',
    possible:'dossier', unwatched:'kowloon', unmarked:'dossier', new:'cirrus' };
  let section = 'home', follow = false, previousChoice;
  const root = document.documentElement;
  const known = (name) => (Object.hasOwn(LOOKS, name) ? name : 'cinema');
  let chosen = 'cinema';
  try { chosen = known(localStorage.getItem(KEY)); } catch { /* The standard look is used. */ }
  try {
    const setting = localStorage.getItem(FOLLOW);
    // On an unconfigured Windows display, introduce the room for each
    // section. A previous theme or an explicit off switch always wins.
    follow = setting === 'on' || (setting === null && localStorage.getItem(KEY) === null &&
      Boolean(document.querySelector('meta[name="goster-desktop"]')));
  } catch {}
  previousChoice = chosen;
  if (follow) chosen = roomFor.home;
  function setLook() {
    root.dataset.look = chosen;
    root.toggleAttribute('data-set', sets.includes(chosen));
    root.toggleAttribute('data-world', isWorld(chosen));
    root.toggleAttribute('data-scene', isWorld(chosen) || threeD.includes(chosen));
  }
  setLook();

  // Keep the same four buttons for keyboard, touch and controller navigation.
  // The front case is full width. Each other button covers its exposed edge.
  let previousPick;
  let stage, loadingStage, kind;
  const covered = () => document.getElementById('cabinet')?.open || document.getElementById('gosterHome')?.open;
  window.addEventListener('gm-home-closed', syncStage);
  window.addEventListener('gm-cabinet-closed', syncStage);
  function syncStage() {
    if (covered()) return;
    const desired = isWorld(chosen) ? 'world' : threeD.includes(chosen) ? 'collection' : chosen === 'parallax' ? 'parallax' : null;
    if (kind !== desired || stage?.disposed) {
      stage?.dispose();
      stage = null;
      kind = desired;
    }
    if (!desired || !document.querySelector('script[data-pc-host]')) return;
    if (stage) stage.sync();
    else if (!loadingStage) {
      loadingStage = (desired === 'world' ? import('./worlds.js') : desired === 'collection' ? import('./collection.js') : import('./parallax-room.js'))
        .then(module => { if (kind === desired && !covered()) stage = module.startStage(); })
        .catch(() => { /* The standard cover and buttons still work. */ })
        .finally(() => {
          loadingStage = null;
          if (desired !== kind) syncStage();
        });
    }
  }
  function dressCases(screen) {
    const enabled = chosen === 'parallax';
    if (!enabled) previousPick = undefined;
    for (const shelf of screen.querySelectorAll('.home-feature-switcher')) {
      if (!enabled && !shelf.classList.contains('parallax-showcase')) continue;
      shelf.classList.toggle('parallax-showcase', enabled);
      const cases = [...shelf.querySelectorAll('.feature-switch')];
      const front = Math.max(0, cases.findIndex(item => item.getAttribute('aria-pressed') === 'true'));
      const hero = shelf.closest('.home-hero');
      if (enabled && !hero.querySelector('.parallax-room')) {
        const room = document.createElement('div');
        room.className = 'parallax-room';
        room.setAttribute('aria-hidden', 'true');
        room.innerHTML = '<i class="room-light"></i><i class="room-floor"></i>';
        hero.prepend(room);
      }
      if (!enabled) hero.querySelector('.parallax-room')?.remove();
      const change = enabled && previousPick && hero.dataset.movieId !== previousPick;
      shelf.classList.toggle('changing-case', Boolean(change));
      if (enabled) previousPick = hero.dataset.movieId;
      cases.forEach((item, i) => {
        item.classList.toggle('parallax-case', enabled);
        const art = item.querySelector('.feature-switch-art');
        if (enabled) {
          item.dataset.depth = (i + cases.length - front) % cases.length;
          art.dataset.spine = item.querySelector('.feature-switch-copy strong').textContent;
          if (!item.querySelector('.parallax-shell')) {
            const shell = document.createElement('span');
            shell.className = 'parallax-shell';
            shell.setAttribute('aria-hidden', 'true');
            art.before(shell);
            shell.append(art);
          }
        } else {
          delete item.dataset.depth;
          delete art.dataset.spine;
          item.querySelector('.parallax-shell')?.replaceWith(art);
        }
      });
    }
  }

  // Only Panorama needs landscape stills. Use the same sources as the hero.
  // Keep the full poster available if a title has no still or it fails to load.
  function prepareRows(screen) {
    dressCases(screen);
    const lineup = screen.querySelector('.home-feature-switcher');
    if (lineup) {
      const index = groupOf(chosen).indexOf(chosen);
      let dial = lineup.querySelector('.scene-dial');
      if (index < 0) dial?.remove();
      else {
        if (!dial) {
          dial = document.createElement('div');
          dial.className = 'scene-dial';
          dial.setAttribute('role', 'group');
          dial.setAttribute('aria-label', '3D looks');
          for (const [dir, icon] of [[-1, 'back'], [0, 'grid'], [1, 'next']]) {
            const b = document.createElement('button');
            b.type = 'button';
            b.setAttribute('aria-label', dir < 0 ? 'Previous 3D look' : dir ? 'Next 3D look' : 'Choose a 3D look');
            b.innerHTML = '<svg class="icon" aria-hidden="true"><use href="#i-' + icon + '"/></svg>';
            b.onclick = () => {
              const options = groupOf(chosen);
              if (dir) use(options[(options.indexOf(chosen) + dir + options.length) % options.length]);
              else {
                b.focus({preventScroll:true});
                document.getElementById('lookOpen').click();
              }
            };
            dial.append(b);
          }
          lineup.append(dial);
        }
        dial.children[1].textContent = LOOKS[chosen][0];
        dial.children[1].setAttribute('aria-description', 'Current look is ' + LOOKS[chosen][0]);
      }
    }
    syncStage();
    if (chosen !== 'panorama' || window.GosterOffline?.active()) return;
    for (const card of screen.querySelectorAll('.home-card')) {
      const url = window.GOSTER_DISCOVERY_DATA?.[card.dataset.movieId]?.backdrop;
      if (!/^https:\/\//.test(url) || card.querySelector('.look-still')) continue;
      const still = document.createElement('img');
      still.className = 'look-still';
      still.alt = '';
      still.decoding = 'async';
      still.loading = 'lazy';
      still.referrerPolicy = 'no-referrer';
      still.onload = () => still.classList.add('ready');
      still.onerror = () => still.remove();
      card.querySelector('.poster-gradient').before(still);
      still.src = url;
    }
  }

  function followSection(name) {
    section = name;
    if (follow && chosen !== (roomFor[section] || previousChoice)) apply(roomFor[section] || previousChoice);
  }
  function setFollow(value) {
    follow = value;
    document.getElementById('lookFollow')?.setAttribute('aria-pressed',String(follow));
    try { localStorage.setItem(FOLLOW, follow ? 'on' : 'off'); } catch {}
  }
  function use(name) {
    setFollow(false);
    previousChoice = known(name);
    try { localStorage.setItem(KEY, previousChoice); } catch {}
    apply(previousChoice);
  }
  function apply(name) {
    const previous = chosen;
    chosen = known(name);
    setLook();
    if (previous !== chosen) {
      if (previous === 'panorama') document.querySelectorAll('.look-still').forEach(image => image.remove());
      prepareRows(document);
    }
    for (const card of document.querySelectorAll('.look-card')) card.setAttribute('aria-pressed', String(card.dataset.look === chosen));
    const label = document.querySelector('#lookOpen small');
    if (label) label.textContent = LOOKS[chosen][0];
    // Rooms and rows measure themselves again.
    window.dispatchEvent(new Event('resize'));
  }

  // A small drawing of the front page in each look.
  function drawing([, , page, bar, text, accent, poster, layout]) {
    const at = (x, y, w, h, fill, r = 2) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${fill}"/>`;
    const side = layout === 'side', left = side ? 52 : 12, middle = layout === 'middle', big = layout === 'big', round = layout === 'round' ? 5 : middle ? 0 : 2;
    let out = at(0, 0, 200, 112, page, 0);
    const svg = () => `<svg viewBox="0 0 200 112" aria-hidden="true">${out}</svg>`;
    if (layout === 'depth') {
      out += at(7, 5, 186, 10, bar, 4) + at(14, 9, 21, 2, accent) + at(41, 9, 37, 2, poster);
      out += at(12, 31, 54, 9, text) + at(12, 45, 39, 3, poster) + at(12, 54, 25, 9, accent, 4);
      out += '<circle cx="168" cy="49" r="19" fill="#aab3f3"/><circle cx="168" cy="49" r="5" fill="#293957"/>';
      for (let i = 0; i < 4; i++) {
        const x = 84 + i * 15, y = 29 - i * 3;
        out += `<g transform="rotate(${i * 3 - 10} ${x} 67)">` + at(x, y, 36, 44 + i * 4, text)
          + at(x + 2, y + 1, 33, 42 + i * 4, ['#355c7f','#b8796d','#443e76','#29877e'][i])
          + at(x + 7, y + 29 + i * 3, 21, 3, text) + '</g>';
      }
      for (let i = 0; i < 9; i++) out += at(11 + 21 * i, 86, 17, 26, i % 2 ? bar : poster);
      return svg();
    }
    if (['rank', 'wide', 'list'].includes(layout)) {
      const wide = layout === 'wide', list = layout === 'list', rank = layout === 'rank';
      out += at(wide ? 28 : 0, 3, wide ? 144 : 200, 10, bar, wide ? 5 : 0);
      for (let i = 0; i < 4; i++) out += at((wide ? 39 : 11) + 20 * i, 6.5, 14, 3, i ? '#ffffff80' : accent);
      out += at(wide ? 8 : 0, 16, wide ? 184 : list ? 125 : 200, 53, bar, wide ? 7 : 0);
      out += at(list ? 87 : 127, 16, list ? 38 : 59, 53, poster, wide ? 7 : 0);
      out += at(16, 31, 58, 9, text) + at(16, 44, 42, 3, '#ffffff80') + at(16, 52, 24, 8, rank ? text : accent, wide ? 4 : 1);
      if (list) for (let i = 0; i < 4; i++) out += at(131, 16 + 14 * i, 61, 11, bar) + at(133, 17 + 14 * i, 7, 9, poster) + at(144, 20 + 14 * i, 35, 3, i ? '#ffffff80' : accent);
      if (wide) for (let i = 0; i < 4; i++) out += at(80 + i * 10, 62, 8, 2, i ? '#ffffff55' : text);
      out += at(10, 74, 35, 3, rank ? accent : text);
      for (let i = 0; i < (wide ? 4 : rank ? 5 : 8); i++) {
        const x = 10 + i * (wide ? 47 : rank ? 37 : 23);
        if (rank) out += `<text x="${x}" y="106" font-size="21" font-weight="bold" fill="${text}">${i + 1}</text>`;
        out += at(x + (rank ? 12 : 0), 82, wide ? 43 : 19, wide ? 24 : 28, poster, wide ? 4 : 1);
      }
      return svg();
    }
    out += side ? at(0, 0, 42, 112, bar, 0) + [0, 1, 2, 3, 4].map((i) => at(8, 14 + i * 11, i ? 22 : 26, 4, i ? '#ffffff55' : accent)).join('')
      : at(big || middle ? 0 : 8, big || middle ? 0 : 5, big || middle ? 200 : 184, 13, bar, layout === 'round' ? 7 : middle || big ? 0 : 3) + [0, 1, 2, 3].map((i) => at(16 + i * 20, big || middle ? 4.5 : 9.5, 13, 4, i ? '#ffffff66' : accent)).join('');
    const width = middle ? 84 : 74, x = middle ? 100 - width / 2 : left;
    out += at(x, 32, width, 10, text, middle ? 0 : 2) + at(x + (middle ? 14 : 0), 46, middle ? width - 28 : 52, 3, '#ffffff66') + at(x + (middle ? 26 : 0), 53, 32, 8, accent, round + 1);
    const wide = big ? 32 : 23, tall = big ? 40 : 32;
    for (let i = 0, p = left; p + wide < 204; i++, p += wide + 6) out += (layout === 'case' ? at(p - 1.5, 110 - tall - 4, wide + 3, tall + 8, poster, 1) + at(p, 110 - tall - 2.5, wide, tall - 5, '#3c59c0', 1) : at(p, 110 - tall, wide, tall + 4, poster, round));
    return svg();
  }

  function build() {
    const menu = document.getElementById('toolsMenu'), after = document.getElementById('tvFullscreen');
    if (!menu || !after) return;
    const dialog = document.createElement('dialog');
    dialog.id = 'lookDialog';
    dialog.className = 'dialog look-dialog';
    dialog.setAttribute('aria-labelledby', 'lookTitle');
    dialog.innerHTML = '<div class="dialog-header"><div><p class="eyebrow">DISPLAY</p><h2 id="lookTitle">Choose a look</h2><p class="dialog-copy">It changes right away, on this device only.</p></div><button class="icon-button" type="button" aria-label="Close looks"><svg class="icon"><use href="#i-close"/></svg></button></div><div class="look-choices" role="group" aria-label="Looks"></div>';
    dialog.querySelector('.icon-button').onclick = () => dialog.close();
    dialog.onclick = (event) => { if (event.target === dialog) dialog.close(); };
    const choices = dialog.querySelector('.look-choices');
    const hint = dialog.querySelector('.dialog-copy');
    const classicHint = hint.textContent;
    const groups = document.createElement('div');
    groups.className = 'look-groups';
    groups.setAttribute('role', 'group');
    groups.setAttribute('aria-label','Look categories');
    const automatic = document.createElement('button');
    automatic.id = 'lookFollow';
    automatic.type = 'button';
    automatic.setAttribute('aria-pressed', String(follow));
    automatic.textContent = 'Match rooms to sections';
    automatic.onclick = () => {
      setFollow(!follow);
      apply(follow ? roomFor[section] || previousChoice : previousChoice);
      dialog.close();
    };
    choices.before(automatic);
    const category = name => sets.includes(name) ? 'set' : worlds.includes(name) ? 'world' : threeD.includes(name) ? 'scene' : 'classic';
    function showGroup(type) {
      choices.classList.toggle('spatial', type !== 'classic');
      choices.classList.toggle('sets', type === 'set');
      automatic.hidden = type !== 'set';
      for (const b of groups.children) b.setAttribute('aria-pressed', String(b.dataset.group === type));
      for (const card of choices.children) card.hidden = category(card.dataset.look) !== type;
      hint.textContent = type === 'set' ? 'Choose one room, or let each section have its own.' : type === 'world' ? 'Full-page 3D. Drag the artwork or explore the shelves.' :
        type === 'scene' ? 'Drag the artwork on Home or select a numbered film.' : classicHint;
      choices.scrollTop = 0;
    }
    for (const [type, label] of [['classic','Classic'],['scene','3D looks'],['world','Worlds'],['set','Rooms']]) {
      const tab = document.createElement('button');
      tab.type = 'button';
      tab.textContent = label;
      tab.dataset.group = type;
      if (type === 'scene') tab.className = 'look-jump';
      tab.onclick = () => {
        showGroup(type);
        (choices.querySelector('.look-card[aria-pressed=true]:not([hidden])') || choices.querySelector('.look-card:not([hidden])')).focus();
      };
      groups.append(tab);
    }
    dialog.querySelector('.icon-button').before(groups);
    for (const [name, look] of Object.entries(LOOKS)) {
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'look-card';
      card.dataset.look = name;
      card.setAttribute('aria-pressed', String(name === chosen));
      const preview = category(name) !== 'classic'
        ? '<img loading="lazy" alt="" width="480" height="270" src="' + look[2] + '-' + name + '.webp">'
        : drawing(look);
      card.innerHTML = preview + '<strong></strong><span></span>';
      card.querySelector('strong').textContent = look[0];
      card.querySelector('span').textContent = look[1];
      card.toggleAttribute('data-spatial', category(name) !== 'classic');
      card.onclick = () => {
        use(name);
        if (category(name) !== 'classic') dialog.close();
      };
      choices.append(card);
    }
    document.body.append(dialog);
    const open = document.createElement('button');
    open.type = 'button';
    open.id = 'lookOpen';
    open.className = 'menu-action';
    open.innerHTML = '<svg class="icon" aria-hidden="true"><use href="#i-grid"/></svg><span>Choose a look</span><small></small>';
    open.querySelector('small').textContent = LOOKS[chosen][0];
    let returnTo;
    const show = (rooms, source) => {
      returnTo = source || document.activeElement?.closest('.scene-dial button');
      menu.open = false;
      showGroup(rooms ? 'set' : category(chosen));
      dialog.showModal();
      (choices.querySelector('[aria-pressed=true]:not([hidden])') || choices.querySelector('button:not([hidden])')).focus();
    };
    open.onclick = () => show(false);
    document.addEventListener('gm-rooms', event => show(true, event.target));
    dialog.addEventListener('close', () => {
      if (returnTo?.isConnected) returnTo.focus({preventScroll:true});
      else menu.querySelector('summary').focus();
      returnTo = null;
    });
    after.after(open);
    // Use consistent line weights and alignment for late-added PC actions.
    const glyphs = {tvHelp:'pad',torrentOpen:'torrent',pcSettings:'disk',pcPairShortcut:'devices',
      exportList:'save',importList:'upload',restoreList:'back',reviewCopies:'copy',recoveryExport:'save',aboutArchive:'info'};
    const decorate = () => {
      for(const [id,icon] of Object.entries(glyphs)){
        const item=document.getElementById(id);
        if(!item||item.querySelector('.icon'))continue;
        item.insertAdjacentHTML('afterbegin','<svg class="icon" aria-hidden="true"><use href="#i-'+icon+'"/></svg>');
      }
    };
    decorate();
    menu.addEventListener('toggle',decorate);
    syncStage();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', build); else build();
  window.GosterLooks = Object.freeze({ names: Object.keys(LOOKS), use, current: () => chosen, prepareRows, followSection,
    roomNames: Object.freeze(sets.map(id => Object.freeze([id,LOOKS[id][0]]))),
    room: () => sets.includes(chosen) ? chosen : roomFor[section] || 'reading' });
})();
