const CHECKOUT_SCRIPT_URL = 'https://checkout.razorpay.com/v1/checkout.js';

let scriptPromise = null;

function loadRazorpayScript() {
  if (typeof window === 'undefined') {
    return Promise.reject(new Error('Razorpay Checkout is only available in the browser.'));
  }
  if (window.Razorpay) return Promise.resolve(window.Razorpay);
  if (scriptPromise) return scriptPromise;

  scriptPromise = new Promise((resolve, reject) => {
    const existing = document.querySelector(`script[src="${CHECKOUT_SCRIPT_URL}"]`);
    if (existing) {
      existing.addEventListener('load', () => resolve(window.Razorpay), { once: true });
      existing.addEventListener('error', () => {
        scriptPromise = null;
        reject(new Error('Could not load Razorpay Checkout. Check your internet connection.'));
      }, { once: true });
      return;
    }

    const script = document.createElement('script');
    script.src = CHECKOUT_SCRIPT_URL;
    script.async = true;
    script.onload = () => {
      if (window.Razorpay) {
        resolve(window.Razorpay);
      } else {
        scriptPromise = null;
        reject(new Error('Razorpay Checkout failed to initialize.'));
      }
    };
    script.onerror = () => {
      scriptPromise = null;
      reject(new Error('Could not load Razorpay Checkout. Check your internet connection.'));
    };
    document.head.appendChild(script);
  });

  return scriptPromise;
}

export async function openRazorpayCheckout({
  key,
  amountPaise,
  currency = 'INR',
  razorpayOrderId,
  orderId,
  description,
}) {
  const Razorpay = await loadRazorpayScript();

  return new Promise((resolve, reject) => {
    let settled = false;
    const finish = (fn, value) => {
      if (settled) return;
      settled = true;
      fn(value);
    };

    const rzp = new Razorpay({
      key,
      amount: amountPaise,
      currency,
      name: 'SmartPrint',
      description: description || `Print Order ${orderId}`,
      order_id: razorpayOrderId,
      theme: { color: '#0b3a75' },
      handler: (response) => finish(resolve, response),
      modal: {
        ondismiss: () => finish(reject, new Error('Payment was cancelled before completion.')),
      },
    });

    rzp.on('payment.failed', (event) => {
      const reason = event?.error?.description || 'Payment failed. Please try again.';
      finish(reject, new Error(reason));
    });

    rzp.open();
  });
}
