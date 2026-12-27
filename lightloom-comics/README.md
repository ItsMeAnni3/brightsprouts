# Light Loom Studio: comic maker, AI video studio and hologram camera

The files that have changed on `lightloom.studio` since 24 December 2026, as they are on the live site. This is not part of BrightSprouts and is not the whole site: `books.js`,
`comic-input.js`, the fonts, the books and the server code in `api/` stay as they are.

- `comic-motion.js`: the timeline, the canvas player, music, sounds, voices and video saving. Live since 25 December 2026.
- `comic-faces.js`: the face types (Classic, Toon, Anime, Chibi, Hero), face shapes and anime hair.
- `site-pages/home.html` is the studio home page (`index.html` one folder above `comics`) and `site-pages/hologram.html`
  is `hologram/index.html`. The home page also loads the comic scripts, so a new script or version number goes in both.
- Dark studio design (live since 27 December 2026): new `style.css`, home page, comic maker layout
  with a live preview, grown-up figures for Hero and Anime people, and Hero as the starting face for Comics and Motion Comics.
  It also needs `fonts/instrument-sans.woff2` in `comics/fonts/` and `site-pages/img/` in `img/` at the top of the site.
- Page editor and publishing (live since 27 December 2026):
  - `comic-looks.js`: 30 art styles, each a recipe that re-inks a finished drawing pixel by pixel on the device.
  - `comic-book.js`: page layouts, figure and speech bubble placement, covers, and the PDF, CBZ, EPUB and webtoon files.
  - `comic-pages.js`: the page editor (drag bubbles and tails, camera, mood, layouts, own pictures, undo) and the Publish tab.
  - What the reader changes is saved in the comic as `book`. Their own pictures go in the browser database `ll_art`.
  - Needs `fonts/bangers.woff2` and `fonts/patrick-hand.woff2` in `comics/fonts/` (Open Font License, licences alongside).
- Prices (live since 27 December 2026): Premium is $19.99 a month (30 comics, 20 AI holograms) and Animation is $15 a month. The amounts come from the server,
  `api/prices.php`, which is not in this repository. The pages show Animation and video credits only once AI video is switched on.
- `comic-art.js`: painted panels and short clips in the page editor. Hidden until AI video is switched on.
- `hologram-video/` is the AI video studio at `hologram/video/`: words or pictures to video, effects, pictures, storyboards,
  a free camera preview and a four-sided hologram view. It talks to `comics/api/art.php`. Clips stay in the browser database `ll_video`.
- `hologram-camera/closer.py` is the change that brings the live hologram camera close to the characters. Run it beside the
  hologram app's `js/main.js` (version 4); it writes `main.near.js`, which is live as `main.js?v=5`. The app itself is not kept here.
- Characters stand larger in comic panels and motion comics, and step back only where a speech bubble would touch a face.
- The hologram app is called "Hologram & Animation". Credits are still called "AI holograms".
- The other files have small changes that connect these to the comic maker.

To put it live, upload these files (not this one) over the ones in the site's `comics` folder, `index.html` last.
Do not merge this folder into `main` as it is: `main` deploys to brightsprouts.academy.
