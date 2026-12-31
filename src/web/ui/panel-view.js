// One file panel on screen: buttons for the roots and the views, the folder's
// path, its items in a list or a grid, and a status line. It shows a model
// Panel it's given, so a tab can later be one more Panel to show.

import { arrowKeys } from './arrow-keys.js';
import { count, formatSize } from './format.js';
import { GridLayout } from './grid-layout.js';
import { ListLayout } from './list-layout.js';

/** @typedef {import('../model/panel.js').Panel} Panel */
/** @typedef {import('../providers/types.js').Item} Item */

/** A cursor move a layout works out for itself: a line in a grid is several items. @typedef {'up' | 'down' | 'left' | 'right' | 'pageUp' | 'pageDown'} Step */

/**
 * What a layout gets from the panel view.
 * @typedef {object} LayoutHooks
 * @property {() => void} redraw  Draw again, as when the layout scrolls or changes size
 * @property {(column: import('../model/sort.js').Column) => void} sort  Sort the panel by a column
 */

/** The views a panel can show, with their buttons. */
const VIEWS = {
  list: { make: (hooks) => new ListLayout(hooks), tip: 'Show as a list with details (Ctrl+Shift+1)' },
  grid: { make: (hooks) => new GridLayout(hooks), tip: 'Show as a grid with thumbnails (Ctrl+Shift+2). Ctrl+Shift+mouse wheel changes their size.' },
};

export class PanelView {
  /**
   * @param {HTMLElement} element  Where to draw the panel
   * @param {Panel} panel  What to show
   * @param {object} options
   * @param {() => void} options.onActivate  Makes this the active panel and gives it the keyboard
   */
  constructor(element, panel, { onActivate }) {
    this.element = element;
    this.onActivate = onActivate;
    this.drawPending = false;

    element.innerHTML = `
      <div class="bar"><nav class="roots"></nav><div class="views"></div></div>
      <div class="path"></div>
      <div class="body"></div>
      <footer class="status"></footer>`;
    const $ = (selector) => element.querySelector(selector);
    this.body = $('.body');
    this.status = $('.status');
    this.pathBar = $('.path');

    this.rootButtons = panel.provider.roots.map((root) => {
      const button = document.createElement('button');
      button.textContent = root.name;
      button.title = `Show ${root.name} in this panel. Keyboard: Alt+F1 for the left panel, Alt+F2 for the right.`;
      button.addEventListener('click', () => {
        this.panel.go([root]);
        onActivate();
      });
      return button;
    });
    $('.roots').append(...this.rootButtons);
    arrowKeys($('.roots'));
    $('.roots').addEventListener('keydown', (event) => {
      if (event.key === 'Escape') onActivate(); // back to the panels
    });

    /** @type {LayoutHooks} */
    const hooks = { redraw: () => this.drawSoon(), sort: (column) => this.panel.sortBy(column) };
    /** @type {Record<string, ListLayout | GridLayout>} */
    this.layouts = {};
    /** @type {Record<string, HTMLButtonElement>} */
    this.viewButtons = {};
    for (const [name, view] of Object.entries(VIEWS)) {
      const layout = view.make(hooks);
      this.layouts[name] = layout;
      layout.items.addEventListener('mousedown', (event) => this.onItemsMouseDown(event));
      const button = document.createElement('button');
      button.className = `view-${name}`;
      button.title = view.tip;
      button.addEventListener('click', () => {
        this.setView(name);
        onActivate();
      });
      this.viewButtons[name] = button;
      $('.views').append(button);
    }

    element.addEventListener('mousedown', () => onActivate());
    this.setView('list');
    this.show(panel);
  }

  /** Shows a Panel. @param {Panel} panel */
  show(panel) {
    this.panel = panel;
    panel.onChange = () => this.drawSoon();
    this.drawn = { path: null, folder: null, cursor: -1, layout: null };
    this.drawSoon();
  }

  /** Shows the items as a list or a grid. @param {'list' | 'grid'} name */
  setView(name) {
    this.layout = this.layouts[name];
    this.body.replaceChildren(this.layout.element);
    for (const [viewName, button] of Object.entries(this.viewButtons)) {
      button.classList.toggle('current', viewName === name);
    }
    this.drawSoon();
  }

