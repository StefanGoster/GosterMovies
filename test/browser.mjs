// Every test and script takes `chromium` from here, never from playwright-core.
//
// The store asks for the mouse with requestPointerLock, and on Windows even a
// hidden Chrome then really fences the owner's cursor into its invisible page.
// So each page gets a stand-in before it loads: the lock is only written down
// in document.pointerLockElement and announced with the usual events.
import { chromium as real } from 'playwright-core';

export function fakeLock() {
  const held = new WeakMap();
  const now = (doc) => {
    const element = held.get(doc);
    return element?.isConnected ? element : null;
  };
  const tell = (doc, type) => doc.dispatchEvent(new Event(type, { bubbles: true }));
  Object.defineProperty(Document.prototype, 'pointerLockElement', { configurable: true, get() { return now(this); } });
  Element.prototype.requestPointerLock = function requestPointerLock() {
    const doc = this.ownerDocument;
    return new Promise((done, fail) => setTimeout(() => {
      if (!this.isConnected) {
        tell(doc, 'pointerlockerror');
        fail(new DOMException('The element is not in the page.', 'WrongDocumentError'));
        return;
      }
      held.set(doc, this);
      tell(doc, 'pointerlockchange');
      done();
    }));
  };
  Document.prototype.exitPointerLock = function exitPointerLock() {
    if (!now(this)) return;
    setTimeout(() => {
      if (!held.has(this)) return;
      held.delete(this);
      tell(this, 'pointerlockchange');
    });
  };
  window.gmFakeLock = true;
}

async function guarded(context) {
  await context.addInitScript(fakeLock);
  // A browser opened straight at an address has loaded it already.
  for (const page of context.pages()) if (/^http/.test(page.url())) await page.reload();
  return context;
}

function wrap(browser) {
  const context = browser.newContext.bind(browser);
  const page = browser.newPage.bind(browser);
  browser.newContext = async (...options) => guarded(await context(...options));
  browser.newPage = async (...options) => {
    const made = await page(...options);
    await made.addInitScript(fakeLock);
    return made;
  };
  return browser;
}

export const chromium = Object.freeze({
  launch: async (...options) => wrap(await real.launch(...options)),
  launchPersistentContext: async (...options) => guarded(await real.launchPersistentContext(...options)),
});
