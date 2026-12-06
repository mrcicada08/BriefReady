import React from 'react';

export type WorkspaceTab = 'audit' | 'brief' | 'questions';

interface TopBarProps {
  hasAnalysis: boolean;
  activeTab: WorkspaceTab;
  onSelectTab: (tab: WorkspaceTab) => void;
  onOpenSamples: () => void;
  onPrimaryAction: () => void;
  onResetToIntake: () => void;
}

export const TopBar: React.FC<TopBarProps> = ({
  hasAnalysis,
  activeTab,
  onSelectTab,
  onOpenSamples,
  onPrimaryAction,
  onResetToIntake,
}) => {
  return (
    <header className="no-print sticky top-0 z-30 border-b border-[#E5DFD3] bg-[#FBF9F5]/95 backdrop-blur-sm">
      <div className="mx-auto flex h-16 max-w-[1320px] items-center justify-between gap-8 px-4 sm:px-6 lg:px-8">
        {/* Zone 1: Single-element editorial wordmark */}
        <button
          type="button"
          onClick={onResetToIntake}
          className="font-serif text-xl font-semibold tracking-tight text-[#1C1917] transition-colors hover:text-[#1E3A8A] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#1E3A8A] whitespace-nowrap shrink-0 cursor-pointer"
        >
          BriefReady
        </button>

        {/* Zone 2: Concise single-line navigation links */}
        <nav
          aria-label="Workspace sections"
          className="hidden md:flex items-center gap-7 text-sm font-medium text-[#57534E]"
        >
          <button
            type="button"
            onClick={() => onSelectTab('audit')}
            disabled={!hasAnalysis}
            className={`py-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:cursor-not-allowed disabled:opacity-45 ${
              hasAnalysis && activeTab === 'audit'
                ? 'border-b-2 border-[#1E3A8A] text-[#1C1917]'
                : 'border-b-2 border-transparent hover:text-[#1C1917]'
            }`}
          >
            Scope Audit
          </button>
          <button
            type="button"
            onClick={() => onSelectTab('brief')}
            disabled={!hasAnalysis}
            className={`py-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:cursor-not-allowed disabled:opacity-45 ${
              hasAnalysis && activeTab === 'brief'
                ? 'border-b-2 border-[#1E3A8A] text-[#1C1917]'
                : 'border-b-2 border-transparent hover:text-[#1C1917]'
            }`}
          >
            Brief &amp; Checklist
          </button>
          <button
            type="button"
            onClick={() => onSelectTab('questions')}
            disabled={!hasAnalysis}
            className={`py-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:cursor-not-allowed disabled:opacity-45 ${
              hasAnalysis && activeTab === 'questions'
                ? 'border-b-2 border-[#1E3A8A] text-[#1C1917]'
                : 'border-b-2 border-transparent hover:text-[#1C1917]'
            }`}
          >
            Client Questions
          </button>
          <button
            type="button"
            onClick={onOpenSamples}
            className="py-1 border-b-2 border-transparent hover:text-[#1C1917] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Samples
          </button>
        </nav>

        {/* Zone 3: Single primary action */}
        <div className="flex items-center shrink-0">
          <button
            type="button"
            onClick={onPrimaryAction}
            className="min-h-10 rounded-md bg-[#1E3A8A] px-4 py-2 text-sm font-medium text-white transition-colors duration-150 hover:bg-[#172F72] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1E3A8A] whitespace-nowrap shrink-0 cursor-pointer"
          >
            {hasAnalysis ? 'Copy & Export' : 'Try Sample'}
          </button>
        </div>
      </div>
    </header>
  );
};
