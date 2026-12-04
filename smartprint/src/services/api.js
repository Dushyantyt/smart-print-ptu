/**
 * Client for the SmartPrint Flask backend.
 *
 * Contract:
 *   POST /api/documents                 multipart "file"  -> { documentId, fileName, fileSize, pageCount }
 *   POST /api/orders                    JSON              -> { orderId, amount, amountPaise, currency, razorpayOrderId, razorpayKeyId, ... }
 *   POST /api/orders/:id/verify-payment JSON              -> { orderId, status, paymentVerified, ... }
 *   GET  /api/orders/:id                                  -> { orderId, status, paymentVerified, ... }
 */
const BASE_URL = (import.meta.env?.VITE_API_BASE_URL ?? '').replace(/\/+$/, '');

export const isApiConfigured = Boolean(BASE_URL);

function requireApi() {
  if (!isApiConfigured) {
    throw new Error('The SmartPrint server is not connected yet. Set VITE_API_BASE_URL.');
  }
}

async function request(path, options) {
  requireApi();
  let response;
  try {
    response = await fetch(`${BASE_URL}${path}`, options);
  } catch (error) {
    if (error?.name === 'AbortError') throw error;
    throw new Error('Could not reach the SmartPrint server. Make sure the backend is running.');
  }
  const body = await response.json().catch(() => null);
  if (!response.ok || !body) {
    throw new Error(body?.error ?? `Request failed (${response.status}).`);
  }
  return body;
}

export function uploadDocument(file, { signal, onProgress } = {}) {
  requireApi();
  const form = new FormData();
  form.append('file', file);

  if (!onProgress) {
    return request('/api/documents', { method: 'POST', body: form, signal });
  }

  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', `${BASE_URL}/api/documents`);

    const onAbort = () => xhr.abort();
    if (signal) {
      if (signal.aborted) {
        reject(new DOMException('Cancelled', 'AbortError'));
        return;
      }
      signal.addEventListener('abort', onAbort, { once: true });
    }

    const cleanup = () => {
      signal?.removeEventListener('abort', onAbort);
    };

    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable) {
        onProgress(Math.round((event.loaded / event.total) * 100));
      }
    };

    xhr.onload = () => {
      cleanup();
      let body = null;
      try {
        body = JSON.parse(xhr.responseText);
      } catch {
        body = null;
      }
      if (xhr.status >= 200 && xhr.status < 300 && body) {
        resolve(body);
      } else {
        reject(new Error(body?.error ?? `Upload failed (${xhr.status}).`));
      }
    };

    xhr.onerror = () => {
      cleanup();
      reject(new Error('Could not reach the SmartPrint server. Make sure the backend is running.'));
    };

    xhr.onabort = () => {
      cleanup();
      reject(new DOMException('Cancelled', 'AbortError'));
    };

    xhr.send(form);
  });
}

export function createOrder(documentId, preferences) {
  const { colorMode, sides, copies, rangeMode, rangeText } = preferences;
  return request('/api/orders', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      documentId,
      colorMode,
      sides,
      copies: Number(copies),
      pageRange: rangeMode === 'all' ? 'all' : rangeText,
    }),
  });
}

export function verifyOrderPayment(orderId, paymentResponse) {
  return request(`/api/orders/${encodeURIComponent(orderId)}/verify-payment`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      razorpay_order_id: paymentResponse.razorpay_order_id,
      razorpay_payment_id: paymentResponse.razorpay_payment_id,
      razorpay_signature: paymentResponse.razorpay_signature,
    }),
  });
}

export function getOrderStatus(orderId) {
  return request(`/api/orders/${encodeURIComponent(orderId)}`, {
    method: 'GET',
  });
}
