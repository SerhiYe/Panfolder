// The setup page: everything needed to connect to Google Drive, on one page.

import * as settings from '../model/settings.js';
import * as google from '../providers/google-drive.js';
import { shortcutOf, shortcuts } from './keyboard.js';

/** The state to show when Go can't be asked, such as when the page runs in a plain browser. */
const OUTSIDE_THE_APP = {
  hasKey: false, keyNumber: '', signedIn: false, signingIn: false, dataDir: '', portable: false,
};

/**
 * Shows the setup page.
 * @param {HTMLElement} root
 * @param {google.Status | undefined} status  Undefined outside the app
 * @param {{onSignedIn: () => void, onTrySamples: () => void, message?: string}} options
 */
export function showSetup(root, status = OUTSIDE_THE_APP, { onSignedIn, onTrySamples, message = '' }) {
  root.onkeydown = (event) => { // instead of the file panels' keys
    if (shortcuts[shortcutOf(event)] === 'openSettings') settings.showWindow();
  };
  root.innerHTML = `
    <main class="setup">
      <button class="open-settings" title="Opens the settings in a window of their own (Ctrl+,)">Settings</button>
      <h1>Connect to your Google Drive</h1>
      <p class="intro">
        Panfolder uses your own free Google key, so your files go straight between
        this PC and Google. You make the key once; it takes a few minutes.
      </p>
      <p class="samples">
        Just looking?
        <button class="try-samples" title="Opens a pretend Drive with made-up files, so you can look around first. Nothing connects to Google.">
          Try it with sample files</button>
      </p>

      <section>
        <h2>1. Make your Google key</h2>
        <button class="open-key-page" title="Opens Google's page for making a key for your own use, in your browser">
          Open Google's key page</button>
        <ol class="hints">
          <li>Sign in with the Google account whose Drive you want to manage.</li>
          <li>Keep <b>Desktop app</b>. Leave <b>Use this client for an AI-powered agent</b> unticked.</li>
          <li>Agree to the terms and click <b>Continue</b>, then <b>Download JSON</b>.</li>
          <li>Then <a class="drive-api-link" href="#"
            title="Opens Google's page for the Drive API, in your browser">turn on Google Drive for the key</a>:
            check that the new project is selected at the top, and click <b>Enable</b>.</li>
        </ol>
      </section>

      <section>
        <h2>2. Add the key</h2>
        <label class="drop-zone" title="The .json file you downloaded from Google in step 1">
          Drop the downloaded .json file here, or click to choose it
          <input type="file" accept=".json,application/json" hidden>
        </label>
        <p class="key-status"></p>
      </section>

      <section>
        <h2>3. Sign in</h2>
        <button class="sign-in" title="Opens Google's sign-in page in your browser. Allow access there, then come back here.">
          Sign in with Google</button>
        <span class="waiting" hidden>
          Waiting for you to allow access in your browser…
          <button class="cancel" title="Stop waiting for the browser">Cancel</button>
        </span>
        <p>
          <label title="Keeps you signed in when you close the app. When off, you sign in each time you start it.">
            <input type="checkbox" class="stay-signed-in"> Stay signed in</label>
        </p>
      </section>

      <p class="error" hidden></p>
      <footer class="data-dir"></footer>
    </main>`;

  const $ = (selector) => root.querySelector(selector);
  const page = $('.setup');
  const errorBox = $('.error');

  function showError(text) {
    errorBox.textContent = text;
    errorBox.hidden = !text;
  }

  /** @param {google.Status} s */
  function update(s) {
    status = s;
    $('.key-status').textContent = s.hasKey ? `Key ${s.keyNumber} added ✓` : '';
    $('.sign-in').disabled = !s.hasKey || s.signingIn;
    $('.waiting').hidden = !s.signingIn;
    $('.data-dir').textContent = !s.dataDir ? '' : `Settings and sign-in are saved in ${s.dataDir}` +
      (s.portable ? ' (portable mode)' : '');
  }

  /** Runs a call to Go, showing its error if it fails. */
  async function run(action) {
    showError('');
    try {
      const s = await action();
      if (s) update(s);
      return s;
    } catch (error) {
      if (!page.isConnected) return; // another copy of the app signed in meanwhile, and the panels are open
      showError(error.message);
      update(await google.getStatus());
    }
  }

  async function addKeyFile(file) {
    if (file) await run(async () => google.addKey(await file.text()));
  }

  $('.open-settings').addEventListener('click', settings.showWindow);
  $('.try-samples').addEventListener('click', onTrySamples);
  $('.open-key-page').addEventListener('click', () => window.open(google.KEY_PAGE_URL));
  $('.drive-api-link').href = google.DRIVE_API_URL;

  const dropZone = $('.drop-zone');
  dropZone.addEventListener('dragover', (event) => {
    event.preventDefault();
    dropZone.classList.add('over');
  });
  dropZone.addEventListener('dragleave', () => dropZone.classList.remove('over'));
  dropZone.addEventListener('drop', (event) => {
    event.preventDefault();
    dropZone.classList.remove('over');
    addKeyFile(event.dataTransfer.files[0]);
  });
  $('input[type=file]').addEventListener('change', (event) => addKeyFile(event.target.files[0]));

  $('.sign-in').addEventListener('click', async () => {
    update({ ...status, signingIn: true });
    const s = await run(google.signIn);
    if (s?.signedIn) onSignedIn();
  });
  $('.cancel').addEventListener('click', () => run(google.cancelSignIn));

  const staySignedIn = $('.stay-signed-in');
  const showStaySignedIn = () => { staySignedIn.checked = settings.get('staySignedIn'); };
  staySignedIn.addEventListener('change', () => run(() => settings.set('staySignedIn', staySignedIn.checked)));
  settings.onChange(page, showStaySignedIn);
  showStaySignedIn();

  update(status);
  showError(message);
}
