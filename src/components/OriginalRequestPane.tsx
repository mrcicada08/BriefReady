import React, { useEffect, useMemo, useRef } from 'react';
import { RotateCcw, ShieldAlert, PenLine, Eye } from 'lucide-react';
import {
  MAX_REQUEST_CHARS,
  PROJECT_TYPE_LABELS,
  type AuditItem,
  type ClientReply,
  type ContradictionItem,
  type ProjectType,
  type TextSpan,
  type VagueTermFlag,
} from '../types/brief.ts';
import { SAMPLE_REQUESTS, type SampleRequest } from '../data/samples.ts';
import { detectPii } from '../utils/pii.ts';
import { detectProjectType } from '../utils/projectType.ts';

interface HighlightSegment {
  start: number;
  end: number;
  kind: 'confirmed' | 'unclear' | 'injection' | 'plain';
  refId: string | null;
  label?: string;
}

function buildAnnotatedSegments(
  source: string,
  auditItems: AuditItem[],
  vagueTerms: VagueTermFlag[],
  contradictions: ContradictionItem[],
  activeSpan: TextSpan | null,
  injectionSpans: TextSpan[] = [],
): HighlightSegment[] {
  const candidates: Array<{
    start: number;
    end: number;
    kind: 'confirmed' | 'unclear' | 'injection';
    refId: string;
    priority: number;
    label: string;
  }> = [];

  for (const item of auditItems) {
    if (!item.quoteSpan) continue;
    if (item.status !== 'confirmed' && item.status !== 'unclear') continue;
    const isActive =
      activeSpan &&
      activeSpan.start === item.quoteSpan.start &&
      activeSpan.end === item.quoteSpan.end;
    candidates.push({
      start: Math.max(0, item.quoteSpan.start),
      end: Math.min(source.length, item.quoteSpan.end),
      kind: item.status === 'confirmed' ? 'confirmed' : 'unclear',
      refId: item.id,
      priority: isActive ? 100 : item.status === 'unclear' ? 20 : 10,
      label: item.label,
    });
  }

  for (const vt of vagueTerms) {
    if (!vt.span) continue;
    const isActive =
      activeSpan && activeSpan.start === vt.span.start && activeSpan.end === vt.span.end;
    candidates.push({
      start: Math.max(0, vt.span.start),
      end: Math.min(source.length, vt.span.end),
      kind: 'unclear',
      refId: vt.id,
      priority: isActive ? 100 : 30,
      label: `Vague term: ${vt.term}`,
    });
  }

  for (const c of contradictions) {
    if (c.spanA) {
      const isActive =
        activeSpan && activeSpan.start === c.spanA.start && activeSpan.end === c.spanA.end;
      candidates.push({
        start: Math.max(0, c.spanA.start),
        end: Math.min(source.length, c.spanA.end),
        kind: 'unclear',
        refId: c.id,
        priority: isActive ? 100 : 35,
        label: `Contradiction: ${c.topic}`,
      });
    }
    if (c.spanB) {
      const isActive =
        activeSpan && activeSpan.start === c.spanB.start && activeSpan.end === c.spanB.end;
      candidates.push({
        start: Math.max(0, c.spanB.start),
        end: Math.min(source.length, c.spanB.end),
        kind: 'unclear',
        refId: c.id,
        priority: isActive ? 100 : 35,
        label: `Contradiction: ${c.topic}`,
      });
    }
  }

  // Repeated phrases: highlight every other occurrence too, at lowest priority.
  // (Round 2 known bug: only the first occurrence was highlighted.)
  const lower = source.toLowerCase();
  for (const cand of [...candidates]) {
    const phrase = lower.slice(cand.start, cand.end);
    if (phrase.trim().length < 3) continue;
    let from = 0;
    for (;;) {
      const at = lower.indexOf(phrase, from);
      if (at === -1) break;
      from = at + phrase.length;
      if (at === cand.start) continue;
      const wordStart = at === 0 || !/[a-z0-9]/i.test(lower[at - 1]);
      const wordEnd = from >= lower.length || !/[a-z0-9]/i.test(lower[from]);
      if (!wordStart || !wordEnd) continue;
      candidates.push({ ...cand, start: at, end: from, priority: 5, label: `${cand.label} (repeated)` });
    }
  }

  injectionSpans.forEach((span, i) => {
    candidates.push({
      start: Math.max(0, span.start),
      end: Math.min(source.length, span.end),
      kind: 'injection',
      refId: `injection-${i}`,
      priority: 200,
      label: 'Reads like an instruction to an AI tool. Not treated as a requirement.',
    });
  });

  candidates.sort((a, b) => {
    if (b.priority !== a.priority) return b.priority - a.priority;
    return a.end - a.start - (b.end - b.start);
  });

  const accepted: typeof candidates = [];
  for (const cand of candidates) {
    if (cand.end <= cand.start) continue;
    const overlaps = accepted.some((a) => cand.start < a.end && a.start < cand.end);
    if (!overlaps) {
      accepted.push(cand);
    }
  }

  accepted.sort((a, b) => a.start - b.start);

  const segments: HighlightSegment[] = [];
  let cursor = 0;
  for (const span of accepted) {
    if (span.start > cursor) {
      segments.push({ start: cursor, end: span.start, kind: 'plain', refId: null });
    }
    segments.push({
      start: span.start,
      end: span.end,
      kind: span.kind,
      refId: span.refId,
      label: span.label,
    });
    cursor = span.end;
  }

  if (cursor < source.length) {
    segments.push({ start: cursor, end: source.length, kind: 'plain', refId: null });
  }

  return segments;
}

