// What F2, F5, F6, F7 and F8 do: check that the operation can be done, ask
// the user to confirm, run it with a progress window, and report what failed.
// Each returns what the panels need afterwards: undefined if nothing changed,
// else where the cursor goes. ui/commander.js then shows the panels anew.

import * as operations from '../model/operations.js';
import { UP } from '../model/panel.js';
import { isolate, quote } from '../model/quote.js';
import { CANCEL, ask, askName, paragraph, showProgress, tell } from './dialogs.js';
import { count } from './format.js';

/** @typedef {import('../model/panel.js').Panel} Panel */
/** @typedef {import('../providers/types.js').Item} Item */
/** @typedef {import('../providers/types.js').Folder} Folder */
/** @typedef {{cursorId?: string}} Changed */

/** How each operation is named in its windows. */
const WORDS = {
  copy: { title: 'Copy', doing: 'Copying', done: 'copied' },
  move: { title: 'Move', doing: 'Moving', done: 'moved' },
  trash: { title: 'Move to trash', doing: 'Moving to the trash', done: 'moved to the trash' },
  rename: { title: 'Rename', doing: 'Renaming', done: 'renamed' },
  newFolder: { title: 'New folder', doing: 'Making the folder', done: 'made' },
};

const SAME_NAME = 'Another item in this folder has this name. Drive allows that, but it can be confusing.';

/**
 * F5 and F6: copies or moves the chosen items into the other panel's folder.
 * @param {'copy' | 'move'} action @param {Panel} from @param {Panel} to
 * @returns {Promise<Changed | undefined>}
 */
export async function copyOrMove(action, from, to) {
  const items = from.chosen;
  const words = WORDS[action];
  if (!items.length) return undefined;
  const problem = operations.whyNot(action, items, from.path, to.path);
  if (problem) {
    await tell(words.title, problem);
    return undefined;
  }

  const clashes = operations.sameNames(items, to.items);
  const content = [`${words.title} ${what(items)} to ${pathText(to.path)}?`];
  if (items.length > 1) {
    content.push(nameList(items.map((item) => (clashes.includes(item) ? `${isolate(item.name)} (same name)` : item.name))));
  }
  if (action === 'move' && operations.mayChangeSharing(from.path, to.path)) {
    content.push(paragraph('One of these folders is shared. Items get their sharing from the folder ' +
      'they’re in, so moving them may change who can see them.', 'warning'));
  }
  let buttons = [{ label: words.title, value: 'all', tip: `${words.title} to ${pathText(to.path)}` }, CANCEL];
  if (clashes.length) {
    const them = clashes.length === 1 ? 'it' : 'them';
    const which = clashes.length === 1 ? `${quote(clashes[0].name)} has` : `${count(clashes.length, 'item')} have`;
    content.push(paragraph(`${which} the same name as an item already there. Drive allows that, so nothing ` +
      'gets replaced, but you’d have two items with the same name.', 'warning'));
    buttons = [
      { label: `Skip ${them}`, value: 'skip', tip: `${words.title} the others only` },
      { label: 'Keep both', value: 'all', tip: `${words.title} ${them} too, and have two items with the same name` },
      CANCEL,
    ];
  }
  const answer = await ask({ title: words.title, content, buttons });
  if (!answer) return undefined;
  const chosen = answer === 'skip' ? items.filter((item) => !clashes.includes(item)) : items;
  if (!chosen.length) return undefined;

  const job = await run(words, (job) => (action === 'copy'
    ? operations.copy(from.provider, chosen, to.folder, job)
    : operations.move(from.provider, chosen, from.folder, to.folder, job)));
  if (!job.failures.length && !job.stopped) from.selected.clear();
  return {};
}

/**
 * F8 and Delete: moves the chosen items to the trash.
 * @param {Panel} panel
 * @returns {Promise<Changed | undefined>}
 */
