import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AlertCircle, Copy, Printer, RefreshCw } from 'lucide-react';
import {
  TBC_LITERAL,
  type BriefAnalysisResult,
  type BriefFieldKey,
  type ProjectType,
  type QuestionPriority,
  type TextSpan,
} from './types/brief.ts';
import { SAMPLE_REQUESTS, type SampleRequest } from './data/samples.ts';
import { maskPii } from './utils/pii.ts';
import {
  formatBriefAsMarkdown,
  formatQuestionsAsChat,
  formatQuestionsAsEmail,
} from './utils/exporters.ts';
import { TopBar, type WorkspaceTab } from './components/TopBar.tsx';
import { OriginalRequestPane } from './components/OriginalRequestPane.tsx';
import { ScopeAuditTab } from './components/ScopeAuditTab.tsx';
import { BriefChecklistTab } from './components/BriefChecklistTab.tsx';
import { ClientQuestionsTab } from './components/ClientQuestionsTab.tsx';
import { ExportModal } from './components/ExportModal.tsx';
import { PrintBriefView } from './components/PrintBriefView.tsx';
import { AnalysisSkeleton } from './components/AnalysisSkeleton.tsx';

const STORAGE_KEY = 'briefready_session_v1';

interface StoredSession {
  requestText: string;
  projectType: ProjectType;
  analysis: BriefAnalysisResult | null;
  baselineAnalysis: BriefAnalysisResult | null;
}

function loadStoredSession(): StoredSession | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredSession>;
    if (typeof parsed.requestText !== 'string') return null;
    return {
      requestText: parsed.requestText,
      projectType:
        parsed.projectType === 'website' ||
        parsed.projectType === 'app' ||
        parsed.projectType === 'redesign' ||
        parsed.projectType === 'other'
          ? parsed.projectType
          : 'website',
      analysis: parsed.analysis ?? null,
      baselineAnalysis: parsed.baselineAnalysis ?? parsed.analysis ?? null,
    };
  } catch {
    return null;
  }
}

