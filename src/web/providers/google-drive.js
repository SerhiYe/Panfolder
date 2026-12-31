// Google Drive as a place files come from, plus the Google account functions
// the setup page needs. This file and the Go package google/ are the only code
// that knows about Google.

import { call } from '../bridge.js';

/** @typedef {import('./types.js').Item} Item */
/** @typedef {import('./types.js').Folder} Folder */

/** Google's page that makes a key for your own use ("Personal mode"). */
export const KEY_PAGE_URL = 'https://console.cloud.google.com/auth/overview/personal?clientType=desktop';
/** Google's page that turns on the Drive API for the key's project. */
export const DRIVE_API_URL = 'https://console.cloud.google.com/apis/library/drive.googleapis.com';

export const name = 'Google Drive';

/** @type {Folder[]} */
export const roots = [
  { id: 'root', name: 'My Drive' },
  { id: 'sharedWithMe', name: 'Shared with me', virtual: true },
  { id: 'drives', name: 'Shared drives', virtual: true },
];

/**
 * Lists a folder, or one of the roots.
 * @param {Folder} folder
 * @returns {Promise<Item[]>}
 */
export async function list(folder) {
  if (folder.id === 'drives') {
    const drives = await call('listSharedDrives');
    return drives.map(driveToItem);
  }
  const files = folder.id === 'sharedWithMe'
    ? await call('listSharedWithMe')
    : await call('list', { folderId: folder.id, driveId: folder.driveId ?? '' });
  return files.map(fileToItem);
}

/**
 * What changed on Drive since an earlier call, by any app or person.
 * @param {{token: string, myDriveId: string}} [since]  The `now` that call gave
 * @returns {Promise<import('./types.js').Changes>}
 */
export async function changes(since) {
  if (!since) return { now: await call('startOfChanges'), changes: [] };
  const answer = await call('changesSince', { token: since.token });
  return {
    now: { ...since, token: answer.token },
    changes: answer.changes.map((change) => ({
      id: change.fileId ?? change.driveId,
      folderIds: foldersOf(change, since.myDriveId),
    })),
  };
}

/** The IDs, as in `roots` and in listings, of the folders a changed item may be in. */
function foldersOf({ changeType, file }, myDriveId) {
  if (changeType === 'drive') return ['drives'];
  const folderIds = (file?.parents ?? []).map((id) => (id === myDriveId ? 'root' : id));
  // Drive doesn't say whether other people's files are in "Shared with me", so they may be.
  if (!file?.ownedByMe) folderIds.push('sharedWithMe');
  return folderIds;
}

/** Opens a file in the browser, in Drive's viewer or editor for it. @param {Item} item */
export async function open(item) {
  await call('openInBrowser', { url: item.url });
}

/** @param {Folder} parent @param {string} name @returns {Promise<Item>} */
export async function createFolder(parent, name) {
  return fileToItem(await call('createFolder', { name, parentId: parent.id }));
}

/** Copies a file on Google's servers. @param {Item} item @param {Folder} to @returns {Promise<Item>} */
export async function copy(item, to) {
  return fileToItem(await call('copy', { id: item.id, name: item.name, parentId: to.id }));
}

/** @param {Item} item @param {string} name @returns {Promise<Item>} */
export async function rename(item, name) {
  return fileToItem(await call('rename', { id: item.id, name }));
}

/** Moves an item; it keeps its ID. @param {Item} item @param {Folder} from @param {Folder} to */
export async function move(item, from, to) {
  await call('move', { id: item.id, fromId: from.id, toId: to.id });
}

/** @param {Item} item */
export async function trash(item) {
  await call('trash', { id: item.id });
}

/** The sizes Drive has its file-type icons in, in pixels. */
const ICON_SIZES = [16, 32, 64, 128, 256];
/** The sizes the app asks for thumbnails in. Only a few, so a small change of the grid's size needs no new ones. */
const THUMBNAIL_SIZES = [220, 400, 800];

/**
 * The address an <img> shows an item's thumbnail or icon at. Go fetches it
 * from Drive and checks that it's a plain picture (see image in api.go).
 * @param {Item} item
 * @param {'thumbnail' | 'icon'} which
 * @param {number} pixels  How large it should be
 */
export function imageUrl(item, which, pixels) {
  if (which === 'icon') {
    const size = ICON_SIZES.find((s) => s >= pixels) ?? 256;
    return `/image?link=${encodeURIComponent(item.icon.replace(/\/\d+\/type\//, `/${size}/type/`))}`; // "…/16/type/…"
  }
  // Drive gives a new thumbnail link with every listing, so Go keeps
  // thumbnails by file, version and size: a folder shown again gets them at once.
  const size = THUMBNAIL_SIZES.find((s) => s >= pixels) ?? 800;
  const link = item.thumbnail.replace(/=s\d+$/, `=s${size}`); // "…=s220"
  const key = `${item.id}:${item.modified}:${size}`;
  return `/image?link=${encodeURIComponent(link)}&key=${encodeURIComponent(key)}`;
}

const FOLDER = 'application/vnd.google-apps.folder';

