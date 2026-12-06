import React, { useState } from 'react';
import { Plus, Trash2, CornerDownRight } from 'lucide-react';
import {
  ORIGIN_LABELS,
  TBC_LITERAL,
  type BriefFieldKey,
  type DeliverableChecklistItem,
  type DraftBriefField,
} from '../types/brief.ts';

interface BriefChecklistTabProps {
  projectTitle: string;
  onProjectTitleChange: (title: string) => void;
  briefFields: DraftBriefField[];
  onUpdateBriefField: (key: BriefFieldKey, newValue: string) => void;
  deliverablesChecklist: DeliverableChecklistItem[];
  onToggleDeliverable: (id: string) => void;
  onUpdateDeliverable: (id: string, text: string) => void;
  onAddDeliverable: (text: string) => void;
  onRemoveDeliverable: (id: string) => void;
}

export const BriefChecklistTab: React.FC<BriefChecklistTabProps> = ({
  projectTitle,
  onProjectTitleChange,
  briefFields,
  onUpdateBriefField,
  deliverablesChecklist,
  onToggleDeliverable,
  onUpdateDeliverable,
  onAddDeliverable,
  onRemoveDeliverable,
}) => {
  const [newDeliverable, setNewDeliverable] = useState('');

  const handleAddDeliverable = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newDeliverable.trim();
    if (!trimmed) return;
    onAddDeliverable(trimmed);
    setNewDeliverable('');
  };

  const tbcCount = briefFields.filter((f) => f.isTbc).length;
  const completedDeliverables = deliverablesChecklist.filter((d) => d.checked).length;

  return (
    <div className="space-y-9">
      {/* Editable Brief Header */}
      <div className="border-b border-[#E5DFD3] pb-5">
        <label htmlFor="brief-project-title" className="block text-xs font-medium text-[#57534E]">
          Draft Brief Title · Editable
        </label>
        <input
          id="brief-project-title"
          type="text"
          value={projectTitle}
          onChange={(e) => onProjectTitleChange(e.target.value)}
          className="mt-1.5 w-full bg-transparent font-serif text-2xl font-semibold text-[#1C1917] focus:border-b focus:border-[#1E3A8A] focus:outline-none"
        />
        <p className="mt-2 text-xs text-[#57534E]">
          Populated strictly from verified client text and answers added by you.{' '}
          <span className="font-mono tabular-nums font-medium text-[#1C1917]">
            {tbcCount} field{tbcCount === 1 ? '' : 's'} marked To be confirmed.
          </span>
        </p>
      </div>

      {/* Structured Draft Brief Fields */}
      <div>
        <h3 className="font-serif text-lg font-semibold text-[#1C1917]">
          Project Specification
        </h3>
        <div className="mt-3 divide-y divide-[#E5DFD3] border-t border-b border-[#E5DFD3]">
          {briefFields.map((field) => (
            <div
              key={field.key}
              className="grid grid-cols-1 gap-2 py-3.5 sm:grid-cols-12 sm:gap-5"
            >
              <div className="sm:col-span-4">
                <label
                  htmlFor={`brief-field-${field.key}`}
                  className="block text-sm font-medium text-[#1C1917]"
                >
                  {field.label}
                </label>
                <div className="mt-0.5 text-xs">
                  {field.isTbc ? (
                    <span className="font-medium text-[#991B1B]">Unresolved</span>
                  ) : (
                    <span
                      className={
                        field.origin === 'user'
                          ? 'font-semibold text-[#1E3A8A]'
                          : 'text-[#14532D]'
                      }
                    >
                      {ORIGIN_LABELS[field.origin]}
                    </span>
                  )}
                </div>
              </div>

              <div className="sm:col-span-8">
                <textarea
                  id={`brief-field-${field.key}`}
                  value={field.value}
                  onChange={(e) => onUpdateBriefField(field.key, e.target.value)}
                  rows={field.value.length > 90 ? 3 : 2}
                  placeholder={TBC_LITERAL}
                  className={`w-full resize-y border border-transparent bg-[#FBF9F5] px-3 py-2 text-sm leading-relaxed transition-colors hover:border-[#E5DFD3] focus:border-[#1E3A8A] focus:bg-white focus:outline-none ${
                    field.isTbc
                      ? 'italic text-[#991B1B]/90'
                      : 'text-[#1C1917]'
                  }`}
                />
                {field.sourceQuote && !field.isTbc && field.origin === 'client' && (
                  <p className="mt-1 inline-flex items-baseline gap-1 font-mono text-[11px] text-[#57534E]">
                    <CornerDownRight className="h-3 w-3 shrink-0" aria-hidden="true" />
                    <span>&ldquo;{field.sourceQuote}&rdquo;</span>
                  </p>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Confirmed-Only Deliverables Checklist */}
      <div>
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h3 className="font-serif text-lg font-semibold text-[#1C1917]">
            Deliverables Checklist
          </h3>
          <span className="font-mono text-xs tabular-nums text-[#57534E]">
            {completedDeliverables} / {deliverablesChecklist.length} checked · Confirmed &amp; added items only
          </span>
        </div>

        {deliverablesChecklist.length === 0 ? (
          <p className="mt-3 border-t border-b border-[#E5DFD3] py-5 text-sm text-[#57534E]">
            No explicit deliverables were verified in the client request yet. Resolve missing scope
            items or add confirmed deliverables below.
          </p>
        ) : (
          <ul className="mt-3 divide-y divide-[#E5DFD3] border-t border-b border-[#E5DFD3]">
            {deliverablesChecklist.map((item) => (
              <li key={item.id} className="flex items-start gap-3 py-3">
                <input
                  type="checkbox"
                  checked={item.checked}
                  onChange={() => onToggleDeliverable(item.id)}
                  aria-label={`Mark "${item.text}" complete`}
                  className="mt-2 h-4 w-4 shrink-0 accent-[#1E3A8A] cursor-pointer"
                />
                <div className="min-w-0 flex-1">
                  <input
                    type="text"
                    value={item.text}
                    onChange={(e) => onUpdateDeliverable(item.id, e.target.value)}
                    aria-label="Deliverable text"
                    className={`w-full bg-transparent py-1 text-sm focus:border-b focus:border-[#1E3A8A] focus:outline-none ${
                      item.checked ? 'line-through text-[#57534E]' : 'text-[#1C1917]'
                    }`}
                  />
                  <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-[#57534E]">
                    <span
                      className={
                        item.origin === 'user'
                          ? 'font-semibold text-[#1E3A8A]'
                          : 'text-[#14532D]'
                      }
                    >
                      {ORIGIN_LABELS[item.origin]}
                    </span>
                    {item.sourceQuote && item.origin === 'client' && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono text-[11px] truncate max-w-md">
                          &ldquo;{item.sourceQuote}&rdquo;
                        </span>
                      </>
                    )}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onRemoveDeliverable(item.id)}
                  aria-label={`Remove "${item.text}"`}
                  className="mt-1 inline-flex h-8 w-8 shrink-0 items-center justify-center text-[#57534E] transition-colors hover:text-[#991B1B] cursor-pointer"
                >
                  <Trash2 className="h-4 w-4" aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
        )}

        {/* Add confirmed deliverable form */}
        <form onSubmit={handleAddDeliverable} className="mt-4 flex flex-wrap gap-2">
          <label htmlFor="new-deliverable-input" className="sr-only">
            Add confirmed deliverable
          </label>
          <input
            id="new-deliverable-input"
            type="text"
            value={newDeliverable}
            onChange={(e) => setNewDeliverable(e.target.value)}
            placeholder="Add a deliverable confirmed with the client (tagged Added by you)..."
            className="min-h-10 flex-1 min-w-[220px] border border-[#E5DFD3] bg-[#FBF9F5] px-3 py-2 text-sm text-[#1C1917] placeholder:text-[#57534E]/65 focus:border-[#1E3A8A] focus:bg-white focus:outline-none"
          />
          <button
            type="submit"
            disabled={newDeliverable.trim().length === 0}
            className="inline-flex min-h-10 items-center gap-1.5 border border-[#1C1917] bg-[#1C1917] px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-[#1E3A8A] hover:border-[#1E3A8A] disabled:opacity-45 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            Add Deliverable
          </button>
        </form>
      </div>
    </div>
  );
};
