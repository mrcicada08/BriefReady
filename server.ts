import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import path from 'path';
import { fileURLToPath, pathToFileURL } from 'url';
import { MAX_REQUEST_CHARS, type ProjectType } from './src/types/brief.ts';
import { analyzeRequestWithModel, followUpWithModel, isAnyModelConfigured, safeErrorDetail, testModelConnection } from './server/gemini.ts';
import { buildFollowUp } from './server/followup.ts';
import { z } from 'zod';
import { buildDeterministicFallbackAnalysis, buildVerifiedAnalysis } from './server/verifier.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const VALID_PROJECT_TYPES = new Set<ProjectType>(['website', 'app', 'video', 'other']);

// Per-IP sliding-window rate limiter (15 analysis requests per minute per IP)
const RATE_WINDOW_MS = 60_000;
const RATE_MAX_REQUESTS = Number(process.env.RATE_LIMIT_PER_MINUTE) || 15;
const ipRequestLog = new Map<string, number[]>();

export function resetRateLimit(): void {
  ipRequestLog.clear();
}

function checkRateLimit(ip: string): { allowed: boolean; retryAfterSec: number } {
  const now = Date.now();
  const timestamps = (ipRequestLog.get(ip) ?? []).filter((ts) => now - ts < RATE_WINDOW_MS);

  if (timestamps.length >= RATE_MAX_REQUESTS) {
    const oldest = timestamps[0];
    const retryAfterSec = Math.max(1, Math.ceil((RATE_WINDOW_MS - (now - oldest)) / 1000));
    ipRequestLog.set(ip, timestamps);
    return { allowed: false, retryAfterSec };
  }

  timestamps.push(now);
  ipRequestLog.set(ip, timestamps);

  if (ipRequestLog.size > 2000) {
    for (const [key, list] of ipRequestLog.entries()) {
      if (list.every((ts) => now - ts >= RATE_WINDOW_MS)) {
        ipRequestLog.delete(key);
      }
    }
  }

  return { allowed: true, retryAfterSec: 0 };
}

function classifyErrorForUser(err: unknown): { errorType: string; userMessage: string } {
  const raw = err instanceof Error ? err.message : '';
  if (raw.includes('GEMINI_API_KEY') || raw.includes('not configured')) {
    return {
      errorType: 'missing_api_key',
      userMessage: 'AI service key is not configured on the server.',
    };
  }
  if (raw.includes('API_KEY_INVALID') || raw.includes('PERMISSION_DENIED')) {
    return {
      errorType: 'auth_error',
      userMessage:
        'Gemini API authentication failed. Please check the API key in Settings > Secrets.',
    };
  }
  if (raw.includes('UNAVAILABLE') || raw.includes('overloaded') || /\b503\b/.test(raw)) {
    return {
      errorType: 'model_busy',
      userMessage: 'Gemini is busy right now (it retried once). Try again in a minute.',
    };
  }
  if (raw.includes('RESOURCE_EXHAUSTED') || raw.includes('429')) {
    return {
      errorType: 'quota_or_rate_limit',
      userMessage: 'Gemini API quota or rate limit was reached (it retried once). Free-tier keys allow only a few requests per minute.',
    };
  }
  if (raw.includes('timed out')) {
    return {
      errorType: 'timeout',
      userMessage: 'The AI analysis timed out before responding.',
    };
  }
  if (raw.includes('NOT_FOUND') || /\b404\b/.test(raw)) {
    return {
      errorType: 'model_not_found',
      userMessage: 'The AI model named in GEMINI_MODEL was not found for this API key.',
    };
  }
  if (raw.includes('INVALID_ARGUMENT') || raw.includes('FAILED_PRECONDITION') || /\b400\b/.test(raw)) {
    return {
      errorType: 'bad_request',
      userMessage: 'Gemini rejected the request settings (for example the model, region or billing setup).',
    };
  }
  if (/fetch failed|ENOTFOUND|ECONNRESET|ECONNREFUSED|ETIMEDOUT|network/i.test(raw)) {
    return {
      errorType: 'network_error',
      userMessage: 'The server could not connect to the Gemini API.',
    };
  }
  if (raw.includes('Zod') || raw.includes('JSON')) {
    return {
      errorType: 'schema_validation_failed',
      userMessage: 'The AI returned an invalid response structure even after retrying.',
    };
  }
  return {
    errorType: 'upstream_error',
    userMessage: 'The AI model could not be reached right now.',
  };
}

