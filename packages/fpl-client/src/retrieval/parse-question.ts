import type { SeasonIndex } from './season-index';
import { COHORT_KEYS, type CohortKey, type QuestionIntent, type ResolvedQuery } from './types';

/**
 * Turns a question into the slots the index is keyed on.
 *
 * Nothing here is semantic search. "Gameweek 12" has to select gameweek 12
 * exactly, and a player's name has to resolve to an element id, so both are
 * read as fields rather than matched as text.
 */

const MAX_GAMEWEEK = 38;
const MAX_PLAYER_CANDIDATES = 4;

/** Words that carry no retrieval signal, dropped before lexical scoring. */
const STOP_WORDS = new Set([
  'a',
  'about',
  'all',
  'an',
  'and',
  'any',
  'are',
  'as',
  'at',
  'be',
  'by',
  'can',
  'did',
  'do',
  'does',
  'during',
  'for',
  'from',
  'get',
  'got',
  'had',
  'has',
  'have',
  'how',
  'i',
  'if',
  'in',
  'is',
  'it',
  'many',
  'me',
  'much',
  'my',
  'of',
  'on',
  'or',
  'should',
  'so',
  'than',
  'that',
  'the',
  'their',
  'there',
  'they',
  'this',
  'to',
  'was',
  'were',
  'what',
  'when',
  'which',
  'who',
  'whom',
  'will',
  'with',
  'would',
  'you',
  'your',
]);

export function normalizeText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function tokenize(value: string): string[] {
  const normalized = normalizeText(value);
  if (normalized.length === 0) return [];
  return normalized.split(' ');
}

export function contentTerms(value: string): string[] {
  return tokenize(value).filter((token) => token.length > 1 && !STOP_WORDS.has(token));
}

function uniqueNumbers(values: number[]): number[] {
  return [...new Set(values)].sort((a, b) => a - b);
}

/**
 * Pull gameweek numbers out of a question.
 *
 * A bare number only counts when the question says "gameweek" somewhere, so
 * "how did my 12 players do" does not silently become gameweek 12.
 */
export function parseGameweeks(question: string): number[] {
  return parseRequestedGameweeks(question).filter((value) => value >= 1 && value <= MAX_GAMEWEEK);
}

/**
 * Every gameweek number the question names, including ones out of range.
 *
 * "Gameweek 45" has to stay visible to the retriever: dropping it here would
 * leave a question about a gameweek that does not exist looking the same as a
 * question that named no gameweek at all.
 */
export function parseRequestedGameweeks(question: string): number[] {
  const normalized = normalizeText(question);
  const found: number[] = [];
  const marked = /\b(?:gw|gameweek|game week|week|matchweek|mw)\s*(\d{1,3})\b/g;
  let match = marked.exec(normalized);
  while (match !== null) {
    found.push(Number(match[1]));
    match = marked.exec(normalized);
  }
  if (found.length === 0 && /\b(?:gw|gameweek|game week|week|matchweek|mw)\b/.test(normalized)) {
    const bare = /\b(\d{1,3})\b/g;
    let loose = bare.exec(normalized);
    while (loose !== null) {
      found.push(Number(loose[1]));
      loose = bare.exec(normalized);
    }
  }
  return uniqueNumbers(found);
}

export function parseCohorts(question: string): CohortKey[] {
  const normalized = normalizeText(question);
  const found: CohortKey[] = [];
  // Longest label first: "top 100k" must not be read as "top 10k".
  if (/\btop\s*(?:100k|100 000|100000)\b/.test(normalized)) found.push('top_100k');
  if (/\btop\s*(?:10k|10 000|10000)\b/.test(normalized)) found.push('top_10k');
  if (/\btop\s*(?:1k|1 000|1000)\b/.test(normalized)) found.push('top_1k');
  if (/\blegendary\b/.test(normalized)) found.push('legendary');
  // Only explicit cohort words select the overall cohort. "the average manager
  // score" is the gameweek's own published figure, which is a different number
  // from the overall cohort's sampled mean, and the published one is the answer
  // to that question.
  if (/\boverall\b/.test(normalized)) {
    found.push('overall');
  }
  return [...new Set(found)].filter((key): key is CohortKey => COHORT_KEYS.includes(key));
}

interface IntentRule {
  intent: QuestionIntent;
  test: (normalized: string) => boolean;
}

