/* The shot notebook on top of Inspo. One control in the player keeps the
   frame on screen with its time, an optional note and tags. The title view
   shows that title's shots, the Inspo shelf opens all of them, and the PC can
   copy them to a folder. The pictures and the list live on the PC in a store
   of their own. Nothing here changes watched states, the watchlist or
   Continue Watching. */
(() => {
  const api = window.gmApi;
  if (!api) return;
  const $ = (id) => document.getElementById(id);
  const labels = {
    lighting: 'Lighting', style: 'Style', composition: 'Composition', world: 'World & mood', sound: 'Sound', reel: 'Reel idea',
  };
  const tagNames = Object.keys(labels);
  const el = (tag, name, text) => {
    const node = document.createElement(tag);
    if (name) node.className = name;
    if (text != null) node.textContent = text;
    return node;
  };
  const short = (shot) => shot.time.replace(/^0:0?/, '');
  const caption = (shot) => (shot.season ? 'S' + shot.season + ' E' + shot.episode + ' · ' : '') + short(shot);
  const count = (n) => n + (n === 1 ? ' shot' : ' shots');

  let book = { revision: -1, shots: [] };
  let loading = null;
  let unavailable = false;
  let titleId = null;
  let filter = 'all';
  let viewing = null;
  let confirming = false;

  function refresh() {
    loading ??= api('shots')
      .then((next) => {
        unavailable = Boolean(next?.unavailable);
        if (!Array.isArray(next?.shots)) return;
        book = next;
        paint();
      })
      .catch(() => {})
      .finally(() => {
        loading = null;
      });
    return loading;
  }
  // The PC's answer to a change of ours. Anything else arrives with the next refresh.
  function adopt(result) {
    if (!result || !Number.isSafeInteger(result.revision)) return;
    const { shot } = result;
    if (shot) {
      const at = book.shots.findIndex((item) => item.id === shot.id);
      if (at < 0) book.shots.push(shot);
      else book.shots[at] = shot;
    }
    book.revision = result.revision;
    paint();
  }
  const change = (id, values) => api('shots', { action: 'update', id, ...values }).then(adopt);
  const chips = (holder, pressed, pick, names = tagNames) => {
    // A refresh from the PC must not take the focus away from a chip.
    const held = holder.contains(document.activeElement) ? document.activeElement.dataset.shotTag : null;
    holder.replaceChildren(
      ...names.map((tag) => {
        const chip = el('button', 'tag-chip', tag === 'all' ? 'All shots' : labels[tag]);
        chip.type = 'button';
        chip.dataset.shotTag = tag;
        chip.setAttribute('aria-pressed', String(pressed(tag)));
        chip.addEventListener('click', () => pick(tag));
        return chip;
      }),
    );
    if (held) holder.querySelector('[data-shot-tag="' + held + '"]')?.focus();
  };

  // Grids: one in the title view, one for every title.
  function tile(shot, list, named) {
    const button = el('button', 'shot-tile');
    button.type = 'button';
    button.dataset.shot = shot.id;
    const image = el('img');
    image.alt = '';
    image.loading = 'lazy';
    image.decoding = 'async';
    if (shot.width && shot.height) image.style.aspectRatio = shot.width + ' / ' + shot.height;
    image.src = 'shots/' + shot.id + '.thumb.jpg';
    button.append(image, el('span', 'shot-tile-time', caption(shot)));
    if (named) button.append(el('span', 'shot-tile-title', shot.name));
    if (shot.note) button.append(el('span', 'shot-tile-note', shot.note));
    button.setAttribute(
      'aria-label',
      'Open the shot at ' + caption(shot) + (named ? ' from ' + shot.name : '') + (shot.note ? '. ' + shot.note : ''),
    );
    button.addEventListener('click', () => open(shot.id, list.map((item) => item.id)));
    return button;
  }
  // Rebuild a grid only when its shots changed, so focus and scroll stay put.
  function fill(grid, list, named) {
    const key = list.map((shot) => shot.id + ':' + shot.revision).join(',');
    if (grid.dataset.key === key) return;
    const held = grid.contains(document.activeElement) ? document.activeElement.dataset.shot : null;
    grid.dataset.key = key;
    grid.replaceChildren(...list.map((shot) => tile(shot, list, named)));
    if (held) (grid.querySelector('[data-shot="' + held + '"]') || grid.querySelector('button'))?.focus();
  }
  const ofTitle = () =>
    book.shots
      .filter((shot) => shot.title === titleId)
      .sort((a, b) => (a.season || 0) - (b.season || 0) || (a.episode || 0) - (b.episode || 0) || a.position - b.position);
  const everywhere = () =>
    book.shots
      .filter((shot) => filter === 'all' || shot.tags.includes(filter))
      .sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
  function paint() {
    const mine = titleId ? ofTitle() : [];
    $('detailShots').hidden = !mine.length;
    $('detailShotsCount').textContent = mine.length ? count(mine.length) : '';
    fill($('detailShotsGrid'), mine, false);
    const all = everywhere();
    const titles = new Set(book.shots.map((shot) => shot.title)).size;
    $('shotsSummary').textContent = unavailable
      ? 'The shot notebook could not be opened on the PC.'
      : !book.shots.length
        ? 'Nothing here yet. While a title plays, press Save shot in the player, or S on a keyboard.'
        : count(book.shots.length) + ' from ' + titles + (titles === 1 ? ' title' : ' titles') +
          (filter === 'all' ? '' : ' · ' + all.length + ' tagged ' + labels[filter]);
    chips($('shotsFilter'), (tag) => tag === filter, (tag) => {
      filter = tag;
      paint();
      $('shotsFilter').querySelector('[aria-pressed="true"]')?.focus();
    }, ['all', ...tagNames]);
    $('shotsFilter').hidden = !book.shots.length;
    fill($('shotsGrid'), all, true);
    if (viewing) show();
  }

  // One shot, large, with its note and tags.
  const large = $('shotDialog');
  let noteTimer = 0;
  // Typed but not yet saved. A repaint must not put the old note back.
  let noteDirty = false;
  function open(id, list) {
    viewing = { id, list };
    confirming = false;
    $('shotStatus').textContent = '';
    show(true);
    if (!large.open) large.showModal();
  }
  function show(fresh = false) {
    const shot = book.shots.find((item) => item.id === viewing.id);
    if (!shot) {
      viewing = null;
      if (large.open) large.close();
      return;
    }
    viewing.list = viewing.list.filter((id) => book.shots.some((item) => item.id === id));
    const at = viewing.list.indexOf(shot.id);
    $('shotTitle').textContent = shot.name;
    $('shotMeta').textContent = [caption(shot), shot.year, shot.width && shot.width + ' × ' + shot.height, shot.range !== 'SDR' && shot.range + ' mapped to SDR', shot.from === 'browser' && 'Saved from the browser picture']
      .filter(Boolean).join(' · ');
    const image = $('shotImage');
    if (image.dataset.shot !== shot.id) {
      image.dataset.shot = shot.id;
      image.alt = 'Shot from ' + shot.name + ' at ' + caption(shot);
      if (shot.width && shot.height) image.style.aspectRatio = shot.width + ' / ' + shot.height;
      image.src = 'shots/' + shot.id + '.jpg';
    }
    if (fresh) noteDirty = false;
    if (fresh || (!noteDirty && document.activeElement !== $('shotNote'))) $('shotNote').value = shot.note;
    chips($('shotTags'), (tag) => shot.tags.includes(tag), (tag) => {
      const tags = shot.tags.includes(tag) ? shot.tags.filter((item) => item !== tag) : [...shot.tags, tag];
      change(shot.id, { tags }).then(
        () => {
          $('shotStatus').textContent = 'Tags saved.';
          $('shotTags').querySelector('[data-shot-tag="' + tag + '"]')?.focus();
        },
        () => ($('shotStatus').textContent = 'The tags could not be saved.'),
      );
    });
    $('shotPosition').textContent = viewing.list.length > 1 ? at + 1 + ' of ' + viewing.list.length : '';
    $('shotPrevious').hidden = $('shotNext').hidden = viewing.list.length < 2;
    $('shotPrevious').disabled = at <= 0;
    $('shotNext').disabled = at < 0 || at >= viewing.list.length - 1;
    $('shotDelete').textContent = confirming ? 'Delete it for good' : 'Delete shot';
    $('shotKeep').hidden = !confirming;
  }
  function saveNote() {
    clearTimeout(noteTimer);
    const shot = viewing && book.shots.find((item) => item.id === viewing.id);
    const note = $('shotNote').value.trim();
    noteDirty = false;
    if (!shot || note === shot.note) return;
    change(shot.id, { note }).then(
      () => ($('shotStatus').textContent = 'Note saved.'),
      () => ($('shotStatus').textContent = 'The note could not be saved.'),
    );
  }
  function step(by) {
    saveNote();
    const next = viewing.list[viewing.list.indexOf(viewing.id) + by];
    if (!next) return;
    viewing.id = next;
    confirming = false;
    $('shotStatus').textContent = '';
    show(true);
  }
  $('shotNote').addEventListener('input', () => {
    clearTimeout(noteTimer);
    noteDirty = true;
    $('shotStatus').textContent = '';
    noteTimer = setTimeout(saveNote, 900);
  });
  $('shotNote').addEventListener('change', saveNote);
  $('shotPrevious').addEventListener('click', () => step(-1));
  $('shotNext').addEventListener('click', () => step(1));
  $('shotKeep').addEventListener('click', () => {
    confirming = false;
    $('shotStatus').textContent = '';
    show();
    $('shotDelete').focus();
  });
  $('shotDelete').addEventListener('click', async () => {
    if (!confirming) {
      confirming = true;
      $('shotStatus').textContent = 'This removes the picture and its note from the PC. It cannot be undone.';
      return show();
    }
    clearTimeout(noteTimer);
    const { id, list } = viewing;
    const next = list[list.indexOf(id) + 1] || list[list.indexOf(id) - 1];
    try {
      const result = await api('shots', { action: 'delete', id });
      book.shots = book.shots.filter((shot) => shot.id !== id);
      if (Number.isSafeInteger(result?.revision)) book.revision = result.revision;
      confirming = false;
      if (next) {
        viewing.id = next;
        $('shotStatus').textContent = 'Shot deleted.';
        paint();
        show(true);
        $('shotDelete').focus();
      } else {
        viewing = null;
        large.close();
        paint();
      }
    } catch {
      $('shotStatus').textContent = 'The shot could not be deleted.';
    }
  });
  $('shotPlay').addEventListener('click', () => {
    const shot = viewing && book.shots.find((item) => item.id === viewing.id);
    if (!shot || !window.GosterPlayback) return;
    saveNote();
    large.close();
    window.GosterPlayback.playAt({ id: shot.title, title: shot.name, year: shot.year, type: shot.type }, shot);
  });
  large.addEventListener('close', () => {
    saveNote();
    viewing = null;
    confirming = false;
  });

  // Every title's shots, from the Inspo shelf.
  const all = $('shotsDialog');
  $('openShots').addEventListener('click', () => {
    paint();
    all.showModal();
    refresh();
    // Only the PC's own browser is told the folder, and only it can export.
    api('shots', { action: 'folder' }).then(
      ({ folder }) => {
        $('shotsExportRow').hidden = !folder;
        if (folder) $('shotsExportStatus').textContent = 'New shots are copied to ' + folder + '. Nothing there is replaced.';
      },
      () => ($('shotsExportRow').hidden = true),
    );
  });
  $('shotsExport').addEventListener('click', async () => {
    const button = $('shotsExport');
    button.disabled = true;
    $('shotsExportStatus').textContent = 'Copying…';
    try {
      const { folder, added, total } = await api('shots', { action: 'export' });
      $('shotsExportStatus').textContent =
        (added ? 'Added ' + count(added) : 'Nothing new to add') + '. ' + folder + ' now lists ' + count(total) + '.';
    } catch (error) {
      $('shotsExportStatus').textContent = error?.message || 'The shots could not be exported.';
    } finally {
      button.disabled = false;
      button.focus();
    }
  });

  // The player: keep the frame on screen without stopping the film.
  const player = $('playerDialog'), video = $('playerVideo'), panel = $('playerShotPanel');
  let hideTimer = 0, saving = false, latest = null;
  const linger = (ms = 9000) => {
    clearTimeout(hideTimer);
    hideTimer = setTimeout(() => {
      if (panel.contains(document.activeElement) && document.activeElement === $('playerShotNote')) return linger();
      hidePanel();
    }, ms);
  };
  function hidePanel() {
    clearTimeout(hideTimer);
    saveLatest();
    if (panel.contains(document.activeElement)) $('playerShot').focus();
    panel.hidden = true;
    latest = null;
  }
  function tell(message, shot) {
    panel.hidden = false;
    $('playerShotStatus').textContent = message;
    for (const id of ['playerShotThumb', 'playerShotTags', 'playerShotNote', 'playerShotDone']) $(id).hidden = !shot;
    linger(shot ? 9000 : 5000);
  }
  // The picture on screen, kept in case the PC cannot read the frame from the file.
  function grab() {
    try {
      const { videoWidth: width, videoHeight: height } = video;
      if (!width || !height) return null;
      const scale = Math.min(1, 1920 / width);
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(width * scale);
      canvas.height = Math.round(height * scale);
      canvas.getContext('2d').drawImage(video, 0, 0, canvas.width, canvas.height);
      return canvas;
    } catch {
      return null;
    }
  }
  async function encoded(canvas) {
    const blob = await new Promise((done) => canvas.toBlob(done, 'image/jpeg', 0.9));
    if (!blob || blob.size > 2.4 * 1024 ** 2) return null;
    const bytes = new Uint8Array(await blob.arrayBuffer());
    let text = '';
    for (let i = 0; i < bytes.length; i += 0x8000) text += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    return btoa(text);
  }
  function paintLatest() {
    chips($('playerShotTags'), (tag) => latest.tags.includes(tag), (tag) => {
      const tags = latest.tags.includes(tag) ? latest.tags.filter((item) => item !== tag) : [...latest.tags, tag];
      const id = latest.id;
      linger();
      change(id, { tags }).then(
        () => {
          const saved = book.shots.find((shot) => shot.id === id);
          if (!saved || latest?.id !== id) return;
          latest = saved;
          paintLatest();
          $('playerShotTags').querySelector('[data-shot-tag="' + tag + '"]')?.focus();
        },
        () => ($('playerShotStatus').textContent = 'The tags could not be saved.'),
      );
    });
  }
  function saveLatest() {
    const note = $('playerShotNote').value.trim();
    if (!latest || note === latest.note) return;
    const id = latest.id;
    latest = { ...latest, note };
    change(id, { note }).catch(() => {});
  }
  async function saveShot() {
    if (saving) return;
    const now = window.GosterPlayback?.now();
    if (!now) return tell('A shot can be saved once the picture is playing.');
    saving = true;
    saveLatest();
    latest = null;
    const still = grab();
    tell('Saving this shot…');
    try {
      const request = { action: 'save', session: now.session, position: now.position };
      let result = await api('shots', request);
      if (result?.needsImage) {
        const image = still && (await encoded(still));
        if (!image) throw Error();
        result = await api('shots', { ...request, image });
      }
      if (result?.unavailable) return tell('The shot notebook is unavailable on the PC.');
      if (!result?.shot) throw Error();
      adopt(result);
      latest = result.shot;
      $('playerShotThumb').src = 'shots/' + latest.id + '.thumb.jpg';
      $('playerShotNote').value = '';
      paintLatest();
      tell('Shot saved · ' + caption(latest), true);
    } catch (error) {
      tell(error?.message && !/failed/i.test(error.message) ? error.message : 'This shot could not be saved.');
    } finally {
      saving = false;
    }
  }
  $('playerShot').addEventListener('click', saveShot);
  $('playerShotDone').addEventListener('click', hidePanel);
  $('playerShotNote').addEventListener('change', saveLatest);
  panel.addEventListener('keydown', (event) => {
    linger();
    if (event.target !== $('playerShotNote')) return;
    if (event.key === 'Enter' || event.key === 'Escape') {
      // Leave the note without closing the film.
      event.preventDefault();
      hidePanel();
    }
  });
  panel.addEventListener('pointerdown', () => linger());
  player.addEventListener('keydown', (event) => {
    if (event.altKey || event.ctrlKey || event.metaKey || event.repeat || event.key.toLowerCase() !== 's') return;
    if (event.target.matches('input[type="text"], textarea, select')) return;
    event.preventDefault();
    saveShot();
  });
  player.addEventListener('close', () => {
    clearTimeout(hideTimer);
    saveLatest();
    panel.hidden = true;
    latest = null;
  });

  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && ($('filmDialog').open || all.open)) refresh();
  });
  $('filmDialog').addEventListener('close', () => {
    titleId = null;
  });
  window.GosterShots = {
    // The title view calls this whenever it shows a title.
    title(movie) {
      const changed = titleId !== movie.id;
      titleId = movie.id;
      paint();
      if (changed) refresh();
    },
  };
  refresh();
})();
