// Optional backup model (Round 1 plan: "a small OpenAI model as backup").
// Used only when OPENAI_API_KEY is set and Gemini failed.
import { MODEL_TIMEOUT_MS } from './modelShared.ts';

export function isOpenAIConfigured(): boolean {
  return Boolean(process.env.OPENAI_API_KEY);
}

export const ANALYSIS_SHAPE_HINT = `Reply with one JSON object with these keys:
projectTitle (string); checklistMatches (array of {checklistKey, proposedStatus: "confirmed"|"unclear"|"missing", summary, quote, reason}) with one entry per checklist key;
extraItems (array of {category: "deliverable"|"feature"|"constraint"|"date"|"responsibility"|"decision", label, proposedStatus: "confirmed"|"unclear", summary, quote, reason});
vagueTerms (array of {term, quote, reason, suggestedQuestion}); contradictions (array of {topic, quoteA, quoteB, reason});
confirmedDeliverables (array of {text, quote}); clientQuestions (array of {checklistKey, question, priority: "high"|"medium"|"low", reason}).`;

/** One OpenAI call in JSON mode, returning the raw text for the caller to validate. */
export async function openAIJson(
  systemInstruction: string,
  userPrompt: string,
  shapeHint: string,
): Promise<{ text: string; model: string }> {
  const model = process.env.OPENAI_MODEL?.trim() || 'gpt-5-mini';
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), MODEL_TIMEOUT_MS);
  try {
    const res = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${process.env.OPENAI_API_KEY}`,
      },
      body: JSON.stringify({
        model,
        response_format: { type: 'json_object' },
        messages: [
          { role: 'system', content: `${systemInstruction}\n\n${shapeHint}` },
          { role: 'user', content: userPrompt },
        ],
      }),
    });
    if (!res.ok) throw new Error(`OpenAI upstream error ${res.status}`);
    const data = (await res.json()) as { choices?: { message?: { content?: string } }[] };
    const text = data.choices?.[0]?.message?.content?.trim();
    if (!text) throw new Error('The language model returned an empty response.');
    return { text, model: `openai:${model}` };
  } catch (err) {
    if (controller.signal.aborted) throw new Error('OpenAI request timed out.');
    throw err;
  } finally {
    clearTimeout(timer);
  }
}
