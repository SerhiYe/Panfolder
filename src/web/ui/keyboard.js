// Every keyboard and mouse wheel shortcut of the main window, in one table.
// Most are the usual keys of two-panel file managers. The actions are in
// ui/commander.js.

/**
 * Shortcut → action. A shortcut is written "Ctrl+Alt+Shift+Key". Key is the
 * browser's name for it (event.key), such as "ArrowUp", "F2" or "R"; for Space,
 * the comma and the number pad's + - * it's the key's place (event.code), such as
 * "NumpadMultiply". The digits above the letters are "0" to "9", with Shift too.
 * The mouse wheel is "WheelUp" and "WheelDown".
 */
export const shortcuts = {
  ArrowUp: 'cursorUp',
  ArrowDown: 'cursorDown',
  ArrowLeft: 'cursorLeft', // in the grid; the list ignores it
  ArrowRight: 'cursorRight',
  Home: 'cursorFirst',
  End: 'cursorLast',
  PageUp: 'pageUp',
  PageDown: 'pageDown',
  Space: 'toggleSelectionAndMoveNext',
  Insert: 'toggleSelectionAndMoveNext',
  'Shift+ArrowUp': 'selectUp',
  'Shift+ArrowDown': 'selectDown',
  'Shift+ArrowLeft': 'selectLeft',
  'Shift+ArrowRight': 'selectRight',
  'Ctrl+A': 'selectAll',
  NumpadAdd: 'selectByMask',
  NumpadSubtract: 'unselectByMask',
  NumpadMultiply: 'invertSelection',
  'Ctrl+Shift+1': 'showList',
  'Ctrl+Shift+2': 'showGrid',
  'Ctrl+F2': 'showList', // these two are usual in two-panel file managers
  'Ctrl+Shift+F1': 'showGrid',
  'Ctrl+Shift+WheelUp': 'largerThumbnails', // Ctrl+wheel zooms the whole window: the web view does that itself
  'Ctrl+Shift+WheelDown': 'smallerThumbnails',
  Enter: 'open',
  Backspace: 'parentFolder',
  'Ctrl+\\': 'rootFolder',
  'Ctrl+R': 'refresh',
  Tab: 'switchPanel',
  'Shift+Tab': 'switchPanel',
  'Ctrl+U': 'swapPanels',
  'Ctrl+ArrowLeft': 'openInLeftPanel',
  'Ctrl+ArrowRight': 'openInRightPanel',
  'Alt+F1': 'chooseLeftRoot',
  'Alt+F2': 'chooseRightRoot',
  'Ctrl+Comma': 'openSettings',
  F2: 'rename',
  F5: 'copy',
  F6: 'move',
  F7: 'newFolder',
  F8: 'trash',
  Delete: 'trash',
};

/** Keys named by their place, so they work the same with Num Lock on or off, and in every keyboard layout. */
const byPlace = ['Space', 'Comma', 'NumpadAdd', 'NumpadSubtract', 'NumpadMultiply'];

/**
 * The shortcut a key press or a turn of the mouse wheel makes, like "Ctrl+R".
 * @param {KeyboardEvent | WheelEvent} event
 */
export function shortcutOf(event) {
  const key = event instanceof WheelEvent ? wheelName(event) : keyName(event);
  return (event.ctrlKey ? 'Ctrl+' : '') + (event.altKey ? 'Alt+' : '') + (event.shiftKey ? 'Shift+' : '') + key;
}

/** @param {KeyboardEvent} event */
function keyName({ key, code }) {
  if (byPlace.includes(code)) return code;
  if (/^Digit\d$/.test(code)) return code.slice(-1); // with Shift, event.key would be "!" or "@"
  return key.length === 1 ? key.toUpperCase() : key;
}

/** With Shift held, the browser reports the wheel as turning sideways. @param {WheelEvent} event */
const wheelName = ({ deltaX, deltaY }) => ((deltaY || deltaX) < 0 ? 'WheelUp' : 'WheelDown');
