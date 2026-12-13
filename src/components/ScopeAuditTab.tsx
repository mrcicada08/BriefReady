import React, { useMemo, useState } from 'react';
import { Check, CornerDownRight, RotateCcw } from 'lucide-react';
import {
  CATEGORY_LABELS,
  ORIGIN_LABELS,
  type AuditItem,
  type ContradictionItem,
  type RequirementStatus,
  type TextSpan,
  type VagueTermFlag,
  type VerificationStats,
} from '../types/brief.ts';

interface ScopeAuditTabProps {
  auditItems: AuditItem[];
  vagueTerms: VagueTermFlag[];
  contradictions: ContradictionItem[];
  focusedRefId: string | null;
  onHighlightSpan: (span: TextSpan, refId: string, source?: string | null) => void;
  onResolveItem: (itemId: string, answerText: string, addToChecklist: boolean) => void;
  onUnresolveItem: (itemId: string) => void;
  analysisMode?: 'ai' | 'fallback';
  verification?: VerificationStats;
}

type StatusFilter = 'all' | RequirementStatus;

const STATUS_DISPLAY: Record<RequirementStatus, { label: string; textClass: string }> = {
  confirmed: { label: 'Confirmed', textClass: 'text-[#14532D]' },
  unclear: { label: 'Unclear', textClass: 'text-[#92400E]' },
  missing: { label: 'Missing', textClass: 'text-[#991B1B]' },
  resolved: { label: 'Resolved by you', textClass: 'text-[#1E3A8A]' },
};

// Notes that explain what code changed are informational, not errors.
const INFO_NOTE_LIST = ['found by word-list rule', "summary replaced with the client's words", 'answer to question'];
const INFO_NOTES = { has: (note: string) => INFO_NOTE_LIST.some((n) => note.startsWith(n)) };

/** "Client text" for the original request, "Client reply 2" for follow-up evidence. */
function sourceLabel(source?: string | null): string {
  const m = source?.match(/^reply-(\d+)$/);
  return m ? `Client reply ${m[1]}` : 'Client text';
}

