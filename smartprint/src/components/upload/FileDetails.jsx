import { ArrowDown, CircleCheck, FileText, RefreshCw, Trash2 } from 'lucide-react';
import { formatFileSize } from '../../utils/file.js';

export default function FileDetails({ doc, dragging, onReplace, onRemove }) {
  return (
    <div
      className={`rounded-xl border p-4 transition-colors sm:p-5 ${
        dragging ? 'border-dashed border-brand-700 bg-brand-100' : 'border-brand-200 bg-brand-50/60'
      }`}
    >
      <div className="flex items-start gap-3">
        <span className="grid size-11 shrink-0 place-items-center rounded-lg bg-white text-brand-700">
          <FileText aria-hidden="true" />
        </span>
        <div className="min-w-0">
          <p className="font-semibold break-all text-slate-900">{doc.name}</p>
          <p className="mt-0.5 text-sm text-slate-500">
            {formatFileSize(doc.size)} · {doc.pageCount} {doc.pageCount === 1 ? 'page' : 'pages'}
          </p>
        </div>
      </div>

      <p className="mt-4 flex items-center gap-2 text-sm font-medium text-emerald-700">
        <CircleCheck className="size-4" aria-hidden="true" />
        {dragging ? 'Drop to replace this file' : 'File ready'}
      </p>

      <div className="mt-4 grid grid-cols-2 gap-3">
        <button type="button" onClick={onReplace} className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm font-semibold text-slate-700 hover:border-brand-400">
          <RefreshCw className="size-4" aria-hidden="true" /> Replace
        </button>
        <button type="button" onClick={onRemove} className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm font-semibold text-red-700 hover:border-red-300 hover:bg-red-50">
          <Trash2 className="size-4" aria-hidden="true" /> Remove
        </button>
      </div>

      <button
        type="button"
        onClick={() => window.document.getElementById('preferences')?.scrollIntoView()}
        className="mt-3 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-brand-800 px-3 py-3 text-sm font-semibold text-white hover:bg-brand-700"
      >
        Choose printing preferences <ArrowDown className="size-4" aria-hidden="true" />
      </button>
    </div>
  );
}
