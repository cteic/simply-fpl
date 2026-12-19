# SimplyFPL MCP transport

The JSON-only Streamable HTTP route negotiates **2025-11-25**. It does not implement the modern **2026-07-28** protocol or its discovery method. Server-to-server clients may connect without an Origin header. Same-origin browser calls on the configured site still work without a protocol header. An untrusted browser origin is rejected, so cross-origin browser integrations cannot rely on the previous wildcard behaviour. Use a server-side client or a separately reviewed, authenticated integration.

Ordinary GET returns diagnostic JSON. GET with an SSE Accept header returns 405: this endpoint does not offer a notification stream. An explicitly unsupported protocol header returns HTTP 400. Neither existing tool changes.

## Local compatibility matrix

Against the synthetic [matchday preview branch](https://github.com/cteic/simply-fpl/pull/659) with this same transport patch applied in a detached test checkout:

| Official TypeScript client                              | Result                                                        |
| ------------------------------------------------------- | ------------------------------------------------------------- |
| `@modelcontextprotocol/sdk` 1.32.3                      | Connect, list, call the synthetic brief                       |
| `@modelcontextprotocol/client` 2.6.0, legacy            | Connect, list, call the synthetic brief                       |
| `@modelcontextprotocol/client` 2.6.0, auto              | Falls back to legacy; connect, list, call the synthetic brief |
| `@modelcontextprotocol/client` 2.6.0, pinned 2026-07-28 | Rejects: modern discovery is not offered                      |

These are localhost results with fictional data, not compatibility claims for hosted services or named assistant apps. The synthetic tool is a separate change. No live FPL data, account IDs or credentials were used.

See the official [legacy transport](https://modelcontextprotocol.io/specification/2025-11-25/basic/transports), [lifecycle](https://modelcontextprotocol.io/specification/2025-11-25/basic/lifecycle) and [SDK negotiation docs](https://ts.sdk.modelcontextprotocol.io/v2/protocol-versions).
