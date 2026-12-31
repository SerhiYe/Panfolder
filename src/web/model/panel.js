// One panel's state: the folder it shows, the items in it and their order, the
// cursor and the selection. No screen code here: the view draws what a Panel
// holds and calls its methods, and the Panel tells the view when to draw again.
// The folder's items come from the store all panels share (model/folders.js).

import { sortItems } from './sort.js';

/** @typedef {import('../providers/types.js').Item} Item */
/** @typedef {import('../providers/types.js').Folder} Folder */
/** @typedef {import('./folders.js').Folders} Folders */
/** @typedef {import('./sort.js').Column} Column */

/** The ".." row at the top of every folder below a root. It opens the parent folder. */
export const UP = Object.freeze({
  id: '..', name: '..', isFolder: true, kind: 'up', type: '', size: null,
  modified: '', created: '', owner: '', shared: false,
});

export class Panel {
  /** @param {Folders} folders  What's known of each folder, shared by all panels */
  constructor(folders) {
    this.folders = folders;
    this.provider = folders.provider;
    /** Called whenever something a view shows changes. The view that shows the panel sets it. */
    this.onChange = () => {};
    /** @type {Folder[]} The open folders, from the root down to the current one. */
    this.path = [this.provider.roots[0]];
    /** @type {Item[]} What the panel shows: ".." below a root, then the folder's items, sorted. */
    this.rows = [];
    /** @type {Item[]} The folder's items as the store gave them, unsorted: what `rows` is made from. */
    this.listed = [];
    /** @type {Column} */
    this.sortColumn = 'name';
    this.descending = false;
    /** The row the cursor is on. */
    this.cursor = 0;
    /** @type {Set<string>} The IDs of the selected items. */
    this.selected = new Set();
    /** A passing message, such as why a file didn't open. The next cursor move clears it. */
    this.notice = '';
    /** @type {string | undefined} The item the cursor goes to when the folder's listing ends, such as a new folder. */
    this.cursorWanted = undefined;
    folders.listen((id) => {
      if (id === this.folder.id) this.update();
    });
  }

  /** The folder the panel shows. */
  get folder() {
    return this.path[this.path.length - 1];
  }

  /** Whether the folder is being listed. */
  get loading() {
    return this.folders.get(this.folder.id).loading;
  }

  /** Why the folder couldn't be listed, or ''. */
  get error() {
    return this.folders.get(this.folder.id).error;
  }

  /** How long ago a new listing added or altered an item, in milliseconds; Infinity if none did. @param {Item} item */
  changeAge(item) {
    const { changed, changedAt } = this.folders.get(this.folder.id);
    return changed.has(item.id) ? performance.now() - changedAt : Infinity;
  }

  /** The folder's items, without "..". */
  get items() {
    return this.rows[0] === UP ? this.rows.slice(1) : this.rows;
  }

  /** What an operation works on: the selected items, or else the one under the cursor. */
  get chosen() {
    const selected = this.items.filter((item) => this.selected.has(item.id));
    if (selected.length) return selected;
    const item = this.rows[this.cursor];
    return item && item !== UP ? [item] : [];
  }

  /**
   * Shows a folder: its last known items at once, then fresh ones.
   * @param {Folder[]} path  From a root down to the folder
   * @param {string} [cursorId]  The item to put the cursor on, such as the folder just left
   */
  go(path, cursorId) {
    this.path = path;
    this.selected.clear();
    this.cursor = 0;
    const { items } = this.folders.get(this.folder.id);
    this.setItems(items ?? [], cursorId);
    // If the old items show, the cursor stays on its item while new ones load.
    this.cursorWanted = items ? undefined : cursorId;
    return this.folders.open(this.folder);
  }

  /**
   * Lists the folder anew. The cursor and the selection stay on the same items.
   * @param {string} [cursorId]  The item to put the cursor on instead, such as a new folder
   */
  refresh(cursorId) {
    this.cursorWanted = cursorId;
    return this.folders.load(this.folder);
  }

  /** Shows what the store knows of the folder now: new items, or that a listing started or ended. */
  update() {
    const { items, loading } = this.folders.get(this.folder.id);
    if (items && items !== this.listed) this.setItems(items, this.cursorWanted);
    else this.onChange();
    if (!loading) this.cursorWanted = undefined;
  }

  /** Opens the item under the cursor: a folder in this panel, a file in the browser. */
  async openCursor() {
    const item = this.rows[this.cursor];
    if (!item) return;
    if (item === UP) return this.up();
    if (item.isFolder) return this.go([...this.path, folderOf(item)]);
    try {
      await this.provider.open(item);
    } catch (error) {
      this.notice = error.message;
      this.onChange();
    }
  }

