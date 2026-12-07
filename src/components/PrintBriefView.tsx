import React from 'react';
import {
  ORIGIN_LABELS,
  PROJECT_TYPE_LABELS,
  type BriefAnalysisResult,
} from '../types/brief.ts';

interface PrintBriefViewProps {
  data: BriefAnalysisResult;
}

export const PrintBriefView: React.FC<PrintBriefViewProps> = ({ data }) => {
  const confirmed = data.auditItems.filter((i) => i.status === 'confirmed').length;
  const unclear = data.auditItems.filter((i) => i.status === 'unclear').length;
  const missing = data.auditItems.filter((i) => i.status === 'missing').length;
  const resolved = data.auditItems.filter((i) => i.status === 'resolved').length;
  const includedQuestions = data.clientQuestions.filter((q) => q.included);
  const contradictions = data.contradictions ?? [];

  return (
    <div className="hidden print-only mx-auto max-w-3xl text-[#1C1917]">
      <header className="border-b border-[#1C1917] pb-4">
        <p className="font-mono text-xs text-[#57534E]">
          BriefReady Draft Brief · {PROJECT_TYPE_LABELS[data.projectType]} · {confirmed} Confirmed ·{' '}
          {unclear} Unclear · {missing} Missing{resolved > 0 ? ` · ${resolved} Resolved by you` : ''}
        </p>
        <h1 className="mt-1 font-serif text-3xl font-semibold">{data.projectTitle}</h1>
      </header>

      <section className="mt-6">
        <h2 className="font-serif text-lg font-semibold border-b border-[#E5DFD3] pb-1.5">
          Project Specification (Confirmed &amp; User-Resolved Only)
        </h2>
        <dl className="mt-3 divide-y divide-[#E5DFD3]">
          {data.briefFields.map((field) => (
            <div key={field.key} className="print-avoid-break grid grid-cols-12 gap-4 py-2.5 text-sm">
              <dt className="col-span-4 font-semibold">
                {field.label}
                <span className="block text-[11px] font-normal text-[#57534E]">
                  {field.isTbc ? 'Unresolved' : ORIGIN_LABELS[field.origin]}
                </span>
              </dt>
              <dd className={`col-span-8 ${field.isTbc ? 'italic text-[#57534E]' : ''}`}>
                {field.value}
              </dd>
            </div>
          ))}
        </dl>
      </section>

      {contradictions.length > 0 && (
        <section className="mt-6 print-avoid-break">
          <h2 className="font-serif text-lg font-semibold border-b border-[#E5DFD3] pb-1.5">
            Conflicting Statements Flagged as Unclear
          </h2>
          <ul className="mt-2 space-y-1.5 text-sm">
            {contradictions.map((c) => (
              <li key={c.id}>
                <span className="font-semibold">{c.topic}:</span> &ldquo;{c.quoteA}&rdquo; vs.
                &ldquo;{c.quoteB}&rdquo; — {c.reason}
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="mt-6 print-avoid-break">
        <h2 className="font-serif text-lg font-semibold border-b border-[#E5DFD3] pb-1.5">
          Deliverables Checklist
        </h2>
        {data.deliverablesChecklist.length === 0 ? (
          <p className="mt-2 text-sm italic text-[#57534E]">
            To be confirmed — no explicit deliverables verified yet.
          </p>
        ) : (
          <ul className="mt-2 space-y-1.5 text-sm">
            {data.deliverablesChecklist.map((item) => (
              <li key={item.id}>
                [{item.checked ? 'x' : ' '}] {item.text}{' '}
                <span className="text-xs text-[#57534E]">({ORIGIN_LABELS[item.origin]})</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      {includedQuestions.length > 0 && (
        <section className="mt-6 print-avoid-break">
          <h2 className="font-serif text-lg font-semibold border-b border-[#E5DFD3] pb-1.5">
            Questions for Client Confirmation
          </h2>
          <ol className="mt-2 list-decimal pl-5 space-y-1.5 text-sm">
            {includedQuestions.map((q) => (
              <li key={q.id}>
                <span className="font-semibold uppercase text-xs">[{q.priority}]</span> {q.question}
              </li>
            ))}
          </ol>
        </section>
      )}

      <section className="mt-6 print-avoid-break">
        <h2 className="font-serif text-lg font-semibold border-b border-[#E5DFD3] pb-1.5">
          Original Client Request (Verbatim Record)
        </h2>
        <pre className="mt-2 whitespace-pre-wrap font-sans text-xs leading-relaxed text-[#1C1917] border border-[#E5DFD3] p-3">
          {data.originalRequest}
        </pre>
      </section>
    </div>
  );
};
