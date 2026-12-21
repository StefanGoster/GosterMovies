// Right-hand GOSTLUM Sense controller for the Cedar River walk.
(() => {
  'use strict';
  // The air mouse has already calibrated and filtered these angles. The pipe
  // carries totals, so taking differences works across coalesced HID reports.
  const CROSS = 1, CIRCLE = 2, GRIP = 4, TRIGGER = 8, OPTIONS = 16, STICK = 32;
  const stale = 240;
  function interpreter() {
    let last, time, blocked, centered, strafe, level, choice, repeat;
    function reset() {
      last = null;
      centered = strafe = false;
      level = null;
      choice = repeat = 0;
    }
    reset();
    function read(frame, now, talking) {
      if (!frame) { reset(); return null; }
      const [yaw, pitch, x, y, mask] = frame;
      if (now - time > stale) reset();
      const first = !last;
      if (first) blocked = mask; // No click-through from Keep walking or Done.
      blocked &= mask;
      const buttons = mask & ~blocked;
      const previous = last?.buttons || 0;
      const down = buttons & ~previous, up = previous & ~buttons;
      // Releasing a pressed stick while still tilted should not lunge forward.
      // A held reply direction must also be centred before walking away.
      if ((up & STICK && strafe) || (last?.talking && !talking)) centered = false;
      if (Math.hypot(x, y) < .17) centered = true;
      const horizontal = centered ? x : 0, vertical = centered ? y : 0;
      if (down & CROSS) level = now;
      if (down & STICK) strafe = false;
      if ((buttons | previous) & STICK && Math.abs(vertical) > .26) strafe = true;
      const side = buttons & STICK ? vertical : horizontal;
      const forward = buttons & STICK ? 0 : vertical;
      let action = '';
      if (down & CIRCLE) action = 'back';
      else if (down & TRIGGER) action = 'select';
      else if (up & STICK && !strafe) action = 'controls';
      else if (up & CROSS && level !== null && now - level < 270) action = 'level';
      if (up & CROSS) level = null;
      // A clutch lets the player reposition the wrist without turning back.
      const freeze = first || talking || ((buttons | previous) & (CROSS | OPTIONS));
      const dx = freeze ? 0 : yaw - last.yaw;
      const dy = freeze ? 0 : pitch - last.pitch;
      last = { yaw, pitch, buttons, talking };
      time = now;
      let step = 0;
      const direction = talking && Math.abs(vertical) > .5 ? -Math.sign(vertical) : 0;
      if (direction && (choice !== direction || now >= repeat)) {
        step = direction;
        repeat = now + (choice === direction ? 190 : 420);
      }
      choice = direction;
      return {
        first, dx, dy, step, action,
        x: talking ? 0 : side, y: talking ? 0 : forward,
        hurry: !talking && Math.abs(forward) > .92,
        zoom: !talking && !!(buttons & GRIP),
      };
    }
    return { read, reset };
  }

  // Only the active walk asks the PC host to borrow the right controller.
  // In a dialog Sense is the usual desktop pointer, including trigger clicks.
  function attach({ listen, walking, talking, apply, release }) {
    if (location.hostname !== '127.0.0.1' || !window.gmApi) return;
    const input = interpreter();
    let connection, retry, lastReport, live = false, disposed = false, reconnect = true;
    function neutral() {
      input.reset();
      if (live) { live = false; release(); }
    }
    function stop() {
      clearTimeout(retry);
      reconnect = true;
      connection?.abort();
      connection = null;
      neutral();
    }
    const ready = () => !disposed && walking() && !document.hidden && document.hasFocus()
      && !document.querySelector('dialog[open]') && !document.activeElement?.matches('input,textarea,select,[contenteditable]');
    function sync() {
      if (!ready()) return stop();
      if (connection) return;
      clearTimeout(retry);
      connection = new AbortController();
      stream(connection.signal);
    }
    async function stream(signal) {
      let timer, connected = false;
      try {
        const response = await fetch('/api/sense', {
          headers: { 'X-GosterMovies': '1' }, signal, cache: 'no-store', mode: 'same-origin'
        });
        if (signal.aborted || response.status !== 200 || !response.body) return;
        connected = true;
        const reader = response.body.getReader(), decoder = new TextDecoder();
        let pending = '';
        timer = setInterval(() => {
          if (!ready()) stop();
          else if (live && performance.now() - lastReport > stale) neutral();
        }, 80);
        while (!signal.aborted) {
          const { done, value } = await reader.read();
          if (done || signal.aborted) break;
          const lines = (pending + decoder.decode(value, { stream: true })).split('\n');
          pending = lines.pop();
          for (const line of lines) {
            if (signal.aborted) break;
            if (!ready()) return stop();
            const frame = JSON.parse(line);
            if (!frame) { neutral(); continue; }
            lastReport = performance.now();
            live = true;
            apply(input.read(frame, lastReport, talking()));
          }
        }
      } catch {
        // A missing or restarting tray app leaves keyboard and gamepad intact.
      } finally {
        clearInterval(timer);
        if (!signal.aborted) {
          // Releasing the previous walk's pipe can race a quick menu close.
          const delay = connected || reconnect ? 220 : 1600;
          stop();
          reconnect = connected;
          if (ready()) retry = setTimeout(sync, delay);
        }
      }
    }
    listen(window, 'blur', stop);
    listen(window, 'pagehide', stop);
    listen(window, 'focus', sync);
    listen(window, 'pageshow', sync);
    listen(document, 'visibilitychange', sync);
    listen(document, 'focusin', sync);
    const dialogs = new MutationObserver(sync);
    dialogs.observe(document.body, { attributes: true, subtree: true, attributeFilter: ['open'] });
    return { sync, dispose() { disposed = true; dialogs.disconnect(); stop(); } };
  }
  if (typeof window === 'object') window.GosterSense = { attach };
  if (typeof module === 'object') module.exports = { interpreter };
})();
