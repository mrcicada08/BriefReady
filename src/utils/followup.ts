// Follow-up mode, browser side: builds the (masked) request for /api/followup and merges
// the verified result back into the brief. Every new Confirmed line quotes the client's reply.
import {
  TBC_LITERAL,
  type AuditItem,
  type BriefAnalysisResult,
  type ClientReply,
  type ContradictionItem,
  type FollowUpRequest,
  type FollowUpResult,
  type TextSpan,
  type VagueTermFlag,
} from '../types/brief.ts';
import { findSimpleSpan } from './exporters.ts';
import { maskWithMap, restorePlaceholdersInText } from './pii.ts';

/** Builds the request. Contact details in everything sent are masked when `mask` is true. */
export function buildFollowUpRequest(
  analysis: BriefAnalysisResult,
  replyText: string,
  mask: boolean,
): { request: FollowUpRequest; tokenMap: Record<string, string> } {
  const tokenMap: Record<string, string> = {};
  const m = (t: string) => (mask ? maskWithMap(t, tokenMap) : t);
  const request: FollowUpRequest = {
    projectType: analysis.projectType,
    replyText: m(replyText),
    items: analysis.auditItems
      .filter((i) => i.checklistKey)
      .map((i) => ({
        checklistKey: i.checklistKey!,
        label: i.label,
        status: i.status,
        quote: i.quote ? m(i.quote) : null,
        summary: m(i.summary),
      })),
    // The questions as they were sent: included ones, in on-screen order (that is how they were numbered).
    questions: analysis.clientQuestions
      .filter((q) => q.included)
      .map((q) => ({ checklistKey: q.checklistKey ?? null, question: m(q.question) })),
    openConflicts: openConflicts(analysis).map((c) => ({
      checklistKey: c.checklistKey!,
      quoteA: m(c.quoteA),
      quoteB: m(c.quoteB),
      reason: m(c.reason),
    })),
  };
  return { request, tokenMap };
}

/** Conflicts not yet settled by a reply, on items that are still open. */
export function openConflicts(analysis: BriefAnalysisResult): ContradictionItem[] {
  const status = new Map(analysis.auditItems.map((i) => [i.checklistKey, i.status]));
  return (analysis.contradictions ?? []).filter(
    (c) => c.checklistKey && !c.settledByReply && status.get(c.checklistKey) !== 'confirmed' && status.get(c.checklistKey) !== 'resolved',
  );
}

/** Text a source id refers to: the original request or one of the replies. */
function textOf(analysis: BriefAnalysisResult, source?: string | null): string {
  if (source) {
    const r = analysis.replies?.find((x) => x.id === source);
    if (r) return r.text;
  }
  return analysis.originalRequest;
}

