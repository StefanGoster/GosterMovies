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
- PrimeWire title-search links. A playback or streaming backend is not implemented.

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

## Preview locally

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

Viewing states, reactions, notes, and watchlist selections are stored **locally in the current browser profile**. There is no account system or cloud synchronization. This public version starts with every title unsorted and contains no personal viewing history.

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
| `docs/STREAMING-PLAN.md` | Proposed subscription-free playback architecture and implementation handoff |

Personal backups, credentials, hosting metadata, and downloaded posters are excluded from this repository. Poster images and referenced material remain the property of their respective rights holders; the repository stores remote image URLs rather than image assets.

## Project status

Home, catalog browsing, and local lists are the implemented app. Automatic source discovery, torrent playback, an embedded player, and cross-device synchronization are **planned, not implemented**. The [streaming plan](docs/STREAMING-PLAN.md) describes a self-hosted engine and the setup still required; it does not require a debrid subscription.

This project has no open-source license yet; source rights remain reserved by their owners. It is not affiliated with Apple, PrimeWire, or any streaming service.
