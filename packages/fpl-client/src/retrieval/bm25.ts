import { contentTerms, tokenize } from './tokenize';
import type { RetrievalChunk } from './types';

/**
 * BM25 over the small chunks.
 *
 * This is the fallback for questions that resolve no key at all, so it only
 * ever scans the ~1,900 summary-level chunks. k1 and b are the usual defaults.
 */

const K1 = 1.2;
const B = 0.75;

interface Posting {
  chunkIndex: number;
  frequency: number;
}

export interface Bm25Hit {
  chunk: RetrievalChunk;
  score: number;
  matchedTerms: string[];
}

export class Bm25Index {
  private readonly chunks: readonly RetrievalChunk[];
  private readonly postings = new Map<string, Posting[]>();
  private readonly lengths: number[] = [];
  private readonly averageLength: number;

  constructor(chunks: readonly RetrievalChunk[]) {
    this.chunks = chunks;
    let totalLength = 0;
    chunks.forEach((chunk, chunkIndex) => {
      const terms = tokenize(chunk.text);
      this.lengths.push(terms.length);
      totalLength += terms.length;
      const counts = new Map<string, number>();
      for (const term of terms) {
        counts.set(term, (counts.get(term) ?? 0) + 1);
      }
      for (const [term, frequency] of counts) {
        const bucket = this.postings.get(term);
        if (bucket === undefined) this.postings.set(term, [{ chunkIndex, frequency }]);
        else bucket.push({ chunkIndex, frequency });
      }
    });
    this.averageLength = chunks.length === 0 ? 0 : totalLength / chunks.length;
  }

  get size(): number {
    return this.chunks.length;
  }

  /** The BM25 weight one term contributes to one chunk. */
  private weight(frequency: number, chunkIndex: number, idf: number): number {
    const length = this.lengths[chunkIndex] ?? 0;
    const average = this.averageLength === 0 ? 1 : this.averageLength;
    const denominator = frequency + K1 * (1 - B + (B * length) / average);
    return (idf * (frequency * (K1 + 1))) / denominator;
  }

  private scoreTerm(term: string, scores: Map<number, number>, matched: Map<number, Set<string>>) {
    const bucket = this.postings.get(term);
    if (bucket === undefined) return;
    const idf = Math.log(1 + (this.chunks.length - bucket.length + 0.5) / (bucket.length + 0.5));
    for (const posting of bucket) {
      const { chunkIndex } = posting;
      const score = (scores.get(chunkIndex) ?? 0) + this.weight(posting.frequency, chunkIndex, idf);
      scores.set(chunkIndex, score);
      const seen = matched.get(chunkIndex);
      if (seen === undefined) matched.set(chunkIndex, new Set([term]));
      else seen.add(term);
    }
  }

  search(question: string, limit: number): Bm25Hit[] {
    const terms = contentTerms(question);
    if (terms.length === 0 || this.chunks.length === 0) return [];

    const scores = new Map<number, number>();
    const matched = new Map<number, Set<string>>();
    for (const term of new Set(terms)) {
      this.scoreTerm(term, scores, matched);
    }

    const hits: Bm25Hit[] = [];
    for (const [chunkIndex, score] of scores) {
      const chunk = this.chunks[chunkIndex];
      if (chunk === undefined) continue;
      hits.push({ chunk, score, matchedTerms: [...(matched.get(chunkIndex) ?? [])].sort() });
    }
    // Ties break on chunk id so the same question always returns the same order.
    hits.sort((a, b) => b.score - a.score || a.chunk.id.localeCompare(b.chunk.id));
    return hits.slice(0, limit);
  }
}
