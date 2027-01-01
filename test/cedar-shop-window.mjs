import {readFileSync} from 'node:fs';
import vm from 'node:vm';

// A shop spans several classic scripts in the same browser window. Keep
// their global and built-ins together, including during repeated geometry
// builds. Each suite gets a fresh window, separate from the Node global.
export function shopWindow(...parts) {
  const window = vm.createContext(vm.constants.DONT_CONTEXTIFY);
  window.window = window;
  for (const part of ['dining','workshops','tenants',...parts]) {
    const filename = 'cedar-' + part + '.js';
    const path = new URL('../dist/' + filename, import.meta.url);
    vm.runInContext(readFileSync(path, 'utf8'), window, {filename});
  }
  return window;
}
