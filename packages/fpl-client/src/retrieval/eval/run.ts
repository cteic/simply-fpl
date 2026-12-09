import type { SeasonRetriever } from '../search';
import type { RetrievalResult } from '../types';
import type { EvalCase } from './cases';

/**
 * Scores the retriever against cases whose answers are known.
 *
 * Deterministic and model-free: it asks whether the chunk holding the answer
 * came back and at what rank. Whether the model then reads that chunk correctly
 * is a separate question, measured by the live mode in the eval spec.
 */

interface CaseOutcome {
  question: string;
  category: EvalCase['category'];
  answerable: boolean;
  goldChunkId: string | null;
  /** 1-based position of the gold chunk, or 0 when it was not returned. */
  goldRank: number;
  /** True when the retrieved set carries the expected figure as text. */
  factPresent: boolean;
  confidence: RetrievalResult['confidence'];
  returned: number;
  topChunkId: string | null;
  /** For unanswerable cases: did retrieval correctly come back empty? */
  declined: boolean;
}

interface CategoryMetrics {
  category: string;
  cases: number;
  recallAt1: number;
  recallAt3: number;
  recallAtK: number;
  factPresent: number;
}

export interface EvalReport {
  cases: number;
  answerable: number;
  unanswerable: number;
  limit: number;
  /** Gold chunk ranked first. */
  recallAt1: number;
  recallAt3: number;
  /** Gold chunk anywhere in the returned set. */
  recallAtK: number;
  meanReciprocalRank: number;
  /** Expected figure present somewhere in the retrieved text. */
  factPresenceRate: number;
  /** Unanswerable questions that correctly retrieved nothing. */
  declineRate: number;
  /** Answerable questions wrongly reported as having no evidence. */
  falseDeclines: number;
  byCategory: readonly CategoryMetrics[];
  outcomes: readonly CaseOutcome[];
}

function rate(hits: number, total: number): number {
  return total === 0 ? 0 : Number((hits / total).toFixed(4));
}

function evaluateCase(retriever: SeasonRetriever, testCase: EvalCase, limit: number): CaseOutcome {
  const result = retriever.searchSync(testCase.question, limit);
  const ids = result.chunks.map((scored) => scored.chunk.id);
  const goldRank = testCase.goldChunkId === null ? 0 : ids.indexOf(testCase.goldChunkId) + 1;
  const isFactPresent =
    testCase.expectedFact === null
      ? false
      : result.chunks.some((scored) => scored.chunk.text.includes(testCase.expectedFact ?? ''));

  return {
    question: testCase.question,
    category: testCase.category,
    answerable: testCase.answerable,
    goldChunkId: testCase.goldChunkId,
    goldRank,
    factPresent: isFactPresent,
    confidence: result.confidence,
    returned: result.chunks.length,
    topChunkId: ids[0] ?? null,
    declined: result.chunks.length === 0,
  };
}

function categoryMetrics(answerable: readonly CaseOutcome[]): CategoryMetrics[] {
  const categories = [...new Set(answerable.map((outcome) => outcome.category))].sort();
  return categories.map((category) => {
    const rows = answerable.filter((outcome) => outcome.category === category);
    return {
      category,
      cases: rows.length,
      recallAt1: rate(rows.filter((row) => row.goldRank === 1).length, rows.length),
      recallAt3: rate(
        rows.filter((row) => row.goldRank >= 1 && row.goldRank <= 3).length,
        rows.length
      ),
      recallAtK: rate(rows.filter((row) => row.goldRank >= 1).length, rows.length),
      factPresent: rate(rows.filter((row) => row.factPresent).length, rows.length),
    };
  });
}

