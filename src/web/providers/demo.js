// Sample files: a pretend Google Drive that lives only in this page, so people
// can look around and try things before connecting anything. Nothing here
// reaches Go or Google. The files are made up the same way on each start, and
// changes last until the app closes.

import { inApp } from '../bridge.js';
import { quote } from '../model/quote.js';

/** @typedef {import('./types.js').Item} Item */
/** @typedef {import('./types.js').Folder} Folder */

export const name = 'Sample files';

/** @type {Folder[]} */
export const roots = [
  { id: 'root', name: 'My Drive' },
  { id: 'sharedWithMe', name: 'Shared with me', virtual: true },
  { id: 'drives', name: 'Shared drives', virtual: true },
];

/**
 * Lists a sample folder.
 * @param {Folder} folder
 * @returns {Promise<Item[]>}
 */
export async function list(folder) {
  await pause();
  return contents(folder.id).map((item) => ({ ...item })); // copies, so only the functions here change the samples
}

/** @param {Item} item */
export async function open(item) {
  throw new Error(`${quote(item.name)} is a pretend file, so it can’t open. ` +
    'With your Drive, Enter opens a file in your browser.');
}

/** @param {Folder} parent @param {string} name @returns {Promise<Item>} */
export async function createFolder(parent, name) {
  await pause();
  const now = new Date().toISOString();
  /** @type {Item} */
  const folder = {
    id: `new-${++newItems}`, name, type: 'Folder', kind: 'folder', isFolder: true, size: null,
    created: now, modified: now, owner: 'me', shared: false, driveId: parent.driveId,
  };
  contents(parent.id).push(folder);
  folders.set(folder.id, []);
  return { ...folder };
}

/** @param {Item} item @param {Folder} to @returns {Promise<Item>} */
export async function copy(item, to) {
  await pause();
  const now = new Date().toISOString();
  const copied = {
    ...item, id: `new-${++newItems}`, created: now, modified: now,
    owner: 'me', shared: false, can: undefined, driveId: to.driveId,
  };
  contents(to.id).push(copied);
  return { ...copied };
}

/** @param {Item} item @param {string} name @returns {Promise<Item>} */
export async function rename(item, name) {
  await pause();
  const [list, index] = find(item);
  list[index].name = name;
  return { ...list[index] };
}

/** @param {Item} item @param {Folder} from @param {Folder} to */
export async function move(item, from, to) {
  await pause();
  const [list, index] = find(item);
  const [moved] = list.splice(index, 1);
  contents(to.id).push(moved);
}

/** @param {Item} item */
export async function trash(item) {
  await pause();
  const [list, index] = find(item);
  list.splice(index, 1);
}

/** Where a sample picture's thumbnail is. @param {Item} item */
export const imageUrl = (item) => item.thumbnail;

/** A short wait, so working with the samples feels like working with a real Drive. */
const pause = () => new Promise((resolve) => setTimeout(resolve, 15));

/** @type {Map<string, Item[]>} Each sample folder's items, by folder ID. */
let folders;
/** Counts the items made since the start, for their IDs. */
let newItems = 0;

/** A sample folder's items. @param {string} id */
function contents(id) {
  const items = samples().get(id);
  if (!items) throw new Error('This sample folder doesn’t exist.');
  return items;
}

/** Where a sample item is: its folder's list, and its place in it. @param {Item} item */
function find(item) {
  for (const list of samples().values()) {
    const index = list.findIndex((sample) => sample.id === item.id);
    if (index >= 0) return /** @type {[Item[], number]} */ ([list, index]);
  }
  throw new Error(`${quote(item.name)} isn’t there any more.`);
}

function samples() {
  folders ??= makeSamples();
  return folders;
}

