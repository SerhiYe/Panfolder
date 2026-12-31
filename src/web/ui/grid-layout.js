// The grid view of a panel: a tile per item, with a thumbnail for pictures,
// documents and anything else Drive has one for, and a big icon otherwise.
// Only the lines of tiles in sight are drawn, as in the list.

import { UP } from '../model/panel.js';
import { details, sortHeader } from './columns.js';
import { flashIfChanged } from './flash.js';
import { icon, thumbnail } from './icons.js';

/** @typedef {import('../model/panel.js').Panel} Panel */
/** @typedef {import('../providers/types.js').Item} Item */
/** @typedef {import('../providers/types.js').Provider} Provider */
/** @typedef {import('./panel-view.js').Step} Step */
/** @typedef {import('./panel-view.js').LayoutHooks} LayoutHooks */

/** The thumbnail sizes to choose from: the width of a tile's picture, in CSS pixels. */
const SIZES = [64, 92, 124, 168, 228, 308, 416];
/** The size a grid starts with. */
const START_SIZE = SIZES.indexOf(124);

/** How long scrolling must pause before thumbnails load, in milliseconds. */
const SETTLE = 120;

export class GridLayout {
  /** @param {LayoutHooks} hooks */
  constructor({ redraw, sort }) {
    this.element = document.createElement('div');
    this.element.className = 'grid';
    this.setSize(START_SIZE);
    this.header = sortHeader('sort-bar', sort);
    const label = document.createElement('span');
    label.textContent = 'Sort by';
    this.header.element.prepend(label);
    this.scroller = document.createElement('div');
    this.scroller.className = 'scroller';
    this.scroller.innerHTML = '<div class="tiles"><div class="shown"></div></div>';
    this.element.append(this.header.element, this.scroller);
    /** The part with the tiles. Clicks on it pick items. */
    this.items = /** @type {HTMLElement} */ (this.scroller.querySelector('.tiles'));
    this.shown = /** @type {HTMLElement} */ (this.scroller.querySelector('.shown'));
    /** How many tiles fit side by side, as last drawn. */
    this.columns = 1;
    /** @type {Map<string, {item: Item, tile: HTMLElement}>} The tiles drawn last time, by what they show, to reuse them. */
    this.drawnTiles = new Map();
    /** @type {WeakMap<HTMLElement, number>} The size each tile's thumbnail was asked for at. */
    this.thumbnailSizes = new WeakMap();
    this.thumbnailTimer = 0;
    this.redraw = redraw;
    this.scroller.addEventListener('scroll', redraw);
    new ResizeObserver(redraw).observe(this.scroller);
  }

  /** Sets the size of the tiles and of what's in them, here and for style.css. @param {number} size  A place in SIZES */
  setSize(size) {
    this.size = Math.max(0, Math.min(size, SIZES.length - 1));
    const width = SIZES[this.size];
    this.picture = { width, height: Math.round(width * 0.8) };
    this.tile = { width: width + 12, height: this.picture.height + 50 }; // room for the edges and two lines of name
    this.bigIcon = Math.round(width * 0.45);
    for (const [name, value] of Object.entries({
      '--tile-width': this.tile.width, '--tile-height': this.tile.height,
      '--picture-width': this.picture.width, '--picture-height': this.picture.height, '--big-icon': this.bigIcon,
    })) this.element.style.setProperty(name, `${value}px`);
  }

  /**
   * Makes the tiles a step larger (1) or smaller (-1). The cursor's tile stays
   * where it is on the screen; if it's out of sight, the first tile in sight does.
   * @param {1 | -1} step
   * @param {Panel} panel
   */
  resize(step, panel) {
    const { scroller } = this;
    const place = (index) => this.top(index) - scroller.scrollTop;
    const cursorInSight = place(panel.cursor) > -this.tile.height && place(panel.cursor) < scroller.clientHeight;
    const anchor = cursorInSight ? panel.cursor : Math.floor(scroller.scrollTop / this.tile.height) * this.columns;
    const before = place(anchor);
    this.setSize(this.size + step);
    this.arrange(panel.rows.length);
    scroller.scrollTop = this.top(anchor) - before;
    if (cursorInSight) this.scrollToCursor(anchor);
    this.redraw();
  }

  /** Works out how many tiles fit side by side and how many lines they take, which it returns. @param {number} count */
  arrange(count) {
    this.columns = Math.max(1, Math.floor(this.scroller.clientWidth / this.tile.width));
    const lines = Math.ceil(count / this.columns);
    this.items.style.height = `${lines * this.tile.height}px`;
    return lines;
  }

  /** How far down a tile's line is, in CSS pixels. @param {number} index */
  top(index) {
    return Math.floor(index / this.columns) * this.tile.height;
  }

