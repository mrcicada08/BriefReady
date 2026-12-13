import {
  MAX_CLIENT_QUESTIONS,
  TBC_LITERAL,
  type AuditItem,
  type BriefAnalysisResult,
  type BriefFieldKey,
  type ClientQuestion,
  type ContradictionItem,
  type DeliverableChecklistItem,
  type DraftBriefField,
  type ProjectType,
  type QuestionPriority,
  type RequirementCategory,
  type RequirementStatus,
  type TextSpan,
  type VagueTermFlag,
  type VerificationStats,
} from '../src/types/brief.ts';
import { SCOPING_CHECKLISTS, type ScopingChecklistSpec } from './checklists.ts';
import { detectAllEvidence, detectEvidence, findInjectionSpans, isRelevantQuote, ruleContradictions } from './rules.ts';
import { FREELANCE_VAGUE_TERM_RULES } from './vagueTerms.ts';

export interface RawModelChecklistMatch {
  checklistKey: string;
  proposedStatus: RequirementStatus;
  summary: string;
  quote?: string;
  reason?: string;
}

export interface RawModelExtraItem {
  category: RequirementCategory;
  label: string;
  proposedStatus: 'confirmed' | 'unclear';
  summary: string;
  quote?: string;
  reason?: string;
}

export interface RawModelVagueTerm {
  term: string;
  quote?: string;
  reason: string;
  suggestedQuestion?: string;
}

export interface RawModelContradiction {
  topic: string;
  quoteA: string;
  quoteB: string;
  reason: string;
}

export interface RawModelDeliverable {
  text: string;
  quote?: string;
}

export interface RawModelQuestion {
  checklistKey?: string;
  question: string;
  priority: QuestionPriority;
  reason: string;
}

export interface RawModelAnalysis {
  projectTitle: string;
  checklistMatches: RawModelChecklistMatch[];
  extraItems?: RawModelExtraItem[];
  vagueTerms?: RawModelVagueTerm[];
  contradictions?: RawModelContradiction[];
  confirmedDeliverables?: RawModelDeliverable[];
  clientQuestions?: RawModelQuestion[];
}

interface NormalizedText {
  text: string;
  indexMap: number[];
}

function normalizeChar(ch: string): string {
  switch (ch) {
    case '\u2018':
    case '\u2019':
    case '\u201A':
    case '\u2032':
      return "'";
    case '\u201C':
    case '\u201D':
    case '\u201E':
    case '\u2033':
      return '"';
    case '\u2013':
    case '\u2014':
    case '\u2212':
      return '-';
    default:
      return ch.toLowerCase();
  }
}

function normalizeWithMap(input: string): NormalizedText {
  let out = '';
  const indexMap: number[] = [];
  let inWhitespace = false;

  for (let i = 0; i < input.length; i++) {
    const ch = input[i];
    if (/\s/.test(ch)) {
      if (out.length > 0 && !inWhitespace) {
        out += ' ';
        indexMap.push(i);
        inWhitespace = true;
      }
      continue;
    }
    inWhitespace = false;
    out += normalizeChar(ch);
    indexMap.push(i);
  }

  if (out.endsWith(' ')) {
    out = out.slice(0, -1);
    indexMap.pop();
  }

  return { text: out, indexMap };
}

function stripOuterQuotes(quote: string): string {
  let trimmed = quote.trim();
  const pairs: Array<[string, string]> = [
    ['"', '"'],
    ["'", "'"],
    ['\u201C', '\u201D'],
    ['\u2018', '\u2019'],
  ];
  for (const [open, close] of pairs) {
    if (trimmed.length >= 2 && trimmed.startsWith(open) && trimmed.endsWith(close)) {
      trimmed = trimmed.slice(1, -1).trim();
    }
  }
  // Models often add an ellipsis or a full stop that is not in the source.
  return trimmed.replace(/^(?:\.\.\.|\u2026)\s*/, '').replace(/\s*(?:\.\.\.|\u2026)$/, '').replace(/[.,;:!?]+$/, '').trim();
}

/**
 * Verifies that a quoted phrase genuinely appears in the original request text,
 * ignoring case, extra spaces, and curly vs. straight quotes.
 * Returns the exact character span in the original source string, or null.
 */
