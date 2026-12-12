/**
 * The FPL client throws `FPL API error: <status> <text> — <path>` for a non-2xx
 * response, and fetch itself throws for a network failure. A 404 means the
 * league does not exist, so retrying cannot help. Anything else may be
 * temporary, so the screen offers a retry.
 */
export type LeagueErrorKind = 'not-found' | 'unavailable';

const STATUS_PATTERN = /FPL API error: (\d{3})/;

export function classifyLeagueError(error: unknown): LeagueErrorKind {
  if (!(error instanceof Error)) return 'unavailable';
  const status = STATUS_PATTERN.exec(error.message)?.[1];
  return status === '404' ? 'not-found' : 'unavailable';
}

const MAX_LEAGUE_RETRIES = 2;

export function shouldRetryLeague(failureCount: number, error: unknown): boolean {
  return classifyLeagueError(error) === 'unavailable' && failureCount < MAX_LEAGUE_RETRIES;
}
