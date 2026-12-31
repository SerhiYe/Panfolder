// File operations: copy, move, trash, rename and new folder. A Job runs one
// operation's requests a few at a time, counts its progress, notes what failed
// and can be stopped. The checks below say up front why an operation can't be
// done. No screen code here: ui/file-actions.js asks the user and shows progress.

import { folderOf } from './panel.js';
import { quote } from './quote.js';

/** @typedef {import('../providers/types.js').Item} Item */
/** @typedef {import('../providers/types.js').Folder} Folder */
/** @typedef {import('../providers/types.js').Provider} Provider */

/** How many requests an operation sends at once. Drive slows the app down if it's too many. */
const AT_ONCE = 8;

/** One running operation. */
export class Job {
  /** @param {(job: Job) => void} onProgress  Called whenever the numbers below change */
  constructor(onProgress) {
    this.onProgress = onProgress;
    /** True while a copy looks through the folders to find everything in them. */
    this.counting = false;
    /** How many items the operation works on, and how many it finished (or failed). */
    this.total = 0;
    this.done = 0;
    /** The name of the item being worked on. */
    this.current = '';
    /** @type {{name: string, message: string}[]} */
    this.failures = [];
    this.stopped = false;
    this.limit = limiter(AT_ONCE);
  }

  /** Stops the operation. Requests already sent still finish. */
  stop() {
    this.stopped = true;
    this.onProgress(this);
  }

  /**
   * Does one step for an item, when there's room and unless the job was
   * stopped. A failure is noted, and the other steps go on.
   * @template T
   * @param {{name: string}} item
   * @param {() => Promise<T>} step
   * @returns {Promise<T | undefined>}  The step's result; undefined if it failed or didn't run
   */
  run(item, step) {
    return this.limit(async () => {
      if (this.stopped) return undefined;
      this.current = item.name;
      this.onProgress(this);
      try {
        return await step();
      } catch (error) {
        this.failures.push({ name: item.name, message: error.message });
        return undefined;
      } finally {
        this.done++;
        this.onProgress(this);
      }
    });
  }
}

/** @param {Provider} provider @param {Item[]} items @param {Job} job */
export async function trash(provider, items, job) {
  job.total = items.length;
  await Promise.all(items.map((item) => job.run(item, () => provider.trash(item))));
}

/**
 * Moves items to another folder. They keep their IDs.
 * @param {Provider} provider @param {Item[]} items @param {Folder} from @param {Folder} to @param {Job} job
 */
export async function move(provider, items, from, to, job) {
  job.total = items.length;
  await Promise.all(items.map((item) => job.run(item, () => provider.move(item, from, to))));
}

/** @param {Provider} provider @param {Item} item @param {string} name @param {Job} job */
export async function rename(provider, item, name, job) {
  job.total = 1;
  await job.run(item, () => provider.rename(item, name));
}

/**
 * @param {Provider} provider @param {Folder} parent @param {string} name @param {Job} job
 * @returns {Promise<Item | undefined>}  The new folder; undefined if it failed
 */
export async function createFolder(provider, parent, name, job) {
  job.total = 1;
  return job.run({ name }, () => provider.createFolder(parent, name));
}

/**
 * Copies items into a folder, folders with everything in them. Drive can only
 * copy files, so each folder is made anew and what's in it copied into it.
 * First it looks through the folders, so the progress can show a total.
 * @param {Provider} provider @param {Item[]} items @param {Folder} to @param {Job} job
 */
export async function copy(provider, items, to, job) {
  job.counting = true;
  const branches = await gather(provider, items, job);
  job.counting = false;
  if (!job.stopped) await copyBranches(provider, branches, to, job);
}

/** @typedef {{item: Item, children?: Branch[]}} Branch  An item to copy; for a folder, also what's in it */

/**
 * Finds everything in the folders to copy. A folder that can't be read counts
 * as failed, and isn't copied. Shortcuts are copied as they are, without what
 * they point to.
 * @param {Provider} provider @param {Item[]} items @param {Job} job
 * @returns {Promise<Branch[]>}
 */
