import { useEffect, useRef, useState } from 'react';
import { CircleAlert, ShieldCheck } from 'lucide-react';
import Card from '../ui/Card.jsx';
import DropZone from './DropZone.jsx';
import FileDetails from './FileDetails.jsx';
import UploadProgress from './UploadProgress.jsx';
import { isApiConfigured } from '../../services/api.js';

export default function UploadCard({ upload }) {
  const { document: doc, pending, error, selectFiles, remove, cancel } = upload;
  const inputRef = useRef(null);
  const [dragging, setDragging] = useState(false);
  const dragDepth = useRef(0);

  // Stop the browser from opening a PDF that is dropped just outside the card.
  useEffect(() => {
    const block = (event) => {
      if (event.dataTransfer?.types.includes('Files')) event.preventDefault();
    };
    window.addEventListener('dragover', block);
    window.addEventListener('drop', block);
    return () => {
      window.removeEventListener('dragover', block);
      window.removeEventListener('drop', block);
    };
  }, []);

  const browse = () => inputRef.current?.click();

  const dragHandlers = {
    onDragEnter: (event) => {
      event.preventDefault();
      dragDepth.current += 1;
      setDragging(true);
    },
    onDragOver: (event) => event.preventDefault(),
    onDragLeave: () => {
      dragDepth.current = Math.max(0, dragDepth.current - 1);
      if (dragDepth.current === 0) setDragging(false);
    },
    onDrop: (event) => {
      event.preventDefault();
      dragDepth.current = 0;
      setDragging(false);
      selectFiles(event.dataTransfer.files);
    },
  };

  return (
    <Card className="p-4 sm:p-6" {...dragHandlers}>
      <h2 className="mb-4 text-lg font-semibold text-brand-900">Upload your document</h2>

      <input
        ref={inputRef}
        type="file"
        accept=".pdf,application/pdf"
        className="sr-only"
        tabIndex={-1}
        aria-label="Choose a PDF file"
        onChange={(event) => {
          selectFiles(event.target.files);
          event.target.value = ''; // allow choosing the same file again
        }}
      />

      {pending ? (
        <UploadProgress pending={pending} onCancel={cancel} />
      ) : doc ? (
        <FileDetails doc={doc} dragging={dragging} onReplace={browse} onRemove={remove} />
      ) : (
        <DropZone dragging={dragging} onBrowse={browse} />
      )}

      {error && (
        <p role="alert" className="mt-4 flex gap-2 rounded-xl bg-red-50 p-3 text-sm text-red-800">
          <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <span className="min-w-0 break-words">
            {error}
            {doc && ' Your previous file is still selected.'}
          </span>
        </p>
      )}

      <p className="mt-4 flex items-start gap-2 text-xs leading-5 text-slate-500">
        <ShieldCheck className="mt-0.5 size-4 shrink-0 text-brand-600" aria-hidden="true" />
        {isApiConfigured
          ? 'Your PDF is validated on the SmartPrint server and automatically deleted after printing.'
          : 'Backend URL not configured. Set VITE_API_BASE_URL to enable server uploads and printing.'}
      </p>

      <p className="sr-only" aria-live="polite">
        {pending
          ? `Processing ${pending.name}`
          : doc
            ? `${doc.name} is ready, ${doc.pageCount} pages`
            : 'No file selected'}
      </p>
    </Card>
  );
}
