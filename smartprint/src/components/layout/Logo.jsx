import { SITE } from '../../config/site.js';

export default function Logo() {
  return (
    <a href="#home" className="flex min-w-0 items-center gap-3 rounded-lg">
      <img
        src={SITE.logoSrc}
        alt={`${SITE.university} logo`}
        className="h-11 w-auto max-w-28 shrink-0 object-contain sm:h-12 sm:max-w-40"
      />
      <span className="h-9 w-px shrink-0 bg-slate-200" aria-hidden="true" />
      <span className="min-w-0 leading-tight">
        <span className="block text-lg font-bold tracking-tight text-brand-800 sm:text-xl">
          {SITE.name}
        </span>
        <span className="block truncate text-xs text-slate-500">PTU Student Printing</span>
      </span>
    </a>
  );
}
