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

test('reports points and rank differences within one scoring revision', () => {
  const reference = example({ scoringRevision: 'rev-a' });
  const candidate = example({ scoringRevision: 'rev-a' });
  Object.assign(candidate.entries[0], { eventPoints: 49, totalPoints: 999, rank: 2 });
  assert.deepEqual(compareSnapshots(reference, candidate).differences, [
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

test('does not score captures from different or only partially known scoring revisions', () => {
  const reference = example({ phase: 'live', scoringRevision: 'rev-a' });
  const corrected = example({ phase: 'live', observedAt: '2026-12-29T10:00:15Z' });
  corrected.entries[0].eventPoints = 49;
  assert.deepEqual(compareSnapshots(reference, { ...corrected, scoringRevision: 'rev-b' }), {
    status: 'not-comparable',
    skewMs: 15_000,
    reasons: ['Different scoring revisions.'],
  });
  assert.deepEqual(compareSnapshots(reference, corrected).reasons, [
    'Only one observation has a known scoring revision.',
  ]);
  assert.deepEqual(compareSnapshots(corrected, reference).reasons, [
    'Only one observation has a known scoring revision.',
  ]);
  assert.equal(
    compareSnapshots(reference, { ...corrected, scoringRevision: 'rev-a' }).status,
    'different'
  );
  assert.equal(
    compareSnapshots(example({ scoringRevision: 'rev-a' }), example({ scoringRevision: 'rev-b' }))
      .status,
    'not-comparable'
  );
});

test('a known intervening change takes precedence over matching revision labels', () => {
  const reference = example({ phase: 'live', scoringRevision: 'rev-a' });
  const candidate = example({
    phase: 'live',
    scoringRevision: 'rev-a',
    observedAt: '2026-12-29T10:00:15Z',
  });
  assert.deepEqual(compareSnapshots(reference, candidate, { interveningChange: true }), {
    status: 'not-comparable',
    skewMs: 15_000,
    reasons: ['A known scoring change occurred between the observations.'],
  });
});

test('rejects duplicate aliases, malformed time, invalid metrics and invalid revisions', () => {
  const row = example().entries[0];
  const cases = [
    { entries: [row, row] },
    { entries: [{ ...row, rank: 0 }] },
    { entries: [{ ...row, eventPoints: '52' }] },
    { observedAt: '2026-02-31T10:00:00Z' },
    { scoringRevision: '' },
    { scoringRevision: null },
    { scoringRevision: 7 },
    { scoringRevision: 'not an alias' },
    { scoringRevision: 'r'.repeat(65) },
  ];
  for (const change of cases) assert.throws(() => compareSnapshots(example(), example(change)));
});

test('a correction that moves a rank back is flagged until both captures show it', () => {
  const corrected = (overrides = {}) => {
    const snapshot = example({ phase: 'live', scoringRevision: 'rev-b', ...overrides });
    snapshot.entries = [
      { id: 'entry-a', eventPoints: 46, totalPoints: 996, rank: 2 },
      { id: 'entry-b', eventPoints: 52, totalPoints: 1002, rank: 1 },
    ];
    return snapshot;
  };
  const lagging = example({ phase: 'live', scoringRevision: 'rev-b' });
  assert.deepEqual(compareSnapshots(corrected(), lagging).differences, [
    { id: 'entry-a', metric: 'eventPoints', reference: 46, candidate: 52 },
    { id: 'entry-a', metric: 'totalPoints', reference: 996, candidate: 1002 },
    { id: 'entry-a', metric: 'rank', reference: 2, candidate: 1 },
  ]);
  assert.equal(compareSnapshots(corrected(), corrected()).status, 'matched');
  assert.deepEqual(compareSnapshots(corrected(), corrected({ phase: 'stale' })).reasons, [
    'Different scoring phases.',
    'A source is stale.',
  ]);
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
  writeFileSync(files[0], JSON.stringify(example({ phase: 'live', scoringRevision: 'rev-a' })));
  const corrected = example({
    phase: 'live',
    scoringRevision: 'rev-b',
    observedAt: '2026-12-29T10:00:10Z',
  });
  corrected.entries[0].eventPoints = 49;
  writeFileSync(files[1], JSON.stringify(corrected));
  const revised = spawnSync(process.execPath, [script, ...files], { encoding: 'utf8' });
  assert.equal(revised.status, 2, revised.stderr);
  assert.deepEqual(JSON.parse(revised.stdout).reasons, ['Different scoring revisions.']);

  writeFileSync(files[1], JSON.stringify({ ...corrected, scoringRevision: 'rev-a' }));
  const intervening = spawnSync(process.execPath, [script, '--intervening-change', ...files], {
    encoding: 'utf8',
  });
  assert.equal(intervening.status, 2, intervening.stderr);
  assert.deepEqual(JSON.parse(intervening.stdout).reasons, [
    'A known scoring change occurred between the observations.',
  ]);

  writeFileSync(files[1], '{');
  const malformed = spawnSync(process.execPath, [script, ...files], { encoding: 'utf8' });
  assert.equal(malformed.status, 2);
  assert.ok(malformed.stderr);
});
