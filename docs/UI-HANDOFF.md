# UI handoff for the Windows PC build

This release combines the cinematic Home, Tonight, Inspo, and **GOSTBUSTERS** store with the existing PC implementation. Preserve its server, Shaka player, episode selection, source handling, private library, and real playback progress. The working PC branch is the integration baseline; do not replace it with a static-only copy of `dist`.

The PC launcher serves the application at [http://127.0.0.1:8080](http://127.0.0.1:8080). A static hosted Site runs browser UI and local storage only. A cloud workspace cannot reach the user's loopback server or verify its physical GPU/controller.

## Merge and run

Fetch the published integration commit, inspect the local worktree, and merge deliberately. Preserve intended local code changes and resolve overlapping app/page edits. Keep `.private`, `.runtime`, recovered browser exports, and credentials out of Git. Do not reset or reseed the private library during an interface update.

Retain the script order in `dist/index.html`, including the catalog, discovery, artwork, store, host, and playback modules. Continue using the PC launcher and backend; the Python static preview does not replace them. [PC setup](PC.md) remains the source for installation, source configuration, playback limitations, and host tests.

The current automatic-source failures have a separate [playback reliability handoff](PLAYBACK-RELIABILITY.md) for the local PC branch. The visual release does not claim to fix those failures.

## Store presentation and year shelves

Load `video-store.css` after the shared stylesheet. It owns the shop-specific ticket header, cream search counter, yellow category strips, gray rack lips, case sleeves, and confirmation receipt. The new brand SVGs are original application artwork; movie covers remain remote runtime images. `logoUrl: 'brand-gostbusters.svg'` is an optional same-origin mount setting with accessible text fallback.

Desktop uses compact controls for a nearby monitor; explicit `html.tv-mode` / `body.tv-mode` retain larger viewing-distance controls. Keep camera controls, semantic case buttons, keyboard/controller focus, and the non-WebGL shelf fallback usable. The 3D scene keeps its existing asynchronous `mount`, `update`, `move`, `setActive`, and `destroy` contract.

Year shelves are session-only filters: All years, 1995–2005, 1990–1994, and 2006–2010. They apply to local titles, remote search, and discovery requests without writing viewing history. The default still spans 1990–2010 and orders the 1995–2005 group first. A receipt appears only after the existing successful persistence callback; it confirms the saved selection and does not imply PC acknowledgement, media availability, a payment, or playback progress.

Visual reference material includes the original store photographs in [Billboard / Retail Merchandiser, January 11, 2003, page 42](https://www.worldradiohistory.com/Archive-All-Music/Billboard/00s/2003/BB-2003-01-11.pdf#page=42), the interior photograph in a [2010 property listing, page 3](https://www.clarkisenhour.com/wp-content/uploads/Blockbuster-3-8-10.pdf#page=3), and the [dated 2007 rental-rack photograph by calaggie](https://www.flickr.com/photos/calaggie/1374646521/). These guide room proportions, shelf density, lighting, and signage; no reference photographs are bundled in the app.

## Store-to-library contract

`GosterVideoStore.mount({container, catalog, getState, getPoster, onTakeHome, onInspo})` returns `show()`, `hide()`, `refresh(catalog)`, `focusSearch()`, and `destroy()`. The optional 3D scene is mounted asynchronously. Semantic buttons and a title dialog remain usable when WebGL is unavailable.

The store derives catalog and search requests from [Cinemeta's official manifest](https://v3-cinemeta.strem.io/manifest.json). Both local and remote results require a known movie year within **1990–2010**; **1995–2005** sorts first. New metadata uses observed IMDb IDs, validates HTTPS artwork/source URLs, and never constructs unverified poster size variants. Existing titles retain their stable catalog IDs. New canonical IDs use `imdb-tt…`.

`onTakeHome(candidate)` registers metadata and saves the title for later. `onInspo(candidate)` registers metadata when necessary and saves inspiration independently. Both callbacks must resolve to `{success: true, entry: canonicalMovie, saved: true}` before the store shows success. Failure must remain visible and retryable. Neither callback should mark a film watched or start media discovery.

Normal backups include `catalogAdditions`. Hydrate and validate those additions before parsing history so new IDs are retained. Preserve the public starting catalog and deduplicate by canonical ID/IMDb ID, then normalized title, year, and type.

## PC metadata handoff

The browser bridge is `window.GosterMoviesLibraryBridge`. Its `registerConsumer(async record => …)` method retries pending records after a consumer is available. It emits `gostermovies:library-add` when a record is queued and `gostermovies:library-prepared` only after an acknowledgement.

Queued records contain title metadata: `id`, nullable `imdbId` for older entries, `title`, `year`, `type`, `poster`, `description`, `category`, and `addedAt`. They contain no credentials, media, viewing states, reactions, or private notes. The PC host integration registers this metadata through **`/api/catalog`**, using the existing authenticated same-origin session. Return `{success: true}` to acknowledge only after the backend accepts it. An unconnected static Site leaves the record pending; it must not pretend that the PC received it.

There was no `/api/library` route in the original PC implementation. Preserve `/api/archive` for personal selections and `/api/progress` for playback progress; use the added `/api/catalog` route for title metadata. The host's archive response also carries `catalogAdditions`, allowing another connected browser to hydrate the catalog before applying selections. Use `server/ids.json` for existing canonical-ID mappings and supplied IMDb IDs for new titles.

## Inspo and history compatibility

The archive remains `schema: "stefan-film-archive"`, version `2`; existing version 1 and version 2 backups remain valid. Every backend validation, persistence, sync, import, and export path must preserve these optional entry fields:

| Field | Accepted value |
| --- | --- |
| `inspo` | Boolean |
| `inspoNote` | String, at most 2,000 characters |
| `inspoTags` | Unique values from `lighting`, `style`, `composition`, `world`, `sound`, `reel`; at most six |

Absent fields are valid. Preserve existing `status`, `rating`, `watchlist`, and `note` fields. An older writer's omission of Inspo must not erase it. The inspiration-only sidecar protects these values and retains valid unknown IDs until their catalog metadata arrives. It must not become a competing copy of watching history.

| Browser data | Storage key |
| --- | --- |
| Current archive | `stefan-film-archive:v2` |
| Original archive | `stefan-film-archive:v1` |
| Migration copy | `stefan-film-archive:migration-backup:v1` |
| Pre-import copies | `stefan-film-archive:before-import:v2`, `stefan-film-archive:before-import:v1` |
| Inspiration protection | `gostermovies:inspo:v1` |
| Added catalog metadata | `gostermovies:catalog:v1` |
| Pending PC metadata | `gostermovies:pc-library-queue:v1` |

Browser storage belongs to the exact scheme, hostname, port, and profile. Use the existing export/import and saved-copy controls when a transfer is needed. Keep recovered archives untouched and private. Public code starts unsorted with empty personal updates; those defaults are not the user's history.

Playback progress remains a separate store with revisions. An empty public seed or stale browser must not overwrite a recovered list or newer PC progress. Opening details, taking a film home, or saving Inspo must not create Continue Watching; actual player events do that.

## Integration checks

- Confirm store results exclude unknown years and films outside 1990–2010. Verify full title metadata and a real poster before saving.
- Take home a new title, reload, and confirm its metadata persists while its viewing state remains unmarked.
- Save a new title directly to Inspo, retaining independent watchlist/watching state and editable notes/tags.
- Confirm an unavailable consumer leaves the metadata queue pending, and a successful PC acknowledgement clears it without touching personal history.
- Round-trip existing archives, added catalog metadata, and optional Inspo fields; keep the original private backup.
- Retest Play, episode choice, actual audio selection, seeking, Continue Watching, Stop, TV navigation, and the PC's 3D graphics after merging.

UI preview checks do not replace local engine, physical-controller, TV-browser, or GPU verification. See the current test appendix in [PC.md](PC.md).

## Final pass on the Windows PC

Complete this pass in the existing checkout and record the observed result for each item. Preserve `.private`, `.runtime`, recovered exports, the current library, and playback progress. Compare the recovered selections, reactions, and notes against the user's existing baseline; never turn that baseline into a public seed or overwrite it with the empty public defaults.

1. **Update and restart.** Fetch and merge the integration commit from `main`, preserve local changes, then stop and restart the background host through the existing launcher. Refreshing the browser alone does not restart Node or load changed server modules. Confirm the running page and API are serving the new build.
2. **Exercise the complete loop.** Search GOSTBUSTERS, inspect a case, Take home, reload, and confirm the new metadata is available to the PC without changing its watching state. Save a separate title to Inspo, edit its note/tags, and verify independent persistence. Check existing history and resume positions again afterward.
3. **Verify graphics and controls on the actual display.** The cloud preview had WebGL disabled, so it verified the semantic store fallback, not the physical GPU's 3D scene. Check the rendered shelves, covers, camera movement, pointer selection, focus, and Back behavior on the PC. Keyboard navigation was exercised in preview; a physical controller still needs D-pad/stick, A/B/X/Y, shoulder-button, and Start testing from the normal six-foot viewing distance.
4. **Retest playback.** Verify the 1080p floor, compatible 4K selection, actual English/default and alternate audio tracks, available subtitles, source retries/mirrors, exact series episode selection, seeking, genuine Continue Watching, and Stop cleanup. Keep failures visible; do not silently reduce quality, change the episode/cut, or fabricate source availability. Use the existing host diagnostics to inspect buffering and cleanup.
5. **Measure and optimize.** Record actual frame rate/frame times, pointer-to-feedback behavior, active and idle CPU/GPU use, and memory during browsing, repeated shelf changes, playback, Stop, and return to idle. Test on the intended screen and hardware. Reduce render scale, texture pressure, scene detail, or animation work where measurements show a problem; preserve readable covers, input response, and the DOM fallback. No performance target is considered passed from a cloud screenshot alone.
6. **Use Blender only when it improves the assets.** If custom shelving, cases, or materials are needed, create and optimize them offline, export a compact static GLB, and test loading cost and licensing before adding it. Keep film cover images as remote runtime URLs on dynamic case materials, not baked into a model. The application must not require Blender to be installed or running during playback.

Finish with a concise acceptance report containing the build/commit tested, hardware/display, measured results, failures fixed, and any remaining limitations. Reproduce and fix failures before describing the PC experience as complete.
