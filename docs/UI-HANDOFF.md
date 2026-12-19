# UI handoff for the Windows PC build

This release combines the cinematic Home, Tonight, Inspo, and **GOSTBUSTERS** store with the existing PC implementation. Preserve its server, Shaka player, episode selection, source handling, private library, and real playback progress. The working PC branch is the integration baseline; do not replace it with a static-only copy of `dist`.

The PC launcher serves the application at [http://127.0.0.1:8080](http://127.0.0.1:8080). A static hosted Site runs browser UI and local storage only. A cloud workspace cannot reach the user's loopback server or verify its physical GPU/controller.

## Merge and run

Fetch the published integration commit, inspect the local worktree, and merge deliberately. Preserve intended local code changes and resolve overlapping app/page edits. Keep `.private`, `.runtime`, recovered browser exports, and credentials out of Git. Do not reset or reseed the private library during an interface update.

Retain the script order in `dist/index.html`, including the catalog, discovery, artwork, store, host, and playback modules. Continue using the PC launcher and backend; the Python static preview does not replace them. [PC setup](PC.md) remains the source for installation, source configuration, playback limitations, and host tests.

See the [playback reliability requirements](PLAYBACK-RELIABILITY.md) and [PC setup](PC.md) for media selection, preparation, cache and resume behavior. Browsing a title, viewing a trailer, adding a title, and saving Inspo must never start a torrent or open the main player.

## PC search, cast and trailers

Load `title-extras.js` and `catalog-search.js` after the host and before `app.js`. Keep `catalog-search.css` after the shared and store styles. The PC host enables these features through `window.gmApi`. The static preview still supports local library browsing.

The main search displays local results immediately. From Home or the full library, a two-character query also searches [Cinemeta](https://v3-cinemeta.strem.io/manifest.json) after a short pause. The media type filter works online. Reaction, category and personal shelf searches stay local. The store has its own era-filtered search. Online results show metadata only. Availability and actual resolution are checked on Play or Prepare.

Use authenticated `POST /api/search` with one of the following request shapes.

| Body | Response |
| --- | --- |
| `{query, type, page}` | `items`, `nextPage` and `partial` for a merged movie and series search. Pages start at zero and hold up to ten items. |
| `{imdbId, type}` | A verified `item` with title metadata. `type` must be `movie` or `series`. |
| `{imdbId, type, trailer: true}` | The same metadata plus a checked YouTube video ID or `null`. |
| `{actor, type, page}` | Selected credits with a matching cast name. The result may be partial or empty. |

Cinemeta returns a bounded result list for a search. The server merges it by IMDb identity and title, year and format, then pages that snapshot. It holds up to 96 short-lived metadata responses in memory and limits concurrent requests. Search results expire after ten minutes and title details after one hour. The catalog API shares public IMDb mappings so an alternate name or shifted release year can still resolve to the original curated title. The title's original description and personal history stay attached to that identity.

Selecting a title can send its public IMDb ID to Cinemeta. Cinemeta’s trailer IDs are checked with [YouTube oEmbed](https://www.youtube.com/oembed) before offering **Watch trailer**. Only that explicit action creates the [privacy-enhanced YouTube embed](https://support.google.com/youtube/answer/171780?hl=en) inside a modal. The iframe loads from `https://www.youtube-nocookie.com/embed/` using the verified ID and an origin-only [referrer](https://developers.google.com/youtube/terms/required-minimum-functionality). Never copy embed HTML or remote scripts into the main document.

**Back** dismisses the trailer, removes the iframe and restores focus. **Open on YouTube** remains available if the embed is blocked. **Find trailer** opens a title-and-year search if ID verification fails. YouTube manages its own preview resolution. Movie and episode playback prefer compatible 4K and 1080p, with 720p as a fallback. A live Windows Chrome check verified trailer playback, the origin-only referrer and scripted gamepad dismissal.

Actor buttons show local credits followed by matching online credits. Cast matching uses a normalized name, so namesakes can overlap and minor roles can be absent. **Similar vibe** uses local themes, genre, cast, story terms and viewing preferences. Personal notes, reactions and watched state stay out of provider queries.

## VIBE

The **VIBE** navigation item opens a full-screen Three.js sky. Each of six clouds is a native button, with a CSS fallback if WebGL or the renderer dependency is unavailable. Keep `vibe-sky.js` before `vibe.js`, and both before `app.js`. The sky tracks actual button positions when switching between the desktop, TV and mobile layouts. It pauses behind modal dialogs and when the page or VIBE view is hidden.

Choose **Lost worlds**, **Rainy noir**, **Mind games**, **After midnight**, **Undercover** or **Human nature**. The movie picker favors the user's liked themes, shared performers, watchlist and explicitly unwatched films. Watched, possibly watched and disliked films are excluded. **Another pick** stays in the current mood, while **Surprise me** switches to another available cloud. **Open movie** opens the normal title details. All recommendation state stays local. The temporary set of previous picks resets after the pool is exhausted or the browser reloads.

For a TV controller, move Down from the navigation bar to enter the mood grid. Select a cloud, then move Down past the lower row to reach the movie controls. Back from movie details restores focus. The same on-screen keyboard used for searches also edits the Inspo note from the title view. Selecting **Save note** applies the edit. Back cancels it without sending the note to search.

## Store presentation and year shelves

Load `video-store.css` after the shared stylesheet. It owns the shop-specific ticket header, cream search counter, yellow category strips, gray rack lips, case sleeves, and confirmation receipt. The new brand SVGs are original application artwork; movie covers remain remote runtime images. `logoUrl: 'brand-gostbusters.svg'` is an optional same-origin mount setting with accessible text fallback.

PC desktop starts compact on high-resolution monitors. A connected gamepad can activate TV mode when there is no saved preference. The explicit display setting wins, including after reload. Keep `html.tv-mode` and `body.tv-mode` aligned. The 3D scene keeps its asynchronous `mount`, `update`, `move`, `setActive`, and `destroy` contract.

Left and Right follow the camera controls in display order, including **Browse the cases**. In **New releases**, Up enters a three-row shelf of selectable covers. **Previous shelf** and **Next shelf** page through up to 240 distinct titles from the current selection. The accessible case grid remains available without WebGL. TV navigation advances one whole row at a time and reserves space for the fixed header and controller hints. Back from details restores the selected case. **Surprise me** uses local tastes and a runtime filter, with no archive changes from drawing a ticket.

Year shelves are session-only filters: All years, 1995–2005, 1990–1994, and 2006–2012. They apply to local titles, remote search, and discovery requests without writing viewing history. The default still spans 1990–2012 and orders the 1995–2005 group first. A receipt appears only after the existing successful persistence callback; it confirms the saved selection and does not imply PC acknowledgement, media availability, a payment, or playback progress.

Visual reference material includes the original store photographs in [Billboard / Retail Merchandiser, January 11, 2003, page 42](https://www.worldradiohistory.com/Archive-All-Music/Billboard/00s/2003/BB-2003-01-11.pdf#page=42), the interior photograph in a [2010 property listing, page 3](https://www.clarkisenhour.com/wp-content/uploads/Blockbuster-3-8-10.pdf#page=3), and the [dated 2007 rental-rack photograph by calaggie](https://www.flickr.com/photos/calaggie/1374646521/). These guide room proportions, shelf density, lighting, and signage; no reference photographs are bundled in the app.

## Store-to-library contract

`GosterVideoStore.mount({container, catalog, getState, getPoster, onTakeHome, onInspo})` returns `show()`, `hide()`, `refresh(catalog)`, `focusSearch()`, and `destroy()`. The optional 3D scene is mounted asynchronously. Semantic buttons and a title dialog remain usable when WebGL is unavailable.

The store derives catalog and search requests from [Cinemeta's official manifest](https://v3-cinemeta.strem.io/manifest.json). Both local and remote results require a known movie year within **1990–2012**; **1995–2005** sorts first. New metadata uses observed IMDb IDs, validates HTTPS artwork/source URLs, and never constructs unverified poster size variants. Existing titles retain their stable catalog IDs. New canonical IDs use `imdb-tt…`.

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

- Confirm store results exclude unknown years and films outside 1990–2012. Verify full title metadata and a real poster before saving.
- Take home a new title, reload, and confirm its metadata persists while its viewing state remains unmarked.
- Save a new title directly to Inspo, retaining independent watchlist/watching state and editable notes/tags.
- Confirm an unavailable consumer leaves the metadata queue pending, and a successful PC acknowledgement clears it without touching personal history.
- Round-trip existing archives, added catalog metadata, and optional Inspo fields; keep the original private backup.
- Retest Play, episode choice, actual audio selection, seeking, Continue Watching, Stop, TV navigation, and the PC's 3D graphics after merging.

UI preview checks do not replace local engine, physical-controller, TV-browser, or GPU verification. See the current test appendix in [PC.md](PC.md).

## Windows discovery checks

Run `node --test test/discovery-search.test.mjs` for bounded metadata handling, cancellation, identity preservation, trailer and credit validation, recommendations and vertical case movement. Run `node test/discovery-pc.mjs` with Chrome and ffmpeg installed for an isolated, repeatable trip through search, trailer and cast controls, Take home, Inspo, reload, Watchlist, Play and Stop. This test supplies synthetic metadata and a generated 1080p sample over loopback and discards its temporary library.

On Windows, headed Chrome rendered the store using hardware WebGL 2 on a 4K display at 150% scaling. The check covered camera movement, remote covers, pointer selection, and whole-case framing across three TV rows. A separate Chrome run used live Cinemeta metadata and verified movie and series trailer links, actor results, related titles, synthetic Continue Watching, added-title persistence and backup restoration. Pointer input exercised all six VIBE moods. Physical controller input was observed during the first navigation pass. Scripted standard gamepad input verified the corrected navigation, direct shelf selection, return to the same case, two distinct pages of 24 cases, the Surprise me ticket and runtime filter, VIBE navigation and opening the selected film, and saving and cancelling an Inspo note. A full post-change physical controller pass is still useful.

## Final pass on the Windows PC

Complete this pass in the existing checkout and record the observed result for each item. Preserve `.private`, `.runtime`, recovered exports, the current library, and playback progress. Compare the recovered selections, reactions, and notes against the user's existing baseline; never turn that baseline into a public seed or overwrite it with the empty public defaults.

1. **Update and restart.** Fetch and merge the integration commit from `main`, preserve local changes, then stop and restart the background host through the existing launcher. Refreshing the browser alone does not restart Node or load changed server modules. Confirm the running page and API are serving the new build.
2. **Exercise the complete loop.** Search GOSTBUSTERS, inspect a case, Take home, reload, and confirm the new metadata is available to the PC without changing its watching state. Save a separate title to Inspo, edit its note/tags, and verify independent persistence. Check existing history and resume positions again afterward.
3. **Verify graphics and controls on the actual display.** The cloud preview had WebGL disabled, so it verified the semantic store fallback, not the physical GPU's 3D scene. Check the rendered shelves, covers, camera movement, pointer selection, focus, and Back behavior on the PC. Keyboard navigation was exercised in preview; a physical controller still needs D-pad/stick, A/B/X/Y, shoulder-button, and Start testing from the normal six-foot viewing distance.
4. **Retest playback.** Verify fallback to 720p after higher tiers fail, compatible 4K selection, actual English/default and alternate audio tracks, available subtitles, source retries/mirrors, exact series episode selection, seeking, genuine Continue Watching, and Stop cleanup. Keep failures visible; do not silently reduce quality, change the episode/cut, or fabricate source availability. Use the existing host diagnostics to inspect buffering and cleanup.
5. **Measure and optimize.** Record actual frame rate/frame times, pointer-to-feedback behavior, active and idle CPU/GPU use, and memory during browsing, repeated shelf changes, playback, Stop, and return to idle. Test on the intended screen and hardware. Reduce render scale, texture pressure, scene detail, or animation work where measurements show a problem; preserve readable covers, input response, and the DOM fallback. No performance target is considered passed from a cloud screenshot alone.
6. **Use Blender only when it improves the assets.** If custom shelving, cases, or materials are needed, create and optimize them offline, export a compact static GLB, and test loading cost and licensing before adding it. Keep film cover images as remote runtime URLs on dynamic case materials, not baked into a model. The application must not require Blender to be installed or running during playback.

Finish with a concise acceptance report containing the build/commit tested, hardware/display, measured results, failures fixed, and any remaining limitations. Reproduce and fix failures before describing the PC experience as complete.