export function runEval(
  retriever: SeasonRetriever,
  cases: readonly EvalCase[],
  limit: number
): EvalReport {
  const outcomes = cases.map((testCase) => evaluateCase(retriever, testCase, limit));
  const answerable = outcomes.filter((outcome) => outcome.answerable);
  const unanswerable = outcomes.filter((outcome) => !outcome.answerable);

  const at1 = answerable.filter((outcome) => outcome.goldRank === 1).length;
  const at3 = answerable.filter((outcome) => outcome.goldRank >= 1 && outcome.goldRank <= 3).length;
  const atK = answerable.filter((outcome) => outcome.goldRank >= 1).length;
  const reciprocal = answerable.reduce(
    (sum, outcome) => sum + (outcome.goldRank === 0 ? 0 : 1 / outcome.goldRank),
    0
  );

  return {
    cases: outcomes.length,
    answerable: answerable.length,
    unanswerable: unanswerable.length,
    limit,
    recallAt1: rate(at1, answerable.length),
    recallAt3: rate(at3, answerable.length),
    recallAtK: rate(atK, answerable.length),
    meanReciprocalRank:
      answerable.length === 0 ? 0 : Number((reciprocal / answerable.length).toFixed(4)),
    factPresenceRate: rate(
      answerable.filter((outcome) => outcome.factPresent).length,
      answerable.length
    ),
    declineRate: rate(
      unanswerable.filter((outcome) => outcome.declined).length,
      unanswerable.length
    ),
    falseDeclines: answerable.filter((outcome) => outcome.declined).length,
    byCategory: categoryMetrics(answerable),
    outcomes,
  };
}

/** Markdown table of the report, for pasting into a PR body. */
export function formatEvalReport(report: EvalReport): string {
  const lines: string[] = [];
  lines.push(
    `Cases: ${report.cases} (${report.answerable} answerable, ${report.unanswerable} unanswerable), top-k = ${report.limit}`
  );
  lines.push('');
  lines.push('| Metric | Value |');
  lines.push('| --- | --- |');
  lines.push(`| Recall@1 | ${(report.recallAt1 * 100).toFixed(1)}% |`);
  lines.push(`| Recall@3 | ${(report.recallAt3 * 100).toFixed(1)}% |`);
  lines.push(`| Recall@${report.limit} | ${(report.recallAtK * 100).toFixed(1)}% |`);
  lines.push(`| MRR | ${report.meanReciprocalRank.toFixed(3)} |`);
  lines.push(`| Expected figure retrieved | ${(report.factPresenceRate * 100).toFixed(1)}% |`);
  lines.push(`| Correct decline (unanswerable) | ${(report.declineRate * 100).toFixed(1)}% |`);
  lines.push(`| False declines (answerable) | ${report.falseDeclines} |`);
  lines.push('');
  lines.push('| Category | Cases | R@1 | R@3 | R@k | Figure retrieved |');
  lines.push('| --- | --- | --- | --- | --- | --- |');
  for (const row of report.byCategory) {
    lines.push(
      `| ${row.category} | ${row.cases} | ${(row.recallAt1 * 100).toFixed(0)}% | ` +
        `${(row.recallAt3 * 100).toFixed(0)}% | ${(row.recallAtK * 100).toFixed(0)}% | ` +
        `${(row.factPresent * 100).toFixed(0)}% |`
    );
  }
  const failures = report.outcomes.filter(
    (outcome) =>
      (outcome.answerable && outcome.goldRank !== 1) || (!outcome.answerable && !outcome.declined)
  );
  if (failures.length > 0) {
    lines.push('');
    lines.push('Cases that did not rank the gold chunk first:');
    lines.push('');
    lines.push('| Question | Expected | Got | Rank |');
    lines.push('| --- | --- | --- | --- |');
    for (const failure of failures) {
      lines.push(
        `| ${failure.question} | ${failure.goldChunkId ?? '(nothing)'} | ` +
          `${failure.topChunkId ?? '(nothing)'} | ${failure.goldRank === 0 ? 'missed' : failure.goldRank} |`
      );
    }
  }
  return lines.join('\n');
}
