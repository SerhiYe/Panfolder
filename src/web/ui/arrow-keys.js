// Arrow keys that move the keyboard between the buttons of a group: a
// dialog's buttons, the root buttons above a panel, the settings' categories,
// and later menus and tabs. Every such group uses this, so they all behave the
// same.

/**
 * Lets the arrow keys move the keyboard between the elements of a group.
 * Left and Up go to the previous one, Right and Down to the next, and the
 * ends wrap around. Disabled elements are skipped. Keys pressed elsewhere,
 * such as in a text field of the same dialog, are left alone.
 * @param {HTMLElement} group  The element that holds them
 * @param {string} [selector]  Which elements in it take part
 */
export function arrowKeys(group, selector = 'button') {
  group.addEventListener('keydown', (event) => {
    const step = { ArrowLeft: -1, ArrowUp: -1, ArrowRight: 1, ArrowDown: 1 }[event.key];
    if (!step || event.ctrlKey || event.altKey || event.shiftKey) return;
    const items = [...group.querySelectorAll(selector)].filter((item) => !item.disabled);
    const index = items.indexOf(/** @type {HTMLElement} */ (document.activeElement));
    if (index < 0) return;
    event.preventDefault();
    items[(index + step + items.length) % items.length].focus();
  });
}
