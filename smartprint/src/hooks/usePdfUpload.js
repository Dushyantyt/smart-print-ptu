import { useCallback, useEffect, useRef, useState } from 'react';
import { validateFile, hasPdfHeader } from '../utils/file.js';
import { countPdfPages } from '../services/pdf.js';
import { isApiConfigured, uploadDocument } from '../services/api.js';

function readFile(file, reader, onProgress) {
  return new Promise((resolve, reject) => {
    reader.onprogress = (event) => {
      if (event.lengthComputable) onProgress(Math.round((event.loaded / event.total) * 100));
    };
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error);
    reader.onabort = () => reject(new DOMException('Cancelled', 'AbortError'));
    reader.readAsArrayBuffer(file);
  });
}

/**
 * Validates a PDF in the browser and uploads it to the SmartPrint Flask backend.
 * A failed replacement keeps the previously accepted document.
 */
export function usePdfUpload() {
  const [document, setDocument] = useState(null); // { id, documentId, file, name, size, pageCount }
  const [pending, setPending] = useState(null); // { name, size, progress, stage }
  const [error, setError] = useState('');
  const job = useRef(0); // lets newer actions override older, slower ones
  const readerRef = useRef(null);
  const abortRef = useRef(null);

  const cancel = useCallback(() => {
    job.current += 1;
    if (readerRef.current?.readyState === FileReader.LOADING) readerRef.current.abort();
    abortRef.current?.abort();
    abortRef.current = null;
    setPending(null);
  }, []);

  useEffect(() => cancel, [cancel]);

  const selectFiles = useCallback(
    async (fileList) => {
      const files = Array.from(fileList ?? []);
      if (files.length === 0) return;
      cancel();
      setError('');
      if (files.length > 1) {
        setError('Please add one PDF at a time.');
        return;
      }

      const file = files[0];
      const invalid = validateFile(file);
      if (invalid) {
        setError(invalid);
        return;
      }

      const current = job.current;
      const isStale = () => current !== job.current;
      const base = { name: file.name, size: file.size };
      setPending({ ...base, progress: 0, stage: 'reading' });

      try {
        const reader = new FileReader();
        readerRef.current = reader;
        const buffer = await readFile(file, reader, (progress) => {
          if (!isStale()) setPending({ ...base, progress, stage: 'reading' });
        });
        if (isStale()) return;
        if (!hasPdfHeader(buffer)) {
          throw Object.assign(new Error(), { name: 'InvalidPDFException' });
        }

        setPending({ ...base, progress: 100, stage: 'counting' });
        const localPageCount = await countPdfPages(buffer);
        if (isStale()) return;

        let documentId = null;
        let pageCount = localPageCount;

        if (isApiConfigured) {
          const controller = new AbortController();
          abortRef.current = controller;
          setPending({ ...base, progress: 0, stage: 'uploading' });
          const uploaded = await uploadDocument(file, {
            signal: controller.signal,
            onProgress: (progress) => {
              if (!isStale()) setPending({ ...base, progress, stage: 'uploading' });
            },
          });
          if (isStale()) return;
          documentId = uploaded.documentId;
          pageCount = uploaded.pageCount ?? localPageCount;
        }

        setDocument({ id: current, documentId, file, ...base, pageCount });
        setPending(null);
      } catch (reason) {
        if (isStale() || reason?.name === 'AbortError') return;
        console.error(reason);
        setPending(null);
        if (reason?.name === 'PasswordException') {
          setError(`"${file.name}" is password-protected. Remove the password and try again.`);
        } else if (reason?.name === 'InvalidPDFException') {
          setError(`"${file.name}" appears to be damaged or is not a real PDF.`);
        } else {
          setError(
            reason?.message || `We could not process "${file.name}". Please try again or choose another file.`,
          );
        }
      }
    },
    [cancel],
  );

  const remove = useCallback(() => {
    cancel();
    setDocument(null);
    setError('');
  }, [cancel]);

  return { document, pending, error, selectFiles, remove, cancel };
}
