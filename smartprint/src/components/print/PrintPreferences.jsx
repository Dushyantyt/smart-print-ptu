import { Minus, Plus } from 'lucide-react';
import Card from '../ui/Card.jsx';
import ChoiceGroup from '../ui/ChoiceGroup.jsx';
import { COLOR_MODES, MAX_COPIES, SIDES } from '../../config/pricing.js';

const colorOptions = Object.entries(COLOR_MODES).map(([value, mode]) => ({
  value,
  label: mode.label,
  hint: `₹${mode.rate} per page`,
}));
const sideOptions = Object.entries(SIDES).map(([value, side]) => ({
  value,
  label: side.label,
  hint: side.pagesPerSheet === 1 ? 'One page per sheet' : 'Both sides of a sheet',
}));

const stepButton =
  'grid size-11 place-items-center rounded-xl border border-slate-300 text-slate-700 hover:border-brand-400 disabled:opacity-40';

export default function PrintPreferences({ preferences, order, pageCount, onChange }) {
  const set = (key) => (value) => onChange({ ...preferences, [key]: value });
  const copies = Number(preferences.copies) || 0;
  const step = (delta) => set('copies')(String(Math.min(MAX_COPIES, Math.max(1, Math.floor(copies) + delta))));

  return (
    <Card className="space-y-7 p-5 sm:p-7">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="preferences-title" className="text-xl font-bold text-brand-900">Printing preferences</h2>
        <span className="rounded-full bg-brand-100 px-3 py-1 text-sm font-medium text-brand-800">
          {pageCount} {pageCount === 1 ? 'page' : 'pages'} detected
        </span>
      </div>

      <ChoiceGroup legend="Colour" name="colorMode" value={preferences.colorMode} options={colorOptions} onChange={set('colorMode')} />
      <ChoiceGroup legend="Sides" name="sides" value={preferences.sides} options={sideOptions} onChange={set('sides')} />

      <div>
        <label htmlFor="copies" className="mb-2 block text-sm font-semibold text-slate-800">Number of copies</label>
        <div className="flex items-center gap-2">
          <button type="button" className={stepButton} onClick={() => step(-1)} disabled={copies <= 1} aria-label="Decrease copies">
            <Minus className="size-4" aria-hidden="true" />
          </button>
          <input
            id="copies"
            type="text"
            inputMode="numeric"
            value={preferences.copies}
            onChange={(event) => set('copies')(event.target.value.replace(/[^\d]/g, '').slice(0, 3))}
            aria-invalid={Boolean(order.copiesError)}
            aria-describedby="copies-help"
            className="h-11 w-20 rounded-xl border border-slate-300 text-center font-semibold aria-invalid:border-red-500"
          />
          <button type="button" className={stepButton} onClick={() => step(1)} disabled={copies >= MAX_COPIES} aria-label="Increase copies">
            <Plus className="size-4" aria-hidden="true" />
          </button>
        </div>
        <p id="copies-help" className={`mt-2 text-xs ${order.copiesError ? 'text-red-700' : 'text-slate-500'}`}>
          {order.copiesError ?? `Up to ${MAX_COPIES} copies.`}
        </p>
      </div>

      <div>
        <ChoiceGroup
          legend="Page range"
          name="rangeMode"
          value={preferences.rangeMode}
          options={[
            { value: 'all', label: 'All pages' },
            { value: 'custom', label: 'Custom range' },
          ]}
          onChange={set('rangeMode')}
        />
        {preferences.rangeMode === 'custom' && (
          <div className="mt-3">
            <label htmlFor="range" className="mb-1.5 block text-sm text-slate-700">Pages to print</label>
            <input
              id="range"
              type="text"
              value={preferences.rangeText}
              onChange={(event) => set('rangeText')(event.target.value)}
              placeholder="e.g. 1-3, 5"
              aria-invalid={Boolean(order.rangeError)}
              aria-describedby="range-help"
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 aria-invalid:border-red-500"
            />
            <p id="range-help" className={`mt-2 text-xs ${order.rangeError ? 'text-red-700' : 'text-slate-500'}`}>
              {order.rangeError ?? `${order.selectedPages} of ${pageCount} pages selected.`}
            </p>
          </div>
        )}
      </div>
    </Card>
  );
}