export async function trash(panel) {
  const items = panel.chosen;
  const words = WORDS.trash;
  if (!items.length) return undefined;
  const problem = operations.whyNot('trash', items, panel.path);
  if (problem) {
    await tell(words.title, problem);
    return undefined;
  }

  const content = [`Move ${what(items)} to the trash?`];
  if (items.length > 1) content.push(nameList(items.map((item) => item.name)));
  content.push(`You can restore ${items.length === 1 ? 'it' : 'them'} from the trash in Google Drive for 30 days.`);
  const answer = await ask({
    title: words.title,
    content,
    buttons: [{ label: 'Move to trash', value: true, tip: 'Move to Drive’s trash' }, CANCEL],
  });
  if (!answer) return undefined;
  await run(words, (job) => operations.trash(panel.provider, items, job));
  return {};
}

/**
 * F2: renames the item under the cursor.
 * @param {Panel} panel
 * @returns {Promise<Changed | undefined>}
 */
export async function rename(panel) {
  const item = panel.rows[panel.cursor];
  const words = WORDS.rename;
  if (!item || item === UP) return undefined;
  const problem = operations.whyNot('rename', [item], panel.path);
  if (problem) {
    await tell(words.title, problem);
    return undefined;
  }

  const others = new Set(panel.items.filter((other) => other !== item).map((other) => other.name));
  const name = await askName({
    title: words.title,
    label: `New name for ${quote(item.name)}:`,
    value: item.name,
    ok: 'Rename',
    okTip: 'Rename it (Enter). Its link stays the same.',
    selectStem: !item.isFolder,
    warn: (name) => (others.has(name) ? SAME_NAME : ''),
  });
  if (name === null || name === item.name) return undefined;
  await run(words, (job) => operations.rename(panel.provider, item, name, job));
  return {};
}

/**
 * F7: makes a new folder in the panel's folder, and puts the cursor on it.
 * @param {Panel} panel
 * @returns {Promise<Changed | undefined>}
 */
export async function newFolder(panel) {
  const words = WORDS.newFolder;
  const problem = operations.whyNotInto(panel.folder);
  if (problem) {
    await tell(words.title, problem);
    return undefined;
  }

  const names = new Set(panel.items.map((item) => item.name));
  const name = await askName({
    title: words.title,
    label: `Name of the new folder in ${quote(panel.folder.name)}:`,
    value: 'New folder',
    ok: 'Make folder',
    okTip: 'Make the folder (Enter)',
    warn: (name) => (names.has(name) ? SAME_NAME : ''),
  });
  if (name === null) return undefined;
  let made;
  await run(words, async (job) => {
    made = await operations.createFolder(panel.provider, panel.folder, name, job);
  });
  return { cursorId: made?.id };
}

/**
 * Runs an operation with a progress window, then says what failed, if anything.
 * @param {{title: string, doing: string, done: string}} words
 * @param {(job: operations.Job) => Promise<void>} operation
 * @returns {Promise<operations.Job>}
 */
async function run(words, operation) {
  const progress = showProgress(words.doing, () => job.stop());
  const job = new operations.Job((job) => progress.update(job));
  try {
    await operation(job);
  } catch (error) {
    job.failures.push({ name: '', message: error.message }); // a mistake in the app, not in Drive
  } finally {
    progress.close();
  }
  const { failures } = job;
  const content = [];
  if (job.stopped) content.push(`Stopped after ${job.done.toLocaleString()} of ${count(job.total, 'item')}.`);
  if (failures.length) {
    content.push(`${failures.length === 1 ? 'This' : count(failures.length, 'item')} couldn’t be ${words.done}:`,
      nameList(failures.map(({ name, message }) => (name ? `${isolate(name)}: ${message}` : message))));
  }
  if (content.length) await tell(words.title, ...content);
  return job;
}

/** “Report.pdf” for one item, "3 items" for more. @param {Item[]} items */
function what(items) {
  return items.length === 1 ? quote(items[0].name) : count(items.length, 'item');
}

/** "My Drive / Work / Reports". @param {Folder[]} path */
function pathText(path) {
  return path.map((folder) => isolate(folder.name)).join(' / ');
}

/** A list of the first few lines, and how many more there are. @param {string[]} lines */
function nameList(lines) {
  const list = document.createElement('ul');
  const shown = lines.slice(0, 10);
  for (const line of shown) list.append(Object.assign(document.createElement('li'), { textContent: line }));
  if (lines.length > shown.length) {
    list.append(Object.assign(document.createElement('li'), { textContent: `and ${(lines.length - shown.length).toLocaleString()} more` }));
  }
  return list;
}
