import React, { useMemo, useState } from 'react';
import { Copy, Plus, Trash2 } from 'lucide-react';
import {
  MAX_CLIENT_QUESTIONS,
  ORIGIN_LABELS,
  type BriefAnalysisResult,
  type ClientQuestion,
  type QuestionPriority,
} from '../types/brief.ts';
import { formatQuestionsAsChat, formatQuestionsAsEmail } from '../utils/exporters.ts';

interface ClientQuestionsTabProps {
  analysis: BriefAnalysisResult;
  questions: ClientQuestion[];
  onToggleQuestion: (id: string) => void;
  onUpdateQuestionText: (id: string, text: string) => void;
  onUpdateQuestionPriority: (id: string, priority: QuestionPriority) => void;
  onAddQuestion: (question: string, priority: QuestionPriority) => void;
  onRemoveQuestion: (id: string) => void;
  onSelectAll: (included: boolean) => void;
  onCopyFormatted: (format: 'email' | 'chat', text: string) => void;
}

const PRIORITY_STYLES: Record<QuestionPriority, { label: string; textClass: string }> = {
  high: { label: 'High priority', textClass: 'text-[#991B1B]' },
  medium: { label: 'Medium priority', textClass: 'text-[#92400E]' },
  low: { label: 'Low priority', textClass: 'text-[#57534E]' },
};

