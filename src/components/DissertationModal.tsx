import React, { useMemo, useState } from 'react';
import { BookOpen, FileCode2, FileText, SlidersHorizontal, X } from 'lucide-react';
import {
  buildDissertationSections,
  DEFAULT_UON_METADATA,
  DissertationMetadata,
  downloadDissertationDoc,
  downloadDissertationHtml,
  downloadDissertationMarkdown,
} from '../analysis/dissertation';
import { AnalysisPipelineResult } from '../analysis/types';

interface DissertationModalProps {
  open: boolean;
  onClose: () => void;
  result: AnalysisPipelineResult;
}

export const DissertationModal: React.FC<DissertationModalProps> = ({
  open,
  onClose,
  result,
}) => {
  const [meta, setMeta] = useState<DissertationMetadata>(DEFAULT_UON_METADATA);
  const [showMetaEditor, setShowMetaEditor] = useState(false);
  const [activeSectionId, setActiveSectionId] = useState<string>('preliminaries');

  const sections = useMemo(() => buildDissertationSections(result, meta), [result, meta]);
  const activeSection = sections.find((s) => s.id === activeSectionId) ?? sections[0];

  if (!open) return null;

  return (
    <div className="no-print fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-3 sm:p-5">
      <div className="w-full max-w-6xl h-[90vh] flex flex-col border border-slate-300 bg-white">
        {/* Top Modal Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-slate-50 px-5 py-3">
          <div className="flex items-center gap-2.5">
            <BookOpen className="w-4 h-4 text-blue-600" />
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                University of Nairobi — MSc Dissertation Manuscript
              </h3>
              <p className="text-[11px] font-mono text-slate-500">
                {meta.candidateName} · {meta.department} · Dynamically populated from 2009–2026 empirical results
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setShowMetaEditor((v) => !v)}
              className="inline-flex items-center gap-1.5 border border-slate-300 bg-white hover:bg-slate-100 px-2.5 py-1.5 text-xs font-medium text-slate-700 cursor-pointer"
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              {showMetaEditor ? 'Hide UoN Details' : 'Edit UoN Details'}
            </button>
            <button
              type="button"
              onClick={() => downloadDissertationDoc(result, meta)}
              className="inline-flex items-center gap-1.5 bg-blue-600 hover:bg-blue-700 text-white px-3 py-1.5 text-xs font-medium cursor-pointer"
            >
              <FileText className="w-3.5 h-3.5" />
              Download Word (.doc)
            </button>
            <button
              type="button"
              onClick={() => downloadDissertationHtml(result, meta)}
              className="inline-flex items-center gap-1.5 border border-slate-300 bg-white hover:bg-slate-100 px-2.5 py-1.5 text-xs font-medium text-slate-800 cursor-pointer"
            >
              HTML
            </button>
            <button
              type="button"
              onClick={() => downloadDissertationMarkdown(result, meta)}
              className="inline-flex items-center gap-1.5 border border-slate-300 bg-white hover:bg-slate-100 px-2.5 py-1.5 text-xs font-medium text-slate-800 cursor-pointer"
            >
              <FileCode2 className="w-3.5 h-3.5" />
              Markdown
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 text-slate-500 hover:text-slate-900 cursor-pointer"
              aria-label="Close dissertation reader"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Optional Candidate / UoN Metadata Editor */}
        {showMetaEditor && (
          <div className="border-b border-slate-200 bg-slate-50/70 px-5 py-3 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
            <div>
              <label className="block font-mono text-[10px] uppercase text-slate-500 mb-1">
                Candidate Name
              </label>
              <input
                type="text"
                value={meta.candidateName}
                onChange={(e) => setMeta((m) => ({ ...m, candidateName: e.target.value }))}
                className="w-full border border-slate-300 bg-white px-2 py-1 font-mono"
              />
            </div>
            <div>
              <label className="block font-mono text-[10px] uppercase text-slate-500 mb-1">
                Registration Number
              </label>
              <input
                type="text"
                value={meta.registrationNumber}
                onChange={(e) => setMeta((m) => ({ ...m, registrationNumber: e.target.value }))}
                className="w-full border border-slate-300 bg-white px-2 py-1 font-mono"
              />
            </div>
            <div>
              <label className="block font-mono text-[10px] uppercase text-slate-500 mb-1">
                MSc Programme
              </label>
              <input
                type="text"
                value={meta.degreeTitle}
                onChange={(e) => setMeta((m) => ({ ...m, degreeTitle: e.target.value }))}
                className="w-full border border-slate-300 bg-white px-2 py-1"
              />
            </div>
            <div>
              <label className="block font-mono text-[10px] uppercase text-slate-500 mb-1">
                Department
              </label>
              <input
                type="text"
                value={meta.department}
                onChange={(e) => setMeta((m) => ({ ...m, department: e.target.value }))}
                className="w-full border border-slate-300 bg-white px-2 py-1"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block font-mono text-[10px] uppercase text-slate-500 mb-1">
                Supervisor 1
              </label>
              <input
                type="text"
                value={meta.supervisorOne}
                onChange={(e) => setMeta((m) => ({ ...m, supervisorOne: e.target.value }))}
                className="w-full border border-slate-300 bg-white px-2 py-1"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block font-mono text-[10px] uppercase text-slate-500 mb-1">
                Supervisor 2
              </label>
              <input
                type="text"
                value={meta.supervisorTwo}
                onChange={(e) => setMeta((m) => ({ ...m, supervisorTwo: e.target.value }))}
                className="w-full border border-slate-300 bg-white px-2 py-1"
              />
            </div>
          </div>
        )}

        {/* Split Reader Body */}
        <div className="flex-1 min-h-0 flex flex-col md:flex-row">
          <nav className="md:w-64 shrink-0 border-b md:border-b-0 md:border-r border-slate-200 bg-slate-50 p-3 overflow-y-auto flex md:flex-col gap-1">
            {sections.map((sec) => (
              <button
                key={sec.id}
                type="button"
                onClick={() => setActiveSectionId(sec.id)}
                className={`text-left px-3 py-2 text-xs font-medium whitespace-nowrap md:whitespace-normal cursor-pointer transition-colors ${
                  activeSection.id === sec.id
                    ? 'bg-blue-600 text-white'
                    : 'text-slate-700 hover:bg-slate-200/70'
                }`}
              >
                {sec.label}
              </button>
            ))}
          </nav>

          <div className="flex-1 overflow-y-auto bg-slate-100/70 p-4 sm:p-8">
            <article
              className="mx-auto max-w-3xl bg-white border border-slate-200 p-6 sm:p-10 text-slate-900 leading-relaxed [&_h1]:text-xl [&_h1]:font-bold [&_h1]:text-center [&_h1]:my-6 [&_h2]:text-base [&_h2]:font-bold [&_h2]:uppercase [&_h2]:border-b [&_h2]:border-slate-300 [&_h2]:pb-1.5 [&_h2]:mt-7 [&_h2]:mb-3 [&_h3]:text-sm [&_h3]:font-bold [&_h3]:mt-5 [&_h3]:mb-2 [&_h4]:text-xs [&_h4]:font-bold [&_h4]:mt-4 [&_h4]:mb-1.5 [&_p]:text-sm [&_p]:my-2.5 [&_p]:text-justify [&_ol]:list-decimal [&_ol]:pl-6 [&_ol]:text-sm [&_ol]:space-y-1.5 [&_ul]:list-disc [&_ul]:pl-6 [&_ul]:text-sm [&_ul]:space-y-1 [&_.uon-title-page]:text-center [&_.uon-title-page]:py-8 [&_.uon-title-page_p]:text-center [&_.uon-upper]:font-semibold [&_.uon-upper]:tracking-wide [&_.uon-bold]:text-base [&_.uon-candidate]:text-base [&_.uon-candidate]:font-bold [&_.uon-eq]:font-mono [&_.uon-eq]:text-xs [&_.uon-eq]:bg-slate-50 [&_.uon-eq]:border [&_.uon-eq]:border-slate-200 [&_.uon-eq]:p-2.5 [&_.uon-eq]:text-center [&_.uon-table-cap]:text-xs [&_.uon-table-cap]:font-bold [&_.uon-table-cap]:mt-5 [&_.uon-table-cap]:mb-1.5 [&_table]:w-full [&_table]:border-collapse [&_table]:text-xs [&_table]:font-mono [&_table]:tabular-nums [&_table]:mb-5 [&_th]:border [&_th]:border-slate-300 [&_th]:bg-slate-100 [&_th]:px-2 [&_th]:py-1.5 [&_th]:text-left [&_td]:border [&_td]:border-slate-300 [&_td]:px-2 [&_td]:py-1 [&_.uon-refs_p]:pl-6 [&_.uon-refs_p]:-indent-6 [&_.uon-refs_p]:text-xs"
              dangerouslySetInnerHTML={{ __html: activeSection.html }}
            />
          </div>
        </div>
      </div>
    </div>
  );
};
