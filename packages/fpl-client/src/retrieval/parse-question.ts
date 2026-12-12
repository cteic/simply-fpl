import {
  uniquePlayerIds,
  type PlayerMention,
  type PlayerNameResolver,
  type TeamNameResolver,
} from './entity-resolvers';
import { contentTerms, normalizeText, tokenize } from './tokenize';
import {
  COHORT_KEYS,
  type CohortKey,
  type PlayerGameweekPair,
  type QuestionIntent,
  type ResolvedQuery,
} from './types';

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

/** A gameweek the question names, with the token it was found at. */
export interface GameweekMention {
  gameweek: number;
  tokenIndex: number;
}

const MARKER_WORDS = new Set(['gw', 'gameweek', 'week', 'matchweek', 'mw']);
/** "gw12", "mw12" and "gameweek12" arrive as one token. */
const ATTACHED_MARKER = /^(?:gw|mw|gameweek|week|matchweek)(\d{1,3})$/;
/** "12" or "12th", as it appears before a marker word. */
const ORDINAL_NUMBER = /^(\d{1,3})(?:st|nd|rd|th)?$/;

function readNumber(token: string | undefined): number | null {
  if (token === undefined) return null;
  const match = ORDINAL_NUMBER.exec(token);
  return match?.[1] === undefined ? null : Number(match[1]);
}

/**
 * Every gameweek the question names, with where it was said.
 *
 * Scans tokens rather than the whole string so each mention keeps its
 * position, which is what lets "Salah in GW11 with Haaland in GW12" pair each
 * player with their own week.
 *
 * A number only counts when it is attached to a gameweek word. A bare number
 * elsewhere is usually not a gameweek: "the last gameweek of the 2025-26
 * season" tokenises to "2025" and "26", and reading the 26 returned a real
 * gameweek 26 row as an exact answer to a question about the season.
 */
export function parseGameweekMentions(question: string): GameweekMention[] {
  const tokens = tokenize(question);
  const mentions: GameweekMention[] = [];

  // A repeated gameweek keeps every position: "Salah in GW11 and GW12 with
  // Haaland in GW12" gives GW12 to both players.
  const add = (gameweek: number, tokenIndex: number): void => {
    mentions.push({ gameweek, tokenIndex });
  };

  tokens.forEach((token, index) => {
    const attached = ATTACHED_MARKER.exec(token);
    if (attached?.[1] !== undefined) {
      add(Number(attached[1]), index);
      return;
    }
    if (!MARKER_WORDS.has(token)) return;
    // "gameweek 12"
    const following = readNumber(tokens[index + 1]);
    if (following !== null) {
      add(following, index);
      return;
    }
    // "12th gameweek", or "45th game week" across two words
    const before = token === 'week' && tokens[index - 1] === 'game' ? index - 2 : index - 1;
    const preceding = readNumber(tokens[before]);
    if (preceding !== null) add(preceding, before);
  });

  return mentions.sort((a, b) => a.tokenIndex - b.tokenIndex);
}

