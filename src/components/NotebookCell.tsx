import React, { useState } from 'react';
import { Check, Code2, Copy } from 'lucide-react';

interface NotebookCellProps {
  id: string;
  cellNumber: number;
  title: string;
  subtitle: string;
  pythonCode: string;
  children: React.ReactNode;
}

export const NotebookCell: React.FC<NotebookCellProps> = ({
  id,
  cellNumber,
  title,
  subtitle,
  pythonCode,
  children,
}) => {
  const [showCode, setShowCode] = useState(false);
  const [copied, setCopied] = useState(false);

  const cellTag = String(cellNumber).padStart(2, '0');

  const handleCopy = () => {
    if (navigator.clipboard) {
      navigator.clipboard.writeText(pythonCode);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    }
  };

  return (
    <section
      id={id}
      className="notebook-cell scroll-mt-20 border border-slate-200 bg-white"
    >
      {/* Cell Header */}
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 bg-slate-50/70 px-5 py-3.5">
        <div className="flex items-baseline gap-3">
          <span className="font-mono text-xs font-semibold text-blue-700 tabular-nums shrink-0">
            In [{cellTag}]
          </span>
          <div>
            <h2 className="text-base font-semibold text-slate-900 tracking-tight">
              {cellTag}. {title}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">{subtitle}</p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setShowCode((s) => !s)}
          className="no-print inline-flex items-center gap-1.5 border border-slate-300 bg-white px-2.5 py-1 text-xs font-mono text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
        >
          <Code2 className="w-3.5 h-3.5 text-slate-500" />
          {showCode ? 'Hide Python Cell' : 'View Python Cell'}
        </button>
      </div>

      {/* Collapsible Python Code Cell */}
      {showCode && (
        <div className="no-print border-b border-slate-200 bg-slate-900 text-slate-100 px-5 py-3.5 relative">
          <div className="flex items-center justify-between text-[11px] font-mono text-slate-400 mb-2">
            <span>Python 3 · Reproducible Jupyter Cell [{cellTag}]</span>
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1 text-slate-300 hover:text-white cursor-pointer"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
              {copied ? 'Copied' : 'Copy'}
            </button>
          </div>
          <pre className="overflow-x-auto text-xs leading-relaxed font-mono text-slate-200">
            <code>{pythonCode}</code>
          </pre>
        </div>
      )}

      {/* Executed Output Stage */}
      <div className="p-5 space-y-5">{children}</div>
    </section>
  );
};
