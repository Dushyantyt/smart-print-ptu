import test from 'node:test';
import assert from 'node:assert/strict';
import { parsePageRange } from '../src/utils/pageRange.js';
import { calculateOrder, DEFAULT_PREFERENCES } from '../src/utils/order.js';
import { validateFile, formatFileSize, hasPdfHeader } from '../src/utils/file.js';

const prefs = (changes) => ({ ...DEFAULT_PREFERENCES, ...changes });
const file = (name, size, type = 'application/pdf') => ({ name, size, type });

test('page ranges are parsed and overlaps counted once', () => {
  assert.deepEqual(parsePageRange('1-3, 2, 5', 6).pages, [1, 2, 3, 5]);
});

test('bad page ranges are rejected', () => {
  for (const input of ['', '0', '7', '3-1', 'a', '1-', '1-99999999999']) {
    assert.ok(parsePageRange(input, 6).error, input);
  }
});

test('price is pages x copies x rate', () => {
  assert.equal(calculateOrder(prefs(), 5).total, 10);
  assert.equal(calculateOrder(prefs({ colorMode: 'color', copies: '3' }), 5).total, 75);
});

test('double-sided changes sheets, not price', () => {
  const order = calculateOrder(prefs({ sides: 'double', copies: '2' }), 5);
  assert.equal(order.sheets, 6);
  assert.equal(order.total, 20);
});

test('invalid copies give no total', () => {
  for (const copies of ['', '0', '51', '1.5']) {
    assert.equal(calculateOrder(prefs({ copies }), 5).total, null, copies);
  }
});

test('file type and size are validated', () => {
  const limit = 10 * 1024 * 1024;
  assert.equal(validateFile(file('a.PDF', limit)), null);
  assert.match(validateFile(file('a.pdf', limit + 1)), /10\.01 MB/);
  assert.match(validateFile(file('a.docx', 10, '')), /not a PDF/);
  assert.match(validateFile(file('a.pdf', 10, 'image/png')), /not a PDF/);
  assert.match(validateFile(file('a.pdf', 0)), /empty/);
  assert.equal(formatFileSize(1536), '1.5 KB');
});

test('content must start like a PDF', () => {
  const buffer = (text) => new TextEncoder().encode(text).buffer;
  assert.equal(hasPdfHeader(buffer('%PDF-1.7\n')), true);
  assert.equal(hasPdfHeader(buffer('hello')), false);
});
