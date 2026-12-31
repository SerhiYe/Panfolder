// Every option in the settings window, in the order shown there. The window
// builds itself from this list, and its search looks through all these texts. So
// a new option is one more entry here, and the code that uses it calls
// get('itsId') from model/settings.js.

/**
 * @typedef {object} Option
 * @property {string} id  Its name in settings.json
 * @property {string} category
 * @property {string} label
 * @property {string} tip  What it does, shown under the label
 * @property {string} kind  Which control shows it; see ui/settings-controls.js
 * @property {any} [default]
 * @property {{value: any, label: string, tip: string}[]} [choices]  For the kind "choice"
 * @property {string[]} [formats]  For the kind "dateFormat"
 * @property {boolean} [appOnly]  Has no meaning in a plain browser, so it's off there
 */

/** @type {Option[]} */
export const options = [
  {
    id: 'dateFormat',
    category: 'General',
    label: 'Date and time',
    tip: 'How the panels show when a file was modified and created.',
    kind: 'dateFormat',
    default: 'YYYY-MM-DD HH:MM',
    formats: [
      'YYYY-MM-DD HH:MM',
      'YYYY-MM-DD HH:MM:SS',
      'YYYY-MM-DD, HH:MM',
      'YYYY-MM-DD, HH:MM:SS',
      'YYYY-MM-DD',
      'DD.MM.YYYY HH:MM',
      'DD/MM/YYYY HH:MM',
      'MM/DD/YYYY H:MM AM',
      'D MMM YYYY, HH:MM',
    ],
  },
  {
    id: 'dataFolder', // not a value in settings.json: where that file is
    category: 'General',
    label: 'Data folder',
    tip: 'Where Panfolder keeps your settings, the sign-in and its cache. In portable mode that’s a folder next to the ' +
      'app, so you can carry both together, for example on a USB drive.',
    kind: 'dataFolder',
    appOnly: true,
  },
  {
    id: 'startAgain',
    category: 'General',
    label: 'When you start Panfolder again',
    tip: 'What happens if you start it while it’s already running.',
    kind: 'choice',
    default: 'newCopy',
    choices: [
      {
        value: 'newCopy',
        label: 'Open another copy',
        tip: 'Each copy has its own window and folders, and works independently of the others.',
      },
      { value: 'bringToFront', label: 'Show the running one', tip: 'Brings its window to the front.' },
    ],
    appOnly: true,
  },
  {
    id: 'saveSettings',
    category: 'General',
    label: 'Save settings',
    tip: 'When the changes you make here are saved. Matters most if you run several copies of Panfolder at once.',
    kind: 'choice',
    default: 'rightAway',
    choices: [
      {
        value: 'rightAway',
        label: 'Right away',
        tip: 'Each change is saved at once, and all running copies follow it.',
      },
      {
        value: 'onExit',
        label: 'On exit',
        tip: 'Changes stay in the copy where you make them until you close it. The last copy you close wins. ' +
          'If the app crashes, they’re lost.',
      },
    ],
    appOnly: true,
  },
  {
    id: 'staySignedIn',
    category: 'Google Drive',
    label: 'Stay signed in',
    tip: 'Keeps you signed in when you close the app. When off, you sign in each time you start it.',
    kind: 'checkbox',
    default: true,
    appOnly: true,
  },
];
