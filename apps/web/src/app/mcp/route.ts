import { PRODUCTION_SITE_URL, SITE_NAME, SITE_URL } from '@/lib/site-url';

import { createLiveRankTool, createTimeoutFetchJson, UPSTREAM_TIMEOUT_MS } from './live-rank-tool';
import { createMatchdayBriefTool } from './matchday-brief-tool';
import {
  handleJsonRpc,
  JSON_RPC_ERROR_CODES,
  jsonRpcError,
  MCP_PROTOCOL_VERSION,
  type McpTool,
} from './protocol';
import { createSeasonRetrievalTool } from './season-retrieval-tool';

const MAX_BODY_BYTES = 16 * 1024;
const SERVER_VERSION = '1.0.0';
const API_BASE_URL = process.env['NEXT_PUBLIC_API_URL'] ?? 'http://localhost:8787';

const JSON_HEADERS = {
  'Content-Type': 'application/json',
  'Cache-Control': 'no-store',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, MCP-Protocol-Version',
} as const;

function buildTools(): McpTool[] {
  const fetchJson = createTimeoutFetchJson(UPSTREAM_TIMEOUT_MS);
  return [
    createLiveRankTool({ apiBaseUrl: API_BASE_URL, fetchJson }),
    createSeasonRetrievalTool({ apiBaseUrl: API_BASE_URL, fetchJson }),
    createMatchdayBriefTool(),
  ];
}

// The browser bridge is same-origin. A server-to-server SDK need not send Origin.
function isTrustedOrigin(request: Request): boolean {
  const origin = request.headers.get('origin');
  if (origin === null) return true;
  const url = new URL(request.url);
  if (origin === url.origin && (origin === SITE_URL || origin === PRODUCTION_SITE_URL)) {
    return true;
  }
  if (process.env.NODE_ENV === 'production' || url.protocol !== 'http:') return false;
  // Next's dev adapter may report localhost for a request bound to 127.0.0.1.
  const loopback = ['localhost', '127.0.0.1', '[::1]'];
  if (!loopback.includes(url.hostname)) return false;
  const port = url.port ? `:${url.port}` : '';
  return loopback.some((host) => origin === `http://${host}${port}`);
}

function checkTransport(request: Request): Response | null {
  if (!isTrustedOrigin(request)) {
    return new Response(null, { status: 403, headers: JSON_HEADERS });
  }
  const version = request.headers.get('MCP-Protocol-Version');
  if (version !== null && version !== MCP_PROTOCOL_VERSION) {
    return Response.json(
      jsonRpcError(null, JSON_RPC_ERROR_CODES.invalidRequest, 'Unsupported MCP protocol version'),
      { status: 400, headers: JSON_HEADERS }
    );
  }
  return null;
}

export function OPTIONS(request: Request): Response {
  if (!isTrustedOrigin(request)) {
    return new Response(null, { status: 403, headers: JSON_HEADERS });
  }

  return new Response(null, { status: 204, headers: JSON_HEADERS });
}

export function GET(request: Request): Response {
  const denied = checkTransport(request);
  if (denied) return denied;
  // This transport returns JSON responses; it does not offer an unsolicited SSE stream.
  const accept = request.headers.get('accept') ?? '';
  if (accept.split(',').some((value) => value.split(';')[0]?.trim() === 'text/event-stream')) {
    return new Response(null, {
      status: 405,
      headers: { ...JSON_HEADERS, Allow: 'POST, OPTIONS' },
    });
  }

  return Response.json(
    {
      name: `${SITE_NAME} MCP server`,
      protocolVersion: MCP_PROTOCOL_VERSION,
      transport: 'streamable-http',
      usage: 'POST a JSON-RPC 2.0 message to this endpoint.',
      methods: ['initialize', 'ping', 'tools/list', 'tools/call'],
      tools: buildTools().map((tool) => tool.definition.name),
    },
    { headers: JSON_HEADERS }
  );
}

export async function POST(request: Request): Promise<Response> {
  const denied = checkTransport(request);
  if (denied) return denied;
  const declaredLength = Number(request.headers.get('content-length') ?? '0');
  if (declaredLength > MAX_BODY_BYTES) {
    return Response.json(
      jsonRpcError(null, JSON_RPC_ERROR_CODES.invalidRequest, 'Request body too large'),
      { status: 413, headers: JSON_HEADERS }
    );
  }

  const raw = await request.text();
  if (raw.length > MAX_BODY_BYTES) {
    return Response.json(
      jsonRpcError(null, JSON_RPC_ERROR_CODES.invalidRequest, 'Request body too large'),
      { status: 413, headers: JSON_HEADERS }
    );
  }

  let message: unknown;
  try {
    message = JSON.parse(raw);
  } catch {
    return Response.json(
      jsonRpcError(null, JSON_RPC_ERROR_CODES.parseError, 'Request body is not valid JSON'),
      { status: 400, headers: JSON_HEADERS }
    );
  }

  const response = await handleJsonRpc(message, {
    serverName: `${SITE_NAME} MCP server`,
    serverVersion: SERVER_VERSION,
    tools: buildTools(),
  });

  if (response === null) {
    return new Response(null, { status: 202, headers: JSON_HEADERS });
  }

  return Response.json(response, { headers: JSON_HEADERS });
}