const INTENT_RULES: readonly IntentRule[] = [
  {
    intent: 'gameweek-top-scorers',
    test: (q) =>
      /\b(top scorer|top scorers|highest scoring|highest scorer|best player|most points|top performer|highest points|best haul)\b/.test(
        q
      ),
  },
  {
    intent: 'cohort-average',
    test: (q) =>
      /\b(cohort|top 10k|top 1k|top 100k|legendary)\b/.test(q) &&
      /\b(average|mean|median|score|scored|rank|percentile)\b/.test(q),
  },
  {
    intent: 'gameweek-average',
    test: (q) => /\b(average|mean)\b/.test(q) && /\b(score|points|manager|gameweek|gw)\b/.test(q),
  },
  {
    intent: 'fixture-result',
    test: (q) =>
      /\b(beat|result|score line|scoreline|drew|lost to|play|played|plays|won|fixture|match|against|vs|v)\b/.test(
        q
      ),
  },
  { intent: 'player-ownership', test: (q) => /\b(owned|ownership|selected by|eo)\b/.test(q) },
  { intent: 'player-price', test: (q) => /\b(price|cost|value|how much)\b/.test(q) },
  {
    intent: 'player-season-points',
    test: (q) =>
      /\b(season|total|overall|altogether|in all)\b/.test(q) && /\b(point|points)\b/.test(q),
  },
  {
    intent: 'player-gameweek-points',
    test: (q) => /\b(point|points|score|scored|haul|return)\b/.test(q),
  },
];

export function parseIntents(question: string): QuestionIntent[] {
  const normalized = normalizeText(question);
  const found: QuestionIntent[] = [];
  for (const rule of INTENT_RULES) {
    if (rule.test(normalized)) found.push(rule.intent);
  }
  return found;
}

interface NameEntry {
  playerId: number;
  seasonPoints: number;
}

/**
 * Name lookup built once per index.
 *
 * Keys are normalized full name, web name and surname, so "Haaland",
 * "erling haaland" and "Erling Håland" all land on the same element id.
 */
/** Minimum Dice coefficient for a fuzzy name match to count. */
const MIN_NAME_SIMILARITY = 0.65;
/** Shorter tokens than this are too ambiguous to fuzzy-match on. */
const MIN_FUZZY_TOKEN_LENGTH = 5;

/**
 * Character trigrams, padded at both ends.
 *
 * The padding is what makes the start of a word count. Unpadded, "arsenal" and
 * "larsen" share three of their trigrams and score 0.67, the same as the real
 * "haland"/"haaland" pair, so a club name matched a striker's surname. Padded,
 * the same pair scores 0.40 while "haland"/"haaland" rises to 0.80.
 */
function trigrams(value: string): string[] {
  const padded = `  ${value} `;
  const grams: string[] = [];
  for (let i = 0; i + 3 <= padded.length; i += 1) {
    grams.push(padded.slice(i, i + 3));
  }
  return grams;
}

/** Dice coefficient over padded character trigrams. 1 is identical, 0 is no overlap. */
export function nameSimilarity(left: string, right: string): number {
  const a = new Set(trigrams(left));
  const b = new Set(trigrams(right));
  if (a.size === 0 || b.size === 0) return 0;
  let shared = 0;
  for (const gram of a) {
    if (b.has(gram)) shared += 1;
  }
  return (2 * shared) / (a.size + b.size);
}

export class PlayerNameResolver {
  private readonly byName = new Map<string, NameEntry[]>();
  private readonly surnames = new Set<string>();
  private readonly trigramToNames = new Map<string, Set<string>>();

  constructor(index: SeasonIndex) {
    for (const player of index.players()) {
      const entry: NameEntry = { playerId: player.id, seasonPoints: player.seasonPoints };
      const names = new Set<string>([
        normalizeText(player.webName),
        normalizeText(player.fullName),
      ]);
      const parts = normalizeText(player.fullName).split(' ');
      if (parts.length > 1) {
        const surname = parts.slice(1).join(' ');
        if (surname.length > 2) {
          names.add(surname);
          this.surnames.add(surname);
        }
        const last = parts[parts.length - 1];
        if (last !== undefined && last.length > 2) {
          names.add(last);
          this.surnames.add(last);
        }
      }
      for (const name of names) {
        if (name.length === 0) continue;
        const bucket = this.byName.get(name);
        if (bucket === undefined) this.byName.set(name, [entry]);
        else bucket.push(entry);
        for (const gram of trigrams(name)) {
          const existing = this.trigramToNames.get(gram);
          if (existing === undefined) this.trigramToNames.set(gram, new Set([name]));
          else existing.add(name);
        }
      }
    }
  }