export const ScopeAuditTab: React.FC<ScopeAuditTabProps> = ({
  auditItems,
  vagueTerms,
  contradictions,
  focusedRefId,
  onHighlightSpan,
  onResolveItem,
  onUnresolveItem,
  analysisMode = 'ai',
  verification,
}) => {
  const [filter, setFilter] = useState<StatusFilter>('all');
  const [resolvingId, setResolvingId] = useState<string | null>(null);
  const [draftAnswer, setDraftAnswer] = useState('');
  const [addToChecklist, setAddToChecklist] = useState(false);

  const counts = useMemo(() => {
    let confirmed = 0;
    let unclear = 0;
    let missing = 0;
    let resolved = 0;
    for (const item of auditItems) {
      if (item.status === 'confirmed') confirmed++;
      else if (item.status === 'unclear') unclear++;
      else if (item.status === 'resolved') resolved++;
      else missing++;
    }
    return { confirmed, unclear, missing, resolved };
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
          {counts.resolved > 0 && (
            <>
              <span className="mx-2 text-[#57534E]" aria-hidden="true">
                ·
              </span>
              <span className="font-medium text-[#1E3A8A]">{counts.resolved} Resolved by you</span>
            </>
          )}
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
              ...(counts.resolved > 0 ? [['resolved', `Resolved (${counts.resolved})`]] : []),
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

      {/* Detected Contradictions — shown side by side as Unclear when found */}
      {contradictions.length > 0 && (
        <section
          aria-label="Conflicting statements detected"
          className="border border-[#E5DFD3] bg-[#FDF3D7]/45 p-4"
        >
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h3 className="font-serif text-base font-semibold text-[#1C1917]">
              Conflicting Statements Detected
            </h3>
            <span className="text-xs font-semibold text-[#92400E]">
              {(() => {
                const open = contradictions.filter((c) => !c.settledByReply).length;
                const settled = contradictions.length - open;
                return `${open > 0 ? `Unclear · ${open} open` : 'All settled'}${settled > 0 ? ` · ${settled} settled by a reply` : ''}`;
              })()}
            </span>
          </div>
          <div className="mt-3 divide-y divide-[#E5DFD3] border-t border-[#E5DFD3]">
            {contradictions.map((c) => {
              const isFocused = focusedRefId === c.id;
              return (
                <div
                  key={c.id}
                  id={`audit-item-${c.id}`}
                  className={`py-3 ${isFocused ? 'bg-[#FDF3D7] px-2 -mx-2' : ''} ${c.settledByReply ? 'opacity-70' : ''}`}
                >
                  <p className="text-xs font-semibold text-[#1C1917]">{c.topic}</p>
                  <div className="mt-2 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                    <button
                      type="button"
                      onClick={() => c.spanA && onHighlightSpan(c.spanA, c.id, c.sourceA ?? null)}
                      className="border border-[#E5DFD3] bg-white p-2.5 text-left font-mono text-xs text-[#92400E] transition-colors hover:border-[#1E3A8A] cursor-pointer"
                    >
                      <span className="block font-sans text-[11px] font-medium text-[#57534E]">
                        Phrase 1 · {sourceLabel(c.sourceA)}
                      </span>
                      <span className="mt-1 block">&ldquo;{c.quoteA}&rdquo;</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => c.spanB && onHighlightSpan(c.spanB, c.id, c.sourceB ?? null)}
                      className="border border-[#E5DFD3] bg-white p-2.5 text-left font-mono text-xs text-[#92400E] transition-colors hover:border-[#1E3A8A] cursor-pointer"
                    >
                      <span className="block font-sans text-[11px] font-medium text-[#57534E]">
                        Phrase 2 · {sourceLabel(c.sourceB)}
                      </span>
                      <span className="mt-1 block">&ldquo;{c.quoteB}&rdquo;</span>
                    </button>
                  </div>
                  <p className="mt-2 text-xs text-[#57534E]">{c.reason}</p>
                  {c.settledByReply && (
                    <p className="mt-1.5 text-xs font-medium text-[#166534]">
                      Settled by {sourceLabel(c.settledByReply.source)}: &ldquo;{c.settledByReply.quote}&rdquo;
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Audit list */}
      <div className="divide-y divide-[#E5DFD3] border-b border-[#E5DFD3]">
        {filteredItems.length === 0 ? (
          <p className="py-8 text-sm text-[#57534E]">No items match this status filter.</p>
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
                        isUserResolved ? 'font-semibold text-[#1E3A8A]' : 'text-[#57534E]'
                      }
                    >
                      {item.quoteSource ? sourceLabel(item.quoteSource) : ORIGIN_LABELS[item.origin]}
                    </span>
                    {item.verificationNote && (
                      <>
                        <span className="text-[#57534E]" aria-hidden="true">
                          ·
                        </span>
                        <span
                          className={`font-mono text-[11px] font-medium ${
                            INFO_NOTES.has(item.verificationNote) ? 'text-[#57534E]' : 'text-[#991B1B]'
                          }`}
                        >
                          {item.verificationNote}
                        </span>
                      </>
                    )}
                  </div>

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
                    ) : item.status !== 'confirmed' && item.status !== 'resolved' ? (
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

                <h3 className="mt-1.5 text-[15px] font-semibold text-[#1C1917]">{item.label}</h3>
                <p className="mt-1 text-sm leading-relaxed text-[#1C1917]/90">{item.summary}</p>

                {item.quote && (
                  <div className="mt-2">
                    <button
                      type="button"
                      onClick={() => item.quoteSpan && onHighlightSpan(item.quoteSpan, item.id, item.quoteSource ?? null)}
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

                {item.reason && (
                  <p className="mt-1.5 text-xs leading-relaxed text-[#57534E]">{item.reason}</p>
                )}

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
                      placeholder="Example: 4 pages (Home, Services, About, Contact) — confirmed on call"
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
          Checked against our freelance vague-word list after every run. Click any phrase to locate
          it in the client&rsquo;s text.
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
                  id={`audit-item-${vt.id}`}
                  className={`py-3 ${isFocused ? 'bg-[#FDF3D7]/60 px-2.5 -mx-2.5' : ''}`}
                >
                  <div className="flex flex-col gap-1 sm:flex-row sm:items-baseline sm:justify-between sm:gap-4">
                    <button
                      type="button"
                      onClick={() => vt.span && onHighlightSpan(vt.span, vt.id, vt.source ?? null)}
                      className="font-mono text-xs font-medium text-[#92400E] underline decoration-[#92400E]/40 underline-offset-4 hover:text-[#1E3A8A] text-left shrink-0 cursor-pointer"
                    >
                      &ldquo;{vt.quote}&rdquo;
                    </button>
                    <span className="text-sm text-[#1C1917]/90 sm:text-right">
                      {vt.source && <span className="mr-1.5 text-xs font-medium text-[#1E3A8A]">{sourceLabel(vt.source)}:</span>}
                      {vt.reason}
                    </span>
                  </div>
                  {vt.suggestedQuestion && (
                    <p className="mt-1 text-xs text-[#57534E]">
                      Suggested ask: {vt.suggestedQuestion}
                    </p>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {/* How the labels were checked */}
      <section aria-label="How these labels were checked" className="border border-[#E5DFD3] bg-[#FBF9F5] px-4 py-3 text-xs leading-relaxed text-[#57534E]">
        <h3 className="mb-1 font-semibold text-[#1C1917]">How these labels were checked</h3>
        {analysisMode === 'ai' && verification ? (
          <p>
            The AI proposed {verification.modelItems} item{verification.modelItems === 1 ? '' : 's'}; server code then checked every quote
            against your text.{' '}
            {verification.quotesRejected > 0
              ? `${verification.quotesRejected} quote${verification.quotesRejected === 1 ? ' was' : 's were'} not in the request and ${verification.quotesRejected === 1 ? 'was' : 'were'} not counted. `
              : 'Every quote was found in the request. '}
            {verification.summariesRewritten > 0 &&
              `${verification.summariesRewritten} summar${verification.summariesRewritten === 1 ? 'y' : 'ies'} added details the client did not write, so the client's own words are shown instead. `}
            {verification.downgraded > 0 && `${verification.downgraded} item${verification.downgraded === 1 ? ' was' : 's were'} moved from Confirmed to Unclear. `}
            {verification.wordListAdded > 0 && `The word list added ${verification.wordListAdded} vague term${verification.wordListAdded === 1 ? '' : 's'} the AI missed. `}
            Missing items come from the fixed checklist, not from the AI.
          </p>
        ) : (
          <p>
            Word list and checklist rules only (no AI). Every highlighted phrase is matched directly in your text. Items marked Missing were not
            found by the rules, so glance at the request before sending questions.
          </p>
        )}
      </section>
    </div>
  );
};