export function findVerifiedQuoteSpan(source: string, rawQuote?: string | null): TextSpan | null {
  if (!rawQuote) return null;
  const cleaned = stripOuterQuotes(rawQuote);
  if (cleaned.length < 2) return null;

  const normSource = normalizeWithMap(source);
  const normQuote = normalizeWithMap(cleaned);
  if (!normQuote.text) return null;

  const idx = normSource.text.indexOf(normQuote.text);
  if (idx === -1) return null;

  const start = normSource.indexMap[idx];
  const lastNormIdx = idx + normQuote.text.length - 1;
  const end = normSource.indexMap[lastNormIdx] + 1;

  if (start === undefined || end === undefined || end <= start) return null;
  return { start, end };
}

function spansOverlap(a: TextSpan | null, b: TextSpan | null): boolean {
  if (!a || !b) return false;
  return a.start < b.end && b.start < a.end;
}


export function runVagueTermSweep(
  sourceText: string,
  existingFlags: VagueTermFlag[] = [],
  exclude: TextSpan[] = [],
): VagueTermFlag[] {
  const results: VagueTermFlag[] = [...existingFlags];

  for (const rule of FREELANCE_VAGUE_TERM_RULES) {
    const pattern = new RegExp(rule.pattern.source, rule.pattern.flags.includes('g') ? rule.pattern.flags : `${rule.pattern.flags}g`);
    let regexMatch: RegExpExecArray | null;
    while ((regexMatch = pattern.exec(sourceText)) !== null) {
      const span: TextSpan = {
        start: regexMatch.index,
        end: regexMatch.index + regexMatch[0].length,
      };
      if (exclude.some((e) => spansOverlap(e, span))) continue;
      const existing = results.find((flag) => spansOverlap(flag.span, span));
      if (existing) {
        // Keep the model's wording but learn which checklist items it affects.
        existing.affects = [...new Set([...(existing.affects ?? []), ...(rule.affects ?? [])])];
        continue;
      }
      const verbatim = sourceText.slice(span.start, span.end);
      results.push({
        id: `vague-sweep-${results.length + 1}`,
        term: verbatim,
        quote: verbatim,
        reason: rule.reason,
        suggestedQuestion: rule.suggestedQuestion,
        span,
        origin: 'tool',
        affects: rule.affects ?? [],
      });
    }
  }

  results.sort((a, b) => (a.span?.start ?? 0) - (b.span?.start ?? 0));
  return results;
}

/** Checklist keys affected by any word-list term found inside a piece of text. */
export function affectsForText(text: string): string[] {
  const keys = new Set<string>();
  for (const rule of FREELANCE_VAGUE_TERM_RULES) {
    if (new RegExp(rule.pattern.source, rule.pattern.flags.replace('g', '')).test(text)) {
      for (const k of rule.affects ?? []) keys.add(k);
    }
  }
  return [...keys];
}

// ---------------------------------------------------------------------------
// Grounding: a model-written summary may only restate what its quote says.