  /**
   * Resolve every player the question names.
   *
   * Scans the longest word spans first so "de bruyne" beats "bruyne", and
   * prefers the higher season scorer when a surname is shared, since that is
   * the player a question about the season is almost always about.
   */
  resolve(question: string, skipTokens: ReadonlySet<string> = new Set()): number[] {
    const tokens = tokenize(question);
    const resolved: number[] = [];
    let cursor = 0;
    while (cursor < tokens.length) {
      let matchedLength = 0;
      let matchedIds: number[] = [];
      for (let span = Math.min(3, tokens.length - cursor); span >= 1; span -= 1) {
        const phrase = tokens.slice(cursor, cursor + span).join(' ');
        if (phrase.length < 3) continue;
        const bucket = this.byName.get(phrase);
        if (bucket === undefined) continue;
        if (span === 1 && !this.surnames.has(phrase) && STOP_WORDS.has(phrase)) continue;
        matchedLength = span;
        matchedIds = [...bucket]
          .sort((a, b) => b.seasonPoints - a.seasonPoints)
          .slice(0, MAX_PLAYER_CANDIDATES)
          .map((candidate) => candidate.playerId);
        break;
      }
      if (matchedLength === 0) {
        cursor += 1;
        continue;
      }
      for (const id of matchedIds) {
        if (!resolved.includes(id)) resolved.push(id);
      }
      cursor += matchedLength;
    }
    if (resolved.length === 0) {
      const fuzzy = this.resolveFuzzy(tokens, skipTokens);
      if (fuzzy !== null) resolved.push(fuzzy);
    }
    return resolved;
  }

  /**
   * Last resort for a name the archive spells differently.
   *
   * "Håland" and "Haaland" are both current transliterations and neither is a
   * typo, so an exact-key lookup misses a question a user would expect to work.
   * The same path absorbs ordinary misspellings. Only used when nothing matched
   * exactly, and it returns at most one player, so a bad guess cannot flood the
   * result set.
   */
  private resolveFuzzy(tokens: readonly string[], skipTokens: ReadonlySet<string>): number | null {
    let bestName: string | null = null;
    let bestScore = 0;
    for (const token of tokens) {
      if (token.length < MIN_FUZZY_TOKEN_LENGTH || STOP_WORDS.has(token)) continue;
      // A club's own name is never a fuzzy hit on a player's surname.
      if (skipTokens.has(token)) continue;
      const candidates = new Set<string>();
      for (const gram of trigrams(token)) {
        for (const name of this.trigramToNames.get(gram) ?? []) {
          candidates.add(name);
        }
      }
      for (const name of candidates) {
        const score = nameSimilarity(token, name);
        if (score > bestScore) {
          bestScore = score;
          bestName = name;
        }
      }
    }
    if (bestName === null || bestScore < MIN_NAME_SIMILARITY) return null;
    const bucket = this.byName.get(bestName);
    if (bucket === undefined || bucket.length === 0) return null;
    return [...bucket].sort((a, b) => b.seasonPoints - a.seasonPoints)[0]?.playerId ?? null;
  }
}

export class TeamNameResolver {
  private readonly byName = new Map<string, number>();
  private readonly tokens = new Set<string>();

  constructor(index: SeasonIndex) {
    for (const team of index.raw.teams) {
      for (const name of [normalizeText(team.name), normalizeText(team.shortName)]) {
        this.byName.set(name, team.id);
        for (const token of name.split(' ')) {
          if (token.length > 0) this.tokens.add(token);
        }
      }
    }
  }

  /** Every word that appears in a club name, for excluding from fuzzy player matching. */
  get nameTokens(): ReadonlySet<string> {
    return this.tokens;
  }

  resolve(question: string): number[] {
    const tokens = tokenize(question);
    const found: number[] = [];
    for (let span = 3; span >= 1; span -= 1) {
      for (let start = 0; start + span <= tokens.length; start += 1) {
        const phrase = tokens.slice(start, start + span).join(' ');
        const teamId = this.byName.get(phrase);
        if (teamId !== undefined && !found.includes(teamId)) found.push(teamId);
      }
    }
    return found;
  }
}

export interface QuestionParsers {
  players: PlayerNameResolver;
  teams: TeamNameResolver;
}

export function parseQuestion(question: string, parsers: QuestionParsers): ResolvedQuery {
  return {
    gameweeks: parseGameweeks(question),
    requestedGameweeks: parseRequestedGameweeks(question),
    playerIds: parsers.players.resolve(question, parsers.teams.nameTokens),
    teamIds: parsers.teams.resolve(question),
    cohorts: parseCohorts(question),
    intents: parseIntents(question),
    terms: contentTerms(question),
  };
}
