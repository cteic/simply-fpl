export const MCP_PROTOCOL_VERSION = '2026-07-28';

export const JSON_RPC_ERROR_CODES = {
  parseError: -32700,
  invalidRequest: -32600,
  methodNotFound: -32601,
  invalidParams: -32602,
  internalError: -32603,
} as const;

export type JsonRpcId = string | number | null;

interface JsonRpcRequest {
  jsonrpc: '2.0';
  id?: JsonRpcId;
  method: string;
  params?: Record<string, unknown>;
}

interface JsonRpcErrorBody {
  code: number;
  message: string;
}

export interface JsonRpcErrorResponse {
  jsonrpc: '2.0';
  id: JsonRpcId;
  error: JsonRpcErrorBody;
}

interface JsonRpcSuccessResponse {
  jsonrpc: '2.0';
  id: JsonRpcId;
  result: Record<string, unknown>;
}

export type JsonRpcResponse = JsonRpcSuccessResponse | JsonRpcErrorResponse;

interface ToolContent {
  type: 'text';
  text: string;
}

export interface ToolResult {
  content: ToolContent[];
  isError?: boolean;
}

export interface ToolInputSchema {
  type: 'object';
  properties: Record<string, Record<string, unknown>>;
  required: string[];
  additionalProperties: false;
}

export interface ToolDefinition {
  name: string;
  title: string;
  description: string;
  inputSchema: ToolInputSchema;
}

export interface McpTool {
  definition: ToolDefinition;
  execute(args: Record<string, unknown>): Promise<ToolResult>;
}

function hasValidId(value: object): boolean {
  if (!('id' in value)) return true;
  const { id } = value;
  return typeof id === 'string' || typeof id === 'number' || id === null;
}

function hasValidParams(value: object): boolean {
  if (!('params' in value) || value.params === undefined) return true;
  return typeof value.params === 'object' && value.params !== null && !Array.isArray(value.params);
}

function isJsonRpcRequest(value: unknown): value is JsonRpcRequest {
  if (typeof value !== 'object' || value === null) return false;
  if (!('jsonrpc' in value) || value.jsonrpc !== '2.0') return false;
  if (!('method' in value) || typeof value.method !== 'string') return false;
  return hasValidId(value) && hasValidParams(value);
}

export function jsonRpcError(id: JsonRpcId, code: number, message: string): JsonRpcErrorResponse {
  return { jsonrpc: '2.0', id, error: { code, message } };
}

function jsonRpcSuccess(id: JsonRpcId, result: Record<string, unknown>): JsonRpcSuccessResponse {
  return { jsonrpc: '2.0', id, result };
}

function readToolCallParams(
  params: Record<string, unknown> | undefined
): { name: string; args: Record<string, unknown> } | null {
  if (!params) return null;
  const name = params['name'];
  if (typeof name !== 'string' || name.length === 0) return null;
  const rawArgs = params['arguments'];
  if (rawArgs === undefined || rawArgs === null) return { name, args: {} };
  if (typeof rawArgs !== 'object' || Array.isArray(rawArgs)) return null;
  const args: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(rawArgs)) {
    args[key] = value;
  }
  return { name, args };
}

export interface HandleJsonRpcOptions {
  serverName: string;
  serverVersion: string;
  tools: readonly McpTool[];
}

async function callTool(
  id: JsonRpcId,
  params: Record<string, unknown> | undefined,
  tools: readonly McpTool[]
): Promise<JsonRpcResponse> {
  const parsed = readToolCallParams(params);
  if (parsed === null) {
    return jsonRpcError(
      id,
      JSON_RPC_ERROR_CODES.invalidParams,
      'tools/call requires a string `name` and an object `arguments`'
    );
  }
  const tool = tools.find((candidate) => candidate.definition.name === parsed.name);
  if (!tool) {
    return jsonRpcError(id, JSON_RPC_ERROR_CODES.invalidParams, `Unknown tool: ${parsed.name}`);
  }
  try {
    const result = await tool.execute(parsed.args);
    return jsonRpcSuccess(id, { content: result.content, isError: result.isError === true });
  } catch (error) {
    const detail = error instanceof Error ? error.message : 'Unknown error';
    return jsonRpcError(id, JSON_RPC_ERROR_CODES.internalError, `Tool execution failed: ${detail}`);
  }
}

async function answerRequest(
  message: JsonRpcRequest,
  id: JsonRpcId,
  { serverName, serverVersion, tools }: HandleJsonRpcOptions
): Promise<JsonRpcResponse> {
  switch (message.method) {
    case 'initialize':
      return jsonRpcSuccess(id, {
        protocolVersion: MCP_PROTOCOL_VERSION,
        capabilities: { tools: { listChanged: false } },
        serverInfo: { name: serverName, version: serverVersion },
      });
    case 'ping':
      return jsonRpcSuccess(id, {});
    case 'tools/list':
      return jsonRpcSuccess(id, { tools: tools.map((tool) => tool.definition) });
    case 'tools/call':
      return callTool(id, message.params, tools);
    default:
      return jsonRpcError(
        id,
        JSON_RPC_ERROR_CODES.methodNotFound,
        `Method not found: ${message.method}`
      );
  }
}

/**
 * Dispatch a single JSON-RPC 2.0 message. Returns `null` for notifications
 * (messages with no `id`), which per JSON-RPC must not be answered.
 */
export async function handleJsonRpc(
  message: unknown,
  options: HandleJsonRpcOptions
): Promise<JsonRpcResponse | null> {
  if (!isJsonRpcRequest(message)) {
    return jsonRpcError(
      null,
      JSON_RPC_ERROR_CODES.invalidRequest,
      'Invalid JSON-RPC 2.0 request envelope'
    );
  }

  if (message.method.startsWith('notifications/')) {
    return null;
  }

  if (message.id === undefined) return null;
  return answerRequest(message, message.id, options);
}
