# Subscription-free playback plan

**Status: implementation handoff, not a working streaming feature.** GosterMovies currently provides the catalog, Home, local lists, and search links. No torrent engine, embedded player, source resolver, or device synchronization has been installed or connected.

The target is a **Windows PC acting as the personal streaming host**, with automatic source selection and playback inside GosterMovies. No paid streaming or debrid service is required. The PC must stay on and reachable while another device watches; this does not provide an always-on cloud server when the PC is off.

## 1. Components and responsibility

Use **TorrServer as the first engine candidate**. Its official project documents a Windows executable, torrent caching and HTTP streaming, an API, and local or remote operation. Confirm a pinned release's buffering and cleanup behavior on the actual PC before adopting it. [TorrServer documentation](https://github.com/YouROK/TorrServer)

Keep the catalog independent of the engine through a small authenticated backend:

```mermaid
flowchart TD
    App["GosterMovies"] --> Broker["Playback broker"]
    Broker --> Sources["Source adapters"]
    Sources --> Engine["PC torrent engine"]
    Engine --> Choice{"Browser compatible?"}
    Choice -->|Yes| Player["Shaka player"]
    Choice -->|Conversion needed| Convert["Native HLS or FFmpeg"]
    Convert --> Player
    Player --> Progress["Private progress store"]
    Progress --> App
```

The broker owns source matching, session lifecycle, capability checks, and temporary playback URLs. Engine credentials or indexer keys stay on the PC, outside browser code, localStorage, logs, and Git. The browser receives an opaque playback session, not the engine's administrative credentials. Register adapters explicitly, validate their responses, and restrict backend fetch destinations; an addon response must never become executable application code or an arbitrary shell command.

## 2. Automatic sources and episode selection

Add verified external movie/series IDs beside existing catalog IDs. Preserve the existing IDs because saved lists depend on them. A play request carries media type, canonical ID, year, and explicit season/episode when applicable. Require a strong identity match; ambiguous remakes, cuts, and episode packs must not autoplay.

Implement configurable **Stremio-protocol source adapters**, with an optional Torznab indexer adapter. Stremio's protocol separates catalog metadata from stream responses. Its stream objects can identify a direct URL or a torrent hash and file index; IMDb series video IDs use `seriesID:season:episode`. A missing torrent file index defaults to the largest file, so the broker must inspect the file list and select the exact episode. [Protocol](https://github.com/Stremio/stremio-addon-sdk/blob/master/docs/protocol.md), [stream objects](https://github.com/Stremio/stremio-addon-sdk/blob/master/docs/api/responses/stream.md), [episode requests](https://github.com/Stremio/stremio-addon-sdk/blob/master/docs/api/requests/defineStreamHandler.md)

After initial configuration, normal use should be **select title → Play**. Discovery, matching, buffering, and source selection run automatically. If no matching source works, show a clear unavailable state and alternatives; never substitute another title or claim a source is ready without checking it.

## 3. Stream-only buffering

The application must receive media into **bounded temporary buffers**, then discard it. It must not create a permanent movie collection.

