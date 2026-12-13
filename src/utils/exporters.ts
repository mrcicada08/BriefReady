import {
  ORIGIN_LABELS,
  PROJECT_TYPE_LABELS,
  type BriefAnalysisResult,
  type TextSpan,
} from '../types/brief.ts';
import { restorePlaceholdersInText } from './pii.ts';
import { estimateAsText } from './estimate.ts';
import { planSchedule, scheduleAsText } from './schedule.ts';

export function findSimpleSpan(source: string, needle: string | null): TextSpan | null {
  if (!needle) return null;
  const idx = source.toLowerCase().indexOf(needle.toLowerCase());
  if (idx === -1) return null;
  return { start: idx, end: idx + needle.length };
}

/**
 * Restores [EMAIL_1], [PHONE_1], [LINK_1] placeholders inside the analyzed brief
 * locally in the browser so the AI never saw the private data, while recomputing
 * exact highlight spans in the restored original request.
 */
export function restoreAnalysisPlaceholders(
  data: BriefAnalysisResult,
  tokenMap: Record<string, string>,
): BriefAnalysisResult {
  const keys = Object.keys(tokenMap);
  if (keys.length === 0) return data;

  const restore = (text: string) => restorePlaceholdersInText(text, tokenMap);
  const restoredSource = restore(data.originalRequest);
  // Quotes may come from the original request or from a client reply (follow-up mode).
  const restoredReplies = new Map((data.replies ?? []).map((r) => [r.id, restore(r.text)]));
  const textFor = (src?: string | null) => (src && restoredReplies.has(src) ? restoredReplies.get(src)! : restoredSource);

  return {
    ...data,
    projectTitle: restore(data.projectTitle),
    originalRequest: restoredSource,
    auditItems: data.auditItems.map((item) => {
      const restoredQuote = item.quote ? restore(item.quote) : null;
      return {
        ...item,
        summary: restore(item.summary),
        quote: restoredQuote,
        quoteSpan: findSimpleSpan(textFor(item.quoteSource), restoredQuote),
        reason: item.reason ? restore(item.reason) : null,
        resolutionText: item.resolutionText ? restore(item.resolutionText) : null,
      };
    }),
    vagueTerms: data.vagueTerms.map((vt) => {
      const restoredQuote = restore(vt.quote);
      return {
        ...vt,
        term: restore(vt.term),
        quote: restoredQuote,
        reason: restore(vt.reason),
        span: findSimpleSpan(textFor(vt.source), restoredQuote),
      };
    }),
    contradictions: (data.contradictions ?? []).map((c) => {
      const restoredA = restore(c.quoteA);
      const restoredB = restore(c.quoteB);
      return {
        ...c,
        topic: restore(c.topic),
        quoteA: restoredA,
        spanA: findSimpleSpan(textFor(c.sourceA), restoredA),
        quoteB: restoredB,
        spanB: findSimpleSpan(textFor(c.sourceB), restoredB),
        reason: restore(c.reason),
      };
    }),
    briefFields: data.briefFields.map((field) => ({
      ...field,
      value: restore(field.value),
      sourceQuote: field.sourceQuote ? restore(field.sourceQuote) : null,
    })),
    deliverablesChecklist: data.deliverablesChecklist.map((d) => ({
      ...d,
      text: restore(d.text),
      sourceQuote: d.sourceQuote ? restore(d.sourceQuote) : null,
    })),
    clientQuestions: data.clientQuestions.map((q) => ({
      ...q,
      question: restore(q.question),
      reason: restore(q.reason),
    })),
    replies: data.replies?.map((r) => ({
      ...r,
      text: restoredReplies.get(r.id)!,
      injectionSpans: r.injectionSpans
        .map((sp) => findSimpleSpan(restoredReplies.get(r.id)!, restore(r.text.slice(sp.start, sp.end))))
        .filter((sp): sp is TextSpan => sp !== null),
    })),
    injectionSpans: (data.injectionSpans ?? [])
      .map((sp) => findSimpleSpan(restoredSource, restore(data.originalRequest.slice(sp.start, sp.end))))
      .filter((sp): sp is TextSpan => sp !== null),
  };
}

function auditCounts(data: BriefAnalysisResult) {
  const count = (status: string) => data.auditItems.filter((i) => i.status === status).length;
  return { confirmed: count('confirmed'), unclear: count('unclear'), missing: count('missing'), resolved: count('resolved') };
}

