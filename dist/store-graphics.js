/* Device-local rendering preferences for the 3D walk. No library state. */
(() => {
  'use strict';
  const levels = ['Low', 'Medium', 'High', 'Ultra', 'Cinematic'];
  const presets = ['Auto', ...levels];
  const controls = [
    ['preset', 'Preset', presets],
    ['scale', 'Resolution', [70, 85, 100, 115, 135]],
    ['filter', 'Texture filtering', [1, 2, 4, 8, 16]],
    ['shadow', 'Shadows', [512, 1024, 2048, 3072, 4096]],
    ['reflections', 'Reflections', [0, 128, 256, 384, 512]],
    ['trees', 'Forest detail', levels],
    ['samples', 'Edge smoothing', [0, 2, 4]],
    ['light', 'Contact shading', ['Off', 'Ambient', 'Bounce']],
    ['exposure', 'Exposure', [85, 95, 100, 105, 115, 125]]
  ];
  function clean(raw) {
    const result = { preset: 'Auto' };
    for (const [k,,choices] of controls) if (choices.includes(raw?.[k])) result[k] = raw[k];
    return result;
  }
  function profile(raw, mobile, step = 0) {
    const options = clean(raw);
    const level = options.preset === 'Auto' ? Math.max(0, (mobile ? 1 : 2) - step) : levels.indexOf(options.preset);
    const selected = {
      scale: [70,85,100,115,135][level], filter: [2,4,8,16,16][level],
      shadow: [512,1024,2048,3072,4096][level], reflections: [0,128,384,512,512][level],
      trees: levels[level], light: level >= 2 ? 'Bounce' : level === 1 ? 'Ambient' : 'Off',
      samples: [0,2,4,4,4][level], exposure: 100,
      ...options
    };
    // Changing sampler parameters causes Three to upload each texture again.
    // Leave the resident atlases in place during an automatic change.
    if (options.preset === 'Auto' && !options.filter) selected.filter = mobile ? 4 : 8;
    selected.level = level;
    selected.forest = levels.indexOf(selected.trees);
    // Budget all full-screen buffers together, especially multisampled RGBA16F.
    selected.pixels = Math.min(mobile ? 2600000 : 9000000, [1700000,3200000,5200000,7200000,9000000][level]);
    return selected;
  }
  function ratio(p, width, height, native, limit) {
    return Math.min(Math.min(native || 1, 2) * p.scale / 100,
      Math.sqrt(p.pixels / Math.max(1, width * height)), limit / Math.max(width, height, 1));
  }
  // Require sustained pressure, ignore first draws, pauses and tab switches.
  // Leave room to recover without bouncing on the same threshold.
  function governor(mobile) {
    let last, average, count, slow, fast, step;
    function restart(reset = true) {
      if (reset) step = 0;
      last = count = slow = fast = 0;
      average = 16;
    }
    restart();
    function tick(now) {
      const dt = now - last;
      last = now;
      if (dt < 3 || dt > 180) { slow = fast = 0; return false; }
      average += .075 * (dt - average);
      if (++count < 90) return false;
      slow = average > 36 ? slow + 1 : 0;
      fast = average < 21 ? fast + 1 : 0;
      if (slow >= 55 && step < (mobile ? 1 : 2)) step++;
      else if (fast >= 210 && step > 0) step--;
      else return false;
      restart(false);
      return true;
    }
    return {tick, restart, pause() { last = 0; }, get step() { return step; }};
  }
  function mount({sheet, title, directions, places, steering, button, el}) {
    const storage = 'gm-store-graphics';
    let value = clean();
    try { value = clean(JSON.parse(localStorage.getItem(storage))); } catch { /* session only */ }
    const mobile = matchMedia('(pointer: coarse)').matches;
    const options = el('div','store-picture-options');
    const info = el('p','store-picture-info');
    info.setAttribute('role','status');
    const grid = el('div','store-control-options');
    const description = el('p','','Auto adjusts to sustained frame drops. Choose a preset to lock quality, then fine-tune it. Settings apply when you press Done.');
    const rows = [];
    const status = { value, current: '', apply: null, step: 0 };
    let changed = false;
    function refresh() {
      const current = profile(status.value, mobile, changed ? 0 : status.step);
      for (const [key, output] of rows) {
        const n = current[key];
        output.textContent = key === 'scale' || key === 'exposure' ? n + '%' :
          key === 'filter' || key === 'samples' ? (n ? n + '×' : 'Off') : n || 'Off';
      }
      info.textContent = changed ? 'Pending · ' + current.preset + (Object.keys(status.value).length > 1 ? ' with adjustments' : '') :
        status.current || 'Preparing the scene…';
    }
    for (const [key, label, choices] of controls) {
      const item = button(label, '', () => {
        const next = choices[(choices.indexOf(profile(status.value,mobile,changed ? 0 : status.step)[key]) + 1) % choices.length];
        if (key === 'preset') status.value = { preset: next };
        else status.value[key] = next;
        changed = true;
        refresh();
      });
      item.dataset.graphics = key;
      const output = el('strong');
      item.append(output);
      rows.push([key,output]); grid.append(item);
    }
    function page(open) {
      options.hidden = !open;
      directions.hidden = places.hidden = steering.hidden = toggle.hidden = open;
      title.textContent = open ? 'Graphics' : 'Walking controls';
      if (open) refresh();
      sheet.scrollTop = 0;
    }
    const toggle = button('Graphics', 'store-picture-open', () => {
      page(true);
      grid.firstElementChild.focus();
    });
    const back = button('Walking controls', '', () => { page(false); toggle.focus(); });
    const reset = button('Reset to Auto', '', () => { status.value = clean(); changed = true; refresh(); });
    const actions = el('div','store-picture-actions');
    actions.append(back,reset);
    options.append(description, grid, info, actions);
    options.hidden = true;
    sheet.append(toggle, options);
    sheet.addEventListener('close', () => {
      page(false);
      if (!changed) return;
      changed = false;
      try { localStorage.setItem(storage, JSON.stringify(status.value)); } catch { /* session only */ }
      status.apply?.();
    });
    return status;
  }
  const api = Object.freeze({clean, profile, ratio, governor, mount});
  if (typeof window === 'object') window.GosterGraphics = api;
  if (typeof module === 'object') module.exports = api;
})();