async function handleAnalyse(req: Request, res: Response): Promise<void> {
  const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
  const rate = checkRateLimit(clientIp);
  if (!rate.allowed) {
    res.setHeader('Retry-After', String(rate.retryAfterSec));
    res.status(429).json({
      error: `Too many requests from this IP. Please wait ${rate.retryAfterSec} seconds and try again.`,
    });
    return;
  }

  const body = req.body as { requestText?: unknown; projectType?: unknown };
  if (typeof body?.requestText !== 'string') {
    res.status(400).json({ error: 'Please paste a project request before analyzing.' });
    return;
  }

  const requestText = body.requestText.trim();
  if (requestText.length === 0) {
    res.status(400).json({ error: 'Project request cannot be empty.' });
    return;
  }

  if (requestText.length > MAX_REQUEST_CHARS) {
    res.status(400).json({
      error: `Project request exceeds the ${MAX_REQUEST_CHARS.toLocaleString()} character limit.`,
    });
    return;
  }

  const rawType = typeof body.projectType === 'string' ? body.projectType : 'website';
  const projectType: ProjectType = VALID_PROJECT_TYPES.has(rawType as ProjectType)
    ? (rawType as ProjectType)
    : 'website';

  if (!isAnyModelConfigured()) {
    console.error(JSON.stringify({ event: 'analyse_fallback', inputLength: requestText.length, projectType, errorType: 'missing_api_key' }));
    res.json(buildDeterministicFallbackAnalysis(requestText, projectType, 'AI analysis is not configured on this server.'));
    return;
  }

  try {
    const run = await analyzeRequestWithModel(requestText, projectType);
    const verified = buildVerifiedAnalysis(requestText, projectType, run.analysis, run.model);
    console.log(JSON.stringify({ event: 'analyse', inputLength: requestText.length, projectType, model: run.model }));
    res.setHeader('Cache-Control', 'no-store');
    res.json(verified);
  } catch (err) {
    const { errorType, userMessage } = classifyErrorForUser(err);
    // Privacy rule: error logs record ONLY input length and error type — never the client text.
    console.error(
      JSON.stringify({
        event: 'analyse_fallback',
        inputLength: requestText.length,
        projectType,
        errorType,
        // Error text from the API only (never the client's request), to make failures diagnosable.
        detail: safeErrorDetail(err),
      }),
    );

    // Per Round 1 Plan: when the model fails or times out, still return the deterministic
    // vague-word sweep and full Missing scoping checklist alongside a transparent notice.
    const fallback = buildDeterministicFallbackAnalysis(requestText, projectType, userMessage);
    res.json(fallback);
  }
}

// Follow-up mode: the client's reply to our questions.
const FollowUpBody = z.object({
  projectType: z.enum(['website', 'app', 'video', 'other']),
  replyText: z.string().trim().min(1, 'Paste the client’s reply first.').max(MAX_REQUEST_CHARS, `Replies are limited to ${MAX_REQUEST_CHARS} characters.`),
  items: z
    .array(
      z.object({
        checklistKey: z.string().max(60),
        label: z.string().max(200),
        status: z.enum(['confirmed', 'unclear', 'missing', 'resolved']),
        quote: z.string().max(2000).nullable(),
        summary: z.string().max(2000),
      }),
    )
    .max(20),
  questions: z.array(z.object({ checklistKey: z.string().max(60).nullable(), question: z.string().max(600) })).max(20),
  openConflicts: z
    .array(z.object({ checklistKey: z.string().max(60), quoteA: z.string().max(2000), quoteB: z.string().max(2000), reason: z.string().max(600) }))
    .max(20)
    .optional(),
});

async function handleFollowUp(req: Request, res: Response): Promise<void> {
  const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
  const rate = checkRateLimit(clientIp);
  if (!rate.allowed) {
    res.setHeader('Retry-After', String(rate.retryAfterSec));
    res.status(429).json({ error: `Too many requests from this IP. Please wait ${rate.retryAfterSec} seconds and try again.` });
    return;
  }
  const parsed = FollowUpBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid follow-up request.' });
    return;
  }
  const input = parsed.data;
  res.setHeader('Cache-Control', 'no-store');

  if (!isAnyModelConfigured()) {
    res.json(buildFollowUp(input, null, { fallbackNotice: 'AI analysis is not configured on this server.' }));
    return;
  }
  try {
    const { value, model } = await followUpWithModel(input);
    console.log(JSON.stringify({ event: 'followup', inputLength: input.replyText.length, projectType: input.projectType, model }));
    res.json(buildFollowUp(input, value, { modelName: model }));
  } catch (err) {
    const { errorType, userMessage } = classifyErrorForUser(err);
    console.error(JSON.stringify({ event: 'followup_fallback', inputLength: input.replyText.length, projectType: input.projectType, errorType, detail: safeErrorDetail(err) }));
    res.json(buildFollowUp(input, null, { fallbackNotice: userMessage }));
  }
}

const IS_PRODUCTION = process.env.NODE_ENV === 'production' || process.argv.includes('--prod');

export async function createApp({ withFrontend = true } = {}) {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'no-referrer');
    next();
  });
  app.use(express.json({ limit: '64kb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, ai: isAnyModelConfigured() });
  });

  
  app.get('/api/health/model', async (req, res) => {
    const rate = checkRateLimit(req.ip || req.socket.remoteAddress || 'unknown');
    if (!rate.allowed) {
      res.status(429).json({ ok: false, detail: `Too many requests. Try again in ${rate.retryAfterSec} seconds.` });
      return;
    }
    const result = await testModelConnection();
    const { errorType } = result.ok ? { errorType: null } : classifyErrorForUser(new Error(result.detail));
    res.setHeader('Cache-Control', 'no-store');
    res.json({ ...result, errorType });
  });

  // Support both /api/analyse (Round 1 Plan spelling) and /api/analyze
  app.post('/api/analyse', handleAnalyse);
  app.post('/api/analyze', handleAnalyse);
  app.post('/api/followup', handleFollowUp);

  if (!withFrontend) return app;

  if (!IS_PRODUCTION) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  return app;
}

async function startServer() {
  const app = await createApp();
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`BriefReady server running at http://localhost:${PORT} (${IS_PRODUCTION ? 'production' : 'development'})`);
  });
}


if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  startServer().catch((err) => {
    console.error('Failed to start BriefReady server:', err);
    process.exit(1);
  });
}
