// Output profiles only. Source quality, release selection and cached bytes
// stay independent from the rendition requested by a particular browser.
const profiles = [
  { id: 'weak', width: 426, height: 240, video: 150, peak: 180, audio: 48, bandwidth: 280000 },
  { id: 'saver', width: 640, height: 360, video: 375, peak: 440, audio: 64, bandwidth: 610000 },
  { id: 'balanced', width: 960, height: 540, video: 850, peak: 990, audio: 96, bandwidth: 1290000 },
];
export const travelSpan = 4;

export function validStreamMode(mode) {
  return mode === undefined || mode === 'original' || isTravelMode(mode);
}

export function isTravelMode(mode) {
  return mode === 'travel' || profiles.some(p => p.id === mode);
}

export function travelOutput({ width, height }, mode) {
  if (!isTravelMode(mode)) return;
  const levels = mode === 'travel' ? profiles : profiles.filter(p => p.id === mode);
  const variants = levels.map(p => {
    const scale = Math.min(1, p.width / width, p.height / height);
    const even = n => Math.max(2, Math.round(n * scale / 2) * 2);
    return { ...p, width: even(width), height: even(height) };
  });
  return { mode, variants };
}

export function master({ variants }) {
  const lines = ['#EXTM3U', '#EXT-X-VERSION:6', '#EXT-X-INDEPENDENT-SEGMENTS'];
  for (const v of variants) {
    lines.push(
      '#EXT-X-STREAM-INF:BANDWIDTH=' + v.bandwidth + ',RESOLUTION=' + v.width + 'x' + v.height +
      ',CODECS="avc1.4d401f,mp4a.40.2"',
      v.id + '.m3u8',
    );
  }
  return lines.concat('').join('\n');
}

// Downscale before the float conversion. Only supported PQ/HLG base layers
// reach this path. The original high dynamic range file stays on the PC.
export function travelVideo({ range }, v) {
  const filter = ['scale=' + v.width + ':' + v.height + ':flags=bicubic'];
  if (range === 'HDR10' || range === 'HLG') {
    const transfer = range === 'HDR10' ? 'smpte2084' : 'arib-std-b67';
    filter.push(
      'zscale=pin=bt2020:min=bt2020nc:tin=' + transfer + ':t=linear:npl=100',
      'format=gbrpf32le', 'zscale=p=bt709', 'tonemap=mobius:desat=2',
      'zscale=t=bt709:m=bt709:r=limited', 'format=yuv420p',
    );
  }
  return [
    '-vf', [...filter, 'setsar=1'].join(','), '-c:v', 'libx264', '-threads:v', '4', '-preset', 'veryfast',
    '-pix_fmt', 'yuv420p', '-profile:v', 'main', '-level:v', '3.1', '-fpsmax', '30',
    '-b:v', v.video + 'k', '-maxrate', v.peak + 'k', '-bufsize', v.peak + 'k',
    '-bf', '0', '-g', '240', '-sc_threshold', '0', '-forced-idr', '1',
    // FFmpeg evaluates t relative to the first encoded frame even with
    // copied output timestamps. Adding the seek offset here delays the IDR.
    '-force_key_frames', 'expr:gte(t,n_forced*' + travelSpan + ')',
    '-c:a', 'aac', '-b:a', v.audio + 'k', '-ar', '48000', '-ac', '2',
  ];
}