interface OriginalRequestPaneProps {
  requestText: string;
  onRequestTextChange: (text: string) => void;
  projectType: ProjectType;
  onProjectTypeChange: (type: ProjectType) => void;
  onAnalyze: () => void;
  onLoadSample: (sample: SampleRequest) => void;
  onClearAndReset: () => void;
  isLoading: boolean;
  hasAnalysis: boolean;
  isEditingRaw: boolean;
  onToggleEditRaw: (editing: boolean) => void;
  maskedTokenCount: number;
  autoRestoreMasked: boolean;
  onToggleAutoRestoreMasked: (checked: boolean) => void;
  onMaskPii: () => void;
  onUndoMaskPii: () => void;
  auditItems: AuditItem[];
  vagueTerms: VagueTermFlag[];
  contradictions: ContradictionItem[];
  injectionSpans?: TextSpan[];
  activeHighlightSpan: TextSpan | null;
  /** Which text the active highlight belongs to: the request (null) or a reply id. */
  activeHighlightSource?: string | null;
  onClickAnnotatedSpan: (refId: string, span: TextSpan, source?: string | null) => void;
  analyzedSourceText: string | null;
  /** Follow-up mode: client replies shown under the request, with their own highlights. */
  replies?: ClientReply[];
  samplesSectionRef?: React.RefObject<HTMLDivElement | null>;
}

const PROJECT_TYPES: ProjectType[] = ['website', 'app', 'video', 'other'];

