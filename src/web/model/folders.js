// What the app knows of each folder: its items, whether it's being listed, and
// why it couldn't be. All panels share it. A panel never lists a folder itself:
// it asks this store to, and shows what the store knows. So when a folder is
// listed anew, every panel showing it changes together. The store also learns
// what changed elsewhere, and which items a new listing changed.

/** @typedef {import('../providers/types.js').Item} Item */
/** @typedef {import('../providers/types.js').Folder} Folder */
/** @typedef {import('../providers/types.js').Provider} Provider */

/**
 * What's known of one folder.
 * @typedef {object} Known
 * @property {Item[]} [items]  Its items from the last listing; missing until the first one ends
 * @property {boolean} loading  A listing is under way
 * @property {string} error  Why the last listing failed, or ''
 * @property {number} listings  Counts listings, so only the newest one's answer is kept
 * @property {Set<string>} changed  The items the last change added or altered, by ID
 * @property {number} changedAt  When that was, as performance.now() tells it
 */

export class Folders {
  /**
   * @param {Provider} provider
   * @param {(error: Error) => void} [onError]  Called when a folder can't be listed
   */
  constructor(provider, onError) {
    this.provider = provider;
    this.onError = onError;
    /** @type {Map<string, Known>} By folder ID */
    this.known = new Map();
    /** @type {Set<(folderId: string) => void>} */
    this.listeners = new Set();
    /** Up to when changes elsewhere are known; see checkForChanges. */
    this.checkedUntil = undefined;
  }

  /** What's known of a folder. @param {string} id @returns {Known} */
  get(id) {
    let known = this.known.get(id);
    if (!known) {
      known = { loading: false, error: '', listings: 0, changed: new Set(), changedAt: 0 };
      this.known.set(id, known);
    }
    return known;
  }

  /**
   * Lists a folder for a panel that opens it. A listing already under way will
   * do, as when both panels open the same folder at the start.
   * @param {Folder} folder
   */
  async open(folder) {
    if (!this.get(folder.id).loading) await this.load(folder);
  }

  /**
   * Lists a folder anew, as after a change. The listeners hear when it starts
   * and when it ends. It never waits for a listing already under way, which may
   * have started before the change; if two overlap, the newer one's answer is kept.
   * @param {Folder} folder
   */
  async load(folder) {
    const known = this.get(folder.id);
    const listing = ++known.listings;
    known.loading = true;
    known.error = '';
    this.tell(folder.id);
    try {
      const items = await this.provider.list(folder);
      if (listing !== known.listings) return; // a newer listing is under way
      const changed = changedItems(known.items ?? items, items);
      if (changed.size) Object.assign(known, { changed, changedAt: performance.now() });
      known.items = items;
    } catch (error) {
      if (listing !== known.listings) return;
      known.error = error.message;
      this.onError?.(error);
    }
    known.loading = false;
    this.tell(folder.id);
  }

  /**
   * Asks the provider what changed elsewhere since the last time, and lists
   * anew those of the folders on screen that it touched. Other folders are
   * listed when a panel opens them anyway. The first call only marks the start.
   * @param {Folder[]} onScreen
   */
  async checkForChanges(onScreen) {
    const { now, changes } = await this.provider.changes(this.checkedUntil);
    this.checkedUntil = now;
    const items = new Set(changes.map((change) => change.id));
    const folderIds = new Set(changes.flatMap((change) => change.folderIds));
    // An item that left a folder doesn't name it, but the folder's last listing has the item.
    const touched = ({ id }) => folderIds.has(id) || this.get(id).items?.some((item) => items.has(item.id));
    const folders = new Map(onScreen.map((folder) => [folder.id, folder])); // both panels may show the same one
    await Promise.all([...folders.values()].filter(touched).map((folder) => this.load(folder)));
  }

  /**
   * Calls `listener(folderId)` whenever what's known of a folder changes.
   * @param {(folderId: string) => void} listener
   * @returns {() => void}  Stops it, as when a tab closes
   */
  listen(listener) {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  /** @param {string} id */
  tell(id) {
    for (const listener of this.listeners) listener(id);
  }
}

/** The IDs of the items that are new, or that show something else than before. @param {Item[]} before @param {Item[]} after */
function changedItems(before, after) {
  // Not every detail: Drive's thumbnail links, for one, differ in every listing.
  const looks = (item) => [item.name, item.type, item.size, item.modified, item.owner, item.shared].join('\n');
  const old = new Map(before.map((item) => [item.id, looks(item)]));
  return new Set(after.filter((item) => old.get(item.id) !== looks(item)).map((item) => item.id));
}
