import type { RetrievalResult, ScoredChunk } from './types';

/**
 * Shapes retrieved chunks into prompt text and into the citations a user sees.
 *
 * Every fact handed to the model carries its chunk id, and the model is told to
 * answer only from those facts. A wrong FPL figure stated confidently is worse
 * than no answer, so when retrieval finds nothing the instruction becomes a
 * refusal rather than an invitation to fall back on the model's own memory.
 */

export interface Citation {
  id: string;
  text: string;
  gameweek: number | null;
  playerName: string | null;
  kind: string;
}

export const NO_EVIDENCE_INSTRUCTION =
  'No facts were retrieved from the season archive for this question. Say plainly that you ' +
  'do not have the data to answer it and suggest what the user could ask instead. Do not ' +
  'state any statistic, name any figure, or guess.';

export const EVIDENCE_INSTRUCTION =
  'Answer only from the numbered facts above, which come from the archived season data. ' +
  'Cite the fact ids you used in the `citations` array. If the facts do not contain what was ' +
  'asked, say you do not have that data rather than estimating it. Never state a statistic ' +
  'that is not in the facts above.';

export function toCitations(chunks: readonly ScoredChunk[]): Citation[] {
  return chunks.map((scored) => ({
    id: scored.chunk.id,
    text: scored.chunk.text,
    gameweek: scored.chunk.metadata.gameweek,
    playerName: scored.chunk.metadata.playerName,
    kind: scored.chunk.metadata.kind,
  }));
}

/**
 * The retrieved-facts block for the system prompt.
 *
 * Returns the refusal instruction when nothing was retrieved, so the caller
 * never has to decide what an empty result means.
 */
export function buildGroundingBlock(result: RetrievalResult): string {
  if (result.chunks.length === 0) {
    return NO_EVIDENCE_INSTRUCTION;
  }
  const facts = result.chunks
    .map((scored, position) => `[${position + 1}] (${scored.chunk.id}) ${scored.chunk.text}`)
    .join('\n');
  return `Retrieved facts from the archived FPL season data:\n${facts}\n\n${EVIDENCE_INSTRUCTION}`;
}

export function hasEvidence(result: RetrievalResult): boolean {
  return result.chunks.length > 0;
}
