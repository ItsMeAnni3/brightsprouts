// Light Loom Comics: motion comics. Plays a finished comic as a little film: every panel is one moving shot,
// drawn on a canvas from the same hand-built art as the pages. Nothing here is sent anywhere. The voices are
// the device's own (voices that work offline are chosen first), and the music and sounds are made on the spot.
const ComicMotion = (function () {
  "use strict";
  const E = ComicEngine, INK = "#14131a", PREFS = "ll_motion";
  const calm = typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
  const prefs = { voices: true, sound: true, gentle: calm, tall: null };
  try { const d = JSON.parse(localStorage.getItem(PREFS)); for (const k in prefs) if (d && typeof d[k] === "boolean") prefs[k] = d[k]; } catch (e) { /* first time */ }
  const keep = () => { try { localStorage.setItem(PREFS, JSON.stringify(prefs)); } catch (e) { /* private browsing */ } };
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), lerp = (a, b, k) => a + (b - a) * k;
  const ease = k => { k = clamp(k, 0, 1); return k * k * (3 - 2 * k); };
  const pop = k => { k = clamp(k, 0, 1); return 1 + 2.7 * Math.pow(k - 1, 3) + 1.7 * Math.pow(k - 1, 2); };
  const words = t => (String(t).match(/\S+/g) || []).length;
  const mmss = s => Math.floor(s / 60) + ":" + String(Math.floor(s % 60)).padStart(2, "0");

  // ============================================================
  // THE TIMELINE: panels in order, and what is said in each one
  // ============================================================
  const MOVE = 0.5, LOUD = ["crash", "boom", "slam", "thunder", "fall", "rumble", "roar", "shock"], SHINY = ["sparkle", "glow", "cheer"];
  function timeline(p) {
    const st = p.style, look = E.artStyle(st), segs = []; let t = 0, last = -1;
    const add = s => { s.at = t; t += s.dur; segs.push(s); };
    add({ kind: "title", dur: 3.2, cues: [{ t: "title", text: p.title, a: 0.5, b: 3 }], scene: p.scenes[0], sceneNo: 0 });
    E.buildPages(p, st).forEach(g => g.panels.forEach(pn => {
      const opens = g.scene !== last, s = p.scenes[g.scene], cues = [], spoken = pn.beats.some(b => b.t === "line" || b.t === "caption"); last = g.scene;
      let c = opens ? 1.3 : 0.55;
      pn.beats.forEach(b => {
        if (b.t === "sfx") { cues.push({ t: "sfx", key: b.key, text: b.key && E.SFX[b.key] && !E.jp(look) ? E.SFX[b.key].en : b.key && E.SFX[b.key] ? E.SFX[b.key].ro : b.text, jp: b.key && E.SFX[b.key] && E.jp(look) ? E.SFX[b.key].jp : "", a: c, b: c + 1.5 }); c += 0.9; return; }
        if (b.t === "action" && p.framed && spoken || !String(b.text || "").trim()) return;   // art direction, already in the picture
        const long = Math.max(1.5, words(b.text) / 2.7 + 0.9);
        cues.push({ t: b.t, text: b.text, who: b.who || "", how: b.how || "says", a: c, b: c + long }); c += long + 0.12;
      });
      add({ kind: "panel", dur: Math.max(2.4, c + 0.45), cues, pn, scene: s, sceneNo: g.scene, opens, page: g.n });
    }));
    add({ kind: "end", dur: 3, cues: [], scene: p.scenes[p.scenes.length - 1], sceneNo: p.scenes.length - 1 });
    return { segs, total: t };
  }

  // ============================================================
  // THE PLAYER
  // ============================================================
  let P = null;      // everything about the comic on screen, or null
  const el = id => document.getElementById(id);
  const isTall = () => prefs.tall === null ? innerWidth < 620 && innerHeight > innerWidth : prefs.tall;
  const canSave = () => (!SETTINGS.preview || !!(window.claude && claude.use)) && typeof MediaRecorder !== "undefined" && !!HTMLCanvasElement.prototype.captureStream && !!videoType();
  function videoType() { return ["video/mp4;codecs=avc1.42E01F,mp4a.40.2", "video/webm;codecs=vp9,opus", "video/webm;codecs=vp8,opus", "video/webm", "video/mp4"].find(x => MediaRecorder.isTypeSupported(x)); }

  // ---------- Art: SVG drawn once into a bitmap, with only the most recent kept so phones have room ----------
  function art(key, svg, w, h, px) {
    const A = P.art; let a = A.get(key);
    if (a) { A.delete(key); A.set(key, a); return a.pic; }
    a = { pic: null }; A.set(key, a);
    const img = new Image();
    img.onload = () => { const c = document.createElement("canvas"); c.width = w; c.height = h; c.getContext("2d").drawImage(img, 0, 0, w, h); ComicLooks.apply(c, ink(), px || 1); a.pic = c; if (P && !P.playing) wake(); };
    img.onerror = () => { a.pic = document.createElement("canvas"); a.pic.width = a.pic.height = 1; };
    img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg());
    if (A.size > 44) A.delete(A.keys().next().value);
    return null;
  }
  const BOX = { x: -16, y: -28, w: 132, h: 160 }, FH = 800, FW = Math.round(FH * BOX.w / BOX.h);
  const ink = () => (P.p.book || {}).look || "clean", plainInk = () => ink() === "clean";      // the art style chosen for the book
  const mine = seg => seg.pn && (((P.p.book || {}).panels || {})[seg.pn.beats[0].id] || {}).pic;      // the reader put their own picture in this panel
  const grey = (st, inside) => st === "manga" && plainInk() ? `<filter id="g" x="-10%" y="-10%" width="120%" height="120%"><feColorMatrix type="saturate" values="0"/></filter><g filter="url(#g)">${inside}</g>` : inside;
  function figurePic(name, mood, face) {
    const c = P.p.cast.find(x => x.name === name) || { name };
    const kind = ComicFaces.of(P.p, c);
    return art(["f", name, c.kind, kind, c.shape, mood, face].join("|"), () => `<svg xmlns="http://www.w3.org/2000/svg" width="${FW}" height="${FH}" viewBox="${BOX.x} ${BOX.y} ${BOX.w} ${BOX.h}">${grey(P.look, ComicStudio._draw.figure(c, mood, P.look, face, kind))}</svg>`, plainInk() ? FW : Math.round(FW * .7), plainInk() ? FH : Math.round(FH * .7), .8);
  }
  const OVER = 1.3;     // the background is bigger than the frame, so the camera has room to move
  const isPlain = pn => pn && pn.shot === "close" && pn.mood !== "calm";
  function scenePic(seg) {
    const s = seg.scene, pn = seg.pn || { shot: "wide", mood: "calm" }, own = mine(seg), k = plainInk() || own ? 1 : .66, w = Math.round(P.W * OVER * k), h = Math.round(P.H * OVER * k);
    if (own) { const key = "p" + own; if (P.art.has(key)) return P.art.get(key).pic; const a = { pic: null }, me = P; P.art.set(key, a);
      ComicBook.picture(own).then(i => { const c = document.createElement("canvas"); c.width = w; c.height = h; if (i) { const z = Math.max(w / i.width, h / i.height), x = c.getContext("2d"); x.fillStyle = "#fff"; x.fillRect(0, 0, w, h); x.drawImage(i, (w - i.width * z) / 2, (h - i.height * z) / 2, i.width * z, i.height * z); ComicLooks.apply(c, ink(), 1); } a.pic = c; if (P === me && !P.playing) wake(); }); return null; }
    return art(["b", s.place, s.time, isPlain(pn) ? pn.mood : "", w].join("|"), () => {
      const inner = ComicStudio._draw.background(s, pn, true, P.look).replace(/^<svg[^>]*>/, "").replace(/<\/svg>\s*$/, "");
      return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 320 200" preserveAspectRatio="xMidYMax slice">${grey(P.look, inner)}</svg>`; }, w, h, .8);
  }
  const people = seg => mine(seg) ? [] : seg.kind === "panel" ? seg.pn.who : P.p.cast.slice(0, 3).map(c => c.name);
  const moodFor = seg => seg.kind === "panel" ? seg.pn.mood : "happy";
  function ready(seg) {      // asks for everything this shot needs, and says whether it has all arrived
    let ok = !!scenePic(seg);
    people(seg).forEach(n => { for (const f of ["", "blink"].concat(seg.cues.some(c => c.t === "line" && c.who === n && c.how !== "thinks") ? ["talk"] : [])) if (!figurePic(n, moodFor(seg), f)) ok = false; });
    return ok;
  }

  // ---------- Where the characters stand. u is the size of one unit of the 100 x 130 figure ----------
  const STAND = { wide: [0.50, 3.0], full: [0.42, 4.0], medium: [0.42, 5.9], two: [0.43, 5.4], over: [0.42, 5.6], low: [0.40, 6.4], close: [0.38, 7.9] };
  const grownUp = name => { const c = P.p.cast.find(x => x.name === name) || { name }; return ComicFaces.tall(c, ComicFaces.of(P.p, c), P.look); };
  function places(seg) {
    if (seg.places) return seg.places;
    const who = people(seg), n = who.length, [top, size] = STAND[seg.kind === "panel" ? seg.pn.shot : "wide"], tall = P.H > P.W;
    const grown = who.map(grownUp), lift = size < 5 && grown.some(Boolean) ? 0.06 : 0, near = grown.length && grown.every(Boolean) && size > 5 ? 1.32 : 1;
    const slot = P.W * (tall ? 0.9 : 0.74) / Math.max(1, n), u = Math.min(size * near * (tall ? 1.2 : 1) * (seg.kind === "panel" ? 1 : 0.9), slot / (near > 1 ? 58 : 74));
    const head = Math.max(P.H * ((tall ? top + 0.04 : top) - lift), P.H * (0.97 - lift) - 122 * u);
    return seg.places = who.map((name, i) => { const k = P.look === "manga" ? n - 1 - i : i; return { name, u, x: P.W / 2 + (k - (n - 1) / 2) * slot, head, tall: grown[i], hash: E.hash(name) % 997 / 997 }; });
  }

  // ---------- The camera ----------
  function camera(seg, lt) {
    const k = ease(lt / seg.dur), g = prefs.gentle ? 0.35 : 1, W = P.W, H = P.H, c = { z: 1, x: 0, y: 0 };
    const shot = seg.kind === "panel" ? seg.pn.shot : "wide", side = seg.sceneNo % 2 ? 1 : -1;
    if (shot === "wide") { c.z = 1 + 0.07 * k * g; c.x = side * lerp(-0.045, 0.045, k) * W * g; }
    else if (shot === "full") { c.z = 1.03; c.x = side * lerp(-0.07, 0.07, k) * W * g; }
    else if (shot === "close") c.z = 1 + 0.11 * k * g;
    else if (shot === "low") { c.z = 1 + 0.04 * k * g; c.y = lerp(0.06, -0.01, ease(lt / Math.min(2.4, seg.dur))) * H * g; }
    else c.z = 1 + 0.05 * k * g;
    // in a conversation the camera leans towards whoever is talking
    if (seg.kind === "panel" && people(seg).length > 1) {
      let x = 0; seg.cues.filter(q => q.t === "line").forEach(q => { const f = places(seg).find(z => z.name === q.who); if (f) x = lerp(x, (P.W / 2 - f.x) * (P.H > P.W ? 0.05 : 0.16), ease((lt - q.a) / 0.6)); });
      c.x += x * g;
    }
    if (!prefs.gentle) seg.cues.forEach(q => { if (q.t !== "sfx" || !LOUD.includes(q.key)) return; const d = lt - q.a; if (d > 0 && d < 0.6) { const f = (0.6 - d) / 0.6 * 13; c.x += Math.sin(d * 71) * f; c.y += Math.cos(d * 57) * f; } });
    return c;
  }

  // ---------- One shot ----------
  function drawShot(x, seg, lt, amb) {
    const W = P.W, H = P.H, cam = camera(seg, lt), pn = seg.pn, st = P.look, bg = scenePic(seg);
    x.fillStyle = "#fff"; x.fillRect(0, 0, W, H);
    // far away: moves half as much as the characters, which is what gives the depth
    x.save(); x.translate(W / 2 + cam.x * 0.5, H / 2 + cam.y * 0.5); const z = 1 + (cam.z - 1) * 0.5; x.scale(z, z);
    if (bg) x.drawImage(bg, -W * OVER / 2, -H * OVER / 2 - H * (OVER - 1) / 2 * 0.6, W * OVER, H * OVER); x.restore();
    if (pn && !mine(seg) && (isPlain(pn) || pn.shot === "full")) speedLines(x, isPlain(pn), amb);
    weather(x, seg, lt, amb, false);
    x.save(); x.translate(W / 2 + cam.x, H / 2 + cam.y); x.scale(cam.z, cam.z); x.translate(-W / 2, -H / 2);
    places(seg).forEach((f, i) => drawFigure(x, seg, f, i, lt, amb)); x.restore();
    if (plainInk() && (st === "manga" || st === "comic")) { x.save(); x.globalAlpha = 0.1; x.fillStyle = dots(x, st); x.fillRect(0, 0, W, H); x.restore(); }
    weather(x, seg, lt, amb, true);
    if (pn) seg.cues.forEach(q => { if (q.t === "sfx" && lt >= q.a && lt < q.b) drawSound(x, q, lt, seg); });
    const now = pn && seg.cues.filter(q => q.t !== "sfx" && lt >= q.a).pop();
    if (now) now.t === "line" ? drawBubble(x, seg, now, lt, cam) : drawCaption(x, now, lt);
    if (seg.opens && lt < 2.6) sceneName(x, seg, lt);
    if (seg.kind === "title") card(x, P.p.title, P.p.credit || "A motion comic", lt);
    if (seg.kind === "end") card(x, "The End", P.p.title, lt);
    x.lineWidth = 34; x.strokeStyle = st === "anime" ? "#17162b" : "#fff"; x.strokeRect(0, 0, W, H);
    x.lineWidth = 5; x.strokeStyle = INK; x.strokeRect(17, 17, W - 34, H - 34);
  }
  function drawFigure(x, seg, f, i, lt, amb) {
    const mood = moodFor(seg), cue = seg.cues.find(q => q.t === "line" && q.who === f.name && lt >= q.a && lt < q.b + 0.05), g = prefs.gentle ? 0.3 : 1;
    const talking = cue && cue.how !== "thinks" && (P.voice ? P.voice.on && P.voice.cue === cue : lt < cue.b - 0.5);
    const blink = (amb + f.hash * 3.6) % 3.6 < 0.13, face = talking && Math.floor(amb * 8) % 2 ? "talk" : blink ? "blink" : "";
    const pic = figurePic(f.name, mood, face) || figurePic(f.name, mood, ""); if (!pic) return;
    let dx = 0, dy = 0, sy = 1 + Math.sin(amb * 2.1 + f.hash * 6) * 0.007, turn = 0;
    if (talking) { dy -= Math.abs(Math.sin(amb * 7)) * f.u * 1.5 * g; turn = Math.sin(amb * 3.5) * 0.012 * g; if (cue.how === "shouts") { const k = 1 - clamp((lt - cue.a) / 0.35, 0, 1); dy -= k * f.u * 7 * g; sy += k * 0.05 * g; } }
    if (mood === "scared") dx += Math.sin(amb * 38) * f.u * 0.45 * g;
    else if (mood === "happy") dy -= Math.abs(Math.sin(amb * 4.2 + i)) * f.u * 2.2 * g;
    else if (mood === "angry") dx += Math.sin(amb * 21) * f.u * 0.3 * g;
    else if (mood === "sad") { sy -= 0.02; turn += 0.02; }
    if (seg.pn && seg.pn.shot === "full") { dy -= Math.abs(Math.sin(amb * 8 + i)) * f.u * 4 * g; turn += Math.sin(amb * 8 + i) * 0.045 * g; }
    if (seg.cues.some(q => q.t === "sfx" && ["jump", "shock"].includes(q.key) && lt >= q.a && lt < q.a + 0.5)) { const q = seg.cues.find(z => z.t === "sfx" && ["jump", "shock"].includes(z.key)); dy -= Math.sin((lt - q.a) / 0.5 * Math.PI) * f.u * 22 * g; }
    // walk on when the scene opens
    if (seg.opens && !prefs.gentle || seg.kind === "title") { const k = ease((lt - 0.15 - i * 0.15) / 0.8), from = f.x <= P.W / 2 ? -1 : 1; dx += (1 - k) * from * P.W * 0.62; dy -= Math.abs(Math.sin(k * Math.PI * 3)) * f.u * 5 * (1 - k * 0.5); }
    x.save(); x.translate(f.x + dx, f.head + 118 * f.u + dy); x.rotate(turn); x.scale(1, sy);
    x.drawImage(pic, (BOX.x - 50) * f.u, (BOX.y - 128) * f.u, BOX.w * f.u, BOX.h * f.u); x.restore();
  }
  function speedLines(x, light, amb) {
    const W = P.W, H = P.H, R = Math.hypot(W, H) * 0.6, beat = prefs.gentle ? 0 : Math.floor(amb * 9) % 4;
    x.save(); x.fillStyle = light ? "rgba(255,255,255,.55)" : "rgba(45,42,74,.26)"; x.translate(W / 2, H * 0.55); x.beginPath();
    for (let i = 0; i < 44; i++) { const a = (i + beat * 0.25) / 44 * Math.PI * 2, r = R * (0.5 + ((i * 37 + beat * 53) % 34) / 130); x.moveTo(Math.cos(a) * r, Math.sin(a) * r); x.lineTo(Math.cos(a - 0.022) * R * 1.3, Math.sin(a - 0.022) * R * 1.3); x.lineTo(Math.cos(a + 0.022) * R * 1.3, Math.sin(a + 0.022) * R * 1.3); }
    x.fill(); x.restore();
  }
  function dots(x, st) {
    if (P.dots) return P.dots; const c = document.createElement("canvas"); c.width = c.height = 9; const d = c.getContext("2d");
    d.fillStyle = st === "manga" ? "#000" : "#e5007d"; d.beginPath(); d.arc(4.5, 4.5, 2.1, 0, 7); d.fill(); return P.dots = x.createPattern(c, "repeat");
  }
  function weather(x, seg, lt, amb, front) {
    const W = P.W, H = P.H, s = seg.scene, plain = isPlain(seg.pn), fx = seg.cues.filter(q => q.t === "sfx");
    x.save();
    if (s.place === "snow" && !plain) { x.fillStyle = "#fff"; for (let i = front ? 1 : 0; i < 60; i += 2) { const r = 3 + i % 5, v = 40 + i % 7 * 14; x.beginPath(); x.arc((i * 211 + Math.sin(amb + i) * 26 + W * 4) % W, (i * 97 + amb * v) % (H + 20) - 10, front ? r + 2 : r, 0, 7); x.fill(); } }
    if (s.place === "space" && !front && !plain) { x.fillStyle = "#fff"; for (let i = 0; i < 26; i++) { x.globalAlpha = 0.3 + 0.7 * Math.abs(Math.sin(amb * 1.3 + i * 2)); x.fillRect((i * 173) % W, (i * 89) % (H * 0.6), 4, 4); } x.globalAlpha = 1; }
    if (front && fx.some(q => q.key === "rain" && lt >= q.a)) { x.strokeStyle = "rgba(90,130,200,.55)"; x.lineWidth = 3; x.beginPath(); for (let i = 0; i < 70; i++) { const a = (i * 131 + amb * 160) % (W + 80), b = (i * 71 + amb * 900) % (H + 60) - 30; x.moveTo(a, b); x.lineTo(a - 9, b + 32); } x.stroke(); }
    if (front) fx.filter(q => SHINY.includes(q.key) && lt >= q.a && lt < q.a + 2.6).forEach(q => {
      const d = lt - q.a, C = q.key === "cheer" ? ["#00a3da", "#e5007d", "#ffd500", "#6bcb77"] : ["#ffd500", "#fff", "#ffe98a"];
      for (let i = 0; i < 34; i++) { const a = i * 2.4, r = (80 + (i * 67) % 420) * ease(d / 1.6), px = W / 2 + Math.cos(a) * r * 1.3, py = H * 0.5 + Math.sin(a) * r * 0.8 + (q.key === "cheer" ? d * d * 60 : 0), z = (6 + i % 4 * 4) * (1 - d / 2.6);
        x.fillStyle = P.look === "manga" ? "#fff" : C[i % C.length]; x.strokeStyle = INK; x.lineWidth = 1.5; x.beginPath();
        if (q.key === "cheer") x.rect(px, py, z, z * 0.7); else { x.moveTo(px, py - z * 1.6); x.quadraticCurveTo(px, py, px + z * 1.6, py); x.quadraticCurveTo(px, py, px, py + z * 1.6); x.quadraticCurveTo(px, py, px - z * 1.6, py); x.quadraticCurveTo(px, py, px, py - z * 1.6); }
        x.fill(); x.stroke(); } });
    // one soft flash, never a strobe
    if (front && !prefs.gentle) fx.filter(q => ["boom", "thunder", "glow"].includes(q.key)).slice(0, 1).forEach(q => { const d = lt - q.a; if (d > 0 && d < 0.5) { x.fillStyle = `rgba(255,255,255,${0.45 * (1 - d / 0.5)})`; x.fillRect(0, 0, W, H); } });
    x.restore();
  }

  // ---------- Words ----------
  const BUBBLE = '"Comic Neue","Comic Sans MS",cursive', BIG = '"Dela Gothic One",Impact,sans-serif';
  function wrap(x, text, max) {
    const out = []; let line = "";
    String(text).split(/\s+/).filter(Boolean).forEach(w => {
      while (x.measureText(w).width > max && w.length > 4) { let n = w.length - 1; while (n > 3 && x.measureText(w.slice(0, n)).width > max) n--; if (line) { out.push(line); line = ""; } out.push(w.slice(0, n)); w = w.slice(n); }
      const t = line ? line + " " + w : w; if (x.measureText(t).width > max && line) { out.push(line); line = w; } else line = t; });
    if (line) out.push(line); return out;
  }
  function fit(x, q, text, font, size, least, max, tallest) {      // the biggest lettering that fits, worked out once
    if (q.fit && q.fit.W === P.W && q.fit.fonts === P.fonts) return q.fit;
    let s = size, lines, w = max;
    for (;; s -= 2) { x.font = font(s); lines = wrap(x, text, w); if (lines.length * s * 1.22 <= tallest || s <= least) break; }
    if (lines.length * s * 1.22 > tallest) { w = P.W * 0.8; lines = wrap(x, text, w); }
    return q.fit = { W: P.W, fonts: P.fonts, s, lines, w: Math.max(...lines.map(l => x.measureText(l).width)), h: lines.length * s * 1.22 };
  }
  function write(x, f, cx, top) { f.lines.forEach((l, i) => x.fillText(l, cx, top + (i + 0.5) * f.s * 1.22)); }
  function drawBubble(x, seg, q, lt, cam) {
    const W = P.W, H = P.H, tall = H > W, who = places(seg).find(f => f.name === q.who), st = P.look, k = pop((lt - q.a) / 0.26); if (k <= 0) return;
    const kind = who && (P.p.cast.find(c => c.name === who.name) || {}).kind, top = { rabbit: -20, wizard: -14, dragon: -4, robot: -10, alien: -10 }[kind] || (kind && kind !== "person" ? 0 : 9), crown = who && who.tall ? (top + 10) * 0.66 - 10 : top;
    const headTop = who ? H / 2 + (who.head + crown * who.u - H / 2) * 1.08 : H * 0.42, room = Math.max(H * 0.2, headTop - 130);
    const font = s => `${q.how === "thinks" ? "italic " : ""}700 ${s}px ${BUBBLE}`, text = st === "comic" ? q.text.toUpperCase() : q.text;
    const f = fit(x, q, text, font, q.how === "shouts" ? 48 : q.how === "whispers" ? 34 : 42, 22, W * (tall ? 0.7 : 0.52), room);
    const edge = q.how === "shouts" ? 1.16 : 1, bw = Math.max(110, f.w + 64), bh = f.h + 40, hx = who ? W / 2 + (who.x - W / 2) * cam.z + cam.x : W / 2, hy = who ? H / 2 + (who.head + (who.tall ? 8 : 14) * who.u - H / 2) * cam.z + cam.y : 0;
    const side = who && !tall && places(seg).length === 1 ? (seg.sceneNo % 2 ? -1 : 1) * W * 0.12 : 0;
    const cx = clamp((who ? who.x : W / 2) + side, bw * edge / 2 + 34, W - bw * edge / 2 - 34), cy = Math.max(34 + bh * edge / 2, headTop - 52 - bh * edge / 2);
    x.save(); x.translate(cx, cy); x.scale(k, k); x.lineJoin = "round"; x.fillStyle = "#fff"; x.strokeStyle = INK; x.lineWidth = q.how === "shouts" ? 7 : 5;
    const tx = clamp(hx - cx, -bw, bw), ty = hy - cy, base = clamp(tx * 0.5, -bw / 2 + 50, bw / 2 - 50), far = Math.max(18, ty - bh / 2);
    if (q.how === "thinks") {
      x.beginPath(); x.roundRect(-bw / 2, -bh / 2, bw, bh, Math.min(bh / 2, 60)); x.fill(); x.stroke();
      if (who) [[0.3, 13], [0.62, 9], [0.9, 6]].forEach(([d, r]) => { x.beginPath(); x.arc(lerp(base, tx, d), bh / 2 + 4 + Math.min(far, 90) * d, r, 0, 7); x.fill(); x.stroke(); });
    } else {
      if (q.how === "whispers") x.setLineDash([12, 9]);
      const tail = () => { x.beginPath(); x.moveTo(base - 17, bh / 2 - 3); x.lineTo(lerp(base, tx, 0.8), bh / 2 + Math.min(far, 74)); x.lineTo(base + 17, bh / 2 - 3); };
      if (who) { tail(); x.stroke(); }
      x.beginPath();
      if (q.how === "shouts") { const n = 36; for (let i = 0; i <= n; i++) { const a = i / n * Math.PI * 2, r = i % 2 ? 1 : 1.16, c = Math.cos(a), s = Math.sin(a), e = Math.pow(Math.pow(Math.abs(c), 4) + Math.pow(Math.abs(s), 4), -0.25); x.lineTo(c * e * r * bw / 2, s * e * r * bh / 2); } x.closePath(); }
      else x.roundRect(-bw / 2, -bh / 2, bw, bh, Math.min(bh / 2, 44));
      x.fill(); x.stroke(); x.setLineDash([]);
      if (who) { tail(); x.closePath(); x.fill(); }
    }
    x.fillStyle = INK; x.font = font(f.s); x.textAlign = "center"; x.textBaseline = "middle"; write(x, f, 0, -f.h / 2); x.restore();
  }
  function drawCaption(x, q, lt) {
    const W = P.W, H = P.H, tall = H > W, st = P.look, font = s => `700 ${s}px ${BUBBLE}`, k = ease((lt - q.a) / 0.35);
    const f = fit(x, q, q.text, font, 40, 20, W * (tall ? 0.8 : 0.72), H * (tall ? 0.34 : 0.3)), w = f.w + 48, h = f.h + 30;
    x.save(); x.globalAlpha = k; x.translate(prefs.gentle ? 0 : (1 - k) * -60, 0); x.fillStyle = !plainInk() ? "#fff" : st === "comic" ? "#ffd500" : st === "manga" ? "#fff" : "#fff8dc"; x.strokeStyle = INK; x.lineWidth = 5;
    x.beginPath(); x.rect(42, 42, w, h); x.fill(); x.stroke(); x.fillStyle = INK; x.font = font(f.s); x.textAlign = "left"; x.textBaseline = "middle"; write(x, f, 66, 57); x.restore();
  }
  function drawSound(x, q, lt, seg) {
    const W = P.W, H = P.H, tall = H > W, st = P.look, k = pop((lt - q.a) / 0.22), left = seg.sceneNo % 2, big = st === "comic";
    let s = tall ? 92 : 104; x.save(); x.font = `700 ${s}px ${big ? BIG : BUBBLE}`; const max = W * (tall ? 0.8 : 0.42), m = x.measureText(q.text).width; if (m > max) s *= max / m;
    x.globalAlpha = clamp((q.b - lt) / 0.3, 0, 1); x.translate(W * (tall ? 0.5 : left ? 0.25 : 0.75), H * (tall ? 0.3 : 0.62)); x.rotate(-0.15); const wob = prefs.gentle ? 0 : Math.sin(lt * 30) * 0.015; x.scale(k + wob, k + wob);
    x.font = `700 ${s}px ${big ? BIG : BUBBLE}`; x.textAlign = "center"; x.textBaseline = "middle"; x.lineJoin = "round"; x.lineWidth = s * 0.2; x.strokeStyle = big ? INK : "#fff"; x.fillStyle = big ? "#ffd500" : st === "manga" ? "#111" : "#ff3d7f";
    x.strokeText(q.text, 0, 0); x.fillText(q.text, 0, 0); if (q.jp) { x.font = `700 ${s * 0.6}px sans-serif`; x.strokeText(q.jp, 0, s * 0.85); x.fillText(q.jp, 0, s * 0.85); } x.restore();
  }
  function sceneName(x, seg, lt) {
    const name = seg.scene.title || E.heading(seg.scene, seg.sceneNo, "kids").replace(/^Scene \d+: /, ""), a = Math.min(ease(lt / 0.4), ease((2.6 - lt) / 0.4)); let s = 30;
    x.save(); x.globalAlpha = a; x.font = `400 ${s}px ${BIG}`; const m = x.measureText(name).width; if (m > P.W - 160) { s *= (P.W - 160) / m; x.font = `400 ${s}px ${BIG}`; }
    const w = x.measureText(name).width + 44; x.fillStyle = INK; x.fillRect(42, P.H - 100, w, 58); x.fillStyle = "#fff"; x.textAlign = "left"; x.textBaseline = "middle"; x.fillText(name, 64, P.H - 70); x.restore();
  }
  function card(x, big, small, lt) {
    const W = P.W, H = P.H, tall = H > W, q = P.cards[big] = P.cards[big] || {}, font = s => `400 ${s}px ${BIG}`, f = fit(x, q, big, font, tall ? 84 : 92, 34, W * 0.8, H * 0.3), k = pop((lt - 0.35) / 0.4); if (k <= 0) return;
    x.save(); x.translate(W / 2, H * (tall ? 0.24 : 0.25)); x.scale(k, k); x.textAlign = "center"; x.textBaseline = "middle"; x.lineJoin = "round"; x.font = font(f.s); x.lineWidth = f.s * 0.28; x.strokeStyle = INK; x.fillStyle = P.look === "manga" ? "#fff" : "#ffd500";
    f.lines.forEach((l, i) => x.strokeText(l, 0, (i + 0.5) * f.s * 1.22 - f.h / 2)); write(x, f, 0, -f.h / 2);
    if (small) { let s = 30; x.font = `700 ${s}px ${BUBBLE}`; const m = x.measureText(small).width; if (m > W * 0.8) { s = Math.max(18, s * W * 0.8 / m); x.font = `700 ${s}px ${BUBBLE}`; } const w = Math.min(W * 0.86, x.measureText(small).width + 36); x.fillStyle = "#fff"; x.fillRect(-w / 2, f.h / 2 + 24, w, s * 1.6); x.fillStyle = INK; x.fillText(small, 0, f.h / 2 + 24 + s * 0.82, W * 0.82); } x.restore();
  }

  // ---------- A whole frame, with the move from one panel to the next ----------
  const segAt = t => { const s = P.line.segs; for (let i = s.length - 1; i >= 0; i--) if (t >= s[i].at) return i; return 0; };
  function draw() {
    const x = P.x, W = P.W, H = P.H, i = segAt(P.t), seg = P.line.segs[i], lt = P.t - seg.at, k = ease(lt / MOVE), was = P.line.segs[i - 1];
    x.setTransform(1, 0, 0, 1, 0, 0); x.globalAlpha = 1;
    if (!P.t && !P.playing) { drawShot(x, seg, 2, P.amb); return; }      // before it starts, show the title card
    const black = a => { x.fillStyle = `rgba(20,19,26,${a})`; x.fillRect(0, 0, W, H); };
    if (!was || lt >= MOVE) { drawShot(x, seg, lt, P.amb); if (!was && lt < MOVE && P.t > 0) black(1 - k); return; }
    if (prefs.gentle || seg.opens || seg.kind === "end") { if (k < 0.5) { drawShot(x, was, was.dur, P.amb); black(k * 2); } else { drawShot(x, seg, lt, P.amb); black(2 - k * 2); } return; }
    const st = P.look, slide = (s, l, dx, dy) => { x.save(); x.translate(dx, dy); x.beginPath(); x.rect(0, 0, W, H); x.clip(); drawShot(x, s, l, P.amb); x.restore(); };
    if (st === "comic") { slide(was, was.dur, -k * W, 0); slide(seg, lt, (1 - k) * W, 0); }
    else if (st === "manga") { slide(was, was.dur, k * W, 0); slide(seg, lt, (k - 1) * W, 0); }
    else if (st === "webtoon") { slide(was, was.dur, 0, -k * H); slide(seg, lt, 0, (1 - k) * H); }
    else { drawShot(x, was, was.dur, P.amb); x.save(); x.beginPath(); if (st === "kids") x.arc(W / 2, H / 2, k * Math.hypot(W, H) / 2, 0, 7); else { const e = k * (W + H * 0.4); x.moveTo(0, 0); x.lineTo(e, 0); x.lineTo(e - H * 0.4, H); x.lineTo(0, H); } x.clip(); drawShot(x, seg, lt, P.amb); x.restore(); }
  }

  // ============================================================
  // SOUND: music that follows the mood of the scene, and little made-up noises
  // ============================================================
  const TUNES = {   // notes are steps from middle C; each row is one bar
    calm: [0.42, "triangle", [[0, 4, 7, 12], [-3, 0, 4, 9], [-7, -3, 0, 5], [-5, -1, 2, 7]]], happy: [0.24, "triangle", [[0, 4, 7, 4], [5, 9, 12, 9], [7, 11, 14, 11], [0, 7, 12, 7]]],
    sad: [0.62, "sine", [[-3, 0, 4, 0], [-7, -3, 0, -3], [-12, -5, 0, -5], [-8, -5, -1, -5]]], scared: [0.5, "sawtooth", [[-12, -11, -12, -6], [-12, -9, -11, -6], [-13, -12, -7, -12], [-12, -6, -11, -5]]],
    angry: [0.2, "square", [[-12, -12, -9, -12], [-12, -12, -5, -7], [-14, -14, -10, -14], [-12, -9, -7, -5]]], surprised: [0.3, "triangle", [[0, 4, 8, 12], [2, 6, 10, 14], [0, 4, 8, 12], [-1, 3, 7, 11]]],
    determined: [0.27, "square", [[-12, -5, 0, -5], [-7, 0, 5, 0], [-5, 2, 7, 2], [-3, 4, 9, 4]]] };
  const A = { c: null, out: null, music: null, tap: null, next: 0, step: 0, hiss: null };
  function audio() {
    if (!A.c) { const C = window.AudioContext || window.webkitAudioContext; if (!C) return null;
      A.c = new C(); A.out = A.c.createGain(); A.out.connect(A.c.destination); A.music = A.c.createGain(); A.music.gain.value = 0.5; const soft = A.c.createBiquadFilter(); soft.type = "lowpass"; soft.frequency.value = 1500; A.music.connect(soft); soft.connect(A.out);
      A.hiss = A.c.createBuffer(1, A.c.sampleRate * 2, A.c.sampleRate); const d = A.hiss.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
    if (A.c.state !== "running") A.c.resume().catch(() => {});
    return A.c;
  }
  function hush(on) { if (A.c) A.out.gain.setTargetAtTime(on ? 0 : 0.9, A.c.currentTime, 0.04); }
  function tone(f, at, len, vol, wave, to, dest) { const c = A.c, o = c.createOscillator(), g = c.createGain(); o.type = wave || "sine"; o.frequency.setValueAtTime(f, at); if (to) o.frequency.exponentialRampToValueAtTime(to, at + len); g.gain.setValueAtTime(0.0001, at); g.gain.linearRampToValueAtTime(vol, at + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, at + len); o.connect(g); g.connect(dest || A.out); o.start(at); o.stop(at + len + 0.05); }
  function noise(at, len, vol, type, f, to) { const c = A.c, s = c.createBufferSource(), b = c.createBiquadFilter(), g = c.createGain(); s.buffer = A.hiss; s.loop = true; b.type = type; b.frequency.setValueAtTime(f, at); if (to) b.frequency.exponentialRampToValueAtTime(to, at + len); g.gain.setValueAtTime(0.0001, at); g.gain.linearRampToValueAtTime(vol, at + Math.min(0.03, len / 4)); g.gain.exponentialRampToValueAtTime(0.0001, at + len); s.connect(b); b.connect(g); g.connect(A.out); s.start(at); s.stop(at + len + 0.05); }
  const NOISES = {
    knock: t => [0, 0.2, 0.55, 0.75].forEach(d => { tone(190, t + d, 0.09, 0.5, "triangle", 90); }), crash: t => { noise(t, 1, 0.5, "highpass", 1400); noise(t, 0.4, 0.5, "lowpass", 900); }, boom: t => { tone(110, t, 1.1, 0.8, "sine", 30); noise(t, 1.1, 0.5, "lowpass", 700, 60); },
    splash: t => noise(t, 0.9, 0.5, "bandpass", 2600, 500), slam: t => { tone(120, t, 0.25, 0.8, "sine", 45); noise(t, 0.12, 0.5, "lowpass", 900); }, door: t => tone(260, t, 0.8, 0.12, "sawtooth", 420), thunder: t => { noise(t, 2, 0.7, "lowpass", 300, 50); }, rain: t => noise(t, 3, 0.16, "highpass", 3000),
    wind: t => noise(t, 1.6, 0.32, "bandpass", 300, 1100), fall: t => { tone(150, t, 0.3, 0.8, "sine", 45); }, jump: t => tone(180, t, 0.35, 0.35, "sine", 720), run: t => [0, 0.12, 0.24, 0.36, 0.48].forEach(d => noise(t + d, 0.06, 0.4, "lowpass", 600)), roar: t => { tone(95, t, 1, 0.4, "sawtooth", 55); noise(t, 1, 0.3, "lowpass", 500); },
    bark: t => [0, 0.28].forEach(d => tone(420, t + d, 0.13, 0.4, "sawtooth", 190)), glow: t => [0, 4, 7, 12, 16].forEach((n, i) => tone(660 * Math.pow(2, n / 12), t + i * 0.05, 1.1, 0.13)), sparkle: t => [12, 19, 16, 24, 28].forEach((n, i) => tone(523 * Math.pow(2, n / 12), t + i * 0.09, 0.5, 0.13)), cheer: t => { noise(t, 1.5, 0.28, "bandpass", 1100, 1700); [0, 4, 7, 12].forEach((n, i) => tone(523 * Math.pow(2, n / 12), t + i * 0.1, 0.4, 0.2, "triangle")); },
    heart: t => [0, 0.2, 0.8, 1].forEach(d => tone(65, t + d, 0.16, 0.9, "sine", 40)), silence: () => {}, click: t => tone(1500, t, 0.04, 0.4, "square"), rumble: t => noise(t, 1.6, 0.7, "lowpass", 130), step: t => [0, 0.25, 0.5].forEach(d => tone(520, t + d, 0.05, 0.22, "triangle")), shock: t => { tone(330, t, 0.7, 0.3, "sawtooth", 80); }, sleep: t => tone(90, t, 1, 0.2, "sawtooth", 70), eat: t => [0, 0.2, 0.4].forEach(d => noise(t + d, 0.09, 0.35, "bandpass", 1500)), whisper: t => noise(t, 0.6, 0.12, "highpass", 4000)
  };
  function playNoise(q) { if (!prefs.sound || !A.c) return; (NOISES[q.key] || (t => tone(240, t, 0.22, 0.35, "triangle", 520)))(A.c.currentTime + 0.01); }
  function playMusic(seg) {
    if (!prefs.sound || !A.c) return; const now = A.c.currentTime;
    A.music.gain.setTargetAtTime(P.voice && P.voice.on ? 0.22 : 0.5, now, 0.2);
    if (A.next < now) A.next = now + 0.05;
    const mood = seg.kind === "panel" ? P.moods[seg.sceneNo] : "happy", [gap, wave, bars] = TUNES[mood] || TUNES.calm;
    while (A.next < now + 0.3) { const bar = bars[Math.floor(A.step / 8) % 4], n = bar[A.step % 4], f = 261.6 * Math.pow(2, n / 12), v = wave === "square" || wave === "sawtooth" ? 0.07 : 0.17;
      tone(f, A.next, gap * 2.4, v, wave, 0, A.music); if (A.step % 8 === 0) tone(f / 2, A.next, gap * 7, v * 1.2, "sine", 0, A.music); A.next += gap; A.step++; }
  }

  // ---------- Voices: the device's own, one for each character ----------
  const canTalk = "speechSynthesis" in window;
  const PITCH = { mouse: 1.7, bird: 1.6, cat: 1.35, rabbit: 1.45, frog: 0.7, bear: 0.6, dragon: 0.55, lion: 0.65, horse: 0.75, pig: 0.9, robot: 0.5, ghost: 1.2, alien: 1.8, wizard: 0.75 };
  function voiceFor(name) {
    const all = speechSynthesis.getVoices().filter(v => /^en/i.test(v.lang)), own = all.filter(v => v.localService), list = own.length ? own : all;
    const c = P.p.cast.find(x => x.name === name), h = E.hash(name || "narrator"), i = P.p.cast.indexOf(c);
    if (!c) return { voice: list.find(v => v.default) || list[0] || null, pitch: 1, rate: 0.98 };
    return { voice: list.length ? list[(i + 1) % list.length] : null, pitch: PITCH[c.kind] || 0.85 + h % 6 * 0.1, rate: 1.02 };
  }
  function speak(q) {
    quiet(); if (!canTalk || !prefs.voices || P.saving || q.t === "sfx") return;
    const u = new SpeechSynthesisUtterance(q.t === "title" ? q.text : q.text.replace(/\.{3,}|…/g, ", ")), v = voiceFor(q.who), mine = P.voice = { cue: q, on: true, u, since: performance.now() };
    if (v.voice) { u.voice = v.voice; u.lang = v.voice.lang; } else u.lang = "en-US"; u.pitch = q.how === "thinks" ? Math.min(2, v.pitch * 1.05) : v.pitch; u.rate = v.rate; u.volume = q.how === "whispers" ? 0.6 : 1;
    u.onend = u.onerror = () => { mine.on = false; }; speechSynthesis.speak(u);
  }
  function quiet() { if (P) P.voice = null; if (canTalk) speechSynthesis.cancel(); }

  // ============================================================
  // PLAYING
  // ============================================================
  function wake() { if (P && !P.raf) { P.last = performance.now(); P.raf = requestAnimationFrame(tick); } }
  function tick(now) {
    if (!P) return; P.raf = 0; if (!P.c.isConnected) { stop(); return; }
    const dt = Math.min(0.1, (now - P.last) / 1000); P.last = now; let i = segAt(P.t), seg = P.line.segs[i];
    const ok = ready(seg); if (P.line.segs[i + 1]) ready(P.line.segs[i + 1]);
    if (P.playing) {
      P.amb += dt;
      if (ok || (P.stuck += dt) > 4) {
        const lt = P.t - seg.at, v = P.voice; if (ok) P.stuck = 0;
        // let a voice finish its line before the next thing happens, but never wait for ever
        const hold = v && v.on && lt + dt >= v.cue.b && performance.now() - v.since < (v.cue.b - v.cue.a) * 1600 + 7000;
        if (!hold) P.t = Math.min(P.line.total, P.t + dt); if (P.saving && P.t >= P.saving.until) { ended(); return; }
        i = segAt(P.t); seg = P.line.segs[i];
        seg.cues.forEach(q => { if (!P.done.has(q) && P.t >= seg.at + q.a) { P.done.add(q); if (q.t === "sfx") playNoise(q); else speak(q); } });
        playMusic(seg);
      }
    }
    draw(); if (!ok && !P.playing && P.t === 0) { P.x.save(); P.x.fillStyle = INK; P.x.font = `700 34px ${BUBBLE}`; P.x.textAlign = "center"; P.x.fillText("Drawing the first panel...", P.W / 2, P.H * 0.9); P.x.restore(); }
    bar();
    if (P.playing && P.t >= P.line.total) { ended(); return; }
    if (P.playing || !ok) P.raf = requestAnimationFrame(tick);
  }
  function bar() {
    const r = el("mo-seek"), t = el("mo-time"); if (!r) return; const s = Math.floor(P.t); if (document.activeElement !== r || P.playing) r.value = P.t;
    if (P.shown !== s) { P.shown = s; t.textContent = mmss(P.t) + " / " + mmss(P.line.total); r.setAttribute("aria-valuetext", mmss(P.t) + " of " + mmss(P.line.total)); }
  }
  function buttons() {
    if (!P || !el("mo-play")) return; const over = P.t >= P.line.total; el("mo-play").textContent = P.playing ? "Pause" : over ? "Watch again" : P.t > 0 ? "Carry on" : "Play";
    const big = el("mo-big"); big.hidden = P.playing || !!P.saving; big.setAttribute("aria-label", over ? "Watch again" : "Play");
    [["mo-voices", prefs.voices], ["mo-sound", prefs.sound], ["mo-gentle", prefs.gentle], ["mo-wide", !isTall()], ["mo-tall", isTall()]].forEach(([id, on]) => { const b = el(id); if (b) { b.classList.toggle("on", on); b.setAttribute("aria-pressed", on); } });
    document.querySelectorAll(".mo-ctl button:not(#mo-stop),.mo-ctl input,.mo-opts button").forEach(b => { b.disabled = !!P.saving; });
  }
  function play() {
    if (!P || P.playing) return; if (P.t >= P.line.total - 0.05) seek(0);
    audio(); hush(!prefs.sound); A.next = 0; P.playing = true;
    // start the line we stopped in from its beginning, so no words are lost
    const seg = P.line.segs[segAt(P.t)], q = seg.cues.filter(z => z.t !== "sfx" && P.t >= seg.at + z.a && P.t < seg.at + z.b).pop(); if (q) { P.t = seg.at + q.a; P.done.delete(q); }
    buttons(); wake();
  }
  function pause() { if (!P || !P.playing) return; P.playing = false; quiet(); hush(true); buttons(); }
  function ended() { P.playing = false; quiet(); hush(true); if (P.saving) finishSave(true); buttons(); }
  function seek(t) {
    if (!P || P.saving) return; quiet(); P.t = clamp(t, 0, P.line.total); P.done = new Set();
    P.line.segs.forEach(s => s.cues.forEach(q => { if (s.at + q.a < P.t - 0.01) P.done.add(q); })); P.shown = -1; buttons(); wake();
  }
  function step(d) { if (!P) return; const i = segAt(P.t), s = P.line.segs, late = P.t - s[i].at > 1.2; const n = d > 0 ? i + 1 : late ? i : i - 1; seek(n >= s.length ? P.line.total : s[Math.max(0, n)].at + (n > 0 ? 0.001 : 0)); }
  function stop() { if (!P) return; if (P.saving) finishSave(false); P.playing = false; quiet(); hush(true); cancelAnimationFrame(P.raf); P = null; }

  // ---------- Saving a video: play it once and record the canvas with the music and sounds ----------
  /** The whole film, or with clip set, only the scene on screen: a short animation to post on its own. */
  function save(clip) {
    if (!P || P.saving || !canSave()) return; pause(); const all = P.line.segs, here = all[segAt(P.t)], part = clip === true ? all.filter(s => s.kind === "panel" && s.sceneNo === here.sceneNo) : null, from = part ? part[0].at : 0, until = part ? part[part.length - 1].at + part[part.length - 1].dur - .05 : Infinity; seek(from); const type = videoType(), c = audio(), stream = P.c.captureStream(30), mine = {};
    if (c) { A.tap = c.createMediaStreamDestination(); A.out.connect(A.tap); A.tap.stream.getAudioTracks().forEach(t => stream.addTrack(t)); }
    let r; try { r = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: 6e6 }); } catch (e) { untap(); showToast("This browser could not start the video."); return; }
    const bits = [], title = P.p.title; Object.assign(mine, { r, keep: false, stream, until });
    r.ondataavailable = e => { if (e.data.size) bits.push(e.data); };
    r.onstop = () => { stream.getTracks().forEach(t => t.stop()); untap(); if (!mine.keep) return; if (!bits.length) { showToast("The video could not be saved."); return; }
      const name = ComicBook.nameOf({ title }) + (part ? "-scene-" + (here.sceneNo + 1) : "") + (/mp4/.test(type) ? ".mp4" : ".webm"); ComicBook.give(name, new Blob(bits, { type: type.split(";")[0] })).then(() => showToast(part ? "Your clip is saved." : "Your video is saved."), () => showToast("The video was not saved.")); };
    r.onerror = () => { if (P && P.saving === mine) { pause(); finishSave(false); showToast("The video could not be saved."); } };
    P.saving = mine; el("mo-saving").hidden = false; r.start(1000); play(); buttons();
  }
  function untap() { if (A.tap) { try { A.out.disconnect(A.tap); } catch (e) { /* already off */ } A.tap = null; } }
  function finishSave(good) { const s = P.saving; if (!s) return; s.keep = good; P.saving = null; if (s.r.state !== "inactive") s.r.stop(); const n = el("mo-saving"); if (n) n.hidden = true; }

  // A hidden tab stops drawing, so the film waits too
  document.addEventListener("visibilitychange", () => {
    if (!P) return; const s = P.saving;
    if (document.hidden && P.playing) { P.away = true; if (s && s.r.state === "recording") s.r.pause(); pause(); }
    else if (!document.hidden && P.away) { P.away = false; if (s) { if (s.r.state === "paused") s.r.resume(); play(); } }
  });

  function size() { const tall = isTall(); P.W = tall ? 720 : 1280; P.H = tall ? 1280 : 720; P.c.width = P.W; P.c.height = P.H; P.c.parentNode.classList.toggle("mo-is-tall", tall); P.art.clear(); P.dots = null; P.line.segs.forEach(s => { delete s.places; s.cues.forEach(q => { delete q.fit; }); }); }

  return {
    timeline, canSave, playing: () => !!P && P.playing, _state: () => P, _draw: () => draw(),
    html(p) {
      const l = timeline(p), tog = (id, name, call) => `<button class="cs-pill" id="${id}" onclick="ComicMotion.${call}">${name}</button>`;
      return `<section class="mo no-print" aria-label="Motion comic"><div class="mo-stage" id="mo-stage"><canvas id="mo-canvas" role="img" aria-label="${esc(p.title)}, playing as a motion comic. All the words are on the Comic Script tab." onclick="ComicMotion.toggle()"></canvas><button class="mo-big" id="mo-big" onclick="ComicMotion.toggle()" aria-label="Play"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4v16l13-8z"/></svg></button></div>
        <div class="mo-ctl"><button class="btn btn-gold btn-sm" id="mo-play" onclick="ComicMotion.toggle()">Play</button><button class="btn btn-ghost btn-sm" onclick="ComicMotion.step(-1)" aria-label="Previous panel">Back</button><button class="btn btn-ghost btn-sm" onclick="ComicMotion.step(1)" aria-label="Next panel">Next</button>
          <input type="range" id="mo-seek" min="0" max="${l.total.toFixed(2)}" step="0.1" value="0" aria-label="Place in the motion comic" oninput="ComicMotion.seek(+this.value)"><span id="mo-time">0:00 / ${mmss(l.total)}</span></div>
        <div class="cs-bar mo-opts">${canTalk ? tog("mo-voices", "Voices", "set('voices')") : ""}${tog("mo-sound", "Music and sounds", "set('sound')")}${tog("mo-gentle", "Gentle movement", "set('gentle')")}<span class="mo-gap"></span>${tog("mo-wide", "Wide", "shape(false)")}${tog("mo-tall", "Tall, for phones", "shape(true)")}
          <button class="btn btn-ghost btn-sm" id="mo-full" onclick="ComicMotion.full()">Full screen</button>${canSave() ? `<button class="btn btn-primary btn-sm" onclick="ComicMotion.save()">Save as a video</button><button class="btn btn-ghost btn-sm" onclick="ComicMotion.save(true)">Save this scene as a clip</button>` : ""}</div>
        <div class="cs-note" id="mo-saving" role="status" hidden><b>Making your video.</b> It plays through once, so keep this page open until the end. <button class="cs-link" id="mo-stop" onclick="ComicMotion.cancel()">Stop</button></div>
        <p class="cs-hint">Change the words, the characters or the type and the motion comic changes too.${canSave() ? " A saved video has the words, music and sounds. The spoken voices belong to your device and can't be put in the file." : ""}</p></section>`;
    },
    /** Called after every screen change: starts up on the motion tab, and shuts down everywhere else. */
    mount(p) {
      stop(); const c = el("mo-canvas"); if (!c || !p) return;
      P = { p, look: E.artStyle(p.style), c, x: c.getContext("2d"), line: timeline(p), moods: p.scenes.map(s => E.sceneInfo(p, s).mood), t: 0, amb: 0, stuck: 0, done: new Set(), art: new Map(), cards: {}, playing: false, saving: null, raf: 0, shown: -1, voice: null, fonts: 0 };
      size(); if (!document.fullscreenEnabled) el("mo-full").hidden = true; buttons(); wake();
      const me = P; if (document.fonts) Promise.all([`700 30px ${BUBBLE}`, `italic 700 30px ${BUBBLE}`, `400 30px ${BIG}`].map(f => document.fonts.load(f))).then(() => { if (P === me) { P.fonts = 1; wake(); } }).catch(() => {});
    },
    toggle() { if (!P || P.saving) return; P.playing ? pause() : play(); }, seek, step, save,
    cancel() { if (P && P.saving) { P.playing = false; quiet(); hush(true); finishSave(false); seek(0); } },
    set(k) { prefs[k] = !prefs[k]; keep(); if (k === "voices" && !prefs.voices) quiet(); if (k === "sound" && P.playing) hush(!prefs.sound); buttons(); wake(); },
    shape(tall) { if (!P || P.saving) return; prefs.tall = tall; keep(); size(); buttons(); wake(); },
    full() { const s = el("mo-stage"); if (document.fullscreenElement) document.exitFullscreen(); else s.requestFullscreen().catch(() => showToast("Full screen is blocked here.")); }
  };
})();
addEventListener("keydown", e => {
  if (!ComicMotion._state() || e.target.closest && e.target.closest("button,input,select,textarea,a") || e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.key === " ") { e.preventDefault(); ComicMotion.toggle(); } else if (e.key === "ArrowRight") ComicMotion.step(1); else if (e.key === "ArrowLeft") ComicMotion.step(-1);
});
