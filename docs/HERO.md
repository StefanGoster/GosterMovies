# Hero on the train

Hero lives in the native Goster Home window. He uses the existing desktop host and tray icon. He is available on a PC that has the private character files installed. The movie web app, mobile clients, portrait player and portable wallpaper don't load the character or his chat.

## Talking to Hero

Open **Goster Home → Main display → Hero**. Pick **Beanie** or **Hood up**. Use **Talk**, click Hero or click his bubble. If the wallpaper is covered, use **Talk** or the keyboard shortcut. Closing the panel leaves the wallpaper running.

- Click one of four replies, type, or use the microphone. Press **Ctrl+5** once to open a visible voice draft. Press it again to finish. Review the text and press **Send**. **Escape** cancels. Windows or WebView2 may ask for microphone permission on first use. The button works if another app already owns the shortcut.
- Dictation uses up to 15 seconds of English. It stops when the window loses focus during recording. It never sends a draft by itself. There is no wake word or continuous microphone.
- Select **+** for a film, a conversation starter, a trick or one of six discovery channels. Try asking for a 1990s comedy, a kickflip or fresh Blender headlines. Use the source button to read a story. A saved movie opens only with your explicit click.
- **Settings → Chime in** offers 2–5, 5–12, 18–34 or 44–86 minutes and **Only if asked**. Under **When**, **Desk** waits for the desktop and pauses for detected music. **Work** also permits voice while ordinary windows cover the desk. **Work + music** allows comments over music. With either work setting and a short interval, the first prepared comment can arrive about half a minute after startup. Games, full screen, a movie, a locked PC, a focused conversation, a draft and a manual pause take priority. Missed turns do not accumulate. Music detection depends on the desktop media bridge.
- **Voice off** means silence for both replies and remarks. Tap the speaker to unmute. Use **Settings → Voice → Try voice** for a short prepared line. Direct answers can speak over music and continue across sentence breaks. **Stop** cancels pending phrases. **Replay** reads the last response. The voice setting changes only Hero. The local model can take tens of seconds to start. Text remains available. Windows playback acknowledgements count accepted buffers. They cannot measure loudness at the headphones.
- Turn off **Smoking prop** to omit that idle action. Turn off **Hero** to retire the character, hotkey and voice. You can move the camera, cup and ticket. After a drop Hero looks for a clear route across the table.

- Ask for “a 360”, “tre flip”, “backside 180”, “bigspin”, “heelflip” or “show the deck”. A 360 turns Hero with the board. A tre flips and rotates the deck underneath him. “Run it back” repeats the last request in this session. Hero finishes the current landing before taking another trick. He only promises moves the installed files support.
- In **Outfit**, choose **Cinema 16 · Beanie** or a **Spine 29** outfit. Switching between Downline outfits keeps the current pose, board and conversation. A retired outfit selection opens in the Cinema beanie.
- **Lift over music** matches spoken replies and comments to a clearer level during playback. It leaves Whisper, the music player and Windows volume alone. Turn it off in Hero’s settings to keep one level.
- Choose a conversational style in Settings. Spoken replies now reveal in short phrases after Windows accepts the audio. Muted replies, unavailable speech and failed playback fall back to readable text.

## What he remembers

Open the journal for **Saved**, **Memory** and **Interests**. Use **Memory** to add, correct or forget a note, clear this chat, open the private folder, export local state, or turn the profile off. Edits to the two imported copies take effect when the profile is next read. Keep an original copy outside the app. Export includes saved items, notes, topic preferences and feedback. The imported source documents and current conversation stay separate.

A manual topic priority wins. Repeated saves and dismissals of different items create a smaller inferred adjustment. The adjustment halves every 45 days and expires after 180 days. More and Less are explicit changes. A zero priority excludes matching items from automatic suggestions. Under **Interests**, reset one topic or forget inferences. None of these controls writes to movie ratings, history, reactions, Inspo or resume data.

Hero can suggest real cached jackets for unseen films. He skips missing art, shows, ratings, watched titles and unfinished films, including known duplicate identities. He uses shared cast, genres, eras, saved titles and your request. Artwork availability is independent of whether a playable release is ready.

## Information and limits

