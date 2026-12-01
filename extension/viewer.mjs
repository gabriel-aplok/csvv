import { decodeCsv, DELIMITERS, readCsv, serializeCsv, UTF8_BOM } from './csv.mjs';
import { CSV_SUFFIX, localCsv } from './source.mjs';
import { columnCount, pageInfo, renderTable, updateCell } from './table.mjs';

const SIZE_LIMIT_MIB = 16;
const SIZE_LIMIT = SIZE_LIMIT_MIB * 1024 ** 2;
const DOWNLOAD_URL_LIFETIME_MS = 30_000;
const DISCARD_MESSAGE = 'Open another file and discard edits you have not downloaded?';
const RESET_SEPARATOR_MESSAGE = 'Change the separator and discard edits in this tab?';
const ui = Object.fromEntries([...document.querySelectorAll('[id]')].map(node => [node.id, node]));
const viewport = document.querySelector('.viewport');
const autoOption = ui.delimiter.options[0];

let sourceText = null;
let name = '';
let sheet = null;
let width = 1;
let page = 0;
let busy = false;
let dirty = false;
let edited = false;
let editing = null;
let delimiterChoice = '';

for (const { value, label } of DELIMITERS) ui.delimiter.add(new Option(label, value));

function showError(message = '') {
  ui.error.textContent = message;
  ui.error.hidden = !message;
}

function warnBeforeUnload(event) {
  event.preventDefault();
  event.returnValue = '';
}

function setDirty(value) {
  dirty = value;
  if (value) {
    edited = true;
    window.addEventListener('beforeunload', warnBeforeUnload);
  } else {
    window.removeEventListener('beforeunload', warnBeforeUnload);
  }
}

function setStatus() {
  const dataRows = sheet.rows.length - Number(ui.header.checked && sheet.rows.length > 0);
  ui.status.textContent = `${dataRows.toLocaleString()} ${dataRows === 1 ? 'row' : 'rows'} · ${width} ${width === 1 ? 'column' : 'columns'}${dirty ? ' · Edits not downloaded' : ''}`;
}

function updateControls() {
  for (const button of [ui.download, ui.add, ui.header]) button.disabled = busy || !sheet;
  ui.open.disabled = busy;
  ui.delimiter.disabled = busy || sourceText === null;
}

function render() {
  ui.empty.hidden = sourceText !== null;
  ui.sheet.hidden = sourceText === null;
  viewport.hidden = !sheet;
  ui.pagination.hidden = !sheet;
  updateControls();
  if (!sheet) return;
  const info = pageInfo(sheet.rows.length, width, page, ui.header.checked);
  page = info.index;
  renderTable(ui.head, ui.body, sheet.rows, width, info, openEditor);
  ui.page.textContent = `Page ${page + 1} of ${info.pageCount}`;
  ui.previous.disabled = page === 0;
  ui.next.disabled = page + 1 === info.pageCount;
  viewport.scrollTop = 0;
  setStatus();
}

function openEditor(row, column, button) {
  if (busy) return;
  ui['cell-title'].firstElementChild.textContent = `Edit row ${row + 1}, column ${column + 1}`;
  const input = ui['cell-value'];
  input.value = sheet.rows[row][column] ?? '';
  editing = { row, column, button, original: input.value };
  ui.editor.returnValue = 'cancel';
  ui.editor.showModal();
}

ui.editor.addEventListener('close', () => {
  const { row, column, button, original } = editing;
  editing = null;
  const value = ui['cell-value'].value;
  if (ui.editor.returnValue !== 'apply' || value === original) return;
  const record = sheet.rows[row];
  while (record.length <= column) record.push('');
  record[column] = value;
  updateCell(button, value);
  setDirty(true);
  setStatus();
});

function loadSheet(delimiter) {
  showError();
  edited = false;
  setDirty(false);
  page = 0;
  try {
    sheet = readCsv(sourceText, delimiter || undefined);
    width = columnCount(sheet.rows);
    if (!sheet.rows.length) ui.header.checked = false;
    const { label } = DELIMITERS.find(item => item.value === sheet.delimiter);
    autoOption.textContent = delimiter ? 'Auto detect' : `Auto (${label.toLowerCase()})`;
  } catch (error) {
    sheet = null;
    autoOption.textContent = 'Auto detect';
    ui.status.textContent = 'Choose a different separator or open another file.';
    showError(error.message);
  }
  render();
}

