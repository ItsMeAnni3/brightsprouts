// Light Loom Comics: the book. Lays a comic out as real pages, letters it, draws it on a canvas at any size,
// and packs it as files to publish (PDF, CBZ, EPUB, webtoon pictures). Everything happens on this device.
//
// A page is 1000 units wide. What the reader changes by hand lives in p.book and is stored as fractions of a
// panel, so it survives a new layout or page size:
//   { size, look, font, big, nums, cover:{off,kind,by,line}, pages:{id:layout}, panels:{id:{shot,mood,zoom,dx,dy,pic}}, words:{id:{x,y,k,w,tx,ty}} }
// Pages and panels are named by the id of their first beat.
const ComicBook = (function () {
  "use strict";
  const E = ComicEngine, F = ComicFaces, L = ComicLooks, INK = "#14131a", U = 1000, EDGE = 44;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), lerp = (a, b, k) => a + (b - a) * k;
  const SIZES = {
    comic10: { l: "Comic book, 7 x 10 in", w: 7, h: 10 }, us: { l: "American comic, 6.625 x 10.25 in", w: 6.625, h: 10.25 }, manga: { l: "Manga, 5.5 x 8.5 in", w: 5.5, h: 8.5 },
    pocket: { l: "Pocket manga, 5 x 8 in", w: 5, h: 8 }, novel: { l: "Graphic novel, 6 x 9 in", w: 6, h: 9 }, square: { l: "Picture book, 8.5 x 8.5 in", w: 8.5, h: 8.5 }, letter: { l: "Letter, 8.5 x 11 in", w: 8.5, h: 11 }
  };
  const FONTS = { neat: { l: "Classic lettering", f: '"Comic Neue","Comic Sans MS",cursive', w: 700, k: 1 }, hand: { l: "Handwritten", f: '"Patrick Hand","Comic Neue",cursive', w: 400, k: 1.1 }, loud: { l: "Bold capitals", f: '"Bangers","Comic Neue",cursive', w: 400, k: 1.04, caps: 1, sp: .035 } };
  const BIG = '"Bangers",Impact,sans-serif', TITLE = '"Dela Gothic One",Impact,sans-serif', PLAIN = '"Instrument Sans",system-ui,sans-serif';
  const isStrip = p => E.artStyle(p.style) === "webtoon";
  const book = p => p.book || (p.book = {});
  const sizeKey = p => SIZES[(p.book || {}).size] ? p.book.size : ({ manga: "manga", anime: "novel", kids: "square" }[E.artStyle(p.style)] || "comic10");
  const get = (p, box, id) => ((p.book || {})[box] || {})[id] || {};
  const put = (p, box, id, v) => { const b = book(p), t = b[box] || (b[box] = {}); const n = Object.assign({}, t[id], v); Object.keys(n).forEach(k => { if (n[k] === undefined) delete n[k]; }); if (Object.keys(n).length) t[id] = n; else delete t[id]; };

  // ============================================================
  // LAYOUTS: rows of panels (r) or columns of panels (c). t tilts the gap under a row, s slants the gaps in it.
  // ============================================================
  const LAY = {
    1: [{ r: [[1, [1]]] }],
    2: [{ r: [[1, [1]], [1, [1]]] }, { r: [[1.5, [1]], [1, [1]]] }, { r: [[1, [1, 1]]] }, { r: [[1, [1], 70], [1, [1]]] }],
    3: [{ r: [[1.25, [1]], [1, [1, 1]]] }, { r: [[1, [1.2, 1]], [1.25, [1]]] }, { r: [[1, [1]], [1, [1]], [1, [1]]] }, { c: [[1, [1]], [1.1, [1, 1]]] }, { r: [[1.2, [1], 60], [1, [1.2, 1], 0, 50]] }],
    4: [{ r: [[1, [1]], [1, [1.25, 1]], [1, [1]]] }, { r: [[1, [1.25, 1]], [1, [1, 1.25]]] }, { r: [[1.5, [1]], [1, [1, 1, 1]]] }, { c: [[1.15, [1]], [1, [1, 1, 1]]] }, { r: [[1.1, [1.3, 1], -60, 46], [1, [1, 1.3], 0, -46]] }],
    5: [{ r: [[1.1, [1]], [1, [1.2, 1]], [1, [1, 1.2]]] }, { r: [[1, [1.2, 1]], [1.15, [1]], [1, [1, 1.2]]] }, { r: [[1, [1, 1]], [1.15, [1, 1, 1]]] }, { r: [[1.1, [1], 54], [1, [1.3, 1], -40, 44], [1, [1, 1.2], 0, -40]] }],
    6: [{ r: [[1, [1.25, 1]], [1, [1, 1.25]], [1, [1.25, 1]]] }, { r: [[1.15, [1]], [1, [1.2, 1]], [1, [1, 1]], [1, [1]]] }, { r: [[1, [1, 1, 1]], [1.1, [1, 1, 1]]] }, { r: [[1, [1.3, 1], 46, 40], [1, [1, 1.3], -46, -40], [1, [1.2, 1], 0, 40]] }]
  };
  const words = t => (String(t || "").match(/\S+/g) || []).length;
  const load = pn => pn.beats.reduce((n, b) => n + (b.t === "line" || b.t === "caption" ? words(b.text) : b.t === "sfx" ? 3 : 0), 0);
  const seedOf = pg => (pg.panels[0].beats[0].id * 7 + pg.n * 3) % 97;
  function layoutOf(p, pg) {
    const list = LAY[Math.min(6, pg.panels.length)], own = get(p, "pages", pg.id).lay;
    if (own !== undefined && list[own]) return own;
    const straight = list.map((l, i) => i).filter(i => !(list[i].r || []).some(r => r[2] || r[3]) && !(list[i].c && load(pg.panels[0]) > 26) && !(list[i].r || []).some(r => r[1].length > 2));
    const use = E.artStyle(p.style) === "manga" ? straight.concat(list.map((l, i) => i).filter(i => (list[i].r || []).some(r => r[2] || r[3]))) : E.artStyle(p.style) === "kids" ? straight.slice(0, 2) : straight;
    return use[seedOf(pg) % use.length];
  }
  /** Works out every panel's corners. k shrinks the tilts to suit a small picture. */
  function shape(lay, n, box, gx, gy, rtl, loads, k) {
    const out = [], [X0, Y0, X1, Y1] = box, W = X1 - X0, H = Y1 - Y0;
    if (lay.c) {
      const tw = lay.c.reduce((a, c) => a + c[0], 0), wide = W - gx * (lay.c.length - 1); let x = X0;
      lay.c.forEach(c => { const w = wide * c[0] / tw, th = c[1].reduce((a, b) => a + b, 0), high = H - gy * (c[1].length - 1); let y = Y0; c[1].forEach(k => { const h = high * k / th; out.push([[x, y], [x + w, y], [x + w, y + h], [x, y + h]]); y += h + gy; }); x += w + gx; });
    } else {
      let i = 0; const hs = lay.r.map(r => { const mine = loads ? loads.slice(i, i + r[1].length) : []; i += r[1].length; return r[0] * (1 + Math.min(.55, Math.max(0, ...mine.map(v => v - 9)) / 46)); });
      const th = hs.reduce((a, b) => a + b, 0), high = H - gy * (hs.length - 1); let y = Y0, tiltAbove = 0;
      lay.r.forEach((r, ri) => {
        const h = high * hs[ri] / th, tilt = ri < lay.r.length - 1 ? (r[2] || 0) * (k || 1) : 0, slant = (r[3] || 0) * (k || 1), tw = r[1].reduce((a, b) => a + b, 0), wide = W - gx * (r[1].length - 1);
        const top = x => y + tiltAbove * ((x - X0) / W - .5), bot = x => y + h + tilt * ((x - X0) / W - .5); let x = X0;
        r[1].forEach((part, ci) => {
          const w = wide * part / tw, a = ci ? slant / 2 : 0, b = ci < r[1].length - 1 ? slant / 2 : 0, l = x, e = x + w;
          out.push([[l + a, top(l + a)], [e + b, top(e + b)], [e - b, bot(e - b)], [l - a, bot(l - a)]]); x += w + gx;
        }); y += h + gy; tiltAbove = tilt;
      });
    }
    return out.slice(0, n).map(q => rtl ? [q[1], q[0], q[3], q[2]].map(([x, y]) => [X0 + X1 - x, y]) : q);
  }
  const bounds = q => { const xs = q.map(a => a[0]), ys = q.map(a => a[1]), x = Math.min(...xs), y = Math.min(...ys); return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y }; };

  /** Every page of the comic, ready to draw. strip forces the scrolling webtoon form. */
  function build(p, strip) {
    const st = E.artStyle(p.style), tall = strip || st === "webtoon", b = p.book || {}, S = SIZES[sizeKey(p)], out = [];
    if (!(b.cover && b.cover.off)) out.push({ kind: "cover", id: "cover", W: U, H: tall ? 1500 : Math.round(U * S.h / S.w), panels: [], strip: tall });
    E.buildPages(p, p.style).forEach(pg => {
      pg.id = pg.panels[0].beats[0].id; const n = pg.panels.length, first = pg.n === 1 && b.cover && b.cover.off, scene = p.scenes[pg.scene];
      const page = { kind: "page", id: pg.id, n: pg.n, scene, W: U, strip: tall, first };
      if (tall) {
        let y = first ? 230 : 90;
        page.panels = pg.panels.map(pn => { const inset = ["medium", "over"].includes(pn.shot) ? 70 : 0, h = { wide: 800, full: 1240, low: 1160, close: 960, two: 980, medium: 860, over: 900 }[pn.shot] + Math.min(520, load(pn) * 11), q = [[inset, y], [U - inset, y], [U - inset, y + h], [inset, y + h]]; y += h + (pn.mood === "calm" ? 210 : 150); return { q, pn, id: pn.beats[0].id, bare: !inset }; });
        page.H = y - 60;
      } else {
        page.H = Math.round(U * S.h / S.w); page.lay = layoutOf(p, pg);
        const rtl = E.STYLES[p.style].rtl, gx = st === "manga" ? 13 : 16, gy = st === "manga" ? 26 : 16, foot = b.nums === false ? EDGE : 62;
        page.panels = shape(LAY[Math.min(6, n)][page.lay], n, [EDGE, first ? 150 : EDGE, U - EDGE, page.H - foot], gx, gy, rtl, pg.panels.map(load)).map((q, i) => ({ q, pn: pg.panels[i], id: pg.panels[i].beats[0].id }));
      }
      page.panels.forEach(g => { g.box = bounds(g.q); g.scene = scene; g.strip = tall; }); out.push(page);
    });
    return out;
  }

  // ============================================================
  // ART
  // ============================================================
  const pics = new Map();
  const canvas = (w, h) => { const c = document.createElement("canvas"); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; };
  function svgPic(key, svg, w, h) {        // SVG drawn once into a bitmap; only the most recent are kept
    if (pics.has(key)) { const v = pics.get(key); pics.delete(key); pics.set(key, v); return v; }
    const v = new Promise(ok => { const i = new Image(); i.onload = () => { const c = canvas(w, h); c.getContext("2d").drawImage(i, 0, 0, c.width, c.height); ok(c); }; i.onerror = () => ok(canvas(1, 1)); i.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg()); });
    pics.set(key, v); if (pics.size > 40) pics.delete(pics.keys().next().value); return v;
  }
  const BOX = { x: -16, y: -28, w: 132, h: 160 };
  const step = h => [220, 440, 880, 1500, 2300].find(s => s >= h) || 2300;
  function castOf(p, name) { return p.cast.find(c => c.name === name) || { name }; }
  function figurePic(p, name, mood, tallPx) {
    const c = castOf(p, name), st = E.artStyle(p.style), look = F.of(p, c), h = step(tallPx), w = Math.round(h * BOX.w / BOX.h);
    return svgPic(["f", st, name, c.kind, look, c.shape, mood, h].join("|"), () => `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="${BOX.x} ${BOX.y} ${BOX.w} ${BOX.h}">${ComicStudio._draw.figure(c, mood, st, "", look)}</svg>`, w, h);
  }
  function scenePic(p, s, pn, W, H) {
    const st = E.artStyle(p.style), w = Math.min(2600, Math.round(W)), h = Math.min(3200, Math.round(H)), plain = pn.shot === "close" && pn.mood !== "calm";
    return svgPic(["b", st === "kids", s.place, s.time, plain ? pn.mood : pn.shot === "full", w, h].join("|"), () => ComicStudio._draw.background(s, pn, false, st).replace(/^<svg [^>]*>/, `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 320 200" preserveAspectRatio="xMidYMax slice">`), w, h);
  }
  /** Where the characters stand in a panel, in page units: x is the middle, u is the size of one figure unit. */
  function cast(p, g) { if (!g.cast) letter(p, g); return g.cast; }
  function stand(p, g, size) {
    const { pn, box } = g, st = E.artStyle(p.style), n = pn.who.length, own = get(p, "panels", g.id); if (!n || own.pic && !own.painted) return [];      // a painted panel keeps everybody where the drawing had them
    const tall = pn.who.map(w => { const c = castOf(p, w); return F.tall(c, F.of(p, c), st); }), talk = Math.min(.2, load(pn) / 170);
    const share = { wide: .8, full: .92, medium: .9, two: .86, over: .86, low: .96, close: 1 }[pn.shot] - talk, slot = box.w * (n > 1 ? .96 : .92) / n;      // big in the panel, with room left for what they say
    return pn.who.map((name, i) => {
      const [, vy, , vh] = ComicStudio._draw.crop(pn.shot, castOf(p, name), F.of(p, castOf(p, name)), st).split(" ").map(Number), rtl = E.STYLES[p.style].rtl, k = rtl ? n - 1 - i : i;
      const u = Math.min(box.h * share / vh, slot / (n > 1 ? (tall[i] ? 47 : 62) : tall[i] ? 54 : 70)) * size, x = box.x + box.w / 2 + (k - (n - 1) / 2) * slot, feet = pn.shot === "wide" || pn.shot === "full";
      const base = box.y + box.h * (feet ? .975 : 1), top = base - (vy + vh) * u;        // where figure unit 0 lands
      return { name, x, u, top, head: tall[i] ? { x: x - 21 * u, y: top + 5 * u, w: 42 * u, h: 43 * u } : { x: x - 33 * u, y: top + 8 * u, w: 66 * u, h: 66 * u }, mouth: { x, y: top + (tall[i] ? 38 : 58) * u } };
    });
  }
  const artKeys = new Map();
  async function panelArt(p, g, scale, blank) {
    const { pn, box, scene } = g, own = get(p, "panels", g.id), look = (p.book || {}).look || "clean", st = E.artStyle(p.style), w = box.w * scale, h = box.h * scale;
    const key = JSON.stringify([p.id, st, p.faces, look, blank, g.id, Math.round(w), Math.round(h), scene.place, scene.time, pn.shot, pn.mood, own, pn.who.map(n => { const c = castOf(p, n); return [n, c.kind, c.face, c.shape]; }), cast(p, g).map(f => Math.round(f.u * 50)), load(pn)]);
    if (artKeys.has(key)) { const v = artKeys.get(key); artKeys.delete(key); artKeys.set(key, v); return v; }
    const c = canvas(w, h), x = c.getContext("2d", { willReadFrequently: true }); x.fillStyle = "#fff"; x.fillRect(0, 0, c.width, c.height);
    if (!blank) {
      const z = own.zoom || 1, dx = (own.dx || 0) * w, dy = (own.dy || 0) * h; let mine = null;
      if (own.pic) mine = await picture(own.pic);
      const bg = mine ? null : await scenePic(p, scene, pn, w, h), men = mine ? [] : await Promise.all(cast(p, g).map(f => figurePic(p, f.name, pn.mood, BOX.h * f.u * scale * Math.min(z, 1.6))));
      x.save(); x.translate(w / 2 + dx, h / 2 + dy); x.scale(z, z); x.translate(-w / 2, -h / 2); x.imageSmoothingQuality = "high";
      if (mine) { const k = Math.max(w / mine.width, h / mine.height); x.drawImage(mine, (w - mine.width * k) / 2, (h - mine.height * k) / 2, mine.width * k, mine.height * k); }
      else { const over = 1 + Math.max(Math.abs(own.dx || 0), Math.abs(own.dy || 0)) * 2; x.drawImage(bg, w / 2 - w * over / 2, h - h * over + (over - 1) * h / 2, w * over, h * over);
        cast(p, g).forEach((f, i) => { const s = f.u * scale; x.drawImage(men[i], (f.x - box.x) * scale + (BOX.x - 50) * s, (f.top - box.y) * scale + BOX.y * s, BOX.w * s, BOX.h * s); }); }
      x.restore();
      if (st === "manga" && look === "clean" && !mine) { const d = x.getImageData(0, 0, c.width, c.height), a = d.data; for (let i = 0; i < a.length; i += 4) a[i] = a[i + 1] = a[i + 2] = (a[i] * .3 + a[i + 1] * .59 + a[i + 2] * .11 - 128) * 1.14 + 128; x.putImageData(d, 0, 0); }
      if (!mine || own.painted !== look) L.apply(c, look, scale);      // the painter has already finished it in this style
      if (look === "clean" && (st === "manga" || st === "comic") && !mine) { const s = Math.max(2, 7 * scale), t = canvas(s, s), k = t.getContext("2d"); k.fillStyle = st === "manga" ? "#000" : "#e5007d"; k.beginPath(); k.arc(s / 2, s / 2, s * .24, 0, 7); k.fill(); x.save(); x.globalAlpha = .11; x.fillStyle = x.createPattern(t, "repeat"); x.fillRect(0, 0, c.width, c.height); x.restore(); }
    }
    if (w * h < 1.6e6) { artKeys.set(key, c); let n = 0; artKeys.forEach(v => { n += v.width * v.height; }); while (n > 2.4e7 && artKeys.size > 1) { const k = artKeys.keys().next().value; n -= artKeys.get(k).width * artKeys.get(k).height; artKeys.delete(k); } }
    return c;
  }

  // ---------- The reader's own pictures, kept in this browser's database ----------
  let dbp; const db = () => dbp || (dbp = new Promise((ok, no) => { const r = indexedDB.open("ll_art", 1); r.onupgradeneeded = () => r.result.createObjectStore("pics"); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); }));
  const inDb = (mode, f) => db().then(d => new Promise((ok, no) => { const t = d.transaction("pics", mode), r = f(t.objectStore("pics")); t.oncomplete = () => ok(r && r.result); t.onerror = t.onabort = () => no(t.error); }));
  const opened = new Map();
  function openPic(blob) { return new Promise((ok, no) => { const i = new Image(), u = URL.createObjectURL(blob); i.onload = () => { ok(i); setTimeout(() => URL.revokeObjectURL(u), 4000); }; i.onerror = () => { URL.revokeObjectURL(u); no(new Error("picture")); }; i.src = u; }); }
  function picture(id) { if (!opened.has(id)) opened.set(id, inDb("readonly", s => s.get(id)).then(b => b ? openPic(b) : null).catch(() => null)); return opened.get(id); }
  async function addPicture(p, panel, file) {
    const i = await openPic(file), k = Math.min(1, 2400 / Math.max(i.width, i.height)), c = canvas(i.width * k, i.height * k), x = c.getContext("2d"); x.fillStyle = "#fff"; x.fillRect(0, 0, c.width, c.height); x.drawImage(i, 0, 0, c.width, c.height);
    const b = await jpeg(c, .92), id = p.id + ":" + panel + ":" + Date.now().toString(36); await inDb("readwrite", s => s.put(b, id)); return id;
  }
  const keepBlob = (id, blob) => inDb("readwrite", s => s.put(blob, id)).then(() => id), blobOf = id => inDb("readonly", s => s.get(id));
  /** What the painter works from: one panel as drawn, without its words, and one character alone on white. */
  async function rough(p, g) {
    await ready(); const book = Object.assign({}, p.book, { look: "clean", panels: Object.assign({}, (p.book || {}).panels, { [g.id]: Object.assign({}, get(p, "panels", g.id), { pic: undefined, painted: undefined }) }) });
    return panelArt(Object.assign({}, p, { book }), { id: g.id, pn: g.pn, box: g.box, q: g.q, scene: g.scene, strip: g.strip }, Math.min(2, 1280 / Math.max(g.box.w, g.box.h)));
  }
  async function alone(p, name) { const f = await figurePic(p, name, "calm", 1500), c = canvas(768, 1024), x = c.getContext("2d"), h = 960, w = h * f.width / f.height; x.fillStyle = "#fff"; x.fillRect(0, 0, 768, 1024); x.imageSmoothingQuality = "high"; x.drawImage(f, 384 - w / 2, 48, w, h); return c; }
  function forget(pid) { inDb("readwrite", s => s.delete(IDBKeyRange.bound(pid + ":", pid + ":\uffff"))).catch(() => {}); }

  // ============================================================
  // LETTERING
  // ============================================================
  const strict = p => p.framed || p.from === "idea" || p.from === "ai";
  function itemsOf(p, g) {
    const { pn } = g, out = [], spoken = pn.beats.some(b => b.t === "line" || b.t === "caption"), st = E.artStyle(p.style);
    pn.beats.forEach(b => {
      if (!String(b.text || "").trim() && b.t !== "sfx") return;
      if (b.t === "caption" || b.t === "line") out.push({ id: b.id, b, t: b.t, how: b.how || "says", text: b.text });
      else if (b.t === "sfx") { const x = b.key && E.SFX[b.key]; out.push({ id: b.id, b, t: "sfx", text: x ? (E.jp(p.style) ? x.ro : x.en) : b.text, jp: x && E.jp(p.style) ? x.jp : "" }); }
      else if (b.t === "action" && !(strict(p) && spoken) && !out.some(o => o.t === "act")) out.push({ id: b.id, b, t: "act", text: b.text });
    });
    return out.filter(o => o.text).sort((a, b) => ({ caption: 0, line: 1, act: 2, sfx: 3 }[a.t] - { caption: 0, line: 1, act: 2, sfx: 3 }[b.t]));
  }
  const paper = canvas(1, 1).getContext("2d");
  const base = (p, strip) => (strip ? 36 : { manga: 25, kids: 27, anime: 24 }[E.artStyle(p.style)] || 21.5) * ((p.book || {}).big || 1);
  function fontOf(p, it, fs) {
    if (it.t === "sfx") return `400 ${fs}px ${BIG}`;
    const f = FONTS[(p.book || {}).font] || FONTS.neat; return `${it.how === "thinks" ? "italic " : ""}${f.w} ${fs * f.k}px ${f.f}`;
  }
  function wrap(text, max) {
    const out = []; let line = "";
    String(text).split(/\s+/).filter(Boolean).forEach(w => { const t = line ? line + " " + w : w; if (line && paper.measureText(t).width > max) { out.push(line); line = w; } else line = t; });
    if (line) out.push(line); return out;
  }
  function measure(p, it, box, shrink, strip) {
    const own = get(p, "words", it.id), F0 = FONTS[(p.book || {}).font] || FONTS.neat, caps = it.t !== "sfx" && (F0.caps || E.artStyle(p.style) === "comic" && it.t === "line");
    const fs = it.t === "sfx" ? Math.min(box.w, box.h) * .165 * (own.k || 1) : base(p, strip) * shrink * (own.k || 1) * ({ shouts: 1.16, whispers: .9 }[it.how] || 1) * (it.t === "act" ? .93 : 1);
    const text = caps ? it.text.toUpperCase() : it.text; paper.font = fontOf(p, it, fs); it.fs = fs;
    const full = paper.measureText(text).width, long = Math.max(...text.split(/\s+/).map(w => paper.measureText(w).width));
    if (it.t === "sfx") { const wide = Math.max(full, it.jp ? [...it.jp].length * fs * .64 : 0) * 1.1 + fs * .3, m = Math.min(1, box.w * .8 / wide); it.fs = fs * m; it.lines = [text]; it.w = wide * m; it.h = it.fs * (it.jp ? 1.9 : 1.25); return it; }
    const lh = fs * 1.16, note = it.t !== "line", want = Math.sqrt(full * lh * (note ? 5 : 2.5)) * (own.w || 1), max = clamp(want, long, Math.max(long, box.w * (note ? .86 : .7)));
    let lines = wrap(text, max); const n = lines.length;       // the narrowest width that keeps the same number of lines gives an even block
    for (let lo = Math.max(long, full / n * .9), hi = max, i = 0; i < 7 && n > 1; i++) { const mid = (lo + hi) / 2, l = wrap(text, mid); if (l.length <= n) { lines = l; hi = mid; } else lo = mid; }
    const ws = lines.map(l => paper.measureText(l).width), tw = Math.max(...ws), th = lines.length * lh; Object.assign(it, { lines, lh, tw, th });
    if (note) { it.w = tw + fs * 1.15; it.h = th + fs * .8; return it; }
    let w = tw + fs * 1.5, h = th + fs * 1.2;                   // grow the balloon until every line sits inside its curve
    const fits = () => lines.every((l, i) => { const y = Math.max(Math.abs(i * lh - th / 2), Math.abs((i + 1) * lh - th / 2)) - fs * .16, x = ws[i] / 2 + fs * .34; return Math.pow(x / (w / 2), 2.7) + Math.pow(Math.max(0, y) / (h / 2), 2.7) <= 1; });
    for (let i = 0; i < 30 && !fits(); i++) { w += fs * .16; h += fs * .1; }
    if (it.how === "shouts") { w *= 1.34; h *= 1.36; } if (it.how === "thinks") { w *= 1.2; h *= 1.3; } it.w = w; it.h = h; return it;
  }
  const over = (a, b) => Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));
  const inside = (q, x, y) => { let c = false; for (let i = 0, j = q.length - 1; i < q.length; j = i++) if (q[i][1] > y !== q[j][1] > y && x < (q[j][0] - q[i][0]) * (y - q[i][1]) / (q[j][1] - q[i][1]) + q[i][0]) c = !c; return c; };
  /** Finds a clear place for everything that is said: off the faces, near the speaker, in reading order. */
  function letter(p, g) {       // the people start as big as the panel allows and step back only when their own words would land on a face
    if (g.items) return g.items;
    if (!g.cast) { let best = null;       // judged on where the words would go by themselves, so moving a bubble never changes anyone's size
      for (const size of [1, .9, .81, .73, .66]) { const men = stand(p, g, size), t = lettering(p, g, men, true); if (!best || t.bad < best.bad - .02) best = Object.assign(t, { men }); if (t.bad < .04 || !men.length) break; }
      g.cast = best.men; if (!best.moved) return g.items = best.items;
    }
    return g.items = lettering(p, g, g.cast).items;
  }
  function lettering(p, g, men, auto) {
    const { box, strip } = g, items = itemsOf(p, g), rtl = E.STYLES[p.style].rtl && !strip, way = rtl ? -1 : 1;
    let best = null, moved = false;
    for (const shrink of [1, .92, .84, .76, .68]) {
      const done = []; let bad = 0;
      items.forEach((it0, n) => {
        const it = measure(p, Object.assign({}, it0), box, shrink, strip), own = get(p, "words", it.id), who = men.find(m => m.name === it.b.who);
        if (own.x !== undefined) moved = true;
        if (own.x !== undefined && !auto) { it.x = box.x + own.x * box.w; it.y = box.y + own.y * box.h; done.push(it); return; }
        const pad = it.t === "line" ? 9 : 7, xa = box.x + it.w / 2 + pad, xb = box.x + box.w - it.w / 2 - pad, ya = box.y + it.h / 2 + pad, yb = box.y + box.h - it.h / 2 - pad; let top = null;
        const before = done.filter(d => d.t === "caption" || d.t === "line").pop();
        for (let i = 0; i <= 12; i++) for (let j = 0; j <= 18; j++) {
          const x = xa > xb ? box.x + box.w / 2 : lerp(xa, xb, i / 12), y = ya > yb ? box.y + box.h / 2 : lerp(ya, yb, j / 18), me = { x: x - it.w / 2, y: y - it.h / 2, w: it.w, h: it.h }, area = it.w * it.h; let cost = 0, hit = 0;
          done.forEach(d => { const o = over({ x: me.x - 5, y: me.y - 5, w: me.w + 10, h: me.h + 10 }, { x: d.x - d.w / 2, y: d.y - d.h / 2, w: d.w, h: d.h }); if (o) hit += .25 + o / Math.min(area, d.w * d.h); });
          men.forEach(m => { const o = over(me, m.head); if (o) hit += (it.t === "sfx" ? 1.5 : 1) * o / Math.min(area, m.head.w * m.head.h) * 1.3; });
          [[0, -1], [0, 1], [-1, 0], [1, 0]].forEach(([a, b]) => { if (!inside(g.q, x + a * it.w * .5, y + b * it.h * .5)) hit += .3; });
          if (it.t === "sfx") done.forEach(d => { const m = d.t === "line" && men.find(q => q.name === d.b.who); if (m) for (let k = .15; k < 1; k += .17) if (Math.abs(lerp(d.x, m.mouth.x, k) - x) < it.w / 2 + 6 && Math.abs(lerp(d.y, m.mouth.y, k) - y) < it.h / 2) hit += .12; });      // not across a tail
          cost += hit * 900;
          const fx = (x - box.x) / box.w, fy = (y - box.y) / box.h;
          if (it.t === "caption") cost += fy * 130 + (rtl ? 1 - fx : fx) * 60;
          else if (it.t === "act") cost += (1 - fy) * 130 + Math.abs(fx - .5) * 20;
          else if (it.t === "sfx") cost += Math.abs(fy - .45) * 30 + Math.abs(fx - (rtl ? .22 : .78)) * 40;
          else { cost += fy * 95 + (who ? Math.abs(x - who.x) / box.w * 80 : Math.abs(fx - .5) * 20); if (who && y > who.mouth.y) cost += 160; }
          if (before && it.t === "line") { const lower = y - before.y, along = (x - before.x) * way; if (lower < it.h * .12 && along < (it.w + before.w) * .4) cost += 420; if (lower < -it.h * .3) cost += 300; }
          if (!top || cost < top.cost) top = { x, y, cost, hit };
        }
        it.x = top.x; it.y = top.y; if (it.t !== "sfx") bad += top.hit + (it.t === "line" && who && top.y > who.mouth.y ? .08 : 0); done.push(it);
      });
      if (!best || bad < best.bad - .02) best = { done, bad }; if (best.bad < .04) break;
    }
    best.done.forEach(it => {
      if (it.t !== "line") return; const own = get(p, "words", it.id), who = men.find(m => m.name === it.b.who);
      if (own.tx !== undefined) it.tail = { x: box.x + own.tx * box.w, y: box.y + own.ty * box.h };
      else if (who) { const up = it.y + it.h / 2 < who.head.y + who.head.h * .25, dx = who.mouth.x - it.x, dy = (up ? who.head.y + who.head.h * (it.how === "thinks" ? 0 : .1) : who.mouth.y) - it.y, d = Math.hypot(dx, dy) || 1, rim = 1 / Math.pow(Math.pow(Math.abs(dx / d) / (it.w / 2), 2.7) + Math.pow(Math.abs(dy / d) / (it.h / 2), 2.7), 1 / 2.7), far = clamp((d - rim) * (up ? .86 : .62), it.fs * .9, it.fs * 7); it.tail = d > rim * .7 ? { x: it.x + dx / d * (rim + far), y: it.y + dy / d * (rim + far) } : null; }
    });
    return { items: best.done, bad: best.bad, moved };
  }
  function balloon(x, it) {       // the outline, around 0,0
    const a = it.w / 2, b = it.h / 2, n = it.how === "shouts" ? 30 : 64; x.beginPath();
    if (it.how === "thinks") { const k = Math.max(9, Math.round((a + b) / (it.fs * 1.05))); for (let i = 0; i < k; i++) { const t = i / k * Math.PI * 2, r = Math.min(b * .55, it.fs * .95), c = Math.cos(t), s = Math.sin(t); x.moveTo(c * (a - r) + r, s * (b - r)); x.arc(c * (a - r), s * (b - r), r, 0, 7); } x.moveTo(a * .82, 0); x.ellipse(0, 0, a * .82, b * .8, 0, 0, 7); return; }
    for (let i = 0; i <= n; i++) { const t = i / n * Math.PI * 2, c = Math.cos(t), s = Math.sin(t), r = it.how === "shouts" ? (i % 2 ? .87 + ((i * 7) % 5) * .032 : .76) : 1; x.lineTo(Math.sign(c) * Math.pow(Math.abs(c), 2 / 2.7) * a * r, Math.sign(s) * Math.pow(Math.abs(s), 2 / 2.7) * b * r); }
    x.closePath();
  }
  function tailPath(x, it) {
    const tx = it.tail.x - it.x, ty = it.tail.y - it.y, d = Math.hypot(tx, ty) || 1, nx = -ty / d, ny = tx / d, w = Math.min(it.fs * .62, it.w * .2), bx = clamp(tx * .3, -it.w * .26, it.w * .26), by = clamp(ty * .3, -it.h * .2, it.h * .2), bend = it.fs * .55 * (it.id % 2 ? 1 : -1), mx = lerp(bx, tx, .62) + nx * bend, my = lerp(by, ty, .62) + ny * bend;
    x.beginPath(); x.moveTo(bx + nx * w, by + ny * w); x.quadraticCurveTo(mx + nx * w * .4, my + ny * w * .4, tx, ty); x.quadraticCurveTo(mx - nx * w * .4, my - ny * w * .4, bx - nx * w, by - ny * w); x.closePath();
  }
  const INKS = { rednoir: "#e8182c", riso: "#ff4f6d", risogreen: "#ffb000", stamp: "#c8283a", sepia: "#f6dfae", neon: "#7dfbff", midnight: "#bcd4ff", haunted: "#cdeaa0", frost: "#cfeefb", candy: "#ff5fa2", rose: "#ff9fae", vapor: "#b8f7ff" };      // sound effects printed in the style's own ink
  function drawItem(x, p, it, strip) {
    const st = E.artStyle(p.style), F0 = FONTS[(p.book || {}).font] || FONTS.neat, lw = it.fs * (it.how === "shouts" ? .15 : .115); x.save(); x.translate(it.x, it.y); x.lineJoin = "round"; x.lineCap = "round"; x.textAlign = "center"; x.textBaseline = "alphabetic"; x.font = fontOf(p, it, it.fs);
    if (it.t === "sfx") {
      const look = (p.book || {}).look, grey = st === "manga" || ["noir", "tone", "wash", "pencil", "wood", "news", "blueprint", "chalk"].includes(look); x.rotate(it.id % 2 ? -.13 : .1); x.transform(1, 0, -.12, 1, 0, 0);
      const y = it.jp ? -it.fs * .1 : it.fs * .34; x.strokeStyle = grey ? "#fff" : INK; x.lineWidth = it.fs * .26; x.strokeText(it.lines[0], 0, y); x.strokeStyle = grey ? INK : "#fff"; if (!grey) { x.lineWidth = it.fs * .1; x.strokeText(it.lines[0], 0, y); }
      x.fillStyle = grey ? INK : INKS[look] || { comic: "#ffd500", kids: "#ff5b8a", webtoon: "#ff3d5f" }[st] || "#ff3d7f"; x.fillText(it.lines[0], 0, y);
      if (it.jp) { x.font = `900 ${it.fs * .62}px "Hiragino Kaku Gothic ProN","Yu Gothic","Noto Sans JP",sans-serif`; x.strokeStyle = "#fff"; x.lineWidth = it.fs * .2; x.strokeText(it.jp, 0, it.fs * .62); x.fillStyle = INK; x.fillText(it.jp, 0, it.fs * .62); } x.restore(); return;
    }
    if (it.t !== "line") {
      x.fillStyle = it.t === "act" ? "#fff" : st === "comic" && !L.own((p.book || {}).look) ? "#ffe04a" : st === "manga" ? "#fff" : "#fffaf0"; x.strokeStyle = INK; x.lineWidth = it.fs * .1; x.beginPath(); x.rect(-it.w / 2, -it.h / 2, it.w, it.h); x.fill(); x.stroke();
    } else {
      x.strokeStyle = INK; x.lineWidth = lw * 2; const think = it.how === "thinks", dots = think && it.tail ? [.42, .7, .95].map((k, i) => ({ x: (it.tail.x - it.x) * k, y: (it.tail.y - it.y) * k, r: it.fs * [.42, .3, .2][i] })).filter(d => Math.pow(Math.abs(d.x) / (it.w / 2), 2) + Math.pow(Math.abs(d.y) / (it.h / 2), 2) > 1.05) : [];
      if (it.how === "whispers") x.setLineDash([it.fs * .42, it.fs * .34]);
      balloon(x, it); x.stroke(); if (it.tail && !think) { tailPath(x, it); x.stroke(); } x.setLineDash([]); dots.forEach(d => { x.beginPath(); x.arc(d.x, d.y, d.r, 0, 7); x.stroke(); });
      x.fillStyle = "#fff"; balloon(x, it); x.fill(); if (it.tail && !think) { tailPath(x, it); x.fill(); } dots.forEach(d => { x.beginPath(); x.arc(d.x, d.y, d.r, 0, 7); x.fill(); });
    }
    if (F0.sp && "letterSpacing" in x) x.letterSpacing = it.fs * F0.sp + "px";
    x.fillStyle = it.how === "whispers" ? "#4a4854" : INK; it.lines.forEach((l, i) => x.fillText(l, 0, -it.th / 2 + i * it.lh + it.lh * .78)); x.restore();
  }

  // ============================================================
  // PAGES
  // ============================================================
  const path = (x, q) => { x.beginPath(); q.forEach((a, i) => i ? x.lineTo(a[0], a[1]) : x.moveTo(a[0], a[1])); x.closePath(); };
  function heading(x, text, cx, top, max, size, lines, font) {      // big lettering, wrapped, as large as fits
    let s = size, l; const old = paper.font; for (; s > 18; s -= 3) { paper.font = `400 ${s}px ${font}`; l = wrap(text, max); if (l.length <= lines && l.every(t => paper.measureText(t).width <= max)) break; } paper.font = old;
    return { s, l, h: l.length * s * 1.06, draw(fill, stroke, w) { x.font = `400 ${s}px ${font}`; x.textAlign = "center"; x.textBaseline = "alphabetic"; x.lineJoin = "round"; l.forEach((t, i) => { const y = top + s * (.86 + i * 1.06); if (stroke) { x.strokeStyle = stroke; x.lineWidth = s * w; x.strokeText(t, cx, y); } x.fillStyle = fill; x.fillText(t, cx, y); }); } };
  }
  const COVERS = { hero: "Hero", team: "Whole cast", quiet: "Title only" };
  async function drawCover(x, p, pg, scale) {
    const { W, H } = pg, c = (p.book || {}).cover || {}, st = E.artStyle(p.style), kind = COVERS[c.kind] ? c.kind : "hero", who = p.cast.slice(0, kind === "team" ? 5 : 3).map(q => q.name), scene = p.scenes[Math.min(p.scenes.length - 1, kind === "quiet" ? p.scenes.length - 1 : 0)];
    const g = { id: "cover", box: { x: 0, y: 0, w: W, h: H }, scene: Object.assign({}, scene, c.place ? { place: c.place } : {}, { time: c.time || (st === "kids" ? "DAY" : "EVENING") }), pn: { shot: kind === "hero" ? "medium" : "wide", mood: st === "kids" ? "happy" : "determined", who: kind === "quiet" ? [] : who, beats: [] } };
    // the hero in front, the others behind and to the sides
    const unit = n => { const cc = castOf(p, n); return F.tall(cc, F.of(p, cc), st); }, order = kind === "hero" ? who.slice(1).concat(who[0] ? [who[0]] : []) : who;
    g.pn.who = kind === "quiet" ? [] : order;
    g.cast = g.pn.who.map((name, i) => { const t = unit(name), n = order.length, front = kind === "hero" && i === n - 1, u = kind === "hero" ? (front ? H * .58 / (t ? 84 : 98) : H * .42 / (t ? 84 : 98)) : Math.min(H * .5 / 130, W * .92 / n / (t ? 52 : 70)), px = kind === "hero" ? (front ? W / 2 : n === 2 ? W * .82 : W * (i ? .8 : .2)) : W / 2 + (i - (n - 1) / 2) * W * .9 / n; return { name, x: px, u, top: kind === "hero" ? (front ? H * .97 - 84 * u - (t ? 0 : 12 * u) : H * .9 - 92 * u) : H * .9 - 124 * u }; });
    x.drawImage(await panelArt(p, g, scale, false), 0, 0, W, H);
    const shade = (a, b, k, d) => { const s = x.createLinearGradient(0, a, 0, b); s.addColorStop(0, `rgba(10,8,24,${k})`); s.addColorStop(1, `rgba(10,8,24,${d})`); x.fillStyle = s; x.fillRect(0, Math.min(a, b), W, Math.abs(b - a)); };
    const kid = st === "kids"; if (!kid) { shade(0, H * .46, .72, 0); shade(H * .74, H, 0, .78); }
    const t = heading(x, st === "comic" ? p.title.toUpperCase() : p.title, W / 2, kind === "quiet" ? H * .34 : H * .055, W * .88, st === "comic" ? 190 : 140, 3, st === "comic" ? BIG : TITLE);
    t.draw(kid ? "#ff4f7b" : st === "comic" ? "#ffd500" : "#fff", kid ? "#fff" : st === "comic" ? INK : null, kid ? .2 : .17);
    x.textAlign = "center"; const under = (kind === "quiet" ? H * .34 : H * .055) + t.h + 46;
    if (c.line) { x.font = `500 30px ${PLAIN}`; x.fillStyle = kid ? INK : "#fff"; paper.font = x.font; wrap(c.line, W * .8).slice(0, 2).forEach((l, i) => x.fillText(l, W / 2, under + i * 40)); }
    const foot = c.by || (p.credit || ""); if (foot) { x.font = `600 ${c.by ? 38 : 24}px ${PLAIN}`; paper.font = x.font; const l = wrap(foot, W * .86).slice(0, 3); l.forEach((s, i) => { const y = H - 52 - (l.length - 1 - i) * 34; if (kid) { x.strokeStyle = "#fff"; x.lineWidth = 9; x.lineJoin = "round"; x.strokeText(s, W / 2, y); } x.fillStyle = kid ? INK : "#fff"; x.fillText(s, W / 2, y); }); }
  }
  let fonts; const ready = () => fonts || (fonts = document.fonts ? Promise.race([Promise.all(['700 20px "Comic Neue"', 'italic 700 20px "Comic Neue"', '400 20px "Patrick Hand"', '400 20px "Bangers"', '400 20px "Dela Gothic One"', '600 20px "Instrument Sans"'].map(f => document.fonts.load(f))), new Promise(r => setTimeout(r, 6000))]).catch(() => {}) : Promise.resolve());
  /** Draws one page on a canvas px pixels wide. go() returning false stops an out-of-date drawing. */
  async function draw(c, p, pg, px, opts) {
    const o = opts || {}, scale = px / pg.W, st = E.artStyle(p.style), go = o.go || (() => true); await ready(); if (!go()) return false;
    const t = canvas(px, Math.round(pg.H * scale)), x = t.getContext("2d"); x.scale(t.width / pg.W, t.height / pg.H); const dark = st === "anime" && !pg.strip; x.fillStyle = dark ? "#17162b" : "#fff"; x.fillRect(0, 0, pg.W, pg.H);
    if (pg.kind === "cover") await drawCover(x, p, pg, scale);
    else {
      if (pg.first) heading(x, p.title, pg.W / 2, 44, 900, 74, 1, TITLE).draw(dark ? "#fff" : INK);
      for (const g of pg.panels) {
        const art = await panelArt(p, g, scale, o.blank); if (!go()) return false;
        x.save(); path(x, g.q); x.clip(); x.drawImage(art, g.box.x, g.box.y, g.box.w, g.box.h);
        if (o.blank) { x.font = `500 19px ${PLAIN}`; paper.font = x.font; x.fillStyle = "#8a8794"; x.textAlign = "center"; const l = wrap(E.artNote(p, g.scene, g.pn), g.box.w * .8).slice(0, 5); l.forEach((s, i) => x.fillText(s, g.box.x + g.box.w / 2, g.box.y + g.box.h - 24 - (l.length - 1 - i) * 25)); }
        x.restore(); if (!g.bare) { path(x, g.q); x.strokeStyle = INK; x.lineWidth = st === "comic" ? 5 : 4; x.lineJoin = "miter"; x.stroke(); }
      }
      pg.panels.forEach(g => { const all = letter(p, g); all.filter(i => i.t === "sfx").concat(all.filter(i => i.t !== "sfx")).forEach(i => { if (i.id !== o.skip) drawItem(x, p, i, pg.strip); }); });
      if (!pg.strip && (p.book || {}).nums !== false) { x.font = `600 21px ${PLAIN}`; x.textAlign = "center"; x.fillStyle = dark ? "#fff" : "#55535f"; x.fillText(String(pg.n), pg.W / 2, pg.H - 24); }
    }
    if (!go()) return false; c.width = t.width; c.height = t.height; c.getContext("2d").drawImage(t, 0, 0); return true;
  }

  // ============================================================
  // FILES
  // ============================================================
  const jpeg = (c, q) => new Promise((ok, no) => c.toBlob(b => b ? ok(b) : no(new Error("This device ran out of memory for a page.")), "image/jpeg", q || .92));
  const enc = new TextEncoder(), bytes = async b => new Uint8Array(await b.arrayBuffer());
  const TABLE = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ c >>> 1 : c >>> 1; t[n] = c >>> 0; } return t; })();
  const crc = a => { let c = 0xFFFFFFFF; for (let i = 0; i < a.length; i++) c = TABLE[(c ^ a[i]) & 255] ^ c >>> 8; return (c ^ 0xFFFFFFFF) >>> 0; };
  function zip(files, type) {       // stored, not squeezed: the pictures are already compressed
    const parts = [], dir = []; let at = 0; const d = new Date(), time = d.getHours() << 11 | d.getMinutes() << 5 | d.getSeconds() >> 1, day = d.getFullYear() - 1980 << 9 | d.getMonth() + 1 << 5 | d.getDate();
    files.forEach(([name, data]) => {
      const n = enc.encode(name), a = typeof data === "string" ? enc.encode(data) : data, c = crc(a), h = new DataView(new ArrayBuffer(30)), k = new DataView(new ArrayBuffer(46));
      h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x800, true); h.setUint16(10, time, true); h.setUint16(12, day, true); h.setUint32(14, c, true); h.setUint32(18, a.length, true); h.setUint32(22, a.length, true); h.setUint16(26, n.length, true);
      k.setUint32(0, 0x02014b50, true); k.setUint16(4, 20, true); k.setUint16(6, 20, true); k.setUint16(8, 0x800, true); k.setUint16(12, time, true); k.setUint16(14, day, true); k.setUint32(16, c, true); k.setUint32(20, a.length, true); k.setUint32(24, a.length, true); k.setUint16(28, n.length, true); k.setUint32(42, at, true);
      parts.push(h.buffer, n, a); dir.push(k.buffer, n); at += 30 + n.length + a.length;
    });
    const size = dir.reduce((s, x) => s + x.byteLength, 0), e = new DataView(new ArrayBuffer(22)); e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true); e.setUint32(12, size, true); e.setUint32(16, at, true);
    return new Blob([...parts, ...dir, e.buffer], { type });
  }
  function pdf(pages, w, h, title) {      // one picture to a page, at the exact trim size
    const parts = [], xref = []; let at = 0; const add = a => { const b = typeof a === "string" ? enc.encode(a) : a; parts.push(b); at += b.length; }, obj = (n, s) => { xref[n] = at; add(`${n} 0 obj\n${s}\nendobj\n`); }, W = (w * 72).toFixed(2), H = (h * 72).toFixed(2);
    add("%PDF-1.4\n"); add(new Uint8Array([37, 226, 227, 207, 211, 10]));
    const hex = "FEFF" + [...title].map(c => c.length > 1 ? "" : c.charCodeAt(0).toString(16).padStart(4, "0")).join("");
    obj(1, "<< /Type /Catalog /Pages 2 0 R >>"); obj(2, `<< /Type /Pages /Count ${pages.length} /Kids [${pages.map((x, i) => `${4 + i * 3} 0 R`).join(" ")}] >>`); obj(3, `<< /Title <${hex}> /Producer (Light Loom) >>`);
    pages.forEach((g, i) => { const n = 4 + i * 3, s = `q ${W} 0 0 ${H} 0 0 cm /P Do Q`; obj(n, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${W} ${H}] /TrimBox [0 0 ${W} ${H}] /Resources << /XObject << /P ${n + 2} 0 R >> >> /Contents ${n + 1} 0 R >>`); obj(n + 1, `<< /Length ${s.length} >>\nstream\n${s}\nendstream`);
      xref[n + 2] = at; add(`${n + 2} 0 obj\n<< /Type /XObject /Subtype /Image /Width ${g.w} /Height ${g.h} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${g.data.length} >>\nstream\n`); add(g.data); add("\nendstream\nendobj\n"); });
    const end = at, count = 4 + pages.length * 3; add(`xref\n0 ${count}\n0000000000 65535 f \n` + Array.from({ length: count - 1 }, (x, i) => String(xref[i + 1]).padStart(10, "0") + " 00000 n \n").join("") + `trailer\n<< /Size ${count} /Root 1 0 R /Info 3 0 R >>\nstartxref\n${end}\n%%EOF\n`);
    return new Blob(parts, { type: "application/pdf" });
  }
  const xml = s => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "");
  const said = (p, pg) => pg.kind === "cover" ? "Cover: " + p.title : "Page " + pg.n + ". " + pg.panels.map(g => itemsOf(p, g).map(i => (i.t === "line" && i.b.who ? i.b.who + ": " : "") + i.text).join(" ")).join(" ");
  function epub(p, shots, rtl) {
    const uid = "urn:lightloom:" + p.id, by = ((p.book || {}).cover || {}).by || "", files = [["mimetype", "application/epub+zip"], ["META-INF/container.xml", '<?xml version="1.0"?><container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="OEBPS/book.opf" media-type="application/oebps-package+xml"/></rootfiles></container>']];
    const n = i => String(i + 1).padStart(3, "0");
    shots.forEach((s, i) => { files.push([`OEBPS/p${n(i)}.jpg`, s.data]); files.push([`OEBPS/p${n(i)}.xhtml`, `<?xml version="1.0" encoding="UTF-8"?><!DOCTYPE html><html xmlns="http://www.w3.org/1999/xhtml" lang="en" xml:lang="en"><head><title>${xml(s.pg.kind === "cover" ? "Cover" : "Page " + s.pg.n)}</title><meta name="viewport" content="width=${s.w}, height=${s.h}"/><style>html,body{margin:0;padding:0}img{display:block;width:${s.w}px;height:${s.h}px}</style></head><body><img src="p${n(i)}.jpg" alt="${xml(said(p, s.pg))}"/></body></html>`]); });
    files.push(["OEBPS/nav.xhtml", `<?xml version="1.0" encoding="UTF-8"?><!DOCTYPE html><html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" lang="en" xml:lang="en"><head><title>Contents</title></head><body><nav epub:type="toc"><ol>${shots.map((s, i) => `<li><a href="p${n(i)}.xhtml">${s.pg.kind === "cover" ? "Cover" : "Page " + s.pg.n}</a></li>`).join("")}</ol></nav></body></html>`]);
    files.push(["OEBPS/book.opf", `<?xml version="1.0" encoding="UTF-8"?><package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="id" xml:lang="en"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:identifier id="id">${xml(uid)}</dc:identifier><dc:title>${xml(p.title)}</dc:title><dc:language>en</dc:language>${by ? `<dc:creator>${xml(by)}</dc:creator>` : ""}<meta property="dcterms:modified">${new Date().toISOString().slice(0, 19)}Z</meta><meta property="rendition:layout">pre-paginated</meta><meta property="rendition:orientation">auto</meta><meta property="rendition:spread">auto</meta></metadata><manifest><item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>${shots.map((s, i) => `<item id="i${n(i)}" href="p${n(i)}.jpg" media-type="image/jpeg"${i ? "" : ' properties="cover-image"'}/><item id="x${n(i)}" href="p${n(i)}.xhtml" media-type="application/xhtml+xml"/>`).join("")}</manifest><spine${rtl ? ' page-progression-direction="rtl"' : ""}>${shots.map((s, i) => `<itemref idref="x${n(i)}"/>`).join("")}</spine></package>`]);
    return zip(files, "application/epub+zip");
  }
  /** Makes one file. step(done, all) is called as pages finish; stop() returning true gives up. */
  async function make(p, kind, step, stop, blank) {
    const strip = kind === "webtoon", all = build(p, strip), S = SIZES[sizeKey(p)], rtl = !!E.STYLES[p.style].rtl, tall = isStrip(p), quit = () => { if (stop && stop()) throw Object.assign(new Error("stopped"), { stopped: true }); };
    const shoot = async (pg, px, q) => { quit(); const c = canvas(1, 1); await draw(c, p, pg, px, { blank }); const s = { pg, w: c.width, h: c.height, data: await bytes(await jpeg(c, q)) }; c.width = c.height = 1; return s; };
    if (kind === "webtoon") {
      const W = 800, CUT = 1280, files = []; let c = canvas(W, CUT), x = c.getContext("2d"), y = 0, n = 0; const clean = () => { x.fillStyle = "#fff"; x.fillRect(0, 0, W, CUT); }, flush = async h => { let o = c; if (h < CUT) { o = canvas(W, h); o.getContext("2d").drawImage(c, 0, 0); } files.push([String(files.length + 1).padStart(3, "0") + ".jpg", await bytes(await jpeg(o, .9))]); clean(); y = 0; }; clean();
      for (const pg of all) { quit(); const s = canvas(1, 1); await draw(s, p, pg, W, { blank }); for (let from = 0; from < s.height;) { const h = Math.min(CUT - y, s.height - from); x.drawImage(s, 0, from, W, h, 0, y, W, h); y += h; from += h; if (y >= CUT) await flush(CUT); } step(++n, all.length); await new Promise(r => setTimeout(r)); }
      if (y > 0) await flush(y); return { blob: zip(files, "application/zip"), ext: "-webtoon.zip", count: files.length };
    }
    if (kind === "cover") { const pg = all.find(g => g.kind === "cover") || { kind: "cover", id: "cover", W: U, H: Math.round(U * S.h / S.w), panels: [] }, s = await shoot(pg, 1800, .93); step(1, 1); return { blob: new Blob([s.data], { type: "image/jpeg" }), ext: "-cover.jpg", count: 1 }; }
    // a scrolling strip has no fixed page, so it is laid out as a book first
    const src = tall ? Object.assign({}, p, { style: "comic" }) : p, pages = tall ? build(src) : all, T = SIZES[sizeKey(src)];
    const inset = (c, k) => { if (!k) return; const w = c.width, h = c.height, t = canvas(w, h), x = t.getContext("2d"); x.drawImage(c, 0, 0); const y = c.getContext("2d"); y.fillStyle = "#fff"; y.fillRect(0, 0, w, h); y.imageSmoothingQuality = "high"; y.drawImage(t, w * k, h * k, w * (1 - 2 * k), h * (1 - 2 * k)); t.width = 1; };      // printers need a clear margin of at least 0.375 in at the spine
    const go = async (list, px, q, k) => { const out = []; for (const pg of list) { quit(); const c = canvas(1, 1); await draw(c, src, pg, px, { blank }); inset(c, k); out.push({ pg, w: c.width, h: c.height, data: await bytes(await jpeg(c, q)) }); step(out.length, list.length); await new Promise(r => setTimeout(r)); } return out; };
    if (kind === "print") { const list = pages.filter(g => g.kind !== "cover"), s = await go(list, Math.round(T.w * 300), .94, Math.max(0, (.4 / T.w * U - EDGE) / (U - 2 * EDGE))); return { blob: pdf(s, T.w, T.h, p.title), ext: "-print.pdf", count: s.length }; }
    const s = await go(pages, kind === "epub" ? 1400 : 1600, .9);
    if (kind === "pdf") return { blob: pdf(s, T.w, T.h, p.title), ext: ".pdf", count: s.length };
    if (kind === "epub") return { blob: epub(p, s, rtl), ext: ".epub", count: s.length };
    const files = s.map((g, i) => [String(i).padStart(3, "0") + ".jpg", g.data]);
    if (kind === "cbz") { files.push(["ComicInfo.xml", `<?xml version="1.0" encoding="utf-8"?><ComicInfo><Title>${xml(p.title)}</Title><Summary>${xml(p.logline || "")}</Summary>${((p.book || {}).cover || {}).by ? `<Writer>${xml(p.book.cover.by)}</Writer>` : ""}<PageCount>${s.length}</PageCount><LanguageISO>en</LanguageISO><Manga>${rtl ? "YesAndRightToLeft" : "No"}</Manga></ComicInfo>`]); return { blob: zip(files, "application/vnd.comicbook+zip"), ext: ".cbz", count: s.length }; }
    return { blob: zip(files, "application/zip"), ext: "-pages.zip", count: s.length };
  }
  const nameOf = p => p.title.replace(/[^\w -]+/g, "").trim().replace(/\s+/g, "-").toLowerCase() || "comic";
  /** Hands a finished file to the reader, wherever the page is running. */
  async function give(name, blob) {
    if (window.claude && claude.use) { const d = await claude.use("downloads"); if (!d) throw new Error("Saving files is not available in this preview."); await d.save({ filename: name, data: blob }); return; }
    const a = document.createElement("a"), u = URL.createObjectURL(blob); a.href = u; a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 60000);
  }

  // ---------- Small pictures: the layout and style pickers, and the preview beside the form ----------
  function layThumb(n, i, rtl) { return `<svg viewBox="0 0 70 100" aria-hidden="true">${shape(LAY[n][i], n, [4, 4, 66, 96], 3, 3, rtl, null, .16).map(q => { const m = q.map(([x, y]) => [x, y]); return `<polygon points="${m.map(a => a.map(v => v.toFixed(1)).join()).join(" ")}"/>`; }).join("")}</svg>`; }
  /** One panel of a comic, filling a canvas. */
  async function drawPanel(c, p, g, w, h, scale, go) { await ready(); g.strip = false; g.box = { x: 0, y: 0, w, h }; g.q = [[0, 0], [w, 0], [w, h], [0, h]]; const art = await panelArt(p, g, scale); if (go && !go()) return; c.width = Math.round(w * scale); c.height = Math.round(h * scale); const x = c.getContext("2d"); x.scale(scale, scale); x.drawImage(art, 0, 0, w, h); letter(p, g).forEach(i => drawItem(x, p, i)); }
  /** A little picture of every art style, from one drawing. */
  async function lookThumbs(p, g, w, h, scale) { const src = Object.assign({}, p, { book: { look: "raw" } }); g.box = { x: 0, y: 0, w, h }; g.q = [[0, 0], [w, 0], [w, h], [0, h]]; delete g.cast; const art = await panelArt(src, g, scale), plain = await panelArt(Object.assign({}, p, { book: {} }), g, scale); return k => { if (k === "clean") return plain; const c = canvas(art.width, art.height); c.getContext("2d").drawImage(art, 0, 0); return L.apply(c, k, scale * 1.35); }; }

  /** Passes the reader's choices for a panel or a page from one beat to the next, when the first one is deleted. */
  function hand(p, from, to) { ["panels", "pages"].forEach(k => { const t = (p.book || {})[k]; if (t && t[from]) { if (!t[to]) t[to] = t[from]; delete t[from]; } }); if (p.book && p.book.words) delete p.book.words[from]; }

  return { hand, picture, said, SIZES, FONTS, COVERS, LAY, U, sizeKey, isStrip, get, put, build, letter, cast, draw, drawPanel, lookThumbs, layThumb, layoutOf, make, give, nameOf, addPicture, keepBlob, blobOf, rough, alone, forget, _zip: zip, _items: itemsOf };
})();
