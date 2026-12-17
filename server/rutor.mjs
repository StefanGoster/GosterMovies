const maxBytes = 256 * 1024;

function words(text) {
  return text
    .normalize('NFKD')
    .toLowerCase()
    .replace(/\p{M}|['’]/gu, '')
    .replace(/&/g, ' and ')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

// This is a keyword search, so require the canonical title AND year in the
// listing before giving the normal candidate and file checks a chance.
function release(media, text) {
  const title = text
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&apos;|&#0?39;/gi, "'")
    .trim();
  if (title.length > 512 || /[\p{Cc}\p{Cf}<>\\]|&[#\w]+;/u.test(title)) return;
  const match = /^(?:([\p{Script=Cyrillic}\d .,:!?'-]{2,120}) \/ )?([^/]+?) \((\d{4})\) (.+)$/u.exec(title);
  if (
    !match ||
    (match[1] && !/\p{Script=Cyrillic}/u.test(match[1])) ||
    words(match[2]) !== words(media.title) ||
    Number(match[3]) !== media.year ||
    /\/|\b(?:19|20)\d{2}\b|\bs\d{1,3}(?:e\d+)?\b|сезон|серии|трейлер/iu.test(match[4]) ||
    /\b(?:sample|trailer|collection|pack)\b/i.test(match[4]) ||
    [...title.matchAll(/\btt\d{7,10}\b/gi)].some(([id]) => id.toLowerCase() !== media.imdb)
  )
    return;
  const resolutions = new Set(
    [...match[4].matchAll(/\b(\d{3,4}p|4k)\b/gi)].map((m) => m[1].toLowerCase().replace('4k', '2160p')),
  );
  if (resolutions.size === 1 && ['720p', '1080p', '2160p'].some((r) => resolutions.has(r))) return title;
}

function parse(media, html, report) {
  const found = new Map();
  report.received = 0;
  for (const start of html.matchAll(/<tr\s+class=["'](?:gai|tum)["']\s*>/gi)) {
    if (report.received === 64 || found.size === 20) break;
    report.received++;
    const block = html.slice(start.index + start[0].length, start.index + 4096);
    const end = block.indexOf('</tr>');
    if (end < 0) continue;
    const row = block.slice(0, end);
    if (/<(?:tr|script|style|!--)\b/i.test(row)) continue;
    const cells = row.split(/<\/?td\b[^>]*>/i).filter((cell) => /magnet:/i.test(cell));
    if (cells.length !== 1) continue;
    // Only read adjacent plain anchors in the same result cell. Never open
    // a link, forward a tracker or use a magnet's suggested display name.
    const links = [...cells[0].matchAll(/<a\s+href=(["'])([^"'<>]+)\1\s*>(?:<img [^>]*>)?([^<]*)<\/a>/gi)];
    if (links.length !== 2 || !/^\/torrent\/\d+\/[^/\s]+$/.test(links[1][2])) continue;
    const magnet = links[0][2].replaceAll('&amp;', '&');
    const hash = /^magnet:\?xt=urn:btih:([a-f\d]{40})(?:&(?:dn|tr)=[^&#]*)*$/i.exec(magnet);
    const title = release(media, links[1][3]);
    if (!hash || !title) continue;
    const infoHash = hash[1].toLowerCase();
    if (found.has(infoHash)) {
      if (found.get(infoHash)?.title.split('\n')[0] !== title) found.set(infoHash, null);
      continue;
    }
    const seeds = /<span class="green">(?:<img [^>]*>)?(?:&nbsp;|\s)*(\d{1,7})<\/span>/i.exec(row);
    const hint = seeds ? '👤 ' + seeds[1] + ' ' : '';
    found.set(infoHash, { infoHash, title: title + '\n' + hint + '⚙️ RuTor' });
  }
  return [...found.values()].filter(Boolean);
}

export async function rutorStreams(media, signal, report = {}) {
  signal?.throwIfAborted();
  // Season packs often carry the season date instead of the premiere year.
  // Series stay on the exact IMDb episode adapters.
  if (
    media?.type !== 'movie' ||
    media.season != null ||
    media.episode != null ||
    !/^tt\d{7,10}$/.test(media.imdb) ||
    !Number.isInteger(media.year) ||
    media.year < 1888 ||
    media.year > 2100 ||
    typeof media.title !== 'string' ||
    media.title.length > 150 ||
    !words(media.title) ||
    /[\p{Cc}\p{Cf}\\/]/u.test(media.title)
  )
    return [];
  const deadline = AbortSignal.timeout(4000);
  try {
    const url = new URL('https://rutor.info/search/' + encodeURIComponent(media.title + ' ' + media.year));
    const response = await fetch(url, {
      headers: { Accept: 'text/html' },
      credentials: 'omit',
      redirect: 'error',
      signal: signal ? AbortSignal.any([signal, deadline]) : deadline,
    });
    report.http = response.status;
    if (response.status !== 200) report.failure = 'HTTP';
    else if (!/^text\/html(?:\s*;\s*charset=["']?utf-8["']?)?$/i.test(response.headers.get('content-type')))
      report.failure = 'SCHEMA';
    else if (Number(response.headers.get('content-length')) > maxBytes) report.failure = 'SIZE';
    if (report.failure) {
      await response.body?.cancel();
      return [];
    }
    const chunks = [];
    let length = 0;
    for await (const chunk of response.body) {
      length += chunk.byteLength;
      if (length > maxBytes) {
        report.failure = 'SIZE';
        return [];
      }
      chunks.push(chunk);
    }
    const html = new TextDecoder('utf-8', { fatal: true }).decode(Buffer.concat(chunks));
    return parse(media, html, report);
  } catch (error) {
    signal?.throwIfAborted();
    report.failure = deadline.aborted
      ? 'TIMEOUT'
      : error.code === 'ERR_ENCODING_INVALID_ENCODED_DATA'
        ? 'SCHEMA'
        : 'NETWORK';
    return [];
  }
}