/** Builds the sample Drive. */
function makeSamples() {
  const random = randomNumbers(2026);
  folders = new Map(roots.map((root) => [root.id, []]));
  let lastId = 0;

  /** Adds an item to a folder and returns it. */
  function add(parentId, name, type, {
    size = null, owner = 'me', shared = false, driveId, targetId, thumbnail,
    isFolder = type === 'Folder' || type === 'Shared drive',
    kind = type === 'Shared drive' ? 'drive' : isFolder ? 'folder' : 'file',
  } = {}) {
    const created = randomTime(random);
    const othersOwnIt = owner !== 'me' && owner !== '';
    const id = `sample-${++lastId}`;
    /** @type {Item} */
    const item = {
      id,
      name,
      type,
      kind,
      isFolder,
      size,
      created,
      modified: randomTime(random, created),
      owner,
      shared,
      driveId: type === 'Shared drive' ? id : driveId, // a shared drive is in itself
      targetId,
      // Like files shared for viewing only, and like the shared drives themselves
      can: type === 'Shared drive' ? { rename: false, trash: false, move: false, copy: false }
        : othersOwnIt ? { rename: false, trash: false, move: false, addChildren: false } : undefined,
      thumbnail,
    };
    folders.get(parentId).push(item);
    if (isFolder && !targetId) folders.set(item.id, []);
    return item;
  }
  const folder = (parentId, name, options) => add(parentId, name, 'Folder', options).id;
  /** Adds a file of a common kind, with a size that suits it. */
  function file(parentId, name, options = {}) {
    const [type, smallest, largest, kind] = fileKinds[extension(name)] ?? fileKinds.txt;
    const size = type.startsWith('Google') ? null : Math.round(smallest + random() * (largest - smallest));
    return add(parentId, name.replace(/\.gdoc$|\.gsheet$|\.gslides$/, ''), type, { size, kind, ...options });
  }
  /**
   * Adds pictures. Only the demo page on the web has thumbnails for them, in its
   * folder "samples" (from the branch demo-pictures); elsewhere they show an icon.
   */
  function pictures(parentId, names, options) {
    for (const name of names) {
      const thumbnail = `samples/${name.toLowerCase().replace(/\.\w+$/, '').replaceAll(' ', '-')}.webp`;
      file(parentId, name, { thumbnail: inApp ? undefined : thumbnail, ...options });
    }
  }
  const numbered = (count, makeName) => Array.from({ length: count }, (_, i) => makeName(String(i + 1).padStart(4, '0')));

  // My Drive
  const photos = folder('root', 'Photos');
  const dubrovnik = folder(photos, 'Dubrovnik');
  pictures(dubrovnik, ['Cable car.jpg', 'Cathedral dome.jpg', 'Chimneys.jpg', 'Harbor from above.jpg', 'Harbor with boat.jpg',
    'Minceta tower.jpg', 'Old town harbor.jpg', 'Panorama.jpg', 'Stone alley.jpg']);
  file(dubrovnik, 'Boat ride.mp4');
  pictures(folder(photos, 'Food'), ['Bell pepper.jpg', 'Ginger and garlic.jpg', 'Lemons and squeezer.jpg', 'Tangerines.jpg']);
  pictures(folder(photos, 'Old prints'), ['Cabinet photo.jpg', 'Magazine cover.jpg']);
  pictures(folder(photos, 'With a clear background'), ['Austin-Healey.png', 'Chevrolet pickup.png', 'Old bicycle.png',
    'Old locomotive.png', 'Portrait.png', 'Renault Dauphine.png', 'Steam train.png', 'Woman with goggles.png', 'Wow.png']);
  pictures(photos, ['Camera crew.jpg']);

  const work = folder('root', 'Work');
  const reports = folder(work, 'Reports');
  for (const quarter of ['Q1', 'Q2', 'Q3', 'Q4']) {
    file(reports, `${quarter} report.gdoc`);
    file(reports, `${quarter} figures.pdf`);
  }
  const invoices = folder(work, 'Invoices');
  numbered(40, (n) => file(invoices, `Invoice 2026-${n.slice(1)}.pdf`));
  file(work, 'Budget 2026.gsheet', { shared: true });
  file(work, 'Team update.gslides', { shared: true });
  file(work, 'Contract.docx');

  const projects = folder('root', 'Projects');
  const website = folder(projects, 'Website');
  const drafts = folder(website, 'Drafts');
  const old = folder(drafts, 'Old');
  file(old, 'First idea.gdoc');
  file(drafts, 'Home page text.gdoc');
  file(website, 'Logo.png');
  file(website, 'Site map.pdf');
  const garden = folder(projects, 'Garden plan');
  file(garden, 'Plants to buy.gsheet');
  file(garden, 'Layout.jpg');

  const big = folder('root', 'Big folder (5,000 files)');
  numbered(5000, (n) => file(big, `Log ${n}.txt`));
  folder('root', 'Empty folder');

  file('root', 'Notes.gdoc');
  file('root', 'Shopping list.gdoc');
  file('root', 'Recipes.pdf');
  file('root', 'Resume.docx');
  file('root', 'Household budget.xlsx');
  file('root', 'Old laptop backup.zip');
  file('root', 'Favorite song.mp3');
  add('root', 'Dubrovnik photos', 'Shortcut', { targetId: dubrovnik, isFolder: true });

  // Shared with me
  const bookClub = folder('sharedWithMe', 'Book club', { owner: 'Maria Lopez', shared: true });
  file(bookClub, 'Reading list.gdoc', { owner: 'Maria Lopez', shared: true });
  file(bookClub, 'Meeting notes.gdoc', { owner: 'Maria Lopez', shared: true });
  file('sharedWithMe', 'Family recipes.gdoc', { owner: 'Alex Kim', shared: true });
  file('sharedWithMe', 'Contract draft.pdf', { owner: 'Sam Taylor', shared: true });
  const holiday = folder('sharedWithMe', 'Holiday photos', { owner: 'Alex Kim', shared: true });
  pictures(holiday, ['Duck on the pond.jpg', 'Leafy branch.jpg', 'Mountain lake.jpg', 'Palms at sunset.jpg', 'Swan and turtles.jpg'],
    { owner: 'Alex Kim', shared: true });

  // Shared drives
  const team = add('drives', 'Team drive', 'Shared drive', { owner: '', shared: true }).id;
  const inTeam = { owner: '', shared: true, driveId: team };
  const design = folder(team, 'Design', inTeam);
  file(design, 'Mockups.pdf', inTeam);
  file(design, 'Colors.png', inTeam);
  folder(team, 'Marketing', inTeam);
  file(team, 'Plan 2027.gdoc', inTeam);
  add('drives', 'Archive', 'Shared drive', { owner: '', shared: true });

  return folders;
}

