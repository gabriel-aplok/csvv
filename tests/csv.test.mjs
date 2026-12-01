import assert from 'node:assert/strict';
import test from 'node:test';
import { decodeCsv, parseCsv, readCsv, serializeCsv } from '../extension/csv.mjs';

test('preserves quoted separators, escaped quotes, multiline text, and leading zeros', () => {
  const text = '\uFEFFid,note,empty\r\n001,"hello, ""Ada""\r\nsecond line",\r\n';
  assert.deepEqual(parseCsv(text), [['id', 'note', 'empty'], ['001', 'hello, "Ada"\r\nsecond line', '']]);
});

test('does not add a row after a final line break or drop real blank rows', () => {
  assert.deepEqual(parseCsv('a\n\nb\r'), [['a'], [''], ['b']]);
  assert.deepEqual(parseCsv(''), []);
});

test('detects common separators without counting any inside quotes', () => {
  assert.equal(readCsv('name;note\nAda;"a,b,c"').delimiter, ';');
  assert.equal(readCsv('name\tnote\nAda\t"hello"').delimiter, '\t');
  assert.equal(readCsv('"one;column"\n"another;value"').delimiter, ',');
  assert.equal(readCsv('name;note').delimiter, ';');
});

test('keeps uneven rows and empty fields', () => {
  assert.deepEqual(readCsv('a,b\nc\n,,').rows, [['a', 'b'], ['c'], ['', '', '']]);
});

test('reports malformed quoting instead of discarding text', () => {
  assert.throws(() => readCsv('name,note\nAda,"unfinished'), /row 2/i);
  assert.throws(() => parseCsv('"closed"x'), /row 1/i);
});

test('round trips edited cells without converting values or padding rows', () => {
  const rows = [['id', 'value'], ['001', 'x;y'], ['line\nbreak', '"quote"'], [''], ['=1+1']];
  assert.deepEqual(parseCsv(serializeCsv(rows, ';'), ';'), rows);
});

test('decodes UTF-8, UTF-16 with a byte order mark, and Windows-1252', () => {
  assert.equal(decodeCsv(new TextEncoder().encode('\uFEFFcafé').buffer), 'café');
  assert.equal(decodeCsv(Uint8Array.of(0xFF, 0xFE, 0xE9, 0).buffer), 'é');
  assert.equal(decodeCsv(Uint8Array.of(0xFE, 0xFF, 0, 0xE9).buffer), 'é');
  assert.equal(decodeCsv(Uint8Array.of(0xE9).buffer), 'é');
});