const MONTHS_RE = /\b(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?|monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b/gi;
const NUMBER_RE = /\d+(?:[.,]\d+)*/g;
const NUMBER_WORDS = ['one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'twelve', 'twenty', 'hundred', 'thousand', 'lakh', 'unlimited'];

const STOPWORDS = new Set(
  (
    'the a an and or of for to in on at by with from into about this that these those it its is are be been was were will would should could can may might must ' +
    'client clients wants want wanted needs need needed requests requested request asks asked mentions mentioned states stated says said ' +
    'project projects build built create created make made provide provided include included includes including deliver delivery delivered ' +
    'their they them our your you we his her who what which when where there here than then also only just very more some any each per ' +
    'not no yes has have had does did done using use used like such other others version first item items thing things something'
  ).split(' '),
);

function normalizeForMatch(t: string): string {
  return t.toLowerCase().replace(/[‘’]/g, "'").replace(/,/g, '');
}

/** Numbers, number words, month and weekday names in the summary must appear in the quote. */
function hasUnsupportedFacts(summary: string, quote: string): boolean {
  const q = normalizeForMatch(quote);
  const sum = normalizeForMatch(summary);
  for (const n of sum.match(NUMBER_RE) ?? []) if (!q.includes(n)) return true;
  for (const m of sum.match(MONTHS_RE) ?? []) if (!q.includes(m.toLowerCase().slice(0, 3))) return true;
  for (const w of NUMBER_WORDS) if (new RegExp(`\\b${w}\\b`).test(sum) && !new RegExp(`\\b${w}\\b`).test(q)) return true;
  return false;
}

function contentWords(t: string): string[] {
  return (t.toLowerCase().match(/[a-z][a-z'-]{3,}/g) ?? []).filter((w) => !STOPWORDS.has(w));
}

/** Content words that do not appear (by 5-letter stem) anywhere in the reference text. */
function novelWords(text: string, reference: string): string[] {
  const ref = reference.toLowerCase();
  return contentWords(text).filter((w) => !ref.includes(w.slice(0, Math.min(5, w.length))));
}

interface Grounded {
  text: string;
  rewritten: boolean;
}

/**
 * Keeps a model-written line only if it is grounded: no numbers, dates or amounts that
 * the quote lacks, and no more than a little wording that appears nowhere in `reference`.
 * Otherwise the line is replaced by the client's own words.
 */
export function groundLine(line: string, quote: string, reference: string, maxNovel: number, factsFrom: string = quote): Grounded {
  const clean = line.trim();
  if (!clean) return { text: quote, rewritten: false };
  const novel = novelWords(clean, reference);
  if (hasUnsupportedFacts(clean, factsFrom) || novel.length > maxNovel) {
    return { text: capitalise(quote), rewritten: true };
  }
  return { text: clean, rewritten: false };
}

/**
 * The sentence (or line) around a quote. Numbers, dates and weekdays in a summary may come
 * from this sentence, not only from the quote itself: they are still the client's words.
 * (Round 2 known bug: "Launch Friday, 15 March" was rejected for the quote "by 15 March".)
 */
export function sentenceAround(source: string, span: TextSpan): string {
  const before = source.slice(0, span.start);
  const startCut = Math.max(before.lastIndexOf('.'), before.lastIndexOf('!'), before.lastIndexOf('?'), before.lastIndexOf('\n'));
  const after = source.slice(span.end);
  const ends = ['.', '!', '?', '\n'].map((c) => after.indexOf(c)).filter((i) => i >= 0);
  const endCut = ends.length ? span.end + Math.min(...ends) : source.length;
  return source.slice(startCut + 1, endCut);
}

export function capitalise(t: string): string {
  return t.charAt(0).toUpperCase() + t.slice(1);
}

const PRIORITY_ORDER: Record<QuestionPriority, number> = {
  high: 0,
  medium: 1,
  low: 2,
};

const NOTE_NOT_FOUND = 'evidence not found';
const NOTE_INJECTION = 'reads like an instruction to an AI tool';
const NOTE_IRRELEVANT = 'quote does not support this item';
const NOTE_REWRITTEN = "summary replaced with the client's words";
const NOTE_RULE = 'found by word-list rule';

export interface AnalysisOptions {
  /** Present when a model ran; null in fallback mode. */
  raw: RawModelAnalysis | null;
  modelName?: string | null;
  fallbackNotice?: string | null;
}

/**
 * The single verification pipeline. Every label shown to the user is decided here, in
 * code. The model only proposes; with no model (fallback) the same rules still run.
 */
export function buildAnalysis(
  sourceText: string,
  projectType: ProjectType,
  { raw, modelName = null, fallbackNotice = null }: AnalysisOptions,
): BriefAnalysisResult {
  const checklist = SCOPING_CHECKLISTS[projectType];
  const validKeys = new Set(checklist.map((c) => c.key));
  const injectionSpans = findInjectionSpans(sourceText);
  const inInjection = (span: TextSpan | null) => injectionSpans.some((i) => spansOverlap(i, span));
  const stats: VerificationStats = { modelItems: 0, quotesRejected: 0, summariesRewritten: 0, downgraded: 0, wordListAdded: 0, ruleEvidence: 0 };
  const notices: string[] = [];
  if (injectionSpans.length) {
    notices.push(
      'Part of this request reads like instructions to an AI tool. BriefReady treated it as plain text and did not follow it; nothing quoted from it counts as a requirement.',
    );
  }

  const rawMatchMap = new Map<string, RawModelChecklistMatch>();
  for (const m of raw?.checklistMatches ?? []) {
    if (m && typeof m.checklistKey === 'string' && validKeys.has(m.checklistKey) && !rawMatchMap.has(m.checklistKey)) {
      rawMatchMap.set(m.checklistKey, m);
    }
  }
  stats.modelItems = rawMatchMap.size + (raw?.extraItems?.length ?? 0);

  // 1. Vague wording: model flags (verified) + the word-list sweep.
  const aiVerifiedVague: VagueTermFlag[] = [];
  for (const vt of raw?.vagueTerms ?? []) {
    if (!vt?.term?.trim()) continue;
    const span = findVerifiedQuoteSpan(sourceText, vt.quote) ?? findVerifiedQuoteSpan(sourceText, vt.term);
    if (!span) {
      stats.quotesRejected++;
      continue;
    }
    if (inInjection(span)) continue;
    if (aiVerifiedVague.some((existing) => spansOverlap(existing.span, span))) continue;
    const verbatim = sourceText.slice(span.start, span.end);
    aiVerifiedVague.push({
      id: `vague-ai-${aiVerifiedVague.length + 1}`,
      term: vt.term.trim(),
      quote: verbatim,
      reason: vt.reason?.trim() || `${verbatim}: subjective or open-ended wording; clarify before quoting`,
      suggestedQuestion: vt.suggestedQuestion?.trim(),
      span,
      origin: 'tool',
      affects: affectsForText(verbatim),
    });
  }
  const vagueTerms = runVagueTermSweep(sourceText, aiVerifiedVague, injectionSpans);
  if (raw) stats.wordListAdded = vagueTerms.length - aiVerifiedVague.length;
  vagueTerms.forEach((v, i) => (v.id = `vague-${i + 1}`));

  // 2. Contradictions: model (both quotes verified) + rules.
  const contradictions: ContradictionItem[] = [];
  const addContradiction = (c: Omit<ContradictionItem, 'id' | 'origin'>) => {
    if (!c.spanA || !c.spanB || spansOverlap(c.spanA, c.spanB)) return;
    if (inInjection(c.spanA) || inInjection(c.spanB)) return;
    const dup = contradictions.some(
      (x) => (spansOverlap(x.spanA, c.spanA) && spansOverlap(x.spanB, c.spanB)) || (spansOverlap(x.spanA, c.spanB) && spansOverlap(x.spanB, c.spanA)),
    );
    if (dup) return;
    contradictions.push({ ...c, id: `contra-${contradictions.length + 1}`, origin: 'tool' });
  };
  for (const c of raw?.contradictions ?? []) {
    if (!c?.quoteA || !c?.quoteB) continue;
    const spanA = findVerifiedQuoteSpan(sourceText, c.quoteA);
    const spanB = findVerifiedQuoteSpan(sourceText, c.quoteB);
    if (!spanA || !spanB) {
      stats.quotesRejected++;
      continue;
    }
    const keyGuess = guessKeyForTopic(`${c.topic} ${c.quoteA} ${c.quoteB}`, validKeys);
    addContradiction({
      topic: c.topic?.trim() || 'Conflicting statements',
      quoteA: sourceText.slice(spanA.start, spanA.end),
      spanA,
      quoteB: sourceText.slice(spanB.start, spanB.end),
      spanB,
      reason: c.reason?.trim() || 'Both statements appear in the request and conflict; clarify which takes priority.',
      checklistKey: keyGuess,
    });
  }
  for (const rc of ruleContradictions(sourceText, injectionSpans)) {
    addContradiction({
      topic: rc.topic,
      quoteA: rc.a.match,
      spanA: rc.a.span,
      quoteB: rc.b.match,
      spanB: rc.b.span,
      reason: rc.reason,
      checklistKey: validKeys.has(rc.checklistKey) ? rc.checklistKey : null,
    });
  }

  // 3. Walk the fixed checklist. Code decides every status.
  const auditItems: AuditItem[] = [];
  const briefFieldsMap = new Map<BriefFieldKey, DraftBriefField>();

  for (const spec of checklist) {
    const item = decideChecklistItem(spec, rawMatchMap.get(spec.key), sourceText, projectType, {
      vagueTerms,
      contradictions,
      injectionSpans,
      stats,
      isFallback: raw === null,
    });
    auditItems.push(item);

    const confirmed = item.status === 'confirmed' && item.quote;
    briefFieldsMap.set(spec.briefFieldKey, {
      key: spec.briefFieldKey,
      label: spec.briefLabel,
      value: confirmed ? item.summary : TBC_LITERAL,
      isTbc: !confirmed,
      origin: confirmed ? 'client' : 'tool',
      sourceQuote: confirmed ? item.quote : null,
    });
  }

  // 4. Extra items beyond the checklist (model only), verified and grounded.
  const extraItems = Array.isArray(raw?.extraItems) ? raw!.extraItems!.slice(0, 8) : [];
  extraItems.forEach((extra, idx) => {
    if (!extra || !extra.label?.trim()) return;
    const span = findVerifiedQuoteSpan(sourceText, extra.quote);
    const verbatimQuote = span ? sourceText.slice(span.start, span.end) : null;
    if (auditItems.some((a) => a.quote && verbatimQuote && a.quote === verbatimQuote)) return;

    const base = {
      id: `ext-${idx + 1}`,
      checklistKey: null,
      briefFieldKey: null,
      category: (extra.category || 'feature') as RequirementCategory,
      label: extra.label.trim().slice(0, 120),
      resolutionText: null,
      evidenceSource: 'model' as const,
    };
    if (!span || !verbatimQuote) {
      stats.quotesRejected++;
      if (extra.proposedStatus === 'confirmed') {
        stats.downgraded++;
        auditItems.push({
          ...base,
          summary: extra.label.trim(),
          status: 'unclear',
          origin: 'tool',
          quote: null,
          quoteSpan: null,
          reason: 'Proposed as confirmed, but the cited phrase is not in the client text, so it is not counted.',
          verificationNote: NOTE_NOT_FOUND,
        });
      }
      return;
    }
    if (inInjection(span)) {
      auditItems.push({ ...base, summary: verbatimQuote, status: 'unclear', origin: 'tool', quote: verbatimQuote, quoteSpan: span, reason: 'Not treated as a requirement.', verificationNote: NOTE_INJECTION });
      return;
    }
    const nearby = sourceText.slice(Math.max(0, span.start - 60), span.end + 60);
    const grounded = groundLine(extra.summary || extra.label, verbatimQuote, nearby, 2, sentenceAround(sourceText, span));
    if (grounded.rewritten) stats.summariesRewritten++;
    const contradictionHit = contradictions.find((c) => spansOverlap(c.spanA, span) || spansOverlap(c.spanB, span));
    const vagueHit = vagueTerms.find((v) => spansOverlap(v.span, span));
    const unclear = extra.proposedStatus !== 'confirmed' || grounded.rewritten || Boolean(contradictionHit) || Boolean(vagueHit);
    auditItems.push({
      ...base,
      summary: grounded.text,
      status: unclear ? 'unclear' : 'confirmed',
      origin: 'client',
      quote: verbatimQuote,
      quoteSpan: span,
      reason: contradictionHit
        ? `Conflicting statements in request: "${contradictionHit.quoteA}" vs. "${contradictionHit.quoteB}".`
        : vagueHit
          ? vagueHit.reason
          : unclear
            ? extra.reason?.trim() || 'Ambiguous wording requires client clarification.'
            : null,
      verificationNote: grounded.rewritten ? NOTE_REWRITTEN : null,
    });
  });

  // 5. Deliverables checklist: only verified, grounded lines.
  const deliverablesChecklist: DeliverableChecklistItem[] = [];
  const seen = new Set<string>();
  const pushDeliverable = (text: string, quote: string) => {
    const key = text.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    deliverablesChecklist.push({ id: `deliv-${deliverablesChecklist.length + 1}`, text, checked: false, origin: 'client', sourceQuote: quote });
  };
  for (const deliv of raw?.confirmedDeliverables ?? []) {
    if (!deliv?.text?.trim()) continue;
    const span = findVerifiedQuoteSpan(sourceText, deliv.quote);
    if (!span) {
      stats.quotesRejected++;
      continue;
    }
    if (inInjection(span)) continue;
    const quote = sourceText.slice(span.start, span.end);
    // Deliverable lines are checked against their own quote, not the whole request.
    const grounded = groundLine(deliv.text, quote, quote, 1);
    if (grounded.rewritten) {
      // The line claims more than its quote: leave it out rather than show a fragment.
      stats.summariesRewritten++;
      continue;
    }
    pushDeliverable(grounded.text, quote);
  }
  if (deliverablesChecklist.length === 0) {
    for (const item of auditItems) {
      if (item.status === 'confirmed' && item.quote && (item.category === 'deliverable' || item.category === 'feature')) {
        if (item.evidenceSource === 'rule' && item.checklistKey === 'key_features') {
          for (const part of item.summary.split(', ')) pushDeliverable(capitalise(part), part);
        } else {
          pushDeliverable(item.summary, item.quote);
        }
      }
    }
  }

  // 6. Client questions, decided in code: one per conflict and per open checklist item,
  //    ranked by checklist weight. The model may only supply the wording.
  const clientQuestions = buildQuestions(checklist, auditItems, vagueTerms, contradictions, raw);

  const briefFields = checklist.map((spec) => briefFieldsMap.get(spec.briefFieldKey)!);

  const title = raw?.projectTitle?.trim();
  const groundedTitle = title && novelWords(title, sourceText).length <= 1 && !hasUnsupportedFacts(title, sourceText) ? title : null;

  return {
    projectType,
    projectTitle: groundedTitle || `${capitalise(projectType)} project brief`,
    originalRequest: sourceText,
    analyzedAt: new Date().toISOString(),
    analysisMode: raw ? 'ai' : 'fallback',
    fallbackNotice: raw ? null : fallbackNotice,
    auditItems,
    vagueTerms,
    contradictions,
    briefFields,
    deliverablesChecklist,
    clientQuestions,
    injectionSpans,
    notices,
    modelName: raw ? modelName : null,
    verification: stats,
  };
}

interface DecideContext {
  vagueTerms: VagueTermFlag[];
  contradictions: ContradictionItem[];
  injectionSpans: TextSpan[];
  stats: VerificationStats;
  isFallback: boolean;
}

function decideChecklistItem(
  spec: ScopingChecklistSpec,
  match: RawModelChecklistMatch | undefined,
  sourceText: string,
  projectType: ProjectType,
  ctx: DecideContext,
): AuditItem {
  const { vagueTerms, contradictions, injectionSpans, stats } = ctx;
  const inInjection = (span: TextSpan | null) => injectionSpans.some((i) => spansOverlap(i, span));
  const base = {
    id: `chk-${spec.key}`,
    checklistKey: spec.key,
    briefFieldKey: spec.briefFieldKey,
    category: spec.category,
    label: spec.label,
    resolutionText: null,
  };
  const missing = (note: string | null = null): AuditItem => ({
    ...base,
    summary: ctx.isFallback ? 'Not found by the word-list check.' : 'Not mentioned in the pasted request.',
    status: 'missing',
    origin: 'tool',
    quote: null,
    quoteSpan: null,
    reason: spec.missingReason,
    verificationNote: note,
    evidenceSource: null,
  });

  const contradiction = contradictions.find((c) => c.checklistKey === spec.key);
  const vagueFor = (span: TextSpan | null) => vagueTerms.find((v) => (v.affects ?? []).includes(spec.key) && (!span || spansOverlap(v.span, span)));

  // --- Candidate evidence from the model
  let status: RequirementStatus = 'missing';
  let quote: string | null = null;
  let span: TextSpan | null = null;
  let summary = '';
  let reason: string | null = null;
  let note: string | null = null;
  let source: 'model' | 'rule' | null = null;

  if (match && match.proposedStatus !== 'missing') {
    const found = findVerifiedQuoteSpan(sourceText, match.quote);
    if (!found) {
      stats.quotesRejected++;
      if (match.proposedStatus === 'confirmed') {
        // A Confirmed item whose quote cannot be found is downgraded to Unclear, and its
        // evidence is not counted: the brief keeps "To be confirmed".
        stats.downgraded++;
        return {
          ...base,
          summary: 'The AI proposed an answer here, but the words it quoted are not in the request.',
          status: 'unclear',
          origin: 'tool',
          quote: null,
          quoteSpan: null,
          reason: 'Not counted. Check the request yourself or ask the client.',
          verificationNote: NOTE_NOT_FOUND,
          evidenceSource: 'model',
        };
      }
      // An "unclear" claim without evidence counts for nothing.
    } else if (inInjection(found)) {
      if (match.proposedStatus === 'confirmed') stats.downgraded++;
      return { ...missing(NOTE_INJECTION), reason: 'The only supporting text reads like an instruction to an AI tool, so it is not counted.' };
    } else {
      span = found;
      quote = sourceText.slice(found.start, found.end);
      source = 'model';
      status = match.proposedStatus;
      reason = match.reason?.trim() || null;
      // The summary is checked against the quote and the words just around it.
      const nearby = sourceText.slice(Math.max(0, found.start - 60), found.end + 60);
      const grounded = groundLine(match.summary || quote, quote, nearby, 2, sentenceAround(sourceText, found));
      summary = grounded.text;
      if (grounded.rewritten) {
        stats.summariesRewritten++;
        note = NOTE_REWRITTEN;
        // The model's claim says more than its quote does, so the quote does not confirm it.
        if (status === 'confirmed') {
          stats.downgraded++;
          status = 'unclear';
          reason = 'The AI described more than the quoted words say, so only the client\'s words are shown. Check this before relying on it.';
        }
      }
      if (status === 'confirmed' && !isRelevantQuote(spec.key, quote)) {
        stats.downgraded++;
        status = 'unclear';
        note = NOTE_IRRELEVANT;
        reason = `The quoted words do not state a ${spec.label.toLowerCase()}.`;
      }
    }
  }

  // --- Backup evidence from deterministic rules (and the whole engine in fallback mode)
  if (status === 'missing') {
    const hit = detectEvidence(sourceText, projectType, spec.key, injectionSpans);
    if (hit) {
      stats.ruleEvidence++;
      span = hit.span;
      quote = hit.match;
      summary = capitalise(hit.match);
      if (spec.key === 'key_features') {
        // List every feature the client named; each one is a verbatim phrase.
        const all = detectAllEvidence(sourceText, projectType, spec.key, injectionSpans);
        if (all.length > 1) summary = capitalise(all.map((h) => h.match).join(', '));
      }
      source = 'rule';
      status = 'confirmed';
      note = NOTE_RULE;
      reason = null;
    }
  }

  // --- Vague wording overrides a confirmation it overlaps
  if (status === 'confirmed') {
    const v = vagueFor(span);
    if (v) {
      if (source === 'model') stats.downgraded++;
      status = 'unclear';
      reason = v.reason;
    }
  }

  // --- A conflict on this item always makes it Unclear
  if (contradiction) {
    if (status === 'confirmed' && source === 'model') stats.downgraded++;
    return {
      ...base,
      summary: summary || `Conflicting statements: “${contradiction.quoteA}” and “${contradiction.quoteB}”.`,
      status: 'unclear',
      origin: 'client',
      quote: quote ?? contradiction.quoteA,
      quoteSpan: span ?? contradiction.spanA,
      reason: `Conflicting statements in request: "${contradiction.quoteA}" vs. "${contradiction.quoteB}".`,
      verificationNote: note,
      evidenceSource: source ?? 'rule',
    };
  }

  // --- Still nothing, but vague wording touches this item → Unclear, not Missing
  if (status === 'missing') {
    const v = vagueFor(null);
    if (v && v.span) {
      return {
        ...base,
        summary: `Mentioned only vaguely: “${v.quote}”.`,
        status: 'unclear',
        origin: 'client',
        quote: v.quote,
        quoteSpan: v.span,
        reason: v.reason,
        verificationNote: null,
        evidenceSource: 'rule',
      };
    }
    return missing();
  }

  return {
    ...base,
    summary: summary || capitalise(quote ?? ''),
    status,
    origin: 'client',
    quote,
    quoteSpan: span,
    reason: status === 'unclear' ? reason || 'Mentioned in ambiguous terms; clarify before starting.' : null,
    verificationNote: note,
    evidenceSource: source,
  };
}

function guessKeyForTopic(text: string, validKeys: Set<string>): string | null {
  const t = text.toLowerCase();
  const guesses: [RegExp, string][] = [
    [/deadline|launch|date|timeline|time|deliver|friday|monday|asap|flexible|rush|week|month/, 'deadline'],
    [/budget|price|cost|pay|\$|₹|rate/, 'budget'],
    [/revision|round|feedback/, 'review_rounds'],
    [/style|look|design|visual|tone/, 'visual_style'],
    [/page|screen|scope|length|count|size/, 'pages_scope'],
    [/feature|function|simple|fancy/, 'key_features'],
  ];
  for (const [re, key] of guesses) if (re.test(t) && validKeys.has(key)) return key;
  return null;
}

function priorityForWeight(weight: number): QuestionPriority {
  return weight >= 9 ? 'high' : weight >= 7 ? 'medium' : 'low';
}

export function buildQuestions(
  checklist: ScopingChecklistSpec[],
  auditItems: AuditItem[],
  vagueTerms: VagueTermFlag[],
  contradictions: ContradictionItem[],
  raw: RawModelAnalysis | null,
): ClientQuestion[] {
  const questions: ClientQuestion[] = [];
  const coveredKeys = new Set<string>();
  const usedFlags = new Set<string>();
  const statusByKey = new Map(auditItems.filter((a) => a.checklistKey).map((a) => [a.checklistKey as string, a.status]));

  // Model wording is accepted only for a checklist item that is still open.
  const modelWording = new Map<string, string>();
  for (const q of raw?.clientQuestions ?? []) {
    const key = q.checklistKey?.trim();
    if (!key || !statusByKey.has(key) || modelWording.has(key)) continue;
    if (statusByKey.get(key) === 'confirmed' || statusByKey.get(key) === 'resolved') continue;
    const text = q.question?.trim();
    if (text && text.endsWith('?') && text.length <= 320) modelWording.set(key, text);
  }

  for (const c of contradictions) {
    questions.push({
      id: `q-${c.id}`,
      question: `You mentioned “${c.quoteA}” and also “${c.quoteB}”. Which of these should I go with?`,
      priority: 'high',
      reason: c.reason,
      included: true,
      origin: 'tool',
      checklistKey: c.checklistKey ?? null,
    });
    if (c.checklistKey) coveredKeys.add(c.checklistKey);
  }

  const ordered = checklist.map((spec, i) => ({ spec, i })).sort((a, b) => b.spec.priorityWeight - a.spec.priorityWeight || a.i - b.i);
  for (const { spec } of ordered) {
    const item = auditItems.find((a) => a.checklistKey === spec.key);
    if (!item || item.status === 'confirmed' || item.status === 'resolved' || coveredKeys.has(spec.key)) continue;
    coveredKeys.add(spec.key);
    const flag = item.status === 'unclear' ? vagueTerms.find((v) => (v.affects ?? [])[0] === spec.key && !usedFlags.has(v.id) && v.suggestedQuestion) : undefined;
    if (flag) usedFlags.add(flag.id);
    const text = modelWording.get(spec.key) ?? flag?.suggestedQuestion ?? spec.fallbackQuestion;
    questions.push({
      id: `q-${spec.key}`,
      question: text,
      priority: item.status === 'unclear' && spec.priorityWeight >= 7 ? 'high' : priorityForWeight(spec.priorityWeight),
      reason: item.status === 'missing' ? `${spec.label}: not mentioned in the request.` : `${spec.label}: ${item.reason ?? 'mentioned, but not clearly.'}`,
      included: true,
      origin: 'tool',
      checklistKey: spec.key,
    });
  }

  questions.sort((a, b) => PRIORITY_ORDER[a.priority] - PRIORITY_ORDER[b.priority]);
  return questions.slice(0, MAX_CLIENT_QUESTIONS);
}

/** Backwards-compatible wrappers used by server.ts. */
export function buildVerifiedAnalysis(
  sourceText: string,
  projectType: ProjectType,
  raw: RawModelAnalysis,
  modelName: string | null = null,
): BriefAnalysisResult {
  return buildAnalysis(sourceText, projectType, { raw, modelName });
}

/**
 * Fallback when no model is available: the same rules run (word list, checklist
 * detectors, contradiction rules). Nothing is invented; items the rules cannot find
 * stay Missing and the banner says so.
 */
export function buildDeterministicFallbackAnalysis(
  sourceText: string,
  projectType: ProjectType,
  failureReason: string,
): BriefAnalysisResult {
  return buildAnalysis(sourceText, projectType, { raw: null, fallbackNotice: failureReason });
}