export const ClientQuestionsTab: React.FC<ClientQuestionsTabProps> = ({
  analysis,
  questions,
  onToggleQuestion,
  onUpdateQuestionText,
  onUpdateQuestionPriority,
  onAddQuestion,
  onRemoveQuestion,
  onSelectAll,
  onCopyFormatted,
}) => {
  const [newQuestion, setNewQuestion] = useState('');
  const [newPriority, setNewPriority] = useState<QuestionPriority>('high');
  const [messageFormat, setMessageFormat] = useState<'email' | 'chat'>('email');

  const selectedCount = questions.filter((q) => q.included).length;

  const formattedPreview = useMemo(() => {
    return messageFormat === 'email'
      ? formatQuestionsAsEmail(analysis)
      : formatQuestionsAsChat(analysis);
  }, [analysis, messageFormat]);

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newQuestion.trim();
    if (!trimmed) return;
    onAddQuestion(trimmed, newPriority);
    setNewQuestion('');
  };

  return (
    <div className="space-y-6">
      {/* Action header with Email / Short Chat format toggle */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#E5DFD3] pb-4">
        <div>
          <p className="font-mono text-sm tabular-nums text-[#1C1917]">
            {selectedCount} of {questions.length} selected
          </p>
          <p className="mt-0.5 text-xs text-[#57534E]">
            Prioritized suggestions (capped at {MAX_CLIENT_QUESTIONS} from analysis). Tick what you
            want to send—nothing is sent automatically.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div
            role="group"
            aria-label="Reply format"
            className="inline-flex items-center border border-[#E5DFD3] bg-[#FBF9F5] p-0.5"
          >
            <button
              type="button"
              onClick={() => setMessageFormat('email')}
              className={`min-h-8 px-3 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                messageFormat === 'email'
                  ? 'bg-[#1C1917] text-white'
                  : 'text-[#57534E] hover:text-[#1C1917]'
              }`}
            >
              Email
            </button>
            <button
              type="button"
              onClick={() => setMessageFormat('chat')}
              className={`min-h-8 px-3 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                messageFormat === 'chat'
                  ? 'bg-[#1C1917] text-white'
                  : 'text-[#57534E] hover:text-[#1C1917]'
              }`}
            >
              Short Chat
            </button>
          </div>

          <button
            type="button"
            onClick={() => onCopyFormatted(messageFormat, formattedPreview)}
            disabled={selectedCount === 0}
            className="inline-flex min-h-9 items-center gap-1.5 rounded bg-[#1E3A8A] px-3.5 py-1.5 text-xs font-medium text-white transition-colors hover:bg-[#172F72] disabled:opacity-45 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Copy className="h-3.5 w-3.5" aria-hidden="true" />
            Copy {messageFormat === 'email' ? 'Email' : 'Chat Message'}
          </button>
        </div>
      </div>

      {/* Bulk select helper */}
      {questions.length > 0 && (
        <div className="flex items-center justify-end gap-3 text-xs text-[#57534E]">
          <button
            type="button"
            onClick={() => onSelectAll(true)}
            className="hover:text-[#1E3A8A] hover:underline cursor-pointer"
          >
            Select all
          </button>
          <span aria-hidden="true">·</span>
          <button
            type="button"
            onClick={() => onSelectAll(false)}
            className="hover:text-[#1E3A8A] hover:underline cursor-pointer"
          >
            Deselect all
          </button>
        </div>
      )}

      {/* Question rows */}
      {questions.length === 0 ? (
        <p className="border-t border-b border-[#E5DFD3] py-6 text-sm text-[#57534E]">
          No open questions listed. Add a custom question below if you need to clarify anything else.
        </p>
      ) : (
        <ol className="divide-y divide-[#E5DFD3] border-t border-b border-[#E5DFD3]">
          {questions.map((q, idx) => {
            const pStyle = PRIORITY_STYLES[q.priority];
            return (
              <li
                key={q.id}
                className={`flex items-start gap-3 py-4 transition-opacity ${
                  q.included ? 'opacity-100' : 'opacity-55'
                }`}
              >
                <input
                  type="checkbox"
                  checked={q.included}
                  onChange={() => onToggleQuestion(q.id)}
                  aria-label={`Include question ${idx + 1}`}
                  className="mt-1.5 h-4 w-4 shrink-0 accent-[#1E3A8A] cursor-pointer"
                />

                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="font-mono tabular-nums text-[#57534E]">
                      {String(idx + 1).padStart(2, '0')}.
                    </span>
                    <label htmlFor={`priority-${q.id}`} className="sr-only">
                      Question priority
                    </label>
                    <select
                      id={`priority-${q.id}`}
                      value={q.priority}
                      onChange={(e) =>
                        onUpdateQuestionPriority(q.id, e.target.value as QuestionPriority)
                      }
                      className={`bg-transparent font-semibold focus:outline-none cursor-pointer ${pStyle.textClass}`}
                    >
                      <option value="high">High priority</option>
                      <option value="medium">Medium priority</option>
                      <option value="low">Low priority</option>
                    </select>
                    <span className="text-[#57534E]" aria-hidden="true">
                      ·
                    </span>
                    <span
                      className={
                        q.origin === 'user' ? 'font-semibold text-[#1E3A8A]' : 'text-[#57534E]'
                      }
                    >
                      {ORIGIN_LABELS[q.origin]}
                    </span>
                  </div>

                  <textarea
                    value={q.question}
                    onChange={(e) => onUpdateQuestionText(q.id, e.target.value)}
                    rows={2}
                    aria-label={`Edit question ${idx + 1}`}
                    className="mt-1.5 w-full resize-y border border-transparent bg-[#FBF9F5] px-2.5 py-1.5 text-sm leading-relaxed text-[#1C1917] hover:border-[#E5DFD3] focus:border-[#1E3A8A] focus:bg-white focus:outline-none"
                  />

                  {q.reason && <p className="mt-1 text-xs text-[#57534E]">{q.reason}</p>}
                </div>

                <button
                  type="button"
                  onClick={() => onRemoveQuestion(q.id)}
                  aria-label={`Remove question ${idx + 1}`}
                  className="mt-1 inline-flex h-8 w-8 shrink-0 items-center justify-center text-[#57534E] transition-colors hover:text-[#991B1B] cursor-pointer"
                >
                  <Trash2 className="h-4 w-4" aria-hidden="true" />
                </button>
              </li>
            );
          })}
        </ol>
      )}

      {/* Add custom question */}
      <form onSubmit={handleAdd} className="flex flex-wrap items-center gap-2 pt-1">
        <label htmlFor="add-question-input" className="sr-only">
          Add a custom question for the client
        </label>
        <input
          id="add-question-input"
          type="text"
          value={newQuestion}
          onChange={(e) => setNewQuestion(e.target.value)}
          placeholder="Add your own question for the client..."
          className="min-h-10 flex-1 min-w-[220px] border border-[#E5DFD3] bg-[#FBF9F5] px-3 py-2 text-sm text-[#1C1917] placeholder:text-[#57534E]/65 focus:border-[#1E3A8A] focus:bg-white focus:outline-none"
        />
        <select
          value={newPriority}
          onChange={(e) => setNewPriority(e.target.value as QuestionPriority)}
          aria-label="New question priority"
          className="min-h-10 border border-[#E5DFD3] bg-white px-3 py-2 text-xs font-medium text-[#1C1917] focus:border-[#1E3A8A] focus:outline-none cursor-pointer"
        >
          <option value="high">High priority</option>
          <option value="medium">Medium priority</option>
          <option value="low">Low priority</option>
        </select>
        <button
          type="submit"
          disabled={newQuestion.trim().length === 0}
          className="inline-flex min-h-10 items-center gap-1.5 border border-[#1C1917] bg-[#1C1917] px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-[#1E3A8A] hover:border-[#1E3A8A] disabled:opacity-45 whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
          Add Question
        </button>
      </form>

      {/* Live preview of ready-to-send Email or Short Chat reply */}
      {selectedCount > 0 && (
        <div className="border-t border-[#E5DFD3] pt-5">
          <div className="flex items-baseline justify-between gap-2">
            <h3 className="text-xs font-semibold text-[#1C1917]">
              Ready-to-copy preview ({messageFormat === 'email' ? 'Email' : 'Short chat'})
            </h3>
            <span className="text-xs text-[#57534E]">Updates live as you tick or edit</span>
          </div>
          <pre className="mt-2 whitespace-pre-wrap break-words border border-[#E5DFD3] bg-[#FBF9F5] p-3.5 font-mono text-xs leading-relaxed text-[#1C1917]">
            {formattedPreview}
          </pre>
        </div>
      )}
    </div>
  );
};
