# Playback reliability handoff

The integration branch is [codex/playback-reliability](https://github.com/StefanGoster/GosterMovies/tree/codex/playback-reliability). Keep the original streaming checkpoint and main unchanged.

## Start or switch assistants

Use a single writer at a time. In the same checkout, open Claude Code and ask it to continue from this file and AGENTS.md. Run `npm run handoff` to compare HEAD with the running PC, count changes and review tracking status. Run `git fetch origin codex/playback-reliability` to refresh the remote reference. Review `git status -sb`, `git log -5 --oneline`, `git diff` and `git diff --cached` locally. A matching host header identifies the commit at launch. Changes on disk can still differ.

For a fresh review copy, use `git clone --branch codex/playback-reliability https://github.com/StefanGoster/GosterMovies.git` and `npm ci`. Follow [the PC guide](PC.md) for runtime dependencies. GitHub contains the software and synthetic tests. Only the installed Windows checkout has the owner's library, credentials, cache and runtime. Leave them in place. No AI credentials or new GitHub integrations are needed for a local handoff.

## Where to pick up

- The broker and health modules handle deadlines and source ranking. The engine supplies file lists. Cache metadata allows the same partial selection to start from verified blocks during reconnection. Check exact file identity before attaching new bytes. The 90 GB media budget, 720p fallback and separate English preference supersede the earliest plan.
- The mobile watchdog and recovery requests live in `dist/playback.js`. The same-release AVC repair path is in `server/media.mjs`. Check the event order, chosen track and displayed resume point before changing the player. A decoder error can occur with plenty of network runway.
- Some MP4 releases stamp reordered pictures with decode times, so a browser drops or misorders B-pictures while the network and decoder look healthy. `probe` in `server/media.mjs` marks such a file when the first video packets all have equal times and FFmpeg's `dts2pts` filter finds real reordering. A marked file never plays directly. The bridge rebuilds its times on input, and measures each FFmpeg start first because the filter's delay differs after a seek. The journal records `timestamps: rebuilt`. Matroska files and the alignment sampler are not covered. Run `npm run test:timestamps` with Windows Chrome. `GM_EXPECT_DEFECT=1` only makes sense with the detection disabled by hand.
- Source checks are tuned to a live measurement: file lists arrive within 8 s for under half of top-ranked torrents and within 20 s for about three quarters, a warm engine or extra trackers change nothing, and the same torrent often flips between runs. So `SHORTLIST` in `server/engine.mjs` is six, the default file-list window in `server/broker.mjs` is 20 s, the shortened later window is gone, and `revisit` in `prioritize` lets a waiting Play recheck sources that only timed out. Wrong-file and codec rejections still rest for a day. The journal has no per-source identity, so judge a change by `shortlist`, `failed` and `first` counts.
- Opening a title starts a source check on the worker broker through the `warm` API path and `warm` in `server/auto-downloads.mjs`. It is a Prepare with `warm: true`: Play's race and budget, the slow-source check, a window of about 75 seconds of video, then an idle connected session with a 45-second lease that the page renews. Play calls `claim`, waits for a running check, takes the worker's session with `release` and continues through the existing promote path. The journal records the request as `mode: warm`. Only the worker may set the flag. The copy is described as `warm`, never `prepare`, so it cannot outrank a resume release. `openings` in memory bounds unplayed leftovers. Public `.torrent` caches were measured and are unusable, so file lists still come from peers. The remaining slow failure is serial: each rejected winner restarts the six-way race. Keeping the shortlist alive through the first byte is the next step and is not built. Run `npm run test:warm` with Windows Chrome.
- `qualityFor` in `server/media.mjs` and `dimensions` in `dist/playback.js` must agree. They accept cropped widescreen widths, because 3832×1600 releases were being rejected as below 4K. `seeded` in `server/broker.mjs` weighs seed counts. It is a reasoned change, not a measured one.
- Text subtitle tracks inside a file are listed by `textTracks` and read by `cues` in `server/media.mjs`, thirty seconds at a time. FFmpeg cannot tell when a sparse track has passed a time, so the reader lists copied video packets alongside and stops when they pass the window. The player adds the lines to one browser text track. Run `npm run test:captions` with Windows Chrome. Picture-based tracks are not offered. Captions in iOS native fullscreen need a physical check.
- Store actions save one additive selection on the PC via `server/library.mjs`. The existing revision protocol pulls the change into the browser. Keep all notes and reactions.
- `tools/setup-tailscale.ps1`, `server/tailscale.mjs` and the separate proxy listener implement private access. Keep the old LAN identity until real Wi-Fi and cellular tests pass. Do not enable Funnel or proxy the desktop port.
- Prepare marks verified cache metadata. The broker can join a pending selection, promote a running transfer or reconnect to the same partial release. Keep the source descriptor in memory only. Use the cache hint action for details and leave alternative discovery user-initiated during cached playback.
- Test with `npm run test:prepare`, `npm run test:fullscreen`, `npm run test:mobile-recovery`, `npm run test:captions` and `npm run test:pad`. Fullscreen and touch tests simulate Apple APIs in desktop Chrome. The room reads its optional figure through an authenticated route. Test fixtures should use a temporary stand-in.
- iPad access has been reported working. Pending physical checks include iPad video fullscreen, Counter framing, iPhone pairing and cellular handoff, a pause in the background, an interrupted stream, reopening a prepared episode, seek, audio changes and library saves. If the owner has confirmed these checks, retire the old LAN endpoint and have them remove only its specific profile on iOS. Recheck playback afterward.

## Playback handoff

Run `npm run test:handoff` with Windows Chrome to check simultaneous requests from a TV and mobile browser, late saves, dropped responses and tab teardown. Use `npm run test:pause` and `npm run test:next` alongside it. The 45-second inactivity check applies only on a new Play request. Keep intentional background preparations and the longer paused-tab lease separate. Handoff confirmations must remain scoped to a specific active session without exposing its playback token.

## Phone and iPad pairing

The PC shortcut at [Connect phone or iPad](http://127.0.0.1:8080/#connect) generates a single-use QR in memory. The browser cannot reach the QR management API through Serve. Keep the browser digests, node list and all pairing images private. Run `npm run test:pair` with Windows Chrome and Git for Windows to check two disposable mobile profiles, restart and revocation through a loopback HTTPS fixture. Physical Camera scans on iOS and off-Wi-Fi access need separate verification. See [PC.md](PC.md) for setup and recovery.

## RU and episode handoff

The public RU list lives in `dist/ru-data.js`. Do not seed it into personal archives. The player registers an individual preview on demand. Both the host and the client use this same file for identity and original-year matching. Keep the poster proxy restricted to exact provider hosts and paths.

Next episode uses the active session and an episode guide. A foreground heartbeat can keep one successor warm on mobile without starting the watchlist queue. Browser autoplay and prefetch are independent, with automatic playback after a five-second countdown. Manual Next saves the partial position. Run `npm run test:ru` and `npm run test:next` for the isolated browser scenarios. Additional checks on physical Apple devices should include exiting native video, tapping Next and returning to fullscreen.

## Last Windows verification

The slow-peer control reproduces three file-list misses at eight seconds. With the longer retry enabled, the same generated 1080p source reached a first frame in 22.39 seconds with no dropped frames or stalls in the next ten seconds. Prepare handled a 33-second metadata delay and a separate 20-second first-byte delay. These are synthetic delays in the real Windows engine and Chrome. Live peer performance varies.

The Windows check passed 176 automated regressions plus disposable Chrome tests for 4K, audio, seeking, offline playback, source recovery, mobile saves, sync, simulated gamepad navigation and delayed sources. Touch emulation recovered a failed SDR HEVC decoder on the verified timeline. The mobile tests are reproducible without a phone. They do not establish physical Safari behavior.

After a Windows restart a PID can be reused by an unrelated service. Cache recovery compares the writer timestamp to the process start time and fails closed if ownership is uncertain. Never stop a process or remove cache files based solely on an old PID. Check that the host reports its occupied bytes and that the cache warning is clear.

## Verification and release

Run `npm test`, `npm run test:pc`, `npm run test:mobile-save`, `npm run test:mobile-recovery` and `npm run test:source-diagnosis`. Use the other PC scripts for changes to downloads, HDR, the controller or paused playback. Keep a verified private backup before storage work. Document automated, physical-device and outstanding checks separately.

Stage explicit source, docs and test paths. Review `git diff --cached --stat`, then the full staged content for privacy. Use ordinary commits and a non-forced push to the feature branch. Check `git ls-remote origin refs/heads/codex/playback-reliability` against HEAD. When playback, preparation and updates are idle, restart only the installed GosterMovies host. Verify the page, served scripts and build header at [the PC address](http://127.0.0.1:8080/). Never restart unrelated Node processes.
