import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { GET, OPTIONS, POST } from './route';

const URL = 'https://simplyfpl.com/mcp';
const PROTOCOL_VERSION = '2025-11-25';
const INITIALIZE = {
  jsonrpc: '2.0',
  id: 1,
  method: 'initialize',
  params: {
    protocolVersion: PROTOCOL_VERSION,
    clientInfo: { name: 'contract test', version: '1.0.0' },
    capabilities: {},
  },
};

const FETCH = vi.fn(() => {
  throw new Error('The transport test does not use a live tool');
});

beforeEach(() => {
  FETCH.mockClear();
  vi.stubGlobal('fetch', FETCH);
});
afterEach(() => vi.unstubAllGlobals());

function jsonRpcRequest(body: object, headers?: Record<string, string>, url = URL): Request {
  return new Request(url, {
    method: 'POST',
    headers: {
      Accept: 'application/json, text/event-stream',
      'Content-Type': 'application/json',
      ...headers,
    },
    body: JSON.stringify(body),
  });
}

describe('MCP legacy Streamable HTTP', () => {
  it('initializes with the supported protocol and accepts an initialized notification', async () => {
    const initialize = await POST(jsonRpcRequest(INITIALIZE));
    expect(initialize.status).toBe(200);
    expect(await initialize.json()).toMatchObject({
      result: {
        protocolVersion: PROTOCOL_VERSION,
        capabilities: { tools: { listChanged: false } },
      },
    });

    const ready = await POST(
      jsonRpcRequest(
        { jsonrpc: '2.0', method: 'notifications/initialized' },
        { 'MCP-Protocol-Version': PROTOCOL_VERSION }
      )
    );
    expect(ready.status).toBe(202);
    expect(await ready.text()).toBe('');
    expect(FETCH).not.toHaveBeenCalled();
  });

  it('offers the supported legacy version if an initialize body requests a different one', async () => {
    const response = await POST(
      jsonRpcRequest({
        ...INITIALIZE,
        params: { ...INITIALIZE.params, protocolVersion: '2025-06-18' },
      })
    );
    expect(await response.json()).toMatchObject({ result: { protocolVersion: PROTOCOL_VERSION } });
  });

  it('rejects an explicit unsupported transport version instead of claiming modern discovery', async () => {
    const response = await POST(
      jsonRpcRequest(
        { jsonrpc: '2.0', id: 2, method: 'server/discover' },
        { 'MCP-Protocol-Version': '2026-07-28' }
      )
    );
    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({
      error: { code: -32600, message: 'Unsupported MCP protocol version' },
    });
  });

  it('preserves diagnostic GET and declines MCP streaming GET', async () => {
    const metadata = GET(new Request(URL, { headers: { Accept: 'application/json' } }));
    expect(metadata.status).toBe(200);
    expect(await metadata.json()).toMatchObject({ protocolVersion: PROTOCOL_VERSION });

    const stream = GET(
      new Request(URL, {
        headers: { Accept: 'text/event-stream', 'MCP-Protocol-Version': PROTOCOL_VERSION },
      })
    );
    expect(stream.status).toBe(405);
    expect(await stream.text()).toBe('');
  });

  it('continues to accept the same-origin browser bridge without version headers', async () => {
    const response = await POST(
      new Request(URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Origin: 'https://simplyfpl.com' },
        body: JSON.stringify({ jsonrpc: '2.0', id: 3, method: 'tools/list' }),
      })
    );

    expect(await response.json()).toMatchObject({
      result: {
        tools: expect.arrayContaining([
          expect.objectContaining({ name: 'get_live_rank' }),
          expect.objectContaining({ name: 'search_season_data' }),
        ]),
      },
    });
    expect(FETCH).not.toHaveBeenCalled();
  });

  it('rejects an untrusted browser origin before all MCP and preflight handling', async () => {
    const headers = { Origin: 'https://other.example' };
    const response = await POST(jsonRpcRequest(INITIALIZE, headers));
    expect(response.status).toBe(403);
    expect(response.headers.has('access-control-allow-origin')).toBe(false);
    expect(GET(new Request(URL, { headers })).status).toBe(403);
    expect(OPTIONS(new Request(URL, { method: 'OPTIONS', headers })).status).toBe(403);
    expect(FETCH).not.toHaveBeenCalled();
  });

  it('accepts a corresponding loopback origin when Next reports localhost in development', async () => {
    const response = await POST(
      jsonRpcRequest(INITIALIZE, { Origin: 'http://127.0.0.1:3099' }, 'http://localhost:3099/mcp')
    );
    expect(response.status).toBe(200);
  });
});
