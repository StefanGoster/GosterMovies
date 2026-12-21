# GosterMovies in three dimensions

Open **… → Choose a look → 3D looks**. Choose a preview to apply it to this browser. On Home, use the arrows beside the current look to compare the same films in different settings. Select the name between those arrows to reopen the previews. **Classic** takes you back to the original ten choices, including Cinema and Parallax. [Worlds](WORLDS.md) adds ten full-page scenes with 3D shelves.

Drag left or right on the artwork to change films. A short swipe advances one pick. You can still scroll the page vertically. Tap an exposed cover to bring it forward, then tap the front cover for details. Playback has its own button. The numbered film buttons work with a keyboard, touch or a TV controller.

## What to try

| Look | Try this | Design study |
| --- | --- | --- |
| Pressing | Move the light across the foil. Tap the disc to advance. | [Disc Archive](https://mesh3d.gallery/website/disc-archive) inspired the printed sleeve and iridescent disc. |
| Orbit | Move between the front case and the smaller ones behind it. Watch the light cross the bindings. | [Mathias Adolfsson’s curved carousel](https://tympanus.net/codrops/2026/11/05/mathias-adolfsson-portfolio/) informed how the cases change size as they move in depth. |
| Splice | Pull the strip slowly to see the film bend. Light passes through the sprocket holes. | [Scroll-reactive 3D gallery](https://tympanus.net/codrops/2026/03/09/building-a-scroll-reactive-3d-gallery-with-three-js-velocity-and-mood-based-backgrounds/) inspired the link between movement and curvature. |
| Alcove | Pick another case under the reading lamp. | [Pixidimworld Stories](https://mesh3d.gallery/website/pixidimworld-stories) suggested a shelf with a light source you can see. |
| Passage | Follow the reflections as the camera moves past the brass arches. | [Woodlight](https://mesh3d.gallery/website/woodlight) and [Film Secession](https://www.mesh3d.gallery/website/film-secession) informed the use of foreground structures to frame a distant horizon. |
| Tuner | Use the monitor’s preset keys or turn to the adjacent title with the dials. | [OOS](https://www.mesh3d.gallery/website/oos-portfolio) inspired the physical monitor. The knobs and keys act as controls. |
| Mirage | Tap a glass sphere to bring it up from the lake. | [Mirages](https://www.mesh3d.gallery/website/mirages) and [Wojciech Wasilewski](https://mesh3d.gallery/website/wojciech-wasilewski) inspired the glass, reflected scenery and changes in scale. |
| Helix | Sweep the curved prints around a chrome spiral. | [6G Studio](https://tympanus.net/codrops/2026/12/04/6g-studio-portfolio/) suggested using a spiral to show several works at different depths. |
| Folio | Turn the folded corner forward, or tap the facing page to go back. | [Ten Years Away](https://tympanus.net/codrops/2026/07/08/ten-years-away-designing-an-interactive-comic-for-studio375s-tenth-anniversary/) inspired a printed storytelling format. |
| Marquee | Follow the illuminated frames across the cinema entrance. Look for light on the wet pavement. | [What the Rain Saw](https://tympanus.net/codrops/2026/12/02/what-the-rain-saw/) informed the layered night exterior. |

## Implementation and checks

The world moves behind a stable layer of HTML text and controls. The ten Three.js sets are original. Only the selected module loads on demand. Picker thumbnails use locally drawn sample jackets. Missing artwork gets an illustrated title and year. The scene uses a single WebGL2 canvas with a 2.1 million pixel ceiling. The browser draws during interaction, resource updates and settling, then sleeps. See the Three.js guides on [rendering on demand](https://threejs.org/manual/pages/rendering-on-demand.html) and [resource cleanup](https://threejs.org/manual/pages/cleanup.html).

The library, search and details share the selected materials. No graphics effect is applied to playback. Reduced motion keeps the sets still and makes selection changes immediate. With WebGL2 unavailable, the poster and all HTML controls remain usable.

Run `npm run test:collection` for interactive, touch, artwork, context recovery and framing tests. Run `npm run test:looks` for all thirty choices and simulated controller navigation. Run `npm run test:parallax` and `node test/daily-home-pc.mjs` for the existing gallery and daily rotation. Tests use temporary hosts. Check actual iPad and TV hardware separately.
