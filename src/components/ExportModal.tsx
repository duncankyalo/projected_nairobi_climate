import React from 'react';
import { BookOpen, FileCode2, FileSpreadsheet, FileText, Printer, X } from 'lucide-react';
import {
  downloadCleanedQuarterlyCsv,
  downloadHtmlReport,
  downloadJupyterNotebook,
  downloadProjectionsCsv,
} from '../analysis/exports';
import { AnalysisPipelineResult } from '../analysis/types';
import { VAR_META_MAP } from '../analysis/pipeline';

interface ExportModalProps {
  open: boolean;
  onClose: () => void;
  onOpenDissertation: () => void;
  result: AnalysisPipelineResult;
}

export const ExportModal: React.FC<ExportModalProps> = ({
  open,
  onClose,
  onOpenDissertation,
  result,
}) => {
  if (!open) return null;
  const focusMeta = VAR_META_MAP[result.config.focusVariable];

  const items = [
    {
      title: 'University of Nairobi MSc Dissertation (.doc / .html / .md)',
      subtitle:
        'Complete UoN-formatted MSc thesis from Title Page, Declaration, and Abstract through Chapters 1–5, empirical tables, and References.',
      icon: BookOpen,
      actionLabel: 'Open Dissertation',
      onClick: () => {
        onClose();
        onOpenDissertation();
      },
    },
    {
      title: 'Jupyter Notebook (.ipynb)',
      subtitle:
        'Executable nbformat 4.5 notebook with all 16 Python cells (pandas, scipy, statsmodels, scikit-learn, PyTorch) and computed outputs.',
      icon: FileCode2,
      actionLabel: 'Download .ipynb',
      onClick: () => downloadJupyterNotebook(result),
    },
    {
      title: 'Standalone Analytical Report (.html)',
      subtitle:
        'Complete formatted findings report covering QC, kurtosis tables, ANOVA, Bayesian shift, MAE/RMSE/PBIAS, ML, spatial, and 2060 tables.',
      icon: FileText,
      actionLabel: 'Download .html',
      onClick: () => downloadHtmlReport(result),
    },
    {
      title: 'Cleaned Quarterly Dataset (.csv)',
      subtitle: `${result.quarterlyRows.length} formatted quarterly rows (2009-Q1 – 2026-Q4) with empty visibility dropped and kurtosis outliers adjusted.`,
      icon: FileSpreadsheet,
      actionLabel: 'Download Quarterly CSV',
      onClick: () => downloadCleanedQuarterlyCsv(result),
    },
    {
      title: `Multi-Horizon Projections CSV (${focusMeta.shortLabel})`,
      subtitle:
        'Forecast trajectories and 80%/95% credible intervals across next 14 days, 12 weeks, 12 months, and 2027–2060.',
      icon: FileSpreadsheet,
      actionLabel: 'Download Projections CSV',
      onClick: () => downloadProjectionsCsv(result, result.config.focusVariable),
    },
  ];

  return (
    <div className="no-print fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
      <div className="w-full max-w-2xl border border-slate-300 bg-white">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5 bg-slate-50">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">
              Download Notebooks, Cleaned Data &amp; Reports
            </h3>
            <p className="text-xs text-slate-500 mt-0.5 font-mono">
              Active Parameter Focus: {focusMeta.label} ({focusMeta.unit}) · |γ₂| ≤{' '}
              {result.config.kurtosisThreshold.toFixed(1)} · VAR({result.config.varLag})
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 text-slate-500 hover:text-slate-900 cursor-pointer"
            aria-label="Close export modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="divide-y divide-slate-200">
          {items.map((item) => {
            const Icon = item.icon;
            return (
              <div
                key={item.title}
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 px-5 py-4"
              >
                <div className="flex items-start gap-3">
                  <Icon className="w-4 h-4 text-blue-600 mt-0.5 shrink-0" />
                  <div>
                    <div className="text-sm font-medium text-slate-900">{item.title}</div>
                    <p className="text-xs text-slate-500 mt-0.5">{item.subtitle}</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={item.onClick}
                  className="border border-slate-300 bg-slate-50 hover:bg-blue-600 hover:text-white hover:border-blue-600 px-3 py-1.5 text-xs font-medium text-slate-800 whitespace-nowrap shrink-0 transition-colors cursor-pointer"
                >
                  {item.actionLabel}
                </button>
              </div>
            );
          })}
        </div>

        <div className="flex items-center justify-between border-t border-slate-200 bg-slate-50 px-5 py-3">
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 hover:text-slate-900 cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" />
            Print / Save Notebook View as PDF
          </button>
          <button
            type="button"
            onClick={onClose}
            className="border border-slate-300 bg-white px-3 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 cursor-pointer"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};
