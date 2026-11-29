# Church Presenter

Browser-based church presentation software (replacement for Big Screen Church).
Chrome / Edge recommended (multi-screen placement); Firefox works too.

## Run

```bash
npm install
npm run dev          # development
npm run build && npm run preview   # production build — enables offline mode
npm run test:logic   # reducer/behaviour tests (no browser needed)
```

Offline start-up only works from the **production build** (it installs a service worker the
first time it loads online). Host the `dist/` folder anywhere static (GitHub Pages works —
paths are relative).

## Slide shape

All slides are drawn on one fixed canvas (default **16:9, 1920×1080**) and scaled to fit. The operator
preview, the line-break editor, the theme preview, Main and Stage all use it, so nothing changes with
window size. Change it in Settings → Screens (16:10, 4:3, 21:9, or *Match the Main screen*, which uses the
size the Main window reports). The status bar shows the current shape and turns amber if the real Main
screen is a different shape (black bars would show).

## Stage monitor

Has its own look: Settings → **Stage monitor** (shape — by default it follows the stage screen's own shape,
e.g. 4:3 — font, text size, word and letter spacing, "next" strip, 12/24-hour clock). It shows the clock, the
current slide filling the remaining space with your line breaks kept (text shrinks before a line may wrap),
and what's next.

## Pictures & videos

Right panel → **Pictures & videos**: import once, reuse in any playlist or template (the same file is never
stored twice). Import with the button, or drag files onto the window (drop on the playlist to add them
straight in). For a template placeholder (e.g. "Welcome"), select it and use *Picture → Choose…* in the item bar
or *Use here* in the library. HEIC / AVI / WMV can't be shown by browsers — convert to JPG / MP4 first.

## How a service runs

1. **Playlist** (left): pick or create one. *New playlist…* starts from a template with next
   Sunday's date pre-filled. Items: songs, scripture, pictures, slideshows, video, YouTube, blank.
2. **Settings → Screens**: press *Detect screens*, mark one screen **Main** and one **Stage**.
   Screens are remembered by name + resolution (not position), so re-plugging cables keeps the mapping.
3. **Main / Stage** buttons open the windows on those screens. Click each once (or press F) for fullscreen.
4. Operate with the keyboard — it also works while an output window has focus:

| Key | Action |
|-----|--------|
| ← ↑ → ↓ | Move the highlight (spatial: ↓ goes to the card below). Blue = on screen, steel-teal = highlighted (Space shows it) |
| Space / Enter | Show highlighted slide on screen; again = next slide; at the end it lines up the next item |
| PageUp / PageDown | Select previous / next playlist item (selecting never changes the screen) |
| Double-click item | Show it immediately |
| Alt+↑ / Alt+↓ | Reorder the selected item |
| B / C / Esc | Black / clear / restore |
| P / R | Play-pause / restart live video |
| O | Show / hide the overlay picture |

## Offline

* Songs, scripture text, pictures and videos live on the computer (localStorage + IndexedDB).
* Choosing a playlist and opening the screens re-checks everything and warns about anything that
  needs the internet (YouTube, missing media). Status bar shows ✓ Ready offline / ⚠ warnings.
* Scripture lookups are cached; text is copied into the playlist item when you add it.
* Settings → Backup downloads/restores playlists, songs, themes, settings (not media files).

## Backgrounds, transparent pictures, overlays

* **Background picture**: Settings → Look & themes → *Background picture* (choose from the library, fit mode,
  darken slider). Or in the Pictures & videos tab press *Background* on a picture. A single item can override it
  (item bar → *Background*: theme default / own picture / none).
* **Transparent PNG / WebP / GIF / SVG**: pictures are drawn over the background, never over a black box, so
  transparent areas show the background. Thumbnails sit on a checkerboard so you can see which are transparent.
  Item bar → *Picture fit*: show the whole picture or fill the screen.
* **Overlay**: a picture shown on top of whatever is live (logo, translation-caption QR code, lower third). Pick it
  with the *Overlay* button ⚙ or *Overlay* on a library picture; show/hide with the Overlay button or **O**. Position,
  size and opacity are adjustable, with a live preview. Black hides it too.

## Scripture

Free public-domain translations via bible-api.com (KJV, WEB, BBE, OEB, CUV/和合本), real published
text only. NIV/ESV/NLT are licensed: add a licensed provider in `src/utils/bible.ts` (`fetchPassage`).
Open a passage's **Edit text & layout…** (item bar) to see every slide exactly as it will appear on Main, fix text,
choose translations, and choose how verses are split (automatic by characters, fixed verses per slide, or manual).
The item bar also switches translations of an existing passage in one click. Accepts `John 3:16-18`, `jn 3:16`, `1 cor 13:4-7`, `Psalm 23`, `约翰福音 3:16`.

## Stream Deck / cues

*Inbound*: map Stream Deck buttons to the keys above. *Outbound*: Settings → Stream Deck & cues sets a
webhook URL called when an item goes on screen; per item set "Start captions" and/or a cue name
(Item options bar). Tag your translation QR-code picture with *Start captions*.

## Known limits / next

* YouTube uses the official embed (needs internet; YouTube may show ads). For anything critical add the video as a file.
* Google Drive song sync, DeepL translation, venue profiles and auto line-break learning are not built yet.
* Fullscreen needs one click per window (browser rule). Opening both windows with one click may be blocked by the pop-up blocker — the app tells you and you click the second button.

## Structure

```
src/stores/PresentationContext.tsx  state, reducer, keyboard, live sync, persistence
src/utils/   bible, screens, offline, media (IndexedDB), live snapshot, cues
src/components/output/              Main + Stage rendering (shared with the preview)
src/components/dialogs/             add item, scripture, settings, new playlist
```
