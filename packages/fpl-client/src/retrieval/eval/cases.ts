/**
 * Retrieval eval set for the 2025-26 archive.
 *
 * Every expected figure below was read out of
 * `apps/web/public/replay/2025-26` and `var/cohorts`, not estimated. The gold
 * chunk id is the one chunk that contains the answer, so recall is a plain
 * yes/no rather than a judgement call.
 *
 * `answerable: false` cases carry no gold chunk: the correct behaviour is for
 * retrieval to return nothing so the caller declines.
 */

export interface EvalCase {
  question: string;
  /** The chunk that holds the answer, or null when the archive cannot answer. */
  goldChunkId: string | null;
  /** A substring the gold chunk's text must contain, proving the figure is there. */
  expectedFact: string | null;
  answerable: boolean;
  /** Grouping for the per-category breakdown in the report. */
  category:
    | 'player-gameweek'
    | 'gameweek-top-scorer'
    | 'gameweek-average'
    | 'cohort-average'
    | 'player-season'
    | 'fixture-result'
    | 'phrasing-variant'
    | 'unanswerable';
}

export const EVAL_CASES: readonly EvalCase[] = [
  // Player in a named gameweek. The archive's exact key.
  {
    question: 'How many points did Haaland score in gameweek 12?',
    goldChunkId: 'player-gameweek:430:12',
    expectedFact: 'scored 2 points in gameweek 12',
    answerable: true,
    category: 'player-gameweek',
  },
  {
    question: 'What did Haaland get in GW1?',
    goldChunkId: 'player-gameweek:430:1',
    expectedFact: 'scored 13 points in gameweek 1',
    answerable: true,
    category: 'player-gameweek',
  },
  {
    question: 'Erling Haaland gameweek 24 points',
    goldChunkId: 'player-gameweek:430:24',
    expectedFact: 'scored 5 points in gameweek 24',
    answerable: true,
    category: 'player-gameweek',
  },
  {
    question: 'How did Mohamed Salah do in gameweek 5?',
    goldChunkId: 'player-gameweek:381:5',
    expectedFact: 'scored 5 points in gameweek 5',
    answerable: true,
    category: 'player-gameweek',
  },
  {
    question: "What was Cole Palmer's return in GW20?",
    goldChunkId: 'player-gameweek:235:20',
    expectedFact: 'scored 2 points in gameweek 20',
    answerable: true,
    category: 'player-gameweek',
  },
  {
    question: 'Did Ollie Watkins return anything in gameweek 30?',
    goldChunkId: 'player-gameweek:64:30',
    expectedFact: 'scored 0 points in gameweek 30',
    answerable: true,
    category: 'player-gameweek',
  },

  // Aggregates. No single performance row holds these.
  {
    question: 'Who was the top scorer in gameweek 12?',
    goldChunkId: 'gameweek-top-scorers:12',
    expectedFact: 'Eze',
    answerable: true,
    category: 'gameweek-top-scorer',
  },
  {
    question: 'Which player scored the most points in GW1?',
    goldChunkId: 'gameweek-top-scorers:1',
    expectedFact: 'Ballard',
    answerable: true,
    category: 'gameweek-top-scorer',
  },
  {
    question: 'Highest scoring player in gameweek 38?',
    goldChunkId: 'gameweek-top-scorers:38',
    expectedFact: 'Dorgu',
    answerable: true,
    category: 'gameweek-top-scorer',
  },
  {
    question: 'What was the best haul in gameweek 24?',
    goldChunkId: 'gameweek-top-scorers:24',
    expectedFact: 'Madueke',
    answerable: true,
    category: 'gameweek-top-scorer',
  },

  // Gameweek-level manager figures.
  {
    question: 'What was the average manager score in gameweek 12?',
    goldChunkId: 'gameweek-summary:12',
    expectedFact: 'average manager score was 39 points',
    answerable: true,
    category: 'gameweek-average',
  },
  {
    question: 'What was the average score in gameweek 1?',
    goldChunkId: 'gameweek-summary:1',
    expectedFact: 'average manager score was 54 points',
    answerable: true,
    category: 'gameweek-average',
  },
  {
    question: 'What was the highest score by any manager in GW12?',
    goldChunkId: 'gameweek-summary:12',
    expectedFact: 'highest score by any manager was 134 points',
    answerable: true,
    category: 'gameweek-average',
  },

  // Cohort aggregates.
  {
    question: 'What did the top 10k average in gameweek 12?',
    goldChunkId: 'cohort-gameweek:top_10k:12',
    expectedFact: 'averaged 50.7 points',
    answerable: true,
    category: 'cohort-average',
  },
  {
    question: 'What was the top 1k cohort average score in gameweek 12?',
    goldChunkId: 'cohort-gameweek:top_1k:12',
    expectedFact: 'averaged 51.1 points',
    answerable: true,
    category: 'cohort-average',
  },
  {
    question: 'What was the overall average for all managers in gameweek 12?',
    goldChunkId: 'cohort-gameweek:overall:12',
    expectedFact: 'averaged 39.9 points',
    answerable: true,
    category: 'cohort-average',
  },
  {
    question: 'How did the legendary cohort score in gameweek 24?',
    goldChunkId: 'cohort-gameweek:legendary:24',
    expectedFact: 'legendary',
    answerable: true,
    category: 'cohort-average',
  },

  // Season totals, ownership and price.
  {
    question: 'How many points did Haaland score all season?',
    goldChunkId: 'player-season:430',
    expectedFact: 'totalled 239 points',
    answerable: true,
    category: 'player-season',
  },
  {
    question: "What was Bukayo Saka's season total?",
    goldChunkId: 'player-season:16',
    expectedFact: 'totalled 157 points',
    answerable: true,
    category: 'player-season',
  },
  {
    question: 'What percentage of managers owned Haaland?',
    goldChunkId: 'player-season:430',
    expectedFact: 'owned by 62.5%',
    answerable: true,
    category: 'player-season',
  },
  {
    question: 'How much did Palmer cost?',
    goldChunkId: 'player-season:235',
    expectedFact: 'Price £10.3m',
    answerable: true,
    category: 'player-season',
  },
  {
    question: 'Who finished the season as the highest scoring Man City player?',
    goldChunkId: 'team-season:13',
    expectedFact: 'Haaland',
    answerable: true,
    category: 'player-season',
  },

  // Fixture results.
  {
    question: 'What was the result of Arsenal against Spurs in gameweek 12?',
    goldChunkId: 'fixture:111',
    expectedFact: 'Arsenal 4-1 Spurs',
    answerable: true,
    category: 'fixture-result',
  },
  {
    question: 'Did Liverpool win their match in gameweek 12?',
    goldChunkId: 'fixture:117',
    expectedFact: "Liverpool 0-3 Nott'm Forest",
    answerable: true,
    category: 'fixture-result',
  },
  {
    question: 'What was the Newcastle result in gameweek 12?',
    goldChunkId: 'fixture:119',
    expectedFact: 'Newcastle 2-1 Man City',
    answerable: true,
    category: 'fixture-result',
  },

  // Phrasing robustness on a question whose answer is already known above.
  {
    question: 'haaland gw12 points',
    goldChunkId: 'player-gameweek:430:12',
    expectedFact: 'scored 2 points in gameweek 12',
    answerable: true,
    category: 'phrasing-variant',
  },
  {
    question: 'points for haaland in week 12',
    goldChunkId: 'player-gameweek:430:12',
    expectedFact: 'scored 2 points in gameweek 12',
    answerable: true,
    category: 'phrasing-variant',
  },
  {
    question: 'How did Haaland get on in matchweek 12?',
    goldChunkId: 'player-gameweek:430:12',
    expectedFact: 'scored 2 points in gameweek 12',
    answerable: true,
    category: 'phrasing-variant',
  },
  {
    question: "Tell me Erling Håland's GW12 score",
    goldChunkId: 'player-gameweek:430:12',
    expectedFact: 'scored 2 points in gameweek 12',
    answerable: true,
    category: 'phrasing-variant',
  },
  {
    question: 'M.Salah gameweek 5 haul',
    goldChunkId: 'player-gameweek:381:5',
    expectedFact: 'scored 5 points in gameweek 5',
    answerable: true,
    category: 'phrasing-variant',
  },

  // Nothing in the archive answers these. Retrieval must come back empty.
  {
    question: 'How many points did Haaland score in gameweek 45?',
    goldChunkId: null,
    expectedFact: null,
    answerable: false,
    category: 'unanswerable',
  },
  {
    question: 'What will the average score be in gameweek 42?',
    goldChunkId: null,
    expectedFact: null,
    answerable: false,
    category: 'unanswerable',
  },
  {
    question: 'Who will win the Ballon d Or in 2031?',
    goldChunkId: null,
    expectedFact: null,
    answerable: false,
    category: 'unanswerable',
  },
  {
    question: 'What is the capital of Mongolia?',
    goldChunkId: null,
    expectedFact: null,
    answerable: false,
    category: 'unanswerable',
  },
];
