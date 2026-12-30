# Goster Home and the cinema rooms

## Choose a starting point

Open **Goster Home** in Windows Start, visit [the desk](http://127.0.0.1:8080/#desktop) or select **… → Goster Home** on the PC. The full-screen button puts the clock, music player, movie library and games in one window. **Mini dock** opens a small floating window in a compatible browser. It stays above other apps until you close the dock, leave Goster Home or open a film. The dock uses [Chrome's Document Picture-in-Picture](https://developer.chrome.com/docs/web-platform/document-picture-in-picture).

**GosterMovies** in Start and [the usual address](http://127.0.0.1:8080/) still open the film library directly. Both launchers can start the same host. Neither changes Explorer, the Windows taskbar, startup applications or the current wallpaper.

### Music

1. Open **Music → YouTube Music**, then start a song in your normal browser. The [YouTube Music web app](https://support.google.com/youtubemusic/answer/9231765?co=GENIE.Platform%3DDesktop&hl=en) also works as a launch point.
2. Return to Goster Home. Pick **Player 1 of 2** if more than one player is present. YouTube Music can appear as Chrome or Edge. A browser may offer only its latest tab.
3. Goster Home follows the selected [Windows media session](https://learn.microsoft.com/en-us/uwp/api/windows.media.control.globalsystemmediatransportcontrolssessionmanager). Controls, metadata, duration and artwork depend on what that player publishes. Flip the stereo to see the sleeve if Windows provides one. The mini dock shows the same session.
4. To save a playlist, choose **Music → Playlists**, enter a name, paste the link and pin it. You can also copy a selection of playlist links from the Library and paste in the link field. Review the recognized names, skip any you don't want, then confirm. A bulk paste requires the browser to include named links. Plain text works for a single playlist URL or ID.

Playback stays in the music app. The integration follows current playback and opens the original playlists so changes there remain current. It does not copy the account, liked songs, listening history, media, passwords or browser cookies. The browser stores up to 24 pinned playlist names and IDs in its own profile. No Google API key is required.

### Movies and games

The quick film at the bottom left returns to Continue Watching or the current pick. **Movies** uses the same library, player and title detail menu as GosterMovies. **Open GosterMovies** goes to all the sections. On a separate phone or tablet, use the normal paired movie site.

**Games** reads installed Steam and Epic manifests, checks install directories and uses Steam's local artwork where available. Select a title to pin it or press **Play game**. Rescan after installing a game. **Link a game** opens a Windows file picker on the PC for a trusted local executable. Confirm the selection in Windows. Linking and pinning don't launch anything. If the executable changes, re-link it. **Unlink** removes only the shortcut.

The native desktop accepts only enumerated actions and local game identities over the authenticated loopback listener. A remote device cannot list games, read the current track, launch an executable or access game covers. The app never accepts a command line, path or executable URL from a browser. Standalone links stay in `.private/home-games.json`. Game pins and the room choice are local to the browser. The Windows helper communicates over the host's private pipes. It exits after about 14 seconds without media requests. The file picker runs separately.

### Controller guide

Press a button to connect a standard controller. A selects, B goes back. Menu toggles TV mode and View opens the shortcuts guide.

| Area | Controls |
| --- | --- |
| Movie browser | D-pad moves between whole cases. Click the right stick for the shelf or the left stick for **Open torrent**. |
| 3D shelf | Left and right pull out a case. A opens details. X saves. Y toggles covers. B returns. Bumpers change shelves, triggers page and the right stick opens the room picker. |
| Goster Home | Bumpers switch Desk, Movies, Music and Games. Triggers change rows in the libraries or tracks on Desk and Music. Y toggles full screen. Click the left stick to change rooms or the right stick to flip the stereo. |
| Goster Home selection | X pins a game, saves a film or toggles the current song when browsing the desk. A opens a game panel before Play. |
| During playback | Use the player shortcuts shown in the View guide. Stick clicks select audio and subtitles when available. |

### Cinema rooms

Open **… → Choose a look → Rooms**. Choose a single scene or **Match rooms to sections**. A fresh Windows display follows sections. Existing display choices are preserved. **After Hours** is the reading room, **Kowloon** the rainy waterfront, **Laugh Track** the comedy stage, **Case Files** the detective board, **Northern Lights** the lake and **Cloud Nine** the sky.

**Comedy** includes spoof movies, buddy cops, Jackie Chan, physical comedy and other throwbacks. Use a collection button to jump to a row. **3D shelf** opens a case rack. Drag the cases, tap a spine or switch to **Covers**. Real jacket images use the PC's saved copies first, with sharper art for a focused case when available. A title label remains usable if a provider has no artwork. When WebGL is unavailable the cover grid still opens. The public room previews use only generated demonstration sleeves.

## Optional wallpaper

On this PC the offline **Goster Home** web wallpaper can be added to Wallpaper Engine's local projects. Choose it there to apply it. Alternatively, use Wallpaper Engine's [web wallpaper editor](https://docs.wallpaperengine.io/en/web/first/gettingstarted.html) with the generated `.runtime/GosterHomeWallpaper/index.html`. Only import this generated folder. The repository and the rest of `.runtime` contain unrelated private files.

Choose a room, motion, clock and 12/24-hour display. **Show media** is off by default. If enabled, the wallpaper uses [Wallpaper Engine media events](https://docs.wallpaperengine.io/en/web/audio/media.html) for the current title and progress. It needs no movie host, remote requests, account or library. Playback controls live in Goster Home and the floating dock. The wallpaper and the launcher have independent preferences.

## Installation and tests

Use the base [PC installation](PC.md). After dependencies are installed, run the following in PowerShell from the repository root.

```powershell
node tools/build-media.mjs
node tools/windows-icon.mjs
./tools/install-shortcuts.ps1
npm run build:wallpaper
```

The signed Node installation and local Chrome are required by the shortcut and icon tools. The 64-bit Windows helper builds with the installed .NET Framework compiler and Windows metadata on demand. The optional `-StartAtSignIn` switch installs the per-user movie host shortcut. To add a new local Wallpaper Engine project, run `node tools/build-wallpaper.mjs --install` with an optional Wallpaper Engine path after the flag. It copies a fixed list of files and refuses to overwrite an existing project. It never applies a wallpaper or publishes to Steam.

- `npm run test:desktop` exercises a fake library, controller, media player, local game list, explicit launch action and floating dock with isolated Chrome profiles.
- `npm run test:media-transport` only targets a unique, silent, synthetic Chrome session through Windows. It checks album artwork, pause, play and track controls.
- `npm run test:wallpaper` builds an isolated copy and checks the six rooms, property events, media callbacks, reduced motion, fallback and network isolation.
- `npm run test:rooms` checks TV safe areas, poster textures, switching scenes, mobile layout and controller navigation.
- `npm run test:torrents` uses generated video, a local peer, the real engine, a new browser profile and temporary hosts. It checks exact selection, language, seeking, stop, resume, a concurrent Prepare/Play handoff and restarting a partial download.

Physical controllers, real app launch, signed-in music accounts, actual Wallpaper Engine rendering and mobile hardware require separate checks. No account data, game inventory or media is needed in a public test.

## Design notes

The original portable stereo and its physical controls take cues from [Sony Walkman](https://www.landing.love/sites/sonywalkman/), the larger typography from [Ultra Text](https://www.landing.love/sites/ultra-text/) and the pull-out spine interaction from [Jjangik](https://www.landing.love/sites/jjangik/) and the [Interaction Library](https://library.jjangik.kr/). See also the [Three.js showcase](https://threejsresources.com/showcase). These links are references only. The scenes, icons and motion are built here.