async function gather(provider, items, job) {
  job.total += items.length;
  job.onProgress(job);
  const branches = await Promise.all(items.map(async (item) => {
    if (!item.isFolder || item.targetId) return { item };
    if (job.stopped) return null;
    try {
      const inside = await job.limit(() => provider.list(folderOf(item)));
      return { item, children: await gather(provider, inside, job) };
    } catch (error) {
      job.failures.push({ name: item.name, message: `Couldn’t look inside: ${error.message}` });
      return null;
    }
  }));
  return branches.filter((branch) => branch !== null);
}

/** @param {Provider} provider @param {Branch[]} branches @param {Folder} to @param {Job} job */
async function copyBranches(provider, branches, to, job) {
  await Promise.all(branches.map(async ({ item, children }) => {
    const made = await job.run(item, () => (children ? provider.createFolder(to, item.name) : provider.copy(item, to)));
    if (made && children) await copyBranches(provider, children, folderOf(made), job);
  }));
}

/**
 * A gate that lets at most `n` calls run at once; the others wait their turn.
 * @param {number} n
 */
function limiter(n) {
  let running = 0;
  /** @type {(() => void)[]} */
  const waiting = [];
  /** @template T @param {() => Promise<T>} call @returns {Promise<T>} */
  return async (call) => {
    if (running < n) running++;
    else await new Promise((resolve) => waiting.push(resolve)); // a finished call hands over its place
    try {
      return await call();
    } finally {
      const next = waiting.shift();
      if (next) next();
      else running--;
    }
  };
}

// Checks. Drive would refuse these too, but this way the user learns why
// before anything starts.

/** How each action ends a sentence like "It can't be copied". */
const DONE = { copy: 'copied', move: 'moved', rename: 'renamed', trash: 'moved to the trash' };

/**
 * Why an operation can't be done, in words for the user; '' when it can.
 * @param {'copy' | 'move' | 'rename' | 'trash'} action
 * @param {Item[]} items
 * @param {Folder[]} fromPath  The folder the items are in, and the folders above it
 * @param {Folder[]} [toPath]  For copy and move: where the items go
 */
export function whyNot(action, items, fromPath, toPath = []) {
  const from = fromPath[fromPath.length - 1];
  const to = toPath[toPath.length - 1];
  if (action === 'move' && from.virtual) {
    return `Items can’t be moved out of ${quote(from.name)}: it’s a list that Drive makes, not a folder. You can copy them.`;
  }
  // Drive never allows copying folders; the app makes them anew instead.
  const blocked = items.find((item) => item.can?.[action] === false && !(action === 'copy' && item.isFolder));
  if (blocked) return `${quote(blocked.name)} can’t be ${DONE[action]}: Drive says you don’t have permission.`;
  if (!to) return '';
  const noRoom = whyNotInto(to);
  if (noRoom) return noRoom;
  if (action === 'move' && from.id === to.id) return 'Both panels show the same folder, so there’s nothing to move.';
  for (const item of items) {
    if (toPath.some((folder) => folder.id === item.id)) return `${quote(item.name)} can’t go into itself.`;
    const otherDrive = (item.driveId ?? '') !== (to.driveId ?? '');
    if (action === 'move' && item.isFolder && !item.targetId && otherDrive) {
      return `${quote(item.name)} is a folder, and Drive can’t move folders between My Drive and a shared drive. You can copy it.`;
    }
  }
  return '';
}

/** Why nothing can go into a folder; '' when items can. @param {Folder} folder */
export function whyNotInto(folder) {
  if (folder.virtual) return `${quote(folder.name)} is a list that Drive makes, not a folder, so nothing can go into it.`;
  if (folder.can?.addChildren === false) return `Nothing can go into ${quote(folder.name)}: Drive says you don’t have permission.`;
  return '';
}

/**
 * Whether moving items between these folders may change who can see them. An
 * item gets its sharing from the folder it's in.
 * @param {Folder[]} fromPath @param {Folder[]} toPath
 */
export function mayChangeSharing(fromPath, toPath) {
  const shared = (path) => path.some((folder) => folder.shared || folder.driveId);
  return shared(fromPath) || shared(toPath);
}

/**
 * The items whose name another item in the folder already has. Drive allows
 * that, so nothing gets replaced; the user chooses whether to skip them.
 * @param {Item[]} items @param {Item[]} folderItems
 */
export function sameNames(items, folderItems) {
  const taken = new Set(folderItems.map((item) => item.name));
  return items.filter((item) => taken.has(item.name));
}