/** Merges a follow-up result into the analysis. Pure: returns a new object. */
export function applyFollowUp(
  analysis: BriefAnalysisResult,
  raw: FollowUpResult,
  tokenMap: Record<string, string>,
  replyText: string,
  now: Date = new Date(),
): BriefAnalysisResult {
  const restore = (t: string) => restorePlaceholdersInText(t, tokenMap);
  const number = (analysis.replies?.length ?? 0) + 1;
  const replyId = `reply-${number}`;
  const spanInReply = (quote: string): TextSpan | null => findSimpleSpan(replyText, quote);

  const updates = new Map(raw.updates.map((u) => [u.checklistKey, { ...u, summary: restore(u.summary), quote: restore(u.quote), reason: u.reason ? restore(u.reason) : null }]));
  const conflicts = raw.conflicts.map((c) => ({ ...c, earlierQuote: restore(c.earlierQuote), replyQuote: restore(c.replyQuote), reason: restore(c.reason) }));

  const outcome: ClientReply['outcome'] = { confirmed: [], unclear: [], conflicts: [] };
  const newContradictions: ContradictionItem[] = [];

  const auditItems: AuditItem[] = analysis.auditItems.map((item) => {
    const key = item.checklistKey;
    if (!key) return item;
    const conflict = item.status === 'resolved' ? undefined : conflicts.find((c) => c.checklistKey === key);
    if (conflict) {
      outcome.conflicts.push(item.label);
      const spanB = spanInReply(conflict.replyQuote);
      newContradictions.push({
        id: `${replyId}-conflict-${newContradictions.length + 1}`,
        topic: item.label,
        quoteA: conflict.earlierQuote,
        spanA: findSimpleSpan(textOf(analysis, item.quoteSource), conflict.earlierQuote),
        sourceA: item.quoteSource ?? null,
        quoteB: conflict.replyQuote,
        spanB,
        sourceB: replyId,
        reason: conflict.reason,
        origin: 'tool',
        checklistKey: key,
      });
      return {
        ...item,
        status: 'unclear',
        summary: `Earlier: “${conflict.earlierQuote}”. Reply ${number}: “${conflict.replyQuote}”.`,
        quote: conflict.replyQuote,
        quoteSpan: spanB,
        quoteSource: replyId,
        reason: conflict.reason,
        verificationNote: 'conflicts with an earlier statement',
        origin: 'client',
      };
    }
    const u = updates.get(key);
    if (!u || item.status === 'confirmed') return item;
    // Your own resolution is replaced only when the client confirms the item in their words.
    if (item.status === 'resolved' && u.status !== 'confirmed') return item;
    const yourNote = item.status === 'resolved' && item.resolutionText ? `Replaces your note: “${item.resolutionText}”.` : null;
    (u.status === 'confirmed' ? outcome.confirmed : outcome.unclear).push(item.label);
    return {
      ...item,
      status: u.status,
      summary: u.summary,
      quote: u.quote,
      quoteSpan: spanInReply(u.quote),
      quoteSource: replyId,
      reason: yourNote ?? u.reason,
      verificationNote: u.verificationNote,
      evidenceSource: u.evidenceSource,
      origin: 'client',
      resolutionText: null,
    };
  });

  // Brief: confirmed lines come from the reply; conflicts go back to "To be confirmed".
  const changed = new Map(auditItems.filter((i, idx) => i !== analysis.auditItems[idx]).map((i) => [i.briefFieldKey, i]));
  const briefFields = analysis.briefFields.map((field) => {
    const item = changed.get(field.key);
    if (!item || field.origin === 'user') return field;
    return item.status === 'confirmed'
      ? { ...field, value: item.summary, isTbc: false, origin: 'client' as const, sourceQuote: item.quote }
      : { ...field, value: TBC_LITERAL, isTbc: true, origin: 'tool' as const, sourceQuote: null };
  });

  const deliverablesChecklist = [...analysis.deliverablesChecklist];
  for (const item of changed.values()) {
    if (item.status !== 'confirmed' || !item.quote) continue;
    if (item.category !== 'deliverable' && item.category !== 'feature') continue;
    if (deliverablesChecklist.some((d) => d.text.toLowerCase() === item.summary.toLowerCase())) continue;
    deliverablesChecklist.push({ id: `deliv-${replyId}-${item.checklistKey}`, text: item.summary, checked: false, origin: 'client', sourceQuote: item.quote });
  }

  const vagueTerms: VagueTermFlag[] = [
    ...analysis.vagueTerms,
    ...raw.vagueTerms.map((v) => {
      const quote = restore(v.quote);
      return { ...v, id: `${replyId}-${v.id}`, term: restore(v.term), quote, reason: restore(v.reason), span: spanInReply(quote), source: replyId };
    }),
  ];

  const reply: ClientReply = {
    id: replyId,
    number,
    text: replyText,
    receivedAt: now.toISOString(),
    analysisMode: raw.analysisMode,
    fallbackNotice: raw.fallbackNotice,
    injectionSpans: raw.injectionSpans
      .map((sp) => findSimpleSpan(replyText, restore(raw.replyText.slice(sp.start, sp.end))))
      .filter((sp): sp is TextSpan => sp !== null),
    outcome,
  };

  return {
    ...analysis,
    auditItems,
    briefFields,
    deliverablesChecklist,
    vagueTerms,
    // A conflict whose item this reply confirmed is marked settled (kept for the record).
    contradictions: [
      ...(analysis.contradictions ?? []).map((c) => {
        if (c.settledByReply || !c.checklistKey || !updates.has(c.checklistKey)) return c;
        const now = auditItems.find((i) => i.checklistKey === c.checklistKey);
        return now?.status === 'confirmed' && now.quoteSource === replyId ? { ...c, settledByReply: { quote: now.quote ?? '', source: replyId } } : c;
      }),
      ...newContradictions,
    ],
    clientQuestions: [
      ...analysis.clientQuestions.filter((q) => q.origin === 'user'),
      ...raw.clientQuestions.map((q) => ({ ...q, id: `${replyId}-${q.id}`, question: restore(q.question), reason: restore(q.reason) })),
    ],
    notices: [...(analysis.notices ?? []), ...raw.notices.map((n) => `Reply ${number}: ${n}`)],
    replies: [...(analysis.replies ?? []), reply],
  };
}
