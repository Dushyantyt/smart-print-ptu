import { COLOR_MODES, SIDES, MAX_COPIES } from '../config/pricing.js';
import { parsePageRange } from './pageRange.js';

export const DEFAULT_PREFERENCES = {
  colorMode: 'bw',
  sides: 'single',
  copies: '1', // kept as text so the field can be cleared while typing
  rangeMode: 'all',
  rangeText: '',
};

export function calculateOrder(preferences, totalPages) {
  const { colorMode, sides, copies, rangeMode, rangeText } = preferences;

  let selectedPages = totalPages;
  let rangeError = null;
  if (rangeMode === 'custom') {
    const result = parsePageRange(rangeText, totalPages);
    selectedPages = result.pages.length;
    rangeError = result.error;
  }

  const copyCount = Number(copies);
  const copiesError =
    Number.isInteger(copyCount) && copyCount >= 1 && copyCount <= MAX_COPIES
      ? null
      : `Enter a whole number from 1 to ${MAX_COPIES}.`;

  const isValid = !rangeError && !copiesError;
  const rate = COLOR_MODES[colorMode].rate;

  return {
    isValid,
    rangeError,
    copiesError,
    rate,
    selectedPages: rangeError ? null : selectedPages,
    // Each copy starts on a fresh sheet.
    sheets: isValid ? Math.ceil(selectedPages / SIDES[sides].pagesPerSheet) * copyCount : null,
    total: isValid ? selectedPages * copyCount * rate : null,
  };
}
