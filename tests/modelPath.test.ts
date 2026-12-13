// Covers the live model path with a fake Gemini SDK client and a mocked OpenAI endpoint,
// so the retry, busy-wait, timeout and backup logic is tested without real API calls.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  analyzeRequestWithModel,
  busyRetryDelayMs,
  setGeminiClientFactory,
  setSleepForTests,
  testModelConnection,
  type GeminiLikeClient,
} from '../server/gemini.ts';

const VALID = JSON.stringify({
  projectTitle: 'Website',
  checklistMatches: [{ checklistKey: 'deliverable', proposedStatus: 'confirmed', summary: 'A website', quote: 'website' }],
  extraItems: [],
  vagueTerms: [],
  contradictions: [],
  confirmedDeliverables: [],
  clientQuestions: [],
});

function fakeClient(replies: Array<string | Error>): { client: GeminiLikeClient; calls: () => number; lastConfig: () => Record<string, unknown> } {
  let n = 0;
  let config: Record<string, unknown> = {};
  const client = {
    models: {
      generateContent: async (req: { config?: Record<string, unknown> }) => {
        config = req.config ?? {};
        const r = replies[Math.min(n, replies.length - 1)];
        n++;
        if (r instanceof Error) throw r;
        return { text: r };
      },
    },
  } as unknown as GeminiLikeClient;
  return { client, calls: () => n, lastConfig: () => config };
}

const saved = { ...process.env };
beforeEach(() => {
  setSleepForTests(async () => {});
  delete process.env.OPENAI_API_KEY;
});
afterEach(() => {
  setGeminiClientFactory(null);
  setSleepForTests(null);
  vi.unstubAllGlobals();
  process.env = { ...saved };
});

describe('live model path (fake Gemini client)', () => {
  it('returns validated output and sends the JSON schema and an abort signal', async () => {
    const f = fakeClient([VALID]);
    setGeminiClientFactory(() => f.client);
    const run = await analyzeRequestWithModel('Build a modern website quickly', 'website');
    expect(run.analysis.checklistMatches[0].checklistKey).toBe('deliverable');
    expect(run.model).toMatch(/^gemini:/);
    expect(f.lastConfig().responseMimeType).toBe('application/json');
    expect(f.lastConfig().abortSignal).toBeInstanceOf(AbortSignal);
  });

  it('retries once when the reply is malformed', async () => {
    const f = fakeClient(['not json', VALID]);
    setGeminiClientFactory(() => f.client);
    await analyzeRequestWithModel('Build a website', 'website');
    expect(f.calls()).toBe(2);
  });

  it('waits and retries once when rate-limited (429)', async () => {
    const f = fakeClient([new Error('429 RESOURCE_EXHAUSTED. Please retry in 3s.'), VALID]);
    setGeminiClientFactory(() => f.client);
    const waits: number[] = [];
    setSleepForTests(async (ms) => void waits.push(ms));
    await analyzeRequestWithModel('Build a website', 'website');
    expect(waits).toEqual([3000]);
  });

  it('gives up after one busy retry so the app can fall back to rules', async () => {
    const f = fakeClient([new Error('503 UNAVAILABLE: model overloaded')]);
    setGeminiClientFactory(() => f.client);
    await expect(analyzeRequestWithModel('Build a website', 'website')).rejects.toThrow(/503/);
    expect(f.calls()).toBe(2);
  });

  it('cancels a call that takes too long', async () => {
    process.env.MODEL_TIMEOUT_MS = '50';
    vi.resetModules();
    const mod = await import('../server/gemini.ts');
    const slow = {
      models: {
        generateContent: (req: { config: { abortSignal: AbortSignal } }) =>
          new Promise((_resolve, reject) => req.config.abortSignal.addEventListener('abort', () => reject(new Error('aborted')))),
      },
    } as unknown as GeminiLikeClient;
    mod.setGeminiClientFactory(() => slow);
    await expect(mod.analyzeRequestWithModel('Build a website', 'website')).rejects.toThrow(/timed out/);
    mod.setGeminiClientFactory(null);
  });

  it('uses the OpenAI backup when Gemini fails', async () => {
    const f = fakeClient([new Error('400 INVALID_ARGUMENT')]);
    setGeminiClientFactory(() => f.client);
    process.env.OPENAI_API_KEY = 'test';
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ choices: [{ message: { content: VALID } }] }), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    const run = await analyzeRequestWithModel('Build a website', 'website');
    expect(run.model).toMatch(/^openai:/);
    const body = JSON.parse((fetchMock.mock.calls[0] as unknown as [string, { body: string }])[1].body);
    expect(body.response_format).toEqual({ type: 'json_object' });
  });

  it('reads the retry hint from rate-limit errors', () => {
    expect(busyRetryDelayMs(new Error('429 Too Many Requests, retryDelay: "6s"'))).toBe(6000);
    expect(busyRetryDelayMs(new Error('429'))).toBe(2000);
    expect(busyRetryDelayMs(new Error('400 INVALID_ARGUMENT'))).toBeNull();
  });

  it('diagnostic page reports success with a working client', async () => {
    const f = fakeClient(['OK', VALID]);
    setGeminiClientFactory(() => f.client);
    const r = await testModelConnection();
    expect(r.ok).toBe(true);
  });
});
