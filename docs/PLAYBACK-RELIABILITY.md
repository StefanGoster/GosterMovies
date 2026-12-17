# PC playback reliability handoff

**Acceptance requirements.** See [PC operation and tests](PC.md) for the feature branch implementation. The reported error, “Source unavailable or episode ambiguous. Try another source.”, is not resolved by the interface redesign. Some real titles already play successfully; preserve that known-good behavior and use successful cases as regressions alongside failing cases. Investigate the actual failure before changing source ordering or increasing retries.

**Latest requirement: downloads are explicitly allowed.** The application should automatically fetch, prebuffer, resume, retain, and evict its own media cache within **90 GB (90,000,000,000 bytes)**. The user wants to leave and return without manually managing torrent files, downloads, or deletion. This persistent bounded disk-cache requirement supersedes the earlier RAM-only and delete-on-Stop preferences. It is a requested PC implementation change, not a claim that the current release already provides it.

Work in the existing Windows checkout on **`codex/playback-reliability`**. Fetch the latest integrated `main`, preserve intended local changes, and retain the new interface. Keep `.private`, `.runtime`, recovered archives, the active library, and resume history intact. Do not reseed personal state. Keep diagnostic files and source-health records private; commit code and synthetic tests only.

## 1. Reproduce and identify the failing stage

Start with the existing [broker](../server/broker.mjs), [source adapters](../server/sources.mjs), [engine](../server/engine.mjs), and [player](../dist/playback.js). Reproduce representative failures on the actual PC, including a film and a specific series episode. Capture one correlated attempt trace from Play to the final outcome. Report the concrete cause; a generic catch must not label every failure “episode ambiguous.”

| Stage | Evidence to capture |
| --- | --- |
| Provider request | Provider name, response status, timeout, result count, and response-validation failure; redact tokens and credentials. |
| Identity and candidates | Canonical/IMDb identity, requested year or season/episode, normalized release identity, deduplication and rejection reasons. |
| Torrent startup | Engine availability, metadata acquisition, file-list readiness, connection/startup timings, and the actual timeout or engine error. |
| File selection | Explicit file index or exact episode match, candidate files, and why a match is unique or ambiguous. Never silently choose the largest file in an episode pack. |
| Probe and delivery | Dimensions, codecs, audio/subtitle languages, direct/remux/transcode decision, first-byte time, delivery failure, and worker cleanup. |
| Browser playback | Player error category, media load, first frame, sustained progress, stalls, audio selection, and cancellation. |

Use stable error codes and concise user-facing stages. Preserve the detailed local cause for diagnosis. A rejected candidate, empty provider response, failed swarm, unsupported codec, local worker fault, and user cancellation need distinct handling.

## 2. Verify free sources and choose eligible candidates

Audit the currently configured subscription-free adapters against their live manifest/protocol and actual responses. Confirm that each supports the requested movie or episode and still returns usable candidates. Provider existence, a seed count, or a successful metadata response does not establish that playback works. Do not add a paid/debrid dependency or invent an endpoint.

Normalize and deduplicate equivalent torrents/files across providers so retries do not revisit the same failing content through several labels. Keep provider provenance and exact content identity. Use **720p only as a fallback** after higher tiers fail. Auto should prefer compatible 4K Blu-ray/remux candidates when the host, browser, network, and available tracks support them. A filename is a hint: verify resolution, codec, audio, and throughput. Show the verified resolution and reject anything below 720p. Audio preference is independent, with English first and Russian second.

Rank eligible candidates using observed reliability and present capabilities. Prefer English audio only when a real English track exists; keep manual quality/language choices meaningful. Unknown candidates start with unknown health, not fabricated positive scores. Recheck stale availability and expose a usable source chooser if automatic attempts are exhausted.

### Backend delivery ranking and buffer control

