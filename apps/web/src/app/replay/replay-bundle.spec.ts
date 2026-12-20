import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describeFeature, loadFeature } from '@amiceli/vitest-cucumber';
import { expect } from 'vitest';

const feature = await loadFeature('./replay-bundle.feature');

const REPO_ROOT = resolve(__dirname, '../../../../..');
const BUNDLE_DIR = join(REPO_ROOT, 'apps/web/public/replay/2025-26');
const LEAGUE_DIR = join(REPO_ROOT, 'var/season-archive/2025-26/league-99000001');

const NAME_FIELDS = new Set([
  'name',
  'entry_name',
  'player_name',
  'player_first_name',
  'player_last_name',
]);
const DEMO_NAMES = new Set(['Demo FC', 'Demo', 'Manager', 'Demo Manager']);

interface BundleFile {
  file: string;
  text: string;
  json: unknown;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function readBundle(): BundleFile[] {
  return readdirSync(BUNDLE_DIR)
    .filter((file) => file.endsWith('.json'))
    .map((file) => {
      const text = readFileSync(join(BUNDLE_DIR, file), 'utf8');
      const json: unknown = JSON.parse(text);
      return { file, text, json };
    });
}

function manifestEntry(bundle: BundleFile[]): Record<string, unknown> {
  const manifest = bundle.find((f) => f.file === 'manifest.json')?.json;
  if (!isRecord(manifest) || !isRecord(manifest.entry)) {
    throw new Error('manifest.json has no entry');
  }
  return manifest.entry;
}

// Name fields outside the bootstrap, where `name` is a club or a gameweek.
function managerNameValues(value: unknown, out: string[] = []): string[] {
  if (Array.isArray(value)) {
    for (const item of value) managerNameValues(item, out);
    return out;
  }
  if (!isRecord(value)) return out;
  for (const [key, field] of Object.entries(value)) {
    if (NAME_FIELDS.has(key) && typeof field === 'string') out.push(field);
    managerNameValues(field, out);
  }
  return out;
}

function pickElements(value: unknown): number[] {
  const picks = isRecord(value) && Array.isArray(value.picks) ? value.picks : [];
  return picks
    .map((p: unknown) => (isRecord(p) && typeof p.element === 'number' ? p.element : null))
    .filter((id): id is number => id !== null)
    .sort((a, b) => a - b);
}

function bundlePicksByGw(bundle: BundleFile[]): Map<number, string> {
  const byGw = new Map<number, string>();
  for (const { json } of bundle) {
    if (!isRecord(json) || typeof json.gw !== 'number') continue;
    byGw.set(json.gw, pickElements(json.picks).join(','));
  }
  return byGw;
}

function archivedPicks(gw: number): string[] {
  const entryRoot = join(LEAGUE_DIR, 'entry');
  return readdirSync(entryRoot)
    .map((entry) => join(entryRoot, entry, 'picks', `gw${gw}.json`))
    .filter((path) => existsSync(path))
    .map((path) => {
      const json: unknown = JSON.parse(readFileSync(path, 'utf8'));
      return pickElements(json).join(',');
    });
}

describeFeature(feature, ({ Scenario }) => {
  Scenario('The manifest names the demo manager', ({ Given, Then, And }) => {
    let bundle: BundleFile[] = [];
    Given('the committed replay bundle', () => {
      bundle = readBundle();
    });
    Then('the manifest entry is "Demo FC" managed by "Demo Manager"', () => {
      const entry = manifestEntry(bundle);
      expect(entry.name).toBe('Demo FC');
      expect(`${entry.player_first_name} ${entry.player_last_name}`).toBe('Demo Manager');
    });
    And('the manifest entry id and league id are both 0', () => {
      const manifest = bundle.find((f) => f.file === 'manifest.json')?.json;
      expect(isRecord(manifest) && manifest.entryId).toBe(0);
      expect(isRecord(manifest) && manifest.leagueId).toBe(0);
      expect(manifestEntry(bundle).id).toBe(0);
    });
  });

  Scenario('No real manager identity appears anywhere in the bundle', ({ Given, Then, And }) => {
    let bundle: BundleFile[] = [];
    Given('the committed replay bundle', () => {
      bundle = readBundle();
    });
    Then('no bundle file mentions an archived entry id', () => {
      const archivedIds = readdirSync(join(LEAGUE_DIR, 'entry'));
      expect(archivedIds.length).toBeGreaterThan(0);
      const hits = bundle
        .filter(({ text }) => archivedIds.some((id) => new RegExp(`\\b${id}\\b`).test(text)))
        .map(({ file }) => file);
      expect(hits).toEqual([]);
    });
    And('every name field in the bundle belongs to the demo manager', () => {
      const names = bundle
        .filter(({ file }) => file !== 'bootstrap.json')
        .flatMap(({ json }) => managerNameValues(json));
      expect(names.length).toBeGreaterThan(0);
      expect(names.filter((name) => !DEMO_NAMES.has(name))).toEqual([]);
    });
  });

  Scenario('The demo squad is not copied from an archived manager', ({ Given, And, Then }) => {
    let bundle: BundleFile[] = [];
    Given('the committed replay bundle', () => {
      bundle = readBundle();
    });
    And('the archived 2025-26 mini-league', () => {
      expect(existsSync(LEAGUE_DIR)).toBe(true);
    });
    Then("no gameweek's picks match any archived manager's picks for that gameweek", () => {
      const byGw = bundlePicksByGw(bundle);
      expect(byGw.size).toBe(38);
      const copied = [...byGw].filter(([gw, picks]) => archivedPicks(gw).includes(picks));
      expect(copied.map(([gw]) => gw)).toEqual([]);
    });
  });
});
