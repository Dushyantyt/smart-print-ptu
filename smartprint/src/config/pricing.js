// DEMO prices in rupees. A "page" is one printed side.
// When the backend exists it must be the source of truth for prices.
export const COLOR_MODES = {
  bw: { label: 'Black & White', rate: 2 },
  color: { label: 'Colour', rate: 5 },
};

export const SIDES = {
  single: { label: 'Single-sided', pagesPerSheet: 1 },
  double: { label: 'Double-sided', pagesPerSheet: 2 },
};

export const MAX_COPIES = 50;
export const MAX_FILE_SIZE = 10 * 1024 * 1024; // 10 MB
