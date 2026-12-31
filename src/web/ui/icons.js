// Icons and thumbnails for items. Drive's own icons follow Google's design and
// change when Google changes it; the sample files, and anything without an
// icon of its own, get simple built-in shapes drawn by CSS (style.css, "Icons").

/** @typedef {import('../providers/types.js').Item} Item */
/** @typedef {import('../providers/types.js').Provider} Provider */

/**
 * An icon for an item's type.
 * @param {Item} item
 * @param {Provider} provider
 * @param {number} size  In CSS pixels
 * @returns {HTMLElement}
 */
export function icon(item, provider, size) {
  const builtIn = document.createElement('span');
  builtIn.className = `icon kind-${item.kind}`;
  if (!item.icon || !provider.imageUrl) return builtIn;
  const image = document.createElement('img');
  image.className = 'icon';
  image.alt = '';
  image.src = provider.imageUrl(item, 'icon', devicePixels(size));
  image.addEventListener('error', () => image.replaceWith(builtIn), { once: true }); // offline, for example
  return image;
}

/**
 * A thumbnail of an item, or null if it has none. It stays hidden until it
 * has loaded (the "loaded" class), so a half-loaded or broken one never shows.
 * @param {Item} item
 * @param {Provider} provider
 * @param {number} size  The longer side, in CSS pixels
 */
export function thumbnail(item, provider, size) {
  if (!item.thumbnail || !provider.imageUrl) return null;
  const image = document.createElement('img');
  image.className = 'thumbnail';
  image.alt = '';
  image.addEventListener('load', () => image.classList.add('loaded'), { once: true });
  image.addEventListener('error', () => image.remove(), { once: true });
  image.src = provider.imageUrl(item, 'thumbnail', devicePixels(size));
  return image;
}

/** CSS pixels in screen pixels, for sharp images on scaled screens (150% and so on). */
const devicePixels = (size) => Math.ceil(size * window.devicePixelRatio);
