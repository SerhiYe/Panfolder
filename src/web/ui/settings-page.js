// The settings window: a search box, the categories, and one long page with all
// options, built from the list in model/options.js. Changes apply at once.

import { call, inApp } from '../bridge.js';
import { options } from '../model/options.js';
import * as settings from '../model/settings.js';
import { arrowKeys } from './arrow-keys.js';
import { controls, make } from './settings-controls.js';

/** @typedef {import('../model/options.js').Option} Option */

/** @param {HTMLElement} root */
export function showSettings(root) {
  root.innerHTML = `
    <main class="settings">
      <header>
        <input type="search" placeholder="Search settings" spellcheck="false"
          title="Shows only the settings that have these words in them (Ctrl+F)">
        <button class="undo" title="Puts all settings back to what they were when Panfolder started">Undo changes</button>
      </header>
      <nav></nav>
      <div class="options">
        <p class="error" hidden></p>
        <p class="nothing" hidden>No setting has these words in it.</p>
      </div>
    </main>`;
  const $ = (selector) => root.querySelector(selector);
  const search = /** @type {HTMLInputElement} */ ($('input[type=search]'));

  /** Runs a change to the settings, and shows its error if it fails, as when the disk is full. */
  async function run(change) {
    $('.error').hidden = true;
    try {
      await change();
    } catch (error) {
      $('.error').textContent = error.message;
      $('.error').hidden = false;
      $('.error').scrollIntoView();
    }
  }

  const rows = options.map((option) => makeRow(option, run));
  const sections = Map.groupBy(rows, (row) => row.option.category);
  for (const [category, itsRows] of sections) {
    const section = make('section', {}, make('h2', { textContent: category }), ...itsRows.map((row) => row.element));
    const button = make('button', { textContent: category, title: `Go to the ${category} settings` });
    button.addEventListener('click', () => {
      section.scrollIntoView();
      section.querySelector('input:enabled, select:enabled, button:enabled:not(.reset)')?.focus();
    });
    $('nav').append(button);
    $('.options').append(section);
  }
  arrowKeys($('nav'));

  /** Shows only the options that have every searched word in their texts. */
  function filter() {
    const words = search.value.toLowerCase().split(/\s+/);
    for (const { option, element } of rows) {
      const text = `${option.category} ${element.textContent}`.toLowerCase();
      element.hidden = !words.every((word) => text.includes(word));
    }
    [...sections.values()].forEach((itsRows, index) => {
      const empty = itsRows.every((row) => row.element.hidden);
      $('.options').querySelectorAll('section')[index].hidden = empty;
      $('nav').children[index].disabled = empty;
    });
    $('.nothing').hidden = rows.some((row) => !row.element.hidden);
  }
  search.addEventListener('input', filter);

  function update() {
    for (const row of rows) row.update();
    $('.undo').disabled = !settings.canUndo();
  }
  $('.undo').addEventListener('click', () => run(settings.undo));
  settings.onChange($('.settings'), update);
  update();

  root.onkeydown = (event) => {
    if (event.target.closest?.('dialog')) return; // it has keys of its own
    if (event.ctrlKey && event.code === 'KeyF') {
      event.preventDefault();
      search.select();
    } else if (event.key === 'Escape' && !(event.target === search && search.value)) { // in the search, Esc clears it first
      if (inApp) call('closeSettings');
      else window.close();
    }
  };
  search.focus();
}

/**
 * An option on the page: its name, what it does, its control, and a button that
 * puts it back to its default.
 * @param {Option} option
 * @param {(change: () => Promise<void>) => void} run
 */
function makeRow(option, run) {
  const { element: control, show } = controls[option.kind](option, (value) => run(() => settings.set(option.id, value)), run);
  const reset = make('button', { className: 'reset', textContent: '↺', title: 'Put this setting back to its default' });
  reset.addEventListener('click', () => run(() => settings.reset(option.id)));
  const tip = make('p', { className: 'tip', textContent: option.tip });
  const element = option.kind === 'checkbox' // its control has the name beside the box
    ? make('div', { className: 'option' }, control, reset, tip)
    : make('div', { className: 'option' }, make('span', { className: 'name', textContent: option.label }), reset, tip, control);
  return {
    option,
    element,
    update() {
      show(settings.get(option.id));
      reset.style.visibility = settings.isDefault(option.id) ? 'hidden' : 'visible';
    },
  };
}