- Configure `UseDisk=false` and leave `TorrentsSavePath` empty. TorrServer's settings and piece-storage code support memory-backed pieces. Verify the pinned release's configuration and filesystem activity. Its cache setting is not a guarantee about total process memory; enforce a session limit and test a separate memory budget. [Settings](https://github.com/YouROK/TorrServer/blob/master/server/settings/btsets.go), [piece storage](https://github.com/YouROK/TorrServer/blob/master/server/torr/storage/torrstor/piece.go)
- Fetch pieces needed for playback and bounded look-ahead. Do not prefetch complete files, episodes, or the entire catalog. A fully watched title will have transferred its media over time, but should not remain as a stored movie.
- Keep conversion segments and extracted subtitles ephemeral and bounded. Prefer memory-backed output; any required temporary disk mode must be explicit, with a size limit and cleanup policy.
- Stop the torrent session and conversion workers on Stop, timeout, or failure. Release buffers, remove temporary segments, and clean abandoned session artifacts at startup after a crash. Do not leave background downloads running after playback ends.
- Persist only small application records such as preferences, source configuration, and resume position. Never put media into the app's offline cache or Git repository.

These are implementation acceptance requirements. No RAM-only or cleanup behavior has been tested on the intended PC yet.

## 4. Quality, alternatives, and recovery

| Selection | Required behavior |
| --- | --- |
| **Auto** | Maintain a 1080p minimum; prefer verified 4K Blu-ray or 4K remux sources when available and supported by the device, network, and host. |
| **1080p** | Choose a compatible 1080p source/output explicitly. |
| **4K** | Require a compatible 4K source/output; report unavailable rather than silently reducing resolution. |

Apply the floor to actual playback, including conversion output and adaptive renditions. Account for aspect ratio when classifying cropped widescreen files. A filename's resolution or remux label is a discovery hint, not proof. Inspect dimensions, video/audio codecs, HDR requirements, available languages, and throughput before presenting a source as compatible. Do not upscale a lower-resolution source to satisfy the minimum.

Within those constraints, prioritize local buffered availability, a healthy connection, English or multiple audio tracks, browser compatibility, and reliable source metadata. Show alternative sources with their last checked availability and relevant format details. Reported peer counts or an indexer's cached result do not establish current mirror health; check actual startup and sustained delivery.

Use bounded retries, refresh stale playback sessions, and try the next eligible source automatically. Preserve position only when the same episode and cut/timeline are verified. If the edition is different or uncertain, ask for a source choice instead of blindly applying a timestamp. Never silently fall back to 720p, loop indefinitely through broken mirrors, or promise real-time 4K transcoding on untested hardware.

## 5. Player, audio, and conversion

Integrate a pinned **Shaka Player** release with TV-friendly focus and controls for seeking, audio, subtitles, and quality. Shaka supports browser HLS/DASH playback and configurable language/quality controls. Verify the selected release's APIs rather than copying configuration from newer development docs. [Player overview](https://shaka-project.github.io/shaka-player/docs/api/tutorial-welcome.html), [UI controls](https://shaka-project.github.io/shaka-player/docs/api/tutorial-ui-customization.html), [upgrade guide](https://shaka-project.github.io/shaka-player/docs/api/tutorial-upgrade.html)

Probe tracks before playback. Prefer English audio **only when an English track exists**; show the actual selected language otherwise. Preserve manual language choices and expose every supported available track. Subtitle choices must match the selected episode and cut; unsupported image subtitles need a deliberate conversion strategy, not a falsely working menu.

Serve compatible media directly. First test TorrServer's optional GStreamer build, which documents native HLS remuxing and transcoding; adopt it only after verifying buffering, seeking, and audio selection on the PC. [Native HLS](https://github.com/YouROK/TorrServer#features)

Use an FFmpeg bridge only where needed: remux supported streams without re-encoding and transcode only incompatible tracks. Its stream-copy mode preserves encoded streams, and its HLS muxer produces playlists and media segments. Benchmark the host before enabling conversion profiles. [FFmpeg stream copy and selection](https://ffmpeg.org/ffmpeg.html#Streamcopy), [HLS output](https://ffmpeg.org/ffmpeg-formats.html#hls-2)

## 6. Devices, history, and catalog updates

First serve the app and authenticated playback API from one stable PC-hosted origin. Enable another device through an authenticated, encrypted connection to that host; verify browser security and certificates. Keep engine administration private. Outside-home access needs a configured private network or secure gateway, adequate upload bandwidth, and the PC awake. No free hosted relay or universal TV-browser compatibility is assumed.

Add a private host-side state store for cross-device synchronization. Before migration, export the existing list; preserve legacy storage keys, explicit viewing states, reactions, notes, and bookmarks. Merge by stable catalog ID with revisions so an older device cannot erase newer changes. The public repository must retain empty history defaults.

Store playback progress separately, including episode, cut, position, duration, and revision. **Continue Watching appears only after actual player progress.** Saving a title, opening details, or resolving a torrent must not create progress or mark it watched.

Refresh metadata in the background without changing personal state. Resolve source availability and fresh playback sessions on demand; a catalog refresh must not start torrent jobs.

## 7. Local Codex handoff

Code can be developed in this repository. Installation and end-to-end validation require a **local Codex session or equivalent access on the Windows PC**; this cloud workspace cannot install services on that computer.

1. Clone the repo on that PC. Install the pinned engine and backend dependencies; test native HLS before adding FFmpeg as a fallback. Configure loopback access and RAM-first buffering. Check memory, codec support, and conversion performance.
2. Build the broker, ID mapping, configured source adapters, exact file selection, and session cleanup. Validate with known sample media and inspect disk activity.
3. Add Shaka, language/quality menus, source alternatives, and bounded recovery. Test 1080p, supported 4K, missing English, seeking, failed peers, and changed cuts.
4. Add authenticated device access and state synchronization. Test restart/crash cleanup, stale-device conflicts, genuine resume behavior, and preservation of existing lists.

Completion requires demonstrated stream-only cleanup, correct title/episode matching, the quality floor, actual audio selection, and playback on the intended devices. Until then, the shipped app remains the catalog and Home experience.
