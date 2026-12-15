import type Anthropic from '@anthropic-ai/sdk';

import type { BudgetStore } from '@/lib/frank-budget';
import { settleDailyTokens } from '@/lib/frank-budget';

import {
  FRANK_CACHE_WRITE_SECRET,
  FRANK_EFFORT,
  FRANK_MAX_TOKENS,
  FRANK_MODEL,
  FRANK_PARSE_ERROR,
} from './config';
import { writeCachedAnswer } from './context';
import type { FrankJsonResponse, RetrievedFact } from './payloads';
import { parseFrankJson, resolveCitations } from './payloads';
import type { AdminClient } from './quota';

const enc = new TextEncoder();

function sseChunk(event: string, data: unknown): Uint8Array {
  return enc.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
}

type Send = (chunk: Uint8Array) => Promise<unknown>;

export interface StreamAnswerOptions {
  client: Anthropic;
  systemParts: Anthropic.TextBlockParam[];
  question: string;
  cacheKey: string;
  admin: AdminClient;
  reservationId: string;
  budgetStore: BudgetStore;
  tokensReserved: number;
  usage: { used: number; softCap: number; hardCap: number };
  /** What retrieval returned, so a citation the model names can be checked. */
  retrievedFacts: readonly RetrievedFact[];
}

async function relayTokens(
  anthropicStream: AsyncIterable<Anthropic.MessageStreamEvent>,
  send: Send
): Promise<string> {
  let fullText = '';
  for await (const event of anthropicStream) {
    if (
      event.type === 'content_block_delta' &&
      event.delta.type === 'text_delta' &&
      event.delta.text
    ) {
      fullText += event.delta.text;
      await send(sseChunk('token', { text: event.delta.text }));
    }
  }
  return fullText;
}

async function recordResponse(
  options: StreamAnswerOptions,
  responsePayload: FrankJsonResponse,
  usage: Anthropic.Usage
) {
  try {
    await options.admin
      .from('frank_queries')
      .update({
        response: responsePayload,
        model: FRANK_MODEL,
        tokens_in: usage.input_tokens,
        tokens_out: usage.output_tokens,
      })
      .eq('id', options.reservationId);
  } catch {
    // best-effort
  }
}

async function answerQuestion(options: StreamAnswerOptions, send: Send) {
  const anthropicStream = options.client.messages.stream({
    model: FRANK_MODEL,
    max_tokens: FRANK_MAX_TOKENS,
    output_config: { effort: FRANK_EFFORT },
    system: options.systemParts,
    messages: [{ role: 'user', content: options.question }],
  });

  const fullText = await relayTokens(anthropicStream, send);

  const finalMsg = await anthropicStream.finalMessage();
  // Swap the estimate for what was really spent.
  if (options.tokensReserved > 0) {
    await settleDailyTokens(
      options.budgetStore,
      options.tokensReserved,
      finalMsg.usage.input_tokens + finalMsg.usage.output_tokens
    );
  }
  const parsed = parseFrankJson(fullText);
  const advice = parsed?.answer.advice ?? FRANK_PARSE_ERROR;
  const citations = resolveCitations(parsed?.rawCitations, options.retrievedFacts);
  const responsePayload: FrankJsonResponse = parsed
    ? { ...parsed.answer, citations }
    : { advice: FRANK_PARSE_ERROR };

  // Only a well-formed answer is shared through the cache. Caching the parse-error text would
  // serve it to everyone who asks the same question.
  if (FRANK_CACHE_WRITE_SECRET && parsed) {
    writeCachedAnswer(options.cacheKey, responsePayload, FRANK_CACHE_WRITE_SECRET);
  }

  await recordResponse(options, responsePayload, finalMsg.usage);

  await send(
    sseChunk('done', {
      advice,
      follow_up_question: parsed?.answer.follow_up_question ?? null,
      citations,
      ...options.usage,
    })
  );
}

export function streamFrankAnswer(options: StreamAnswerOptions): Response {
  const { readable, writable } = new TransformStream<Uint8Array, Uint8Array>();
  const writer = writable.getWriter();

  // A client that closes the tab rejects every later write. That must not abort the run: the
  // tokens are already spent, so the reservation and its usage still have to be recorded.
  const send = (chunk: Uint8Array) => writer.write(chunk).catch(() => undefined);

  void (async () => {
    try {
      await answerQuestion(options, send);
    } catch {
      // The model was never paid for, so hand the reservation back.
      if (options.tokensReserved > 0) {
        await settleDailyTokens(options.budgetStore, options.tokensReserved, 0);
      }
      await options.admin.from('frank_queries').delete().eq('id', options.reservationId);
      await send(sseChunk('error', { error: 'AI service unavailable' }));
    } finally {
      writer.close().catch(() => undefined);
    }
  })();

  return new Response(readable, {
    headers: {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      Connection: 'keep-alive',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}
