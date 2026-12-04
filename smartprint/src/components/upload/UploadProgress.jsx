import { LoaderCircle } from 'lucide-react';
import { formatFileSize } from '../../utils/file.js';

export default function UploadProgress({ pending, onCancel }) {
  const stageLabel =
    pending.stage === 'counting'
      ? 'Counting pages…'
      : pending.stage === 'uploading'
        ? `Uploading to server… ${pending.progress}%`
        : `Reading file… ${pending.progress}%`;
  return (
    <div className="rounded-xl border border-brand-200 bg-brand-50/60 p-5">
      <div className="flex items-center gap-3">
        <LoaderCircle className="size-6 shrink-0 animate-spin text-brand-700" aria-hidden="true" />
        <div className="min-w-0">
          <p className="truncate font-medium text-slate-900">{pending.name}</p>
          <p className="text-sm text-slate-500">{formatFileSize(pending.size)}</p>
        </div>
      </div>
      <div
        role="progressbar"
        aria-label="File reading progress"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={pending.progress}
        className="mt-4 h-2 overflow-hidden rounded-full bg-white"
      >
        <div className="h-full rounded-full bg-brand-700 transition-all" style={{ width: `${pending.progress}%` }} />
      </div>
      <div className="mt-3 flex items-center justify-between gap-3 text-sm">
        <span>{stageLabel}</span>
        <button type="button" onClick={onCancel} className="font-semibold text-brand-700 hover:underline">
          Cancel
        </button>
      </div>
    </div>
  );
}
