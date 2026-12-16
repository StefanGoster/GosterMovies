# GosterMovies

A personal movie and television library with an Apple TV-inspired layout, subtle crimson accents, and a focused experience for a large screen.

The curated catalog contains **252 titles: 236 films and 16 series**. Posters load from remote sources, and each entry includes a spoiler-free story reminder, cast, recognition cues, and source links. The current catalog app is plain HTML, CSS, and JavaScript: no package installation, build step, server account, or provider API key is required.

## Features

- A Netflix-style **Home** screen for browsing the collection through a cinematic landing view and discovery shelves.
- Detailed title views, search, and filters for films and series.
- Four viewing states: **Watched**, **Possibly watched**, **Not watched**, and **Not sorted yet**.
- A watchlist, **Liked / Okay / Disliked** reactions, and personal notes. Personal reactions stay hidden until **Reveal my rating** is selected.
- **For You** ordering combines personal reactions, theme fit, and editorial curation. It does not represent external rating aggregates.
- TV Mode with visible focus, keyboard navigation, controller support, and an on-screen search keyboard. Controller availability depends on the browser and device.
- JSON backup import/export, validation, and recovery from saved checkpoints.
- A Windows playback host with an embedded Shaka player, automatic torrent and episode selection, alternate sources, and separate Continue Watching progress.
- PrimeWire title-search links remain available in the static catalog.

## Play on the PC

On an installed PC, double-click **GosterMovies.cmd** to open [GosterMovies](http://127.0.0.1:8080/). Select a title and press **Play**. For a series, check the season and episode in its details. Auto prefers compatible 4K and requires at least 1080p. The player offers available audio tracks, matching text subtitles and alternate sources.

See [PC setup and verification](docs/PC.md) for first installation, history transfer, source configuration and test coverage. Use sources you have permission to stream. Direct BitTorrent connects to peers and exposes your network address to the swarm.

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

## Your list and backups

The static catalog stores viewing states, reactions, notes and watchlist selections in the current browser profile. The PC version synchronizes these selections with a private local library and keeps playback progress separate. Public defaults start with every title unsorted. Export a backup from your old address before moving to a new one.

Keep the same origin when reopening the app. The scheme, hostname, and port identify the browser's storage: `localhost:8080`, `localhost:8081`, and a hosted domain each have separate histories. Export a JSON backup before changing browsers, profiles, devices, or site addresses, or before clearing browser data. Import that backup at the new address to transfer your list.

The persistence layer validates imported data and maintains migration and pre-import recovery copies. An existing version 1 archive is read and migrated without deleting or overwriting its original storage keys. The legacy `stefan-film-archive` schema and storage-key names remain internal compatibility identifiers; renaming them would disconnect existing saved lists.

## Source layout

| Path | Purpose |
| --- | --- |
| `dist/index.html`, `dist/styles.css` | App structure and presentation |
| `dist/app.js`, `dist/tv.js` | Catalog interface and TV controls |
| `dist/data.js` | Curated public catalog and remote artwork references |
| `dist/state.js`, `dist/store.js` | State validation, migration, saving, and recovery |
| `dist/personal-updates.js` | Empty public update template; no seeded personal history |
| `catalog-provenance.json` | Metadata, description, and poster-source provenance |
| `dist/playback.js`, `dist/host.js` | Shaka player controls, real progress and PC sync |
| `server/` | Browser API, source selection, private library, media bridge and engine guard |
| `tools/`, `test/` | Host installation, launcher, private import and PC tests |
| `docs/STREAMING-PLAN.md`, `docs/PC.md` | Playback design and tested setup |

Personal backups, credentials, hosting metadata, and downloaded posters are excluded from this repository. Poster images and referenced material remain the property of their respective rights holders; the repository stores remote image URLs rather than image assets.

## Project status

The Windows PC host supports one active stream. The catalog works without a host. External source availability varies, and a second physical device needs a trusted HTTPS connection to the PC.

This project has no open-source license yet; source rights remain reserved by their owners. It is not affiliated with Apple, PrimeWire, or any streaming service.
