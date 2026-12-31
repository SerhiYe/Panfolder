// Sorting a folder's items by a column. Folders always come first, and items that
// tie are sorted by name.

/** @typedef {import('../providers/types.js').Item} Item */
/** @typedef {'name' | 'modified' | 'created' | 'size' | 'owner' | 'shared' | 'type'} Column */

/** Compares text the way people expect: "File 2" before "File 10", case ignored. */
const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });

/** Compares ISO 8601 times, which sort correctly as plain text. */
const compareTimes = (a, b) => (a < b ? -1 : a > b ? 1 : 0);

/** @type {Record<Column, (a: Item, b: Item) => number>} */
const compareBy = {
  name: (a, b) => collator.compare(a.name, b.name),
  modified: (a, b) => compareTimes(a.modified, b.modified),
  created: (a, b) => compareTimes(a.created, b.created),
  size: (a, b) => (a.size ?? -1) - (b.size ?? -1),
  owner: (a, b) => collator.compare(a.owner, b.owner),
  shared: (a, b) => Number(a.shared) - Number(b.shared),
  type: (a, b) => collator.compare(a.type, b.type),
};

/**
 * Sorts items in place and returns them.
 * @param {Item[]} items
 * @param {Column} column
 * @param {boolean} descending
 */
export function sortItems(items, column, descending) {
  const direction = descending ? -1 : 1;
  return items.sort((a, b) =>
    Number(b.isFolder) - Number(a.isFolder) ||
    direction * compareBy[column](a, b) ||
    collator.compare(a.name, b.name));
}
