import { readFileSync, writeFileSync, renameSync } from 'node:fs';
import { join } from 'node:path';
import { compact, align } from './alignment.mjs';
import { progressKey } from './library.mjs';

// No reference media or source URLs. Mappings describe a scene, never an entire cut.
export class Timelines {
  constructor(directory, match = align) {
    this.path = directory && join(directory, 'timeline-v1.json');
    this.match = match;
    this.data = { version: 1, anchors: [], pairs: [] };
    if (this.path)
      try {
        const saved = JSON.parse(readFileSync(this.path, 'utf8'));
        if (saved.version === 1 && Array.isArray(saved.anchors) && Array.isArray(saved.pairs))
          this.data = saved;
      } catch {}
  }
  save() {
    if (!this.path) return;
    try {
      writeFileSync(this.path + '.tmp', JSON.stringify(this.data), { mode: 0o600 });
      renameSync(this.path + '.tmp', this.path);
    } catch {} // A missing optional digest must never break a progress save.
  }
  record(s, position, frames) {
    const id = progressKey(s.media),
      identity = s.identity || s.sample;
    if (!identity) return;
    const points = compact(frames, position);
    if (!points.length) return;
    this.data.anchors = [
      { id, identity, points, position },
      ...this.data.anchors.filter((a) => a.id !== id),
    ].slice(0, 250);
    this.save();
  }
  async resolve(old, s, stamp, request = {}) {
    if (!stamp || !old) return { position: 0, method: 'beginning' };
    const id = progressKey(s.media);
    if (progressKey(old.media || old) !== id) return null;
    const fileIndex = s.file?.id ?? s.cache?.status().fileIndex;
    const same =
      old === s ||
      (old.identity && old.identity === s.identity) ||
      (old.sample && old.sample === s.sample) ||
      (!old.identity &&
        !old.sample &&
        fileIndex != null &&
        old.key === s.key &&
        (old.fileIndex == null || old.fileIndex === fileIndex));
    if (same && Math.abs(old.duration - s.duration) < 0.5) return { position: stamp, method: 'exact' };
    if (request.approximate === true && request.key === s.key)
      return { position: Math.min(stamp, s.duration - 1), method: 'explicit' };
    const from = old.identity || old.sample,
      to = s.identity || s.sample;
    if (!from || !to) return null;
    const pair = this.data.pairs.find(
      (p) => p.id === id && p.from === from && p.to === to && Math.abs(p.at - stamp) < 0.5,
    );
    if (pair) return { position: Math.max(0, stamp + pair.offset - 1), method: 'mapped' };
    const anchor = this.data.anchors.find(
      (a) => a.id === id && a.identity === from && Math.abs(a.position - stamp) < 2,
    );
    if (!anchor) return null;
    s.stage('alignment');
    const result = await this.match(s, anchor.points, stamp);
    s.signal.throwIfAborted();
    if (!result) return null;
    const { offset, position, matched, elapsedMs } = result;
    this.data.pairs = [
      { id, from, to, at: stamp, offset },
      { id, from: to, to: from, at: position, offset: -offset },
      ...this.data.pairs,
    ].slice(0, 500);
    this.save();
    return { position: Math.max(0, position - 1), method: 'scene', matched, elapsedMs };
  }
}