  /** Makes the grid's thumbnails larger (1) or smaller (-1). The list has none, so it ignores this. @param {1 | -1} step */
  resizeThumbnails(step) {
    if (this.layout instanceof GridLayout) this.layout.resize(step, this.panel);
  }

  /** Marks this panel as the one the keyboard works in. @param {boolean} active */
  setActive(active) {
    this.element.classList.toggle('active', active);
  }

  /** Puts the keyboard on the root buttons (Alt+F1, Alt+F2). */
  focusRoots() {
    const current = this.rootButtons.find((button) => button.classList.contains('current'));
    (current ?? this.rootButtons[0]).focus();
  }

  /** Where the cursor goes for an arrow key, PgUp or PgDn, in the view shown. @param {Step} step */
  target(step) {
    return this.layout.target(this.panel, step);
  }

  /** A click moves the cursor, Ctrl+click toggles, Shift+click selects a range, a double-click opens. @param {MouseEvent} event */
  onItemsMouseDown(event) {
    const { panel } = this;
    const index = this.layout.indexAt(event, panel);
    if (index === undefined) return;
    event.preventDefault(); // no text selection, and the keyboard stays with the panels
    if (event.ctrlKey) panel.toggle(index);
    if (event.shiftKey) panel.selectTo(index);
    else panel.moveCursor(index);
    // The items are drawn anew after each press, so the browser's dblclick
    // event may never come; event.detail counts the presses instead.
    if (event.detail === 2 && !event.ctrlKey && !event.shiftKey) panel.openCursor();
  }

  /** Draws the panel before the screen next updates, once for many changes. */
  drawSoon() {
    if (this.drawPending) return;
    this.drawPending = true;
    requestAnimationFrame(() => {
      this.drawPending = false;
      this.draw();
    });
  }

  draw() {
    const { panel, drawn, layout } = this;
    for (const [index, root] of panel.provider.roots.entries()) {
      this.rootButtons[index].classList.toggle('current', panel.path[0].id === root.id);
    }
    if (drawn.path !== panel.path) this.drawPath();
    // Keep the cursor in sight when it moves, the folder changes or the view does.
    const revealCursor = drawn.cursor !== panel.cursor || drawn.folder !== panel.folder || drawn.layout !== layout;
    drawn.path = panel.path;
    drawn.folder = panel.folder;
    drawn.cursor = panel.cursor;
    drawn.layout = layout;
    layout.draw(panel, revealCursor);
    this.drawStatus();
  }

  /** The folder's path, with a button for each folder in it. */
  drawPath() {
    const { panel } = this;
    const parts = panel.path.flatMap((folder, level) => {
      const button = document.createElement('button');
      button.textContent = folder.name;
      button.title = `Go to ${folder.name}`;
      button.addEventListener('click', () => {
        panel.go(panel.path.slice(0, level + 1), panel.path[level + 1]?.id);
        this.onActivate();
      });
      if (level === 0) return [button];
      const separator = document.createElement('span');
      separator.textContent = '/';
      return [separator, button];
    });
    this.pathBar.replaceChildren(...parts);
  }

  /** The line under the items: what's in the folder, what's selected, or a problem. */
  drawStatus() {
    const { panel } = this;
    const items = panel.items;
    const chosen = items.filter((item) => panel.selected.has(item.id));
    const folders = items.filter((item) => item.isFolder).length;
    let text;
    if (panel.error || panel.notice) text = panel.error || panel.notice;
    else if (panel.loading && !items.length) text = 'Loading…';
    else if (chosen.length) text = `${chosen.length.toLocaleString()} of ${count(items.length, 'item')} selected${totalSize(chosen)}`;
    else if (items.length) text = `${count(folders, 'folder')}, ${count(items.length - folders, 'file')}${totalSize(items)}`;
    else text = 'Nothing here';
    if (panel.loading && items.length) text += ' · refreshing…';
    this.status.textContent = text;
    this.status.title = text;
    this.status.classList.toggle('error', Boolean(panel.error));
  }
}

/** ", 1.2 GB": the items' total size, or "" when none of them has a size. @param {Item[]} items */
function totalSize(items) {
  const bytes = items.reduce((sum, item) => sum + (item.size ?? 0), 0);
  return bytes ? `, ${formatSize(bytes)}` : '';
}
