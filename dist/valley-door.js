/* The way into The Long Signal. The game itself is only fetched when somebody
   is about to play, so the rest of the site opens as quickly as before. */
(() => {
  'use strict';
  const PARTS = ['valley-body', 'valley-land', 'valley-move', 'valley-story', 'valley-view', 'valley-sound', 'valley-menu', 'valley-pose', 'valley'], SAVE = 'gm-valley-v1';
  const el = (tag, name, text) => { const node = document.createElement(tag); if (name) node.className = name; if (text != null) node.textContent = text; return node; };
  let coming = null, open = false;
  const add = (node) => new Promise((done, fail) => { node.onload = done; node.onerror = () => { node.remove(); fail(new Error('The game could not be loaded.')); }; document.head.append(node); });
  // Scripts run in this order, whatever order they arrive in.
  function warm() {
    return coming ??= (async () => {
      const look = el('link'); look.rel = 'stylesheet'; look.href = 'valley.css';
      await Promise.all([add(look), ...PARTS.map((name) => { const part = el('script'); part.async = false; part.src = name + '.js'; return add(part); })]);
    })().catch((error) => { coming = null; throw error; });
  }
  function saved() { try { const save = JSON.parse(localStorage.getItem(SAVE)); return save?.v === 1 && save.step > 0 ? save : null; } catch { return null; } }
  // Ends when the player leaves the game.
  async function start(options = {}) {
    if (open) return 'open'; open = true;
    try { await warm(); return await window.GosterValleyGame.start(options); } finally { open = false; if (holder?.isConnected) { mount(holder); holder.querySelector('button')?.focus({ preventScroll: true }); } }
  }
  let holder = null;
  function mount(target) {
    holder = target; const card = el('section', 'game-card'), copy = el('div', 'game-copy'), go = el('button', 'button primary', saved() ? 'Continue' : 'Play'), state = el('p');
    go.id = 'gameStart'; go.type = 'button'; state.setAttribute('role', 'status'); state.hidden = true;
    go.onclick = async () => { go.disabled = true; state.hidden = true; try { await start(); } catch { go.disabled = false; state.hidden = false; state.textContent = 'The game did not load. Check that this PC’s GosterMovies is running, then try again.'; } };
    copy.append(el('h2', '', 'The Long Signal'), el('p', '', 'Somebody dropped tomorrow’s news in the returns slot, and Gost is in it. Run the roofs, skate the ridge and drive the Porsche around Alder Pass to get the signal back before it airs.'), go, state);
    card.append(copy); target.replaceChildren(card);
    window.GosterStoreModels?.prepare().then(() => { const image = window.GosterStoreModels.picture('game-title'); if (!image || !card.isConnected) return; const view = el('canvas'); view.width = image.width; view.height = image.height; view.getContext('2d').drawImage(image, 0, 0); card.prepend(view); }).catch(() => {});
  }
  window.GosterGame = Object.freeze({ mount, start, warm, saved, get now() { return window.GosterValleyGame?.now || null; } });
})();
