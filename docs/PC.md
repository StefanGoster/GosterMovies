# GosterMovies on a Windows PC

Open **GosterMovies** from Windows Start or visit [the PC host](http://127.0.0.1:8080/). To install the per-user launcher and start the host automatically at sign-in, run `./tools/install-shortcuts.ps1 -StartAtSignIn` in PowerShell after installation with Chrome and the dev dependencies available. It generates the icon from the existing brand mark and compiles a small Windows launcher. The host runs while the PC is awake and starts no torrents on sign-in. Remove the background shortcut from the user's Startup folder to opt out. **GosterMovies.cmd** is still available.

## Watch

- Pick **Play** on Home or open a title. Series details let you choose the season and episode. The player starts with the latest unfinished episode when available, otherwise season 1 episode 1. It inspects the torrent file list and rejects ambiguous matches.
- **Auto** prefers compatible UHD releases, including Blu-ray and remux candidates. It tries 1080p and supported 4K before using 720p as a last resort within the retry budget. Select **720p**, **1080p** or **4K** to require that tier. Filenames are hints. FFprobe, browser decode capabilities, HDR support, delivery rate and displayed video dimensions determine eligibility. A cropped widescreen frame can qualify. The player rejects video below 720p.
- Open **Source filters** in title details for HDR10, HLG, Dolby Vision, SDR, Dolby audio formats and English-only selection. The host checks the actual picture and track together. **Clear filters & retry** restores Auto. Switching titles clears these filters.
- Check **Notify when ready** and allow Chrome notifications once on the PC. Leave the GosterMovies tab or app open while browsing. If Play becomes ready while hidden, it waits paused with the first picture ready. Click the alert to return, then press Play. A separate alert can report a completed preparation. Partial downloads and cancelled jobs do not count. The alert omits the title. The browser and Windows control whether it appears. Closing the tab stops alerts even when background preparation continues.
- The player rechecks the active display and browser each time. HDR10 and HLG require compatible 10-bit playback. Direct Dolby Vision requires the exact supported MP4 profile. Compatible HEVC profile 8.1 and 8.4 base layers can play as HDR10 and HLG respectively. The source audio filter describes the input track. An unsupported Dolby track can be converted to AAC stereo. Windows Dolby Access, browser decoding and Atmos output are separate capabilities.
- **Where to watch free** checks [WatchHub](https://watchhub.strem.io/manifest.json) for the selected IMDb identity only when clicked. It opens allowlisted free or ad-supported offers on provider sites. Availability, account requirements, edition and quality vary there. External streams do not inherit a PC resume position.
- Use **Source** to switch. Checked options include the latest check time. The player can retry a failed native stream through FFmpeg and try alternate sources. It asks before restarting a different or uncertain edition. A title with no eligible source remains unavailable.
- Audio selection is independent of quality. Auto prefers the main English track, followed by Russian and then the available default. English-only is a strict filter. **Audio** changes the actual selected track. Resume remembers the selected language for that title or episode. Matching UTF-8 WebVTT and SRT sidecars up to 1 MiB are available on demand. Embedded and image-based subtitles are outside this version.
- **Pause** keeps the current frame in memory and holds your playback session across app and tab switches. The paused picture is never saved to disk. Returning to a paused tab does not start playback. Press **Play** to continue. The PC releases a paused session after 15 minutes without any heartbeat if the browser crashes, sleeps or freezes completely. A live paused tab renews that window. Reloading or closing the page still releases playback. Run `npm run test:pause` with Chrome to exercise this behavior.
- Seek on the timeline, use **J / K / L** to go back, pause or go forward, and use **Stop** to release the stream. Continue Watching requires elapsed playback. The four manual viewing states remain independent.
- Direct peer connections expose your address and the requested torrent hash to other participants. Only use media you have permission to access. Source queries send the requested IMDb ID and episode to configured providers when you press Play or Prepare. Browsing and list sync do not initiate discovery.

## Install another copy

Use x64 Windows, Node.js 22.15 or newer, npm, and FFmpeg with FFprobe on PATH. The verified PC used Node 26.13.1, FFmpeg 8.1.1 and Chrome. In PowerShell from the checkout, run

```powershell
npm.cmd ci --ignore-scripts
& ./tools/install-engine.ps1
New-Item -ItemType Directory -Force .private | Out-Null
if (-not (Test-Path .private/config.json)) {
    Copy-Item tools/free-sources.json .private/config.json
}
```

The installer verifies the SHA-256 pins for [TorrServer MatriX.152](https://github.com/YouROK/TorrServer/releases/tag/MatriX.152) and compiles the Windows Job guard with the built-in .NET compiler. Shaka Player 5.3.8 is served from the locked local npm installation. Use `npm start` for a foreground host and Ctrl+C to stop that host. Do not run the separate Python preview on the same port.

### Preserve your history

Before moving origins, export the old browser list from GosterMovies. Keep the JSON outside your checkout. For a fresh host, run the import once **before opening the new site**, substituting the path of the exported file.

```powershell
node tools/import-history.mjs "C:\path\to\GosterMovies-Backup.json"
```

The importer validates all catalog IDs, writes an exact private pre-import copy, reads it back, imports and compares all records. It refuses to replace an existing PC library. Existing hosts can use the app's backup preview and recovery tools. The legacy browser keys are retained. The public defaults contain no personal selections.

The PC library lives in `.private/library.json`. Back up this file with the host stopped to preserve progress as well as selections. Browser edits carry per-title revisions. If a second device has changed the same title, sync pauses and the browser can export its copy before taking the newer PC selection. A stale playback revision cannot replace newer progress.

### Sources and devices

The free preset uses [Torrentio](https://torrentio.strem.fun/manifest.json), [Pipe](https://pipe.boringways.workers.dev/manifest.json), [Comet](https://cometfortheweebs.midnightignite.me/manifest.json), [Meteor](https://meteorfortheweebs.midnightignite.me/stremio/manifest.json) and [TorrentsDB](https://torrentsdb.com/manifest.json). It needs no debrid subscription. RuTracker and RuTor releases are identified within these results, with exact filename checks and duplicate transfers removed. The preset uses three public UDP trackers from [trackerslist](https://github.com/ngosang/trackerslist). Add-ons and trackers are independent third parties. You can remove or replace them in `.private/config.json` while the host is stopped. An empty configuration enables the catalog without external playback sources.

With `rutor: true`, after two failed or skipped options or no eligible results, Auto can also send one movie title and year query to [RuTor](https://rutor.info/). The host accepts only exact bilingual or canonical listings and rechecks the actual file. Series searches stay on the exact IMDb episode adapters. At the end of an unsuccessful search, **Search RuTracker** opens a separate browser search on request. Complete any sign-in or site checks in that tab. GosterMovies never accesses browser credentials or imports private search results.

The preset also enables `commons` for seekable, directly playable 1080p WebM renditions of [Night of the Living Dead (1968)](https://commons.wikimedia.org/wiki/File:Night_of_the_Living_Dead_(1968).webm), [Elephants Dream (2006)](https://commons.wikimedia.org/wiki/File:Elephants_Dream_(2006).webm) and [Big Buck Bunny (2008)](https://commons.wikimedia.org/wiki/File:Big_Buck_Bunny_4K.webm). Files are served by Wikimedia Commons. The links include creator credits and license details. Sources without strong cache validators can stream live only.

Each `addons` entry needs a name and an HTTPS `baseUrl`. Direct media URLs from an add-on require explicit `directHosts` entries. Provider-supplied redirects, trackers and command arguments are ignored. A trusted `sources` entry can bind a catalog `id`, optional numeric `season` and `episode`, a label and known cut to one `infoHash` or HTTPS `url`. The original catalog IDs remain stable. [IMDb title basics](https://datasets.imdbws.com/title.basics.tsv.gz) supplied the 252 verified ID mappings in `server/ids.json`.

The PC grants a session cookie on local launch and limits the app to 127.0.0.1 by default. This assumes a trusted PC. Other local users and applications can visit the local site. Optional second-device access uses a `tls` object in the private config with `host` (certificate hostname), `bind` (private interface address), numeric `port`, absolute `cert` and `key` file paths and a random `password` of at least 24 characters. Use a certificate trusted by the device and sign in as `goster`. Keep the engine port private. Never expose that port or the PC library to the internet.

### Prepare, resume and recover

**Prepare movie** or **Prepare episode** fetches the selected file. The background checkbox allows a job to continue for up to four hours after closing the tab while the host is awake. Otherwise the tab renews a short lease. Starting another preparation or pressing Play stops the old preparation. The **Cache & updates** menu shows selected-file progress, pending reservations, estimated wait when measured, retention and cancellation. **Clear cache** skips pinned files. Change retention from the default 30 days or keep until space is needed. Preparation never writes watch history.

The host keeps up to **30,000,000,000 bytes** of media under `%USERPROFILE%\GosterMovies-Cache`, with a 2 GiB disk reserve. A single writer accounts for unfinished blocks before committing them. It prunes expired files and evicts unpinned, completed and older entries first under pressure. An oversize release can only be partially prepared. A partial cache still needs the source. Progress, selections, notes and identity live separately in the private archive. The installed PC also leaves headroom for a **10 GB private data allowance** above the 2 GiB free-space floor. It grows on demand and covers regular files in `.private` and update snapshots. This soft allocation limits what the media cache may consume. It never caps or deletes your library. It does not preallocate disk blocks or reserve them against other applications. Browser buffer seconds and cache bytes are different measurements. A large cache cannot guarantee playback without stalls.

TorrServer's piece cache remains in RAM. This build retains verified ranges of the selected file separately because the engine's temporary piece lifecycle does not provide the required restart and global quota contract. File identity includes the verified torrent and selected file or an exact HTTP resource with a strong ETag. Reads check block digests. HTTP streams without validators can play without resumable caching. Complete files can be played with the source offline. Native streaming mirrors a bounded window. FFmpeg and progressive paths use the range cache directly.

Auto has a shared budget of up to 16 attempts and 150 seconds including recovery. An available batch can start after 350 ms while slower providers finish. One engine checks up to three torrent file lists together, allowing up to eight seconds when there are alternatives. It drops the other peers and checks that only the selected torrent remains before reading any media. An exact resume is checked separately. A torrent delivering no complete block gets a 9.5 second initial check. The automatic per-source maximum is 30 seconds. A manual source choice can recheck a skipped release and allows at least 35 seconds within the total budget. The optional private config object `playback` accepts `attempts` (1–32), `attemptMs` (1000–45000), `metadataMs` (1000–30000) and `budgetMs` (5000–300000). Stop or Back cancels recovery.

Ranking uses observed startup per release, delivery relative to bitrate, buffer, stalls, available peer data, compatible formats and cache availability. Metadata from multiple services can refer to the same torrent. A service name and seed count do not certify playback. The PC checks one media source at a time and may overlap two adjacent blocks of the same file. Transient TorrServer startup faults get one retry with fresh credentials, a fresh port and a verified fallback executable. A failed security check prevents use of that engine.

The source list restores recent results and check times after a refresh or host restart. The local health file retains up to 500 entries for 14 days. File and codec mismatches wait one day. Transient failures wait 10 minutes initially and up to an hour after repeats. Peer timeouts follow the same transfer across labels and display profiles, while codec failures stay device-specific. A completed local copy can play through a peer outage. Cancelling and mismatched resume points do not count as source failures.

If playback fails, note the short log ID. Find that ID in `.private/playback.log` or the previous 1 MiB rotation `.private/playback.log.previous.log`. Each JSON line records a UTC time and stage. These logs omit titles, URLs, filenames, torrent identifiers, tokens and raw exceptions. Keep them and the separate local source health database private. Run `npm run test:hdr` only with HDR active on the current display to test synthetic HDR10 and HLG, decoded frame transfer and audio tones.

**Continue Watching** prefers the previous exact episode and release. Track numbers are resolved again when changing files. A matching torrent/file identity or corroborated byte samples can avoid decoding. Length plus head and tail digests are sampled evidence, not a whole-file checksum. For other releases, local FFmpeg checks several recent visual anchors within a bounded region and rejects weak or ambiguous matches. Private compact hashes and scene-specific mappings are separate from the catalog. No frame images or audio clips are stored. Older progress may have no anchors. **Keep my place** leaves progress untouched. **Use approximate time** or **Start over** requires a choice. Progress changes only after playback.

### PC application updates

Use **Cache & updates → Check for updates**. The local host also checks the trusted repository at launch and every six hours. **Update and restart** waits for an idle player. Automatic application is an explicit preference. Only a verified descendant on upstream main can advance this build. A feature branch ahead of main stays installed. Diverged work needs integration. The updater stages and tests an immutable commit, checks dependencies and pinned engines, validates compatibility on a copy, takes a private snapshot, checks restarted assets and rolls back on failure. Avoid editing the checkout mid-update. Local changes block replacement. This is independent of refreshing a provider.

### Buffering and cleanup

One session owns one torrent engine. The guard sets a **512 MiB engine job limit** separate from a **96 MiB torrent piece cache**. In-flight pieces may briefly exceed the piece target. The browser, Node and FFmpeg have their own memory usage. TorrServer starts with disk storage, preload and uploading disabled. Its admin API uses fresh credentials on loopback. A local process knowing the engine port and torrent hash may still read the upstream stream. The browser gets only short-lived broker routes.

Compatible single-track MP4 streams support direct range requests. Multi-track Matroska can use native HLS. The FFmpeg path copies video, preserves compatible AAC and converts incompatible audio to stereo AAC. FFmpeg pushes transport segments into an in-memory HTTP endpoint with backpressure and a 96 MiB per-segment limit. The playlist uses nominal six-second seek ranges. The browser follows the actual media timestamps and keeps 24 seconds behind the playhead on this path to protect long keyframe intervals. Run `npm run test:timing` for a disposable irregular-keyframe HEVC test with E-AC-3 and seeking. There is no video transcoding profile.

Media responses use `no-store`. Stop, failure or a lost heartbeat for 45 seconds releases the session. The player also stops after a long pause. Windows closes the engine job on broker exit. Startup removes abandoned engine session directories. The `.runtime` folder retains executables and GStreamer libraries. Preferences and progress remain private. The separate managed cache survives ordinary stops. These application settings do not control Windows paging.

## Historical PC baseline before persistent caching

The results in this section came with the working PC implementation at commit `ed5c4ca95a0755637fd2c75da451f4ad237eba09`. They describe that Windows baseline; the later interface merge still needs the final local checks in [UI-HANDOFF.md](UI-HANDOFF.md).

Run `npm test`, `npm run test:sync` and `npm run test:pc` from the installed checkout. Tests use disposable data and private loopback peers. The PC browser test requires Chrome. The optional HTTPS test uses OpenSSL from Git for Windows.

| Check | Observed result |
| --- | --- |
| Automated suite | 19 passed, including wrong years, misleading file indexes, unsupported formats, stale revisions, TLS authentication, cache eviction, and crash cleanup |
| Live add-on discovery | Both providers returned torrent hashes for a public-domain title. Public peer delivery was not tested. |
| Real local BitTorrent | A hash-only magnet fetched metadata from a private peer. The player selected the smaller S01E02 over S01E01 and decoded 1920 × 1080 in Chrome. |
| Audio and seeking | English was the second track. Browser measurements were 879 Hz for English and 439 Hz after switching to French. Playback advanced after a jump to 32 seconds and continued across a source switch. |
| Quality and recovery | Unreachable URLs and mislabeled 480p video were rejected. Independent checks played 720p in English and 1080p in Russian when English was unavailable. Spanish-only 1080p played with its actual language. Auto chose 3840 × 2160 over 1080p and playback continued after a seek to 7 seconds. |
| Native and fallback | Native HLS preserved encoded H.264 image data. Fragmented MP4 was unsupported by native HLS and played directly. The FFmpeg bridge served the alternate MKV without writing media segments. |
| Sync and stop | Three isolated Chrome profiles exercised sync, conflicts and recovery. No test sessions, active peer connections or media files remained after Stop. Separate tests covered missed heartbeat and abrupt exit. |

Public swarm throughput, physical controllers, TV browsers and another physical device are unverified. The catalog is curated locally. Updating artwork and metadata does not require a torrent job.

## Integrated interface verification

The combined UI and PC source passed `npm test` in the Linux workspace: **50 tests, 45 passed, 0 failed, 5 skipped**. The skipped checks need the Windows engine/native HLS installation or the optional Windows TLS setup. The earlier Windows baseline results above are separate from this run.

The integration tests use disposable libraries and synthetic selections. They cover the redesigned assets served by the authenticated PC host, durable registration of a new title, unchanged existing watching history, independent Inspo notes/tags, backup round trips, stale-tab conflicts, and canonical identities reaching the existing playback resolver. A custom title is not acknowledged before its metadata reaches the PC. Protected Inspo fields are sent immediately after an older snapshot omits them, and the save label waits for the PC acknowledgement. These tests do not read the user's recovered archive.

Browser checks exercised Home, Tonight's duration filter and Not tonight replacement, nested title dialogs, Inspo persistence after reload, GOSTBUSTERS search, Take home and reload, and the TV on-screen search keyboard. Remote covers loaded at their recorded native resolution. The artwork map contains **241 verified TMDB originals out of 252 catalog titles**, including all featured Home titles and all series; the other titles retain their existing artwork. Covers remain remote references. The PC's fixed-provider artwork bridge supplies compatible textures for newly discovered titles without writing covers to disk.

The cloud browser had WebGL disabled, so the accessible store shelves were checked there; the actual 3D room still needs a visual GPU check on the PC. Physical controller behavior, current public-source throughput, actual 1080p/4K playback, and multi-device access also need the local acceptance pass. Follow [UI-HANDOFF.md](UI-HANDOFF.md) to preserve the recovered library, restart the host, verify these paths, and measure performance on the intended screen. Blender is optional for improving store assets and is not an application runtime dependency.

## Compact interface and video-store polish verification

The final source pass ran `npm test`: **52 tests, 47 passed, 0 failed, 5 expected platform-dependent skips**. Host integration checks include the added store stylesheet, original brand SVG routes, and the correct SVG MIME type. The eight focused store checks include exact era boundaries and restoring a selected case after the shelves are re-rendered. Preview checks exercised compact desktop and TV presentation, the 1990–1994 shelf, title details, Take home, receipt confirmation, and keyboard focus returning to the saved case. The primary action's dark-blue background and readable cream text were checked after the final cascade fix. Verified full title metadata retains an already-resolved canonical ID and its curated year/description.

The [reliability requirements](PLAYBACK-RELIABILITY.md) supersede the old removal-on-Stop behavior. Use `npm test`, `npm run test:pc`, `npm run test:sync`, `npm run test:prepare`, `npm run test:pad` and `npm run test:discovery` for isolated regressions. Install Chrome, FFmpeg, Node dependencies and the Windows engine first. These tests do not establish current third-party availability.

### Timing and source selection regression checks

- On one Windows PC fixture, a missing file list followed by the wrong episode and a correct peer took 4.15 seconds to the first verified 64 KiB with sequential checks. The three-list check took 1.37 seconds under the same conditions with one worker. Neither rejected peer supplied media bytes. Real swarms vary.
- With a generated 23.976 fps HEVC clip and irregular keyframes, the old player skipped forward three times after startup over 98 seconds. Following media timestamps avoided all three jumps. The 4K regression includes a seek to 42 seconds, checks for unrequested jumps and control wakeups, and verifies shutdown.
- The pause test compares a nonblank frame and the saved position across two dropped heartbeats. It changes tabs in Chrome and simulates the visibility event when headless tabs both remain visible.
- Run `npm test` and the `test:pc`, `test:timing`, `test:pause`, `test:prepare`, `test:pad`, `test:sync`, `test:notifications`, `test:discovery` and `test:hdr` scripts. The timing fixture uses NVENC for 4K where available and supports `--software` for 1080p.
