import { useEffect, useState } from 'react';
import { CheckCircle2, CircleAlert, CreditCard, LoaderCircle, Printer } from 'lucide-react';
import Card from '../ui/Card.jsx';
import { COLOR_MODES, SIDES } from '../../config/pricing.js';
import {
  createOrder,
  getOrderStatus,
  isApiConfigured,
  verifyOrderPayment,
} from '../../services/api.js';
import { openRazorpayCheckout } from '../../services/razorpay.js';

const STATUS_META = {
  PAID: {
    label: 'Payment confirmed',
    detail: 'Waiting for the print desk to pick up your job.',
    tone: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  },
  QUEUED: {
    label: 'Queued on print desk',
    detail: 'Your job is next in line for printing.',
    tone: 'bg-brand-50 text-brand-800 border-brand-200',
  },
  DOWNLOADING: {
    label: 'Preparing file',
    detail: 'Print desk is downloading your PDF.',
    tone: 'bg-brand-50 text-brand-800 border-brand-200',
  },
  PROCESSING: {
    label: 'Printing in progress',
    detail: 'Your pages are being sent to the printer.',
    tone: 'bg-brand-50 text-brand-800 border-brand-200',
  },
  PRINT_SUBMITTED: {
    label: 'Sent to printer',
    detail: 'Please collect your prints at the campus print counter.',
    tone: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  },
  COMPLETED: {
    label: 'Completed',
    detail: 'Your document has been printed and confirmed.',
    tone: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  },
  FAILED: {
    label: 'Printing failed',
    detail: 'Please check with the print counter using your Order ID.',
    tone: 'bg-red-50 text-red-800 border-red-200',
  },
};

const TERMINAL_STATUSES = new Set(['COMPLETED', 'FAILED']);

