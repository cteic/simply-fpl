#!/usr/bin/env node
import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';

const PHASES = ['live', 'final', 'stale'];
const METRICS = ['eventPoints', 'totalPoints', 'rank'];
const LIVE_SKEW_MS = 60_000;

function invalid(message) {
  throw new Error(message);
}

function parseSnapshot(input, side) {
  if (!input || typeof input !== 'object') invalid(`${side}: expected a snapshot object`);
  if (typeof input.season !== 'string' || !/^\d{4}-\d{2}$/.test(input.season)) {
    invalid(`${side}: expected a season like 2026-27`);
  }
  if (!Number.isInteger(input.gameweek) || input.gameweek < 1 || input.gameweek > 38) {
    invalid(`${side}: gameweek must be between 1 and 38`);
  }
  if (typeof input.scope !== 'string' || !/^[a-z0-9][a-z0-9-]{0,63}$/.test(input.scope)) {
    invalid(`${side}: use a short synthetic scope alias`);
  }
  if (!PHASES.includes(input.phase)) invalid(`${side}: phase must be live, final or stale`);
  if (typeof input.complete !== 'boolean') invalid(`${side}: complete must be a boolean`);
  if (
    input.scoringRevision !== undefined &&
    (typeof input.scoringRevision !== 'string' ||
      !/^[a-z0-9][a-z0-9-]{0,63}$/.test(input.scoringRevision))
  ) {
    invalid(`${side}: use a short scoring revision alias`);
  }
  const timestamp = input.observedAt;
  const observedMs = Date.parse(timestamp);
  if (
    typeof timestamp !== 'string' ||
    !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/.test(timestamp) ||
    !Number.isFinite(observedMs) ||
    new Date(observedMs).toISOString() !== timestamp.replace('Z', '.000Z')
  ) {
    invalid(`${side}: observedAt must be a valid UTC timestamp to the second`);
  }
  if (!Array.isArray(input.entries) || !input.entries.length) {
    invalid(`${side}: supply at least one entry`);
  }
  const byAlias = new Map();
  for (const entry of input.entries) {
    const id = entry?.id;
    if (typeof id !== 'string' || !/^entry-[a-z0-9]{1,24}$/.test(id)) {
      invalid(`${side}: use synthetic entry aliases such as entry-a`);
    }
    if (byAlias.has(id)) invalid(`${side}: duplicate alias ${id}`);
    for (const metric of METRICS) {
      if (!Number.isSafeInteger(entry[metric])) invalid(`${side}: invalid ${metric} for ${id}`);
    }
    if (entry.rank < 1) invalid(`${side}: rank must be positive for ${id}`);
    byAlias.set(id, entry);
  }
  return { ...input, observedMs, byAlias };
}

/** Compare manually observed snapshots. Standings are observed ranks, not inferred from a subset. */
export function compareSnapshots(
  referenceInput,
  candidateInput,
  { interveningChange = false } = {}
) {
  const reference = parseSnapshot(referenceInput, 'reference');
  const candidate = parseSnapshot(candidateInput, 'candidate');
  const reasons = [];
  if (reference.season !== candidate.season || reference.gameweek !== candidate.gameweek) {
    reasons.push('Different season or gameweek.');
  }
  if (reference.scope !== candidate.scope) reasons.push('Different league/sample scope.');
  if (reference.phase !== candidate.phase) reasons.push('Different scoring phases.');
  if ([reference.phase, candidate.phase].includes('stale')) reasons.push('A source is stale.');
  if (!reference.complete || !candidate.complete) reasons.push('A sample capture is incomplete.');
  if (interveningChange) reasons.push('A known scoring change occurred between the observations.');
  if (reference.scoringRevision !== candidate.scoringRevision) {
    if (reference.scoringRevision === undefined || candidate.scoringRevision === undefined) {
      reasons.push('Only one observation has a known scoring revision.');
    } else {
      reasons.push('Different scoring revisions.');
    }
  }
  const skewMs = Math.abs(reference.observedMs - candidate.observedMs);
  if (reference.phase === 'live' && skewMs > LIVE_SKEW_MS) {
    reasons.push('Live observations are more than 60 seconds apart.');
  }
  const aliases = [...reference.byAlias.keys()];
  if (
    aliases.length !== candidate.byAlias.size ||
    aliases.some((id) => !candidate.byAlias.has(id))
  ) {
    reasons.push('Entry sets differ; do not score only the overlap.');
  }
  if (reasons.length) return { status: 'not-comparable', skewMs, reasons };

  const differences = [];
  for (const id of aliases.sort()) {
    const expected = reference.byAlias.get(id);
    const observed = candidate.byAlias.get(id);
    for (const metric of METRICS) {
      if (expected[metric] !== observed[metric]) {
        differences.push({ id, metric, reference: expected[metric], candidate: observed[metric] });
      }
    }
  }
  return {
    status: differences.length ? 'different' : 'matched',
    phase: reference.phase,
    skewMs,
    compared: aliases.length,
    differences,
  };
}

async function main(args) {
  const interveningChange = args[0] === '--intervening-change';
  const files = interveningChange ? args.slice(1) : args;
  if (files.length !== 2 || files.some((file) => file.startsWith('--'))) {
    invalid(
      'Usage: node scripts/compare-matchday-snapshots.mjs [--intervening-change] reference.json candidate.json'
    );
  }
  const [reference, candidate] = await Promise.all(
    files.map(async (file) => JSON.parse(await readFile(file, 'utf8')))
  );
  const result = compareSnapshots(reference, candidate, { interveningChange });
  process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
  if (result.status === 'different') process.exitCode = 1;
  if (result.status === 'not-comparable') process.exitCode = 2;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    await main(process.argv.slice(2));
  } catch (error) {
    process.stderr.write(`${error.message}\n`);
    process.exitCode = 2;
  }
}
