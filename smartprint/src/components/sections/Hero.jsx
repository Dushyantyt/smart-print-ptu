import { Clock, FileCheck2, IndianRupee } from 'lucide-react';
import UploadCard from '../upload/UploadCard.jsx';

const points = [
  { Icon: Clock, text: 'Set up your print job before you reach the counter' },
  { Icon: FileCheck2, text: 'Pages counted automatically from your PDF' },
  { Icon: IndianRupee, text: 'See the estimated price as you choose' },
];

export default function Hero({ upload }) {
  return (
    <section id="home" aria-labelledby="hero-title" className="border-b border-slate-200/70">
      <div className="mx-auto grid max-w-6xl items-center gap-10 px-4 py-12 sm:px-6 sm:py-16 lg:grid-cols-[1.1fr_1fr] lg:gap-14 lg:py-20">
        <div>
          <p className="inline-block rounded-full bg-brand-100 px-3.5 py-1 text-sm font-medium text-brand-800">
            Fast, Simple &amp; Smart Printing for Students.
          </p>
          <h1 id="hero-title" className="mt-5 text-4xl leading-tight font-extrabold tracking-tight text-brand-900 sm:text-5xl sm:leading-[1.12]">
            Your Documents.<br />Printed Smarter.
          </h1>
          <p className="mt-5 max-w-xl text-lg leading-8 text-slate-600">
            Upload your PDF, choose your printing preferences, and get your documents printed without waiting in queues.
          </p>
          <ul className="mt-8 space-y-3">
            {points.map(({ Icon, text }) => (
              <li key={text} className="flex items-center gap-3 text-sm font-medium text-slate-700">
                <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-white text-brand-700 shadow-card">
                  <Icon className="size-4.5" aria-hidden="true" />
                </span>
                {text}
              </li>
            ))}
          </ul>
        </div>
        <UploadCard upload={upload} />
      </div>
    </section>
  );
}
