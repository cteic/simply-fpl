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

/**
 * What to tell the model when the archive had nothing.
 *
 * Scoped to figures on purpose. Frank also answers questions that are advice
 * rather than lookup ("who should I captain?"), and those are answered from the
 * live weekly context, so a blanket refusal here would break them. What it must
 * never do is state a historical statistic it did not retrieve.
 */
export const NO_EVIDENCE_INSTRUCTION =
  'The season archive returned no facts for this question. Do not state any historical ' +
  'statistic, figure or record from memory. If the question asks for one, say plainly that ' +
  'you do not have the data to answer it and suggest what the user could ask instead. You ' +
  'may still give advice from the live context above, as advice rather than as data.';

/**
 * Say which season the facts are from, and that the archive stops there.
 *
 * Without this the model reads a gameweek number as the current season's. The
 * archive covers a finished season, so "how many points did he get in gameweek
 * 12" retrieves a real row for the wrong year, and the citation makes the wrong
 * answer look sourced. Naming the boundary is what turns that into "I have
 * 2025-26, not this season".
 */
function coverageInstruction(season: string): string {
  return (
    `Every fact above is from the ${season} season, which is the only season the archive ` +
    'covers. It does not hold the current season. If the question is about the current ' +
    'season or any other season, say so plainly and do not answer it from these facts; ' +
    'offer the ' +
    `${season} figure only as a clearly labelled comparison.`
  );
}

const EVIDENCE_INSTRUCTION =
  'Answer any question about past season data only from the numbered facts above. List the ' +
  'fact ids you used in the `citations` array, copied exactly. If the facts do not contain ' +
  'what was asked, say you do not have that data rather than estimating it. Never state a ' +
  'historical statistic that is not in the facts above.';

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
/**
 * Say which statistics the question asked for that the archive cannot supply.
 *
 * A points row is a legitimate citation for points, so an xG question that also
 * asks about points keeps its evidence. What it must not do is let that
 * citation imply the xG figure came from somewhere.
 */
function missingStatsInstruction(stats: readonly string[]): string {
  const listed = stats.join(', ');
  return (
    `The archive does not record ${listed}, so none of the facts above contain ` +
    'it. Say that figure is not available rather than estimating it or quoting one from ' +
    'memory, and answer only the parts of the question the facts do cover.'
  );
}

export function buildGroundingBlock(result: RetrievalResult, season: string): string {
  const missing = [...result.resolved.unsupportedStats, ...result.resolved.unavailableCohorts];
  if (result.chunks.length === 0) {
    return missing.length === 0
      ? NO_EVIDENCE_INSTRUCTION
      : `${NO_EVIDENCE_INSTRUCTION}\n\n${missingStatsInstruction(missing)}`;
  }
  const facts = result.chunks
    .map((scored, position) => `[${position + 1}] (${scored.chunk.id}) ${scored.chunk.text}`)
    .join('\n');
  const parts = [
    `Retrieved facts from the archived ${season} FPL season:`,
    facts,
    '',
    coverageInstruction(season),
  ];
  if (missing.length > 0) {
    parts.push('', missingStatsInstruction(missing));
  }
  parts.push('', EVIDENCE_INSTRUCTION);
  return parts.join('\n');
}
