# Light Loom comic maker: motion comics and face types

The files that change on `comics.lightloom.studio` to add motion comics and face types, based on the live site
as of 24 December 2026. This is not part of BrightSprouts and is not the whole site: `books.js`,
`comic-input.js`, the fonts, the books and the server code in `api/` stay as they are.

- `comic-motion.js`: the timeline, the canvas player, music, sounds, voices and video saving. Live since 25 December 2026.
- `comic-faces.js`: the face types (Classic, Toon, Anime, Chibi, Hero), face shapes and anime hair.
- `site-pages/home.html` is the studio home page (`index.html` one folder above `comics`) and `site-pages/hologram.html`
  is `hologram/index.html`. The home page also loads the comic scripts, so a new script or version number goes in both.
- Dark studio design (27 December 2026, waiting for approval, NOT live yet): new `style.css`, home page, comic maker layout
  with a live preview, grown-up figures for Hero and Anime people, and Hero as the starting face for Comics and Motion Comics.
  It also needs `fonts/instrument-sans.woff2` in `comics/fonts/` and `site-pages/img/` in `img/` at the top of the site.
- Page editor and publishing (27 December 2026, part of the same waiting redesign, NOT live yet):
  - `comic-looks.js`: 30 art styles, each a recipe that re-inks a finished drawing pixel by pixel on the device.
  - `comic-book.js`: page layouts, figure and speech bubble placement, covers, and the PDF, CBZ, EPUB and webtoon files.
  - `comic-pages.js`: the page editor (drag bubbles and tails, camera, mood, layouts, own pictures, undo) and the Publish tab.
  - What the reader changes is saved in the comic as `book`. Their own pictures go in the browser database `ll_art`.
  - Needs `fonts/bangers.woff2` and `fonts/patrick-hand.woff2` in `comics/fonts/` (Open Font License, licences alongside).
- The hologram app is called "Hologram & Animation". Credits are still called "AI holograms".
- The other files have small changes that connect these to the comic maker.

To put it live, upload these files (not this one) over the ones in the site's `comics` folder, `index.html` last.
Do not merge this folder into `main` as it is: `main` deploys to brightsprouts.academy.
