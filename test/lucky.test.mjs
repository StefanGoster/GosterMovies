import test from 'node:test';
import assert from 'node:assert/strict';
import choices from '../dist/lucky.js';

test('Mystery tickets respect the era, viewing states, time budget and previous draws', () => {
  const entries = ['short', 'old', 'long', 'watched', 'maybe', 'seen', 'unknown', 'show', 'not-for-me'];
  const rows = entries.map((id) => ({
    id,
    category: 'symbols',
    year: id === 'old' ? 1989 : 2004,
    type: id === 'show' ? 'series' : 'movie',
    runtimeMinutes: id === 'unknown' ? null : id === 'long' ? 135 : 92,
  }));
  const archive = {
    watched: { status: 'watched', rating: 'liked' },
    maybe: { status: 'possible' },
    'not-for-me': { rating: 'disliked' },
    short: { watchlist: true },
  };
  const before = structuredClone(archive);
  const selected = choices.candidates(rows, archive, 100, new Set(['seen']));
  assert.deepEqual(
    selected.map((p) => p.m.id),
    ['short'],
  );
  assert.match(selected[0].reason, /watchlist/);
  assert.deepEqual(archive, before);
});
