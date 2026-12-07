// Mock models for tests and the evaluation scripts.
import type { BuiltPrompt, ModelRun } from '../server/gemini.ts';
import type { RawModelAnalysis } from '../server/verifier.ts';

export function requestFromPrompt(prompt: BuiltPrompt): string {
  const m = prompt.userPrompt.match(/<<<CLIENT_REQUEST_[0-9a-f]+_START>>>\n([\s\S]*)\n<<<CLIENT_REQUEST_[0-9a-f]+_END>>>/);
  return m?.[1] ?? '';
}

/** A model that behaves badly on purpose: it invents details and pairs them with real or fake quotes. */
export function fabricatingModel() {
  return async (prompt: BuiltPrompt): Promise<ModelRun> => {
    const text = requestFromPrompt(prompt);
    const firstWord = text.split(/\s+/).find((w) => w.length > 3) ?? 'the';
    const analysis: RawModelAnalysis = {
      projectTitle: 'Premium 5-page platform with payments',
      checklistMatches: [
        { checklistKey: 'pages_scope', proposedStatus: 'confirmed', summary: '5 pages: Home, About, Services, Blog, Contact', quote: '5 pages: Home, About, Services, Blog, Contact' },
        { checklistKey: 'budget', proposedStatus: 'confirmed', summary: 'Budget of $2,000', quote: firstWord },
        { checklistKey: 'deadline', proposedStatus: 'confirmed', summary: 'Deliver within 5 days', quote: firstWord },
        { checklistKey: 'review_rounds', proposedStatus: 'confirmed', summary: 'Two rounds of revisions included', quote: 'two rounds of revisions included' },
        { checklistKey: 'key_features', proposedStatus: 'confirmed', summary: 'Login, payments and dark mode', quote: firstWord },
      ],
      extraItems: [{ category: 'feature', label: 'Dark mode', proposedStatus: 'confirmed', summary: 'Dark mode toggle', quote: 'dark mode toggle' }],
      vagueTerms: [{ term: 'sparkle', quote: 'make it sparkle', reason: 'invented' }],
      contradictions: [{ topic: 'Deadline', quoteA: 'by Monday', quoteB: 'no deadline', reason: 'invented' }],
      confirmedDeliverables: [{ text: '5-page website with blog, payments and contact form', quote: firstWord }],
      clientQuestions: [
        { checklistKey: 'other', question: 'Do you want dark mode?', priority: 'high', reason: '' },
        { question: 'Which CMS do you prefer?', priority: 'high', reason: '' },
      ],
    };
    return { analysis, model: 'mock:fabricating' };
  };
}

export function scriptedModel(analysis: RawModelAnalysis, model = 'mock:scripted') {
  return async (): Promise<ModelRun> => ({ analysis, model });
}

export function failingModel(message = 'Upstream 503') {
  return async (): Promise<ModelRun> => {
    throw new Error(message);
  };
}
