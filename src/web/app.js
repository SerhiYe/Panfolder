// Start-up of the page: the setup page until the app is signed in, then the
// file panels. The sample files work without signing in. In a plain browser the
// page is the demo on the web, which has only the sample files.

import { inApp, on } from './bridge.js';
import * as settings from './model/settings.js';
import * as samples from './providers/demo.js';
import * as google from './providers/google-drive.js';
import { showCommander } from './ui/commander.js';
import { showSetup } from './ui/setup.js';
import { stayOnThisPage } from './ui/stay-on-page.js';

let showsSamples = false;

/** @param {string} [message]  An error to show on the setup page. */
async function start(message) {
  showsSamples = false;
  const status = await google.getStatus();
  if (status.signedIn) showDrive();
  else showSetup(document.body, status, { onSignedIn: start, onTrySamples: showSamples, message });
}

function showDrive() {
  showCommander(document.body, google, {
    leave: {
      label: 'Sign out',
      tip: 'Sign out on this PC, and cancel this app’s access to your Drive at Google',
      action: signOut,
    },
    onError: checkSignIn,
  });
}

function showSamples() {
  showsSamples = true;
  showCommander(document.body, samples, {
    note: 'a pretend Drive with made-up files',
    leave: inApp ? {
      label: 'Connect your Drive',
      tip: 'Leave the sample files and go to the setup page',
      action: () => start(),
    } : {
      label: 'Get Panfolder',
      tip: 'This is a demo of the Panfolder app for Windows. Opens the project’s page on GitHub, where you can get it.',
      action: () => window.open('https://github.com/SerhiYe/Panfolder'),
    },
  });
}

async function signOut() {
  try {
    await google.signOut();
    start();
  } catch (error) {
    start(error.message); // signed out on this PC, but Google couldn't be told
  }
}

/** After a Drive error: if Google no longer accepts the sign-in, go back to the setup page. */
async function checkSignIn(error) {
  const status = await google.getStatus();
  if (!status.signedIn) start(error.message);
}

stayOnThisPage();

// Another running copy of the app signed in or out, and this one followed.
on('signIn', () => {
  if (!showsSamples) start();
});

await settings.load();
if (inApp) start();
else showSamples();