/** Turns Drive's description of a file into an Item. */
function fileToItem(file) {
  const target = file.shortcutDetails; // only shortcuts have it
  return {
    id: file.id,
    name: file.name,
    isFolder: (target?.targetMimeType ?? file.mimeType) === FOLDER,
    kind: kindOf(target?.targetMimeType ?? file.mimeType),
    type: typeName(file.mimeType, file.name),
    size: file.size === undefined ? null : Number(file.size),
    modified: file.modifiedTime,
    created: file.createdTime,
    owner: ownerName(file.owners),
    shared: Boolean(file.shared),
    targetId: target?.targetId,
    driveId: file.driveId,
    url: target ? `https://drive.google.com/open?id=${target.targetId}` : file.webViewLink,
    can: {
      rename: file.capabilities?.canRename,
      trash: file.capabilities?.canTrash,
      move: file.capabilities?.canMoveItemWithinDrive,
      copy: file.capabilities?.canCopy,
      addChildren: file.capabilities?.canAddChildren,
    },
    thumbnail: file.thumbnailLink,
    icon: file.iconLink,
  };
}

/** Turns a shared drive into an Item, so it shows like a folder. */
function driveToItem(drive) {
  return {
    id: drive.id,
    name: drive.name,
    isFolder: true,
    kind: 'drive',
    type: 'Shared drive',
    size: null,
    modified: drive.createdTime,
    created: drive.createdTime,
    owner: '',
    shared: true,
    driveId: drive.id,
    // The drive itself can only be opened here; what's in it can be changed.
    can: { rename: false, trash: false, move: false, copy: false },
  };
}

/** Items in shared drives have no owners; the drive owns them. */
function ownerName(owners) {
  const owner = owners?.[0];
  if (!owner) return '';
  return owner.me ? 'me' : owner.displayName || owner.emailAddress || '';
}

/** Drive's own kinds of file, by the end of their type name. */
const GOOGLE_TYPES = {
  folder: 'Folder',
  shortcut: 'Shortcut',
  document: 'Google Docs',
  spreadsheet: 'Google Sheets',
  presentation: 'Google Slides',
  form: 'Google Forms',
  drawing: 'Google Drawings',
  site: 'Google Sites',
  map: 'Google My Maps',
  script: 'Apps Script',
  vid: 'Google Vids',
  jam: 'Jamboard',
};

/** Other common kinds whose name isn't clear from the file name. */
const OTHER_TYPES = {
  'application/pdf': 'PDF',
  'application/zip': 'ZIP archive',
  'text/plain': 'Text',
  'application/msword': 'Word',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': 'Word',
  'application/vnd.ms-excel': 'Excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': 'Excel',
  'application/vnd.ms-powerpoint': 'PowerPoint',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation': 'PowerPoint',
};

/** What a file is, in words: "Google Docs", "PDF", "JPG image", "MKV file" and so on. */
function typeName(mimeType, fileName) {
  const googlePrefix = 'application/vnd.google-apps.';
  if (mimeType.startsWith(googlePrefix)) return GOOGLE_TYPES[mimeType.slice(googlePrefix.length)] ?? 'Google file';
  if (OTHER_TYPES[mimeType]) return OTHER_TYPES[mimeType];
  const extension = (/\.(\w{1,8})$/.exec(fileName)?.[1] ?? '').toUpperCase();
  const kind = mimeType.split('/')[0];
  if (['image', 'video', 'audio'].includes(kind)) return extension ? `${extension} ${kind}` : capitalize(kind);
  return extension ? `${extension} file` : 'File';
}

const capitalize = (word) => word[0].toUpperCase() + word.slice(1);

/** Kinds of file by type name, for those whose first half (image/…, text/…) doesn't tell. */
const KINDS = {
  [FOLDER]: 'folder',
  'application/vnd.google-apps.document': 'document',
  'application/vnd.google-apps.spreadsheet': 'spreadsheet',
  'application/vnd.google-apps.presentation': 'presentation',
  'application/vnd.google-apps.form': 'form',
  'application/vnd.google-apps.drawing': 'image',
  'application/pdf': 'pdf',
  'application/msword': 'document',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': 'document',
  'application/vnd.oasis.opendocument.text': 'document',
  'application/rtf': 'document',
  'application/vnd.ms-excel': 'spreadsheet',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': 'spreadsheet',
  'application/vnd.oasis.opendocument.spreadsheet': 'spreadsheet',
  'text/csv': 'spreadsheet',
  'application/vnd.ms-powerpoint': 'presentation',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation': 'presentation',
  'application/vnd.oasis.opendocument.presentation': 'presentation',
  'application/zip': 'archive',
  'application/x-zip-compressed': 'archive',
  'application/x-7z-compressed': 'archive',
  'application/x-rar-compressed': 'archive',
  'application/vnd.rar': 'archive',
  'application/gzip': 'archive',
  'application/x-tar': 'archive',
};

/** @returns {import('./types.js').Kind} */
function kindOf(mimeType) {
  const kind = mimeType.split('/')[0];
  return KINDS[mimeType] ?? (['image', 'video', 'audio', 'text'].includes(kind) ? kind : 'file');
}

/**
 * The sign-in state, as Go reports it (see Status in api.go).
 * @typedef {object} Status
 * @property {boolean} hasKey
 * @property {string} keyNumber
 * @property {boolean} signedIn
 * @property {boolean} signingIn
 * @property {string} dataDir
 * @property {boolean} portable
 */

/** @returns {Promise<Status>} */
export const getStatus = () => call('status');
/** @param {string} fileText  The key file's contents. @returns {Promise<Status>} */
export const addKey = (fileText) => call('addKey', { fileText });
/** Waits until the user allows access in the browser. @returns {Promise<Status>} */
export const signIn = () => call('signIn');
/** @returns {Promise<Status>} */
export const cancelSignIn = () => call('cancelSignIn');
/** @returns {Promise<Status>} */
export const signOut = () => call('signOut');
