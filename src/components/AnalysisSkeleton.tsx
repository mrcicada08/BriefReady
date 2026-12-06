import React from 'react';

export const AnalysisSkeleton: React.FC = () => {
  return (
    <div
      aria-busy="true"
      aria-label="Analyzing project request and verifying quotes"
      className="border border-[#E5DFD3] bg-white p-6"
    >
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#E5DFD3] pb-4">
        <div className="h-5 w-64 animate-pulse bg-[#F3EFE8]" />
        <div className="h-8 w-52 animate-pulse bg-[#F3EFE8]" />
      </div>

      <p className="mt-4 font-mono text-xs text-[#57534E]">
        Extracting explicit statements, checking every quote against your text, and scanning for vague terms...
      </p>

      <div className="mt-4 divide-y divide-[#E5DFD3] border-t border-[#E5DFD3]">
        {Array.from({ length: 6 }).map((_, idx) => (
          <div key={idx} className="space-y-2.5 py-4">
            <div className="h-3 w-44 animate-pulse bg-[#F3EFE8]" />
            <div className="h-4 w-72 animate-pulse bg-[#F3EFE8]" />
            <div className="h-3.5 w-full max-w-xl animate-pulse bg-[#FBF9F5]" />
          </div>
        ))}
      </div>
    </div>
  );
};