function checkSize(bytes) {
  if (bytes > SIZE_LIMIT) throw new Error(`Choose a file no larger than ${SIZE_LIMIT_MIB} MiB.`);
}

async function openFile(fileName, getBuffer, fromNavigation = false) {
  if (busy || (dirty && !window.confirm(DISCARD_MESSAGE))) return;
  const previousStatus = ui.status.textContent;
  showError();
  busy = true;
  updateControls();
  ui.status.textContent = 'Reading file…';
  try {
    const buffer = await getBuffer();
    checkSize(buffer.byteLength);
    sourceText = decodeCsv(buffer);
    name = fileName;
    document.title = `${name} | CSV Desk`;
    ui.filename.textContent = name;
    delimiterChoice = ui.delimiter.value = '';
    ui.header.checked = true;
    if (!fromNavigation && location.hash) history.replaceState(null, '', location.pathname);
    loadSheet('');
  } catch (error) {
    ui.status.textContent = previousStatus;
    showError(error.message);
  } finally {
    busy = false;
    updateControls();
  }
}

function openPickedFile(file) {
  if (!file) return;
  return openFile(file.name, () => {
    checkSize(file.size);
    return file.arrayBuffer();
  });
}

async function openSource() {
  if (!location.hash) return;
  const source = localCsv(location.hash.slice(1));
  if (!source) {
    showError('Only local CSV files can be opened directly.');
    return;
  }
  await openFile(source.name, async () => {
    if (!await chrome.extension.isAllowedFileSchemeAccess()) {
      throw new Error('Turn on “Allow access to file URLs” in CSV Desk’s extension settings, or click Open CSV.');
    }
    let response;
    try {
      response = await fetch(source.url);
    } catch (error) {
      throw new Error('Could not open this file. If it moved, click Open CSV to find it.', { cause: error });
    }
    if (!response.ok) throw new Error(`Could not read the file (${response.status}).`);
    checkSize(Number(response.headers.get('Content-Length')));
    return response.arrayBuffer();
  }, true);
}

ui.open.addEventListener('click', () => ui.file.click());
ui.file.addEventListener('change', () => {
  openPickedFile(ui.file.files[0]);
  ui.file.value = '';
});

window.addEventListener('dragover', event => {
  if (!event.dataTransfer.types.includes('Files')) return;
  event.preventDefault();
  event.dataTransfer.dropEffect = busy ? 'none' : 'copy';
  document.body.classList.toggle('dragging', !busy);
});
window.addEventListener('dragleave', event => {
  if (!event.relatedTarget) document.body.classList.remove('dragging');
});
window.addEventListener('drop', event => {
  if (!event.dataTransfer.types.includes('Files')) return;
  event.preventDefault();
  document.body.classList.remove('dragging');
  if (event.dataTransfer.files.length !== 1) {
    showError('Drop one file at a time.');
    return;
  }
  openPickedFile(event.dataTransfer.files[0]);
});

ui.delimiter.addEventListener('change', () => {
  if (edited && !window.confirm(RESET_SEPARATOR_MESSAGE)) {
    ui.delimiter.value = delimiterChoice;
    return;
  }
  delimiterChoice = ui.delimiter.value;
  loadSheet(delimiterChoice);
});
ui.header.addEventListener('change', () => {
  page = 0;
  render();
});
ui.previous.addEventListener('click', () => { page--; render(); });
ui.next.addEventListener('click', () => { page++; render(); });
ui.add.addEventListener('click', () => {
  sheet.rows.push(Array(width).fill(''));
  page = Infinity;
  setDirty(true);
  render();
  ui.body.lastElementChild?.querySelector('button')?.focus();
});

ui.download.addEventListener('click', () => {
  const text = serializeCsv(sheet.rows, sheet.delimiter);
  const url = URL.createObjectURL(new Blob([UTF8_BOM, text], { type: 'text/csv;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = `${name.replace(CSV_SUFFIX, '').replace(/\.tsv$/i, '')}-edited.csv`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), DOWNLOAD_URL_LIFETIME_MS);
  setDirty(false);
  setStatus();
});

openSource().catch(error => showError(error.message));
