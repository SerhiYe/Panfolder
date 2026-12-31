// Makes new and changed items light up for a moment, so changes made elsewhere,
// or by an operation, are easy to notice. The look is in style.css (".changed").

/** @typedef {import('../model/panel.js').Panel} Panel */
/** @typedef {import('../providers/types.js').Item} Item */

/** How long an item takes to fade back to normal, in milliseconds. */
const FLASH = 1500;

/**
 * Called each time an item is drawn.
 * @param {HTMLElement} element  The item's row or tile
 * @param {Item} item
 * @param {Panel} panel
 */
export function flashIfChanged(element, item, panel) {
  const age = panel.changeAge(item);
  element.classList.toggle('changed', age < FLASH);
  if (age >= FLASH) return;
  element.style.setProperty('--flash-time', `${FLASH}ms`);
  // Drawing starts the fade over, so skip the part that already passed.
  element.style.animationDelay = `${-age}ms`;
}
