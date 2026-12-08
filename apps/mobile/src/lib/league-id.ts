/**
 * Reads the league ID from a route param. Only a plain positive integer is a
 * league ID: `parseInt` alone would accept `12abc` as league 12 and open the
 * wrong board.
 */
const LEAGUE_ID_PATTERN = /^[1-9]\d{0,9}$/;

export function parseLeagueId(raw: string | string[] | undefined): number | null {
  const value = Array.isArray(raw) ? raw[0] : raw;
  if (typeof value !== 'string' || !LEAGUE_ID_PATTERN.test(value)) return null;
  return Number(value);
}
