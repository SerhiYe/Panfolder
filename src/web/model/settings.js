// The values of the options in model/options.js: what the user chose, or else
// the defaults. In the app Go keeps them, and tells every window when one
// changes. In a plain browser, with the sample files, the browser keeps them.

import { call, inApp, on } from '../bridge.js';
import { options } from './options.js';

/**
 * @typedef {object} State
 * @property {Record<string, any>} values  Only the options that aren't at their defaults
 * @property {boolean} canUndo  Something changed since the app started
 */

const go = {
  load: () => call('settings'),
  change: (id, value) => call('changeSetting', { name: id, value }),
  undo: () => call('undoSettings'),
  /** Calls `update` when a setting changes in another window or another copy of the app. */
  follow: (update) => on('settings', update),
};

const browser = {
  atStart: '{}',
  load() {
    browser.atStart = localStorage.getItem('settings') ?? '{}';
    return browser.state();
  },
  /** @returns {State} */
  state() {
    const saved = localStorage.getItem('settings') ?? '{}';
    return { values: JSON.parse(saved), canUndo: saved !== browser.atStart };
  },
  change(id, value) {
    const { [id]: _, ...others } = browser.state().values;
    localStorage.setItem('settings', JSON.stringify(value === null ? others : { ...others, [id]: value }));
    return browser.state();
  },
  undo() {
    localStorage.setItem('settings', browser.atStart);
    return browser.state();
  },
  follow: (update) => addEventListener('storage', () => update(browser.state())), // another tab changed them
};

const keeper = inApp ? go : browser;
const defaults = Object.fromEntries(options.map((option) => [option.id, option.default]));

/** @type {State} */
let state = { values: {}, canUndo: false };
/** @type {Set<{element: Element, listener: () => void}>} */
const listeners = new Set();

/** @param {State} newState */
function update(newState) {
  state = newState;
  for (const entry of listeners) {
    if (entry.element.isConnected) entry.listener();
    else listeners.delete(entry);
  }
}

/** Gets the settings ready. Each page calls this once, before anything else here. */
export async function load() {
  update(await keeper.load());
  keeper.follow(update);
}

/** An option's value. @param {string} id */
export const get = (id) => state.values[id] ?? defaults[id];

/** @param {string} id */
export const isDefault = (id) => get(id) === defaults[id];

/** Whether undo() would change anything. */
export const canUndo = () => state.canUndo;

/** Changes an option, in all windows at once. @param {string} id @param {any} value */
export async function set(id, value) {
  update(await keeper.change(id, value === defaults[id] ? null : value));
}

/** Puts an option back to its default. @param {string} id */
export const reset = (id) => set(id, defaults[id]);

/** Puts all options back to what they were when the app started. */
export async function undo() {
  update(await keeper.undo());
}

/** Calls `listener` whenever settings change, for as long as `element` is on the page. */
export function onChange(element, listener) {
  listeners.add({ element, listener });
}

const openTab = window.open.bind(window); // in the app, window.open() leads to the default browser

/** Opens the settings window, or a tab in a plain browser. */
export function showWindow() {
  if (inApp) call('openSettings');
  else openTab('settings.html', 'settings');
}

/**
 * Where the app keeps its files (see DataFolder in api.go).
 * @typedef {{portable: boolean, dir: string, otherDir: string, otherHasFiles: boolean}} DataFolder
 */

/** @returns {Promise<DataFolder>} */
export const dataFolder = () => call('dataFolder');

/** Moves the app's files to the other data folder and restarts the app. */
export const switchDataFolder = () => call('switchDataFolder');
