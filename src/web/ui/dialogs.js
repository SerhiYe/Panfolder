// Dialogs: a question with buttons, a question with a name to type, and a
// progress window. They use the browser's <dialog> element, which keeps the
// keyboard inside the dialog while it's open. Esc works like Cancel, and the
// arrow keys move between the buttons.

import { arrowKeys } from './arrow-keys.js';

/**
 * A dialog button.
 * @typedef {object} Button
 * @property {string} label
 * @property {any} value  What the dialog returns when this button is picked
 * @property {string} [tip]  Its tooltip
 */

/** The Cancel button most dialogs end with. @type {Button} */
export const CANCEL = { label: 'Cancel', value: null, tip: 'Close this window and do nothing (Esc)' };

/**
 * Shows a dialog and waits until the user picks a button.
 * @param {object} options
 * @param {string} options.title
 * @param {(string | Node)[]} options.content  Paragraphs of text, or elements
 * @param {Button[]} options.buttons  The first has the keyboard when it opens
 * @returns {Promise<any>}  The picked button's value; null for Esc
 */
export function ask({ title, content, buttons }) {
  return openDialog(title, content, buttons).closed;
}

/** Shows a message with an OK button. @param {string} title @param {(string | Node)[]} content */
export function tell(title, ...content) {
  return ask({ title, content, buttons: [{ label: 'OK', value: true }] });
}

/**
 * Asks for a name.
 * @param {object} options
 * @param {string} options.title
 * @param {string} options.label  What to type, like "New name for “Report.pdf”:"
 * @param {string} options.value  The name to start with
 * @param {string} options.ok  The label of the button that confirms
 * @param {string} options.okTip
 * @param {string} [options.hint]  A note under the field, such as how to write it
 * @param {boolean} [options.selectStem]  Select the name without its extension, as Windows does
 * @param {(name: string) => string} [options.warn]  A warning about a name, or '' for none
 * @param {(name: string) => void} [options.onInput]  Called at the start and whenever the name
 *   changes, even to nothing, for a dialog that shows the name's effect as it's typed
 * @returns {Promise<string | null>}  The name without spaces around it; null if cancelled
 */
export async function askName({ title, label, value, ok, okTip, hint = '', selectStem = false, warn = () => '', onInput = () => {} }) {
  const field = document.createElement('label');
  const input = document.createElement('input');
  input.type = 'text';
  input.spellcheck = false;
  input.value = value;
  field.append(label, input);
  const warning = paragraph('', 'warning');
  const parts = hint ? [field, paragraph(hint, 'hint'), warning] : [field, warning];
  const { buttons, closed } = openDialog(title, parts, [{ label: ok, value: true, tip: okTip }, CANCEL]);

  const check = () => {
    const name = input.value.trim();
    onInput(name);
    buttons[0].disabled = !name;
    warning.textContent = name ? warn(name) : '';
  };
  input.addEventListener('input', check);
  check();
  const dot = value.lastIndexOf('.');
  input.setSelectionRange(0, selectStem && dot > 0 ? dot : value.length);
  input.focus(); // while the name is empty, its button is off and Enter does nothing
  return (await closed) ? input.value.trim() : null;
}

/**
 * The numbers a progress window shows.
 * @typedef {object} Progress
 * @property {boolean} counting  Still looking for what to work on
 * @property {number} done
 * @property {number} total
 * @property {string} current  The name of the item being worked on
 * @property {boolean} stopped
 */

/**
 * Shows how far an operation got, with a Stop button. It appears only if the
 * operation takes more than a moment, so quick ones don't flash a window.
 * @param {string} title  Like "Copying"
 * @param {() => void} onStop
 */
export function showProgress(title, onStop) {
  const text = paragraph('');
  const bar = document.createElement('progress');
  const current = paragraph('', 'current');
  const { dialog, buttons } = openDialog(title, [text, bar, current], [{
    label: 'Stop',
    value: null,
    tip: 'Stop after the items being worked on now. What’s done stays done (Esc)',
  }], false);
  const [stop] = buttons;
  stop.type = 'button'; // so it doesn't close the window: that happens when the operation ends
  stop.addEventListener('click', onStop);
  dialog.addEventListener('cancel', (event) => {
    event.preventDefault(); // Esc stops too, and the window stays until the operation ends
    onStop();
  });
  // The keyboard goes to the window, not to Stop, so an Enter meant for something else can't stop it.
  dialog.tabIndex = -1;
  const timer = setTimeout(() => {
    dialog.showModal();
    dialog.focus();
  }, 300);

  let drawPending = false;
  return {
    /** Shows new numbers, once per screen update at most. @param {Progress} progress */
    update(progress) {
      if (drawPending) return;
      drawPending = true;
      requestAnimationFrame(() => {
        drawPending = false;
        const { counting, done, total, stopped } = progress;
        if (counting) text.textContent = `Looking through the folders: ${total.toLocaleString()} items so far`;
        else text.textContent = `${done.toLocaleString()} of ${total.toLocaleString()} items`;
        if (counting) bar.removeAttribute('value'); // a bar that moves to and fro: no total yet
        else bar.value = total ? done / total : 0;
        current.textContent = progress.current;
        stop.disabled = stopped;
        stop.textContent = stopped ? 'Stopping…' : 'Stop';
      });
    },
    close() {
      clearTimeout(timer);
      dialog.close();
      dialog.remove(); // in case it never showed
    },
  };
}

/** A paragraph of text. @param {string} text @param {string} [className] */
export function paragraph(text, className) {
  const p = document.createElement('p');
  p.textContent = text;
  if (className) p.className = className;
  return p;
}

/**
 * Makes a dialog. Its buttons close it, and it's removed from the page when it closes.
 * @param {string} title
 * @param {(string | Node)[]} content
 * @param {Button[]} buttonList
 * @param {boolean} [show]  Show it at once
 */
function openDialog(title, content, buttonList, show = true) {
  const dialog = document.createElement('dialog');
  const form = document.createElement('form');
  form.method = 'dialog'; // a button closes the dialog, and dialog.returnValue says which
  const heading = document.createElement('h2');
  heading.textContent = title;
  const footer = document.createElement('footer');
  const buttons = buttonList.map((button, index) => {
    const element = document.createElement('button');
    element.value = String(index);
    element.textContent = button.label;
    if (button.tip) element.title = button.tip;
    if (index === 0) element.classList.add('default');
    return element;
  });
  footer.append(...buttons);
  arrowKeys(footer);
  form.append(heading, ...content.map((part) => (typeof part === 'string' ? paragraph(part) : part)), footer);
  dialog.append(form);
  document.body.append(dialog);

  const closed = new Promise((resolve) => {
    dialog.addEventListener('close', () => {
      dialog.remove();
      const index = dialog.returnValue === '' ? -1 : Number(dialog.returnValue);
      resolve(buttonList[index]?.value ?? null);
    });
  });
  if (show) {
    dialog.showModal();
    buttons[0].focus();
  }
  return { dialog, buttons, closed };
}
