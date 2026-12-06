import React, { useMemo, useState } from 'react';
import { Copy, Download, Printer, X } from 'lucide-react';
import type { BriefAnalysisResult } from '../types/brief.ts';
import {
  formatBriefAsJson,
  formatBriefAsMarkdown,
  formatBriefAsPlainText,
  formatQuestionsAsChat,
  formatQuestionsAsEmail,
} from '../utils/exporters.ts';

type ExportFormat = 'markdown' | 'plaintext' | 'email' | 'chat' | 'json';

interface ExportModalProps {
  data: BriefAnalysisResult;
  onClose: () => void;
  onCopySuccess: (label: string) => void;
}

const FORMAT_TABS: Array<{ key: ExportFormat; label: string; ext: string; mime: string }> = [
  { key: 'markdown', label: 'Markdown Brief', ext: 'md', mime: 'text/markdown;charset=utf-8' },
  { key: 'plaintext', label: 'Plain Text Brief', ext: 'txt', mime: 'text/plain;charset=utf-8' },
  { key: 'email', label: 'Questions (Email)', ext: 'txt', mime: 'text/plain;charset=utf-8' },
  { key: 'chat', label: 'Questions (Chat)', ext: 'txt', mime: 'text/plain;charset=utf-8' },
  { key: 'json', label: 'Structured JSON', ext: 'json', mime: 'application/json;charset=utf-8' },
];

export const ExportModal: React.FC<ExportModalProps> = ({ data, onClose, onCopySuccess }) => {
  const [format, setFormat] = useState<ExportFormat>('markdown');

  const content = useMemo(() => {
    switch (format) {
      case 'markdown':
        return formatBriefAsMarkdown(data);
      case 'plaintext':
        return formatBriefAsPlainText(data);
      case 'email':
        return formatQuestionsAsEmail(data);
      case 'chat':
        return formatQuestionsAsChat(data);
      case 'json':
        return formatBriefAsJson(data);
    }
  }, [data, format]);

  const currentTab = FORMAT_TABS.find((t) => t.key === format)!;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(content);
      onCopySuccess(`Copied ${currentTab.label} to clipboard`);
    } catch {
      onCopySuccess('Unable to access clipboard — select and copy from the preview.');
    }
  };

  const handleDownload = () => {
    const slug = data.projectTitle
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'briefready';
    const blob = new Blob([content], { type: currentTab.mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${slug}-${format}.${currentTab.ext}`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    onCopySuccess(`Downloaded ${slug}-${format}.${currentTab.ext}`);
  };

  const handlePrint = () => {
    onClose();
    setTimeout(() => {
      window.print();
    }, 100);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="export-dialog-title"
      className="no-print fixed inset-0 z-50 flex items-center justify-center bg-[#1C1917]/45 p-4"
    >
      <div className="flex max-h-[90vh] w-full max-w-3xl flex-col border border-[#E5DFD3] bg-white shadow-lg">
        {/* Header */}
        <div className="flex items-center justify-between gap-4 border-b border-[#E5DFD3] px-6 py-4">
          <div>
            <h2 id="export-dialog-title" className="font-serif text-xl font-semibold text-[#1C1917]">
              Copy, Export &amp; Print
            </h2>
            <p className="mt-0.5 text-xs text-[#57534E]">
              Review the exact output before copying or downloading. Nothing is ever sent automatically.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close export modal"
            className="inline-flex h-9 w-9 items-center justify-center text-[#57534E] hover:text-[#1C1917] cursor-pointer"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        {/* Format tabs */}
        <div className="flex flex-wrap items-center gap-1 border-b border-[#E5DFD3] bg-[#FBF9F5] px-6 py-2.5">
          {FORMAT_TABS.map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setFormat(tab.key)}
              className={`min-h-8 px-3 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                format === tab.key
                  ? 'bg-[#1C1917] text-white'
                  : 'text-[#57534E] hover:text-[#1C1917]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Preview */}
        <div className="flex-1 overflow-y-auto bg-[#FBF9F5] p-6">
          <pre className="whitespace-pre-wrap break-words border border-[#E5DFD3] bg-white p-4 font-mono text-xs leading-relaxed text-[#1C1917]">
            {content}
          </pre>
        </div>

        {/* Footer actions */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#E5DFD3] bg-white px-6 py-4">
          <button
            type="button"
            onClick={handlePrint}
            className="inline-flex min-h-10 items-center gap-1.5 border border-[#E5DFD3] bg-[#FBF9F5] px-4 py-2 text-xs font-medium text-[#1C1917] transition-colors hover:border-[#1C1917]/40 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Printer className="h-4 w-4" aria-hidden="true" />
            Print to PDF
          </button>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={handleDownload}
              className="inline-flex min-h-10 items-center gap-1.5 border border-[#E5DFD3] bg-white px-4 py-2 text-xs font-medium text-[#1C1917] transition-colors hover:border-[#1C1917]/40 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Download className="h-4 w-4" aria-hidden="true" />
              Download .{currentTab.ext}
            </button>
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex min-h-10 items-center gap-1.5 rounded bg-[#1E3A8A] px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-[#172F72] whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Copy className="h-4 w-4" aria-hidden="true" />
              Copy {currentTab.label}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
