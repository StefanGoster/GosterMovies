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

// Send one discrete press through the app’s normal polling loop.
export async function pad(page){
  await page.evaluate(()=>{
    const pad=window.pad={connected:true,mapping:'standard',index:0,axes:[0,0,0,0],buttons:Array.from({length:18},()=>({pressed:false,value:0}))};
    Object.defineProperty(navigator,'getGamepads',{value:()=>[pad]});dispatchEvent(new Event('gamepadconnected'));
  });
  await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
  return async(...buttons)=>{
    for(const n of buttons)await page.evaluate(async n=>{
      const frame=()=>new Promise(resolve=>requestAnimationFrame(resolve));
      const key=window.pad.buttons[n];
      key.pressed=true;await frame();await frame();key.pressed=false;await frame();await frame();
    },n);
  };
}
