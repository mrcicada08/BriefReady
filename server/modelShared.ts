// Shared by every model provider: timeout, the strict Zod schema, and parsing.
import { z } from 'zod';
import type { RawModelAnalysis } from './verifier.ts';

export const MODEL_TIMEOUT_MS = Number(process.env.MODEL_TIMEOUT_MS) || 25_000;

// Strict server-side Zod validation (enforcing max lengths and array caps Gemini schema doesn't enforce)
const RawChecklistMatchZod = z.object({
  checklistKey: z.string().min(1).max(60),
  proposedStatus: z.enum(['confirmed', 'unclear', 'missing']),
  summary: z.string().max(400),
  quote: z.string().max(500).optional(),
  reason: z.string().max(320).optional(),
});

const RawExtraItemZod = z.object({
  category: z.enum(['deliverable', 'feature', 'constraint', 'date', 'responsibility', 'decision']),
  label: z.string().min(1).max(120),
  proposedStatus: z.enum(['confirmed', 'unclear']),
  summary: z.string().max(400),
  quote: z.string().max(500).optional(),
  reason: z.string().max(320).optional(),
});

const RawVagueTermZod = z.object({
  term: z.string().min(1).max(100),
  quote: z.string().max(300).optional(),
  reason: z.string().min(1).max(260),
  suggestedQuestion: z.string().max(260).optional(),
});

const RawContradictionZod = z.object({
  topic: z.string().min(1).max(120),
  quoteA: z.string().min(2).max(400),
  quoteB: z.string().min(2).max(400),
  reason: z.string().min(1).max(320),
});

const RawDeliverableZod = z.object({
  text: z.string().min(1).max(240),
  quote: z.string().max(500).optional(),
});

const RawQuestionZod = z.object({
  checklistKey: z.string().max(60).optional(),
  question: z.string().min(5).max(320),
  priority: z.enum(['high', 'medium', 'low']),
  reason: z.string().max(260),
});

export const RawModelAnalysisZod = z.object({
  projectTitle: z.string().min(1).max(120),
  checklistMatches: z.array(RawChecklistMatchZod).min(1).max(20),
  extraItems: z.array(RawExtraItemZod).max(12).optional().default([]),
  vagueTerms: z.array(RawVagueTermZod).max(30).optional().default([]),
  contradictions: z.array(RawContradictionZod).max(10).optional().default([]),
  confirmedDeliverables: z.array(RawDeliverableZod).max(20).optional().default([]),
  clientQuestions: z.array(RawQuestionZod).max(12).optional().default([]),
});

/** Shared by every provider: parse JSON (tolerating a code fence) and re-check with Zod. */
export function parseAndValidate(rawText: string): RawModelAnalysis {
  let jsonValue: unknown;
  try {
    jsonValue = JSON.parse(rawText.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, ''));
  } catch {
    throw new Error('Invalid JSON returned by language model.');
  }

  const parsed = RawModelAnalysisZod.safeParse(jsonValue);
  if (!parsed.success) {
    throw new Error('Model response failed server-side Zod validation.');
  }

  return parsed.data;
}

export interface ModelRun {
  analysis: RawModelAnalysis;
  model: string;
}
