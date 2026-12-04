import { MAX_FILE_SIZE } from '../config/pricing.js';

export function formatFileSize(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

/** Quick checks on name, type and size. Returns an error message or null. */
export function validateFile(file) {
  const isPdfName = /\.pdf$/i.test(file.name);
  // Some systems report an empty MIME type, so that is allowed; content is checked later.
  const isPdfType = ['', 'application/pdf', 'application/x-pdf'].includes(file.type);
  if (!isPdfName || !isPdfType) return `"${file.name}" is not a PDF. Please choose a .pdf file.`;
  if (file.size === 0) return `"${file.name}" is empty. Please choose another file.`;
  if (file.size > MAX_FILE_SIZE) {
    // Round up so a file just over the limit never reads as "10.00 MB".
    const mb = (Math.ceil((file.size / (1024 * 1024)) * 100) / 100).toFixed(2);
    return `"${file.name}" is ${mb} MB. The maximum size is 10 MB.`;
  }
  return null;
}

/** A real PDF has "%PDF-" near the start, whatever the file is named. */
export function hasPdfHeader(buffer) {
  const head = new Uint8Array(buffer, 0, Math.min(1024, buffer.byteLength));
  return String.fromCharCode(...head).includes('%PDF-');
}
