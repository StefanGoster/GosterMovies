# Goster Home and the cinema rooms

## Choose a starting point

Open **Goster Home** in Windows Start. The sunset icon opens Settings and starts the desktop if it was off. Selecting it again brings up the same Settings window. Choose **Library → Desk**, **Movies**, **Games** or **Music** in Settings or from the tray. Those sections share one library window. If a film or edit dialog is open, finish it before switching sections.

Native mode runs directly on Windows. It shares the existing local GosterMovies service for media, history and sign-in startup. It uses WebView2 to render the displays and library. You can leave Wallpaper Engine closed. The older portable option is separate.

**GosterMovies** in Start and [the usual address](http://127.0.0.1:8080/) still open the film library. Select **… → Goster Home Library** on the PC or [open the desk directly](http://127.0.0.1:8080/#desktop). A PC without the wallpaper installation has only the Library shortcut. The full-screen button puts the player and shelves in one window. **Mini dock** opens **Goster Home Mini Player** using [Chrome's Document Picture-in-Picture](https://developer.chrome.com/docs/web-platform/document-picture-in-picture). Close it to return to the same library.

### Goster Home in Windows

Click the sunset in the Windows notification area to open **Goster Home Settings**. Windows may put it under the up arrow. Right-click for **Library**, **Left display**, **Windows & dock**, pause, restore or exit. The build appears in the footer and tray tooltip. Settings and Library have taskbar buttons while open. At sign-in the wallpaper starts in the tray.

- **Done**, **Escape**, **×**, **Alt+F4** and **Close window** on the Settings taskbar button close that window and release its browser view. Both displays and the dock keep running. The regular minimize button keeps the window on the taskbar.
- **Exit Goster Home** in Settings or the tray stops the wallpaper, player controls and dock. A movie playing in the browser can continue. If the native library is open during playback, Exit asks before closing it. Closing the library alone leaves the wallpaper running.
- Open **Goster Home** again to resume. Otherwise the wallpaper stays closed through a host restart or update until your next Windows sign-in, assuming normal automatic startup is enabled.
- **Restore Windows desktop…** in the tray asks before restoring your previous desktop and dock. Choose **Exit Goster Home** for a temporary stop.
- On the PC, `npm run home:exit` requests the same stop during startup, playback or a failed retry. `npm run home:status` reports the desktop state. `npm run home:apply` explicitly starts it. Exit preserves startup and the previous configuration.

Only one native renderer can own the desktop in each Windows session. Recovery waits until the previous process ends. Repeated failures slow retries to once a minute. After a healthy minute the next failure gets a quick retry. The local exit marker is a digest of the current sign-in and the last explicit launch. When Windows session lookup or storage fails, the current host still respects Exit and reports `exit-host-only`. The native renderer rejects preview and probe commands. Run visual checks in a headless browser.

### Windows & dock

Choose **Windows & dock** in Settings or right-click the sunset in the tray. Hold **Shift** while opening the same Goster Home shortcut to go directly there. The installed launcher also accepts `--windows`. If the wallpaper is off, only the settings window opens. **Done** closes it. Changes to the dock take effect the next time the wallpaper runs.

**Minimal** keeps your pins and search, hides the app list and prepares a compact layout where Windows supports it. The preview illustrates the choices. Windows controls the actual size, blur and rollout of its layout options. Close and reopen Start to check a change. Some versions refresh on your next sign-in.

- **All apps** controls the list and category picker below your pins. Where the new layout is still rolling out, **Hide…** and **Confirm hide** use the current account’s Windows *Remove All Programs list* policy. Windows may ask for administrator approval. This locks the ordinary Windows toggle. Use **Show…** and **Confirm show** to remove the rule and show the list. Leave rules managed outside this installation alone.
- **Frosted Start** turns on Windows transparency and turns off the Start accent tint. Switching it off selects the Windows accent. The rest of the color palette, app themes and title bars stay as they were. Windows can substitute an opaque material when effects are unavailable.
- **Work mode** is the small desk lamp next to Settings on the left portrait display. You can also use the Goster Home tray menu. A lit lamp means Windows accepted the request. Both displays and the computer stay awake and the Windows screen saver pauses for this session. The desktop does not send synthetic input or edit your saved power settings. Switch it off or exit Goster Home to restore your normal timers. Windows lock, manual sleep, device protection and organizational rules still apply. A visible desk can expose your work to others, and a static picture is best avoided on an OLED. Leave this off when you finish.
- **Clear taskbar** uses the provisioned [Taskbar Styler](https://windhawk.net/mods/windows-11-taskbar-styler) with only the fill and stroke set to transparent. Turning it off restores the normal Windows surface. The three-style setup leaves TranslucentTB closed and its files untouched. Older two-style installations can still use the original Store utility.
- **Restore** and **Confirm restore** return the appearance to its local baseline. If Goster Home owns the list rule, this also releases it and may need administrator approval. The backup contains appearance choices only. Pins, files, viewing history and dock settings stay in place.
- With the optional per-user [Windhawk](https://github.com/ramensoftware/windhawk/releases/tag/2.0.0-beta.1) installation, **Pin rows** sets the height for four, five or six rows. It leaves width and Search automatic. **Glass folders** uses the [Explorer styler](https://windhawk.net/mods/windows-11-file-explorer-styler) with Translucent Explorer11. Choose **Blur** for continuous glass or **Acrylic** for the Windows effect that goes solid when you switch focus. Check a new folder window after a change. **One tray icon** leaves the Goster Home sunset visible and hides the styling controls. Toggle it off to get those controls back.
- **Reapply my look** reapplies Minimal and the last chosen custom styles if a Windows update resets them. Approve any request to hide All only if wanted. The button leaves Windows Update alone. **Styles off** disables the installed styles and exposes their tray controls. **Restore** also rolls back the native preferences.
- This integration recognizes a dedicated portable installation at `%LOCALAPPDATA%\GosterHome\Windhawk` and an opt-in file in the private settings directory, provisioned separately. The PC version checks specific executable hashes, two known mods and their allowed Windows components. It does not install software or load arbitrary mods. Changes to the installed versions can require a new compatibility check. The helper loads third-party code inside Windows components and Windows changes can affect it. For independent recovery, open the portable Windhawk app from that folder or run `windhawk.exe -safe-mode`.
- **Top dock**, **Hide missing links** and **App switcher** are separate wallpaper controls. Hiding broken links leaves the original shortcuts alone. Leave the switcher off for just the native taskbar.

The settings panel uses a local pipe. The web library and paired devices cannot issue Windows appearance requests. User preferences and recovery records stay in `.private`. The launcher and WebView profiles stay in `.runtime`.

### Hero on the train

With the private desktop character installed, open **Main display → Hero** or click him on the camera. Use **Ctrl+5** for a voice draft. The journal keeps your notes, interest controls and saved finds together. See [Hero on the train](HERO.md) for the two outfits, microphone controls, source checks, memory and installation details.

### Using the players

Choose **Classic**, **Tape** or **Vinyl** on the desk. Flip Classic to see the polished back, turn over the tape or spin the record. Drag around the click wheel or click **Wheel** to use the keyboard or a controller. Up and down scroll, the centre or A selects and Menu or B goes back. **Cover Flow** changes the room. Select **Settings** on Classic to choose a silver or black finish.

### Local music

Select **Open audio**, drop tracks on the desk or choose **Music → On this PC** on Classic. The actual file picker is a Windows dialog. Pick up to 256 MP3, M4A, AAC, WAV, Ogg, Opus, FLAC or WebM audio files. Codec support depends on the browser. The desk reads the displayed title and optional artist from the filename. The first track starts immediately. **Up next** lets you jump to a track or replace the selection.

The timeline seeks within the current track. From **Now Playing** on Classic, each wheel step moves five seconds. Switching players preserves the position. The queue advances automatically, skips unreadable files and pauses when a movie or trailer opens. **Eject** returns to Windows controls. Ejecting and closing the desk both release the local queue. The app keeps no copy or listening history and sends no file to the host.

### Chrome artwork on the native desk

The optional Chrome link works even when Windows stops reporting media sessions. In a Windows checkout with Node and the desktop installed, run `node tools/music-install.mjs install` once for the current user. Then open `chrome://extensions`, turn on **Developer mode** and use **Load unpacked** to select `%LOCALAPPDATA%\GosterHome\Music\Player`. Refresh the music page. To update, repeat the command, press **Reload** on that extension and refresh the player.

YouTube Music is on by default. Open **Goster Home · Music** in Chrome’s extensions menu for YouTube, Spotify, Apple Music, SoundCloud and TIDAL. Allow the site you use, then reload that tab. Each switch grants access to that site and its cover image hosts. In the desk settings, leave **Current music** on.

When two tabs play, the latest one to start wins. Pause a browser player to let another active Windows player take over. A site can withhold a cover, timing, or individual controls. Missing buttons stay unavailable. A tab change cancels stale commands. If a site stops supplying a usable picture, the desk shows text until it gets real artwork.

The extension reads the current media player and its metadata in enabled tabs. It can fetch matching thumbnails from a fixed set of HTTPS image hosts without sending cookies. The current track and reduced cover stay in memory and travel over a private Windows pipe to the wallpaper. The link opens no port, needs no account and stores no listening history. Browser permissions include native messaging and scripting. Incognito is disabled. Only the wallpaper uses this link. The web library still uses Windows media sessions.

Remove the extension in Chrome and run `node tools/music-install.mjs unlink` to unregister this app’s connector. Other Chrome native hosts stay intact. The connector exits when Chrome disconnects.

For developers, `node --test test/music-link.test.mjs` exercises permissions, site restrictions, stale state and command routing. `node test/music-port-pc.mjs` tests an isolated Windows connector. Before enabling the extension in a personal browser, `node test/music-extension-pc.mjs --installed` checks a disposable Chrome for Testing profile with synthetic artwork and two offline test tabs.

### YouTube Music and Windows audio

1. Open **Music → YouTube Music**, then start a song in your normal browser. The [YouTube Music web app](https://support.google.com/youtubemusic/answer/9231765?co=GENIE.Platform%3DDesktop&hl=en) also works as a launch point.
2. Return to Goster Home. Pick **Player 1 of 2** if more than one player is present. YouTube Music can appear as Chrome or Edge. A browser may offer only its latest tab.
3. When another app starts playing, the Library leaves a paused player behind. Use **Player** to choose a specific session while it is available.
4. Goster Home follows the selected [Windows media session](https://learn.microsoft.com/en-us/uwp/api/windows.media.control.globalsystemmediatransportcontrolssessionmanager). Controls, metadata, duration and artwork depend on what that player publishes. Flip the stereo to see the sleeve if Windows provides one. The mini dock shows the same session.
5. To save a playlist, choose **Music → Playlists**, enter a name, paste the link and pin it. You can also copy a selection of playlist links from the Library and paste in the link field. Review the recognized names, skip any you don't want, then confirm. A bulk paste requires the browser to include named links. Plain text works for a single playlist URL or ID.

On the native wallpaper, **Current music** also checks for a YouTube Music window when Windows stops providing an active player. The private desktop reads the visible Chrome caption only when it matches YouTube Music and uses Windows' output meter to check for sound. Keep the music tab selected in its own window if you browse elsewhere. When two music windows match, the fallback waits. Audio is measured for Chrome as a whole, so a second audible Chrome tab can be ambiguous. A fallback title stays local, has no transport controls, artwork or progress and is never added to the HTTP session list. Normal controls return when Windows reports the session again. No microphone, URL history or Chrome account access is involved.

**Retry** requests a fresh list if Windows stops responding. The desk backs off between attempts. If Windows cannot supply a session, use the YouTube Music link or play a local file. No external account sign-in is performed by the desk.

For Windows sessions, playback stays in the music app. The integration follows current playback and opens the original playlists so changes there remain current. It does not copy the account, liked songs, listening history, media, passwords or browser cookies. The browser stores up to 24 pinned playlist names and IDs in its own profile. No Google API key is required.

### Movies and games

The quick film at the bottom left returns to Continue Watching or the current pick. **Movies** uses the same library, player and title detail menu as GosterMovies. **Open GosterMovies** goes to all the sections. On a separate phone or tablet, use the normal paired movie site.

**Movies** and **Games** open a physical shelf by default on a new desk with WebGL. Select a spine or drag across the row. **Open case** reveals the insert and disc. **Turn over** shows the reverse and **Put back** restores the case to its slot. **Covers** switches temporarily. **Library** or **Manage** opens the standard browser and remembers that choice. Use **3D shelf** to switch back. A game always opens its options before an explicit launch.

**Games** reads installed Steam and Epic manifests, checks install directories and uses Steam's local artwork where available. Select a title to pin it or press **Play game**. Rescan after installing a game. **Link a game** opens a Windows file picker on the PC for a trusted local executable. Confirm the selection in Windows. Linking and pinning don't launch anything. If the executable changes, re-link it. **Unlink** removes only the shortcut.

The native desktop accepts only enumerated actions and local game identities over the authenticated loopback listener. A remote device cannot list games, read the current track, launch an executable or access game covers. The app never accepts a command line, path or executable URL from a browser. Standalone links stay in `.private/home-games.json`. Game pins and the room choice are local to the browser. The Windows helper communicates over the host's private pipes. It exits after about 14 seconds without media requests. The file picker runs separately.

### Controller guide

Press a button to connect a standard controller. A selects, B goes back. Menu toggles TV mode and View opens the shortcuts guide.

| Area | Controls |
| --- | --- |
| Movie browser | D-pad moves between whole cases. Click the right stick for the shelf or the left stick for **Open torrent**. |
| 3D shelf | Left and right choose a spine. A opens the case and A again opens details. B returns one step. X saves or pins. Y toggles covers. Bumpers change shelves, triggers page, left stick click turns the case and right stick click opens the room picker. |
| Jacket reader | In a case, select its artwork label to view the entire jacket or either cover. Choose Zoom in and pan with the D-pad or by dragging. B zooms out first. |
| Goster Home | Bumpers switch Desk, Movies, Music and Games. Triggers change rows in the libraries or tracks on Desk and Music. Y toggles full screen. Click the left stick to change rooms or the right stick to flip the stereo. |
| Goster Home selection | X pins a game, saves a film or toggles the current song when browsing the desk. A opens a game panel before Play. |
| During playback | Use the player shortcuts shown in the View guide. Stick clicks select audio and subtitles when available. |

### Cinema rooms

Open **… → Choose a look → Rooms**. Choose a single scene or **Match rooms to sections**. A fresh Windows display follows sections. Existing display choices are preserved. **After Hours** is the reading room, **Kowloon** the rainy waterfront, **Laugh Track** the comedy stage, **Case Files** the detective board, **Northern Lights** the lake and **Cloud Nine** the sky.

**Comedy** includes spoof movies, buddy cops, Jackie Chan, physical comedy and other throwbacks. Use a collection button to jump to a row. **3D shelf** opens a case rack. Drag the cases, tap a spine or switch to **Covers**. Real jacket images use the PC's saved copies first, with sharper art for a focused case when available. A title label remains usable if a provider has no artwork. When WebGL is unavailable the cover grid still opens. The public room previews use only generated demonstration sleeves.

### Jacket sources

The shelf first checks for an imported full jacket in this browser. Next it looks for a matching PC edition from the optional, fixed film pack. When a full wrap is unavailable, the actual poster stays on the front. The spine shows the title and the back uses plain catalog information, or an installed game’s real wide art and logo. Unavailable art leaves a readable title. The disc is unprinted. Film editions can vary by language or region.

Choose the artwork label while looking at a case to import a JPEG, PNG or WebP with the back on the left, spine centred and front on the right. **Use original artwork** clears that title’s local override. Files are re-encoded into the browser’s IndexedDB. The app never sends these personal imports to the server, the wallpaper or Git.

## Two-screen wallpaper

**Native Windows mode** uses the GosterMovies host and starts after Windows sign-in. Each monitor has a separate [WebView2 surface](https://learn.microsoft.com/en-us/microsoft-edge/webview2/concepts/working-with-local-content) behind Explorer. The native picker reads the installed files directly. It does not launch Wallpaper Engine or change its configuration.

### The two displays

With the [local art pack](../tools/coach/README.md) the main landscape display is a moving train window with a fixed camera. The clock, music player and shelves live on the portrait display. Each monitor saves its own choices.

Open the **sliders** at the top right of the portrait wallpaper, choose **Settings** on Classic or use the gear in the top dock. The large settings window opens on the main display. Point at a control or focus it with Tab for a plain-language explanation at the bottom. Changes apply immediately. Use **Done** or Esc to close it. **Reset display** asks for a second click and affects only that display's layout preferences.

#### Main display

Drag the camera, coffee or ticket to move it. The desk keeps the arrangement on this PC. Drag behind an object to pass it. In **Settings → Main display → Light & weather**, **Reset table** restores the starting layout. A click still uses the object. Tunnel glass reflects the current tabletop.

- **Daylight** follows the sun at home by default. Choose **At each stop** for the sun there or hold the light at midday, golden hour or night.
- **Weather** defaults to **At home**. Choose **At each stop** to travel with the weather. Fixed options range from clear to downpour and snow. Manual weather makes no weather requests. **Mist & haze** controls the extra atmospheric effects.
- **Wood** changes the table and window finish. Try smoked walnut in low light.
- The native host requests current conditions from [Open-Meteo](https://open-meteo.com/) ([CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)) at most once per location every 20 minutes after success. The desktop uses the weather codes for lighting, visibility and precipitation. On failure it waits two minutes and labels a recent report as cached. After two hours it shows a calm sky. The adjacent shelf shares the same weather.
- For **At home**, keep a small private JSON file at `%LOCALAPPDATA%\\GosterHome\\home-city.json` with numeric `latitude` and `longitude` for a city centre. Use a city instead of a street address. Only these rounded coordinates and weather parameters go to the provider. The desktop checks for location edits every five minutes. Without this file, **My time** uses the PC clock and **At home** remains offline. Solar elevation uses [NOAA's equations](https://gml.noaa.gov/grad/solcalc/solareqns.PDF).

- Hover over a table object to see its action. Click the **coffee** for slow travel and again for normal speed. The **ticket** rolls up, brings the next tunnel closer and resumes full speed. The landscape keeps moving from the same position until it goes dark. In a single view the ticket opens Settings.
- Click the **camera** for a dated instant print. With the tabletop pack the camera rises and turns, but the exposure captures the view at the moment you clicked. This is a fresh 2560 × 1440 render of the view, with the table, wires and rail removed. It has no access to the desktop. **Save photo** writes one new JPEG under **Pictures → Goster Home**. An unsaved print disappears after a short pause. Click **×** to put it away now.

- **Single view** keeps one place in sight without tunnels. Choose a landscape to switch.
- **Route** numbers the stops in travel order. Click a stop to remove it or select a new one to append it. **Single view** takes a detour. Go back to **Route** to resume the saved order. **My route** restores a custom trip after **All 12**. **New route** starts at the current location. Choose a second stop to replace the saved trip.
- **All 12** restores the full route. It starts in Wyoming, then visits Mount Fuji, Giza, Machu Picchu, the Amalfi Coast, the Matterhorn, Lake Bled, Milford Sound, Göreme, Monument Valley, Hạ Long Bay and Reine. The original six-stop preset expands once with the new artwork. An individual selection or a custom order is preserved. See [landscapes, sources and artistic choices](../tools/coach/README.md#route-and-references).
- **Time per stop** sets 24, 72, 144 or 288 seconds between changes. At 24 seconds a complete trip takes 4 minutes 48 seconds. The next view loads during the approach and changes inside the tunnel. If it arrives late, the train carries on with the last good scenery and can retry on the next lap.
- **Landscape credits** lists the sources for both windows. A saved photo includes the main view’s credit even when the train has moved on before you click Save.
- Toggle the curtain, wires and haze independently. **Use train** returns from a saved wallpaper without removing it from the player.

#### Left display

| View | Use |
| --- | --- |
| Listening seat | The Classic player and flip clock in the carriage. |
| Window shelf | A second train window, the time on Classic and the date engraved in the shelf. Click the projector, DualSense or stereo to browse. |
| Shelf | A player above the projector, controller and stereo. Each opens a collection. |
| Table | Close-up player on wood. Select the cassette body to flip it. |
| Room only | The room with its player, shortcuts and clock hidden. |

**Window shelf** uses the main display’s route, speed of travel and weather. The main display’s **Time per stop** controls both windows. The two panels draw different portions of the view, each at its own refresh rate. If one is covered, the other keeps moving. If both are covered they rest. **Clock → Off** hides the title-bar time and engraving. Open Settings from the small round control on the bottom right of this shelf, the top dock or the Windows icon.

On Shelf and Table, choose Classic, Cassette or Turntable. Set the room, player finish, calendar, clock style, shortcut appearance and idle motion where applicable. **Current music** is off by default. Turn it on to see the current Windows media session. In Cassette view, the four front buttons request previous, play, next and pause. From the Classic menu, press **Play** to see **Now Playing**. When Current music is off, pressing Center on that page turns it on for this display. The idle menu shows the active track automatically. Press **Menu** to browse without interruption.

The track title can appear before the cover. A brief loss of Windows updates holds the last confirmed reading for up to eight seconds. During that time the display says **Reconnecting** and buttons only check for a fresh reading. Once the player returns, use Center or Play for play/pause and the side buttons to skip. Scrolling keeps Now Playing open. The Library’s local file player still supports wheel seeking. The host rechecks the visible session and the buttons the player supports. It ignores stale requests and never starts a music app in the background.

| Gesture | Result |
| --- | --- |
| Scroll over the Classic or drag around its wheel | Move through the list. One mouse wheel notch moves one row. |
| Click the centre button or a row on the LCD | Choose Wallpapers, Movies, Games, Music, Now Playing or Settings. |
| Press Menu | Return one level. At the top level, return to Wallpapers. |
| Click Main or Left on the LCD | Change the screen being edited. |
| Click the top right of the LCD | Cycle All, Saved, Videos, Scenes, Web and Presets. |
| Press Play or click the star while browsing wallpaper | Save or remove a favorite. |
| Press the centre button or click the large preview | Apply that choice. Browsing previews never applies them. |
| Select Coast train or Listening seat in All | Return that display to its built-in background. |

Select a case by clicking, dragging the row, scrolling or using the index. Choose **Movie details**, **Game options** or **Open Music** to continue in the PC app. Selecting a game never launches it automatically. A reverse is offered only with actual art.

#### Dock and motion

- **Top dock** appears when you rest the pointer on the top four pixels of exposed portrait wallpaper. There is no need to click first. An app covering any part of the dock strip blocks it, even if that app is unfocused. Moving a window over a visible dock dismisses it and cancels the click. Apps lower on the left display and windows on the main display can stay open. The dock reads RocketDock's local shortcuts and icons. A dot means a missing target, an argument or a docklet. Keep the original program folder and settings.
- **Recycle Bin** opens with a left click. Right-click it for **Open Recycle Bin** or **Empty Recycle Bin…**. The second action is unavailable when the bin is empty. Windows asks for confirmation for all drives. Dismiss the menu or cancel the prompt to keep the contents.
- **App switcher** appears near the bottom centre of the main display, in a narrow band just above the expanded height of the Windows taskbar. Pause there briefly and move up to a window or the settings sliders. The very bottom edge stays available to Windows. The switcher remains usable over ordinary apps and stays out of a fullscreen game or movie on that screen.

The dock checks [visible window bounds](https://learn.microsoft.com/en-us/windows/win32/api/dwmapi/ne-dwmapi-dwmwindowattribute) and [the pointer target](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-windowfrompoint). The separate player input window uses the projected bounds of the controls and excludes Explorer icons. Wheel and drag gestures there leave desktop selection alone. There are no global input hooks.

**Frame rate** shows the active resolution, refresh rate and measured render rate or pause reason. Auto follows Windows up to 120 fps. A saved 120 target cannot make a 60 Hz display show more frames. Still leaves the controls and clock working. Covered screens rest independently. Both pause during a game, fullscreen activity, PC movie or [locked or disconnected Windows session](https://learn.microsoft.com/en-us/windows/win32/api/wtsapi32/ns-wtsapi32-wtsinfoex_level1_w).

Video wallpapers use a muted media element. Wide video releases the train's graphics resources. The rate counts WebGL submissions, so video can play with zero WebGL frames. An offline web wallpaper is detached during sleep and starts again on wake.

### Saved wallpapers

The native host discovers local Workshop and installed projects, including presets. A fixed local pipe carries file ranges to Windows. No new network port is opened. The LCD gets opaque identifiers, labels and previews. Only a few previews around the cursor are loaded. Save state in `.private/home-backgrounds.json` contains the selected IDs and favorites. A missing drive temporarily restores the built-in view. Failed selections roll back to the previous working view. A failed read during playback returns to the built-in view and retains the choice for next startup.

- **Video** uses local MP4 files, including compatible movie textures in packages. WebView receives bounded, seekable byte ranges.
- **Local layers** uses original artwork, placement, masks and supported effects. The reader accepts a subset of the [Wallpaper Engine project types](https://help.wallpaperengine.io/en/functionality/editingwallpapers.html) and [texture formats](https://github.com/notscuffed/repkg/blob/master/RePKG.Core/Texture/Enums/TexFormat.cs). No scene scripts or vendor shaders are run. Unsupported 3D models, sprite rigs and particle-only projects can show **Preview only**. Some layered scenes are static or differ from the original.
- **Offline web** runs only the selected local project in a muted, sandboxed frame with an opaque origin. It can run its own local scripts. It has no movie command interface, host objects, login state, popup or download privileges. Resource policies restrict it to the selection and inline resources. Projects that require online services, sound, other frames or vendor APIs may be incomplete.

The host rebuilds the opted-in desktop on a code change. It retries after display changes or Explorer restarts. For a normal update use `node tools/build-screen.mjs` and restart the idle local host. Keep `.runtime/HomeStudio`, the local WebView profile and `.private` in place. Replacing a previous host or running the optional legacy installer is unnecessary.

### Legacy portable Wallpaper Engine option

On a machine where the separate renderer has crashed, use the native picker above and leave the vendor application closed. The rest of this section describes the older integration only.

Use Wallpaper Engine in separate-display mode. The default is **Classic** and a clock on a wide display, **Vinyl** and a calendar on a tall one. Choose a layout manually in Wallpaper Engine to override the orientation. Select the month title to return to today. The room and next-player controls on the wallpaper work independently per display. The wallpaper respects the host’s pause and frame-rate signals. **Show media** defaults off. If enabled, [Wallpaper Engine media events](https://docs.wallpaperengine.io/en/web/audio/media.html) can display title and progress when available.

In this portable version, the [web wallpaper environment](https://docs.wallpaperengine.io/en/web/first/environment.html) restricts external windows and programs. Open **Goster Home Library** to play files, launch games or use YouTube Music. The wallpaper is self-contained and works without the movie host. Only a fixed file list, verified room materials, generated previews and the Three.js licence are packaged. It has no access to game lists, personal images, movie history or pairing information.

The installer checks the signed Windows host, separate display mode and two connected screens. It uses the [Wallpaper Engine controls](https://help.wallpaperengine.io/en/functionality/cli.html) to change only Monitor0 and Monitor1. It saves the previous selections under `.private/home-wallpaper.json` before changing either screen, checks each result and attempts rollback on failure. Restore skips displays you have since changed manually. Keep the original projects available. The app does not modify the engine configuration file directly or publish anything to Steam.

## Installation and tests

Use the base [PC installation](PC.md). After dependencies are installed, run the following in PowerShell from the repository root.

```powershell
node tools/build-media.mjs
node tools/windows-icon.mjs
./tools/install-shortcuts.ps1
npm run build:wallpaper
```

Use signed Node and local Chrome. The Windows helper builds on demand with the installed .NET Framework compiler and Windows metadata. The optional `-StartAtSignIn` switch installs the per-user movie host shortcut. The standalone wallpaper build above only prepares files.

For the train and listening seat on a fresh checkout, follow the [one-time build instructions](../tools/coach/README.md). The personal Workshop library and rendered art stay on the PC.

For native mode, install the current [Microsoft WebView2 Runtime](https://developer.microsoft.com/en-us/microsoft-edge/webview2/) and enable the existing GosterMovies sign-in shortcut. From a Windows x64 installation use the following commands. The prop and surface packs are verified by digest. Only the native build loads the prop models.

```powershell
npm run home:materials
npm run home:objects
npm run home:native
./tools/install-shortcuts.ps1 -Wallpaper -StartAtSignIn
npm run home:status
```

For an existing installation, `./tools/install-shortcuts.ps1 -HomeOnly` refreshes only the Goster Home shortcuts. On a paired setup it verifies ownership and backs up matching older links under the local runtime folder before consolidating them. A different target, working directory or argument list is left alone. It leaves your pins and startup entries alone. If a pin retains the old name, pin the matching new Start entry.

If replacing an existing managed two-screen Goster Home Wallpaper Engine installation and RocketDock, use `npm run home:native -- --replace` at installation. It checks ownership, saves the two known per-user startup choices privately, verifies both surfaces and dock, and only then closes the old dock, stops the old wallpaper through its CLI and removes those duplicate startup entries. It leaves projects, icons, configuration and the Windows shell in place. `npm run home:restore` reverses the switch and restores the original Start preference. `npm run home:apply` reactivates the installed mode. The install and restore tools are local commands and never exposed through the website.

The signed Microsoft SDK and local builds go under `.runtime`. Desktop preferences and restore information stay in `.private` and the local WebView profile. Props come from [Poly Haven](https://polyhaven.com/license) under CC0. The fixed filenames, source paths and hashes are in `tools/home-objects.json`. A local verified source directory can replace the download with `node tools/cache-props.mjs --from <folder>`.

For the optional portable installation, use these commands instead. Run from a Windows checkout with Wallpaper Engine in the standard Steam folder, a separate wallpaper per screen and the current selections saved.

```powershell
npm run home:materials
npm run home:sleeves
npm run home:install
./tools/install-shortcuts.ps1 -Wallpaper -HomeOnly
npm run home:apply
npm run home:status
```

`home:materials` prepares checked [Poly Haven](https://polyhaven.com/license) walnut and plaster surfaces and six warm exterior views. `home:sleeves` requests the fixed public film editions in `tools/cache-sleeves.mjs` from [Cover Century](https://www.covercentury.com/). Both packs are optional and local. Neither builder queries a personal library. Existing files are preserved. Skip either command to use built-in surfaces or title labels instead. `npm run home:restore` reverses the paired selection.

### Regression checks

- `npm run test:picker` checks the native message path, wheel, cancellation, favorites and apply logic in an isolated Chrome profile. With the lighting pack it also tests taps on the LCD, both targets, filters, failure recovery, the shelf and the wide view.
- `node test/train-motion-pc.mjs` compares the view before a ticket press, its next frame and the full loop seam for both displays at each stop. `node --test test/table-motion.test.mjs` checks physical clearance, paper length, reduced motion and the idle loop.
- `npm run test:windows` checks isolated preferences, restore, a hidden WebView2 session and the packaged Windows pane in a blank Chrome profile. Set `GOSTER_EDGE=1` to use Edge. The tests do not change the actual Start menu or request administrator approval.
- `node test/home-panel-pc.mjs` sends ordinary and system close messages to hidden Windows forms. It also checks library activation, repeat routes, dialog protection, startup cancellation and fullscreen restore in an isolated WebView. It verifies that an explicit Exit remains in effect across a host restart.
- `node test/screen-layout-pc.mjs` checks edge placement, one-pixel occlusion, click races, automatic rearming, the Windows taskbar gap and the seekable stream with synthetic bytes.
- `node --test test/journey.test.mjs` checks the four timings, missing or late images, cleanup, display isolation and the narrow settings interface.
- `node test/desktop-settings-pc.mjs` runs the paired WebGL screens with a separate settings window, blank storage, synthetic music controls and no network. Install the optional pack to test all twelve stops, both train displays and artwork recovery.
- `node --test test/backgrounds.test.mjs test/wallpaper*.test.mjs` checks frame geometry, options, selection handoff, launch restrictions, pause, installation and recovery using temporary fixtures.

- `npm run test:desktop` exercises a fake library, controller, media player, local game list, explicit launch action, click wheel, jacket import, local audio using silent WAVs and floating dock with isolated Chrome profiles.
- `npm run test:media-transport` only targets a unique, silent, synthetic Chrome session through Windows. It checks album artwork, pause, play and track controls.
- `npm run test:wallpaper` builds an isolated copy and checks the six rooms, property events, media callbacks, reduced motion, fallback and network isolation.
- `npm run test:rooms` checks TV safe areas, poster textures, switching scenes, mobile layout and controller navigation.
- `npm run test:torrents` uses generated video, a local peer, the real engine, a new browser profile and temporary hosts. It checks exact selection, language, seeking, stop, resume, a concurrent Prepare/Play handoff and restarting a partial download.

- `npm run test:room-performance -- --studio` measures a disposable profile using the local pack. It checks the release of jacket resources and GPU buffers on close and the dormant context when playback opens. Omit `--studio` for procedural materials.
- `node --test test/case-motion.test.mjs test/feature-rail.test.mjs test/player-motion.test.mjs test/wallpaper.test.mjs` checks case clearances, sight lines, player geometry and reversible wallpaper changes.

Physical controllers, real app launch, signed-in music accounts, actual Wallpaper Engine rendering and mobile hardware require separate checks. No account data, game inventory or media is needed in a public test.

### Rendering checks

Isolated Chrome runs at 2560 × 1440 with verified materials and film editions measured frame submissions through the canvas state this app publishes. These are browser timings on one machine. They do not measure the compositor, decoder or physical screen.

| Operation | Earlier build | Tuned build |
| --- | --- | --- |
| First shelf submission in a fresh profile | 2.56 s | 2.47 s |
| First 1.18 seconds including idle time, 95th percentile gap | 76.1 ms | 16.3 ms |
| Longest gap in that same window | 195.3 ms | 79.6 ms |
| Quick reopen, three trials | 600–615 ms | 224–235 ms |

The first pass above included deliberate idle frames after the 950 ms camera move. The current benchmark separates those phases. It also times repeated selection, changing an open case and paging away and back twice. The page test includes the time from key input to the first new frame. On the full 14-case page, the two longest return gaps fell from 77 and 63 ms to 32 and 29 ms in paired trials.

A separate run of the extended benchmark measured a 1.26 s first submission, 119 frames per second during the camera move, 117 across seven selections and 120 switching between open cases. The longest gaps on two returns to the full row were 31.6 and 35.8 ms. Reopening took 65 to 72 ms. Results vary with driver state and system load. At rest the shelf settled at about 13 frames per second and the desk at 15. The portable Wallpaper Engine build has its own frame cap. The native pair uses the per-display settings above.

The shelf batches static woodwork, stages texture uploads during shader compilation and prepares the selected disc before the hinge opens. Cases in a row share identical geometry. During browsing, the selected and hovered cases get first access to two jacket updates per frame. Changing rows clears the queue. The final covers and the jacket reader keep their full detail. A desktop can reuse a single empty room for 20 seconds. Closing releases the cases and full-sized render buffers. Video playback, hiding the tab or leaving the page retires the spare graphics context.

## Design notes

The click wheel uses the [iPod classic user guide](https://cdsassets.apple.com/live/6GJYWVAV/user/ma1195_ipod_classic_160gb_user_guide.pdf) as an interaction reference. The original portable stereo and its physical controls take cues from [Sony Walkman](https://www.landing.love/sites/sonywalkman/), the larger typography from [Ultra Text](https://www.landing.love/sites/ultra-text/) and the pull-out spine interaction from [Jjangik](https://www.landing.love/sites/jjangik/) and the [Interaction Library](https://library.jjangik.kr/). See also the [Three.js showcase](https://threejsresources.com/showcase). These links are references only. See [artwork, model credits and licenses](../tools/coach/README.md), including the optional DualSense by Taohid Animation.
