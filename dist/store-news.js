/* The news on the shop television: a short, made-up bulletin that starts the
   story of the cabin. The station, the place and the event are invented, and
   the screen says so the whole time. Pictures come from this PC when it has
   them. Without them the same bulletin is drawn. */
(() => {
  'use strict';
  const el = (tag, name, text) => {
    const node = document.createElement(tag);
    if (name) node.className = name;
    if (text != null) node.textContent = text;
    return node;
  };
  // Picture, headline, what is said.
  const LINES = [
    ['news-desk', 'NETWORKS DOWN ACROSS THE REGION', 'Good evening. Phone and internet networks have gone down across most of the region tonight.'],
    ['news-field', 'REPAIRS MAY TAKE THREE DAYS', 'Power is out in several towns. Crews in the hills say repairs could take about three days.'],
    ['news-queue', 'SEND A TEXT, KEEP LINES FREE', 'Card machines and most cell towers are offline. If you get a signal, send one short text. Keep calls for emergencies.'],
    ['map', 'SAFE AND WARM? STAY THERE', 'If your home is safe and warm, stay there. Fill clean containers with water, and check on your neighbors.'],
    ['news-desk', 'NO HEAT OR WATER? GO NOW', 'If it is not, go to the nearest shelter, or to a place you know has heat and water, before the roads close.'],
    ['map', 'VALLEY BRIDGE CLOSES AT NINE', 'The valley bridge closes at nine. Never drive through water on the road. Turn around.'],
    ['news-desk', 'KEEP A BATTERY RADIO ON', 'Keep a battery radio on. We will stay with you for as long as we'],
  ];
  const TICKER = 'SHELTERS: CEDAR FALLS HIGH SCHOOL, GRANGE HALL, ST. ANNE’S GYM   •   FERRIES SUSPENDED   •   GAS STATIONS NEED POWER TO PUMP   •   BOIL WATER NOTICE FOR CEDAR FALLS: ROLLING BOIL, ONE MINUTE   •   ';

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
    ctx.fillStyle = '#d8342e55'; ctx.strokeStyle = '#ff7266'; ctx.lineWidth = 4; ctx.setLineDash([14, 9]);
    for (const [x, y, w, h] of [[470, 250, 170, 120], [640, 480, 210, 130], [420, 600, 120, 80]]) { ctx.beginPath(); ctx.ellipse(x, y, w, h, 0.2, 0, 7); ctx.fill(); ctx.stroke(); }
    ctx.restore();
    ctx.setLineDash([]); ctx.font = '700 34px Arial'; ctx.textBaseline = 'middle';
    for (const [x, y, name] of [[440, 240, 'Cedar Falls'], [640, 478, 'Alder Pass'], [400, 606, 'Harbor Point'], [590, 362, 'Valley Bridge']]) {
      ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(x, y, 8, 0, 7); ctx.fill();
      ctx.strokeStyle = '#08182e'; ctx.lineWidth = 7; ctx.strokeText(name, x + 18, y); ctx.fillText(name, x + 18, y);
    }
    ctx.fillStyle = '#0a1c3aee'; ctx.fillRect(40, 112, 310, 58); ctx.fillStyle = '#fff'; ctx.font = '800 32px Arial'; ctx.fillText('OUTAGE AREAS', 60, 142);
    return canvas;
  }
  function picture(name) {
    if (name === 'map') return map();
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

  function play({ sound = true } = {}) {
    return new Promise((resolve) => {
      const dialog = el('dialog', 'news'), set = el('div', 'news-set'), screen = el('div', 'news-screen');
      dialog.id = 'storeNews';
      dialog.setAttribute('aria-label', 'News on the shop television');
      const views = el('div', 'news-views'), bar = el('div', 'news-lower'), head = el('strong'), said = el('p', 'news-said');
      const live = el('span', 'news-live', 'LIVE'), mark = el('span', 'news-mark');
      mark.append(el('b', '', '6'), document.createTextNode('GOST NEWS'));
      bar.append(el('span', 'news-flag', 'BREAKING NEWS'), head);
      const ticker = el('div', 'news-ticker'), run = el('span', '', TICKER + TICKER);
      ticker.setAttribute('aria-hidden', 'true');
      ticker.append(run);
      screen.append(views, mark, live, bar, ticker, el('span', 'news-glass'));
      set.append(screen);
      said.setAttribute('aria-live', 'polite');
      const foot = el('div', 'news-foot'), next = el('button', 'news-next', 'Next'), skip = el('button', 'news-skip', 'Turn it off');
      next.type = skip.type = 'button';
      foot.append(el('span', 'news-true', 'A story inside GOSTBUSTERS. Not a real alert.'), skip, next);
      dialog.append(set, said, foot);
      document.body.append(dialog);
      const shots = new Map(), calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
      let at = -1, timer, over = false, quiet = () => {};
      const speaker = sound ? voice() : null;
      const shot = (name) => {
        if (!shots.has(name)) shots.set(name, picture(name));
        const view = shots.get(name);
        view.style.animation = 'none'; void view.offsetWidth; view.style.animation = '';
        views.replaceChildren(view);
      };
      function lose() {
        over = true;
        speechSynthesis?.cancel?.();
        if (sound) quiet = burst(0.8, 0.07);
        dialog.classList.add('is-lost');
        head.textContent = 'SIGNAL LOST';
        said.textContent = 'The picture breaks up, and the sign outside goes quiet.';
        next.textContent = 'Back to the store';
        skip.hidden = true;
        next.focus();
      }
      function step() {
        clearTimeout(timer);
        window.speechSynthesis?.cancel();
        if (over) return dialog.close('seen');
        if (++at >= LINES.length) return lose();
        const [name, title, text] = LINES[at], mine = at;
        shot(name);
        head.textContent = title;
        said.textContent = text + (at === LINES.length - 1 ? '…' : '');
        const on = () => { if (at === mine && !over && dialog.open) step(); };
        if (speaker) {
          const speech = new SpeechSynthesisUtterance(text);
          speech.voice = speaker; speech.rate = 1.04; speech.volume = 0.85;
          speech.onend = () => { timer = setTimeout(on, at === LINES.length - 1 ? 60 : 450); };
          speech.onerror = (event) => { if (!['canceled', 'interrupted'].includes(event.error)) timer = setTimeout(on, 4200); };
          speechSynthesis.speak(speech);
          // A voice that never reports back must not hold the bulletin.
          timer = setTimeout(on, 14000);
        } else timer = setTimeout(on, 2300 + text.length * 46);
      }
      next.onclick = step;
      skip.onclick = () => dialog.close(at > 3 ? 'seen' : 'off');
      dialog.addEventListener('close', () => {
        clearTimeout(timer);
        quiet();
        window.speechSynthesis?.cancel();
        const result = dialog.returnValue || (at > 3 ? 'seen' : 'off');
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
