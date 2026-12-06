import {
  ORIGIN_LABELS,
  PROJECT_TYPE_LABELS,
  type BriefAnalysisResult,
} from '../types/brief.ts';

export function formatBriefAsMarkdown(data: BriefAnalysisResult): string {
  const confirmedCount = data.auditItems.filter((i) => i.status === 'confirmed').length;
  const unclearCount = data.auditItems.filter((i) => i.status === 'unclear').length;
  const missingCount = data.auditItems.filter((i) => i.status === 'missing').length;

  const lines: string[] = [
    `# ${data.projectTitle}`,
    '',
    `Project Type: ${PROJECT_TYPE_LABELS[data.projectType]} | Audit Summary: ${confirmedCount} Confirmed · ${unclearCount} Unclear · ${missingCount} Missing`,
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

  lines.push('', '## Scope Audit & Evidence', '');
  for (const item of data.auditItems) {
    const statusLabel = item.status.charAt(0).toUpperCase() + item.status.slice(1);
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

  lines.push(
    '',
    '## Original Client Request',
    '',
    '```text',
    data.originalRequest,
    '```',
  );

  return lines.join('\n');
}

export function formatBriefAsPlainText(data: BriefAnalysisResult): string {
  const confirmedCount = data.auditItems.filter((i) => i.status === 'confirmed').length;
  const unclearCount = data.auditItems.filter((i) => i.status === 'unclear').length;
  const missingCount = data.auditItems.filter((i) => i.status === 'missing').length;

  const lines: string[] = [
    data.projectTitle.toUpperCase(),
    `Project Type: ${PROJECT_TYPE_LABELS[data.projectType]}`,
    `Scope Audit: ${confirmedCount} Confirmed | ${unclearCount} Unclear | ${missingCount} Missing`,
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

  const includedQuestions = data.clientQuestions.filter((q) => q.included);
  if (includedQuestions.length > 0) {
    lines.push('', 'OPEN QUESTIONS FOR CLIENT', '-------------------------');
    includedQuestions.forEach((q, idx) => {
      lines.push(`${idx + 1}. (${q.priority.toUpperCase()}) ${q.question}`);
    });
  }

  lines.push('', 'ORIGINAL REQUEST', '----------------', data.originalRequest);

  return lines.join('\n');
}

export function formatQuestionsAsEmail(data: BriefAnalysisResult): string {
  const included = data.clientQuestions.filter((q) => q.included);
  if (included.length === 0) {
    return 'Hi,\n\nThanks for sending over your project details. Everything looks clear on my side—I will follow up with next steps shortly.\n\nBest,';
  }

  const lines: string[] = [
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
    'Thanks for sending this over! Before I quote or kick off, could you clarify a few quick points?',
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
