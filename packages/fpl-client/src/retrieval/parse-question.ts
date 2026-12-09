import type { PlayerNameResolver, TeamNameResolver } from './entity-resolvers';
import { contentTerms, normalizeText } from './tokenize';
import { COHORT_KEYS, type CohortKey, type QuestionIntent, type ResolvedQuery } from './types';

/**
 * Turns a question into the slots the index is keyed on.
 *
 * Nothing here is semantic search. "Gameweek 12" has to select gameweek 12
 * exactly, and a player's name has to resolve to an element id, so both are
 * read as fields rather than matched as text.
 */

const MAX_GAMEWEEK = 38;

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
  if (found.length > 0) return uniqueNumbers(found);

  // A gameweek word with no number attached. A bare number elsewhere in the
  // sentence is usually not the gameweek: "the last gameweek of the 2025-26
  // season" normalises to "2025 26", and reading the 26 returned gameweek 26 as
  // an exact answer. Only a number that leads the sentence or follows the
  // gameweek word counts, so "gameweek 12" and "12th gameweek" still resolve.
  if (!/\b(?:gw|gameweek|game week|week|matchweek|mw)\b/.test(normalized)) {
    return [];
  }
  const nearMarker =
    /\b(\d{1,3})\s*(?:st|nd|rd|th)?\s+(?:gw|gameweek|game week|week|matchweek|mw)\b/.exec(
      normalized
    );
  if (nearMarker?.[1] !== undefined) found.push(Number(nearMarker[1]));
  return uniqueNumbers(found);
}

export function parseCohorts(question: string): CohortKey[] {
  const normalized = normalizeText(question);
  const found: CohortKey[] = [];
  // Longest label first: "top 100k" must not be read as "top 10k".
  if (/\btop\s*(?:100k|100 000|100000)\b/.test(normalized)) found.push('top_100k');
  if (/\btop\s*(?:10k|10 000|10000)\b/.test(normalized)) found.push('top_10k');
  if (/\btop\s*(?:1k|1 000|1000)\b/.test(normalized)) found.push('top_1k');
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

/**
 * Statistics a question may ask for that the index does not hold.
 *
 * The raw capture has the expected-goals family and the defensive-contribution
 * fields, but the committed index projects them away, so a chunk cannot answer
 * them. Without this the retriever returns a real points row for "what was his
 * xG", and the citation makes the model look sourced on a figure that is not
 * there.
 */
const UNSUPPORTED_STATS: readonly { label: string; test: RegExp }[] = [
  { label: 'expected goals (xG)', test: /\b(?:xg|expected goals)\b/ },
  { label: 'expected assists (xA)', test: /\b(?:xa|expected assists)\b/ },
  { label: 'expected goal involvements (xGI)', test: /\b(?:xgi|expected goal involvements)\b/ },
  { label: 'expected goals conceded (xGC)', test: /\b(?:xgc|expected goals conceded)\b/ },
  { label: 'the ICT index', test: /\b(?:ict|influence|creativity|threat)\b/ },
  {
    label: 'defensive contributions',
    test: /\b(?:defcon|defensive contributions?|tackles|recoveries|interceptions|clearances)\b/,
  },
  { label: 'transfers in or out', test: /\btransfers? (?:in|out)\b/ },
  { label: 'effective ownership', test: /\beffective ownership\b/ },
];

/**
 * Cohorts a question can name that the archive does not hold.
 *
 * `legendary` is captured but duplicates the top 1000, so the archive cannot
 * answer about the top 100 at all. Naming it has to be a decline, not a
 * silent fallback to whichever cohorts are held.
 */
const UNAVAILABLE_COHORTS: readonly { label: string; test: RegExp }[] = [
  { label: 'the legendary cohort (top 100)', test: /\blegendary\b/ },
];

export function parseUnavailableCohorts(question: string): string[] {
  const normalized = normalizeText(question);
  return UNAVAILABLE_COHORTS.filter((cohort) => cohort.test.test(normalized)).map(
    (cohort) => cohort.label
  );
}

export function parseUnsupportedStats(question: string): string[] {
  const normalized = normalizeText(question);
  return UNSUPPORTED_STATS.filter((stat) => stat.test.test(normalized)).map((stat) => stat.label);
}

export interface QuestionParsers {
  players: PlayerNameResolver;
  teams: TeamNameResolver;
}

export function parseQuestion(question: string, parsers: QuestionParsers): ResolvedQuery {
  return {
    gameweeks: parseGameweeks(question),
    requestedGameweeks: parseRequestedGameweeks(question),
    playerIds: parsers.players.resolve(question, parsers.teams.nameWords),
    teamIds: parsers.teams.resolve(question),
    cohorts: parseCohorts(question),
    intents: parseIntents(question),
    terms: contentTerms(question),
    unsupportedStats: parseUnsupportedStats(question),
    unavailableCohorts: parseUnavailableCohorts(question),
  };
}
