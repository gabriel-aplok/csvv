export const DELIMITERS = [
  { value: ',', label: 'Comma' },
  { value: ';', label: 'Semicolon' },
  { value: '\t', label: 'Tab' },
];

const DEFAULT_DELIMITER = DELIMITERS[0].value;
const SAMPLE_ROWS = 24;
export const UTF8_BOM = '\uFEFF';

export function parseCsv(input, delimiter = DEFAULT_DELIMITER, limit = Infinity) {
  const text = input.startsWith(UTF8_BOM) ? input.slice(1) : input;
  const rows = [];
  let row = [];
  let index = 0;
  const invalid = () => new SyntaxError(`Invalid quotes in CSV row ${rows.length + 1}.`);
  const endsField = char => char === undefined || char === delimiter || char === '\r' || char === '\n';

  while (index < text.length) {
    let value;
    if (text[index] === '"') {
      const parts = [];
      let start = ++index;
      while (true) {
        index = text.indexOf('"', start);
        if (index === -1) throw invalid();
        parts.push(text.slice(start, index++));
        if (text[index] !== '"') break;
        parts.push('"');
        start = ++index;
      }
      if (!endsField(text[index])) throw invalid();
      value = parts.join('');
    } else {
      const start = index;
      while (!endsField(text[index])) {
        if (text[index] === '"') throw invalid();
        index++;
      }
      value = text.slice(start, index);
    }
    row.push(value);

    if (text[index] === delimiter) {
      if (++index === text.length) row.push('');
      continue;
    }
    if (text[index] === '\r' && text[index + 1] === '\n') index++;
    index++;
    rows.push(row);
    if (rows.length === limit) return rows;
    row = [];
  }
  if (row.length) rows.push(row);
  return rows;
}

function detectDelimiter(text) {
  let best = DEFAULT_DELIMITER;
  let bestScore = 0;
  for (const { value } of DELIMITERS) {
    let sample;
    try {
      sample = parseCsv(text, value, SAMPLE_ROWS);
    } catch (error) {
      if (!(error instanceof SyntaxError)) throw error;
      continue;
    }
    const populated = sample.filter(row => row.length > 1 || row[0] !== '');
    const widths = new Map();
    for (const { length } of populated) {
      if (length > 1) widths.set(length, (widths.get(length) ?? 0) + 1);
    }
    const matching = Math.max(0, ...widths.values());
    const score = populated.length ? matching ** 2 / populated.length : 0;
    if (score > bestScore) {
      bestScore = score;
      best = value;
    }
  }
  return best;
}

export function readCsv(text, delimiter = detectDelimiter(text)) {
  return { delimiter, rows: parseCsv(text, delimiter) };
}

export function decodeCsv(buffer) {
  const [first, second] = new Uint8Array(buffer, 0, Math.min(2, buffer.byteLength));
  if (first === 0xFF && second === 0xFE) return new TextDecoder('utf-16le', { fatal: true }).decode(buffer);
  if (first === 0xFE && second === 0xFF) return new TextDecoder('utf-16be', { fatal: true }).decode(buffer);
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(buffer);
  } catch (error) {
    if (!(error instanceof TypeError)) throw error;
    return new TextDecoder('windows-1252').decode(buffer);
  }
}

export function serializeCsv(rows, delimiter) {
  return rows.map(row => row.map(value => {
    if (!value || value.includes(delimiter) || /["\r\n]/.test(value)) {
      return `"${value.replaceAll('"', '""')}"`;
    }
    return value;
  }).join(delimiter)).join('\r\n');
}
