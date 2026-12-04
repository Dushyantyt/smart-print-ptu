import Card from '../ui/Card.jsx';
import SectionHeading from '../ui/SectionHeading.jsx';
import { COLOR_MODES, SIDES } from '../../config/pricing.js';

export default function Pricing() {
  return (
    <section id="pricing" aria-labelledby="pricing-title" className="bg-white">
      <div className="mx-auto max-w-3xl px-4 py-16 sm:px-6 sm:py-20">
        <SectionHeading
          id="pricing-title"
          title="Pricing"
          description="Charged per printed page (one side). Final amount is verified on the server before payment."
        />
        <Card className="mt-10 overflow-hidden">
          <table className="w-full table-fixed text-left text-sm sm:text-base">
            <caption className="sr-only">Printing prices</caption>
            <thead className="bg-brand-800 text-white">
              <tr>
                <th scope="col" className="w-[36%] px-3 py-4 font-semibold sm:px-6">Print type</th>
                {Object.values(SIDES).map((side) => (
                  <th key={side.label} scope="col" className="px-3 py-4 font-semibold sm:px-6">{side.label}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {Object.values(COLOR_MODES).map((mode) => (
                <tr key={mode.label}>
                  <th scope="row" className="px-3 py-5 font-semibold text-slate-900 sm:px-6">{mode.label}</th>
                  {Object.values(SIDES).map((side) => (
                    <td key={side.label} className="px-3 py-5 sm:px-6">
                      <span className="text-xl font-bold text-brand-800">₹{mode.rate}</span>
                      <span className="block text-xs text-slate-500">per page</span>
                      {side.pagesPerSheet === 2 && (
                        <span className="block text-xs text-slate-500">₹{mode.rate * 2} per full sheet</span>
                      )}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
        <p className="mt-4 text-center text-sm text-slate-500">
          Double-sided printing uses less paper; the per-page rate is the same.
        </p>
      </div>
    </section>
  );
}
