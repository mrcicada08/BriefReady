import React, { useMemo, useState } from 'react';
import { Check, CornerDownRight, RotateCcw } from 'lucide-react';
import {
  CATEGORY_LABELS,
  ORIGIN_LABELS,
  type AuditItem,
  type RequirementStatus,
  type TextSpan,
  type VagueTermFlag,
} from '../types/brief.ts';

interface ScopeAuditTabProps {
  auditItems: AuditItem[];
  vagueTerms: VagueTermFlag[];
  focusedRefId: string | null;
  onHighlightSpan: (span: TextSpan, refId: string) => void;
  onResolveItem: (itemId: string, answerText: string, addToChecklist: boolean) => void;
  onUnresolveItem: (itemId: string) => void;
}

type StatusFilter = 'all' | RequirementStatus;

const STATUS_DISPLAY: Record<RequirementStatus, { label: string; textClass: string }> = {
  confirmed: { label: 'Confirmed', textClass: 'text-[#14532D]' },
  unclear: { label: 'Unclear', textClass: 'text-[#92400E]' },
  missing: { label: 'Missing', textClass: 'text-[#991B1B]' },
};

export const ScopeAuditTab: React.FC<ScopeAuditTabProps> = ({
  auditItems,
  vagueTerms,
  focusedRefId,
  onHighlightSpan,
  onResolveItem,
  onUnresolveItem,
}) => {
  const [filter, setFilter] = useState<StatusFilter>('all');
  const [resolvingId, setResolvingId] = useState<string | null>(null);
  const [draftAnswer, setDraftAnswer] = useState('');
  const [addToChecklist, setAddToChecklist] = useState(false);

  const counts = useMemo(() => {
    let confirmed = 0;
    let unclear = 0;
    let missing = 0;
    for (const item of auditItems) {
      if (item.status === 'confirmed') confirmed++;
      else if (item.status === 'unclear') unclear++;
      else missing++;
    }
    return { confirmed, unclear, missing };
  }, [auditItems]);

  const filteredItems = useMemo(() => {
    if (filter === 'all') return auditItems;
    return auditItems.filter((item) => item.status === filter);
  }, [auditItems, filter]);

  const openResolve = (item: AuditItem) => {
    setResolvingId(item.id);
    setDraftAnswer(item.resolutionText ?? '');
    setAddToChecklist(item.category === 'deliverable' || item.category === 'feature');
  };

  const submitResolve = (itemId: string) => {
    const trimmed = draftAnswer.trim();
    if (!trimmed) return;
    onResolveItem(itemId, trimmed, addToChecklist);
    setResolvingId(null);
    setDraftAnswer('');
  };

  return (
    <div className="space-y-8">
      {/* Summary & filter strip */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#E5DFD3] pb-4">
        <div className="font-mono text-sm tabular-nums text-[#1C1917]">
          <span className="font-medium text-[#14532D]">{counts.confirmed} Confirmed</span>
          <span className="mx-2 text-[#57534E]" aria-hidden="true">
            ·
          </span>
          <span className="font-medium text-[#92400E]">{counts.unclear} Unclear</span>
          <span className="mx-2 text-[#57534E]" aria-hidden="true">
            ·
          </span>
          <span className="font-medium text-[#991B1B]">{counts.missing} Missing</span>
        </div>

        <div
          role="group"
          aria-label="Filter scope items"
          className="inline-flex items-center border border-[#E5DFD3] bg-[#FBF9F5] p-0.5"
        >
          {(
            [
              ['all', `All (${auditItems.length})`],
              ['confirmed', `Confirmed (${counts.confirmed})`],
              ['unclear', `Unclear (${counts.unclear})`],
              ['missing', `Missing (${counts.missing})`],
            ] as Array<[StatusFilter, string]>
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setFilter(key)}
              className={`min-h-8 px-3 py-1 text-xs font-medium tabular-nums transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                filter === key
                  ? 'bg-[#1C1917] text-white'
                  : 'text-[#57534E] hover:text-[#1C1917]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Audit list */}
      <div className="divide-y divide-[#E5DFD3] border-b border-[#E5DFD3]">
        {filteredItems.length === 0 ? (
          <p className="py-8 text-sm text-[#57534E]">
            No items match this status filter.
          </p>
        ) : (
          filteredItems.map((item) => {
            const statusStyle = STATUS_DISPLAY[item.status];
            const isFocused = focusedRefId === item.id;
            const isResolving = resolvingId === item.id;
            const isUserResolved = item.origin === 'user';

            return (
              <article
                key={item.id}
                id={`audit-item-${item.id}`}
                className={`py-4 transition-colors ${
                  isFocused ? 'bg-[#F3EFE8]/90 px-3 -mx-3' : ''
                }`}
              >
                {/* Unboxed metadata header: Status · Category · Origin */}
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className={`font-semibold ${statusStyle.textClass}`}>
                      {statusStyle.label}
                    </span>
                    <span className="text-[#57534E]" aria-hidden="true">
                      ·
                    </span>
                    <span className="text-[#57534E]">{CATEGORY_LABELS[item.category]}</span>
                    <span className="text-[#57534E]" aria-hidden="true">
                      ·
                    </span>
                    <span
                      className={
                        isUserResolved
                          ? 'font-semibold text-[#1E3A8A]'
                          : 'text-[#57534E]'
                      }
                    >
                      {ORIGIN_LABELS[item.origin]}
                    </span>
                    {item.verificationNote && (
                      <>
                        <span className="text-[#57534E]" aria-hidden="true">
                          ·
                        </span>
                        <span className="font-mono text-[11px] font-medium text-[#991B1B]">
                          {item.verificationNote}
                        </span>
                      </>
                    )}
                  </div>

                  {/* Resolution trigger */}
                  <div className="flex items-center gap-2">
                    {isUserResolved ? (
                      <>
                        <button
                          type="button"
                          onClick={() => openResolve(item)}
                          className="text-xs font-medium text-[#1E3A8A] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          Edit answer
                        </button>
                        <span className="text-[#E5DFD3]" aria-hidden="true">
                          |
                        </span>
                        <button
                          type="button"
                          onClick={() => onUnresolveItem(item.id)}
                          className="inline-flex items-center gap-1 text-xs text-[#57534E] hover:text-[#1C1917] whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          <RotateCcw className="h-3 w-3" aria-hidden="true" />
                          Revert
                        </button>
                      </>
                    ) : item.status !== 'confirmed' ? (
                      <button
                        type="button"
                        onClick={() => (isResolving ? setResolvingId(null) : openResolve(item))}
                        className="text-xs font-medium text-[#1E3A8A] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        {isResolving ? 'Cancel' : 'Resolve from call'}
                      </button>
                    ) : null}
                  </div>
                </div>

                {/* Title and summary */}
                <h3 className="mt-1.5 text-[15px] font-semibold text-[#1C1917]">{item.label}</h3>
                <p className="mt-1 text-sm leading-relaxed text-[#1C1917]/90">
                  {item.summary}
                </p>

                {/* Verbatim client quote button */}
                {item.quote && (
                  <div className="mt-2">
                    <button
                      type="button"
                      onClick={() =>
                        item.quoteSpan && onHighlightSpan(item.quoteSpan, item.id)
                      }
                      className="inline-flex items-baseline gap-1.5 text-left font-mono text-xs text-[#57534E] transition-colors hover:text-[#1E3A8A] cursor-pointer"
                    >
                      <CornerDownRight
                        className="h-3 w-3 shrink-0 translate-y-0.5 text-[#57534E]"
                        aria-hidden="true"
                      />
                      <span className="underline decoration-[#E5DFD3] underline-offset-4 hover:decoration-[#1E3A8A]">
                        &ldquo;{item.quote}&rdquo;
                      </span>
                    </button>
                  </div>
                )}

                {/* Reason for Unclear or Missing */}
                {item.reason && (
                  <p className="mt-1.5 text-xs leading-relaxed text-[#57534E]">
                    {item.reason}
                  </p>
                )}

                {/* Inline resolution drawer */}
                {isResolving && (
                  <div className="mt-3 border border-[#E5DFD3] bg-[#FBF9F5] p-3.5">
                    <label
                      htmlFor={`resolve-input-${item.id}`}
                      className="block text-xs font-medium text-[#1C1917]"
                    >
                      Enter the answer confirmed by the client (tagged &ldquo;Added by you&rdquo;)
                    </label>
                    <textarea
                      id={`resolve-input-${item.id}`}
                      value={draftAnswer}
                      onChange={(e) => setDraftAnswer(e.target.value)}
                      rows={2}
                      placeholder="Example: 4 pages (Home, Menu, Catering, Contact) — confirmed on call"
                      className="mt-2 w-full border border-[#E5DFD3] bg-white px-3 py-2 text-sm text-[#1C1917] focus:border-[#1E3A8A] focus:outline-none"
                    />
                    <div className="mt-2.5 flex flex-wrap items-center justify-between gap-3">
                      <label className="inline-flex items-center gap-2 text-xs text-[#57534E] cursor-pointer">
                        <input
                          type="checkbox"
                          checked={addToChecklist}
                          onChange={(e) => setAddToChecklist(e.target.checked)}
                          className="h-4 w-4 accent-[#1E3A8A]"
                        />
                        Also add to Deliverables Checklist
                      </label>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setResolvingId(null)}
                          className="min-h-8 px-3 py-1 text-xs font-medium text-[#57534E] hover:text-[#1C1917] cursor-pointer"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          onClick={() => submitResolve(item.id)}
                          disabled={draftAnswer.trim().length === 0}
                          className="inline-flex min-h-8 items-center gap-1 rounded bg-[#1E3A8A] px-3 py-1 text-xs font-medium text-white transition-colors hover:bg-[#172F72] disabled:opacity-45 cursor-pointer"
                        >
                          <Check className="h-3.5 w-3.5" aria-hidden="true" />
                          Save as Added by you
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </article>
            );
          })
        )}
      </div>

      {/* Vague terms sweep section */}
      <div>
        <div className="flex items-baseline justify-between gap-2">
          <h3 className="font-serif text-lg font-semibold text-[#1C1917]">
            Flagged Vague Wording
          </h3>
          <span className="font-mono text-xs tabular-nums text-[#57534E]">
            {vagueTerms.length} flagged · Tool suggestion
          </span>
        </div>
        <p className="mt-1 text-xs text-[#57534E]">
          Subjective adjectives, unquantified deadlines, and open-ended phrases found in the request.
        </p>

        {vagueTerms.length === 0 ? (
          <p className="mt-3 border-t border-[#E5DFD3] pt-3 text-sm text-[#57534E]">
            No obvious vague words were flagged in this request.
          </p>
        ) : (
          <ul className="mt-3 divide-y divide-[#E5DFD3] border-t border-b border-[#E5DFD3]">
            {vagueTerms.map((vt) => {
              const isFocused = focusedRefId === vt.id;
              return (
                <li
                  key={vt.id}
                  className={`flex flex-col gap-1 py-3 sm:flex-row sm:items-baseline sm:justify-between sm:gap-4 ${
                    isFocused ? 'bg-[#FDF3D7]/60 px-2.5 -mx-2.5' : ''
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => vt.span && onHighlightSpan(vt.span, vt.id)}
                    className="font-mono text-xs font-medium text-[#92400E] underline decoration-[#92400E]/40 underline-offset-4 hover:text-[#1E3A8A] text-left shrink-0 cursor-pointer"
                  >
                    &ldquo;{vt.quote}&rdquo;
                  </button>
                  <span className="text-sm text-[#1C1917]/90 sm:text-right">{vt.reason}</span>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
};
