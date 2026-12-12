export interface FetchRoute {
  matches: (url: string, init?: RequestInit) => boolean;
  respond: (url: string) => Response;
}

export function isGetRequest(init?: RequestInit): boolean {
  return !init?.method || init.method === 'GET';
}

export function jsonOkResponse(body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  });
}

export function respondFromRoutes(
  routes: FetchRoute[],
  input: RequestInfo | URL,
  init?: RequestInit
): Promise<Response> {
  const url = input instanceof Request ? input.url : input.toString();
  const route = routes.find((r) => r.matches(url, init));
  return Promise.resolve(route ? route.respond(url) : new Response('Not found', { status: 404 }));
}