export default function OrderSummary({ doc, preferences, order }) {
  const [stage, setStage] = useState('idle'); // idle | creating | paying | verifying
  const [paymentError, setPaymentError] = useState('');
  const [activeOrder, setActiveOrder] = useState(null);

  useEffect(() => {
    setStage('idle');
    setPaymentError('');
    setActiveOrder(null);
  }, [doc.documentId]);

  useEffect(() => {
    if (!activeOrder?.orderId || TERMINAL_STATUSES.has(activeOrder.status)) {
      return undefined;
    }
    const timer = setInterval(async () => {
      try {
        const latest = await getOrderStatus(activeOrder.orderId);
        setActiveOrder(latest);
      } catch {
        // Keep polling quietly on transient network hiccups.
      }
    }, 4000);
    return () => clearInterval(timer);
  }, [activeOrder?.orderId, activeOrder?.status]);

  const rows = [
    ['Colour', COLOR_MODES[preferences.colorMode].label],
    ['Sides', SIDES[preferences.sides].label],
    ['Pages to print', order.selectedPages ?? '—'],
    ['Copies', order.copiesError ? '—' : Number(preferences.copies)],
    ['Sheets of paper', order.sheets ?? '—'],
    ['Rate per page', `₹${order.rate}`],
  ];

  const handlePay = async () => {
    if (!order.isValid || !doc.documentId || stage !== 'idle') return;
    setPaymentError('');
    setStage('creating');

    try {
      const created = await createOrder(doc.documentId, preferences);
      setStage('paying');
      const rzpResponse = await openRazorpayCheckout({
        key: created.razorpayKeyId || import.meta.env.VITE_RAZORPAY_KEY_ID,
        amountPaise: created.amountPaise,
        currency: created.currency,
        razorpayOrderId: created.razorpayOrderId,
        orderId: created.orderId,
        description: `${doc.name} (${created.selectedPages} pages × ${Number(preferences.copies)})`,
      });
      setStage('verifying');
      const verified = await verifyOrderPayment(created.orderId, rzpResponse);
      setActiveOrder(verified);
    } catch (error) {
      setPaymentError(error?.message || 'Could not complete payment. Please try again.');
    } finally {
      setStage('idle');
    }
  };

  const busy = stage !== 'idle';
  const canPay = Boolean(order.isValid && doc.documentId && isApiConfigured && !busy);
  const statusInfo = activeOrder ? STATUS_META[activeOrder.status] ?? STATUS_META.PAID : null;

  const buttonLabel =
    stage === 'creating'
      ? 'Creating order…'
      : stage === 'paying'
        ? 'Complete payment in Razorpay…'
        : stage === 'verifying'
          ? 'Verifying payment…'
          : order.isValid
            ? `Pay ₹${order.total} & Print`
            : 'Fix details to pay';

  return (
    <Card className="p-5 sm:p-6 lg:sticky lg:top-24">
      <h2 className="text-lg font-bold text-brand-900">Order summary</h2>
      <p className="mt-1 text-sm break-all text-slate-500">{doc.name}</p>

      <dl className="mt-4 divide-y divide-slate-100 text-sm">
        {rows.map(([term, value]) => (
          <div key={term} className="flex justify-between gap-4 py-2.5">
            <dt className="text-slate-500">{term}</dt>
            <dd className="text-right font-medium text-slate-900">{value}</dd>
          </div>
        ))}
      </dl>

      <div className="mt-3 rounded-xl bg-brand-50 p-4" aria-live="polite">
        <div className="flex items-baseline justify-between gap-3">
          <span className="font-semibold text-slate-800">Total payable</span>
          <span className="text-3xl font-bold text-brand-800" data-testid="total">
            {order.isValid ? `₹${order.total}` : '—'}
          </span>
        </div>
        <p className="mt-1 text-xs text-slate-600">
          {order.isValid
            ? `${order.selectedPages} × ${Number(preferences.copies)} × ₹${order.rate}. Verified on the server before payment.`
            : 'Fix the highlighted field to see the total.'}
        </p>
      </div>

      {paymentError && (
        <p role="alert" className="mt-4 flex gap-2 rounded-xl bg-red-50 p-3 text-sm text-red-800">
          <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <span className="min-w-0 break-words">{paymentError}</span>
        </p>
      )}

      {activeOrder ? (
        <div className={`mt-4 rounded-xl border p-4 ${statusInfo.tone}`} aria-live="polite">
          <div className="flex items-start gap-2.5">
            {activeOrder.status === 'FAILED' ? (
              <CircleAlert className="mt-0.5 size-5 shrink-0" aria-hidden="true" />
            ) : activeOrder.status === 'COMPLETED' || activeOrder.status === 'PRINT_SUBMITTED' ? (
              <CheckCircle2 className="mt-0.5 size-5 shrink-0" aria-hidden="true" />
            ) : (
              <Printer className="mt-0.5 size-5 shrink-0" aria-hidden="true" />
            )}
            <div className="min-w-0">
              <p className="font-semibold">{statusInfo.label}</p>
              <p className="mt-1 text-xs leading-5">{activeOrder.message || statusInfo.detail}</p>
              <p className="mt-2 font-mono text-xs">Order ID: {activeOrder.orderId}</p>
            </div>
          </div>
          {TERMINAL_STATUSES.has(activeOrder.status) && (
            <button
              type="button"
              onClick={() => setActiveOrder(null)}
              className="mt-3 w-full rounded-lg border border-current/25 bg-white/80 px-3 py-2 text-xs font-semibold hover:bg-white"
            >
              Place another print order
            </button>
          )}
        </div>
      ) : (
        <>
          <button
            type="button"
            disabled={!canPay}
            onClick={handlePay}
            aria-describedby="payment-note"
            className={`mt-4 inline-flex w-full items-center justify-center gap-2 rounded-xl px-4 py-3 font-semibold transition-colors ${
              canPay
                ? 'bg-brand-800 text-white hover:bg-brand-700'
                : 'cursor-not-allowed bg-slate-200 text-slate-500'
            }`}
          >
            {busy ? (
              <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
            ) : (
              <CreditCard className="size-4" aria-hidden="true" />
            )}
            {buttonLabel}
          </button>
          <p id="payment-note" className="mt-3 text-xs leading-5 text-slate-500">
            {isApiConfigured
              ? 'Secure payment powered by Razorpay. Your print job starts automatically after payment verification.'
              : 'Set VITE_API_BASE_URL to connect to the SmartPrint Flask backend.'}
          </p>
        </>
      )}
    </Card>
  );
}
