import { resolveDailyCap } from '@/lib/frank-budget';

export const FRANK_MODEL = 'claude-haiku-5-5';
// Haiku 5.5 runs adaptive thinking by default, and thinking counts toward
// max_tokens. Frank answers in under 200 words, but at the old 512 cap a
// response can stop after a thinking block having produced no text at all,
// so leave headroom. Lowering effort would be the better lever; that needs
// an @anthropic-ai/sdk major upgrade, which this SDK version predates.
export const FRANK_MAX_TOKENS = 1536;
export const API_BASE_URL = process.env['API_URL'] ?? 'http://localhost:8787';
export const FRANK_CACHE_WRITE_SECRET = process.env['FRANK_CACHE_WRITE_SECRET'];
export const FRANK_DAILY_SPEND_CAP = resolveDailyCap(process.env['FRANK_DAILY_SPEND_CAP_TOKENS']);
export const FRANK_PARSE_ERROR = 'Frank had trouble formatting that answer — try rephrasing';
