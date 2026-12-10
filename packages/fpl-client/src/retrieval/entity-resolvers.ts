import type { SeasonIndex } from './season-index';
import { isStopWord, normalizeText, tokenize } from './tokenize';
import type { IndexedPlayer } from './types';

/**
 * Resolving the players and clubs a question names.
 *
 * This is the step that turns "Haaland" into element 430. Nothing here is
 * semantic: a name is a key, and the only inexact path is a deliberate
 * trigram fallback for spellings the archive stores differently.
 */

/** At most this many players answer to one shared surname. */
const MAX_PLAYER_CANDIDATES = 4;
/** Minimum Dice coefficient for a fuzzy name match to count. */
const MIN_NAME_SIMILARITY = 0.65;
/** Shorter tokens than this are too ambiguous to fuzzy-match on. */
const MIN_FUZZY_TOKEN_LENGTH = 5;
/** Longest run of words tried as one name, so "de bruyne" beats "bruyne". */
const MAX_NAME_SPAN = 3;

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

interface NameEntry {
  playerId: number;
  seasonPoints: number;
}

/** A player the question names, with the token their name started at. */
export interface PlayerMention {
  playerIds: number[];
  tokenIndex: number;
}

/** Each player once, in the order the question first named them. */
export function uniquePlayerIds(mentions: readonly PlayerMention[]): number[] {
  return [...new Set(mentions.flatMap((mention) => mention.playerIds))];
}

interface PlayerNames {
  /** Every string this player answers to. */
  all: Set<string>;
  /** The subset that is a surname, which may legitimately be a lone word. */
  surnames: Set<string>;
}

/** Web name, full name, and the surname with and without middle names. */
function nameKeysFor(player: IndexedPlayer): PlayerNames {
  const all = new Set<string>([normalizeText(player.webName), normalizeText(player.fullName)]);
  const surnames = new Set<string>();
  const parts = normalizeText(player.fullName).split(' ');
  if (parts.length > 1) {
    const withMiddle = parts.slice(1).join(' ');
    const last = parts[parts.length - 1];
    for (const candidate of [withMiddle, last]) {
      if (candidate !== undefined && candidate.length > 2) {
        all.add(candidate);
        surnames.add(candidate);
      }
    }
  }
  all.delete('');
  return { all, surnames };
}

function byHighestScorer(a: NameEntry, b: NameEntry): number {
  return b.seasonPoints - a.seasonPoints;
}

export class PlayerNameResolver {
  private readonly byName = new Map<string, NameEntry[]>();
  private readonly surnames = new Set<string>();
  private readonly trigramToNames = new Map<string, Set<string>>();

  constructor(index: SeasonIndex) {
    for (const player of index.players()) {
      const entry: NameEntry = { playerId: player.id, seasonPoints: player.seasonPoints };
      const names = nameKeysFor(player);
      for (const surname of names.surnames) this.surnames.add(surname);
      for (const name of names.all) this.register(name, entry);
    }
  }

  private register(name: string, entry: NameEntry): void {
    const bucket = this.byName.get(name);
    if (bucket === undefined) this.byName.set(name, [entry]);
    else bucket.push(entry);
    for (const gram of trigrams(name)) {
      const existing = this.trigramToNames.get(gram);
      if (existing === undefined) this.trigramToNames.set(gram, new Set([name]));
      else existing.add(name);
    }
  }

  /** The player ids an exact name key maps to, best season first. */
  private idsFor(phrase: string, span: number): number[] | null {
    if (phrase.length < 3) return null;
    const bucket = this.byName.get(phrase);
    if (bucket === undefined) return null;
    // A single word that is both a stop word and not a surname is not a name.
    if (span === 1 && !this.surnames.has(phrase) && isStopWord(phrase)) return null;
    return [...bucket]
      .sort(byHighestScorer)
      .slice(0, MAX_PLAYER_CANDIDATES)
      .map((candidate) => candidate.playerId);
  }

  /** The longest name starting at `cursor`, or null when no name starts there. */
  private matchAt(
    tokens: readonly string[],
    cursor: number
  ): { length: number; ids: number[] } | null {
    const longest = Math.min(MAX_NAME_SPAN, tokens.length - cursor);
    for (let span = longest; span >= 1; span -= 1) {
      const ids = this.idsFor(tokens.slice(cursor, cursor + span).join(' '), span);
      if (ids !== null) return { length: span, ids };
    }
    return null;
  }

