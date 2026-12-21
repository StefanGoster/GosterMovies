# GosterMovies

A personal movie and television library with an Apple TV-inspired layout, subtle crimson accents, and a focused experience for a large screen.

The starting catalog contains **367 titles: 333 films and 34 series**, with story reminders, cast, recognition cues, and source links. The catalog interface runs as plain HTML, CSS, and JavaScript. The Windows PC host adds playback, episodes, a private library, real resume progress, and an offline mode with saved films and a survival guide. Covers and backdrops load from remote URLs; image assets are not bundled into the repository.

## Features

- A cinematic **Home** with real landscape artwork, focused title details, and discovery shelves.
- Four **Daily picks** rotate on a fresh visit and at local midnight. **New picks** refreshes the group immediately. Browsing and returning Home keeps the current selection.
- Open **… → Choose a look → Worlds** for [ten full-page Three.js looks](docs/WORLDS.md). Try **Drift** for floating DVDs. Scroll past the daily picks, search for a film and open its cover to see how the world changes.
- Under **3D looks**, explore the [ten interactive Home layouts](docs/THREE-LOOKS.md). Drag the artwork or select a numbered title. Select the front cover for details. The arrows beside the look name compare layouts with the same picks. Select the name for the full chooser, then **Classic** for Cinema, Parallax or any earlier layout. Each browser remembers its own choice.
- Select **… → Choose a look → Parallax** to browse a coastal gallery at dusk. Tap a spine or use the D-pad and confirm to bring a film forward. The PC website uses WebGL2 for the gallery, cases and reflections, with a CSS shelf as fallback. The look stays on this device and respects reduced motion. Choose **Cinema** to return to the original layout.
- During playback, open **Picture** (sliders) and choose **iPad Air M2** for Fill, light sharpening and a small contrast and saturation lift. Fill crops edges. Fit shows the entire picture. **Night** dims and warms the picture. **HDR-like** simulates contrast on SDR. Adjust sharpness separately. **Reset** restores Original, Fit and no sharpening. The browser remembers your choice locally. Source files, saved shots and playback quality settings are unchanged.
- HDR and unidentified sources bypass colour and sharpness filters. On touch devices with adjustments enabled, Full screen tries to keep the custom player. Native video fullscreen and picture-in-picture use system rendering. Use the inline player if your browser drops the effects, and try Off for sharpness if playback stutters.
- **VIBE** offers six interactive cloud moods, personalized film picks and a one-click route to title details. Select **Another pick** for more options.
- **Surprise me** in the video store turns a time limit into a mystery rental. Browse directly on the 3D shelves or switch to the accessible grid. Open titles to find trailers, cast credits and similar films.
- **Tonight** helps narrow a choice by mood and available time. Film time filters use verified runtimes; unknown durations stay out of timed results.
- **GOSTBUSTERS** is a virtual video-rental store with real cover cases, movie aisles, and search. Its collection stays within **1990–2012**, with **1995–2005** first. A 3D room is available where WebGL works, with accessible cover shelves as a fallback. The room fills the window: choose a spot, drag to look, or use **Walk around** with a keyboard and mouse, a controller or a touch stick.
- **Take home** adds a discovered title's metadata to the library and saves it for later. **Save for Inspo** can add a title directly to inspiration. Neither action marks a title watched or starts a torrent.
- **Inspo** keeps creative references, notes, and tags for lighting, style, composition, world/mood, sound, and reel ideas independently of viewing history.
- Detailed title views, search, and filters for films and series.
- Four viewing states: **Watched**, **Possibly watched**, **Not watched**, and **Not sorted yet**.
- A watchlist, **Liked / Okay / Disliked** reactions, and personal notes. Personal reactions stay hidden until **Reveal my rating** is selected.
- **For You** ordering combines personal reactions, theme fit, and editorial curation. It does not represent external rating aggregates.
- TV Mode with visible focus, keyboard navigation, controller support, and an on-screen search keyboard. Controller availability depends on the browser and device.
- JSON backup import/export, validation, and recovery from saved checkpoints.
- A Windows playback host with an embedded Shaka player, automatic torrent and episode selection, alternate sources, and separate Continue Watching progress.
- PrimeWire title-search links remain available in the static catalog.

## Play on the PC