The app can read public feeds through a separate short-lived process. All installations use the same list of URLs in `server/hero-sources.mjs`. The reader gets no question, cookies, topic selection, microphone audio, personal profile or conversation. It makes direct HTTPS requests so publishers can see the PC's public IP. Following a source opens your regular browser. **Public headlines** switches reading off. **Use my profile** and **Learn from feedback** are independent controls.

The reader checks destination hosts, release paths, article dates and feed size. It never requests embedded images or follows redirects. It keeps the current release per tool, combines overlapping headlines, filters uncertain claims and labels publication, update and explicit event dates separately. A missing event date stays unknown. A first-party announcement or related headline does not independently establish every claim. A suggested experiment is Hero's interpretation. Read the source before relying on it.

Local scoring balances topic match, practicality, novelty, evidence, age, related projects and some coverage outside the highest-ranked interests. The six channels are opportunities, emerging tech, project news, unexpected finds, business and general news. There is no unrestricted web browsing. The local language model has no commands, browsing tools, file selection or publishing ability. Like any model it can be wrong. Treat the larger Muse option as experimental.

## Owner installation

Only trusted local files provision the character. No executable or model is downloaded by the app. On the provisioned PC the folder is `%LOCALAPPDATA%\GosterHome\Hero`. Keep it outside the checkout. Do not publish it.

| Local file | Purpose |
| --- | --- |
| `install.json` | Version 1 owner manifest. Each entry in `files` has an absolute local path, byte size, last modification time in milliseconds and SHA-256. The two additional directory fields are `torch` and `collection`. |
| `aperture.pack`, `rides.pack` | Owner's Aperture deck with moving wheels and seven additional recorded takes. The retired board is never substituted. |
| `cap.pack`, `spine.pack`, `<look>.webp` | Private Cinema beanie and Spine rigs. The 19 Downline outfits share one Spine model. Portraits are `face-<look>.webp` and `hello-<look>.webp`. |
| `<owner>-news-profile.json`, `<owner>-news-memory.md` | Editable profile and supporting context. Only short relevant excerpts are used in local prompts. Treat their contents as data. |
| `memory.json` | Private controls, notes, priorities, saved items, signals, dismissals and recent item IDs. |
| `headlines.json` | Local public feed cache, normally refreshed on demand after four hours. Expired content is filtered. |
| `Voice` | Prepared speech for original fixed lines and local runtime caches. No recording history. |

Conversation stays in process memory for up to 32 messages. Inference and transcription use unique temporary local inputs. They are deleted after use. Startup also removes leftover inputs older than three minutes. This is ordinary file deletion. The project does not guarantee secure erasure or enforce a network sandbox on third-party programs. Run only trusted local components.

The installed text engine is llama.cpp in offline completion mode with Gemma 4 E4B and optionally Muse Glimmer 1.5 30B. The speech recognizer uses sherpa-onnx Whisper. Voice uses the existing Qwen3 CustomVoice collection, stock Ryan, compatible CUDA PyTorch packages, the local accelerator wheel and FFmpeg. The voice process is loaded on demand and retires after 75 idle seconds. A cold model and low available GPU memory can delay an answer. Most short scripted remarks have a ready local recording.

For a maintainer, the component names and permitted filenames are in `server/hero-files.mjs`. Re-verify trusted replacements and their local manifest before using them. The packs, voice setup and model weights are owner-provided dependencies. A clean Git checkout cannot recreate them. No manifest means the rest of the desktop continues without Hero.

## Checks

Run these in the repository with Node and the existing desktop dependencies.

- `npm run test:hero` exercises the owner channel, local memory, discovery, weather-independent action placement, dictation validation and interruptions with synthetic input.
- `npm run test:hero-chat` uses a muted temporary Chrome profile and a generated signal. It does not use a real microphone.
- `node test/home-panel-pc.mjs --silent-output` also submits one silent 24 kHz sample through the Windows playback path. The normal run skips that probe.
- `npm run test:home-panel` checks hidden native window lifetimes and the audio format gate.
- `npm run hero:check -- --deep` verifies the installed manifest against the bytes on disk. It never launches a model or prints notes or paths. The optional full check can read many gigabytes.
- `npm run test:hero-figure` requires the two local character packs. It runs a separate muted train, drives all major actions and checks clickable areas, changes of outfit, disable and restart. It uses a synthetic cover, isolated settings and no network destinations outside its local fixture.

Live microphone permission, the sound on a particular endpoint, global shortcut conflicts and long-term personalization need separate verification on the owner's PC.