export function formatBriefAsMarkdown(data: BriefAnalysisResult): string {
  const { confirmed: confirmedCount, unclear: unclearCount, missing: missingCount, resolved: resolvedCount } = auditCounts(data);

  const lines: string[] = [
    `# ${data.projectTitle}`,
    '',
    `Project Type: ${PROJECT_TYPE_LABELS[data.projectType]} | Audit Summary: ${confirmedCount} Confirmed · ${unclearCount} Unclear · ${missingCount} Missing${resolvedCount ? ` · ${resolvedCount} Resolved by you` : ''}`,
    '',
    '## Draft Brief (Confirmed & User-Resolved Details Only)',
    '',
  ];

  for (const field of data.briefFields) {
    const provenance = field.isTbc ? 'Unresolved' : ORIGIN_LABELS[field.origin];
    lines.push(`- **${field.label}**: ${field.value} _(${provenance})_`);
  }

  lines.push('', '## Deliverables Checklist', '');
  if (data.deliverablesChecklist.length === 0) {
    lines.push('- [ ] To be confirmed — no explicit deliverables verified yet.');
  } else {
    for (const item of data.deliverablesChecklist) {
      const box = item.checked ? 'x' : ' ';
      lines.push(`- [${box}] ${item.text} _(${ORIGIN_LABELS[item.origin]})_`);
    }
  }

  if ((data.contradictions ?? []).length > 0) {
    lines.push('', '## Conflicting Statements (Unclear)', '');
    for (const c of data.contradictions) {
      const settled = c.settledByReply ? ` **Settled by the client's reply: "${c.settledByReply.quote}".**` : '';
      lines.push(`- **${c.topic}**: "${c.quoteA}" vs. "${c.quoteB}" — ${c.reason}${settled}`);
    }
  }

  lines.push('', '## Scope Audit & Evidence', '');
  for (const item of data.auditItems) {
    const statusLabel = item.status === 'resolved' ? 'Resolved by you' : item.status.charAt(0).toUpperCase() + item.status.slice(1);
    const quotePart = item.quote ? ` — Quote: "${item.quote}"` : '';
    const notePart = item.verificationNote ? ` [${item.verificationNote}]` : '';
    lines.push(
      `- **${statusLabel}** · ${item.label} (${ORIGIN_LABELS[item.origin]}): ${item.summary}${quotePart}${notePart}`,
    );
  }

  if (data.vagueTerms.length > 0) {
    lines.push('', '## Flagged Vague Wording', '');
    for (const vt of data.vagueTerms) {
      lines.push(`- **"${vt.quote}"** — ${vt.reason}`);
    }
  }

  const includedQuestions = data.clientQuestions.filter((q) => q.included);
  if (includedQuestions.length > 0) {
    lines.push('', '## Questions for the Client', '');
    includedQuestions.forEach((q, idx) => {
      lines.push(`${idx + 1}. [${q.priority.toUpperCase()}] ${q.question}`);
    });
  }

  if (data.estimate && data.estimate.lines.length > 0) {
    lines.push('', "## Estimate (the freelancer's own estimate, not the client's words)", '', estimateAsText(data, data.estimate));
  }
  if (data.schedule) {
    lines.push('', '## Schedule (planned milestones)', '', scheduleAsText(planSchedule(data.schedule, data.estimate), data.schedule));
  }

  lines.push('', '## Original Client Request', '', '```text', data.originalRequest, '```');
  for (const r of data.replies ?? []) {
    lines.push('', `## Client Reply ${r.number} (${new Date(r.receivedAt).toLocaleDateString()})`, '', '```text', r.text, '```');
  }

  return lines.join('\n');
}

