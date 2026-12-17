import React from 'react';
import { Download } from 'lucide-react';

interface HeaderProps {
  onOpenExport: () => void;
}

export const Header: React.FC<HeaderProps> = ({ onOpenExport }) => {
  return (
    <header className="no-print sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-sm">
      <div className="max-w-[1440px] mx-auto px-5 h-14 flex items-center justify-between gap-8">
        <a
          href="#top"
          className="text-sm font-semibold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
        >
          Nairobi Climate Notebook
        </a>

        <nav className="hidden md:flex items-center gap-6 text-xs font-medium text-slate-600">
          <a href="#step-1" className="hover:text-slate-900 whitespace-nowrap shrink-0 transition-colors">
            Cleaning &amp; QC
          </a>
          <a href="#step-9" className="hover:text-slate-900 whitespace-nowrap shrink-0 transition-colors">
            Trend &amp; Bayesian
          </a>
          <a href="#step-11" className="hover:text-slate-900 whitespace-nowrap shrink-0 transition-colors">
            VAR &amp; Fourier
          </a>
          <a href="#step-15" className="hover:text-slate-900 whitespace-nowrap shrink-0 transition-colors">
            ML &amp; Spatial
          </a>
          <a
            href="#step-17"
            className="text-blue-700 font-semibold hover:text-blue-900 whitespace-nowrap shrink-0 transition-colors"
          >
            MSc Dissertation (UoN)
          </a>
        </nav>

        <button
          type="button"
          onClick={onOpenExport}
          className="inline-flex items-center gap-2 bg-blue-600 hover:bg-blue-700 text-white px-3.5 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer"
        >
          <Download className="w-3.5 h-3.5" />
          Download Reports
        </button>
      </div>
    </header>
  );
};
