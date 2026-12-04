// Loaded on demand so the PDF library does not slow down the first page load.
import workerUrl from 'pdfjs-dist/legacy/build/pdf.worker.min.mjs?url';

export async function countPdfPages(buffer) {
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
  pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;
  const task = pdfjs.getDocument({ data: new Uint8Array(buffer) });
  try {
    const document = await task.promise;
    return document.numPages;
  } finally {
    await task.destroy();
  }
}