export function formatBriefAsPlainText(data: BriefAnalysisResult): string {
  const { confirmed: confirmedCount, unclear: unclearCount, missing: missingCount, resolved: resolvedCount } = auditCounts(data);

  const lines: string[] = [
    data.projectTitle.toUpperCase(),
    `Project Type: ${PROJECT_TYPE_LABELS[data.projectType]}`,
    `Scope Audit: ${confirmedCount} Confirmed | ${unclearCount} Unclear | ${missingCount} Missing${resolvedCount ? ` | ${resolvedCount} Resolved by you` : ''}`,
    '',
    'DRAFT BRIEF',
    '-----------',
  ];

  for (const field of data.briefFields) {
    const tag = field.isTbc ? 'Unresolved' : ORIGIN_LABELS[field.origin];
    lines.push(`${field.label}: ${field.value} [${tag}]`);
  }

  lines.push('', 'DELIVERABLES CHECKLIST', '----------------------');
  if (data.deliverablesChecklist.length === 0) {
    lines.push('[ ] To be confirmed (no explicit deliverables verified yet)');
  } else {
    for (const item of data.deliverablesChecklist) {
      lines.push(`[${item.checked ? 'x' : ' '}] ${item.text} (${ORIGIN_LABELS[item.origin]})`);
    }
  }

  if ((data.contradictions ?? []).length > 0) {
    lines.push('', 'CONFLICTING STATEMENTS (UNCLEAR)', '--------------------------------');
    for (const c of data.contradictions) {
      const settled = c.settledByReply ? ` Settled by the client's reply: "${c.settledByReply.quote}".` : '';
      lines.push(`- ${c.topic}: "${c.quoteA}" vs. "${c.quoteB}" (${c.reason})${settled}`);
    }
  }

  const includedQuestions = data.clientQuestions.filter((q) => q.included);
  if (includedQuestions.length > 0) {
    lines.push('', 'OPEN QUESTIONS FOR CLIENT', '-------------------------');
    includedQuestions.forEach((q, idx) => {
      lines.push(`${idx + 1}. (${q.priority.toUpperCase()}) ${q.question}`);
    });
  }

  if (data.estimate && data.estimate.lines.length > 0) {
    lines.push('', "ESTIMATE (MY OWN ESTIMATE, NOT THE CLIENT'S WORDS)", '---------------------------------------------------', estimateAsText(data, data.estimate));
  }
  if (data.schedule) {
    lines.push('', 'SCHEDULE', '--------', scheduleAsText(planSchedule(data.schedule, data.estimate), data.schedule));
  }

  lines.push('', 'ORIGINAL REQUEST', '----------------', data.originalRequest);
  for (const r of data.replies ?? []) {
    lines.push('', `CLIENT REPLY ${r.number}`, '-'.repeat(`CLIENT REPLY ${r.number}`.length), r.text);
  }

  return lines.join('\n');
}

export function formatQuestionsAsEmail(data: BriefAnalysisResult): string {
  const included = data.clientQuestions.filter((q) => q.included);
  if (included.length === 0 && (data.replies?.length ?? 0) > 0) {
    return 'Hi,\n\nThanks for the answers. Everything is clear on my side now; I will send the final brief and quote shortly.\n\nBest,';
  }
  if (included.length === 0) {
    return 'Hi,\n\nThanks for sending over your project details. Everything looks clear on my side—I will follow up with next steps shortly.\n\nBest,';
  }

  const afterReply = (data.replies?.length ?? 0) > 0;
  const lines: string[] = afterReply
    ? [
        `Subject: A few remaining questions on the ${data.projectTitle}`,
        '',
        'Hi,',
        '',
        'Thanks for the answers, that clears up a lot. A few things are still open before I can finalise the quote:',
        '',
      ]
    : [
        `Subject: Quick questions before we finalize the ${data.projectTitle}`,
        '',
        'Hi,',
        '',
        'Thanks for sending over your request. To make sure we are aligned on scope, timeline, and deliverables before I put together an accurate quote, could you clarify a few quick details?',
        '',
      ];

  included.forEach((q, idx) => {
    lines.push(`${idx + 1}. ${q.question}`);
  });

  lines.push(
    '',
    'Once you share these answers, I will send over a finalized brief and next steps.',
    '',
    'Best,',
  );

  return lines.join('\n');
}

export function formatQuestionsAsChat(data: BriefAnalysisResult): string {
  const included = data.clientQuestions.filter((q) => q.included);
  if (included.length === 0) {
    return 'Thanks for the details—everything looks clear to move forward!';
  }

  const lines: string[] = [
    (data.replies?.length ?? 0) > 0
      ? 'Thanks for the answers! Just a few things still open:'
      : 'Thanks for sending this over! Before I quote or kick off, could you clarify a few quick points?',
    '',
  ];

  included.forEach((q, idx) => {
    lines.push(`${idx + 1}) ${q.question}`);
  });

  return lines.join('\n');
}

export function formatBriefAsJson(data: BriefAnalysisResult): string {
  return JSON.stringify(data, null, 2);
}