export const OriginalRequestPane: React.FC<OriginalRequestPaneProps> = ({
  requestText,
  onRequestTextChange,
  projectType,
  onProjectTypeChange,
  onAnalyze,
  onLoadSample,
  onClearAndReset,
  isLoading,
  hasAnalysis,
  isEditingRaw,
  onToggleEditRaw,
  maskedTokenCount,
  autoRestoreMasked,
  onToggleAutoRestoreMasked,
  onMaskPii,
  onUndoMaskPii,
  auditItems,
  vagueTerms,
  contradictions,
  injectionSpans = [],
  activeHighlightSpan,
  onClickAnnotatedSpan,
  analyzedSourceText,
  activeHighlightSource = null,
  replies = [],
  samplesSectionRef,
}) => {
  const activeMarkRef = useRef<HTMLButtonElement | null>(null);

  const pii = useMemo(() => detectPii(requestText), [requestText]);
  const suggestedType = useMemo(() => detectProjectType(requestText), [requestText]);
  const showTypeHint = suggestedType !== null && suggestedType !== projectType && (!hasAnalysis || isEditingRaw);

  const showAnnotated = hasAnalysis && !isEditingRaw && analyzedSourceText !== null;

  // Highlights for the original request: only evidence that comes from the request itself.
  const forSource = (src: string | null) => ({
    items: auditItems.filter((i) => (i.quoteSource ?? null) === src),
    vague: vagueTerms.filter((v) => (v.source ?? null) === src),
    conflicts: contradictions.map((c) => ({
      ...c,
      spanA: (c.sourceA ?? null) === src ? c.spanA : null,
      spanB: (c.sourceB ?? null) === src ? c.spanB : null,
    })),
  });

  const segments = useMemo(() => {
    if (!showAnnotated || !analyzedSourceText) return [];
    const f = forSource(null);
    return buildAnnotatedSegments(
      analyzedSourceText,
      f.items,
      f.vague,
      f.conflicts,
      activeHighlightSource ? null : activeHighlightSpan,
      injectionSpans,
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [showAnnotated, analyzedSourceText, auditItems, vagueTerms, contradictions, activeHighlightSpan, activeHighlightSource, injectionSpans]);

  const replySegments = useMemo(() => {
    if (!showAnnotated) return [];
    return replies.map((r) => {
      const f = forSource(r.id);
      return {
        reply: r,
        segments: buildAnnotatedSegments(r.text, f.items, f.vague, f.conflicts, activeHighlightSource === r.id ? activeHighlightSpan : null, r.injectionSpans),
      };
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [showAnnotated, replies, auditItems, vagueTerms, contradictions, activeHighlightSpan, activeHighlightSource]);

  const renderSegments = (text: string, segs: HighlightSegment[], active: TextSpan | null, source: string | null) => {
    return segs.map((seg, i) => {
                const slice = text.slice(seg.start, seg.end);
                if (seg.kind === 'plain') {
                  return <React.Fragment key={i}>{slice}</React.Fragment>;
                }
                if (seg.kind === 'injection') {
                  return (
                    <span
                      key={`inj-${i}`}
                      title={seg.label}
                      className="text-[#991B1B] line-through decoration-[#991B1B]/70"
                    >
                      {slice}
                    </span>
                  );
                }

                const isActive =
                  active !== null &&
                  active.start === seg.start &&
                  active.end === seg.end;

                const highlightClasses =
                  seg.kind === 'confirmed'
                    ? 'bg-[#E7F4EC] text-[#14532D] underline decoration-[#14532D]/50 decoration-1 underline-offset-4 hover:bg-[#D5ECDD]'
                    : 'bg-[#FDF3D7] text-[#92400E] underline decoration-[#92400E]/60 decoration-1 underline-offset-4 hover:bg-[#FBE6B2]';

                return (
                  <button
                    key={`${seg.start}-${seg.end}-${i}`}
                    ref={isActive ? activeMarkRef : undefined}
                    type="button"
                    title={seg.label ? `${seg.label} — click to inspect` : 'Click to inspect'}
                    onClick={() =>
                      seg.refId &&
                      onClickAnnotatedSpan(seg.refId, { start: seg.start, end: seg.end }, source)
                    }
                    className={`inline rounded-xs px-0.5 text-left font-normal transition-colors cursor-pointer ${highlightClasses} ${
                      isActive ? 'quote-active-ring' : ''
                    }`}
                  >
                    {slice}
                  </button>
                );
              });
  };

  useEffect(() => {
    if (activeHighlightSpan && activeMarkRef.current) {
      activeMarkRef.current.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, [activeHighlightSpan]);

  const charCount = requestText.length;
  const nearLimit = charCount > MAX_REQUEST_CHARS * 0.85;
  const isModifiedSinceAnalysis =
    hasAnalysis && analyzedSourceText !== null && requestText.trim() !== analyzedSourceText.trim();

  const piiSummaryParts = [
    pii.emails.length > 0 ? `${pii.emails.length} email${pii.emails.length > 1 ? 's' : ''}` : null,
    pii.phones.length > 0
      ? `${pii.phones.length} phone number${pii.phones.length > 1 ? 's' : ''}`
      : null,
    pii.links.length > 0 ? `${pii.links.length} link${pii.links.length > 1 ? 's' : ''}` : null,
  ].filter(Boolean);

  return (
    <section
      aria-label="Original client request"
      className="flex flex-col border border-[#E5DFD3] bg-white"
    >
      {/* Header row */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E5DFD3] px-5 py-4">
        <div>
          <h2 className="font-serif text-lg font-semibold text-[#1C1917]">
            Original Client Request
          </h2>
          <p className="mt-0.5 text-xs text-[#57534E]">
            {showAnnotated
              ? 'Visible beside the brief at all times so nothing is invented or missed.'
              : 'Paste one chat message or email, choose the project type, and analyze.'}
          </p>
        </div>

        {hasAnalysis && (
          <button
            type="button"
            onClick={() => onToggleEditRaw(!isEditingRaw)}
            className="inline-flex min-h-9 items-center gap-1.5 border border-[#E5DFD3] bg-[#FBF9F5] px-3 py-1.5 text-xs font-medium text-[#1C1917] transition-colors hover:border-[#1C1917]/30 whitespace-nowrap shrink-0 cursor-pointer"
          >
            {isEditingRaw ? (
              <>
                <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                View Annotated
              </>
            ) : (
              <>
                <PenLine className="h-3.5 w-3.5" aria-hidden="true" />
                Edit Request
              </>
            )}
          </button>
        )}
      </div>

      {/* Project type selector */}
      <div className="border-b border-[#E5DFD3] bg-[#FBF9F5] px-5 py-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-medium text-[#57534E]">Scoping checklist</span>
          <div
            role="group"
            aria-label="Project type"
            className="inline-flex items-center border border-[#E5DFD3] bg-white p-0.5"
          >
            {PROJECT_TYPES.map((type) => {
              const active = projectType === type;
              return (
                <button
                  key={type}
                  type="button"
                  onClick={() => onProjectTypeChange(type)}
                  className={`min-h-8 px-3 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active ? 'bg-[#1C1917] text-white' : 'text-[#57534E] hover:text-[#1C1917]'
                  }`}
                >
                  {PROJECT_TYPE_LABELS[type]}
                </button>
              );
            })}
          </div>
        </div>
        {showTypeHint && (
          <p className="mt-2 text-xs text-[#57534E]">
            This reads like a <span className="font-medium text-[#1C1917]">{PROJECT_TYPE_LABELS[suggestedType!]}</span> request.{' '}
            <button
              type="button"
              onClick={() => onProjectTypeChange(suggestedType!)}
              className="font-medium text-[#1E3A8A] hover:underline cursor-pointer"
            >
              Use the {PROJECT_TYPE_LABELS[suggestedType!]} checklist
            </button>
          </p>
        )}
      </div>

      {/* Main body */}
      <div className="p-5">
        {showAnnotated ? (
          <div>
            <div className="max-h-[440px] overflow-y-auto whitespace-pre-wrap break-words font-sans text-[15px] leading-[1.75] text-[#1C1917] border border-[#E5DFD3] bg-[#FBF9F5] p-4">
              {renderSegments(analyzedSourceText!, segments, activeHighlightSource ? null : activeHighlightSpan, null)}
            </div>

            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-[#57534E]">
              <div className="flex flex-wrap items-center gap-3">
                <span className="inline-flex items-center gap-1.5">
                  <span
                    aria-hidden="true"
                    className="inline-block h-2.5 w-4 bg-[#E7F4EC] border-b border-[#14532D]"
                  />
                  Confirmed phrase
                </span>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1.5">
                  <span
                    aria-hidden="true"
                    className="inline-block h-2.5 w-4 bg-[#FDF3D7] border-b border-[#92400E]"
                  />
                  Unclear, vague, or conflicting
                </span>
              </div>
              <span className="font-mono tabular-nums text-[11px] text-[#57534E]">
                {analyzedSourceText!.length.toLocaleString()} chars
              </span>
            </div>
            {replySegments.map(({ reply, segments: rs }) => (
              <div key={reply.id} className="mt-5" id={`reply-block-${reply.id}`}>
                <div className="mb-1.5 flex flex-wrap items-baseline justify-between gap-2">
                  <h3 className="text-sm font-semibold text-[#1C1917]">Client reply {reply.number}</h3>
                  <span className="text-[11px] text-[#57534E]">
                    {new Date(reply.receivedAt).toLocaleDateString()} ·{' '}
                    {reply.analysisMode === 'ai' ? 'checked with AI + rules' : 'checked with word-list rules'}
                  </span>
                </div>
                <div className="max-h-[300px] overflow-y-auto whitespace-pre-wrap break-words font-sans text-[15px] leading-[1.75] text-[#1C1917] border border-[#E5DFD3] border-l-4 border-l-[#1E3A8A] bg-[#FBF9F5] p-4">
                  {renderSegments(reply.text, rs, activeHighlightSource === reply.id ? activeHighlightSpan : null, reply.id)}
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div>
            {/* Section 6 Honest Disclosure directly above the paste box */}
            <p className="mb-2 text-xs text-[#57534E]">
              Your pasted text is sent to an AI provider for extraction and is never stored on our
              server.
            </p>

            <label htmlFor="client-request-input" className="sr-only">
              Paste client project request
            </label>
            <textarea
              id="client-request-input"
              value={requestText}
              onChange={(e) => onRequestTextChange(e.target.value.slice(0, MAX_REQUEST_CHARS))}
              maxLength={MAX_REQUEST_CHARS}
              rows={hasAnalysis ? 10 : 8}
              placeholder="Paste one client message or email here — for example: 'Build a modern website quickly'"
              className="w-full resize-y border border-[#E5DFD3] bg-[#FBF9F5] p-4 font-sans text-[15px] leading-relaxed text-[#1C1917] placeholder:text-[#57534E]/65 focus:border-[#1E3A8A] focus:bg-white focus:outline-none"
            />

            <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-[#57534E]">
              <span>Budget figures stay unmasked by default since budget is a scope requirement.</span>
              <span
                className={`font-mono tabular-nums ${
                  nearLimit ? 'font-medium text-[#991B1B]' : 'text-[#57534E]'
                }`}
              >
                {charCount.toLocaleString()} / {MAX_REQUEST_CHARS.toLocaleString()}
              </span>
            </div>

            {/* Pre-send PII & link masking banner */}
            {pii.totalCount > 0 && (
              <div
                role="status"
                className="mt-3 flex flex-wrap items-center justify-between gap-3 border border-[#E5DFD3] bg-[#FDF3D7]/60 px-3.5 py-2.5 text-xs text-[#1C1917]"
              >
                <div className="flex items-start gap-2">
                  <ShieldAlert
                    className="mt-0.5 h-4 w-4 shrink-0 text-[#92400E]"
                    aria-hidden="true"
                  />
                  <div>
                    <span className="font-semibold text-[#92400E]">
                      Sensitive details detected before sending
                    </span>
                    <span className="text-[#57534E]">
                      {' '}
                      — {piiSummaryParts.join(', ')} found. Replace with placeholders like{' '}
                      <span className="font-mono">[EMAIL_1]</span> before sending.
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={onMaskPii}
                  className="min-h-8 border border-[#92400E]/40 bg-white px-3 py-1 text-xs font-medium text-[#92400E] transition-colors hover:bg-[#92400E] hover:text-white whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Mask before sending
                </button>
              </div>
            )}

            {maskedTokenCount > 0 && (
              <div className="mt-3 space-y-2 border border-[#E5DFD3] bg-[#F3EFE8] px-3.5 py-2.5 text-xs text-[#1C1917]">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span>
                    <span className="font-mono tabular-nums font-semibold">
                      {maskedTokenCount}
                    </span>{' '}
                    item{maskedTokenCount === 1 ? '' : 's'} masked with placeholders locally.
                  </span>
                  <button
                    type="button"
                    onClick={onUndoMaskPii}
                    className="inline-flex items-center gap-1 font-medium text-[#1E3A8A] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <RotateCcw className="h-3 w-3" aria-hidden="true" />
                    Undo mask
                  </button>
                </div>
                <label className="inline-flex items-center gap-2 text-[#57534E] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={autoRestoreMasked}
                    onChange={(e) => onToggleAutoRestoreMasked(e.target.checked)}
                    className="h-3.5 w-3.5 accent-[#1E3A8A]"
                  />
                  Restore original emails, phones, and links in my browser after analysis
                </label>
              </div>
            )}

            {/* Action row */}
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={onAnalyze}
                  disabled={isLoading || requestText.trim().length === 0}
                  className="min-h-10 rounded-md bg-[#1E3A8A] px-5 py-2 text-sm font-medium text-white transition-colors duration-150 hover:bg-[#172F72] disabled:cursor-not-allowed disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {isLoading
                    ? 'Analyzing & verifying quotes...'
                    : isModifiedSinceAnalysis || hasAnalysis
                      ? 'Re-analyze Request'
                      : 'Analyze Request'}
                </button>
                {(requestText.length > 0 || hasAnalysis) && (
                  <button
                    type="button"
                    onClick={onClearAndReset}
                    disabled={isLoading}
                    className="min-h-10 px-3 py-2 text-sm font-medium text-[#57534E] transition-colors hover:text-[#991B1B] disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Clear &amp; Reset
                  </button>
                )}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Quick sample requests ledger */}
      <div
        ref={samplesSectionRef}
        className="border-t border-[#E5DFD3] bg-[#FBF9F5] px-5 py-4"
      >
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-xs font-semibold text-[#1C1917]">Built-in sample requests</h3>
          <span className="text-xs text-[#57534E]">Click to load</span>
        </div>
        <div className="mt-2.5 divide-y divide-[#E5DFD3] border-t border-[#E5DFD3]">
          {SAMPLE_REQUESTS.map((sample) => (
            <button
              key={sample.id}
              type="button"
              onClick={() => onLoadSample(sample)}
              disabled={isLoading}
              className="group flex w-full flex-col items-start py-2.5 text-left transition-colors hover:bg-[#F3EFE8]/70 px-1.5 -mx-1.5 disabled:opacity-50 cursor-pointer"
            >
              <div className="flex w-full items-baseline justify-between gap-2">
                <span className="text-xs font-semibold text-[#1C1917] group-hover:text-[#1E3A8A]">
                  {sample.title}
                </span>
                <span className="text-[11px] text-[#57534E] whitespace-nowrap shrink-0">
                  {sample.channel} · {PROJECT_TYPE_LABELS[sample.projectType]}
                </span>
              </div>
              <span className="mt-0.5 text-xs text-[#57534E] line-clamp-1">{sample.summary}</span>
            </button>
          ))}
        </div>
      </div>
    </section>
  );
};
