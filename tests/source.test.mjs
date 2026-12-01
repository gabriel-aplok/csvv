import assert from 'node:assert/strict';
import test from 'node:test';
import { localCsv } from '../extension/source.mjs';

test('accepts a Windows CSV path and preserves encoded filename characters', () => {
  assert.deepEqual(localCsv('file:///C:/Users/Ada/My%20%231.CSV#ignored'), {
    url: 'file:///C:/Users/Ada/My%20%231.CSV',
    name: 'My #1.CSV',
  });
});

test('rejects remote URLs, unrelated files, and malformed URLs', () => {
  for (const url of ['https://example.org/file.csv', 'file:///C:/file.txt?file.csv', 'bad url']) {
    assert.equal(localCsv(url), null);
  }
});
