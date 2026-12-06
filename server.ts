import 'dotenv/config';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { MAX_REQUEST_CHARS, type ProjectType } from './src/types/brief.ts';
import { analyzeRequestWithGemini } from './server/gemini.ts';
import { buildVerifiedAnalysis } from './server/verifier.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const VALID_PROJECT_TYPES = new Set<ProjectType>(['website', 'app', 'redesign', 'other']);

// Per-IP sliding-window rate limiter (15 analysis requests per minute per IP)
const RATE_WINDOW_MS = 60_000;
const RATE_MAX_REQUESTS = 15;
const ipRequestLog = new Map<string, number[]>();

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

  // Prevent unbounded memory growth from stale IPs
  if (ipRequestLog.size > 2000) {
    for (const [key, list] of ipRequestLog.entries()) {
      if (list.every((ts) => now - ts >= RATE_WINDOW_MS)) {
        ipRequestLog.delete(key);
      }
    }
  }

  return { allowed: true, retryAfterSec: 0 };
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '64kb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  app.post('/api/analyze', async (req, res) => {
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

    try {
      const rawModelAnalysis = await analyzeRequestWithGemini(requestText, projectType);
      const verified = buildVerifiedAnalysis(requestText, projectType, rawModelAnalysis);
      res.json(verified);
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Unable to analyze the request right now.';

      if (message.includes('API_KEY_INVALID') || message.includes('PERMISSION_DENIED')) {
        res.status(403).json({
          error:
            'Gemini API authentication failed. Please check the API key configured in Settings > Secrets.',
        });
        return;
      }

      if (message.includes('RESOURCE_EXHAUSTED') || message.includes('429')) {
        res.status(429).json({
          error: 'Gemini API rate limit reached. Please wait a moment and retry.',
        });
        return;
      }

      res.status(502).json({
        error: message,
      });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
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

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`BriefReady server running at http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start BriefReady server:', err);
  process.exit(1);
});
