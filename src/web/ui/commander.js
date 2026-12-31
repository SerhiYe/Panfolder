// The two file panels side by side, the bar above them, and what each
// keyboard shortcut does (the keys themselves are in ui/keyboard.js).

import { Folders } from '../model/folders.js';
import { matcher } from '../model/mask.js';
import { Panel, UP, folderOf } from '../model/panel.js';
import * as settings from '../model/settings.js';
import { askName } from './dialogs.js';
import * as fileActions from './file-actions.js';
import { dateWidth } from './format.js';
import { shortcutOf, shortcuts } from './keyboard.js';
import { PanelView } from './panel-view.js';

/** @typedef {import('../providers/types.js').Provider} Provider */

/** How often to ask what changed elsewhere, in milliseconds. */
const CHECK_EVERY = 4000;

/**
 * Shows the two panels.
 * @param {HTMLElement} root
 * @param {Provider} provider
 * @param {object} options
 * @param {{label: string, tip: string, action: () => void}} options.leave
 *   The button that leaves the panels: Sign out, or back to the setup page from the sample files
 * @param {string} [options.note]  Said after the provider's name at the top
 * @param {(error: Error) => void} [options.onError]  Called when a folder can't be
 *   listed, or when asking what changed fails
 */
export function showCommander(root, provider, { leave, note = '', onError }) {
  root.innerHTML = `
    <div class="commander" tabindex="-1">
      <header class="app-bar">
        <span class="source"></span>
        <button class="open-settings" title="Opens the settings in a window of their own (Ctrl+,)">Settings</button>
        <button class="leave"></button>
      </header>
      <div class="panels">
        <section class="panel"></section>
        <section class="panel"></section>
      </div>
    </div>`;
  const $ = (selector) => root.querySelector(selector);
  $('.source').textContent = note ? `${provider.name}: ${note}` : provider.name;
  $('.leave').textContent = leave.label;
  $('.leave').title = leave.tip;
  $('.leave').addEventListener('click', leave.action);
  $('.open-settings').addEventListener('click', settings.showWindow);

  // One store of what's known of each folder, for both panels, so they always agree.
  const folders = new Folders(provider, onError);
  const views = [...root.querySelectorAll('.panel')].map((element, index) =>
    new PanelView(/** @type {HTMLElement} */ (element), new Panel(folders), { onActivate: () => activate(index) }));
  let active = 0;

  /** Shows the panels the way the settings say. */
  function applySettings() {
    $('.commander').style.setProperty('--date-width', dateWidth());
    for (const view of views) view.drawSoon();
  }
  settings.onChange($('.commander'), applySettings);
  applySettings();

  /** Makes a panel the active one and gives the keyboard back to the panels. */
  function activate(index) {
    active = index;
    views.forEach((view, i) => view.setActive(i === index));
    $('.commander').focus();
  }

  const panel = () => views[active].panel;
  const otherPanel = () => views[1 - active].panel;

  /**
   * Ctrl+R, and after an operation: lists both panels' folders anew. A folder
   * both panels show is listed once, and both panels change with it.
   * @param {string} [cursorId]  The item to put the active panel's cursor on, such as a new folder
   */
  function refreshBoth(cursorId) {
    panel().refresh(cursorId);
    if (otherPanel().folder.id !== panel().folder.id) otherPanel().refresh();
  }

  /**
   * Shows changes made elsewhere, such as in the browser or on another PC, for
   * as long as the panels are on the page. While the window is minimized it
   * doesn't ask, and catches up afterwards. If asking fails, as when the PC is
   * offline, the next try gets those changes too.
   */
  async function watchForChanges() {
    const commander = $('.commander');
    while (commander.isConnected) {
      if (!document.hidden) {
        await folders.checkForChanges(views.map((view) => view.panel.folder)).catch((error) => onError?.(error));
      }
      await new Promise((resolve) => setTimeout(resolve, CHECK_EVERY));
    }
  }

  let busy = false;
  /**
   * Runs a file operation from ui/file-actions.js, one at a time. Afterwards
   * both panels show their folders anew.
   * @param {() => Promise<{cursorId?: string} | undefined>} operation
   */
  async function operate(operation) {
    if (busy) return;
    busy = true;
    try {
      const changed = await operation();
      if (changed) refreshBoth(changed.cursorId);
    } finally {
      busy = false;
      activate(active); // the keyboard goes back to the panels
    }
  }

  /** The masks last used to select by mask, shown again next time. */
  let lastMasks = '*';

  /**
   * Num+ and Num-: asks for masks, like "*.jpg", and selects or unselects what
   * matches. The selection changes as the user types; Cancel puts it back.
   * @param {boolean} select
   */
  async function selectByMask(select) {
    const current = panel();
    const before = [...current.selected];
    await operate(async () => {
      const masks = await askName({
        title: select ? 'Select by mask' : 'Unselect by mask',
        label: `${select ? 'Select' : 'Unselect'} the items whose names match:`,
        hint: '* stands for any text, ? for any one character. Separate several masks with ";", ' +
          'like *.jpg;*.png. Letter case doesn’t matter. The selection changes as you type, ' +
          'and Cancel puts it back.',
        value: lastMasks,
        ok: 'OK',
        okTip: 'Keep this selection (Enter)',
        onInput: (masks) => {
          current.setSelection(before);
          if (masks) current.selectMatching(matcher(masks), select);
        },
        warn: (masks) => {
          const matches = matcher(masks);
          return current.items.some((item) => matches(item.name)) ? '' : 'Nothing here matches.';
        },
      });
      if (masks === null) current.setSelection(before);
      else lastMasks = masks;
      return undefined; // no file changed, so no refresh
    });
  }

  /** Moves the cursor the way the view shown works it out, such as a whole line up in a grid. @param {import('./panel-view.js').Step} step */
  const moveTo = (step) => panel().moveCursor(views[active].target(step));
  /** Shift+arrow keys. @param {import('./panel-view.js').Step} step */
  const selectToward = (step) => panel().selectToward(views[active].target(step));

  /** Shows the folder under the cursor (or else the current one) in the left or right panel. */
  function showInPanel(index) {
    const from = panel();
    const item = from.rows[from.cursor];
    let path = from.path;
    if (item === UP) path = path.slice(0, -1);
    else if (item?.isFolder) path = [...path, folderOf(item)];
    views[index].panel.go(path);
  }

  /** What each action in the keyboard table does. */
  const actions = {
    cursorUp: () => moveTo('up'),
    cursorDown: () => moveTo('down'),
    cursorLeft: () => moveTo('left'),
    cursorRight: () => moveTo('right'),
    cursorFirst: () => panel().moveCursor(0),
    cursorLast: () => panel().moveCursor(panel().rows.length - 1),
    pageUp: () => moveTo('pageUp'),
    pageDown: () => moveTo('pageDown'),
    toggleSelectionAndMoveNext: () => {
      panel().toggle();
      panel().moveCursor(panel().cursor + 1);
    },
    selectUp: () => selectToward('up'),
    selectDown: () => selectToward('down'),
    selectLeft: () => selectToward('left'),
    selectRight: () => selectToward('right'),
    selectAll: () => panel().selectAll(),
    invertSelection: () => panel().invertSelection(),
    selectByMask: () => selectByMask(true),
    unselectByMask: () => selectByMask(false),
    showList: () => views[active].setView('list'),
    showGrid: () => views[active].setView('grid'),
    largerThumbnails: (view = views[active]) => view.resizeThumbnails(1),
    smallerThumbnails: (view = views[active]) => view.resizeThumbnails(-1),
    open: () => panel().openCursor(),
    parentFolder: () => panel().up(),
    rootFolder: () => panel().go([panel().path[0]]),
    refresh: () => refreshBoth(),
    switchPanel: () => activate(1 - active),
    swapPanels: () => {
      const [left, right] = views.map((view) => view.panel.path);
      views[0].panel.go(right);
      views[1].panel.go(left);
    },
    openInLeftPanel: () => showInPanel(0),
    openInRightPanel: () => showInPanel(1),
    chooseLeftRoot: () => views[0].focusRoots(),
    chooseRightRoot: () => views[1].focusRoots(),
    openSettings: settings.showWindow,
    rename: () => operate(() => fileActions.rename(panel())),
    copy: () => operate(() => fileActions.copyOrMove('copy', panel(), otherPanel())),
    move: () => operate(() => fileActions.copyOrMove('move', panel(), otherPanel())),
    newFolder: () => operate(() => fileActions.newFolder(panel())),
    trash: () => operate(() => fileActions.trash(panel())),
  };

  root.onkeydown = (event) => {
    if (event.target.closest?.('.roots, dialog')) return; // they have keys of their own
    const action = shortcuts[shortcutOf(event)];
    if (!action) return;
    event.preventDefault();
    actions[action]();
  };

  // Wheel shortcuts work on the panel under the mouse, as scrolling does.
  $('.panels').addEventListener('wheel', (event) => {
    const action = shortcuts[shortcutOf(event)];
    if (!action) return;
    event.preventDefault(); // otherwise, with Ctrl held, the window would zoom too
    actions[action](views.find((view) => view.element.contains(event.target)));
  }, { passive: false });

  activate(0);
  for (const view of views) view.panel.go([provider.roots[0]]);
  if (provider.changes) watchForChanges();
}
