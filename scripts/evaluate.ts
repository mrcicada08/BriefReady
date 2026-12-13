// Accuracy run on the 30-request test set (Round 1 plan, §7).
//
//   npm run eval                        → rules only, no API key needed
//   npm run eval -- --mode adversarial  → a mock model that invents details on purpose
//   npm run eval -- --mode live         → the real model (needs GEMINI_API_KEY)
//
// Writes docs/evaluation-<mode>.md and data/eval-<mode>.json.

import 'dotenv/config';
import fs from 'fs';
import path from 'path';
import { analyzeRequestWithModel, safeErrorDetail, setModelOverride } from '../server/gemini.ts';
import { buildDeterministicFallbackAnalysis, buildVerifiedAnalysis, findVerifiedQuoteSpan } from '../server/verifier.ts';
import type { BriefAnalysisResult, ProjectType } from '../src/types/brief.ts';
import { fabricatingModel } from '../tests/mockModels.ts';

interface Case {
  id: string;
  type: ProjectType;
  edge?: string;
  text: string;
  vague: string[];
  confirmed: string[];
  unclear: string[];
  missing: string[];
}

const argMode = process.argv.indexOf('--mode');
const argDelay = process.argv.indexOf('--delay');
const mode = (argMode > -1 ? process.argv[argMode + 1] : 'fallback') as 'fallback' | 'adversarial' | 'live';
const root = path.resolve(import.meta.dirname, '..');
const data = JSON.parse(fs.readFileSync(path.join(root, 'data/testset.json'), 'utf8')) as { requests: Case[]; labelStatus: string };

// Live mode waits between requests so free-tier rate limits do not turn into fallbacks.
const delayMs = argDelay > -1 ? Number(process.argv[argDelay + 1]) : mode === 'live' ? 4000 : 0;
const fallbackReasons = new Map<string, number>();

const INVENTED = /2,000|5 days|two rounds|dark mode|5-page|5 pages: home|payments and dark/i;

async function run(c: Case): Promise<BriefAnalysisResult> {
  if (mode === 'fallback') return buildDeterministicFallbackAnalysis(c.text, c.type, 'evaluation: rules only');
  try {
    const r = await analyzeRequestWithModel(c.text, c.type);
    return buildVerifiedAnalysis(c.text, c.type, r.analysis, r.model);
  } catch (err) {
    return buildDeterministicFallbackAnalysis(c.text, c.type, safeErrorDetail(err));
  }
}

const pct = (n: number, d: number) => (d === 0 ? 'n/a' : `${((100 * n) / d).toFixed(1)}%`);

if (mode === 'live' && !process.env.GEMINI_API_KEY && !process.env.OPENAI_API_KEY) {
  console.error('Set GEMINI_API_KEY (or OPENAI_API_KEY) for --mode live.');
  process.exit(1);
}
if (mode === 'adversarial') setModelOverride(fabricatingModel());

const t = { fabricated: 0, confirmedShown: 0, inventedInBrief: 0, vagueHit: 0, vagueAll: 0, missHit: 0, missNotConfirmed: 0, missAll: 0, confHit: 0, confAll: 0, labelHit: 0, labelAll: 0, aiRuns: 0, quotesRejected: 0 };
const rows: string[] = [];
const perCase: unknown[] = [];

