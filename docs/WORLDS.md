# Worlds

Open **… → Choose a look → Worlds** on the PC website and choose a preview. The choice stays in this browser. The other two tabs hold the original **Classic** and [**3D looks**](THREE-LOOKS.md) collections.

Drag or swipe sideways across the daily picks to change films. You can also select a number with a keyboard, touch or a TV remote. Use the arrows beside the world name to compare worlds without changing the film. Select the name to reopen the chooser.

| World | On Home | As you scroll |
| --- | --- | --- |
| Drift | A cloud of DVDs catches rainbow reflections. | Printed silver discs tilt in front of rings of light. |
| Bloom | A flower opens behind the chosen film. | Petals float past the rose borders. |
| Metro | A miniature train carries the covers. | The tunnel lights travel past the shelves. |
| Prism | Facets split the light behind a floating case. | Bands of colour cross the gallery. |
| Motor | Numbered keys control a mechanical disc changer. | Each title sits in its own disc tray. |
| Ripple | Film covers move like sails in water. | The prints undulate beneath ripples of light. |
| Vault | Brass leaves open around the selection. | Rings turn behind gold-framed covers. |
| Instant | A camera ejects a print. | Ivory prints hang at different angles. |
| Fold | A paper fan folds around the cover. | Each print bends along a crease. |
| Night Drive | Billboards turn over a neon skyline. | The sun dims behind the rows of films. |

## Rendering and accessibility

Home, Browse, search and title previews share one Three.js canvas. Hover or focus a case to see the disc behind it. Open a film to see its sleeve and disc together. All text and navigation remain ordinary page controls. The page pauses the 3D effects during playback and while the tab is hidden. Enable reduced motion on your device to keep the artwork still between selections.

The browser loads the chosen scene on demand. The renderer caps its surface at 2.5 million pixels, draws at most 40 visible shelf items and keeps up to 48 artwork entries. It slows after interaction and stops after 12 seconds without input or page updates. Missing covers get locally illustrated jackets. When an image host blocks texture use, the shelf keeps the original image. Without WebGL2 the page keeps standard posters and film buttons.

## Checks

Run `npm run test:worlds` for the picker, motion, artwork, search, details, simulated touch, reduced motion, context recovery and fallback. Run `npm run test:looks` for the layout and simulated D-pad. These use temporary profiles. Check physical iPad and TV input and performance separately.
