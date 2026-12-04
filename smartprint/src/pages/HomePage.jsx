import { useState } from 'react';
import Hero from '../components/sections/Hero.jsx';
import HowItWorks from '../components/sections/HowItWorks.jsx';
import Pricing from '../components/sections/Pricing.jsx';
import Contact from '../components/sections/Contact.jsx';
import PrintPreferences from '../components/print/PrintPreferences.jsx';
import OrderSummary from '../components/print/OrderSummary.jsx';
import { usePdfUpload } from '../hooks/usePdfUpload.js';
import { calculateOrder, DEFAULT_PREFERENCES } from '../utils/order.js';

export default function HomePage() {
  const upload = usePdfUpload();
  const doc = upload.document;
  const [preferences, setPreferences] = useState(DEFAULT_PREFERENCES);
  const [docId, setDocId] = useState(null);

  // A page range belongs to one document, so reset it when the file changes.
  if ((doc?.id ?? null) !== docId) {
    setDocId(doc?.id ?? null);
    setPreferences((current) => ({ ...current, rangeMode: 'all', rangeText: '' }));
  }

  const order = doc ? calculateOrder(preferences, doc.pageCount) : null;

  return (
    <>
      <Hero upload={upload} />
      {doc && (
        <section id="preferences" aria-labelledby="preferences-title" className="mx-auto max-w-6xl px-4 pt-12 sm:px-6">
          <div className="grid items-start gap-6 lg:grid-cols-[1fr_22rem]">
            <PrintPreferences preferences={preferences} order={order} pageCount={doc.pageCount} onChange={setPreferences} />
            <OrderSummary doc={doc} preferences={preferences} order={order} />
          </div>
        </section>
      )}
      <HowItWorks />
      <Pricing />
      <Contact />
    </>
  );
}
