// A window shows only the app itself: nothing the user clicks or drops may
// replace its page.

import { call, inApp } from '../bridge.js';

/** Keeps the window on its page. Every page of the app calls this first. */
export function stayOnThisPage() {
  if (!inApp) return; // a plain browser opens links by itself

  // Links and window.open() go to the default browser instead (Go only opens Google pages).
  window.open = (url) => {
    call('openInBrowser', { url: String(url) }).catch((error) => alert(error.message));
    return null;
  };
  for (const type of ['click', 'auxclick']) {
    document.addEventListener(type, (event) => {
      const link = event.target.closest('a[href]');
      if (!link) return;
      event.preventDefault();
      window.open(link.href);
    });
  }

  // Dropping a file outside a drop zone would make the window try to show it.
  document.addEventListener('dragover', (event) => {
    event.preventDefault();
    if (!event.target.closest('.drop-zone')) event.dataTransfer.dropEffect = 'none';
  });
  document.addEventListener('drop', (event) => event.preventDefault());
}