  /**
   * Draws the lines of tiles in sight.
   * @param {Panel} panel
   * @param {boolean} revealCursor  Scroll so the cursor is in sight
   */
  draw(panel, revealCursor) {
    this.header.update(panel);
    const { rows, cursor, selected, provider } = panel;
    const lines = this.arrange(rows.length);
    if (revealCursor) this.scrollToCursor(cursor);

    const firstLine = Math.floor(this.scroller.scrollTop / this.tile.height);
    const lastLine = Math.min(lines, firstLine + Math.ceil(this.scroller.clientHeight / this.tile.height) + 1);
    const first = firstLine * this.columns;
    this.shown.style.transform = `translateY(${firstLine * this.tile.height}px)`;
    this.shown.style.gridTemplateColumns = `repeat(${this.columns}, var(--tile-width))`;
    const before = this.drawnTiles;
    this.drawnTiles = new Map();
    this.shown.replaceChildren(...rows.slice(first, lastLine * this.columns).map((item, i) => {
      const key = looks(item);
      const tile = before.get(key)?.tile ?? makeTile(item, provider, this.bigIcon);
      this.drawnTiles.set(key, { item, tile });
      tile.classList.toggle('selected', selected.has(item.id));
      tile.classList.toggle('cursor', first + i === cursor);
      flashIfChanged(tile, item, panel);
      return tile;
    }));

    clearTimeout(this.thumbnailTimer);
    this.thumbnailTimer = setTimeout(() => this.addThumbnails(provider), SETTLE);
  }

  /** Asks for the thumbnails of the tiles in sight, unless they have one that's large enough. @param {Provider} provider */
  addThumbnails(provider) {
    const size = this.picture.width;
    for (const { item, tile } of this.drawnTiles.values()) {
      if (this.thumbnailSizes.get(tile) >= size) continue;
      this.thumbnailSizes.set(tile, size);
      const image = thumbnail(item, provider, size);
      if (!image) continue;
      const picture = tile.querySelector('.picture');
      const smaller = [...picture.querySelectorAll('.thumbnail')].at(-1);
      if (smaller) { // it shows until the larger one has loaded
        smaller.after(image);
        image.addEventListener('load', () => smaller.remove(), { once: true });
      } else {
        const badge = icon(item, provider, 16); // the item's type, in the thumbnail's corner
        badge.classList.add('badge');
        picture.append(image, badge);
      }
    }
  }

  /**
   * Where the cursor goes for an arrow key, PgUp or PgDn. Up and Down move a
   * whole line; Down from the line above a short last line goes to the last tile.
   * @param {Panel} panel
   * @param {Step} step
   */
  target(panel, step) {
    const { cursor } = panel;
    const last = panel.rows.length - 1;
    const columns = this.columns;
    const page = columns * Math.max(1, Math.floor(this.scroller.clientHeight / this.tile.height));
    const line = (index) => Math.floor(index / columns);
    const down = (distance) => {
      if (cursor + distance <= last) return cursor + distance;
      return line(cursor) < line(last) ? last : cursor;
    };
    switch (step) {
      case 'left': return cursor - 1;
      case 'right': return cursor + 1;
      case 'up': return cursor >= columns ? cursor - columns : cursor;
      case 'down': return down(columns);
      case 'pageUp': return cursor >= page ? cursor - page : cursor % columns;
      case 'pageDown': return down(page);
    }
  }

  /** The tile under the mouse, or undefined. @param {MouseEvent} event @param {Panel} panel */
  indexAt(event, panel) {
    const box = this.items.getBoundingClientRect();
    const line = Math.floor((event.clientY - box.top) / this.tile.height);
    const column = Math.floor((event.clientX - box.left) / this.tile.width);
    const index = line * this.columns + column;
    return line >= 0 && column < this.columns && index < panel.rows.length ? index : undefined;
  }

  /** @param {number} cursor */
  scrollToCursor(cursor) {
    const top = this.top(cursor);
    const room = this.scroller.clientHeight;
    if (top < this.scroller.scrollTop) this.scroller.scrollTop = top;
    else if (top + this.tile.height > this.scroller.scrollTop + room) this.scroller.scrollTop = top + this.tile.height - room;
  }
}

/**
 * What a tile shows, as text. A tile is drawn anew only when this changes, so
 * a refresh keeps the thumbnails in place (Drive's links to them change with
 * every listing, but the pictures don't). @param {Item} item
 */
const looks = (item) => [item.id, item.kind, item.thumbnail ? 'thumbnail' : '', details(item)].join('\n');

/** @param {Item} item @param {Provider} provider @param {number} iconSize */
function makeTile(item, provider, iconSize) {
  const tile = document.createElement('div');
  tile.className = 'tile';
  tile.classList.toggle('folder', item.isFolder);
  tile.classList.toggle('up', item === UP);
  tile.classList.toggle('shortcut', Boolean(item.targetId));
  tile.title = item === UP ? 'The folder above this one' : details(item);
  const picture = document.createElement('div');
  picture.className = 'picture';
  picture.append(icon(item, provider, iconSize));
  const name = document.createElement('div');
  name.className = 'name';
  name.textContent = item.name;
  tile.append(picture, name);
  return tile;
}