For actual HTTP mirrors, rank backend-observed connection time, time to first byte, sustained throughput, jitter, buffer runway, and recent successful playback. Geographic distance is only a secondary signal or tie-breaker when supported by trustworthy information; do not invent IP geolocation or call an unmeasured server “closest.” Torrents are peer swarms, not a single media server. Tracker proximity does not establish where media comes from. Use peer/swarm telemetry only when the engine actually exposes it; otherwise mark those measurements unavailable. The [BitTorrent protocol specification](https://www.bittorrent.org/beps/bep_0003.html) distinguishes tracker peer lists from peer-to-peer piece transfer.

Compare sustained delivery with measured media bitrate plus headroom, using bounded probes and read-ahead RAM. Avoid parallel full-stream races, unbounded prefetch, and repeated source switching that empties the buffer. Distinguish network starvation from decode/transcode limits. In Auto, prefer stable eligible 1080p when 4K cannot be sustained. Reserve 720p for fallback and preserve an explicit manual quality choice. Use measured recovery thresholds and cooldowns to prevent oscillation. Report buffering honestly: no source-ranking strategy can promise zero buffering across changing peers, networks, and devices.

## 3. Automatic failover and learned health

Implement bounded automatic failover with configurable attempt/time budgets and a clear final result. Check startup, first frame, and continuing delivery. When a source fails, stop its engine/conversion work before moving to a distinct eligible candidate. Stop, Back, a new title, and a new episode must cancel the previous attempt chain; late callbacks must not restart it.

Releasing playback workers and peers is separate from deleting cached media. Preserve validated cache bytes after ordinary Stop/close/reboot; the managed-cache lifecycle below controls retention.

Maintain a small private health store keyed by appropriate provider/content/file identity and capability context. Record only observed outcomes: successful starts, startup latency, usable throughput, stalls, codec/audio compatibility, and failure stage. Store timestamps, sample counts, and expiry. A single failure must not permanently poison a provider; a local engine/resource problem or user cancellation must not count as a bad source.

Classify permanent mismatches separately from transient failures. Wrong title/episode or an invalid file index should not be retried blindly. Temporary provider timeouts, unavailable peers, and delivery stalls need bounded cooldowns and later rechecks. Device-specific codec incompatibility belongs to that capability profile. Consecutive failures may lengthen a cooldown, but old “burned” entries must expire or be explicitly revalidated. Test expiry and reset behavior; do not hard-code an unmeasured universal health score.

Preserve the last confirmed playback position during recovery. Resume automatically only when the exact episode and compatible cut/timeline are established, using the application-wide resume strategy below. Another release of the same title can have a different edit. Try to establish a reliable mapping before asking for a source/cut choice. Preserve quality and language intent while resolving track IDs anew. Continue Watching must reflect actual progress, and a failed attempt must not mark a title watched.

### Application-wide resume across sources

The user encountered **“Torrentio · #7 may have a different cut. Start it from the beginning?”** while watching **Better Call Saul**. Use the actual local session/logs to identify its season and episode; do not guess. This is a regression case for a shared backend feature covering all films and episodes, not a series-specific workaround. First verify the exact title, episode and selected file. A different episode is never an alternate cut.

The requested outcome is reliable, automatic continuation with fewer repeated warnings. The user's frame/audio idea is a suggestion, not a required algorithm. Choose the simplest implementation supported by evidence and measurements. Prefer retaining and resuming the same validated cached release/file. Reuse a verified timeline mapping for previously matched releases. Exact content identity can avoid unnecessary analysis; equal filenames, duration or provider labels alone cannot prove that edits align. Do not force a full media scan or paid AI service into every resume.

If genuinely different releases still need alignment, evaluate a bounded local scene/audio matching fallback. Save a few informative visual anchors and/or a compact audio fingerprint near the last confirmed played position, with their presentation timestamps and original file identity. Small reference frames or audio excerpts may be kept privately when they materially improve matching; do not keep a second media library. Capture useful anchors during actual playback so an abrupt failure does not require a lost source to be fetched again. Bound storage, extraction frequency, CPU use, network reads and search time, and include media excerpts in the managed cache budget. Never upload these references, include them in public Git, or record scenes that have not actually played as viewing progress.

For a new release, search a limited plausible region and establish a consistent temporal match across several distinct anchors. Evaluate visual normalization, compression, crop/letterbox differences, inserted logos/recaps, changed edits, audio languages, and frame-rate/timebase drift. Silence, black frames, a single repeated shot or shared theme music must not trigger automatic seeking. Different dubbing can make audio evidence unusable. Existing local tools such as [FFmpeg's signature filter](https://ffmpeg.org/ffmpeg-filters.html#signature) or [Chromaprint](https://github.com/acoustid/chromaprint) are candidates to assess against the installed builds; neither is a guarantee of accurate short-scene alignment. Pick or reject them based on representative fixtures and observed false matches.

Automatically continue only when validated evidence supports the mapping, with a small safe lead-in if useful. Cache the mapping against the exact pair of content identities and invalidate it when those identities change. When confidence is inadequate, preserve the resume record and provide a concise choice to keep the source, use an approximate position explicitly, or start over. Do not repeatedly reset playback or ask the same warning during one automatic retry chain. Missing anchors in older resume records must degrade gracefully. Cancel all analysis when the user cancels playback or changes the title/episode.

Test exact-file resume, verified alternate encodes, shifted intros/recaps, edits near the saved scene, frame-rate drift, different audio languages, repeated/dark/silent scenes, missing anchors, wrong episodes, timeout and cancellation. Use controlled original/synthetic clips for deterministic alignment tests and reproduce the Better Call Saul report locally. Measure resume latency and false-positive behavior before enabling automatic cross-cut seeking by default.

## 4. Read-only Windows Firewall audit

The user accepted a torrent-related Windows Firewall dialog that mentioned the Public profile. Audit the actual configuration before linking it to playback failures. The original popup may be impossible to reconstruct exactly; say so if the recorded evidence is insufficient.

Identify the matching TorrServer, EngineJob, Node, and FFmpeg executables, their install paths, and available signature or pinned installer/hash evidence. Inspect the corresponding firewall rules and applicable logs. Record enabled state, action, direction, profiles, protocol, local/remote ports, and local/remote address scopes. Check the active network category and the actual process listeners and bind addresses.

Separate torrent peer traffic from the web player, broker, and engine/admin APIs. Correlate a reproduced failure with an observed block or connection problem; a profile checkbox alone does not diagnose the source resolver. During this audit, do not disable the firewall, open ports, or change network profiles. Report any minimal proposed change and its purpose before applying it. Keep the rule dump, local network details, and audit logs out of Git.

Microsoft references: [Windows Firewall rules](https://learn.microsoft.com/en-us/windows/security/operating-system-security/network-security/windows-firewall/rules) and [Firewall & network protection](https://support.microsoft.com/en-us/windows/security/windows-security/firewall-and-network-protection-in-the-windows-security-app).

## 5. Larger catalog, separate source discovery

Expand film and series metadata search on demand through verified catalog APIs, with bounded pagination, caching, and request limits. Keep the nostalgic GOSTBUSTERS shelves within their existing 1990–2010 range; broader library discovery can expose the larger catalog without changing those shelves. Present real titles, years, type, cast, artwork, and provenance. Do not advertise an unverified catalog size.

Retain existing canonical IDs and deduplicate new metadata by verified external identity, then title/year/type where appropriate. Use the existing catalog registration and backup paths so additions survive reload and reach the PC without erasing selections. A metadata refresh must not rewrite watched states, reactions, notes, Inspo, or progress.

Catalog discovery and playable-source discovery are separate operations. Refresh source lists using provider-appropriate TTLs and again on Play when stale; re-evaluate cached health against current conditions. Browsing, searching, hovering, adding a title, or saving Inspo may fetch metadata/artwork, but must not start a torrent, prefetch a complete movie, or create Continue Watching. Filling the media cache requires an explicit Play or Prepare action; validated bytes may remain after that session ends.

## 6. Safe PC application updates

Add a clear update capability that reports the installed application version/commit and the available trusted repository release or main-branch SHA. Resolve an immutable target SHA before staging. Preserve the final UI release and existing PC functionality; do not replace the integrated build with a static-only export.

Check for updates at launch and at a bounded interval while the app is running, with a manual Check for updates control. Default to a clear Update and restart action when idle; automatic application can be an explicit preference. Network failures or rate limits during an update check must not prevent the current build from launching or playing. Keep source-list refresh independent from application-code updates.

Stage updates separately, validate the expected source and lockfile, and run the relevant tests before switching the running build. Use the configured trusted repository and pinned/verified engine binaries; a source response must never select executable update code. Do not overwrite a dirty checkout or discard local work. Surface the conflict and retain both the current working build and staged candidate.

Switch/restart only while playback and engine jobs are idle. If playback is active, let the update wait; do not interrupt it silently. Take a private state backup before any migration, keep migrations explicit and versioned, verify archive/catalog/progress compatibility, and define a rollback that preserves private data. Keep `.private`, `.runtime`, credentials, engine configuration, and recovered history out of replacement source trees and public commits.

After switching, restart the background host, check its health and reported commit, and make the browser load matching assets. A refresh alone is insufficient when Node modules changed. If the candidate fails validation or startup, return to the known-good build and report the actual error. The update flow must not make administrator, firewall, network-profile, or other security changes. Test no-update, successful update, active-playback deferral, dirty checkout, migration failure, startup failure, and rollback paths.

## 7. Managed 90 GB cache and explicit preparation

Make a dedicated **persistent bounded disk media cache** the default. The total media quota is **90,000,000,000 bytes**, including retained content, fragments, staging files, and abandoned work. Keep RAM buffers bounded as well. Enforce quota reservations and a disk free-space guard before and during writes, including concurrent producer/cleanup operations. Use an application-owned location; protect existing files, credentials, engine binaries, history, and unrelated runtime data. This is a managed cache, not an accumulating permanent movie library.

Add an explicit **Prepare movie** action for the selected title, separate from browsing and pressing Play. Keep one active preparation at a time. Resolve and verify the exact source/file, then fetch ahead without downloading the rest of an episode pack. Always sync may separately prepare one verified next episode with room in the cache, then remove the watched predecessor’s media when that next episode starts. Preparing a title must not mark it watched or create Continue Watching. Normal use should require no manual torrent, file, download, or deletion management.

Retain validated prepared content across pause, ordinary Stop, app close, and PC reboot. Keep resume position separately. Pin the current/preparing title, prioritize unfinished recent content, and evict older/completed unpinned content when space is needed. Never silently evict active content. Show cache used/free capacity, cached/ready progress, and explicit Clear cache controls with the active/pinned state visible. Media eviction must preserve the title's catalog metadata, watch history, notes, and resume record.

Fully cache a selected file only if it fits the quota and free-space guard. A larger 4K file needs an honestly labelled bounded partial window, not a fake “fully downloaded” state. Show measured selected-file readiness, contiguous playback runway, and a wait estimate only when telemetry supports them. Whole-torrent progress may include unrelated files. Derive readiness from observed delivery, media bitrate, and headroom, and continue fetching during playback. Distinguish “buffered” from “successfully played”; a long buffer cannot guarantee zero interruptions.

Separate retained bytes from active network work. Ordinary Stop/closed playback releases playback workers and peers. A deliberately started Prepare job may continue while paused or in the background only under an explicit bounded background-preparation setting with Cancel. Only Always sync may start the watchlist queue when a PC tab opens. A host restart can resume an explicitly opted-in Prepare job on the same validated release. Cancelling network work does not erase already-validated cached bytes.

Verify the selected engine's actual persistent piece/storage and resume capabilities before implementing this path; do not invent support. Recover cache ownership and reservations after crashes, validate torrent pieces/checksums, and discard or account for incomplete/untrusted staging data. If HTTP range resume is used, validate resource identity before appending bytes. Cleanup must target only owned cache records. Test exact quota enforcement, low disk space, existing-file protection, pinning/eviction, partial files larger than the quota, cancel/replace, pause/close/reboot retention, crash recovery, identity changes, accurate progress, and playback from a partially prepared file.

## 8. Tests and completion report

Add controlled fixtures for provider failure, duplicate sources, invalid file indexes, exact episode packs, metadata timeout, unsupported codecs, missing English, a stalled first source followed by a working alternative, all candidates failing, cancellation during failover, cooldown expiry, and resume across matching versus uncertain cuts. Verify that workers/buffers are released and history remains unchanged when playback fails. Keep fixtures synthetic and independent of live swarms.

Then test real playback on the Windows PC. Record engine/browser versions, relevant capability settings, verified providers, stage timings, quality/audio selected, source attempts, sustained progress, seeking/resume, Stop cleanup, and any remaining failures. Fixture success alone is not a live-provider result. Restart the background host after server changes; refreshing the page does not reload Node modules.

Run the existing regression suite, fix observed failures, and push **`codex/playback-reliability`**. Return the exact commit SHA, a concise change summary, reproducible test results, and unresolved limits. Include no credentials, private history, source-health databases, or local audit logs in the public commit.
