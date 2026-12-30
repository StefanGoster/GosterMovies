// Authenticated PC host only. Keep raw input out of storage, page URLs and diagnostics.
(() => {
  const api = window.gmApi;
  if (!api || !window.GosterPlayback) return;
  const $ = id => document.getElementById(id);
  const dialog = document.createElement('dialog');
  dialog.className = 'dialog';
  dialog.id = 'torrentDialog';
  dialog.setAttribute('aria-labelledby', 'torrentTitle');
  dialog.innerHTML = `
    <header class="dialog-header"><div><p class="eyebrow">DIRECT PLAY</p><h2 id="torrentTitle">Open torrent</h2></div>
      <button class="icon-button" id="torrentClose" aria-label="Close torrents"><svg class="icon"><use href="#i-close"/></svg></button></header>
    <div id="torrentStart">
      <form id="torrentForm"><label for="torrentLink">Magnet, info hash or direct HTTPS .torrent link</label>
        <div><input id="torrentLink" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" maxlength="16384" placeholder="magnet:?xt=…">
          <button class="button primary" id="torrentCheck">Find videos</button></div>
      </form>
      <input type="file" id="torrentFile" hidden accept=".torrent,application/x-bittorrent">
      <button class="button secondary" id="torrentBrowse"><svg class="icon"><use href="#i-plus"/></svg> Choose .torrent file <small>or drop it here · 2 MB max</small></button>
      <p class="torrent-tip">Use public torrents you have permission to play. Peers can see the PC’s IP address. Links use the PC’s trackers.</p>
    </div>
    <div id="torrentStatus" role="status" aria-live="polite"></div>
    <div id="torrentSelection" hidden>
      <button class="text-button" id="torrentBack">‹ All torrents</button>
      <div class="torrent-current"><strong id="torrentName"></strong><small id="torrentMeta"></small></div>
      <div class="torrent-actions"><button class="button primary" id="torrentPlay">Play</button>
        <button class="button secondary" id="torrentPrepare">Prepare</button>
        <button class="button secondary" id="torrentResume" aria-pressed="false">Resume after sign-in · Off</button>
        <button class="button secondary" id="torrentSave">Save for later</button>
        <button class="button secondary" id="torrentPack">Other files</button>
        <button class="text-button" id="torrentForget">Remove</button>
      </div>
      <p class="torrent-tip" id="torrentHint"></p>
    </div>
    <section id="torrentShelf" hidden><h3 id="torrentHeading">Saved on this PC</h3><div id="torrentList"></div></section>`;
  document.body.append(dialog);
  const opener = document.createElement('button');
  opener.id = 'torrentOpen';
  opener.textContent = 'Open torrent';
  opener.className = 'menu-action';
  opener.setAttribute('aria-haspopup', 'dialog');
  $('pcSettings')?.before(opener);
  const link = $('torrentLink'), status = $('torrentStatus'), list = $('torrentList');
  const names = new Map();
  let ticket, selected, operation, previous, confirmed, busy;
  const bytes = n => n >= 1e9 ? (n / 1e9).toFixed(2) + ' GB' : Math.max(0.1,n / 1e6).toFixed(1) + ' MB';
  const place = item => window.GosterPlayback.caption(item.id);
  const meta = item => [item.name.split('.').pop().toUpperCase(), bytes(item.length), item.folder,
    place(item) && 'Resume at ' + place(item)].filter(Boolean).join(' · ');
  function clearInput() {
    link.value = '';
    $('torrentFile').value = '';
  }
  function discard() {
    if (ticket) api('torrents', { action: 'dismiss', ticket }).catch(() => {});
    ticket = selected = null;
  }
  function active(on) {
    busy = on;
    dialog.setAttribute('aria-busy', String(on));
    for (const el of dialog.querySelectorAll('button:not(#torrentClose),input')) el.disabled = on;
  }
  function message(text, error = false) {
    status.textContent = text;
    status.classList.toggle('warning', error);
  }
  async function run(task, text = '') {
    operation?.abort();
    const controller = operation = new AbortController();
    const signal = controller.signal;
    message(text);
    active(Boolean(text));
    const send = async body => {
      const value = await api('torrents', body, signal);
      signal.throwIfAborted();
      return value;
    };
    try { await task(send, signal); }
    catch (e) {
      if (!signal.aborted) {
        active(false);
        message(e.status ? e.message : 'Couldn’t reach the PC. Check the connection and try again.', true);
        (selected ? $('torrentBack') : $('torrentBrowse')).focus();
      }
    } finally { if (!signal.aborted) active(false); }
  }
  function resumeAfterSignIn(on) {
    $('torrentResume').setAttribute('aria-pressed', String(on));
    $('torrentResume').textContent = 'Resume after sign-in · ' + (on ? 'On' : 'Off');
  }
  $('torrentResume').onclick = () => resumeAfterSignIn($('torrentResume').getAttribute('aria-pressed') !== 'true');
  function show(item, focus = true) {
    selected = item;
    resumeAfterSignIn(false);
    dialog.querySelector('.torrent-actions').hidden = false;
    confirmed = false;
    const saved = !ticket;
    $('torrentStart').hidden = true;
    $('torrentSelection').hidden = false;
    $('torrentName').textContent = item.title;
    $('torrentMeta').textContent = meta(item);
    $('torrentPlay').textContent = place(item) ? 'Resume' : 'Play';
    $('torrentForget').hidden = $('torrentPack').hidden = !saved;
    $('torrentSave').hidden = saved;
    $('torrentForget').textContent = 'Remove';
    $('torrentHint').textContent = 'Play saves this exact file. Prepare keeps downloading on the PC for up to 4 hours, even if you close this tab.';
    message('');
    for (const row of list.children) row.setAttribute('aria-pressed', String(row.dataset.id === item.id));
    if (focus) { dialog.scrollTop = 0; $('torrentPlay').focus({preventScroll:true}); }
  }
  function rows(items) {
    list.replaceChildren();
    $('torrentShelf').hidden = !items.length;
    $('torrentHeading').textContent = ticket ? 'Choose a video · ' + items.length : 'Saved on this PC · ' + items.length;
    for (const item of items) {
      const button = document.createElement('button');
      button.className = 'torrent-row';
      button.dataset.id = item.id;
      const title = document.createElement('strong'), info = document.createElement('small');
      title.textContent = item.title;
      info.textContent = meta(item);
      button.append(title,info);
      button.onclick = () => show(item);
      list.append(button);
    }
  }
  function home(text = '', focusId) {
    discard();
    active(false);
    $('torrentSelection').hidden = true;
    $('torrentStart').hidden = false;
    list.replaceChildren();
    $('torrentShelf').hidden = true;
    dialog.scrollTop = 0;
    $('torrentBrowse').focus({preventScroll:true});
    run(async send => {
      const { items } = await send({action:'list'});
      names.clear();
      for (const f of items) names.set(f.id, f.title);
      rows(items);
      message(text);
      if (focusId) [...list.children].find(row => row.dataset.id === focusId)?.focus();
    });
  }
  function inspect(input) {
    if (busy) return;
    run(async (send, signal) => {
      let query = input;
      if (input instanceof File) {
        if (!/\.torrent$/i.test(input.name) || !input.size || input.size > 2 * 1024 * 1024)
          throw Object.assign(Error('Choose one .torrent file up to 2 MB.'), {status:422});
        const data = new Uint8Array(await input.arrayBuffer());
        signal.throwIfAborted();
        let text = '';
        for (let i = 0; i < data.length; i += 16384) text += String.fromCharCode(...data.subarray(i, i + 16384));
        query = { file: btoa(text) };
      }
      const result = await send({ action:'inspect', ...query });
      clearInput();
      ticket = result.ticket;
      active(false);
      rows(result.videos);
      const current = result.videos.find(f => f.id === input.id);
      show(current || result.videos[0], result.videos.length === 1);
      if (result.videos.length > 1) {
        selected = current;
        if (!current) {
          $('torrentName').textContent = 'Which file do you want?';
          $('torrentMeta').textContent = 'Select a video below to see playback options.';
          $('torrentHint').textContent = '';
          dialog.querySelector('.torrent-actions').hidden = true;
          for (const row of list.children) row.setAttribute('aria-pressed', 'false');
        }
        (list.querySelector('[aria-pressed=true]') || list.firstElementChild).focus();
      }
    }, input instanceof File ? 'Reading file list…' : 'Finding videos… You can close this panel to cancel.');
  }
  function open(file) {
    if (dialog.open || document.querySelector('dialog[open]')) return;
    previous = document.activeElement?.closest('#toolsMenu') ? document.querySelector('#toolsMenu > summary') : document.activeElement;
    $('toolsMenu').open = false;
    clearInput();
    dialog.showModal();
    home();
    if (file) inspect(file);
  }
  function use(mode) {
    if (!selected || busy) return;
    run(async send => {
      let movie = selected;
      if (ticket) movie = await send({ action: 'choose', ticket, id: movie.id });
      names.set(movie.id, movie.title);
      if (mode === 'save') { home('Saved on this PC. Open this menu on any connected device to play.', movie.id); return; }
      // Transfer the warm engine to the player. An abandoned ticket expires by itself.
      ticket = null;
      dialog.close();
      const resumeOnStartup = $('torrentResume').getAttribute('aria-pressed') === 'true';
      window.GosterPlayback.play(movie, false, mode === 'prepare', {resumeOnStartup});
    }, 'Opening the selected video…');
  }
  opener.onclick = () => open();
  $('torrentForm').onsubmit = e => {
    e.preventDefault();
    if (link.value.trim()) inspect({link:link.value.trim()});
    else { message('Paste a link or choose a .torrent file.', true); link.focus(); }
  };
  $('torrentBrowse').onclick = () => $('torrentFile').click();
  $('torrentFile').onchange = e => {
    const f = e.target.files[0];
    e.target.value = '';
    if (f) inspect(f);
  };
  $('torrentClose').onclick = () => dialog.close();
  $('torrentBack').onclick = () => home('', selected?.id);
  $('torrentPlay').onclick = () => use('play');
  $('torrentPrepare').onclick = () => use('prepare');
  $('torrentSave').onclick = () => use('save');
  $('torrentPack').onclick = () => inspect({id:selected.id});
  $('torrentForget').onclick = () => {
    if (!confirmed) {
      confirmed = true;
      $('torrentHint').textContent = 'Remove the shortcut? Your saved position and managed cache will stay intact.';
      $('torrentForget').textContent = 'Confirm removal';
      return;
    }
    run(async send => {
      await send({action:'forget',id:selected.id});
      home('Shortcut removed. Your progress is safe.');
    }, 'Removing shortcut…');
  };
  dialog.addEventListener('close', () => {
    operation?.abort();
    clearInput(); discard(); list.replaceChildren(); message('');
    if (!document.querySelector('dialog[open]') && previous?.isConnected) previous.focus({preventScroll:true});
  });
  for (const type of ['dragover','drop']) document.addEventListener(type, e => {
    if (!e.dataTransfer?.types.includes('Files') || document.querySelector('dialog[open]:not(#torrentDialog)')) return;
    e.preventDefault();
    if (type === 'drop' && e.dataTransfer.files[0]) {
      const file = e.dataTransfer.files[0];
      if (!dialog.open) open(file);
      else if (!busy) { discard(); inspect(file); }
    }
  });
  window.GosterTorrents = { open, name: id => names.get(id),
    back() { if (busy || $('torrentSelection').hidden) dialog.close(); else home('', selected?.id); } };
})();