export default function App() {
  const initialSession = useRef(loadStoredSession());

  const [requestText, setRequestText] = useState<string>(
    initialSession.current?.requestText ?? '',
  );
  const [projectType, setProjectType] = useState<ProjectType>(
    initialSession.current?.projectType ?? 'website',
  );
  const [analysis, setAnalysis] = useState<BriefAnalysisResult | null>(
    initialSession.current?.analysis ?? null,
  );
  const [baselineAnalysis, setBaselineAnalysis] = useState<BriefAnalysisResult | null>(
    initialSession.current?.baselineAnalysis ?? null,
  );

  const [activeTab, setActiveTab] = useState<WorkspaceTab>('audit');
  const [isEditingRaw, setIsEditingRaw] = useState<boolean>(!initialSession.current?.analysis);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const [preMaskBackup, setPreMaskBackup] = useState<string | null>(null);
  const [activeHighlightSpan, setActiveHighlightSpan] = useState<TextSpan | null>(null);
  const [focusedRefId, setFocusedRefId] = useState<string | null>(null);
  const [showExportModal, setShowExportModal] = useState<boolean>(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const samplesRef = useRef<HTMLDivElement | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToastMessage(null);
    }, 2800);
  }, []);

  useEffect(() => {
    try {
      const payload: StoredSession = {
        requestText,
        projectType,
        analysis,
        baselineAnalysis,
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // Ignore storage quota errors cleanly
    }
  }, [requestText, projectType, analysis, baselineAnalysis]);

  const runAnalysis = useCallback(
    async (textOverride?: string, typeOverride?: ProjectType) => {
      const textToAnalyze = (textOverride ?? requestText).trim();
      const typeToAnalyze = typeOverride ?? projectType;
      if (!textToAnalyze) {
        setErrorMessage('Paste a client request before running an analysis.');
        return;
      }

      setIsLoading(true);
      setErrorMessage(null);
      setActiveHighlightSpan(null);
      setFocusedRefId(null);

      try {
        const res = await fetch('/api/analyze', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            requestText: textToAnalyze,
            projectType: typeToAnalyze,
          }),
        });

        const payload = (await res.json()) as BriefAnalysisResult & { error?: string };
        if (!res.ok) {
          throw new Error(payload.error || `Analysis failed (HTTP ${res.status}).`);
        }

        setAnalysis(payload);
        setBaselineAnalysis(payload);
        setIsEditingRaw(false);
        setActiveTab('audit');
      } catch (err) {
        setErrorMessage(
          err instanceof Error
            ? err.message
            : 'Unable to reach the analysis service. Please try again.',
        );
      } finally {
        setIsLoading(false);
      }
    },
    [requestText, projectType],
  );

  const handleRequestTextChange = (next: string) => {
    setRequestText(next);
    setErrorMessage(null);
    if (preMaskBackup !== null && next === preMaskBackup) {
      setPreMaskBackup(null);
    }
  };

  const handleMaskPii = () => {
    setPreMaskBackup(requestText);
    const masked = maskPii(requestText);
    setRequestText(masked);
    showToast('Masked email addresses and phone numbers locally');
  };

  const handleUndoMaskPii = () => {
    if (preMaskBackup !== null) {
      setRequestText(preMaskBackup);
      setPreMaskBackup(null);
      showToast('Restored original contact details');
    }
  };

  const handleLoadSample = (sample: SampleRequest) => {
    setRequestText(sample.text);
    setProjectType(sample.projectType);
    setPreMaskBackup(null);
    setErrorMessage(null);
    setIsEditingRaw(true);
    setActiveHighlightSpan(null);
    setFocusedRefId(null);
    showToast(`Loaded sample: ${sample.title}`);
  };

  const handleClear = () => {
    setRequestText('');
    setPreMaskBackup(null);
    setAnalysis(null);
    setBaselineAnalysis(null);
    setErrorMessage(null);
    setIsEditingRaw(true);
    setActiveHighlightSpan(null);
    setFocusedRefId(null);
  };

  const handleResetToIntake = () => {
    setIsEditingRaw(true);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleOpenSamples = () => {
    setIsEditingRaw(true);
    setTimeout(() => {
      samplesRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 60);
  };

  const handlePrimaryHeaderAction = () => {
    if (analysis) {
      setShowExportModal(true);
    } else {
      const starter = SAMPLE_REQUESTS[0];
      setRequestText(starter.text);
      setProjectType(starter.projectType);
      setPreMaskBackup(null);
      void runAnalysis(starter.text, starter.projectType);
    }
  };

  const handleHighlightSpan = (span: TextSpan, refId: string) => {
    setIsEditingRaw(false);
    setActiveHighlightSpan(span);
    setFocusedRefId(refId);
  };

  const handleClickAnnotatedSpan = (refId: string, span: TextSpan) => {
    setActiveTab('audit');
    setActiveHighlightSpan(span);
    setFocusedRefId(refId);
    setTimeout(() => {
      const el = document.getElementById(`audit-item-${refId}`);
      el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 50);
  };

  // Resolve a Missing or Unclear item with user's answer -> stamped "Added by you"
  const handleResolveItem = (itemId: string, answerText: string, addToChecklist: boolean) => {
    setAnalysis((prev) => {
      if (!prev) return prev;
      const target = prev.auditItems.find((i) => i.id === itemId);
      if (!target) return prev;

      const updatedAudit = prev.auditItems.map((item) => {
        if (item.id !== itemId) return item;
        return {
          ...item,
          status: 'confirmed' as const,
          origin: 'user' as const,
          summary: answerText,
          resolutionText: answerText,
          reason: null,
          verificationNote: null,
        };
      });

      const updatedFields = target.briefFieldKey
        ? prev.briefFields.map((field) => {
            if (field.key !== target.briefFieldKey) return field;
            return {
              ...field,
              value: answerText,
              isTbc: false,
              origin: 'user' as const,
              sourceQuote: null,
            };
          })
        : prev.briefFields;

      const updatedChecklist = addToChecklist
        ? [
            ...prev.deliverablesChecklist,
            {
              id: `deliv-user-${Date.now()}`,
              text: answerText,
              checked: false,
              origin: 'user' as const,
              sourceQuote: null,
            },
          ]
        : prev.deliverablesChecklist;

      return {
        ...prev,
        auditItems: updatedAudit,
        briefFields: updatedFields,
        deliverablesChecklist: updatedChecklist,
      };
    });
    showToast('Saved resolution — marked as Added by you');
  };

  const handleUnresolveItem = (itemId: string) => {
    setAnalysis((prev) => {
      if (!prev) return prev;
      const originalItem = baselineAnalysis?.auditItems.find((i) => i.id === itemId);
      const originalField = originalItem?.briefFieldKey
        ? baselineAnalysis?.briefFields.find((f) => f.key === originalItem.briefFieldKey)
        : undefined;

      const updatedAudit = prev.auditItems.map((item) => {
        if (item.id !== itemId) return item;
        if (originalItem) return { ...originalItem };
        return {
          ...item,
          status: 'missing' as const,
          origin: 'tool' as const,
          summary: 'Not mentioned in the pasted request.',
          resolutionText: null,
        };
      });

      const updatedFields = originalItem?.briefFieldKey
        ? prev.briefFields.map((field) => {
            if (field.key !== originalItem.briefFieldKey) return field;
            if (originalField) return { ...originalField };
            return {
              ...field,
              value: TBC_LITERAL,
              isTbc: true,
              origin: 'tool' as const,
              sourceQuote: null,
            };
          })
        : prev.briefFields;

      return {
        ...prev,
        auditItems: updatedAudit,
        briefFields: updatedFields,
      };
    });
    showToast('Reverted item to original audit status');
  };

  const handleUpdateBriefField = (key: BriefFieldKey, newValue: string) => {
    setAnalysis((prev) => {
      if (!prev) return prev;
      const trimmed = newValue.trim();
      const isTbc = trimmed.length === 0 || trimmed.toLowerCase() === TBC_LITERAL.toLowerCase();

      return {
        ...prev,
        briefFields: prev.briefFields.map((f) => {
          if (f.key !== key) return f;
          return {
            ...f,
            value: newValue,
            isTbc,
            origin: isTbc ? 'tool' : 'user',
          };
        }),
      };
    });
  };

  const handleToggleDeliverable = (id: string) => {
    setAnalysis((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        deliverablesChecklist: prev.deliverablesChecklist.map((d) =>
          d.id === id ? { ...d, checked: !d.checked } : d,
        ),
      };
    });
  };

  const handleUpdateDeliverable = (id: string, text: string) => {
    setAnalysis((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        deliverablesChecklist: prev.deliverablesChecklist.map((d) =>
          d.id === id ? { ...d, text, origin: 'user' } : d,
        ),
      };
    });
  };

  const handleAddDeliverable = (text: string) => {
    setAnalysis((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        deliverablesChecklist: [
          ...prev.deliverablesChecklist,
          {
            id: `deliv-user-${Date.now()}`,
            text,
            checked: false,
            origin: 'user',
            sourceQuote: null,
          },
        ],
      };
    });
    showToast('Added deliverable (Added by you)');
  };

  const handleRemoveDeliverable = (id: string) => {
    setAnalysis((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        deliverablesChecklist: prev.deliverablesChecklist.filter((d) => d.id !== id),
      };
    });
  };

  const handleToggleQuestion = (id: string) => {
    setAnalysis((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        clientQuestions: prev.clientQuestions.map((q) =>
          q.id === id ? { ...q, included: !q.included } : q,
        ),
      };
    });
  };

  const handleUpdateQuestionText = (id: string, text: string) => {
    setAnalysis((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        clientQuestions: prev.clientQuestions.map((q) =>
          q.id === id ? { ...q, question: text, origin: 'user' } : q,
        ),
      };
    });
  };

  const handleUpdateQuestionPriority = (id: string, priority: QuestionPriority) => {
    const order: Record<QuestionPriority, number> = { high: 0, medium: 1, low: 2 };
    setAnalysis((prev) => {
      if (!prev) return prev;
      const updated = prev.clientQuestions.map((q) =>
        q.id === id ? { ...q, priority } : q,
      );
      updated.sort((a, b) => order[a.priority] - order[b.priority]);
      return { ...prev, clientQuestions: updated };
    });
  };

  const handleAddQuestion = (question: string, priority: QuestionPriority) => {
    const order: Record<QuestionPriority, number> = { high: 0, medium: 1, low: 2 };
    setAnalysis((prev) => {
      if (!prev) return prev;
      const updated = [
        ...prev.clientQuestions,
        {
          id: `q-user-${Date.now()}`,
          question,
          priority,
          reason: 'Custom question added by you.',
          included: true,
          origin: 'user' as const,
        },
      ];
      updated.sort((a, b) => order[a.priority] - order[b.priority]);
      return { ...prev, clientQuestions: updated };
    });
    showToast('Added custom client question');
  };

  const handleRemoveQuestion = (id: string) => {
    setAnalysis((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        clientQuestions: prev.clientQuestions.filter((q) => q.id !== id),
      };
    });
  };

  const handleSelectAllQuestions = (included: boolean) => {
    setAnalysis((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        clientQuestions: prev.clientQuestions.map((q) => ({ ...q, included })),
      };
    });
  };

  const copyText = async (text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      showToast(label);
    } catch {
      setShowExportModal(true);
      showToast('Clipboard blocked — copy directly from the export preview.');
    }
  };

  const counts = analysis
    ? {
        confirmed: analysis.auditItems.filter((i) => i.status === 'confirmed').length,
        unclear: analysis.auditItems.filter((i) => i.status === 'unclear').length,
        missing: analysis.auditItems.filter((i) => i.status === 'missing').length,
        selectedQuestions: analysis.clientQuestions.filter((q) => q.included).length,
      }
    : null;

  return (
    <div className="min-h-screen bg-[#FBF9F5] text-[#1C1917]">
      <TopBar
        hasAnalysis={analysis !== null}
        activeTab={activeTab}
        onSelectTab={(tab) => setActiveTab(tab)}
        onOpenSamples={handleOpenSamples}
        onPrimaryAction={handlePrimaryHeaderAction}
        onResetToIntake={handleResetToIntake}
      />

      <main className="no-print mx-auto max-w-[1320px] px-4 py-8 sm:px-6 lg:px-8 lg:py-10">
        {/* Editorial Page Lead — compact and scannable */}
        <section className="mb-8 border-b border-[#E5DFD3] pb-6">
          <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-end">
            <div className="max-w-2xl">
              <h1 className="font-serif text-3xl font-semibold tracking-tight text-[#1C1917] sm:text-4xl">
                Turn a vague client message into an honest project brief.
              </h1>
              <p className="mt-2.5 text-[15px] leading-relaxed text-[#57534E]">
                Every confirmed line cites the client&rsquo;s exact words. Vague phrasing is flagged,
                and omitted scoping decisions stay clearly marked{' '}
                <span className="font-medium text-[#1C1917]">To be confirmed</span>—never invented.
              </p>
            </div>

            {analysis && (
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() =>
                    void copyText(formatBriefAsMarkdown(analysis), 'Copied Markdown brief')
                  }
                  className="inline-flex min-h-9 items-center gap-1.5 border border-[#E5DFD3] bg-white px-3.5 py-1.5 text-xs font-medium text-[#1C1917] transition-colors hover:border-[#1C1917]/40 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                  Copy Markdown
                </button>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex min-h-9 items-center gap-1.5 border border-[#E5DFD3] bg-white px-3.5 py-1.5 text-xs font-medium text-[#1C1917] transition-colors hover:border-[#1C1917]/40 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Printer className="h-3.5 w-3.5" aria-hidden="true" />
                  Print PDF
                </button>
              </div>
            )}
          </div>
        </section>

        {/* Error banner with one-click retry */}
        {errorMessage && (
          <div
            role="alert"
            className="mb-6 flex flex-wrap items-center justify-between gap-4 border border-[#991B1B]/30 bg-[#FDECEB] px-5 py-3.5 text-sm text-[#991B1B]"
          >
            <div className="flex items-start gap-2.5">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{errorMessage}</span>
            </div>
            <button
              type="button"
              onClick={() => void runAnalysis()}
              disabled={isLoading || requestText.trim().length === 0}
              className="inline-flex min-h-8 items-center gap-1.5 border border-[#991B1B]/40 bg-white px-3 py-1 text-xs font-medium text-[#991B1B] hover:bg-[#991B1B] hover:text-white whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              Retry
            </button>
          </div>
        )}

        {/* Permanent 2-Column Split Workspace */}
        <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-12">
          {/* Left Column: Sticky Original Request Ledger */}
          <div className="lg:col-span-5 lg:sticky lg:top-24">
            <OriginalRequestPane
              requestText={requestText}
              onRequestTextChange={handleRequestTextChange}
              projectType={projectType}
              onProjectTypeChange={setProjectType}
              onAnalyze={() => void runAnalysis()}
              onLoadSample={handleLoadSample}
              onClear={handleClear}
              isLoading={isLoading}
              hasAnalysis={analysis !== null}
              isEditingRaw={isEditingRaw}
              onToggleEditRaw={setIsEditingRaw}
              preMaskBackup={preMaskBackup}
              onMaskPii={handleMaskPii}
              onUndoMaskPii={handleUndoMaskPii}
              auditItems={analysis?.auditItems ?? []}
              vagueTerms={analysis?.vagueTerms ?? []}
              activeHighlightSpan={activeHighlightSpan}
              onClickAnnotatedSpan={handleClickAnnotatedSpan}
              analyzedSourceText={analysis?.originalRequest ?? null}
              samplesSectionRef={samplesRef}
            />
          </div>

          {/* Right Column: Review Workbench or Zero-State Specification Guide */}
          <div className="lg:col-span-7">
            {isLoading ? (
              <AnalysisSkeleton />
            ) : analysis ? (
              <section
                aria-label="Brief review workbench"
                className="border border-[#E5DFD3] bg-white"
              >
                {/* Segmented Workbench Tab Bar */}
                <div
                  role="tablist"
                  aria-label="Brief views"
                  className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E5DFD3] bg-[#FBF9F5] px-5 pt-3"
                >
                  <div className="flex items-center gap-6 overflow-x-auto">
                    <button
                      role="tab"
                      type="button"
                      aria-selected={activeTab === 'audit'}
                      onClick={() => setActiveTab('audit')}
                      className={`pb-3 text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        activeTab === 'audit'
                          ? 'border-b-2 border-[#1E3A8A] text-[#1C1917]'
                          : 'border-b-2 border-transparent text-[#57534E] hover:text-[#1C1917]'
                      }`}
                    >
                      Scope Audit
                    </button>
                    <button
                      role="tab"
                      type="button"
                      aria-selected={activeTab === 'brief'}
                      onClick={() => setActiveTab('brief')}
                      className={`pb-3 text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        activeTab === 'brief'
                          ? 'border-b-2 border-[#1E3A8A] text-[#1C1917]'
                          : 'border-b-2 border-transparent text-[#57534E] hover:text-[#1C1917]'
                      }`}
                    >
                      Brief &amp; Checklist
                    </button>
                    <button
                      role="tab"
                      type="button"
                      aria-selected={activeTab === 'questions'}
                      onClick={() => setActiveTab('questions')}
                      className={`pb-3 text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        activeTab === 'questions'
                          ? 'border-b-2 border-[#1E3A8A] text-[#1C1917]'
                          : 'border-b-2 border-transparent text-[#57534E] hover:text-[#1C1917]'
                      }`}
                    >
                      Client Questions{' '}
                      <span className="font-mono text-xs tabular-nums text-[#57534E]">
                        ({counts?.selectedQuestions ?? 0})
                      </span>
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => setShowExportModal(true)}
                    className="mb-2 text-xs font-medium text-[#1E3A8A] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Export all formats
                  </button>
                </div>

                {/* Active Tab Content */}
                <div className="p-5 sm:p-6">
                  {activeTab === 'audit' && (
                    <ScopeAuditTab
                      auditItems={analysis.auditItems}
                      vagueTerms={analysis.vagueTerms}
                      focusedRefId={focusedRefId}
                      onHighlightSpan={handleHighlightSpan}
                      onResolveItem={handleResolveItem}
                      onUnresolveItem={handleUnresolveItem}
                    />
                  )}

                  {activeTab === 'brief' && (
                    <BriefChecklistTab
                      projectTitle={analysis.projectTitle}
                      onProjectTitleChange={(title) =>
                        setAnalysis((prev) => (prev ? { ...prev, projectTitle: title } : prev))
                      }
                      briefFields={analysis.briefFields}
                      onUpdateBriefField={handleUpdateBriefField}
                      deliverablesChecklist={analysis.deliverablesChecklist}
                      onToggleDeliverable={handleToggleDeliverable}
                      onUpdateDeliverable={handleUpdateDeliverable}
                      onAddDeliverable={handleAddDeliverable}
                      onRemoveDeliverable={handleRemoveDeliverable}
                    />
                  )}

                  {activeTab === 'questions' && (
                    <ClientQuestionsTab
                      questions={analysis.clientQuestions}
                      onToggleQuestion={handleToggleQuestion}
                      onUpdateQuestionText={handleUpdateQuestionText}
                      onUpdateQuestionPriority={handleUpdateQuestionPriority}
                      onAddQuestion={handleAddQuestion}
                      onRemoveQuestion={handleRemoveQuestion}
                      onSelectAll={handleSelectAllQuestions}
                      onCopyEmail={() =>
                        void copyText(
                          formatQuestionsAsEmail(analysis),
                          'Copied client questions as email',
                        )
                      }
                      onCopyChat={() =>
                        void copyText(
                          formatQuestionsAsChat(analysis),
                          'Copied client questions as short chat message',
                        )
                      }
                    />
                  )}
                </div>

                {/* Stated limits editorial footer */}
                <footer className="border-t border-[#E5DFD3] bg-[#FBF9F5] px-6 py-3.5 text-xs leading-relaxed text-[#57534E]">
                  <span className="font-semibold text-[#1C1917]">Stated limit:</span> Automated
                  extraction verifies verbatim quotes against the pasted text and can miss
                  requirements that are only implied. Keep the original client request visible
                  beside the brief as you edit.
                </footer>
              </section>
            ) : (
              /* Zero-state Editorial Reference Ledger */
              <section className="border border-[#E5DFD3] bg-white p-6 sm:p-8">
                <h2 className="font-serif text-2xl font-semibold text-[#1C1917]">
                  How BriefReady prevents silent assumptions
                </h2>
                <p className="mt-2 max-w-2xl text-sm leading-relaxed text-[#57534E]">
                  General chatbots fill missing gaps with plausible guesses. BriefReady evaluates
                  your pasted request against a fixed 10-point scoping checklist for the chosen
                  project type and verifies every cited phrase in server code.
                </p>

                {/* Three-label contract */}
                <dl className="mt-6 divide-y divide-[#E5DFD3] border-t border-b border-[#E5DFD3]">
                  <div className="grid grid-cols-1 gap-1.5 py-4 sm:grid-cols-12 sm:gap-4">
                    <dt className="sm:col-span-3 text-sm font-semibold text-[#14532D]">
                      Confirmed
                    </dt>
                    <dd className="sm:col-span-9 text-sm leading-relaxed text-[#1C1917]/90">
                      Explicitly stated in the request and matched verbatim to the client&rsquo;s
                      exact words. Only confirmed items (and answers you manually add) enter the
                      draft brief.
                    </dd>
                  </div>
                  <div className="grid grid-cols-1 gap-1.5 py-4 sm:grid-cols-12 sm:gap-4">
                    <dt className="sm:col-span-3 text-sm font-semibold text-[#92400E]">
                      Unclear
                    </dt>
                    <dd className="sm:col-span-9 text-sm leading-relaxed text-[#1C1917]/90">
                      Mentioned using subjective or unquantified language—such as{' '}
                      <span className="font-mono text-xs">&ldquo;modern&rdquo;</span>,{' '}
                      <span className="font-mono text-xs">&ldquo;simple&rdquo;</span>, or{' '}
                      <span className="font-mono text-xs">&ldquo;quickly&rdquo;</span>—or a claim
                      whose quote failed verification.
                    </dd>
                  </div>
                  <div className="grid grid-cols-1 gap-1.5 py-4 sm:grid-cols-12 sm:gap-4">
                    <dt className="sm:col-span-3 text-sm font-semibold text-[#991B1B]">
                      Missing
                    </dt>
                    <dd className="sm:col-span-9 text-sm leading-relaxed text-[#1C1917]/90">
                      Required decisions the request never mentions (pages, content owner, deadline,
                      budget, revision rounds, definition of done). These remain{' '}
                      <span className="italic">To be confirmed</span> until resolved.
                    </dd>
                  </div>
                </dl>

                {/* Concrete example table matching the problem statement */}
                <div className="mt-6">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <h3 className="text-sm font-semibold text-[#1C1917]">
                      Example: &ldquo;Build a modern website quickly&rdquo;
                    </h3>
                    <button
                      type="button"
                      onClick={() => {
                        const starter = SAMPLE_REQUESTS[0];
                        setRequestText(starter.text);
                        setProjectType(starter.projectType);
                        void runAnalysis(starter.text, starter.projectType);
                      }}
                      className="text-xs font-medium text-[#1E3A8A] hover:underline cursor-pointer"
                    >
                      Run this example now
                    </button>
                  </div>

                  <div className="mt-3 overflow-x-auto border border-[#E5DFD3]">
                    <table className="w-full border-collapse text-left text-xs">
                      <thead>
                        <tr className="border-b border-[#E5DFD3] bg-[#FBF9F5] text-[#57534E]">
                          <th className="px-3.5 py-2.5 font-semibold">Label</th>
                          <th className="px-3.5 py-2.5 font-semibold">Scope item</th>
                          <th className="px-3.5 py-2.5 font-semibold">Evidence / Output</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E5DFD3]">
                        <tr>
                          <td className="px-3.5 py-2.5 font-semibold text-[#14532D] whitespace-nowrap">
                            Confirmed
                          </td>
                          <td className="px-3.5 py-2.5 text-[#1C1917]">Deliverable: a website</td>
                          <td className="px-3.5 py-2.5 font-mono text-[#57534E]">
                            &ldquo;Build a modern website quickly&rdquo;
                          </td>
                        </tr>
                        <tr>
                          <td className="px-3.5 py-2.5 font-semibold text-[#92400E] whitespace-nowrap">
                            Unclear
                          </td>
                          <td className="px-3.5 py-2.5 text-[#1C1917]">Visual style; timeline</td>
                          <td className="px-3.5 py-2.5 text-[#57534E]">
                            &ldquo;modern&rdquo; (no style reference); &ldquo;quickly&rdquo; (no
                            date)
                          </td>
                        </tr>
                        <tr>
                          <td className="px-3.5 py-2.5 font-semibold text-[#991B1B] whitespace-nowrap">
                            Missing
                          </td>
                          <td className="px-3.5 py-2.5 text-[#1C1917]">
                            Pages, features, content owner, deadline, budget, review rounds,
                            definition of done
                          </td>
                          <td className="px-3.5 py-2.5 italic text-[#57534E]">
                            Shown as To be confirmed in the brief
                          </td>
                        </tr>
                      </tbody>
                    </table>
                  </div>
                </div>
              </section>
            )}
          </div>
        </div>
      </main>

      {/* Printable Folio (visible only during Print to PDF) */}
      {analysis && <PrintBriefView data={analysis} />}

      {/* Copy & Export Modal */}
      {showExportModal && analysis && (
        <ExportModal
          data={analysis}
          onClose={() => setShowExportModal(false)}
          onCopySuccess={showToast}
        />
      )}

      {/* Quiet Toast Feedback */}
      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className="no-print fixed bottom-5 right-5 z-50 border border-[#1C1917] bg-[#1C1917] px-4 py-2.5 text-xs font-medium text-white shadow-md"
        >
          {toastMessage}
        </div>
      )}
    </div>
  );
}
