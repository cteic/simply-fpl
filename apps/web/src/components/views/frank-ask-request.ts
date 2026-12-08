import type { FrankAccess } from '@simplyfpl/features/frank';

import { TIER_LABELS } from './frank-parts';
import type { AskFormResponse } from './frank-parts';

const UNAVAILABLE_MESSAGE = 'Frank is briefly unavailable; try again.';

export interface AskHandlers {
  setError: (message: string) => void;
  setAnswer: (answer: AskFormResponse) => void;
  setStreamingAdvice: (advice: string | null) => void;
  setIsStreaming: (isStreaming: boolean) => void;
  setIsLoading: (isLoading: boolean) => void;
  onAnswered: () => void;
}

function parseSseBuffer(buffer: string): {
  events: { event: string; data: string }[];
  remaining: string;
} {
  const events: { event: string; data: string }[] = [];
  let idx: number;
  let rest = buffer;

  while ((idx = rest.indexOf('\n\n')) !== -1) {
    const block = rest.slice(0, idx);
    rest = rest.slice(idx + 2);

    let eventName = '';
    let dataStr = '';
    for (const line of block.split('\n')) {
      if (line.startsWith('event: ')) eventName = line.slice(7).trim();
      else if (line.startsWith('data: ')) dataStr = line.slice(6);
    }
    if (eventName && dataStr) events.push({ event: eventName, data: dataStr });
  }

  return { events, remaining: rest };
}

export function getRateLimitMessage(
  period: 'week' | 'month',
  upgradeTo: FrankAccess['upgradeTo']
): string {
  // The limit is the moment an upgrade is worth mentioning: they have
  // just had answers they found useful enough to ask for another.
  const upgrade = upgradeTo ? TIER_LABELS[upgradeTo] : null;
  if (period === 'week') {
    return upgrade
      ? `That's your free questions for this week. ${upgrade} lifts the limit; it resets on Monday.`
      : "That's your questions for this week. It resets on Monday.";
  }
  return "You've hit your monthly quota. It resets on the 1st.";
}

async function getFailureMessage(res: Response, rateLimitMessage: string): Promise<string | null> {
  if (res.status === 429) {
    return rateLimitMessage;
  }
  if (!res.ok && !res.headers.get('content-type')?.includes('text/event-stream')) {
    const errBody = (await res.json()) as { error?: string };
    if (res.status >= 500) {
      return UNAVAILABLE_MESSAGE;
    }
    return errBody.error ?? 'Something went wrong';
  }
  return null;
}

function handleStreamEvent(
  { event, data }: { event: string; data: string },
  accumulated: string,
  handlers: AskHandlers
): string {
  try {
    const payload = JSON.parse(data) as unknown;
    if (event === 'token') {
      const { text } = payload as { text: string };
      const next = accumulated + text;
      handlers.setStreamingAdvice(next);
      return next;
    } else if (event === 'done') {
      handlers.setAnswer(payload as AskFormResponse);
      handlers.setStreamingAdvice(null);
      handlers.setIsStreaming(false);
      handlers.onAnswered();
    } else if (event === 'error') {
      const { error: msg } = payload as { error: string };
      handlers.setError(msg ?? UNAVAILABLE_MESSAGE);
      handlers.setStreamingAdvice(null);
      handlers.setIsStreaming(false);
    }
  } catch {
    // ignore malformed event
  }
  return accumulated;
}

async function readAdviceStream(body: ReadableStream<Uint8Array>, handlers: AskHandlers) {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let accumulated = '';

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const { events, remaining } = parseSseBuffer(buffer);
    buffer = remaining;

    for (const streamEvent of events) {
      accumulated = handleStreamEvent(streamEvent, accumulated, handlers);
    }
  }
}

async function submitQuestion(question: string, rateLimitMessage: string, handlers: AskHandlers) {
  const res = await fetch('/api/frank/ask', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ question }),
  });

  const failure = await getFailureMessage(res, rateLimitMessage);
  if (failure !== null) {
    handlers.setError(failure);
    return;
  }

  const contentType = res.headers.get('content-type') ?? '';

  if (contentType.includes('application/json')) {
    const data = (await res.json()) as AskFormResponse;
    handlers.setAnswer(data);
    handlers.onAnswered();
    return;
  }

  if (!res.body) {
    handlers.setError(UNAVAILABLE_MESSAGE);
    return;
  }

  handlers.setIsLoading(false);
  handlers.setIsStreaming(true);

  await readAdviceStream(res.body, handlers);

  handlers.setIsStreaming(false);
}

export async function askFrank(question: string, rateLimitMessage: string, handlers: AskHandlers) {
  try {
    await submitQuestion(question, rateLimitMessage, handlers);
  } catch {
    handlers.setError(UNAVAILABLE_MESSAGE);
    handlers.setStreamingAdvice(null);
    handlers.setIsStreaming(false);
  } finally {
    handlers.setIsLoading(false);
  }
}
