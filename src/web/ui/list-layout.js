// The list view of a panel: one row per item, with columns of details. Only
// the rows in sight are drawn, so folders with thousands of items stay fast.

import { UP } from '../model/panel.js';
import { COLUMNS, sortHeader } from './columns.js';
import { flashIfChanged } from './flash.js';
import { icon } from './icons.js';

/** @typedef {import('../model/panel.js').Panel} Panel */
/** @typedef {import('../providers/types.js').Item} Item */
/** @typedef {import('./panel-view.js').Step} Step */
/** @typedef {import('./panel-view.js').LayoutHooks} LayoutHooks */

/** The height of one row, in CSS pixels. style.css gets it from here, as --row. */
const ROW = 22;

export class ListLayout {
  /** @param {LayoutHooks} hooks */
  constructor({ redraw, sort }) {
    this.element = document.createElement('div');
    this.element.className = 'list';
    this.element.style.setProperty('--row', `${ROW}px`);
    this.element.innerHTML = '<div class="rows"><div class="shown"></div></div>';
    this.header = sortHeader('header', sort);
    this.element.prepend(this.header.element);
    /** The part with the items, under the column headers. Clicks on it pick items. */
    this.items = /** @type {HTMLElement} */ (this.element.querySelector('.rows'));
    this.shown = /** @type {HTMLElement} */ (this.element.querySelector('.shown'));
    /** @type {Map<string, HTMLElement>} The rows drawn last time, by what they show, to reuse them. */
    this.drawnRows = new Map();
    this.element.addEventListener('scroll', redraw);
    new ResizeObserver(redraw).observe(this.element);
  }

  /**
   * Draws the rows in sight.
   * @param {Panel} panel
   * @param {boolean} revealCursor  Scroll so the cursor is in sight
   */
  draw(panel, revealCursor) {
    this.header.update(panel);
    const { rows, cursor, selected, provider } = panel;
    this.items.style.height = `${rows.length * ROW}px`; // first, so the list can scroll that far
    if (revealCursor) this.scrollToCursor(cursor);

    const first = Math.floor(this.element.scrollTop / ROW);
    const last = Math.min(rows.length, first + Math.ceil(this.element.clientHeight / ROW) + 1);
    this.shown.style.transform = `translateY(${first * ROW}px)`;
    const before = this.drawnRows;
    this.drawnRows = new Map();
    this.shown.replaceChildren(...rows.slice(first, last).map((item, i) => {
      const key = looks(item);
      const row = before.get(key) ?? makeRow(item, provider);
      this.drawnRows.set(key, row);
      row.classList.toggle('selected', selected.has(item.id));
      row.classList.toggle('cursor', first + i === cursor);
      flashIfChanged(row, item, panel);
      return row;
    }));
  }

  /**
   * Where the cursor goes for an arrow key, PgUp or PgDn.
   * @param {Panel} panel
   * @param {Step} step
   */
  target(panel, step) {
    const page = Math.max(1, Math.floor(this.element.clientHeight / ROW) - 2); // a screenful, less one
    const moves = { up: -1, down: 1, left: 0, right: 0, pageUp: -page, pageDown: page };
    return panel.cursor + moves[step];
  }

  /** The row under the mouse, or undefined. @param {MouseEvent} event @param {Panel} panel */
  indexAt(event, panel) {
    const row = Math.floor((event.clientY - this.items.getBoundingClientRect().top) / ROW);
    return row >= 0 && row < panel.rows.length ? row : undefined;
  }

  /** @param {number} cursor */
  scrollToCursor(cursor) {
    const top = cursor * ROW;
    const room = this.element.clientHeight - ROW; // below the column headers
    if (top < this.element.scrollTop) this.element.scrollTop = top;
    else if (top + ROW > this.element.scrollTop + room) this.element.scrollTop = top + ROW - room;
  }
}

/**
 * What a row shows, as text. A row is drawn anew only when this changes, so
 * a refresh doesn't make its icon flicker. @param {Item} item
 */
const looks = (item) => [item.id, item.kind, ...COLUMNS.map((column) => column.text(item))].join('\n');

/** @param {Item} item @param {import('../providers/types.js').Provider} provider */
function makeRow(item, provider) {
  const row = document.createElement('div');
  row.className = 'row';
  row.classList.toggle('folder', item.isFolder);
  row.classList.toggle('up', item === UP);
  row.classList.toggle('shortcut', Boolean(item.targetId));
  for (const column of COLUMNS) {
    const cell = document.createElement('div');
    cell.className = column.id;
    if (column.id === 'name') cell.append(icon(item, provider, 16));
    cell.append(column.text(item)); // as text, never as HTML
    row.append(cell);
  }
  return row;
}
