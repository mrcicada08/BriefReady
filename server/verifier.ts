import {
  MAX_CLIENT_QUESTIONS,
  TBC_LITERAL,
  type AuditItem,
  type BriefAnalysisResult,
  type BriefFieldKey,
  type ClientQuestion,
  type DeliverableChecklistItem,
  type DraftBriefField,
  type ProjectType,
  type QuestionPriority,
  type RequirementCategory,
  type RequirementStatus,
  type TextSpan,
  type VagueTermFlag,
} from '../src/types/brief.ts';
import { SCOPING_CHECKLISTS } from './checklists.ts';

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
}

export interface RawModelDeliverable {
  text: string;
  quote?: string;
}

export interface RawModelQuestion {
  question: string;
  priority: QuestionPriority;
  reason: string;
}

export interface RawModelAnalysis {
  projectTitle: string;
  checklistMatches: RawModelChecklistMatch[];
  extraItems?: RawModelExtraItem[];
  vagueTerms?: RawModelVagueTerm[];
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
  return trimmed;
}

/**
 * Verifies that a quoted phrase genuinely appears in the original request text,
 * ignoring case, extra whitespace, and curly vs. straight quotes.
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

interface VaguePatternSpec {
  pattern: RegExp;
  label: string;
  reason: string;
}

const VAGUE_TERM_PATTERNS: VaguePatternSpec[] = [
  {
    pattern: /\bmodern\b/gi,
    label: 'modern',
    reason: 'modern: subjective visual style; ask for 2–3 reference examples',
  },
  {
    pattern: /\bsimple\b/gi,
    label: 'simple',
    reason: 'simple: hides page count and feature boundaries; ask for an explicit list',
  },
  {
    pattern: /\bquickly\b|\bquick\b/gi,
    label: 'quickly',
    reason: 'quickly: no calendar date given; ask for a concrete target deadline',
  },
  {
    pattern: /\basap\b|\bas soon as possible\b/gi,
    label: 'ASAP',
    reason: 'ASAP: no date given; ask for a concrete deadline',
  },
  {
    pattern: /\bsoon\b|\burgent\b|\bfast\b/gi,
    label: 'soon / urgent',
    reason: 'unquantified timeline; ask for an exact launch date and milestones',
  },
  {
    pattern: /\bclean\b|\bsleek\b|\bnice\b|\bfresh\b|\bminimal(?:ist)?\b|\bprofessional\b/gi,
    label: 'subjective aesthetic',
    reason: 'subjective aesthetic term; request visual references or brand guidelines',
  },
  {
    pattern: /\buser[- ]friendly\b|\bintuitive\b|\bseamless\b|\beasy to use\b/gi,
    label: 'subjective UX',
    reason: 'unmeasurable UX wording; clarify exact user flows and acceptance criteria',
  },
  {
    pattern: /\betc\.?(?=\s|$|[),;])|\band more\b|\band stuff\b|\band so on\b|\bsimilar features\b/gi,
    label: 'open-ended list',
    reason: 'open-ended scope phrase; enumerate every included item to prevent scope creep',
  },
  {
    pattern: /\bflexible\b|\bscalable\b|\brobust\b/gi,
    label: 'unbounded requirement',
    reason: 'unbounded technical adjective; define concrete capacity or change needs',
  },
  {
    pattern: /\baffordable\b|\bcheap\b|\breasonable\b|\bbudget[- ]friendly\b/gi,
    label: 'unquantified budget',
    reason: 'no price range given; ask for an explicit budget figure',
  },
  {
    pattern: /\bbasic\b|\bstandard\b|\btypical\b|\bseveral\b|\bvarious\b|\ba few\b/gi,
    label: 'indefinite scope',
    reason: 'indefinite quantity or baseline; confirm exact numbers and required items',
  },
];

function spansOverlap(a: TextSpan | null, b: TextSpan | null): boolean {
  if (!a || !b) return false;
  return a.start < b.end && b.start < a.end;
}

const PRIORITY_ORDER: Record<QuestionPriority, number> = {
  high: 0,
  medium: 1,
  low: 2,
};

export function buildVerifiedAnalysis(
  sourceText: string,
  projectType: ProjectType,
  raw: RawModelAnalysis,
): BriefAnalysisResult {
  const checklist = SCOPING_CHECKLISTS[projectType];
  const rawMatchMap = new Map<string, RawModelChecklistMatch>();

  for (const m of raw.checklistMatches ?? []) {
    if (m && typeof m.checklistKey === 'string' && !rawMatchMap.has(m.checklistKey)) {
      rawMatchMap.set(m.checklistKey, m);
    }
  }

  const auditItems: AuditItem[] = [];
  const briefFieldsMap = new Map<BriefFieldKey, DraftBriefField>();

  // 1. Deterministically walk the fixed scoping checklist for this project type.
  //    Server code owns Missing classification and enforces verbatim quote verification.
  for (const spec of checklist) {
    const match = rawMatchMap.get(spec.key);
    const span = findVerifiedQuoteSpan(sourceText, match?.quote);
    const verbatimQuote = span ? sourceText.slice(span.start, span.end) : null;

    let finalStatus: RequirementStatus = 'missing';
    let finalOrigin: 'client' | 'tool' = 'tool';
    let verificationNote: string | null = null;
    let reason: string | null = spec.missingReason;
    let summary = 'Not mentioned in the pasted request.';

    if (match) {
      if (match.proposedStatus === 'confirmed') {
        if (span && verbatimQuote) {
          finalStatus = 'confirmed';
          finalOrigin = 'client';
          summary = match.summary?.trim() || verbatimQuote;
          reason = null;
        } else {
          // Rule: A Confirmed item whose quote cannot be found is downgraded to Unclear
          // with the note "evidence not found".
          finalStatus = 'unclear';
          finalOrigin = 'tool';
          summary = match.summary?.trim() || spec.label;
          verificationNote = 'evidence not found';
          reason =
            'The model proposed this as confirmed, but the cited wording does not appear in the client request.';
        }
      } else if (match.proposedStatus === 'unclear') {
        if (span && verbatimQuote) {
          finalStatus = 'unclear';
          finalOrigin = 'client';
          summary = match.summary?.trim() || verbatimQuote;
          reason = match.reason?.trim() || 'Mentioned in ambiguous terms; clarify before starting.';
        } else {
          // Unclear checklist item with no verifiable phrase in text -> Missing
          finalStatus = 'missing';
          finalOrigin = 'tool';
          summary = 'Not mentioned in the pasted request.';
          verificationNote = 'evidence not found';
          reason = spec.missingReason;
        }
      } else {
        finalStatus = 'missing';
        finalOrigin = 'tool';
        summary = 'Not mentioned in the pasted request.';
        reason = match.reason?.trim() || spec.missingReason;
      }
    }

    auditItems.push({
      id: `chk-${spec.key}`,
      checklistKey: spec.key,
      briefFieldKey: spec.briefFieldKey,
      category: spec.category,
      label: spec.label,
      summary,
      status: finalStatus,
      origin: finalOrigin,
      quote: verbatimQuote,
      quoteSpan: span,
      reason,
      verificationNote,
      resolutionText: null,
    });

    // Brief field is populated ONLY when status is verified 'confirmed'.
    if (finalStatus === 'confirmed' && verbatimQuote) {
      briefFieldsMap.set(spec.briefFieldKey, {
        key: spec.briefFieldKey,
        label: spec.briefLabel,
        value: summary,
        isTbc: false,
        origin: 'client',
        sourceQuote: verbatimQuote,
      });
    } else {
      briefFieldsMap.set(spec.briefFieldKey, {
        key: spec.briefFieldKey,
        label: spec.briefLabel,
        value: TBC_LITERAL,
        isTbc: true,
        origin: 'tool',
        sourceQuote: null,
      });
    }
  }

  // 2. Verify any additional extracted items beyond the 10 fixed checklist dimensions.
  const extraItems = Array.isArray(raw.extraItems) ? raw.extraItems.slice(0, 8) : [];
  extraItems.forEach((item, idx) => {
    if (!item || !item.label?.trim()) return;
    const span = findVerifiedQuoteSpan(sourceText, item.quote);
    const verbatimQuote = span ? sourceText.slice(span.start, span.end) : null;

    // Skip duplicate spans already covered with identical label
    const isDuplicate = auditItems.some(
      (existing) =>
        existing.label.toLowerCase() === item.label.trim().toLowerCase() &&
        existing.quote === verbatimQuote,
    );
    if (isDuplicate) return;

    if (item.proposedStatus === 'confirmed') {
      if (span && verbatimQuote) {
        auditItems.push({
          id: `ext-${idx + 1}`,
          checklistKey: null,
          briefFieldKey: null,
          category: item.category || 'feature',
          label: item.label.trim(),
          summary: item.summary?.trim() || verbatimQuote,
          status: 'confirmed',
          origin: 'client',
          quote: verbatimQuote,
          quoteSpan: span,
          reason: null,
          verificationNote: null,
          resolutionText: null,
        });
      } else {
        auditItems.push({
          id: `ext-${idx + 1}`,
          checklistKey: null,
          briefFieldKey: null,
          category: item.category || 'feature',
          label: item.label.trim(),
          summary: item.summary?.trim() || item.label.trim(),
          status: 'unclear',
          origin: 'tool',
          quote: null,
          quoteSpan: null,
          reason: 'Proposed as confirmed, but the cited phrase could not be verified in the client text.',
          verificationNote: 'evidence not found',
          resolutionText: null,
        });
      }
    } else if (span && verbatimQuote) {
      auditItems.push({
        id: `ext-${idx + 1}`,
        checklistKey: null,
        briefFieldKey: null,
        category: item.category || 'decision',
        label: item.label.trim(),
        summary: item.summary?.trim() || verbatimQuote,
        status: 'unclear',
        origin: 'client',
        quote: verbatimQuote,
        quoteSpan: span,
        reason: item.reason?.trim() || 'Ambiguous wording requires client clarification.',
        verificationNote: null,
        resolutionText: null,
      });
    }
  });

  // 3. Verify AI-flagged vague terms + run deterministic word-list sweep to catch any missed ones.
  const verifiedVagueTerms: VagueTermFlag[] = [];
  for (const vt of raw.vagueTerms ?? []) {
    if (!vt?.term?.trim()) continue;
    const span =
      findVerifiedQuoteSpan(sourceText, vt.quote) ?? findVerifiedQuoteSpan(sourceText, vt.term);
    if (!span) continue; // Only flag phrases genuinely present in the pasted request
    const verbatim = sourceText.slice(span.start, span.end);
    if (verifiedVagueTerms.some((existing) => spansOverlap(existing.span, span))) continue;
    verifiedVagueTerms.push({
      id: `vague-ai-${verifiedVagueTerms.length + 1}`,
      term: vt.term.trim(),
      quote: verbatim,
      reason: vt.reason?.trim() || `${verbatim}: subjective or open-ended wording; clarify before quoting`,
      span,
      origin: 'tool',
    });
  }

  for (const spec of VAGUE_TERM_PATTERNS) {
    spec.pattern.lastIndex = 0;
    let regexMatch: RegExpExecArray | null;
    while ((regexMatch = spec.pattern.exec(sourceText)) !== null) {
      const span: TextSpan = {
        start: regexMatch.index,
        end: regexMatch.index + regexMatch[0].length,
      };
      if (verifiedVagueTerms.some((existing) => spansOverlap(existing.span, span))) {
        continue;
      }
      const verbatim = sourceText.slice(span.start, span.end);
      verifiedVagueTerms.push({
        id: `vague-sweep-${verifiedVagueTerms.length + 1}`,
        term: verbatim,
        quote: verbatim,
        reason: spec.reason.includes(':') ? spec.reason : `${verbatim}: ${spec.reason}`,
        span,
        origin: 'tool',
      });
    }
  }

  verifiedVagueTerms.sort((a, b) => (a.span?.start ?? 0) - (b.span?.start ?? 0));

  // 4. Build Confirmed-Only Deliverables Checklist strictly from verified quotes.
  const deliverablesChecklist: DeliverableChecklistItem[] = [];
  const seenDeliverables = new Set<string>();

  for (const deliv of raw.confirmedDeliverables ?? []) {
    if (!deliv?.text?.trim()) continue;
    const span = findVerifiedQuoteSpan(sourceText, deliv.quote);
    if (!span) continue; // Strictly reject any deliverable without verifiable client text
    const text = deliv.text.trim();
    const key = text.toLowerCase();
    if (seenDeliverables.has(key)) continue;
    seenDeliverables.add(key);
    deliverablesChecklist.push({
      id: `deliv-${deliverablesChecklist.length + 1}`,
      text,
      checked: false,
      origin: 'client',
      sourceQuote: sourceText.slice(span.start, span.end),
    });
  }

  // Fallback: if no explicit confirmedDeliverables survived verification, seed from verified confirmed deliverable/feature audit items
  if (deliverablesChecklist.length === 0) {
    for (const item of auditItems) {
      if (
        item.status === 'confirmed' &&
        item.quote &&
        (item.category === 'deliverable' || item.category === 'feature')
      ) {
        const key = item.summary.toLowerCase();
        if (seenDeliverables.has(key)) continue;
        seenDeliverables.add(key);
        deliverablesChecklist.push({
          id: `deliv-${deliverablesChecklist.length + 1}`,
          text: item.summary,
          checked: false,
          origin: 'client',
          sourceQuote: item.quote,
        });
      }
    }
  }

  // 5. Prioritized Client Questions — capped at 7, sorted High -> Medium -> Low.
  const clientQuestions: ClientQuestion[] = [];
  const seenQuestions = new Set<string>();

  for (const q of raw.clientQuestions ?? []) {
    if (!q?.question?.trim()) continue;
    const cleaned = q.question.trim();
    const normKey = cleaned.toLowerCase().replace(/[^a-z0-9]/g, '');
    if (seenQuestions.has(normKey)) continue;
    seenQuestions.add(normKey);
    const priority: QuestionPriority =
      q.priority === 'high' || q.priority === 'medium' || q.priority === 'low'
        ? q.priority
        : 'medium';
    clientQuestions.push({
      id: `q-${clientQuestions.length + 1}`,
      question: cleaned,
      priority,
      reason: q.reason?.trim() || 'Resolves an open scope decision before work starts.',
      included: true,
      origin: 'tool',
    });
  }

  // If the model returned fewer than 3 questions while there are still Missing items, fill from checklist fallbacks
  if (clientQuestions.length < 4) {
    for (const spec of checklist) {
      if (clientQuestions.length >= MAX_CLIENT_QUESTIONS) break;
      const corresponding = auditItems.find((a) => a.checklistKey === spec.key);
      if (corresponding && corresponding.status !== 'confirmed') {
        const normKey = spec.fallbackQuestion.toLowerCase().replace(/[^a-z0-9]/g, '');
        if (!seenQuestions.has(normKey)) {
          seenQuestions.add(normKey);
          clientQuestions.push({
            id: `q-fallback-${spec.key}`,
            question: spec.fallbackQuestion,
            priority: spec.fallbackPriority,
            reason: `Clarifies ${spec.label.toLowerCase()} (${corresponding.status}).`,
            included: true,
            origin: 'tool',
          });
        }
      }
    }
  }

  clientQuestions.sort((a, b) => PRIORITY_ORDER[a.priority] - PRIORITY_ORDER[b.priority]);
  const cappedQuestions = clientQuestions.slice(0, MAX_CLIENT_QUESTIONS);

  const briefFields = checklist.map((spec) => briefFieldsMap.get(spec.briefFieldKey)!);

  return {
    projectType,
    projectTitle: raw.projectTitle?.trim() || `${projectType.charAt(0).toUpperCase() + projectType.slice(1)} Project Brief`,
    originalRequest: sourceText,
    analyzedAt: new Date().toISOString(),
    auditItems,
    vagueTerms: verifiedVagueTerms,
    briefFields,
    deliverablesChecklist,
    clientQuestions: cappedQuestions,
  };
}
