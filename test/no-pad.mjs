// A controller that is really connected to this PC shows up in every test
// browser and switches the page to TV mode, or steers it. Hide it. A test
// that simulates a controller replaces `getGamepads` again later.
export const noPad = (page) =>
  page.addInitScript(() => {
    Object.defineProperty(navigator, 'getGamepads', { value: () => [], configurable: true, writable: true });
  });
// The same for every page and context a browser opens.
export function withoutPads(browser) {
  for (const open of ['newPage', 'newContext']) {
    const make = browser[open].bind(browser);
    browser[open] = async (...options) => {
      const made = await make(...options);
      await noPad(made);
      return made;
    };
  }
  return browser;
}
