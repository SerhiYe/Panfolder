// The controls that show and change an option, one for each kind in
// model/options.js. A control is an element and a function that shows a value.

import { inApp } from '../bridge.js';
import * as settings from '../model/settings.js';
import { CANCEL, ask } from './dialogs.js';
import { formatDate } from './format.js';

/** @typedef {import('../model/options.js').Option} Option */

/**
 * @typedef {object} Control
 * @property {HTMLElement} element
 * @property {(value: any) => void} show  Shows the option's value
 */

/**
 * `change` sets the option. `run` runs any other change, and shows its error if it fails.
 * @type {Record<string, (option: Option, change: (value: any) => void, run: (change: () => Promise<void>) => void) => Control>}
 */
export const controls = {
  /** A box to tick. */
  checkbox(option, change) {
    const box = input('checkbox', option);
    box.addEventListener('change', () => change(box.checked));
    const element = make('label', { className: 'name' }, box, option.label);
    return { element, show: (value) => { box.checked = value; } };
  },

  /** A few choices, all in sight, each with a line that explains it. */
  choice(option, change) {
    const buttons = option.choices.map((choice) => {
      const button = input('radio', option);
      button.name = option.id;
      button.addEventListener('change', () => change(choice.value));
      return button;
    });
    const element = make('div', { role: 'radiogroup', ariaLabel: option.label },
      ...option.choices.map((choice, index) => make('label', { className: 'choice' },
        buttons[index], choice.label, make('p', { className: 'tip', textContent: choice.tip }))));
    return {
      element,
      show: (value) => buttons.forEach((button, index) => { button.checked = option.choices[index].value === value; }),
    };
  },

  /** A list of date formats, each shown as the date and time now, and a field for the user's own. */
  dateFormat(option, change) {
    const now = new Date();
    const list = make('select', { ariaLabel: option.label },
      ...option.formats.map((format) => make('option', { value: format, textContent: formatDate(now, format) })),
      make('option', { value: '', textContent: 'Your own…' }));
    const field = make('input', { type: 'text', maxLength: 40, spellcheck: false, ariaLabel: 'Your own format' });
    const example = make('span', { className: 'example' });
    const own = make('div', { className: 'own' }, field, example, make('p', {
      className: 'tip',
      textContent: 'YYYY or YY is the year, MM or MMM the month, DD the day, HH the hours, MM after them the minutes, ' +
        'SS the seconds. AM makes it 12-hour time. One letter, such as D or H, leaves out the 0 in front.',
    }));

    list.addEventListener('change', () => {
      if (list.value) change(list.value);
      own.hidden = Boolean(list.value);
      if (!own.hidden) field.select();
    });
    let timer;
    field.addEventListener('input', () => {
      example.textContent = formatDate(now, field.value);
      clearTimeout(timer); // saved once the user stops typing for a moment
      timer = setTimeout(() => { if (field.value.trim()) change(field.value); }, 400);
    });
    return {
      element: make('div', { className: 'date-format' }, list, own),
      show(format) {
        if (format === field.value) return; // the user is typing it, or it's shown already
        field.value = format;
        example.textContent = formatDate(now, format);
        own.hidden = option.formats.includes(format);
        list.value = own.hidden ? format : '';
      },
    };
  },

  /** Where the app keeps its files, and a button that moves them. */
  dataFolder(option, change, run) {
    const place = make('p', { className: 'place', textContent: 'Your browser keeps the settings of the sample files.' });
    const button = make('button', { textContent: 'Switch to portable mode…', disabled: !inApp });
    button.addEventListener('click', () => run(async () => {
      const { portable, otherDir, otherHasFiles } = await settings.dataFolder();
      const agreed = await ask({
        title: portable ? 'Switch to normal mode?' : 'Switch to portable mode?',
        content: [
          `Panfolder moves your settings and the sign-in to ${otherDir}, and restarts.`,
          otherHasFiles ? 'That folder already holds settings from an earlier use. They will be replaced.' : '',
        ],
        buttons: [{ label: 'Switch and restart', value: true, tip: 'Move the files and restart Panfolder now' }, CANCEL],
      });
      if (agreed) await settings.switchDataFolder();
    }));
    if (inApp) {
      run(async () => {
        const { portable, dir } = await settings.dataFolder();
        place.textContent = `${portable ? 'Portable' : 'Normal'} mode: ${dir}`;
        button.textContent = portable ? 'Switch to normal mode…' : 'Switch to portable mode…';
      });
    }
    return { element: make('div', {}, place, button), show() {} };
  },
};

/** An input that's off where the option has no meaning. @param {string} type @param {Option} option */
function input(type, option) {
  return make('input', { type, disabled: option.appOnly && !inApp });
}

/**
 * Makes an element. Texts among the children are added as text, never as HTML.
 * @param {string} tag
 * @param {object} [properties]
 * @param {...(Node | string)} children
 */
export function make(tag, properties = {}, ...children) {
  const element = Object.assign(document.createElement(tag), properties);
  element.append(...children);
  return element;
}
