// The details shown for each item, and the row of their titles that sorts by
// them. The list shows them as columns; the grid shows only the titles, to sort.

import { formatDate, formatSize } from './format.js';

/** @typedef {import('../providers/types.js').Item} Item */
/** @typedef {import('../model/sort.js').Column} Column */
/** @typedef {import('../model/panel.js').Panel} Panel */

/** @type {{id: Column, title: string, text: (item: Item) => string}[]} */
export const COLUMNS = [
  { id: 'name', title: 'Name', text: (item) => item.name },
  { id: 'modified', title: 'Modified', text: (item) => formatDate(item.modified) },
  { id: 'created', title: 'Created', text: (item) => formatDate(item.created) },
  { id: 'size', title: 'Size', text: (item) => formatSize(item.size) },
  { id: 'owner', title: 'Owner', text: (item) => item.owner },
  { id: 'shared', title: 'Shared', text: (item) => (item.shared ? 'Shared' : '') },
  { id: 'type', title: 'Type', text: (item) => item.type },
];

/**
 * A row of column titles. A click on one sorts by it; another click reverses the order.
 * @param {string} className
 * @param {(column: Column) => void} onSort
 */
export function sortHeader(className, onSort) {
  const element = document.createElement('div');
  element.className = className;
  const cells = COLUMNS.map((column) => {
    const cell = document.createElement('div');
    cell.className = column.id;
    cell.title = `Sort by ${column.title.toLowerCase()}. Click again for the reverse order.`;
    cell.addEventListener('click', () => onSort(column.id));
    return cell;
  });
  element.append(...cells);
  return {
    element,
    /** Marks the column the panel is sorted by. @param {Panel} panel */
    update(panel) {
      for (const [index, column] of COLUMNS.entries()) {
        const arrow = panel.sortColumn === column.id ? (panel.descending ? ' ▼' : ' ▲') : '';
        cells[index].textContent = column.title + arrow;
      }
    },
  };
}

/** A tooltip with an item's details, for views that don't show them all. @param {Item} item */
export function details(item) {
  const lines = [item.name, item.type];
  if (item.size !== null) lines[1] += `, ${formatSize(item.size)}`;
  if (item.modified) lines.push(`Modified ${formatDate(item.modified)}`);
  if (item.owner && item.owner !== 'me') lines.push(`Owner: ${item.owner}`);
  return lines.filter(Boolean).join('\n');
}
