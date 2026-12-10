import { describe, expect, it } from 'vitest';

import { PlayerNameResolver } from '../entity-resolvers';
import { SeasonIndex } from '../season-index';
import { getSeasonRetriever, SEASON_RETRIEVAL_INDEX } from '../season-retriever-singleton';
import { EVAL_CASES } from './cases';
import { buildGeneratedCases } from './generated-cases';
import { formatEvalReport, runEval } from './run';

/**
 * The retrieval eval.
 *
 * Model-free, so it runs in CI for nothing and cannot flake on a model's mood.
 * Two sets, reported separately:
 *
 *  - the hand-written set, which was used while tuning the retriever and so
 *    measures it against the questions it was shaped around;
 *  - a seeded set sampled from the archive, hundreds of cases across players,
 *    gameweeks, clubs and cohorts that were never looked at while building
 *    this. That is the number to believe.
 *
 * Run it on its own and read the tables:
 *   pnpm eval:retrieval
 */

const TOP_K = 8;

// Floors, not targets. Measured values are in the tables this prints.
const MIN_RECALL_AT_1 = 0.9;
const MIN_RECALL_AT_K = 0.95;
const MIN_FACT_PRESENCE = 0.95;

// The held-out set is sampled rather than curated, so it sits a little lower.
const MIN_HELD_OUT_RECALL_AT_1 = 0.85;
const MIN_HELD_OUT_RECALL_AT_K = 0.9;

describe('retrieval eval over the 2025-26 season archive', () => {
  const retriever = getSeasonRetriever();
  const report = runEval(retriever, EVAL_CASES, TOP_K);

  const heldOutCases = buildGeneratedCases(new SeasonIndex(SEASON_RETRIEVAL_INDEX));
  const heldOut = runEval(retriever, heldOutCases, TOP_K);

  it('prints both measured reports', () => {
    // The point of the eval: the numbers, failures included.
    console.warn(`\n=== Hand-written set (used while tuning) ===\n${formatEvalReport(report)}\n`);
    console.warn(`\n=== Held-out sampled set ===\n${formatEvalReport(heldOut)}\n`);
    expect(report.cases).toBe(EVAL_CASES.length);
    expect(heldOut.cases).toBeGreaterThan(400);
  });

  it('ranks the chunk holding the answer first for most questions', () => {
    expect(report.recallAt1).toBeGreaterThanOrEqual(MIN_RECALL_AT_1);
  });

  it('returns the chunk holding the answer within the top k', () => {
    expect(report.recallAtK).toBeGreaterThanOrEqual(MIN_RECALL_AT_K);
  });

  it('retrieves the expected figure as text the model can quote', () => {
    expect(report.factPresenceRate).toBeGreaterThanOrEqual(MIN_FACT_PRESENCE);
  });

  it('retrieves nothing for questions the archive cannot answer', () => {
    expect(report.declineRate).toBe(1);
  });

  it('never reports no evidence for a question the archive can answer', () => {
    expect(report.falseDeclines).toBe(0);
    expect(heldOut.falseDeclines).toBe(0);
  });

  it('samples no question whose name resolves to more than one player', () => {
    // The sampler used to check display names only, so "Diarra" looked unique
    // while the resolver registers it for two players. Those questions do not
    // identify a player, so scoring one of them as gold penalised correct
    // retrieval. Fails if the ambiguity check goes back to comparing names.
    const resolver = new PlayerNameResolver(new SeasonIndex(SEASON_RETRIEVAL_INDEX));
    const ambiguous = heldOutCases
      .filter((testCase) => testCase.category === 'player-gameweek')
      .map((testCase) => {
        const name = /(?:did|was|'s|^)?\s*([A-Z][^,?]*?)(?:'s)?\s+(?:gameweek|GW|score|total)/.exec(
          testCase.question
        );
        return { question: testCase.question, name: name?.[1]?.trim() ?? '' };
      })
      .filter((entry) => entry.name.length > 0 && resolver.resolve(entry.name).length > 1);
    expect(ambiguous).toEqual([]);
  });

  it('holds up on questions it was not tuned against', () => {
    expect(heldOut.recallAt1).toBeGreaterThanOrEqual(MIN_HELD_OUT_RECALL_AT_1);
    expect(heldOut.recallAtK).toBeGreaterThanOrEqual(MIN_HELD_OUT_RECALL_AT_K);
  });
});
