import { createLiveRankTool, createTimeoutFetchJson, UPSTREAM_TIMEOUT_MS } from './live-rank-tool';
import type { McpTool } from './protocol';
import { createSeasonRetrievalTool } from './season-retrieval-tool';

const API_BASE_URL = process.env['NEXT_PUBLIC_API_URL'] ?? 'http://localhost:8787';

/**
 * The tools this server advertises.
 *
 * Separate from the route so a test can assert the registration without
 * importing the route module. Importing the route pulls in the whole Next
 * handler graph, which under a parallel test run took longer than vitest's
 * 5 s budget and made the discovery spec flake. Registration still lives in
 * one place, so dropping a tool here fails that spec.
 */
export function buildTools(): McpTool[] {
  const fetchJson = createTimeoutFetchJson(UPSTREAM_TIMEOUT_MS);
  return [
    createLiveRankTool({ apiBaseUrl: API_BASE_URL, fetchJson }),
    createSeasonRetrievalTool({ apiBaseUrl: API_BASE_URL, fetchJson }),
  ];
}
