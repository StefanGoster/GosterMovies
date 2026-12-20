// Offline dialogue. Requires local kokoro-js, cached fp32 weights and FFmpeg.
// The clerk uses an original blend of stock Kokoro styles. The driver is unchanged.
// Point GOST_VOICE_HOME at the existing install. No model or audio in Git.
// node tools/gost-voice.mjs [--record] [--part=0 --of=2] [--check]
// node tools/gost-voice.mjs --drive --record --check
// node tools/gost-voice.mjs --titles --record --check
import { createRequire } from 'node:module';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { readFileSync, existsSync, mkdirSync, renameSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { setPriority } from 'node:os';

const require = createRequire(import.meta.url);
const hero = require('../dist/store-hero.js');
const base = resolve(import.meta.dirname, '..', 'scratch');
const home = resolve(process.env.GOST_VOICE_HOME || join(base, 'voice'));
const drive = process.argv.includes('--drive');
const titles = process.argv.includes('--titles');
if (titles && drive) throw Error('Choose --titles or --drive, not both.');
const out = join(base, drive ? 'drive-noir' : titles ? 'new-titles' : 'new-gost');
const speaker = drive ? 'am_michael' : 'am_fenrir';
const blend = { bm_george: .51, am_michael: .33, am_fenrir: .16 };
const arg = (name, fallback) => Number(process.argv.find(a => a.startsWith('--' + name + '='))?.split('=')[1] ?? fallback);
const part = arg('part', 0), of = arg('of', 1);
if (![part, of].every(Number.isInteger) || part < 0 || part >= of) throw Error('Require 0 <= part < of');

const performances = {
  teller: [1.055, -1.12], dry: [1.078, -1.26], warm: [1.029, -1.22], hush: [1.002, -1.54], up: [1.092, -.96],
};
const readings = new Map();
function add(text, take = 'teller') {
  const name = drive ? hero.clip('drive noir ' + text) : titles ? hero.clip(text) : hero.takeName(text);
  if (readings.has(name) && readings.get(name).text !== text) throw Error('Duplicate clip name for ' + text);
  readings.set(name, { text, take });
}
if (drive) {
  // Each thought has its own pace, register and cut deadline in seconds.
  add('Rain gets into everything.', [.87, -2.06, 2.60]);
  add('Even the parts you swear you forgot.', [.91, -2.24, 3.10]);
  add('That bridge went down in ninety-nine.', [.93, -1.98, 2.90]);
  add('My tires were still wet from crossing it.', [.95, -2.08, 2.90]);
  add('Gost’s car. With my keys in my pocket.', [.97, -2.15, 3.15]);
} else if (titles) {
  for (const { title } of require('../dist/store-stock.js').movies) add(title);
} else {
  for (const node of [...Object.values(hero.NODES), ...Object.values(hero.PHOTO), ...Object.values(hero.RIVER)]) {
    for (const [line, pose] of node.say) add(line, node.tone || ({ think: 'hush', chest: 'warm', shrug: 'dry', open: 'up' })[pose]);
  }
  add(hero.SOLD_OUT.text, 'dry');
  for (const [line] of hero.LATE) add(line, 'warm');
  for (const lines of Object.values(hero.ASIDES)) for (const line of lines) add(line, 'up');
  for (const [zone, lines] of Object.entries(hero.PITCHES)) {
    for (const line of lines) add(line, ['drama', 'horror', 'suspense'].includes(zone) ? 'hush' : zone === 'comedy' ? 'dry' : 'teller');
  }
  for (const line of Object.values(hero.TAKES)) add(line, 'dry');
}

const files = [...readings].map(([name, data]) => ({ ...data, file: join(out, name + '.ogg') }));
const missing = () => files.filter(row => !existsSync(row.file));
console.log(files.length, 'recordings planned,', missing().length, 'missing.');
if (process.argv.includes('--record')) {
  const queue = files.filter((row, i) => i % of === part && !existsSync(row.file));
  if (queue.length) await record(queue);
}
if (process.argv.includes('--check')) {
  if (missing().length) throw Error('Unfinished recordings: ' + missing().length);
  let seconds = 0, peak = 0, shortest = Infinity, longest = 0;
  for (const { file, text, take } of files) {
    const bytes = execFileSync('ffmpeg', ['-v', 'error', '-xerror', '-i', file, '-ac', '1', '-ar', '24000', '-f', 'f32le', '-'], { maxBuffer: 4e6, windowsHide: true });
    const samples = new Float32Array(bytes.buffer, bytes.byteOffset, bytes.byteLength / 4);
    let max = 0;
    for (const v of samples) max = Math.max(max, Math.abs(v));
    const duration = samples.length / 24000;
    if (drive) {
      console.log(hero.clip('drive noir ' + text) + '.ogg', duration.toFixed(4), text);
      if (duration > take[2]) throw Error('Over cut by ' + (duration - take[2]).toFixed(3) + ' seconds: ' + text);
    }
    if (!(duration >= 0.35 && duration < 22 && max >= 0.04 && max < 1)) throw Error('Review recording: ' + text);
    seconds += duration;
    peak = Math.max(peak, max);
    shortest = Math.min(shortest, duration);
    longest = Math.max(longest, duration);
  }
  console.log('Validated', files.length, 'OGGs, seconds', seconds.toFixed(1), 'range', shortest.toFixed(2), longest.toFixed(2), 'peak', peak.toFixed(3));
}

async function record(queue) {
  const pkg = (...parts) => join(home, 'node_modules', ...parts);
  const weights = pkg('@huggingface', 'transformers', '.cache', 'onnx-community', 'Kokoro-82M-v1.0-ONNX');
  if (!existsSync(join(weights, 'onnx', 'model.onnx')) || !existsSync(pkg('kokoro-js', 'voices', speaker + '.bin'))) {
    throw Error('Set GOST_VOICE_HOME to your existing offline Kokoro folder.');
  }
  const { env, StyleTextToSpeech2Model, AutoTokenizer } = await import(pathToFileURL(pkg('@huggingface', 'transformers', 'dist', 'transformers.node.mjs')));
  env.allowRemoteModels = false;
  env.useFSCache = false;
  env.localModelPath = join(weights, '..') + '/';
  const { KokoroTTS } = await import(pathToFileURL(pkg('kokoro-js', 'dist', 'kokoro.js')));
  const modelId = 'Kokoro-82M-v1.0-ONNX';
  const model = await StyleTextToSpeech2Model.from_pretrained(modelId, {
    local_files_only: true, device: 'cpu', dtype: 'fp32',
    session_options: { intraOpNumThreads: titles ? 3 : 5, interOpNumThreads: 1 },
  });
  const tokenizer = await AutoTokenizer.from_pretrained(modelId, { local_files_only: true });
  // Kokoro 1.0 stores one 256-value style per input length. Mix the three
  // supplied vectors at the same index, leaving their source files intact.
  const stock = new Map();
  if (!drive) for (const name of Object.keys(blend)) {
    const bytes = readFileSync(pkg('kokoro-js', 'voices', name + '.bin'));
    stock.set(name, new Float32Array(bytes.buffer, bytes.byteOffset, bytes.byteLength / 4));
  }
  function mixed(feed) {
    const start = Math.min(509, Math.max(0, feed.input_ids.dims.at(-1) - 2)) * 256;
    feed.style.data.fill(0);
    for (const [name, values] of stock) {
      for (let k = 0; k < 256; k++) feed.style.data[k] += values[start + k] * blend[name];
    }
    return model(feed);
  }
  let brand = false;
  const voice = new KokoroTTS(drive ? model : mixed, drive ? tokenizer : (s, opts) => tokenizer(
    s.replace(/ɹ/g, 'r').replace(/ɾ/g, 't').replace(/ɜːr|ɝ/g, 'ɛr').replace(/ɚ/g, 'ər')
      .replace(brand ? /ʌ(?!st)/g : /ʌ/g, 'a'), opts));
  mkdirSync(out, { recursive: true });
  setPriority(10);
  let count = 0;
  try {
    for (const { file, text, take } of queue) {
      const [speed, semitones] = drive ? take : performances[take];
      let words = text.replace(/’/g, "'").replace(/GOSTBUSTERS/g, 'Gostbusters').replace(/GOSTLUM/g, 'Gostlum')
        .replace(/\bQR\b/g, 'Q R').replace(/&/g, 'and').replace(/\bNu,/g, 'Noo,');
      brand = text.includes('GOSTBUSTERS');
      if (titles) {
        words = words.replace(/\bIII\b/g, 'Three').replace(/\bII\b/g, 'Two').replace(/Episode I\b/g, 'Episode One')
          .replace('Thir13en', 'Thirteen').replace('1408', 'Fourteen Oh Eight').replace('H20', 'H Two Oh')
          .replace('1600', 'Sixteen Hundred').replace('U-571', 'U Five Seventy One').replace('X2', 'X Two')
          .replace(/Vol\./g, 'Volume').replace(/([^.!?])$/, '$1.');
      } else if (!drive) {
        words = words.replace('Same guy. Last', 'Same guy. ... Last').replace(/^Da\./, 'Dah.').replace(/\bKazan\b/g, 'Kah-zahn');
      }
      const sound = await voice.generate(words, { voice: speaker, speed });
      const pitch = (2 ** (semitones / 12)).toFixed(5);
      const fx = [
        ...(drive ? ['rubberband=pitch=' + pitch + ':formant=shifted'] : ['asetrate=' + Math.round(24000 * Number(pitch)), 'aresample=24000']),
        'silenceremove=start_periods=1:start_threshold=-52dB:start_silence=0.03', 'areverse',
        'silenceremove=start_periods=1:start_threshold=-51dB:start_silence=0.05', 'areverse',

        ...(drive ? ['highpass=f=58', 'bass=g=1.3:f=135', 'acompressor=threshold=0.12:ratio=2.2:attack=21:release=145', 'treble=g=-1.8:f=5100']
          : ['highpass=f=61', 'bass=g=1.15:f=137', 'equalizer=f=368:t=q:w=1.1:g=-1.1',
            'acompressor=threshold=0.155:ratio=1.85:attack=23:release=129', 'equalizer=f=3100:t=q:w=0.8:g=1.4']),
        'apad=pad_dur=0.12', 'loudnorm=I=-17:TP=-2:LRA=8', 'aresample=24000',
      ];
      const tmp = file + '.part';
      execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'f32le', '-ar', '24000', '-ac', '1', '-i', 'pipe:0', '-af', fx.join(','),
        '-c:a', 'libvorbis', '-q:a', drive ? '4' : '6', '-f', 'ogg', tmp], { input: Buffer.from(sound.audio.buffer, sound.audio.byteOffset, sound.audio.byteLength), windowsHide: true });
      renameSync(tmp, file);
      if (++count % 10 === 0 || count === queue.length) console.log('Worker', part, count, '/', queue.length);
    }
  } finally { await model.dispose(); }
}
