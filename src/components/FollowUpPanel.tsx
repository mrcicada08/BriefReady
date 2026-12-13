import React, { useMemo, useState } from 'react';
import { MessageSquareReply, ShieldAlert, Undo2 } from 'lucide-react';
import { MAX_REQUEST_CHARS, type ClientReply } from '../types/brief.ts';
import { detectPii } from '../utils/pii.ts';

interface FollowUpPanelProps {
  replies: ClientReply[];
  openCount: number;
  isLoading: boolean;
  error: string | null;
  onSubmit: (replyText: string, mask: boolean) => Promise<boolean>;
  onShowReply: (replyId: string) => void;
  /** True when the latest reply can be undone (kept in memory for the last 5 replies). */
  canUndo?: boolean;
  onUndo?: () => void;
}

/**
 * Follow-up mode (Round 3): paste the client's reply; open items it answers move to
 * Confirmed, quoting the reply. Everything else stays open and gets a follow-up question.
 */
export const FollowUpPanel: React.FC<FollowUpPanelProps> = ({ replies, openCount, isLoading, error, onSubmit, onShowReply, canUndo = false, onUndo }) => {
  const [text, setText] = useState('');
  const [maskChoice, setMaskChoice] = useState<boolean | null>(null);
  const pii = useMemo(() => detectPii(text), [text]);
  const mask = maskChoice ?? pii.totalCount > 0;

  const submit = async () => {
    const ok = await onSubmit(text, mask);
    if (ok) {
      setText('');
      setMaskChoice(null);
    }
  };

  return (
    <section aria-labelledby="followup-heading" className="mb-8 border border-[#1E3A8A]/25 bg-[#F4F6FB] p-5">
      <div className="flex items-start gap-3">
        <MessageSquareReply className="mt-0.5 h-5 w-5 shrink-0 text-[#1E3A8A]" aria-hidden="true" />
        <div className="min-w-0 flex-1">
          <h2 id="followup-heading" className="text-[15px] font-semibold text-[#1C1917]">
            Client replied? Update the brief from their answer
          </h2>
          <p className="mt-1 text-xs leading-relaxed text-[#57534E]">
            Paste the client&rsquo;s reply. Open items it answers move to Confirmed with the reply quoted as evidence;
            anything that contradicts what they said before is flagged; new questions cover only what is still open
            {openCount > 0 ? ` (${openCount} item${openCount === 1 ? '' : 's'} open now)` : ''}. Numbered answers
            (&ldquo;1. …&rdquo;, &ldquo;2. …&rdquo;) are matched to the numbered questions you sent. Hedged answers
            (&ldquo;around&rdquo;, &ldquo;maybe&rdquo;) stay Unclear, and your questions quoted back in the reply never count as answers.
          </p>

          <label htmlFor="followup-reply" className="sr-only">
            Client reply
          </label>
          <textarea
            id="followup-reply"
            value={text}
            onChange={(e) => setText(e.target.value.slice(0, MAX_REQUEST_CHARS))}
            rows={6}
            placeholder={'e.g.\n1. 5 pages: Home, Menu, Gallery, Order, Contact\n2. Online ordering and a contact form\n3. Launch by 20 January'}
            className="mt-3 w-full resize-y border border-[#E5DFD3] bg-white p-3 text-sm leading-relaxed text-[#1C1917] placeholder:text-[#57534E]/60 focus:border-[#1E3A8A] focus:outline-none"
          />

          <div className="mt-2 flex flex-wrap items-center justify-between gap-3">
            <label className="inline-flex items-center gap-2 text-xs text-[#57534E]">
              <input type="checkbox" checked={mask} onChange={(e) => setMaskChoice(e.target.checked)} className="accent-[#1E3A8A]" />
              <ShieldAlert className="h-3.5 w-3.5" aria-hidden="true" />
              Mask emails, phones and links before sending
              {pii.totalCount > 0 && <span className="font-medium text-[#92400E]">({pii.totalCount} found)</span>}
            </label>
            <div className="flex items-center gap-3">
              <span className="font-mono text-[11px] tabular-nums text-[#57534E]">{text.length.toLocaleString()} chars</span>
              <button
                type="button"
                onClick={submit}
                disabled={isLoading || !text.trim()}
                className="bg-[#1E3A8A] px-4 py-2 text-sm font-medium text-white hover:bg-[#172E6E] disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer"
              >
                {isLoading ? 'Checking the reply…' : 'Update brief from reply'}
              </button>
            </div>
          </div>
          {error && (
            <p role="alert" className="mt-2 text-xs font-medium text-[#991B1B]">
              {error}
            </p>
          )}

          {replies.length > 0 && (
            <ul className="mt-4 space-y-2 border-t border-[#E5DFD3] pt-3">
              {replies.map((r) => (
                <li key={r.id} className="text-xs leading-relaxed text-[#1C1917]">
                  <button type="button" onClick={() => onShowReply(r.id)} className="font-semibold text-[#1E3A8A] hover:underline cursor-pointer">
                    Client reply {r.number}
                  </button>{' '}
                  <span className="text-[#57534E]">
                    ({r.analysisMode === 'ai' ? 'AI + rules' : 'word-list rules'}):
                  </span>{' '}
                  {r.outcome.confirmed.length > 0 && (
                    <span className="text-[#14532D]">confirmed {r.outcome.confirmed.join(', ')}. </span>
                  )}
                  {r.outcome.unclear.length > 0 && <span className="text-[#92400E]">still unclear: {r.outcome.unclear.join(', ')}. </span>}
                  {r.outcome.conflicts.length > 0 && (
                    <span className="font-medium text-[#991B1B]">conflicts with earlier: {r.outcome.conflicts.join(', ')}. </span>
                  )}
                  {r.outcome.confirmed.length + r.outcome.unclear.length + r.outcome.conflicts.length === 0 && (
                    <span className="text-[#57534E]">nothing in this reply answered an open item.</span>
                  )}
                </li>
              ))}
              {canUndo && onUndo && (
                <li className="pt-1">
                  <button
                    type="button"
                    onClick={onUndo}
                    className="inline-flex items-center gap-1.5 border border-[#E5DFD3] bg-white px-2.5 py-1 text-xs font-medium text-[#1C1917] hover:border-[#1E3A8A] cursor-pointer"
                  >
                    <Undo2 className="h-3.5 w-3.5" aria-hidden="true" />
                    Undo client reply {replies.length}
                  </button>
                  <span className="ml-2 text-[11px] text-[#57534E]">Restores the brief as it was before this reply, including any edits made since.</span>
                </li>
              )}
            </ul>
          )}
        </div>
      </div>
    </section>
  );
};