export function parseRequestedGameweeks(question: string): number[] {
  return uniqueNumbers(parseGameweekMentions(question).map((mention) => mention.gameweek));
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

/**
 * True when the question names each week before its player: "GW11 for Salah
 * with GW12 for Haaland". A week then belongs to the next player named.
 */
function namesWeeksFirst(
  mentions: readonly PlayerMention[],
  inRange: readonly GameweekMention[]
): boolean {
  const firstWeek = inRange[0];
  const lastWeek = inRange[inRange.length - 1];
  const firstPlayer = mentions[0];
  const lastPlayer = mentions[mentions.length - 1];
  if (firstWeek === undefined || lastWeek === undefined) return false;
  if (firstPlayer === undefined || lastPlayer === undefined) return false;
  return (
    firstWeek.tokenIndex < firstPlayer.tokenIndex && lastWeek.tokenIndex < lastPlayer.tokenIndex
  );
}

/**
 * The weeks said in each mention's own stretch of the question. Read forwards,
 * a mention owns the weeks up to the next name, and the first mention also owns
 * any week said before it. Read weeks-first, the stretch runs back to the
 * previous name, and the last mention also owns any week said after it.
 */
function weeksPerMention(
  mentions: readonly PlayerMention[],
  inRange: readonly GameweekMention[],
  isWeeksFirst: boolean
): GameweekMention[][] {
  return mentions.map((mention, position) => {
    const previous = mentions[position - 1];
    const next = mentions[position + 1];
    let from = previous === undefined ? -1 : mention.tokenIndex;
    let to = next?.tokenIndex ?? Number.MAX_SAFE_INTEGER;
    if (isWeeksFirst) {
      from = previous?.tokenIndex ?? -1;
      to = next === undefined ? Number.MAX_SAFE_INTEGER : mention.tokenIndex;
    }
    return inRange.filter((week) => week.tokenIndex > from && week.tokenIndex < to);
  });
}

/**
 * A mention's own weeks, or else the weeks of the group it belongs to: in
 * "Salah and Haaland in GW11", Salah shares Haaland's week.
 */
function groupWeeks(
  own: readonly GameweekMention[][],
  position: number,
  isWeeksFirst: boolean
): GameweekMention[] | undefined {
  const candidates = isWeeksFirst ? own.slice(0, position + 1).reverse() : own.slice(position);
  return candidates.find((weeks) => weeks.length > 0);
}

/**
 * Pair each named player with the gameweek the question gave them.
 *
 * The pairing is positional. Read forwards, a gameweek belongs to the nearest
 * player named before it. When every week comes before its player ("GW11 for
 * Salah with GW12 for Haaland"), it belongs to the next player named instead.
 * One gameweek for several players is the shared case ("Salah and Haaland in
 * GW12"), so it applies to all of them. A player the question gives no gameweek
 * anywhere falls back to every gameweek named, which is the best that can be
 * done without inventing a pairing.
 */
export function pairPlayersToGameweeks(
  mentions: readonly PlayerMention[],
  gameweeks: readonly GameweekMention[],
  available: readonly number[]
): PlayerGameweekPair[] {
  const inRange = gameweeks.filter((mention) => available.includes(mention.gameweek));
  if (mentions.length === 0 || inRange.length === 0) return [];

  const pairs: PlayerGameweekPair[] = [];
  const push = (playerId: number, gameweek: number): void => {
    if (!pairs.some((pair) => pair.playerId === playerId && pair.gameweek === gameweek)) {
      pairs.push({ playerId, gameweek });
    }
  };

  const isWeeksFirst = namesWeeksFirst(mentions, inRange);
  const own = weeksPerMention(mentions, inRange, isWeeksFirst);
  const chosen = mentions.map((_, position) => groupWeeks(own, position, isWeeksFirst));
  const paired = new Set<number>();
  mentions.forEach((mention, position) => {
    for (const playerId of mention.playerIds) {
      for (const week of chosen[position] ?? []) {
        paired.add(playerId);
        push(playerId, week.gameweek);
      }
    }
  });

  // "...Salah in GW12. Did Haaland score more?" names Haaland again with no
  // week, but he already has one, so only a player with none falls back.
  for (const mention of mentions) {
    for (const playerId of mention.playerIds) {
      if (paired.has(playerId)) continue;
      for (const week of inRange) push(playerId, week.gameweek);
    }
  }
  return pairs;
}

export interface QuestionParsers {
  players: PlayerNameResolver;
  teams: TeamNameResolver;
}

export function parseQuestion(question: string, parsers: QuestionParsers): ResolvedQuery {
  const playerMentions = parsers.players.resolveMentions(question, parsers.teams.nameWords);
  const gameweekMentions = parseGameweekMentions(question);
  const gameweeks = parseGameweeks(question);
  return {
    playerGameweekPairs: pairPlayersToGameweeks(playerMentions, gameweekMentions, gameweeks),
    gameweeks: parseGameweeks(question),
    requestedGameweeks: parseRequestedGameweeks(question),
    playerIds: uniquePlayerIds(playerMentions),
    teamIds: parsers.teams.resolve(question),
    cohorts: parseCohorts(question),
    intents: parseIntents(question),
    terms: contentTerms(question),
    unsupportedStats: parseUnsupportedStats(question),
    unavailableCohorts: parseUnavailableCohorts(question),
  };
}
