import { SlidersHorizontal, Upload, Wallet } from 'lucide-react';
import Card from '../ui/Card.jsx';
import SectionHeading from '../ui/SectionHeading.jsx';

const steps = [
  { Icon: Upload, title: 'Upload your PDF', text: 'Drag in or browse for a PDF of up to 10 MB.' },
  { Icon: SlidersHorizontal, title: 'Select printing preferences', text: 'Pick colour, sides, copies and the pages you need.' },
  { Icon: Wallet, title: 'Pay and collect your prints', text: 'Pay securely via Razorpay and pick up your prints on campus.' },
];

export default function HowItWorks() {
  return (
    <section id="how-it-works" aria-labelledby="how-title" className="mx-auto max-w-6xl px-4 py-16 sm:px-6 sm:py-20">
      <SectionHeading id="how-title" title="How It Works" description="Three steps from PDF to paper." />
      <ol className="mt-10 grid gap-5 md:grid-cols-3">
        {steps.map(({ Icon, title, text, soon }, index) => (
          <li key={title}>
            <Card className="h-full p-6">
              <div className="flex items-center justify-between">
                <span className="grid size-12 place-items-center rounded-xl bg-brand-100 text-brand-800">
                  <Icon aria-hidden="true" />
                </span>
                <span className="text-4xl font-extrabold text-brand-200" aria-hidden="true">{index + 1}</span>
              </div>
              <h3 className="mt-5 font-semibold text-slate-900">{title}</h3>
              <p className="mt-2 text-sm leading-6 text-slate-600">{text}</p>
              {soon && (
                <p className="mt-3 inline-block rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-slate-600">
                  Coming soon
                </p>
              )}
            </Card>
          </li>
        ))}
      </ol>
    </section>
  );
}