/** Kinds of sample file by extension: type name, smallest and largest size in bytes, and kind. */
const fileKinds = {
  jpg: ['JPG image', 900e3, 6e6, 'image'],
  png: ['PNG image', 60e3, 2e6, 'image'],
  mp4: ['MP4 video', 20e6, 400e6, 'video'],
  mp3: ['MP3 audio', 3e6, 9e6, 'audio'],
  pdf: ['PDF', 80e3, 5e6, 'pdf'],
  docx: ['Word', 20e3, 400e3, 'document'],
  xlsx: ['Excel', 10e3, 300e3, 'spreadsheet'],
  zip: ['ZIP archive', 1e9, 4e9, 'archive'],
  txt: ['Text', 200, 90e3, 'text'],
  gdoc: ['Google Docs', 0, 0, 'document'],
  gsheet: ['Google Sheets', 0, 0, 'spreadsheet'],
  gslides: ['Google Slides', 0, 0, 'presentation'],
};

/** "jpg" for "IMG_0001.jpg". @param {string} name */
const extension = (name) => name.split('.').pop().toLowerCase();

/** A time between 2019 and late 2026, or after `after`, in ISO 8601. */
function randomTime(random, after = '2019-01-01T00:00:00Z') {
  const start = Date.parse(after);
  const end = Date.parse('2026-12-01T00:00:00Z');
  return new Date(start + random() * (end - start)).toISOString();
}

/** Random-looking numbers from 0 to 1 that are the same on every start (mulberry32). */
function randomNumbers(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
