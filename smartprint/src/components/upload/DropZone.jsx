import { CloudUpload, FolderOpen } from 'lucide-react';

export default function DropZone({ dragging, onBrowse }) {
  return (
    <div
      onClick={onBrowse}
      className={`flex cursor-pointer flex-col items-center rounded-xl border-2 border-dashed px-4 py-9 text-center transition-colors ${
        dragging ? 'border-brand-700 bg-brand-100' : 'border-brand-200 bg-brand-50/60 hover:border-brand-400'
      }`}
    >
      <span className="grid size-14 place-items-center rounded-full bg-white text-brand-700 shadow-card">
        <CloudUpload className="size-7" aria-hidden="true" />
      </span>
      <p className="mt-4 font-semibold text-slate-900">
        {dragging ? 'Drop your PDF to add it' : 'Drag and drop your PDF here'}
      </p>
      <p className="mt-1 text-sm text-slate-500">or choose it from your device</p>
      <button
        type="button"
        onClick={(event) => {
          event.stopPropagation();
          onBrowse();
        }}
        className="mt-4 inline-flex items-center gap-2 rounded-xl bg-brand-800 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-brand-700"
      >
        <FolderOpen className="size-4" aria-hidden="true" /> Browse Files
      </button>
      <p className="mt-4 text-xs text-slate-500">PDF only · Maximum 10 MB</p>
    </div>
  );
}
