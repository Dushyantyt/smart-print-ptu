/**
 * Parses input such as "1-3, 5, 8-9".
 * Returns { pages: number[], error: string | null }. Overlaps are counted once.
 */
export function parsePageRange(input, totalPages) {
  const fail = (error) => ({ pages: [], error });
  const parts = input.split(',').map((part) => part.trim()).filter(Boolean);
  if (parts.length === 0) return fail('Enter page numbers, for example 1-3, 5.');

  const pages = new Set();
  for (const part of parts) {
    const match = part.match(/^(\d+)(?:\s*[-–]\s*(\d+))?$/);
    if (!match) return fail(`"${part}" is not valid. Use numbers and ranges such as 1-3, 5.`);
    const start = Number(match[1]);
    const end = Number(match[2] ?? match[1]);
    if (start < 1 || end > totalPages || start > totalPages) {
      return fail(`Pages must be between 1 and ${totalPages}.`);
    }
    if (start > end) return fail(`"${part}" is backwards. Write the smaller number first.`);
    for (let page = start; page <= end; page += 1) pages.add(page);
  }
  return { pages: [...pages].sort((a, b) => a - b), error: null };
}
