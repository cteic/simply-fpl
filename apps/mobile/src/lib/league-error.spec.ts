import { describe, expect, it } from 'vitest';

import { classifyLeagueError, shouldRetryLeague } from './league-error';

const NOT_FOUND = new Error('FPL API error: 404 Not Found — /fpl/leagues/999/summary?page=1');
const SERVER_ERROR = new Error('FPL API error: 503 Service Unavailable — /fpl/leagues/1/summary');
const NETWORK_ERROR = new TypeError('Network request failed');

describe('classifyLeagueError', () => {
  it('reports a missing league when the API answers 404', () => {
    expect(classifyLeagueError(NOT_FOUND)).toBe('not-found');
  });

  it('reports the league as unavailable for a server error', () => {
    expect(classifyLeagueError(SERVER_ERROR)).toBe('unavailable');
  });

  it('reports the league as unavailable when the network fails', () => {
    expect(classifyLeagueError(NETWORK_ERROR)).toBe('unavailable');
  });

  it('reports the league as unavailable for a thrown non-Error value', () => {
    expect(classifyLeagueError('boom')).toBe('unavailable');
  });
});

describe('shouldRetryLeague', () => {
  it('does not retry a missing league', () => {
    expect(shouldRetryLeague(0, NOT_FOUND)).toBe(false);
  });

  it('retries a temporary failure twice, then stops', () => {
    expect(shouldRetryLeague(0, NETWORK_ERROR)).toBe(true);
    expect(shouldRetryLeague(1, SERVER_ERROR)).toBe(true);
    expect(shouldRetryLeague(2, SERVER_ERROR)).toBe(false);
  });
});
