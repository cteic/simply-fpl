import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { compareSnapshots } from './compare-matchday-snapshots.mjs';

function example(overrides = {}) {
  return {
    season: '2026-27',
    gameweek: 17,
    scope: 'mock-league',
    phase: 'final',
    complete: true,
    observedAt: '2026-12-29T10:00:00Z',
    entries: [
      { id: 'entry-a', eventPoints: 52, totalPoints: 1002, rank: 1 },
      { id: 'entry-b', eventPoints: 52, totalPoints: 1002, rank: 1 },
    ],
    ...overrides,
  };
}

test('preserves an observed tie without depending on display order', () => {
  const snapshot = example();
  const result = compareSnapshots(snapshot, example({ entries: snapshot.entries.toReversed() }));
  assert.deepEqual(result, {
    status: 'matched',
    phase: 'final',
    skewMs: 0,
    compared: 2,
    differences: [],
  });
});

test('reports points and rank changes separately when a correction settles', () => {
  const candidate = example();
  Object.assign(candidate.entries[0], { eventPoints: 49, totalPoints: 999, rank: 2 });
  assert.deepEqual(compareSnapshots(example(), candidate).differences, [
    { id: 'entry-a', metric: 'eventPoints', reference: 52, candidate: 49 },
    { id: 'entry-a', metric: 'totalPoints', reference: 1002, candidate: 999 },
    { id: 'entry-a', metric: 'rank', reference: 1, candidate: 2 },
  ]);
});

test('rejects stale, mixed-phase, delayed, partial and unaligned captures', () => {
  const cases = [
    { phase: 'stale' },
    { phase: 'final' },
    { observedAt: '2026-12-29T10:01:01Z' },
    { complete: false },
    { entries: [example().entries[0]] },
    { scope: 'another-league' },
    { gameweek: 18 },
  ];
  for (const change of cases) {
    const reference = example({ phase: 'live' });
    const candidate = example({ phase: 'live', ...change });
    assert.equal(compareSnapshots(reference, candidate).status, 'not-comparable');
  }
  assert.equal(
    compareSnapshots(
      example({ phase: 'live' }),
      example({ phase: 'live', observedAt: '2026-12-29T10:01:00Z' })
    ).status,
    'matched'
  );
});

test('rejects duplicate aliases, malformed time and invalid metrics', () => {
  const row = example().entries[0];
  const cases = [
    { entries: [row, row] },
    { entries: [{ ...row, rank: 0 }] },
    { entries: [{ ...row, eventPoints: '52' }] },
    { observedAt: '2026-02-31T10:00:00Z' },
  ];
  for (const change of cases) assert.throws(() => compareSnapshots(example(), example(change)));
});

test('CLI reports pass, mismatch and unusable input with distinct exit codes', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'matchday-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const files = [join(dir, 'reference.json'), join(dir, 'candidate.json')];
  const script = fileURLToPath(new URL('./compare-matchday-snapshots.mjs', import.meta.url));
  writeFileSync(files[0], JSON.stringify(example()));
  for (const [expected, candidate] of [
    [0, example()],
    [1, example({ entries: [example().entries[0], { ...example().entries[1], rank: 2 }] })],
    [2, example({ complete: false })],
  ]) {
    writeFileSync(files[1], JSON.stringify(candidate));
    const result = spawnSync(process.execPath, [script, ...files], { encoding: 'utf8' });
    assert.equal(result.status, expected, result.stderr);
    assert.ok(JSON.parse(result.stdout).status);
  }
  writeFileSync(files[1], '{');
  const malformed = spawnSync(process.execPath, [script, ...files], { encoding: 'utf8' });
  assert.equal(malformed.status, 2);
  assert.ok(malformed.stderr);
});
