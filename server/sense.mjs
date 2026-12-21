import { createConnection } from 'node:net';

// One focused walk at a time. The tray app owns the device and its calibration.
// It yields desktop control only while receiving W on this local pipe.
export function senseStream(path) {
  let owner;
  return function stream(res) {
    if (!path || owner) return res.writeHead(204).end();
    const pipe = createConnection({ path });
    owner = pipe;
    let pulse, pending = '', count = 0;
    const timeout = setTimeout(stop, 1000);

    function stop() {
      if (owner !== pipe) return;
      clearTimeout(timeout);
      clearInterval(pulse);
      pipe.destroy();
      owner = null;
      if (!res.destroyed && !res.writableEnded) {
        if (!res.headersSent) res.writeHead(204);
        res.end();
      }
    }
    function claim() {
      if (res.destroyed || pipe.destroyed || !pipe.write('W')) return stop();
      count = 0;
    }
    res.once('close', stop);
    pipe.once('error', stop);
    pipe.once('close', stop);
    pipe.once('connect', () => {
      clearTimeout(timeout);
      if (res.destroyed || pipe.destroyed) return stop();
      res.writeHead(200, { 'Content-Type': 'application/x-ndjson' });
      res.flushHeaders();
      pulse = setInterval(claim, 120);
      claim();
    });
    pipe.setEncoding('utf8');
    pipe.on('data', chunk => {
      // A pipe read may split or combine reports. Bound partial lines and
      // bursts, and never queue stale movements behind a slow browser.
      const lines = (pending + chunk).split('\n');
      pending = lines.pop();
      if (pending.length > 128) return stop();
      for (const line of lines) {
        if (line.length > 128 || ++count > 64) return stop();
        let frame;
        try { frame = JSON.parse(line); } catch { return stop(); }
        if (frame !== null && !valid(frame)) return stop();
        if (!res.write(JSON.stringify(frame) + '\n')) return stop();
      }
    });
  };
}

// Cumulative yaw and pitch (degrees), two stick axes and seven button bits.
// A literal null releases all input when the right controller goes to sleep.
function valid(frame) {
  return Array.isArray(frame) && frame.length === 5 && frame.every(Number.isFinite) &&
    Math.abs(frame[2]) <= 1 && Math.abs(frame[3]) <= 1 &&
    Number.isInteger(frame[4]) && frame[4] >= 0 && frame[4] < 128;
}
