/**
 * Text normalisation shared by the slot parser, the name resolvers and BM25.
 *
 * One tokenizer for all three on purpose: a name indexed one way and looked up
 * another never matches.
 */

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

export function isStopWord(token: string): boolean {
  return STOP_WORDS.has(token);
}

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
  return tokenize(value).filter((token) => token.length > 1 && !isStopWord(token));
}