  /**
   * Resolve every player the question names.
   *
   * Scans the longest word spans first, and prefers the higher season scorer
   * when a surname is shared, since that is the player a question about the
   * season is almost always about.
   */
  /**
   * Every player the question names, with where each name was said.
   *
   * Positions matter because the pairing in "Salah in GW11 with Haaland in
   * GW12" lives in word order and nowhere else.
   */
  resolveMentions(question: string, skipTokens: ReadonlySet<string> = new Set()): PlayerMention[] {
    const tokens = tokenize(question);
    const mentions: PlayerMention[] = [];
    const unmatched: string[] = [];
    const claimed = new Set<number>();
    let cursor = 0;
    while (cursor < tokens.length) {
      const match = this.matchAt(tokens, cursor);
      if (match === null) {
        const token = tokens[cursor];
        if (token !== undefined) unmatched.push(token);
        cursor += 1;
        continue;
      }
      // A repeated name keeps its own position: "Haaland in GW11 with Salah in
      // GW12 and Haaland in GW13" names Haaland twice, with a week each time.
      for (const id of match.ids) claimed.add(id);
      mentions.push({ playerIds: match.ids, tokenIndex: cursor });
      cursor += match.length;
    }

    this.addFuzzyMention({ tokens, unmatched, skipTokens, claimed }, mentions);
    return mentions.sort((a, b) => a.tokenIndex - b.tokenIndex);
  }

  resolve(question: string, skipTokens: ReadonlySet<string> = new Set()): number[] {
    return uniquePlayerIds(this.resolveMentions(question, skipTokens));
  }

  /** Every indexed name sharing a trigram with this token. */
  private trigramCandidates(token: string): Set<string> {
    const candidates = new Set<string>();
    for (const gram of trigrams(token)) {
      for (const name of this.trigramToNames.get(gram) ?? []) candidates.add(name);
    }
    return candidates;
  }

  private isFuzzyCandidate(token: string, skipTokens: ReadonlySet<string>): boolean {
    if (token.length < MIN_FUZZY_TOKEN_LENGTH) return false;
    if (isStopWord(token)) return false;
    // A club's own name is never a fuzzy hit on a player's surname.
    return !skipTokens.has(token);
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
  /**
   * Last resort for a name the archive spells differently.
   *
   * "Haaland" and "Haland" are both current transliterations and neither is a
   * typo, so an exact-key lookup misses a question a user would expect to
   * work. The same path absorbs ordinary misspellings. It returns at most one
   * player, so a bad guess cannot flood the result set, and it reports the
   * word it matched so the mention can be positioned.
   */
  /** The closest indexed name to any one of these words, above the threshold. */
  private closestName(
    tokens: readonly string[],
    skipTokens: ReadonlySet<string>
  ): { name: string; token: string } | null {
    let best: { name: string; token: string; score: number } | null = null;
    for (const token of tokens) {
      if (!this.isFuzzyCandidate(token, skipTokens)) continue;
      for (const name of this.trigramCandidates(token)) {
        const score = nameSimilarity(token, name);
        if (best !== null && score <= best.score) continue;
        best = { name, token, score };
      }
    }
    if (best === null || best.score < MIN_NAME_SIMILARITY) return null;
    return { name: best.name, token: best.token };
  }

  private resolveFuzzy(
    tokens: readonly string[],
    skipTokens: ReadonlySet<string>
  ): { playerId: number; token: string } | null {
    const closest = this.closestName(tokens, skipTokens);
    if (closest === null) return null;
    const bucket = this.byName.get(closest.name) ?? [];
    const playerId = [...bucket].sort(byHighestScorer)[0]?.playerId;
    return playerId === undefined ? null : { playerId, token: closest.token };
  }

  /**
   * Add the one fuzzy match, if any, for words no name claimed.
   *
   * Runs even when another player matched exactly: "Compare Salah and Haland
   * in GW12" resolves Salah by key and would otherwise drop Haaland entirely,
   * and BM25 cannot recover him because it never indexes player-gameweek rows.
   */
  private addFuzzyMention(
    context: {
      tokens: readonly string[];
      unmatched: readonly string[];
      skipTokens: ReadonlySet<string>;
      claimed: ReadonlySet<number>;
    },
    into: PlayerMention[]
  ): void {
    const fuzzy = this.resolveFuzzy(context.unmatched, context.skipTokens);
    if (fuzzy === null || context.claimed.has(fuzzy.playerId)) return;
    const tokenIndex = context.tokens.indexOf(fuzzy.token);
    into.push({
      playerIds: [fuzzy.playerId],
      tokenIndex: tokenIndex < 0 ? context.tokens.length : tokenIndex,
    });
  }
}

export class TeamNameResolver {
  private readonly byName = new Map<string, number>();
  private readonly words = new Set<string>();

  constructor(index: SeasonIndex) {
    for (const team of index.raw.teams) {
      this.register(normalizeText(team.name), team.id);
      this.register(normalizeText(team.shortName), team.id);
    }
  }

  private register(name: string, teamId: number): void {
    this.byName.set(name, teamId);
    for (const word of name.split(' ')) {
      if (word.length > 0) this.words.add(word);
    }
  }

  /** Every word that appears in a club name, for excluding from fuzzy player matching. */
  get nameWords(): ReadonlySet<string> {
    return this.words;
  }

  resolve(question: string): number[] {
    const tokens = tokenize(question);
    const found: number[] = [];
    for (let span = MAX_NAME_SPAN; span >= 1; span -= 1) {
      for (let start = 0; start + span <= tokens.length; start += 1) {
        const teamId = this.byName.get(tokens.slice(start, start + span).join(' '));
        if (teamId !== undefined && !found.includes(teamId)) found.push(teamId);
      }
    }
    return found;
  }
}
