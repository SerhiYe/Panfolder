// What the panels need from a place files come from (a "provider"), such as
// Google Drive or the sample files. Only types: editors use them to check the
// code, and nothing runs here.

/**
 * One file or folder, as the panels show it.
 * @typedef {object} Item
 * @property {string} id
 * @property {string} name
 * @property {boolean} isFolder  True for folders and for shortcuts to folders
 * @property {Kind} kind  What sort of item it is, for its built-in icon
 * @property {string} type  What it is, in words: "Folder", "PDF", "Google Docs" and so on
 * @property {number | null} size  In bytes; null when it has none (folders, Google Docs)
 * @property {string} modified  Date and time in ISO 8601, like "2026-12-18T19:48:00.000Z"
 * @property {string} created
 * @property {string} owner  The owner's name, "me" for the user, "" when unknown
 * @property {boolean} shared
 * @property {string} [targetId]  For shortcuts: the ID of the item it points to
 * @property {string} [driveId]  For items in a shared drive: the drive's ID
 * @property {string} [url]  Where the item opens in the browser
 * @property {Permissions} [can]  What the user may do with it; anything left out is allowed
 * @property {string} [thumbnail]  The provider's link to a small picture of it, if it has one
 * @property {string} [icon]  The provider's link to an icon for its type, if it has one
 */

/**
 * Sorts of item that have a built-in icon ("up" is the ".." row).
 * @typedef {'folder' | 'drive' | 'up' | 'document' | 'spreadsheet' | 'presentation' | 'form' |
 *   'pdf' | 'image' | 'video' | 'audio' | 'archive' | 'text' | 'file'} Kind
 */

/**
 * What the user may do with an item. Drive says so for each item.
 * @typedef {object} Permissions
 * @property {boolean} [rename]
 * @property {boolean} [trash]
 * @property {boolean} [move]  Within the same drive
 * @property {boolean} [copy]  Files only: Drive can't copy folders, so the app makes them anew
 * @property {boolean} [addChildren]  Folders only: whether items can go into it
 */

/**
 * A folder a panel can show.
 * @typedef {object} Folder
 * @property {string} id
 * @property {string} name
 * @property {string} [driveId]  For folders in a shared drive
 * @property {string} [shortcutId]  For a folder opened through a shortcut: the shortcut's ID
 * @property {boolean} [shared]
 * @property {boolean} [virtual]  For lists Drive makes, such as Shared with me: they
 *   aren't real folders, so nothing can go into them or be moved out of them
 * @property {Permissions} [can]
 */

/**
 * What changed elsewhere, such as in the browser or on another PC.
 * @typedef {object} Changes
 * @property {unknown} now  Marks this moment, for the next call. Only the provider knows what's in it
 * @property {Change[]} changes
 */

/**
 * An item that was added, changed, moved or removed.
 * @typedef {object} Change
 * @property {string} id
 * @property {string[]} folderIds  The folders it may be in now. The one it left isn't told
 */

/**
 * A place files come from.
 * @typedef {object} Provider
 * @property {string} name  Shown at the top of the window, like "Google Drive"
 * @property {Folder[]} roots  Where a panel can start: My Drive, Shared with me and so on
 * @property {(folder: Folder) => Promise<Item[]>} list
 * @property {(item: Item) => Promise<void>} open  Opens a file in the browser
 * @property {(parent: Folder, name: string) => Promise<Item>} createFolder
 * @property {(item: Item, to: Folder) => Promise<Item>} copy  Copies a file (not a folder)
 * @property {(item: Item, name: string) => Promise<Item>} rename
 * @property {(item: Item, from: Folder, to: Folder) => Promise<void>} move  Keeps the item's ID
 * @property {(item: Item) => Promise<void>} trash  Moves an item to the trash
 * @property {(item: Item, which: 'thumbnail' | 'icon', pixels: number) => string} [imageUrl]  The
 *   address an <img> shows an item's thumbnail or icon at, about `pixels` screen pixels on its longer side
 * @property {(since?: unknown) => Promise<Changes>} [changes]  What changed since an earlier call's
 *   `now`; without it, nothing. Left out where nothing changes on its own, as in the sample files
 */

export {};
