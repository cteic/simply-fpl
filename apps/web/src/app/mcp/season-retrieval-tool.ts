import type { FetchJson } from './live-rank-tool';
import type { McpTool, ToolDefinition, ToolResult } from './protocol';

/**
 * Season-archive retrieval, exposed over MCP.
 *
 * Same endpoint Frank reads, so an external agent gets the same facts and the
 * same citation ids rather than a second, drifting copy of the retrieval rules.
 */

const MIN_QUESTION_LENGTH = 2;
const MAX_QUESTION_LENGTH = 500;
const DEFAULT_MAX_FACTS = 8;
export const MAX_MAX_FACTS = 20;

export const SEASON_RETRIEVAL_TOOL_DEFINITION: ToolDefinition = {
  name: 'search_season_data',
  title: 'Search archived FPL season data',
  description:
    'Retrieve facts from the archived 2025-26 Fantasy Premier League season: the points and ' +
    'stats a named player recorded in a named gameweek, the highest-scoring player of a ' +
    'gameweek, the average and highest manager score of a gameweek, the result of a club ' +
    'fixture, a season total, ownership and price for a player, and the score distribution of ' +
    'manager cohorts such as the top 10k. Each fact carries an id to cite. Returns no facts ' +
    'when the archive cannot answer, which means the figure is not available rather than zero.',
  inputSchema: {
    type: 'object',
    properties: {
      question: {
        type: 'string',
        description:
          'A natural-language question about the archived season, e.g. "How many points did Haaland score in gameweek 12?"',
        minLength: MIN_QUESTION_LENGTH,
        maxLength: MAX_QUESTION_LENGTH,
      },
      maxFacts: {
        type: 'integer',
        description: `Maximum facts to return (default ${DEFAULT_MAX_FACTS}, capped at ${MAX_MAX_FACTS}).`,
        minimum: 1,
        maximum: MAX_MAX_FACTS,
      },
    },
    required: ['question'],
    additionalProperties: false,
  },
};

function parseQuestionArgument(args: Record<string, unknown>): string | null {
  const raw = args['question'];
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (trimmed.length < MIN_QUESTION_LENGTH) return null;
  return trimmed.slice(0, MAX_QUESTION_LENGTH);
}

function parseMaxFactsArgument(args: Record<string, unknown>): number {
  const raw = args['maxFacts'];
  const value = typeof raw === 'string' ? Number(raw) : raw;
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 1) {
    return DEFAULT_MAX_FACTS;
  }
  return Math.min(value, MAX_MAX_FACTS);
}

interface UpstreamFact {
  id: string;
  text: string;
  gameweek: number | null;
  playerName: string | null;
  kind: string;
}

interface UpstreamPayload {
  season: string;
  confidence: string;
  citations: UpstreamFact[];
}

function isUpstreamPayload(value: unknown): value is UpstreamPayload {
  if (typeof value !== 'object' || value === null) return false;
  if (typeof Reflect.get(value, 'season') !== 'string') return false;
  if (typeof Reflect.get(value, 'confidence') !== 'string') return false;
  const citations: unknown = Reflect.get(value, 'citations');
  if (!Array.isArray(citations)) return false;
  return citations.every(
    (fact: unknown) =>
      typeof fact === 'object' &&
      fact !== null &&
      typeof Reflect.get(fact, 'id') === 'string' &&
      typeof Reflect.get(fact, 'text') === 'string'
  );
}

/** Older worker builds omit the field, which reads as nothing unavailable. */
function readUnavailable(value: unknown): string[] {
  if (typeof value !== 'object' || value === null) return [];
  const raw: unknown = Reflect.get(value, 'unavailable');
  if (!Array.isArray(raw)) return [];
  return raw.filter((item: unknown): item is string => typeof item === 'string');
}

interface SeasonRetrievalPayload {
  season: string;
  question: string;
  confidence: string;
  factCount: number;
  facts: { id: string; text: string; gameweek: number | null; kind: string }[];
  /** Figures the question asked for that the archive does not record. */
  unavailable: string[];
  /** Says in words what an empty result means, so an agent does not read it as zero. */
  note: string;
  source: string;
}

const NO_FACTS_NOTE =
  'The archive holds no facts for this question. Do not state a figure: say the data is not available.';
function factsNote(season: string): string {
  return (
    `Every fact here is from the ${season} season, the only season this archive covers. The ` +
    'retrieval does not read a season out of the question, so a question about any other ' +
    `season, the current one included, still returns ${season} facts. If the question was ` +
    `not about ${season}, say the data is not available rather than answering from these ` +
    `facts. For a question about ${season}, answer only from them and cite the ids you use. ` +
    'Any figure not present here is not available.'
  );
}

function unavailableNote(unavailable: readonly string[]): string {
  return (
    ` The archive does not record ${unavailable.join(', ')}, so none of these facts contain ` +
    'it. Say that figure is not available rather than estimating it.'
  );
}

export interface SeasonRetrievalToolOptions {
  apiBaseUrl: string;
  fetchJson: FetchJson;
}

async function searchSeasonData(
  question: string,
  maxFacts: number,
  { apiBaseUrl, fetchJson }: SeasonRetrievalToolOptions
): Promise<SeasonRetrievalPayload> {
  const url = `${apiBaseUrl}/retrieval/search?q=${encodeURIComponent(question)}&limit=${maxFacts}`;
  const body = await fetchJson(url);
  if (!isUpstreamPayload(body)) {
    throw new Error('Season retrieval is unavailable');
  }
  const unavailable = readUnavailable(body);
  const baseNote = body.citations.length === 0 ? NO_FACTS_NOTE : factsNote(body.season);
  return {
    season: body.season,
    question,
    confidence: body.confidence,
    factCount: body.citations.length,
    facts: body.citations.map((fact) => ({
      id: fact.id,
      text: fact.text,
      gameweek: fact.gameweek,
      kind: fact.kind,
    })),
    unavailable,
    note: unavailable.length === 0 ? baseNote : `${baseNote}${unavailableNote(unavailable)}`,
    source: 'https://simplyfpl.com',
  };
}

export function createSeasonRetrievalTool(options: SeasonRetrievalToolOptions): McpTool {
  return {
    definition: SEASON_RETRIEVAL_TOOL_DEFINITION,
    async execute(args: Record<string, unknown>): Promise<ToolResult> {
      const question = parseQuestionArgument(args);
      if (question === null) {
        return {
          content: [
            {
              type: 'text',
              text: `question must be a string of at least ${MIN_QUESTION_LENGTH} characters.`,
            },
          ],
          isError: true,
        };
      }
      try {
        const payload = await searchSeasonData(question, parseMaxFactsArgument(args), options);
        return { content: [{ type: 'text', text: JSON.stringify(payload, null, 2) }] };
      } catch (error) {
        const detail = error instanceof Error ? error.message : 'Unknown error';
        return { content: [{ type: 'text', text: detail }], isError: true };
      }
    },
  };
}