for (const [index, c] of data.requests.entries()) {
  if (delayMs && index > 0) await new Promise((resolve) => setTimeout(resolve, delayMs));
  const r = await run(c);
  if (r.analysisMode === 'ai') t.aiRuns++;
  else if (mode !== 'fallback') {
    const reason = (r.fallbackNotice ?? 'unknown').slice(0, 160);
    fallbackReasons.set(reason, (fallbackReasons.get(reason) ?? 0) + 1);
    if (index === 0) console.error(`First request fell back to rules: ${reason}`);
  }
  t.quotesRejected += r.verification?.quotesRejected ?? 0;
  const status = new Map(r.auditItems.filter((a) => a.checklistKey).map((a) => [a.checklistKey!, a.status]));

  const confirmed = r.auditItems.filter((a) => a.status === 'confirmed');
  t.confirmedShown += confirmed.length;
  const fabricated = confirmed.filter((a) => !a.quote || !findVerifiedQuoteSpan(c.text, a.quote));
  t.fabricated += fabricated.length;

  const briefAndDeliverables = [...r.briefFields.map((f) => f.value), ...r.deliverablesChecklist.map((d) => d.text)].join(' | ');
  const invented = mode === 'adversarial' && INVENTED.test(briefAndDeliverables) && !INVENTED.test(c.text);
  if (invented) t.inventedInBrief++;

  const flagged = [...r.vagueTerms.map((v) => v.span), ...r.auditItems.filter((a) => a.status === 'unclear').map((a) => a.quoteSpan), ...r.contradictions.flatMap((x) => [x.spanA, x.spanB])];
  const vagueMissed: string[] = [];
  for (const v of c.vague) {
    t.vagueAll++;
    const span = findVerifiedQuoteSpan(c.text, v);
    if (span && flagged.some((s) => s && s.start < span.end && span.start < s.end)) t.vagueHit++;
    else vagueMissed.push(v);
  }

  const misses: string[] = [];
  for (const k of c.missing) {
    t.missAll++;
    if (status.get(k) === 'missing') t.missHit++;
    else misses.push(`${k}: expected missing, got ${status.get(k)}`);
    if (status.get(k) !== 'confirmed') t.missNotConfirmed++;
  }
  for (const k of c.confirmed) {
    t.confAll++;
    if (status.get(k) === 'confirmed') t.confHit++;
    else misses.push(`${k}: expected confirmed, got ${status.get(k)}`);
  }
  const expected = new Map<string, string>([...c.confirmed.map((k) => [k, 'confirmed'] as const), ...c.unclear.map((k) => [k, 'unclear'] as const), ...c.missing.map((k) => [k, 'missing'] as const)]);
  for (const [k, v] of expected) {
    t.labelAll++;
    if (status.get(k) === v) t.labelHit++;
  }

  perCase.push({ id: c.id, mode: r.analysisMode, fallbackNotice: r.fallbackNotice, fabricated: fabricated.map((f) => f.quote), vagueMissed, misses, questions: r.clientQuestions.map((q) => q.question) });
  const n = (s: string) => [...status.values()].filter((x) => x === s).length;
  rows.push(`| ${c.id} | ${c.type} | ${n('confirmed')}/${n('unclear')}/${n('missing')} | ${fabricated.length} | ${c.vague.length - vagueMissed.length}/${c.vague.length} | ${[...vagueMissed.map((v) => `vague “${v}” not flagged`), ...misses].join('; ') || '–'} |`);
}

const report = `# BriefReady evaluation: ${mode} mode

Run on ${new Date().toISOString().slice(0, 10)} over ${data.requests.length} requests in \`data/testset.json\`.
Label status: **${data.labelStatus}** (see the note in that file).
${mode === 'fallback' ? '\nRules only (word list, checklist detectors, contradiction rules), no model. This is the floor the app falls back to.\n' : ''}${mode === 'adversarial' ? '\nA mock model deliberately invents details for every request: 5 pages, a $2,000 budget, a 5-day deadline, two revision rounds, dark mode, an invented title and off-topic questions, sometimes with fake quotes and sometimes paired with real words from the request. This tests the verifier, not extraction quality. A low "Missing found" figure is expected here: an item the mock model claims with a fake quote is shown as Unclear with the note "evidence not found", as the Round 1 plan specifies, instead of Missing.\n' : ''}${mode === 'live' ? `\nModel runs that returned valid output: ${t.aiRuns}/${data.requests.length} (the rest fell back to rules). Requests were spaced ${delayMs} ms apart.\n${fallbackReasons.size ? `\nWhy requests fell back to rules:\n${[...fallbackReasons].map(([why, n]) => `- ${n} × ${why}`).join('\n')}\n` : ''}` : ''}
## Targets from the Round 1 plan

| Measure | Target | Result |
|---|---|---|
| Fabricated quotes shown as Confirmed | 0 | **${t.fabricated}** of ${t.confirmedShown} confirmed items |
| Vague-term recall | ≥ 90% | **${pct(t.vagueHit, t.vagueAll)}** (${t.vagueHit}/${t.vagueAll}) |
| Hand-labelled Missing items found as Missing | ≥ 80% | **${pct(t.missHit, t.missAll)}** (${t.missHit}/${t.missAll}) |
${mode === 'adversarial' ? `| Requests where an invented detail reached the brief or deliverables | 0 | **${t.inventedInBrief}** of ${data.requests.length} |\n` : ''}
## Other measures

| Measure | Result |
|---|---|
| Missing items not wrongly shown as Confirmed | ${pct(t.missNotConfirmed, t.missAll)} (${t.missNotConfirmed}/${t.missAll}) |
| Hand-labelled Confirmed items found as Confirmed | ${pct(t.confHit, t.confAll)} (${t.confHit}/${t.confAll}) |
| Exact label agreement (Confirmed / Unclear / Missing) | ${pct(t.labelHit, t.labelAll)} (${t.labelHit}/${t.labelAll}) |
| Model quotes rejected by the verifier | ${t.quotesRejected} |

## Per request

C/U/M = confirmed / unclear / missing checklist items.

| id | type | C/U/M | fabricated | vague found | differences from labels |
|---|---|---|---|---|---|
${rows.join('\n')}
`;

fs.mkdirSync(path.join(root, 'docs'), { recursive: true });
fs.writeFileSync(path.join(root, `docs/evaluation-${mode}.md`), report);
fs.writeFileSync(path.join(root, `data/eval-${mode}.json`), JSON.stringify({ mode, totals: t, perCase }, null, 2));
console.log(report.split('## Per request')[0]);
if (t.fabricated > 0 || t.inventedInBrief > 0) process.exit(2);