On an installed PC, double-click **GosterMovies.cmd** to open [GosterMovies](http://127.0.0.1:8080/). Select a title and press **Play**. For a series, check the season and episode in its details. Auto prefers compatible 4K, then 1080p, with 720p as a fallback. Audio defaults to English when available, followed by Russian. The player offers available audio tracks, matching text subtitles and alternate sources.

See [PC setup and verification](docs/PC.md) for first installation, history transfer, source configuration and test coverage. Use sources you have permission to stream. Direct BitTorrent connects to peers and exposes your network address to the swarm.

When integrating this UI into an existing PC checkout, follow [UI handoff](docs/UI-HANDOFF.md). Preserve the working server, player, episodes, private library, and playback progress. The PC host registers new catalog metadata through its local authenticated API; a metadata addition is separate from pressing Play.

The PC version now includes bounded retries and private source history, **Prepare movie** and **Prepare episode**, a managed 90 GB cache with optional Saved for Later and next-episode downloads, home HTTPS access, scene-aware resume, and an idle-only updater. Open **Cache & updates** from the library menu. External availability still varies. See [Windows setup and operation](docs/PC.md) and the [acceptance requirements](docs/PLAYBACK-RELIABILITY.md).

## Recommended TV setup and controls

Turn **TV Mode on**, enter **full screen**, and choose **For You**. Use a compatible browser and a controller with standard gamepad mapping.

| Input | Action |
| --- | --- |
| D-pad or left stick | Move focus |
| A | Select |
| B | Back / close |
| X | Bookmark |
| Y | Open search |
| LB / RB | Previous / next shelf |
| Start | Toggle TV Mode |
| Arrow keys / Enter / Escape | Keyboard navigation / select / back |

Keyboard navigation has been checked. A physical controller has not been tested here.

## Preview the static catalog only

Install Python 3, open a terminal in this repository, and start a static server.

**Windows**

```powershell
py -m http.server 8080 --directory dist
```

**macOS or Linux**

```bash
python3 -m http.server 8080 --directory dist
```

Open [http://localhost:8080](http://localhost:8080). Internet access is needed for remote artwork and external search links. Any static web host can serve the contents of `dist`.

A static hosted Site runs the browser interface and keeps its own history at that origin. It cannot run the Windows engine. New-title metadata can remain in the local handoff queue until a consumer is connected or the library is transferred to the PC. The app does not contact a private PC address without a configured host integration.

## Your list and backups

The static catalog stores viewing states, reactions, notes, watchlist selections, and Inspo in the current browser profile. The PC version synchronizes these selections with a private local library and keeps playback progress separate. Added catalog metadata is included in normal backups. **Public defaults start with every title unsorted and contain no personal history.** Export a backup from the old address before moving to a new one.

Keep the same origin when reopening the app. The scheme, hostname, and port identify the browser's storage: `localhost:8080`, `localhost:8081`, and a hosted domain each have separate histories. Export a JSON backup before changing browsers, profiles, devices, or site addresses, or before clearing browser data. Import that backup at the new address to transfer your list.

The persistence layer validates imported data and maintains migration and pre-import recovery copies. An existing version 1 archive is read and migrated without deleting or overwriting its original storage keys. The legacy `stefan-film-archive` schema and storage-key names remain internal compatibility identifiers; renaming them would disconnect existing saved lists.

Inspo's optional fields remain compatible with existing version 2 archives. A separate inspiration copy protects them from older tabs that do not understand the new fields. Keep recovered archives and private PC library files outside Git; an empty public default must never replace an existing personal list.

## Source layout

| Path | Purpose |
| --- | --- |
| `dist/index.html`, `dist/styles.css` | App structure and presentation |
| `dist/app.js`, `dist/tv.js` | Catalog interface and TV controls |
| `dist/discovery.js`, `dist/discovery-data.js` | Discovery choices, verified runtimes, and remote landscape references |
| `dist/video-store.js`, `dist/video-store-3d.js`, `dist/store-surfaces.js`, `dist/store-finish.js` | GOSTBUSTERS browsing, safe remote metadata, and optional 3D shelves |
| `dist/catalog.js` | Added-title metadata and the local PC handoff queue |
| `dist/data.js` | Curated public catalog and remote artwork references |
| `dist/state.js`, `dist/store.js` | State validation, migration, saving, and recovery |
| `dist/personal-updates.js` | Empty public update template; no seeded personal history |
| `catalog-provenance.json` | Metadata, description, and poster-source provenance |
| `dist/playback.js`, `dist/host.js` | Shaka player controls, real progress and PC sync |
| `server/` | Browser API, source selection, private library, media bridge and engine guard |
| `tools/`, `test/` | Host installation, launcher, private import and PC tests |
| `docs/STREAMING-PLAN.md`, `docs/PC.md` | Playback design and tested setup |
| `docs/UI-HANDOFF.md` | UI integration, new catalog registration, and storage compatibility |

Personal backups, credentials, hosting metadata, and downloaded posters are excluded from this repository. Poster images and referenced material remain the property of their respective rights holders; the repository stores remote image URLs rather than image assets.

## Project status

The Windows PC host supports one active stream. The catalog works without a host. External source availability varies, and a second physical device needs a trusted HTTPS connection to the PC.

Cinemeta's [official manifest](https://v3-cinemeta.strem.io/manifest.json) supplies the store's catalog/search contract. Metadata is validated before adding a title; absent or out-of-era years are rejected. The 3D experience depends on browser graphics support. The hosted preview used the semantic cover-shelf fallback because WebGL was unavailable there; physical-controller and PC graphics checks remain part of local setup.

This project has no open-source license yet; source rights remain reserved by their owners. It is not affiliated with Apple, PrimeWire, or any streaming service.
