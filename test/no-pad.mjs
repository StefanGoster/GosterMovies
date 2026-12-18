// A controller that is really connected to this PC shows up in every test
// browser and switches the page to TV mode, or steers it. Hide it. A test
// that simulates a controller replaces `getGamepads` again later.
export const noPad = (page) =>
  page.addInitScript(() => {
    Object.defineProperty(navigator, 'getGamepads', { value: () => [], configurable: true, writable: true });
  });