  /** Goes to the parent folder, with the cursor on the folder (or shortcut) it came from. */
  async up() {
    if (this.path.length > 1) await this.go(this.path.slice(0, -1), this.folder.shortcutId ?? this.folder.id);
  }

  /** Sorts by a column. The same column again reverses the order. @param {Column} column */
  sortBy(column) {
    this.descending = column === this.sortColumn && !this.descending;
    this.sortColumn = column;
    this.setItems(this.listed);
  }

  /** Moves the cursor to a row, staying within the list. @param {number} row */
  moveCursor(row) {
    this.cursor = Math.max(0, Math.min(row, this.rows.length - 1));
    this.notice = '';
    this.onChange();
  }

  /** Selects or unselects one row. @param {number} [row] */
  toggle(row = this.cursor) {
    const item = this.rows[row];
    if (!item || item === UP) return;
    if (!this.selected.delete(item.id)) this.selected.add(item.id);
    this.onChange();
  }

  /**
   * Selects the rows from the cursor to `row`, and moves the cursor there. If
   * the item under the cursor is selected, it unselects those rows instead.
   * @param {number} row
   */
  selectTo(row) {
    const select = !this.selected.has(this.rows[this.cursor]?.id);
    const [first, last] = [this.cursor, row].sort((a, b) => a - b);
    for (const item of this.rows.slice(first, last + 1)) {
      if (item === UP) continue;
      if (select) this.selected.add(item.id);
      else this.selected.delete(item.id);
    }
    this.moveCursor(row);
  }

  /**
   * Shift+arrow keys: selects the rows from the cursor up to `row`, leaving
   * `row` itself out, and moves the cursor there. In the list that's the one row
   * under the cursor; in a grid, Shift+Down passes a whole line. If the item
   * under the cursor is selected, it unselects those rows instead.
   * @param {number} row
   */
  selectToward(row) {
    row = Math.max(0, Math.min(row, this.rows.length - 1));
    if (row === this.cursor) return;
    const select = !this.selected.has(this.rows[this.cursor]?.id);
    const step = row > this.cursor ? 1 : -1;
    for (let i = this.cursor; i !== row; i += step) {
      const item = this.rows[i];
      if (item === UP) continue;
      if (select) this.selected.add(item.id);
      else this.selected.delete(item.id);
    }
    this.moveCursor(row);
  }

  /**
   * Selects, or unselects, the items whose names pass a test.
   * @param {(name: string) => boolean} test
   * @param {boolean} select
   */
  selectMatching(test, select) {
    for (const item of this.items) {
      if (!test(item.name)) continue;
      if (select) this.selected.add(item.id);
      else this.selected.delete(item.id);
    }
    this.onChange();
  }

  selectAll() {
    for (const item of this.items) this.selected.add(item.id);
    this.onChange();
  }

  invertSelection() {
    for (const item of this.items) {
      if (!this.selected.delete(item.id)) this.selected.add(item.id);
    }
    this.onChange();
  }

  /** Replaces the selection, as when a dialog that changed it live is cancelled. @param {Iterable<string>} ids */
  setSelection(ids) {
    this.selected = new Set(ids);
    this.onChange();
  }

  /** Puts the items in order and keeps the cursor on the same item. @param {Item[]} items */
  setItems(items, cursorId = this.rows[this.cursor]?.id) {
    this.listed = items;
    const sorted = sortItems([...items], this.sortColumn, this.descending);
    this.rows = this.path.length > 1 ? [UP, ...sorted] : sorted;
    const ids = new Set(items.map((item) => item.id));
    for (const id of this.selected) {
      if (!ids.has(id)) this.selected.delete(id); // gone from the folder
    }
    const found = this.rows.findIndex((item) => item.id === cursorId);
    // If the item is gone, such as after a move, the cursor stays where it was.
    this.cursor = found >= 0 ? found : Math.max(0, Math.min(this.cursor, this.rows.length - 1));
    this.notice = '';
    this.onChange();
  }
}

/**
 * The folder an item opens: itself, or for a shortcut, the folder it points to.
 * @param {Item} item
 * @returns {Folder}
 */
export function folderOf(item) {
  if (item.targetId) return { id: item.targetId, name: item.name, shortcutId: item.id };
  return { id: item.id, name: item.name, driveId: item.driveId, shared: item.shared, can: item.can };
}
