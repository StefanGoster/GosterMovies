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
  };
  const root = document.documentElement;
  const known = (name) => (Object.hasOwn(LOOKS, name) ? name : 'cinema');
  let chosen = 'cinema';
  try { chosen = known(localStorage.getItem(KEY)); } catch { /* The standard look is used. */ }
  root.dataset.look = chosen;

  function use(name) {
    chosen = known(name);
    root.dataset.look = chosen;
    try { localStorage.setItem(KEY, chosen); } catch { /* It lasts until this tab closes. */ }
    for (const card of document.querySelectorAll('.look-card')) card.setAttribute('aria-pressed', String(card.dataset.look === chosen));
    // Rooms and rows measure themselves again.
    window.dispatchEvent(new Event('resize'));
  }

  // A small drawing of the front page in each look.
  function drawing([, , page, bar, text, accent, poster, layout]) {
    const at = (x, y, w, h, fill, r = 2) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${fill}"/>`;
    const side = layout === 'side', left = side ? 52 : 12, middle = layout === 'middle', big = layout === 'big', round = layout === 'round' ? 5 : middle ? 0 : 2;
    let out = at(0, 0, 200, 112, page, 0);
    out += side ? at(0, 0, 42, 112, bar, 0) + [0, 1, 2, 3, 4].map((i) => at(8, 14 + i * 11, i ? 22 : 26, 4, i ? '#ffffff55' : accent)).join('')
      : at(big || middle ? 0 : 8, big || middle ? 0 : 5, big || middle ? 200 : 184, 13, bar, layout === 'round' ? 7 : middle || big ? 0 : 3) + [0, 1, 2, 3].map((i) => at(16 + i * 20, big || middle ? 4.5 : 9.5, 13, 4, i ? '#ffffff66' : accent)).join('');
    const width = middle ? 84 : 74, x = middle ? 100 - width / 2 : left;
    out += at(x, 32, width, 10, text, middle ? 0 : 2) + at(x + (middle ? 14 : 0), 46, middle ? width - 28 : 52, 3, '#ffffff66') + at(x + (middle ? 26 : 0), 53, 32, 8, accent, round + 1);
    const wide = big ? 32 : 23, tall = big ? 40 : 32;
    for (let i = 0, p = left; p + wide < 204; i++, p += wide + 6) out += (layout === 'case' ? at(p - 1.5, 110 - tall - 4, wide + 3, tall + 8, poster, 1) + at(p, 110 - tall - 2.5, wide, tall - 5, '#3c59c0', 1) : at(p, 110 - tall, wide, tall + 4, poster, round));
    return `<svg viewBox="0 0 200 112" aria-hidden="true">${out}</svg>`;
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
    for (const [name, look] of Object.entries(LOOKS)) {
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'look-card';
      card.dataset.look = name;
      card.setAttribute('aria-pressed', String(name === chosen));
      card.innerHTML = drawing(look) + '<strong></strong><span></span>';
      card.querySelector('strong').textContent = look[0];
      card.querySelector('span').textContent = look[1];
      card.onclick = () => use(name);
      choices.append(card);
    }
    document.body.append(dialog);
    const open = document.createElement('button');
    open.type = 'button';
    open.id = 'lookOpen';
    open.className = 'menu-action';
    open.innerHTML = '<svg class="icon" aria-hidden="true"><use href="#i-grid"/></svg><span>Choose a look</span>';
    open.onclick = () => {
      menu.open = false;
      dialog.showModal();
      choices.querySelector('[aria-pressed=true]').focus();
    };
    dialog.addEventListener('close', () => menu.querySelector('summary').focus());
    after.after(open);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', build); else build();
  window.GosterLooks = Object.freeze({ names: Object.keys(LOOKS), use, current: () => chosen });
})();
