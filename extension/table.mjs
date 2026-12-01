const ROWS_PER_PAGE = 50;
const CELLS_PER_PAGE = 800;

export function columnCount(rows) {
  return rows.reduce((width, row) => Math.max(width, row.length), 1);
}

export function pageInfo(rowCount, width, page, hasHeader) {
  const offset = hasHeader && rowCount ? 1 : 0;
  const size = Math.min(ROWS_PER_PAGE, Math.max(1, Math.floor(CELLS_PER_PAGE / width)));
  const pageCount = Math.max(1, Math.ceil((rowCount - offset) / size));
  const index = Math.min(page, pageCount - 1);
  const start = offset + index * size;
  return { index, pageCount, start, end: Math.min(rowCount, start + size), offset };
}

export function updateCell(button, value) {
  button.textContent = value || '(empty)';
  button.classList.toggle('empty-cell', !value);
}

function makeCell(value, row, column, openEditor) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'cell';
  button.setAttribute('aria-description', `Row ${row + 1}, column ${column + 1}`);
  updateCell(button, value);
  button.addEventListener('click', () => openEditor(row, column, button));
  return button;
}

export function renderTable(head, body, rows, width, page, openEditor) {
  head.replaceChildren();
  const heading = head.insertRow();
  const index = document.createElement('th');
  index.scope = 'col';
  index.textContent = '#';
  heading.append(index);
  for (let column = 0; column < width; column++) {
    const title = document.createElement('th');
    title.scope = 'col';
    if (page.offset) {
      title.append(makeCell(rows[0][column], 0, column, openEditor));
    } else {
      const label = document.createElement('span');
      label.className = 'column-title';
      label.textContent = `Column ${column + 1}`;
      title.append(label);
    }
    heading.append(title);
  }

  body.replaceChildren();
  for (let row = page.start; row < page.end; row++) {
    const line = body.insertRow();
    const number = document.createElement('th');
    number.scope = 'row';
    number.textContent = row + 1;
    line.append(number);
    for (let column = 0; column < width; column++) {
      line.insertCell().append(makeCell(rows[row][column], row, column, openEditor));
    }
  }
}
