// The only page file that talks to Go. call() sends a message to Go and
// returns a promise for Go's reply. Go's functions are listed in api.go. on()
// says what to do when Go sends an event by itself.

const webview = window.chrome?.webview;

/** False in a plain browser, where only the sample files work. */
export const inApp = Boolean(webview);

/** Calls that wait for Go's reply, by call ID. */
const waiting = new Map();
let lastId = 0;

/** What to do for each of Go's events, by name. */
const handlers = new Map();

webview?.addEventListener('message', (event) => {
  const message = JSON.parse(event.data);
  if (message.event) {
    handlers.get(message.event)?.(message.data);
    return;
  }
  const call = waiting.get(message.reply);
  if (!call) return; // not a reply (the web view library also echoes each call back)
  waiting.delete(message.reply);
  if (message.error) call.reject(new Error(message.error));
  else call.resolve(message.result);
});

/**
 * Calls a Go function by name.
 * @param {string} name
 * @param {object} [args]
 * @returns {Promise<any>}
 */
export function call(name, args = {}) {
  if (!webview) {
    return Promise.reject(new Error('This page only works inside the Panfolder app.'));
  }
  const id = ++lastId;
  return new Promise((resolve, reject) => {
    waiting.set(id, { resolve, reject });
    webview.postMessage(JSON.stringify({ id, name, args }));
  });
}

/**
 * Sets what to do when Go sends an event, such as "settings".
 * @param {string} event
 * @param {(data: any) => void} handler
 */
export function on(event, handler) {
  handlers.set(event, handler);
}
