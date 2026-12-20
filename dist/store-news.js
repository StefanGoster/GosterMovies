/* The local news on the shop television. The station, the place and the people are invented, and the
   screen says so the whole time. Pictures and the anchor's voice are private
   files on this PC. Without them the bulletin is drawn, and read by a voice
   that is installed on the computer. */
(() => {
  'use strict';
  const el = (tag, name, text) => {
    const node = document.createElement(tag);
    if (name) node.className = name;
    if (text != null) node.textContent = text;
    return node;
  };
  // Pictures beside the anchor, headline, what is said, the recorded voice.
  const LINES = [
    [['map'], 'RAIN TONIGHT, RAIN TOMORROW', 'Good evening, I’m Dana Frost. More rain tonight, and more of the same tomorrow.', 'local-1'],
    [['news-field'], 'LIGHTS BACK ON ALONG MILL ROAD', 'Crews had the lights back on along Mill Road by six. If you drive home that way, take it slow.', 'local-2'],
    [['news-queue'], 'DOWNTOWN KEEPS ITS LAST PAY PHONE', 'The last pay phone downtown is staying. Forty people signed the petition. Some of them by phone.', 'local-3'],
    [['shop'], 'NEW RELEASES, BACK WALL', 'And at GOSTBUSTERS, the new releases went up this afternoon. Get there before the weekend does.', 'local-4'],
    [['late'], 'GOOD NIGHT, CEDAR RIVER', 'That’s the news. Be kind, rewind, and good night.', 'local-5'],
  ];
  const TICKER = 'TONIGHT: RAIN, 44°   •   TOMORROW: RAIN, 46°   •   HIGH SCHOOL GAME MOVED INDOORS   •   LIBRARY BOOK SALE SATURDAY, TEN TO FOUR   •   FERRY ON TIME   •   GOSTBUSTERS OPEN UNTIL TWO   •   ';

  function map() {
    const canvas = el('canvas', 'news-picture'), ctx = canvas.getContext('2d');
    canvas.width = 1024; canvas.height = 768;
    const sea = ctx.createLinearGradient(0, 0, 0, 768);
    sea.addColorStop(0, '#12386b'); sea.addColorStop(1, '#0a2146');
    ctx.fillStyle = sea; ctx.fillRect(0, 0, 1024, 768);
    const land = new Path2D('M250 0 C230 90 310 120 280 210 C250 290 330 300 320 390 C310 470 240 520 290 600 C320 660 280 720 300 768 L1024 768 L1024 0 Z');
    ctx.fillStyle = '#4c7a4f'; ctx.fill(land);
    ctx.save(); ctx.clip(land);
    ctx.fillStyle = '#3b6443'; for (const [x, y, r] of [[820, 180, 190], [930, 420, 210], [760, 640, 170]]) { ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill(); }
    ctx.strokeStyle = '#2f74b8'; ctx.lineWidth = 13; ctx.beginPath(); ctx.moveTo(1024, 330); ctx.bezierCurveTo(820, 300, 700, 440, 540, 400); ctx.bezierCurveTo(430, 370, 380, 420, 280, 400); ctx.stroke();
    ctx.fillStyle = '#9fc4f04d'; ctx.strokeStyle = '#d6e8ff'; ctx.lineWidth = 5; ctx.lineCap = 'round';
    for (const [x, y, w, h] of [[470, 250, 170, 120], [640, 480, 210, 130], [420, 600, 120, 80]]) { ctx.beginPath(); ctx.ellipse(x, y, w, h, 0.2, 0, 7); ctx.fill(); for (let i = 0; i < 12; i++) { const a = x - w * 0.6 + (i * 71) % (w * 1.2), b = y - h * 0.5 + (i * 43) % h; ctx.beginPath(); ctx.moveTo(a, b); ctx.lineTo(a - 9, b + 26); ctx.stroke(); } }
    ctx.restore();
    ctx.setLineDash([]); ctx.font = '700 34px Arial'; ctx.textBaseline = 'middle';
    for (const [x, y, name] of [[440, 240, 'Main Street'], [640, 478, 'Cedar River'], [400, 606, 'Harbor']]) {
      ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(x, y, 8, 0, 7); ctx.fill();
      ctx.strokeStyle = '#08182e'; ctx.lineWidth = 7; ctx.strokeText(name, x + 18, y); ctx.fillText(name, x + 18, y);
    }
    ctx.fillStyle = '#0a1c3aee'; ctx.fillRect(40, 112, 310, 58); ctx.fillStyle = '#fff'; ctx.font = '800 32px Arial'; ctx.fillText('TONIGHT', 60, 142);
    return canvas;
  }
  // Two drawn inserts: the shop's own sign, and the closing card.
  function card(name) {
    const canvas = el('canvas', 'news-picture'), ctx = canvas.getContext('2d'); canvas.width = 1024; canvas.height = 768;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    if (name === 'shop') {
      ctx.fillStyle = '#0d1f52'; ctx.fillRect(0, 0, 1024, 768);
      ctx.save(); ctx.translate(512, 330); ctx.rotate(-0.05); ctx.fillStyle = '#ffd21f'; ctx.fillRect(-440, -130, 880, 260); ctx.strokeStyle = '#0d1f52'; ctx.lineWidth = 10; ctx.strokeRect(-420, -110, 840, 220); ctx.fillStyle = '#0d1f52'; ctx.font = 'italic 900 122px Arial'; ctx.fillText('GOSTBUSTERS', 0, 6, 780); ctx.restore();
      ctx.fillStyle = '#fff'; ctx.font = '800 62px Arial'; ctx.fillText('NEW THIS WEEK', 512, 600); return canvas;
    }
    const night = ctx.createLinearGradient(0, 0, 0, 768); night.addColorStop(0, '#0a1330'); night.addColorStop(1, '#2a4474'); ctx.fillStyle = night; ctx.fillRect(0, 0, 1024, 768);
    ctx.fillStyle = '#ffffffb0'; for (let i = 0; i < 60; i++) ctx.fillRect((i * 173) % 1024, (i * 97) % 430, 3, 3);
    ctx.fillStyle = '#0b1526'; ctx.beginPath(); ctx.moveTo(0, 768); ctx.lineTo(0, 560); ctx.lineTo(250, 400); ctx.lineTo(430, 520); ctx.lineTo(650, 330); ctx.lineTo(1024, 590); ctx.lineTo(1024, 768); ctx.fill();
    ctx.fillStyle = '#f4f1e6'; ctx.beginPath(); ctx.arc(800, 170, 62, 0, 7); ctx.fill(); ctx.fillStyle = '#fff'; ctx.font = '800 70px Arial'; ctx.fillText('GOOD NIGHT', 512, 660); return canvas;
  }
  function picture(name) {
    if (name === 'map') return map();
    if (name === 'shop' || name === 'late') return card(name);
    const canvas = el('canvas', 'news-picture'), ctx = canvas.getContext('2d'), photo = window.GosterStoreModels?.picture(name);
    canvas.width = 1024; canvas.height = 768;
    if (photo) { ctx.drawImage(photo, 0, 0, 1024, 768); return canvas; }
    const back = ctx.createLinearGradient(0, 0, 0, 768);
    back.addColorStop(0, name === 'news-desk' ? '#173a86' : '#26303d'); back.addColorStop(1, '#0a1226');
    ctx.fillStyle = back; ctx.fillRect(0, 0, 1024, 768);
    ctx.fillStyle = '#ffffff14'; for (let i = 0; i < 9; i++) ctx.fillRect(i * 130 - 40, 0, 60, 768);
    if (name === 'news-desk') {
      ctx.fillStyle = '#0c1630'; ctx.beginPath(); ctx.arc(512, 300, 92, 0, 7); ctx.fill(); ctx.beginPath(); ctx.ellipse(512, 620, 240, 240, 0, 0, 7); ctx.fill();
      ctx.fillStyle = '#2b1a12'; ctx.fillRect(0, 600, 1024, 168);
    }
    return canvas;
  }
  // Only a voice that is installed on this computer, so it also speaks offline.
  function voice() {
    const list = window.speechSynthesis?.getVoices().filter((item) => item.localService && /^en/i.test(item.lang)) || [];
    return list.find((item) => /zira|jenny|aria|samantha|karen/i.test(item.name)) || list[0] || null;
  }
  function burst(seconds, level) {
    const Audio = window.AudioContext || window.webkitAudioContext;
    if (!Audio) return () => {};
    try {
      const context = new Audio(), buffer = context.createBuffer(1, context.sampleRate * 2, context.sampleRate), data = buffer.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
      const source = context.createBufferSource(), gain = context.createGain();
      source.buffer = buffer; source.loop = true;
      gain.gain.setValueAtTime(level, context.currentTime); gain.gain.setTargetAtTime(0.0001, context.currentTime + seconds, 0.12);
      source.connect(gain).connect(context.destination); source.start(); source.stop(context.currentTime + seconds + 1);
      source.onended = () => context.close();
      return () => { try { source.stop(); } catch { /* Already over. */ } };
    } catch { return () => {}; }
  }

  // The recorded anchor, when this PC has her.
  function recorded(id) { return window.GosterStoreModels?.has?.('s-' + id + '.ogg') ? '/lot/s-' + id + '.ogg' : ''; }

  function play({ sound = true } = {}) {
    return new Promise((resolve) => {
      const dialog = el('dialog', 'news'), set = el('div', 'news-set'), screen = el('div', 'news-screen');
      dialog.id = 'storeNews';
      dialog.setAttribute('aria-label', 'News on the shop television');
      const views = el('div', 'news-views is-desk'), bar = el('div', 'news-lower'), head = el('strong'), said = el('p', 'news-said');
      const live = el('span', 'news-live', 'LIVE'), inset = el('div', 'news-inset'), mark = el('span', 'news-mark');
      mark.append(el('b', '', '6'), document.createTextNode('GOST NEWS'));
      bar.append(el('span', 'news-flag', 'LOCAL NEWS'), head);
      const ticker = el('div', 'news-ticker'), run = el('span', '', TICKER + TICKER);
      ticker.setAttribute('aria-hidden', 'true');
      ticker.append(run);
      screen.append(views, inset, mark, live, bar, ticker, el('span', 'news-glass'));
      set.append(screen);
      said.setAttribute('aria-live', 'polite');
      const foot = el('div', 'news-foot'), next = el('button', 'news-next', 'Next'), skip = el('button', 'news-skip', 'Turn it off');
      next.type = skip.type = 'button';
      foot.append(el('span', 'news-true', 'A story inside GOSTBUSTERS. Not a real alert.'), skip, next);
      dialog.append(set, said, foot);
      document.body.append(dialog);
      const shots = new Map(), calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
      let at = -1, timer, turning, speech = null;
      const hush = () => { speech?.pause(); speech = null; window.speechSynthesis?.cancel(); };
      // Each insert swings in beside her. Several take turns.
      const beside = (names) => { clearInterval(turning); let i = 0; const put = () => { if (!shots.has(names[i])) shots.set(names[i], picture(names[i])); const view = shots.get(names[i]).cloneNode(); view.getContext('2d').drawImage(shots.get(names[i]), 0, 0); inset.replaceChildren(view); i = (i + 1) % names.length; }; put(); if (names.length > 1) turning = setInterval(put, 2400); };
      const speaker = sound ? voice() : null;
      const shot = (name) => {
        if (!shots.has(name)) shots.set(name, picture(name));
        const view = shots.get(name);
        view.style.animation = 'none'; void view.offsetWidth; view.style.animation = '';
        views.replaceChildren(view);
      };
      function step() {
        clearTimeout(timer);
        hush();
        if (++at >= LINES.length) return dialog.close('seen');
        if (at === LINES.length - 1) { next.textContent = 'Back to the store'; skip.hidden = true; }
        const [name, title, text, id] = LINES[at], mine = at;
        shot('news-desk'); beside(name);
        head.textContent = title;
        said.textContent = text;
        const on = () => { if (at === mine && dialog.open) step(); };
        const voiced = sound && recorded(id), soon = at === LINES.length - 1 ? 1100 : 420;
        if (voiced) {
          speech = new Audio(voiced); speech.volume = 0.95; speech.onended = () => { timer = setTimeout(on, soon); };
          const fail = () => { clearTimeout(timer); if (at === mine) timer = setTimeout(on, 2300 + text.length * 46); };
          speech.onerror = fail; speech.play().catch((error) => { if (error.name !== 'AbortError') fail(); }); timer = setTimeout(on, 16000);
        } else if (speaker) {
          const speech = new SpeechSynthesisUtterance(text);
          speech.voice = speaker; speech.rate = 1.04; speech.volume = 0.85;
          speech.onend = () => { timer = setTimeout(on, at === LINES.length - 1 ? 1100 : 450); };
          speech.onerror = (event) => { if (!['canceled', 'interrupted'].includes(event.error)) timer = setTimeout(on, 4200); };
          speechSynthesis.speak(speech);
          // A voice that never reports back must not hold the bulletin.
          timer = setTimeout(on, 14000);
        } else timer = setTimeout(on, 2300 + text.length * 46);
      }
      next.onclick = step;
      skip.onclick = () => dialog.close('off');
      dialog.addEventListener('close', () => {
        clearTimeout(timer);
        clearInterval(turning);
        hush();
        const result = dialog.returnValue || 'off';
        dialog.remove();
        resolve(result);
      }, { once: true });
      dialog.classList.toggle('is-calm', calm);
      dialog.showModal();
      if (sound) burst(0.18, 0.05);
      step();
      next.focus();
    });
  }
  window.GosterStoreNews = Object.freeze({ play, LINES });
})();
