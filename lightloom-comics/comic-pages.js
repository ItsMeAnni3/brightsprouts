// Light Loom Comics: the page editor and the Publish screen. comic-book.js lays the pages out and draws them;
// this file is what the reader touches. A tap picks a speech bubble or a panel, and only the page that
// changed is drawn again.
const ComicPages = (function () {
  "use strict";
  const E = ComicEngine, B = ComicBook, el = id => document.getElementById(id), clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  let S = null;                    // the comic on the editor: { p, pages, sel, undo, ... }
  let job = null, thumbs = null;
  const HOW = [["says", "Speech"], ["shouts", "Shout"], ["whispers", "Whisper"], ["thinks", "Thought"]];
  const SHOTS = [["wide", "Whole place"], ["full", "Head to toe"], ["medium", "Waist up"], ["two", "Two people"], ["low", "Looking up"], ["close", "Close-up"]], MOODS = ["calm", "happy", "sad", "angry", "surprised", "scared", "determined"];
  const opt = (v, l, cur) => `<option value="${esc(v)}" ${String(cur) === String(v) ? "selected" : ""}>${esc(l)}</option>`;
  const range = (id, label, min, max, st, v, call) => `<div class="bk-range"><label for="${id}">${label}</label><input type="range" id="${id}" min="${min}" max="${max}" step="${st}" value="${v}" oninput="ComicPages.${call}"></div>`;

  // ---------- Finding things ----------
  const pageAt = i => S.pages[i], beat = id => { for (const s of S.p.scenes) { const b = s.beats.find(x => x.id === id); if (b) return b; } return null; };
  const panel = () => S.sel && S.sel.panel !== undefined ? pageAt(S.sel.page).panels.find(g => g.id === S.sel.panel) : null;
  const item = () => { if (!S.sel || S.sel.item === undefined) return null; for (const g of pageAt(S.sel.page).panels) { const it = B.letter(S.p, g, pageAt(S.sel.page).strip).find(x => x.id === S.sel.item); if (it) return { it, g }; } return null; };

  // ---------- Drawing ----------
  function paint(i) {
    const f = el("bk-pages") && el("bk-pages").children[i]; if (!f || !S) return; const pg = pageAt(i), c = f.querySelector("canvas"), me = S, n = (S.stamp[i] = (S.stamp[i] || 0) + 1);
    const px = Math.min(1500, Math.round(f.clientWidth * Math.min(devicePixelRatio || 1, 2))); if (!px) return;
    B.draw(c, S.p, pg, px, { blank: S.blank, go: () => S === me && S.stamp[i] === n }).then(ok => { if (ok && S === me) { f.classList.add("bk-on"); c.setAttribute("aria-label", B.said(S.p, pg)); } }).catch(e => { console.error(e); });
  }
  const soon = i => { cancelAnimationFrame(S.raf); S.raf = requestAnimationFrame(() => S && paint(i)); };
  function relayout(i) {           // the same pages, laid out again from the comic
    const old = S.pages.length; S.pages = B.build(S.p); if (S.pages.length !== old || i === undefined) { frames(); return; }
    const f = el("bk-pages").children[i]; f.style.aspectRatio = S.pages[i].W + "/" + S.pages[i].H; paint(i); marks();
  }
  function frames() {
    const box = el("bk-pages"); if (!box) return;
    box.innerHTML = S.pages.map((pg, i) => `<figure class="bk-page" data-i="${i}" style="aspect-ratio:${pg.W}/${pg.H}"><canvas role="img"></canvas></figure>`).join("");
    S.stamp = {}; if (S.io) S.io.disconnect();
    S.io = new IntersectionObserver(es => es.forEach(e => { const i = +e.target.dataset.i, c = e.target.querySelector("canvas"); if (e.isIntersecting) paint(i); else if (S && e.target.classList.contains("bk-on")) { S.stamp[i] = (S.stamp[i] || 0) + 1; e.target.classList.remove("bk-on"); c.width = c.height = 1; } }), { rootMargin: "1200px 0px" });
    [...box.children].forEach(f => S.io.observe(f)); marks();
  }

  // ---------- Saving, and taking it back ----------
  function mark(tag) {             // call before a change; a run of the same change is one step back
    const now = Date.now(); if (S.tag === tag && tag && now - S.when < 900) { S.when = now; return; }
    S.tag = tag; S.when = now; const p = S.p; S.undo.push(JSON.stringify({ book: p.book, scenes: p.scenes, cast: p.cast, nextId: p.nextId, title: p.title })); if (S.undo.length > 40) S.undo.shift();
    const u = el("bk-undo"); if (u) u.disabled = false;
  }
  function saved() { S.p.edited = true; clearTimeout(S.timer); const me = S; S.timer = setTimeout(() => { if (S === me) ComicStudio.keepNow(); }, 250); }

  // ---------- The box around whatever is picked ----------
  function marks() {
    document.querySelectorAll(".bk-box").forEach(x => x.remove()); if (!S || !S.sel || !el("bk-pages")) return;
    const f = el("bk-pages").children[S.sel.page], pg = pageAt(S.sel.page); if (!f || !pg) { S.sel = null; return; }
    const put = (x, y, w, h, cls, inner, label) => { const d = document.createElement("div"); d.className = "bk-box " + cls; d.style.cssText = `left:${x / pg.W * 100}%;top:${y / pg.H * 100}%;width:${w / pg.W * 100}%;height:${h / pg.H * 100}%`; d.innerHTML = inner || ""; if (label) { d.tabIndex = 0; d.setAttribute("role", "group"); d.setAttribute("aria-label", label); } f.appendChild(d); return d; };
    const m = item(), g = panel();
    if (m) {
      const { it } = m, d = put(it.x - it.w / 2, it.y - it.h / 2, it.w, it.h, "bk-item", '<i class="bk-size" data-drag="size"></i>', "Speech bubble. Use the arrow keys to move it."); d.dataset.drag = "move";
      if (it.t === "line") { const t = it.tail || { x: it.x, y: it.y + it.h * .8 }, k = put(t.x, t.y, 0, 0, "bk-tail"); k.dataset.drag = "tail"; }
    } else if (g) put(g.box.x, g.box.y, g.box.w, g.box.h, "bk-panel").dataset.drag = "art";
    else if (S.sel.cover) put(0, 0, pg.W, pg.H, "bk-panel");
  }
  const spot = (e, f, pg) => { const r = f.getBoundingClientRect(); return { x: (e.clientX - r.left) / r.width * pg.W, y: (e.clientY - r.top) / r.height * pg.H }; };
  const within = (q, x, y) => { let c = false; for (let i = 0, j = q.length - 1; i < q.length; j = i++) if (q[i][1] > y !== q[j][1] > y && x < (q[j][0] - q[i][0]) * (y - q[i][1]) / (q[j][1] - q[i][1]) + q[i][0]) c = !c; return c; };
  function hit(i, x, y) {
    const pg = pageAt(i); if (pg.kind === "cover") return { page: i, cover: true };
    for (const g of [...pg.panels].reverse()) for (const it of [...B.letter(S.p, g, pg.strip)].reverse()) if (Math.abs(x - it.x) < it.w / 2 + 6 && Math.abs(y - it.y) < it.h / 2 + 6) return { page: i, item: it.id };
    const g = pg.panels.find(k => within(k.q, x, y)); return g ? { page: i, panel: g.id } : null;
  }
  const same = (a, b) => !!a && !!b && a.page === b.page && a.item === b.item && a.panel === b.panel && a.cover === b.cover;
  function choose(sel) { if (same(sel, S.sel)) return; S.sel = sel; S.tag = ""; marks(); side(); }

  let drag = null;
  function down(e) {
    if (!S || e.button) return; const f = e.target.closest(".bk-page"); if (!f) return; const i = +f.dataset.i, pg = pageAt(i), at = spot(e, f, pg);
    let kind = (e.target.closest("[data-drag]") || {}).dataset; kind = kind && kind.drag;
    if (kind === "art") { const h = hit(i, at.x, at.y); if (h && h.item !== undefined) kind = ""; }     // a bubble on top of the picked panel
    if (!kind) { drag = { tap: true, i, at, x: e.clientX, y: e.clientY, f }; if (e.pointerType !== "mouse") return; const h = hit(i, at.x, at.y); if (!h || h.item === undefined) return; choose(h); drag = null; kind = "move"; }
    if (kind === "art" && e.pointerType !== "mouse") { drag = { tap: true, i, at, x: e.clientX, y: e.clientY, f }; return; }
    const m = item(), g = kind === "art" ? panel() : m && m.g; if (!g) return; e.preventDefault(); const own = kind === "art" ? B.get(S.p, "panels", g.id) : B.get(S.p, "words", m.it.id);
    drag = { kind, i, f, pg, at, g, id: m && m.it.id, x0: m && m.it.x, y0: m && m.it.y, w0: m && m.it.w, k0: own.k || 1, dx: own.dx || 0, dy: own.dy || 0, moved: false, pid: e.pointerId };
    try { f.setPointerCapture(e.pointerId); } catch (err) { /* the pointer has gone */ }
  }
  function move(e) {
    const d = drag; if (!d || d.tap || !S) return; const at = spot(e, d.f, d.pg), x = at.x - d.at.x, y = at.y - d.at.y, b = d.g.box; if (!d.moved && Math.hypot(x, y) < 4) return; if (!d.moved) { mark("drag" + Date.now()); d.moved = true; }
    if (d.kind === "move") B.put(S.p, "words", d.id, { x: clamp((d.x0 + x - b.x) / b.w, -.15, 1.15), y: clamp((d.y0 + y - b.y) / b.h, -.1, 1.1) });
    else if (d.kind === "tail") B.put(S.p, "words", d.id, { tx: (at.x - b.x) / b.w, ty: (at.y - b.y) / b.h });
    else if (d.kind === "size") B.put(S.p, "words", d.id, { k: clamp(d.k0 * (d.w0 / 2 + x) / (d.w0 / 2), .5, 2.6), x: (d.x0 - b.x) / b.w, y: (d.y0 - b.y) / b.h });
    else B.put(S.p, "panels", d.g.id, { dx: clamp(d.dx + x / b.w, -.6, .6), dy: clamp(d.dy + y / b.h, -.6, .6) });
    delete d.g.items; if (d.kind === "art") delete d.g.cast; marks(); soon(d.i);
  }
  function up(e) {
    const d = drag; drag = null; if (!d || !S) return;
    if (d.tap) { if (e.type === "pointerup" && Math.hypot(e.clientX - d.x, e.clientY - d.y) < 9) choose(hit(d.i, d.at.x, d.at.y)); return; }
    if (d.moved) { saved(); side(); }
  }
  function key(e) {
    if (!S || !S.sel || !e.target.closest(".bk-item")) return; const k = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key], m = item(); if (!m) return;
    if (e.key === "Escape") { choose(null); return; } if (!k) return; e.preventDefault(); mark("key"); const b = m.g.box, n = e.shiftKey ? 30 : 8;
    B.put(S.p, "words", m.it.id, { x: (m.it.x + k[0] * n - b.x) / b.w, y: (m.it.y + k[1] * n - b.y) / b.h }); delete m.g.items; marks(); const box = document.querySelector(".bk-item"); if (box) box.focus({ preventScroll: true }); soon(S.sel.page); saved();
  }

  // ============================================================
  // THE CONTROLS
  // ============================================================
  function looksHtml(cur, call) {
    const G = {}; Object.entries(ComicLooks.LOOKS).forEach(([k, v]) => (G[v.g] = G[v.g] || []).push([k, v.l]));
    return Object.entries(G).map(([g, list]) => `<h4>${g}</h4><div class="lk">${list.map(([k, l]) => `<button class="lk-b ${cur === k ? "on" : ""}" aria-pressed="${cur === k}" data-look="${k}" onclick="${call}('${k}')"><canvas width="1" height="1" aria-hidden="true"></canvas><span>${l}</span></button>`).join("")}</div>`).join("");
  }
  /** Fills in the little pictures. The drawing is made once and every style is worked out from it. */
  function fillLooks(root, p, g, id) {
    const list = [...root.querySelectorAll("[data-look]")]; if (!list.length) return; if (thumbs && thumbs.id === id) { list.forEach(b => { const c = thumbs.got[b.dataset.look]; if (c) b.replaceChild(copy(c), b.firstChild); }); if (thumbs.full) return; }
    const mine = thumbs = { id, got: {}, full: false };
    B.lookThumbs(p, g, 300, 220, .8).then(async make => { for (const b of list) { if (thumbs !== mine) return; const c = make(b.dataset.look); mine.got[b.dataset.look] = c; document.querySelectorAll(`[data-look="${b.dataset.look}"]`).forEach(x => x.replaceChild(copy(c), x.firstChild)); await new Promise(r => setTimeout(r)); } mine.full = true; }).catch(e => console.error(e));
  }
  const copy = c => { const d = document.createElement("canvas"); d.width = c.width; d.height = c.height; d.setAttribute("aria-hidden", "true"); d.getContext("2d").drawImage(c, 0, 0); return d; };
  const done = '<button class="btn btn-ghost" onclick="ComicPages.done()">Done</button>';
  function side() {
    const box = el("bk-side"); if (!box || !S) return; const p = S.p, b = p.book || {}, m = item(), g = panel(), keepAt = box.scrollTop; box.classList.toggle("bk-has", !!S.sel); let h;
    if (m) {
      const { it } = m, own = B.get(p, "words", it.id), q = it.b, name = { line: "Speech bubble", caption: "Caption", act: "Caption", sfx: "Sound" }[it.t];
      h = `<h3>${name}</h3><div class="field"><label for="bk-text">Words</label><textarea id="bk-text" rows="3" oninput="ComicPages.text(this.value)">${esc(it.t === "sfx" ? E.sfxText(q, p.style) : q.text)}</textarea></div>
        ${it.t === "line" ? `<div class="field"><label for="bk-who">Who says it</label><select id="bk-who" onchange="ComicPages.who(this.value)">${opt("", "Someone out of sight", q.who || "")}${p.cast.map(c => opt(c.name, c.name, q.who)).join("")}</select></div>
        <div class="bk-seg" role="group" aria-label="Kind of bubble">${HOW.map(([k, l]) => `<button aria-pressed="${(q.how || "says") === k}" onclick="ComicPages.how('${k}')">${l}</button>`).join("")}</div>` : ""}
        ${range("bk-k", "Size", .5, 2.6, .05, own.k || 1, "word('k',+this.value)")}${it.t === "sfx" ? "" : range("bk-w", "Width", .6, 2, .05, own.w || 1, "word('w',+this.value)")}
        <p class="bk-tip">Drag it to move it${it.t === "line" ? ", or drag the round dot to point the tail" : ""}.</p>
        <div class="bk-row"><button class="btn btn-ghost" onclick="ComicPages.auto()">Place it for me</button><button class="btn btn-ghost cs-del" onclick="ComicPages.cut()">Delete</button>${done}</div>`;
    } else if (g) {
      const own = B.get(p, "panels", g.id), pg = pageAt(S.sel.page), n = pg.panels.length, nth = pg.panels.indexOf(g) + 1;
      h = `<h3>Panel ${nth} of ${n}</h3>${own.pic ? "" : `<div class="bk-two"><div class="field"><label for="bk-shot">Camera</label><select id="bk-shot" onchange="ComicPages.pan('shot',this.value)">${SHOTS.map(([k, l]) => opt(k, l, g.pn.shot === "over" ? "two" : g.pn.shot)).join("")}</select></div>
        <div class="field"><label for="bk-mood">Mood</label><select id="bk-mood" onchange="ComicPages.pan('mood',this.value)">${MOODS.map(k => opt(k, k[0].toUpperCase() + k.slice(1), g.pn.mood)).join("")}</select></div></div>`}
        ${range("bk-z", "Zoom", 1, 3, .05, own.zoom || 1, "pan('zoom',+this.value)")}${range("bk-x", "Left and right", -.6, .6, .01, own.dx || 0, "pan('dx',+this.value)")}${range("bk-y", "Up and down", -.6, .6, .01, own.dy || 0, "pan('dy',+this.value)")}
        <div class="bk-row">${own.pic ? `<button class="btn btn-ghost" onclick="ComicPages.unpic()">Use the drawing again</button>` : `<label class="btn btn-ghost cs-file">Use my own picture<input type="file" accept="image/*" onchange="ComicPages.pic(this.files[0])"></label>`}</div>${ComicArt.panelHtml(p, g)}
        <div class="bk-row"><button class="btn btn-ghost" onclick="ComicPages.add('line')">+ Speech</button><button class="btn btn-ghost" onclick="ComicPages.add('caption')">+ Caption</button><button class="btn btn-ghost" onclick="ComicPages.add('sfx')">+ Sound</button></div>
        ${pg.strip ? "" : `<h4>Page layout</h4><div class="bk-lays">${B.LAY[Math.min(6, n)].map((x, i) => `<button aria-pressed="${pg.lay === i}" aria-label="Layout ${i + 1}" onclick="ComicPages.lay(${i})">${B.layThumb(Math.min(6, n), i, E.STYLES[p.style].rtl)}</button>`).join("")}</div>`}
        <div class="bk-row">${done}</div>`;
    } else if (S.sel && S.sel.cover) {
      const c = b.cover || {};
      h = `<h3>Cover</h3><div class="field"><label for="bk-title">Title</label><input id="bk-title" maxlength="80" value="${esc(p.title)}" oninput="ComicPages.title(this.value)"></div>
        <div class="field"><label for="bk-line">Line under the title</label><input id="bk-line" maxlength="90" value="${esc(c.line || "")}" oninput="ComicPages.cover('line',this.value)"></div>
        <div class="field"><label for="bk-by">Author</label><input id="bk-by" maxlength="60" value="${esc(c.by || "")}" oninput="ComicPages.cover('by',this.value)"></div>
        <div class="bk-seg" role="group" aria-label="Cover design">${Object.entries(B.COVERS).map(([k, l]) => `<button aria-pressed="${(c.kind || "hero") === k}" onclick="ComicPages.cover('kind','${k}',1)">${l}</button>`).join("")}</div>
        <div class="field"><label for="bk-ct">Time of day</label><select id="bk-ct" onchange="ComicPages.cover('time',this.value)">${[["DAY", "Day"], ["EVENING", "Evening"], ["NIGHT", "Night"]].map(([k, l]) => opt(k, l, c.time || (p.style === "kids" ? "DAY" : "EVENING"))).join("")}</select></div>
        <div class="bk-row">${done}</div>`;
    } else {
      h = `<div class="bk-row bk-head"><h3>Your book</h3><button class="btn btn-ghost" id="bk-undo" onclick="ComicPages.undo()" ${S.undo.length ? "" : "disabled"}>Undo</button></div><p class="bk-tip">Tap a speech bubble to move or change it. Tap a panel to change its picture or layout.</p>
        ${B.isStrip(p) ? "" : `<div class="field"><label for="bk-size">Page size</label><select id="bk-size" onchange="ComicPages.book('size',this.value)">${Object.entries(B.SIZES).map(([k, v]) => opt(k, v.l, B.sizeKey(p))).join("")}</select></div>`}
        <div class="field"><label for="bk-font">Lettering</label><select id="bk-font" onchange="ComicPages.book('font',this.value)">${Object.entries(B.FONTS).map(([k, v]) => opt(k, v.l, b.font || "neat")).join("")}</select></div>
        ${range("bk-big", "Lettering size", .8, 1.5, .05, b.big || 1, "book('big',+this.value)")}
        <label class="tick"><input type="checkbox" ${b.cover && b.cover.off ? "" : "checked"} onchange="ComicPages.cover('off',!this.checked,1)"><span>Cover</span></label>
        ${B.isStrip(p) ? "" : `<label class="tick"><input type="checkbox" ${b.nums === false ? "" : "checked"} onchange="ComicPages.book('nums',this.checked)"><span>Page numbers</span></label>`}
        <label class="tick"><input type="checkbox" ${S.blank ? "checked" : ""} onchange="ComicPages.blank(this.checked)"><span>Empty panels to draw in</span></label>
        ${ComicArt.bookHtml(p)}<h3 class="bk-styles">Art style</h3>${looksHtml(b.look || "clean", "ComicPages.look")}`;
    }
    box.innerHTML = h; box.scrollTop = S.sel ? 0 : keepAt; if (!S.sel) { const f = S.pages.find(x => x.kind === "page"), g0 = f && (f.panels.find(x => x.pn.who.length && x.pn.shot !== "wide") || f.panels[0]); if (g0) fillLooks(box, p, { id: "thumb", pn: Object.assign({}, g0.pn, { shot: "close", mood: "calm", who: g0.pn.who.slice(0, 1), beats: [] }), scene: Object.assign({}, g0.scene, { time: "DAY" }) }, p.id + p.style + p.faces + g0.id); }
  }
  const redo = () => { if (S.sel) relayout(S.sel.page); else relayout(); side(); saved(); };
  const again = () => { const i = S.sel.page; S.pages = B.build(S.p); marks(); soon(i); saved(); };      // sliders and typing: keep the controls as they are

  // ============================================================
  // PUBLISH
  // ============================================================
  const OUT = {
    pdf: ["PDF to read or share", "The whole comic with its cover, in one file that opens anywhere.", "PDF"], print: ["Print-ready PDF", "The inside pages at full print quality (300 dots per inch), at your exact page size, for printers and Amazon KDP paperbacks.", "PDF"],
    cover: ["Cover picture", "The front cover on its own. Stores ask for this separately.", "JPG"], epub: ["E-book", "A fixed-page e-book for Kindle, Apple Books and other readers.", "EPUB"],
    cbz: ["Comic book archive", "The file comic reader apps use.", "CBZ"], webtoon: ["Webtoon episode", "One long strip cut into 800 by 1280 pictures, ready to upload to WEBTOON Canvas or Tapas.", "ZIP"], pages: ["Pages as pictures", "Every page as its own JPG, for social posts or your own site.", "ZIP"]
  };
  function publishHtml(p) {
    const n = B.build(p).filter(x => x.kind === "page").length, S0 = B.SIZES[B.isStrip(p) ? "comic10" : B.sizeKey(p)], c = (p.book || {}).cover || {};
    return `<div class="pub"><div class="pub-top"><canvas id="pub-cover" role="img" aria-label="Cover"></canvas><div><h2>${esc(p.title)}</h2><p>${n} ${n === 1 ? "page" : "pages"}, ${esc(S0.l.toLowerCase())}${E.STYLES[p.style].rtl ? ", read right to left" : ""}</p>
      <div class="field"><label for="pub-by">Author name on the cover</label><input id="pub-by" maxlength="60" value="${esc(c.by || "")}" placeholder="Your name or pen name" oninput="ComicPages.by(this.value)"></div>
      <p class="cs-hint">Everything is made on this device. Nothing is uploaded.</p></div></div>
      <div id="pub-msg" role="status"></div>
      <div class="pub-list">${Object.entries(OUT).map(([k, [t, d, x]]) => `<section class="pub-c"><div><h3>${t} <small>${x}</small></h3><p>${d}</p>${k === "print" && n < 24 ? `<p class="pub-w">Amazon needs at least 24 pages for a paperback. This comic has ${n}, so use a longer story, or publish it as an e-book.</p>` : ""}</div><button class="btn ${k === "pdf" ? "btn-primary" : ""}" data-out="${k}" onclick="ComicPages.publish('${k}')">Make ${x}</button></section>`).join("")}
      <section class="pub-c"><div><h3>Animation <small>Video</small></h3><p>Play the comic as a film with voices, music and sound${ComicMotion.canSave() ? ", then save it as a video, or save one scene as a short clip" : ""}.</p></div><button class="btn" onclick="ComicStudio.tab('motion')">Open the motion comic</button></section></div>
      ${p.credit ? `<p class="cs-hint">${esc(p.credit)}. The words come from a book in the US public domain. Other countries can have different rules, so check before you sell it there.</p>` : ""}</div>`;
  }

  return {
    html: p => `<div class="bk"><div class="bk-pages" id="bk-pages" aria-label="Pages"></div><aside class="bk-side" id="bk-side" aria-label="Controls"></aside></div>`,
    publishHtml,
    /** Called after every screen change, like the motion player. */
    mount(p) {
      if (S) { if (S.io) S.io.disconnect(); cancelAnimationFrame(S.raf); clearTimeout(S.timer); if (S.ro) S.ro.disconnect(); }
      const box = el("bk-pages"), on = document.querySelector(".cs-tabs .active"); S = null; if (on) { const t = on.parentNode, a = on.getBoundingClientRect(), b = t.getBoundingClientRect(); if (a.right > b.right || a.left < b.left) t.scrollLeft += a.left - b.left - 24; }
      if (p && el("pub-cover")) { const pg = B.build(p).find(x => x.kind === "cover") || Object.assign(B.build(Object.assign({}, p, { book: Object.assign({}, p.book, { cover: {} }) }))[0]); B.draw(el("pub-cover"), p, pg, 420).catch(e => console.error(e)); }
      const form = el("form-looks"), art = el("pv-art"), ui = ComicStudio._ui;
      if (form && art && !ui.open) { const d = ComicStudio.demo(ui.style, ui.faces, ui.look), n = mount.form = (mount.form || 0) + 1; B.drawPanel(art, d.p, d.g, 420, 470, Math.min(2, devicePixelRatio || 1), () => mount.form === n).catch(e => console.error(e)); const t = ComicStudio.demo(ui.style, ui.faces, "clean", false); Object.assign(t.g.scene, { time: "DAY" }); fillLooks(form, t.p, t.g, "form" + ui.style + ui.faces); }
      if (!box || !p) return;
      S = { p, pages: B.build(p), sel: null, undo: (mount.id === p.id && mount.undo) || [], stamp: {}, tag: "", when: 0, blank: mount.id === p.id && mount.blank }; mount.id = p.id; mount.undo = S.undo; mount.blank = S.blank;
      frames(); side(); ComicArt.resume(S.p); box.addEventListener("pointerdown", down); box.addEventListener("pointermove", move); box.addEventListener("pointerup", up); box.addEventListener("pointercancel", up); box.addEventListener("keydown", key);
      let w = box.clientWidth; S.ro = new ResizeObserver(() => { if (S && Math.abs(box.clientWidth - w) > 8) { w = box.clientWidth; document.querySelectorAll(".bk-page.bk-on").forEach(f => paint(+f.dataset.i)); } }); S.ro.observe(box);
    },
    done() { choose(null); },
    text(v) { const b = beat(S.sel.item); mark("t" + b.id); b.text = v; if (b.t === "sfx") delete b.key; if (v.trim()) again(); else saved(); },
    who(v) { const b = beat(S.sel.item); mark(); b.who = v; delete b.unsure; B.put(S.p, "words", b.id, { tx: undefined, ty: undefined }); redo(); },
    how(v) { const b = beat(S.sel.item); mark(); b.how = v; redo(); },
    word(f, v) { mark(f + S.sel.item); const m = item(); B.put(S.p, "words", S.sel.item, { [f]: v, x: (m.it.x - m.g.box.x) / m.g.box.w, y: (m.it.y - m.g.box.y) / m.g.box.h }); again(); },
    auto() { mark(); B.put(S.p, "words", S.sel.item, { x: undefined, y: undefined, k: undefined, w: undefined, tx: undefined, ty: undefined }); redo(); },
    cut() { const id = S.sel.item, s = S.p.scenes.find(x => x.beats.some(b => b.id === id)); if (s.beats.length === 1) { showToast("A scene needs at least one thing in it."); return; } mark(); const i = s.beats.findIndex(b => b.id === id), gone = s.beats[i], next = s.beats[i + 1], moved = pageAt(S.sel.page).panels.find(g => g.id === id);
      s.beats.splice(i, 1); if (gone.np && next) next.np = true; if (moved && next) B.hand(S.p, id, next.id); S.sel = null; relayout(); side(); saved(); },
    add(t) { const g = panel(), last = g.pn.beats[g.pn.beats.length - 1], p = S.p, s = p.scenes.find(x => x.beats.includes(last)); mark(); const b = { id: p.nextId++, t, text: { line: "New words go here.", caption: "Meanwhile...", sfx: "BANG!" }[t] }; if (t === "line") { b.who = g.pn.who[0] || (p.cast[0] || {}).name || ""; b.how = "says"; b.note = ""; }
      let at = s.beats.indexOf(last) + 1; if (t === "caption") { at = s.beats.indexOf(g.pn.beats[0]); if (s.beats[at].np) { b.np = true; delete s.beats[at].np; } B.hand(p, g.id, b.id); }
      s.beats.splice(at, 0, b); S.pages = B.build(p); const i = S.pages.findIndex(x => x.panels.some(k => k.pn.beats.includes(b))); S.sel = { page: Math.max(0, i), item: b.id }; frames(); side(); saved(); const f = el("bk-pages").children[S.sel.page]; if (f && i !== -1) { const r = f.getBoundingClientRect(); if (r.bottom < 0 || r.top > innerHeight) f.scrollIntoView({ block: "center" }); } },
    pan(f, v) { const g = panel(); mark(f + g.id); B.put(S.p, "panels", g.id, { [f]: v }); if (f === "shot" || f === "mood") redo(); else again(); },
    pic(file) { const g = panel(); if (!file || !g) return; const me = S, i = S.sel.page; showToast("Adding your picture..."); B.addPicture(S.p, g.id, file).then(id => { if (S !== me) return; mark(); B.put(S.p, "panels", g.id, { pic: id, painted: undefined, zoom: undefined, dx: undefined, dy: undefined }); relayout(i); side(); saved(); }).catch(() => showToast("That picture could not be opened. Try a JPG or PNG.")); },
    unpic() { mark(); B.put(S.p, "panels", panel().id, { pic: undefined, painted: undefined, zoom: undefined, dx: undefined, dy: undefined }); redo(); },
    lay(i) { const pg = pageAt(S.sel.page); mark(); B.put(S.p, "pages", pg.id, { lay: i }); redo(); },
    title(v) { mark("title"); S.p.title = v || "My Comic"; again(); const h = document.querySelector("main h1"); if (h) h.textContent = S.p.title; },
    cover(f, v, all) { mark("c" + f); const b = S.p.book || (S.p.book = {}); b.cover = Object.assign({}, b.cover, { [f]: v }); if (f === "off") { S.sel = null; relayout(); side(); saved(); } else if (all) redo(); else again(); },
    by(v) { const p = ComicStudio._ui.open, b = p.book || (p.book = {}); b.cover = Object.assign({}, b.cover, { by: v }); ComicStudio.keepNow(); clearTimeout(ComicPages._t); ComicPages._t = setTimeout(() => { const c = el("pub-cover"), pg = B.build(p).find(x => x.kind === "cover"); if (c && pg) B.draw(c, p, pg, 420); }, 300); },
    book(f, v) { mark("b" + f); (S.p.book || (S.p.book = {}))[f] = v; const y = scrollY; relayout(); if (f !== "big") side(); saved(); scrollTo(0, y); },
    look(k) { mark(); (S.p.book || (S.p.book = {})).look = k; document.querySelectorAll("#bk-side [data-look]").forEach(b => { const on = b.dataset.look === k; b.classList.toggle("on", on); b.setAttribute("aria-pressed", on); }); document.querySelectorAll(".bk-page.bk-on").forEach(f => paint(+f.dataset.i)); saved(); const u = el("bk-undo"); if (u) u.disabled = false; },
    blank(v) { S.blank = mount.blank = v; document.querySelectorAll(".bk-page.bk-on").forEach(f => paint(+f.dataset.i)); },
    undo() { const s = S.undo.pop(); if (!s) return; const o = JSON.parse(s), p = S.p; p.book = o.book; if (!o.book) delete p.book; ["scenes", "cast", "nextId", "title"].forEach(k => { p[k] = o[k]; }); S.sel = null; S.tag = ""; relayout(); side(); saved(); },
    publish(kind) {
      if (job) { job.stop = true; return; } const p = ComicStudio._ui.open, me = job = { stop: false }, msg = el("pub-msg"), say = h => { const m = el("pub-msg"); if (m) m.innerHTML = h; }, btns = [...document.querySelectorAll("[data-out]")]; btns.forEach(b => { b.disabled = true; });
      say(`<div class="cs-note"><b>Making your ${OUT[kind][0].toLowerCase()}.</b> <span id="pub-n">Starting...</span> <button class="cs-link" onclick="ComicPages.publish()">Stop</button></div>`); if (msg) msg.scrollIntoView({ block: "nearest" });
      B.make(p, kind, (n, all) => { const s = el("pub-n"); if (s) s.textContent = `Page ${n} of ${all}`; }, () => me.stop, mount.id === p.id && mount.blank).then(async r => { const mb = r.blob.size / 1048576, name = B.nameOf(p) + r.ext; await B.give(name, r.blob);
        const big = kind === "webtoon" && (mb > 20 || r.count > 100) ? " WEBTOON takes up to 100 pictures and 20 MB in one episode, so upload this as two or more." : ""; say(`<div class="cs-note"><b>Your file is ready:</b> ${esc(name)}, ${mb < 1 ? Math.max(1, Math.round(mb * 1024)) + " KB" : mb.toFixed(1) + " MB"}${kind === "webtoon" ? `, ${r.count} pictures` : ""}.${big}</div>`); })
        .catch(e => { if (e && e.stopped) say(""); else { console.error(e); say(`<p class="error-msg">The file was not saved. ${esc(e && e.message || "Please try again.")}</p>`); } }).then(() => { job = null; document.querySelectorAll("[data-out]").forEach(b => { b.disabled = false; }); });
    },
    looksHtml, fillLooks, _state: () => S, _do: { mark: t => mark(t), saved: () => saved(), side: () => side(), panel: () => panel(), relayout: i => relayout(i) }
  };
  function mount() { /* holds what should survive a screen change: which comic, its undo steps, empty panels */ }
})();
