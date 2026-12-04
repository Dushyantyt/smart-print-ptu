import { Printer } from 'lucide-react';
import { CONTACT, SITE } from '../../config/site.js';

export default function Footer() {
  return (
    <footer className="bg-brand-900 text-brand-100">
      <div className="mx-auto grid max-w-6xl gap-10 px-4 py-12 sm:px-6 md:grid-cols-[2fr_1fr_1fr]">
        <div>
          <p className="flex items-center gap-2 text-lg font-bold text-white">
            <Printer className="size-5" aria-hidden="true" /> {SITE.name}
          </p>
          <p className="mt-3 max-w-sm text-sm leading-6 text-brand-200">
            A self-service printing portal for students of {SITE.university}. {SITE.tagline}
          </p>
        </div>
        <div className="text-sm">
          <h2 className="font-semibold text-white">Contact</h2>
          <ul className="mt-3 space-y-2 text-brand-200">
            <li>{CONTACT.email}</li>
            <li>{CONTACT.phone}</li>
          </ul>
        </div>
        <div className="text-sm">
          <h2 className="font-semibold text-white">Legal</h2>
          <ul className="mt-3 space-y-2">
            <li><a className="text-brand-200 hover:text-white hover:underline" href="#/privacy">Privacy Policy</a></li>
            <li><a className="text-brand-200 hover:text-white hover:underline" href="#/terms">Terms and Conditions</a></li>
          </ul>
        </div>
      </div>
      <p className="border-t border-white/10 px-4 py-5 text-center text-xs text-brand-200">
        © {new Date().getFullYear()} {SITE.name}. Self-service campus printing portal.
      </p>
    </footer>
  );
}
