// Light Loom Comics: the screens. The writing happens in comic-engine.js; helpers and settings are in app.js.
// Books, files and pasted scripts stay on the device. Only two things send anything, each after a grown-up
// agrees: "AI generated" sends the idea form to api/story.php, and the microphone uses the browser's own
// speech service (comic-input.js).
const ComicStudio = (function () {
  "use strict";
  const E = ComicEngine, F = ComicFaces, KEY = "ll_comics", DRAFT = "ll_draft", DRAFTED = ["src", "style", "faces", "length", "idea", "hero", "friend", "genre", "value", "paste", "pasteTitle", "fileName", "readAs"], KEEP = 60, MAX_TEXT = 200000;
  const ui = { src: "book", style: "comic", faces: "match", length: "medium", idea: "", hero: "", friend: "", genre: "", value: "", paste: "", pasteTitle: "", fileName: "", readAs: "", fileMsg: "", reading: false, micAsk: "", micMsg: "", micOk: false,
    book: "", chapter: 0, chapters: null, bookData: null, bookMsg: "", msg: "", open: null, tab: "pages", edit: false, blank: false, sure: false, ai: null, busy: false };
  const AGREED = "ll_ai_agreed", agreed = () => { try { return !!localStorage.getItem(AGREED); } catch (e) { return !!ui.agreed; } };
  if (document.querySelector("main#app") && !SETTINGS.preview) fetch("api/story.php").then(x => x.json()).then(x => { ui.ai = !!x.ready; }).catch(() => { ui.ai = false; }).then(() => { if (!ui.open && ui.src === "idea" && !ui.busy) render(); });
  try { const d = JSON.parse(localStorage.getItem(DRAFT)); DRAFTED.forEach(k => { if (d && k in d) ui[k] = d[k]; }); if (d && d.from === "paste" && d.src === "book") ui.src = "own"; } catch (e) { /* no draft */ }
  if (!E.STYLES[ui.style]) ui.style = "comic";
  if (!F.KINDS[ui.faces]) ui.faces = "match";
  const keepDraft = () => { try { localStorage.setItem(DRAFT, JSON.stringify(Object.fromEntries(DRAFTED.map(k => [k, ui[k]])))); } catch (e) { /* full or private */ } };

  const STARTERS = [
    "A shy dragon who is afraid of fire must save the village bakery.",
    "Two sisters find a secret door in the school library.",
    "A robot called Bolt wants to win the big dance contest, but his knees keep squeaking.",
    "A girl named Mina finds a magic pencil that brings drawings to life, but the drawings start to run away.",
    "A lonely lighthouse keeper named Otto befriends a whale.",
    "A ninja cat who loves pancakes must protect the last pancake shop in the city.",
    "Kai and Luna travel to the moon to rescue their lost kitten.",
    "A boy builds a time machine and goes back to meet dinosaurs.",
    "A small ghost who is scared of people wants to make one real friend.",
    "A detective duck named Quill needs to find the missing birthday cake."
  ];

  // ---------- Saving ----------
  function load() { try { const l = JSON.parse(localStorage.getItem(KEY)); return Array.isArray(l) ? l : []; } catch (e) { return []; } }
  function store(list) { try { localStorage.setItem(KEY, JSON.stringify(list)); return true; } catch (e) { return false; } }
  function current() { return ui.open; }
  function save() {
    const p = ui.open; if (!p) return;
    const list = load(), i = list.findIndex(x => x.id === p.id);
    if (i >= 0) list[i] = p; else list.unshift(p);
    if (!store(list)) showToast("This device is out of space, so changes are not being saved.");
  }

  // ---------- Free and Premium: the count is of comics made, so deleting one does not give it back ----------
  const made = () => { try { return +localStorage.getItem("ll_made") || 0; } catch (e) { return 0; } };
  const paying = () => typeof Account !== "undefined" && Account.member();
  const left = () => paying() ? Account.count("comic") : Math.max(0, SETTINGS.freeComics - made());

  // ============================================================
  // DRAWING: small hand-built SVG, no image files
  // ============================================================
  const HAIR = ["#3b2a4a", "#8b5a2b", "#e8a33d", "#d9534f", "#4d6fd1", "#2f8f83", "#c77dc9", "#2d2a4a"];
  const WEAR = ["#ff6b9d", "#2ec4b6", "#4d96ff", "#ff9f68", "#7c5cbf", "#6bcb77", "#e26d5c", "#f2b705"];
  const SKIN = ["#ffe0c7", "#f3c9a5", "#d9a27a", "#a9714b", "#7d4f35"];
  const FUR = { cat: "#f0b45c", dog: "#c99462", rabbit: "#f1ece6", bear: "#a9744f", mouse: "#c3bccb", fox: "#ee8646", lion: "#f3c04f", bird: "#ffd84f", dragon: "#6fc7a0", frog: "#8bd069", horse: "#c08f68", pig: "#f8b3c0", robot: "#b9c6d8", ghost: "#f3f1ff", alien: "#a5dd74" };

  function face(mood, big, y, act) {
    const k = "#2d2a4a"; let e = "", m = "", x = "";
    const eye = (cx, o) => big
      ? `<ellipse cx="${cx}" cy="${y}" rx="${o.rx || 5}" ry="${o.ry || 7}" fill="${k}"/><circle cx="${cx - 1.6}" cy="${y - 2.4}" r="2.1" fill="#fff"/><circle cx="${cx + 1.6}" cy="${y + 2.6}" r="1.1" fill="#fff"/>`
      : `<circle cx="${cx}" cy="${y}" r="${o.r || 3.2}" fill="${k}"/><circle cx="${cx - 1}" cy="${y - 1}" r="1" fill="#fff"/>`;
    const L = 39, R = 61, line = d => `<path d="${d}" stroke="${k}" stroke-width="2.4" fill="none" stroke-linecap="round"/>`;
    if (mood === "happy") { e = line(`M${L - 5} ${y + 1} q5 -7 10 0`) + line(`M${R - 5} ${y + 1} q5 -7 10 0`); m = `<path d="M42 ${y + 10} q8 11 16 0 z" fill="#c8455a" stroke="${k}" stroke-width="1.6"/>`; x = `<ellipse cx="32" cy="${y + 9}" rx="4" ry="2.4" fill="#ff8fa8" opacity=".6"/><ellipse cx="68" cy="${y + 9}" rx="4" ry="2.4" fill="#ff8fa8" opacity=".6"/>`; }
    else if (mood === "sad") { e = eye(L, {}) + eye(R, {}); m = line(`M44 ${y + 14} q6 -5 12 0`); x = line(`M${L - 6} ${y - 9} l9 -3`) + line(`M${R + 6} ${y - 9} l-9 -3`) + `<path d="M${R + 5} ${y + 5} q4 6 0 8 q-4 -2 0 -8z" fill="#7fc4ff"/>`; }
    else if (mood === "angry") { e = eye(L, {}) + eye(R, {}); m = line(`M43 ${y + 13} q7 -6 14 0`); x = line(`M${L - 7} ${y - 12} l11 5`) + line(`M${R + 7} ${y - 12} l-11 5`); }
    else if (mood === "surprised") { e = `<circle cx="${L}" cy="${y}" r="7" fill="#fff" stroke="${k}" stroke-width="1.8"/><circle cx="${L}" cy="${y}" r="2.6" fill="${k}"/><circle cx="${R}" cy="${y}" r="7" fill="#fff" stroke="${k}" stroke-width="1.8"/><circle cx="${R}" cy="${y}" r="2.6" fill="${k}"/>`; m = `<ellipse cx="50" cy="${y + 13}" rx="4" ry="5" fill="#c8455a" stroke="${k}" stroke-width="1.6"/>`; }
    else if (mood === "scared") { e = `<circle cx="${L}" cy="${y}" r="6.4" fill="#fff" stroke="${k}" stroke-width="1.8"/><circle cx="${L}" cy="${y}" r="1.8" fill="${k}"/><circle cx="${R}" cy="${y}" r="6.4" fill="#fff" stroke="${k}" stroke-width="1.8"/><circle cx="${R}" cy="${y}" r="1.8" fill="${k}"/>`; m = line(`M42 ${y + 13} q2.6 -4 5.2 0 q2.6 4 5.2 0 q2.6 -4 5.2 0`); x = `<path d="M74 ${y - 16} q6 9 0 12 q-6 -3 0 -12z" fill="#7fc4ff"/>`; }
    else if (mood === "determined") { e = eye(L, {}) + eye(R, {}); m = line(`M43 ${y + 11} q8 5 14 -1`); x = line(`M${L - 6} ${y - 10} l10 2`) + line(`M${R + 6} ${y - 10} l-10 2`); }
    else { e = eye(L, {}) + eye(R, {}); m = line(`M44 ${y + 10} q6 5 12 0`); }
    // the extra faces a motion comic needs
    if (act === "blink") e = line(`M${L - 6} ${y + 1} h12`) + line(`M${R - 6} ${y + 1} h12`);
    if (act === "talk") m = `<ellipse cx="50" cy="${y + 13}" rx="6.5" ry="5.5" fill="#8f2438" stroke="${k}" stroke-width="1.8"/><path d="M45.5 ${y + 15.5} q4.5 -3 9 0 q-4.5 4.5 -9 0z" fill="#ff8fa0"/>`;
    return e + m + x;
  }
  // Quieter colours for the grown-up hero look
  const HAIR_HERO = ["#241f2b", "#4a2f25", "#7c4327", "#b98a4e", "#8a8794", "#2c2a45", "#5c2b2b"], WEAR_HERO = ["#35538a", "#8b3546", "#3e6b62", "#6a5488", "#a8693a", "#46505f", "#b08a3c", "#7a3d63"];
  // One little full-length figure in a 100 x 130 box. Panels zoom in on it for close-ups.
  function figure(c, mood, style, act, look) {
    const h = E.hash(c.name || "?"), o = 'stroke="#2d2a4a" stroke-width="2" stroke-linejoin="round"';
    const k = c.kind || "person", grown = look === "hero" && F.tall(c, look, style), HR = grown ? HAIR_HERO : HAIR, WR = grown ? WEAR_HERO : WEAR;
    const hair = HR[h % HR.length], wear = WR[(h >>> 4) % WR.length];
    const human = k === "person" || k === "royal" || k === "wizard", skin = human ? SKIN[(h >>> 8) % SKIN.length] : FUR[k] || "#ddd";
    const big = style !== "kids", y = 44, own = F.KINDS[look] && look !== "classic", manes = look === "anime" || look === "chibi";
    let back = "", top = "", nose = "";
    const ear = (d, inner) => `<path d="${d}" fill="${skin}" ${o}/>` + (inner ? `<path d="${inner}" fill="#ffb3c4"/>` : "");
    if (human) {
      const v = (h >>> 11) % 5;
      if (v === 0 || v === 3) back = `<path d="M22 40 Q18 84 30 88 L70 88 Q82 84 78 40 Z" fill="${hair}" ${o}/>`;
      if (v === 1) back = `<circle cx="18" cy="36" r="11" fill="${hair}" ${o}/><circle cx="82" cy="36" r="11" fill="${hair}" ${o}/>`;
      top = v === 2 ? `<path d="M21 42 L16 26 L28 28 L28 10 L42 20 L52 4 L60 19 L76 10 L74 28 L85 28 L79 42 Q70 26 62 34 Q54 24 46 34 Q36 26 21 42Z" fill="${hair}" ${o}/>`
        : v === 4 ? `<path d="M21 40 Q20 10 50 10 Q80 10 79 40 Q66 34 60 24 Q46 36 21 40Z" fill="${hair}" ${o}/>`
        : `<path d="M20 46 Q16 8 50 9 Q84 8 80 46 Q74 30 66 30 L62 36 L54 28 L46 36 L38 28 L32 34 Q25 32 20 46Z" fill="${hair}" ${o}/>`;
      if (manes) { const m = F.hair(v, hair); back = m.back; top = m.front; }
      if (own) back += F.ears(look, skin);
      if (grown) top += `<path d="M30 20 Q44 11 60 14 L57 18 Q44 16 33 24Z" fill="#fff" opacity=".2"/><path d="M66 13 Q82 20 80 44 Q76 32 68 29Z" fill="#14122c" opacity=".25"/>`;
      if (k === "royal") top += `<path d="M32 14 L34 -2 L43 8 L50 -5 L57 8 L66 -2 L68 14 Z" fill="#ffd166" ${o}/>`;
      if (k === "wizard") top += `<path d="M18 22 Q50 12 82 22 L66 14 Q60 -4 68 -14 Q46 -10 36 14 Z" fill="#5d3fa0" ${o}/><circle cx="52" cy="4" r="3" fill="#ffd166"/>`;
    }
    else if (k === "cat" || k === "fox") { back = ear("M22 34 L22 4 L46 18 Z", "M27 26 L27 13 L38 20 Z") + ear("M78 34 L78 4 L54 18 Z", "M73 26 L73 13 L62 20 Z"); nose = `<path d="M47 51 h6 l-3 3z" fill="#e2607a"/><path d="M18 50 l12 2 M18 57 l12 -1 M82 50 l-12 2 M82 57 l-12 -1" stroke="#2d2a4a" stroke-width="1.4"/>`; }
    else if (k === "dog") { top = `<path d="M24 22 Q6 26 12 56 Q22 58 28 36 Z" fill="#8a5d3b" ${o}/><path d="M76 22 Q94 26 88 56 Q78 58 72 36 Z" fill="#8a5d3b" ${o}/>`; nose = `<ellipse cx="50" cy="52" rx="4" ry="3" fill="#2d2a4a"/>`; }
    else if (k === "rabbit") { back = ear("M34 22 Q22 -20 36 -20 Q46 -18 44 18 Z", "M36 14 Q30 -12 36 -13 Q41 -10 40 14 Z") + ear("M66 22 Q78 -20 64 -20 Q54 -18 56 18 Z", "M64 14 Q70 -12 64 -13 Q59 -10 60 14 Z"); nose = `<path d="M47 51 h6 l-3 3z" fill="#e2607a"/>`; }
    else if (k === "bear" || k === "mouse" || k === "lion") {
      const r = k === "mouse" ? 15 : 10;
      back = (k === "lion" ? `<circle cx="50" cy="42" r="40" fill="#c9752d" ${o}/>` : "") + `<circle cx="25" cy="18" r="${r}" fill="${skin}" ${o}/><circle cx="75" cy="18" r="${r}" fill="${skin}" ${o}/><circle cx="25" cy="18" r="${r - 5}" fill="#ffb3c4"/><circle cx="75" cy="18" r="${r - 5}" fill="#ffb3c4"/>`;
      nose = `<ellipse cx="50" cy="52" rx="3.6" ry="2.8" fill="#2d2a4a"/>`; }
    else if (k === "bird") { top = `<path d="M44 12 Q42 0 50 2 Q58 -4 56 12" fill="${skin}" ${o}/>`; nose = `<path d="M43 50 L57 50 L50 59 Z" fill="#ff9f68" ${o}/>`; }
    else if (k === "dragon") { back = `<path d="M30 18 L22 -4 L42 12 Z M70 18 L78 -4 L58 12 Z" fill="#ffe08a" ${o}/><path d="M22 84 Q-4 60 6 48 Q18 56 28 74 Z M78 84 Q104 60 94 48 Q82 56 72 74 Z" fill="#3f9f78" ${o}/>`; nose = `<circle cx="46" cy="52" r="1.6" fill="#2d2a4a"/><circle cx="54" cy="52" r="1.6" fill="#2d2a4a"/>`; }
    else if (k === "frog") back = `<circle cx="32" cy="16" r="11" fill="${skin}" ${o}/><circle cx="68" cy="16" r="11" fill="${skin}" ${o}/>`;
    else if (k === "horse") { back = ear("M30 20 L26 -4 L42 12 Z") + ear("M70 20 L74 -4 L58 12 Z"); top = `<path d="M42 10 Q50 -2 60 10 Q58 24 50 30 Q44 20 42 10Z" fill="#6b4630" ${o}/>`; }
    else if (k === "pig") { back = ear("M26 26 L20 4 L42 14 Z") + ear("M74 26 L80 4 L58 14 Z"); nose = `<ellipse cx="50" cy="53" rx="6.5" ry="4" fill="#f08ba0" stroke="#2d2a4a" stroke-width="1.4"/><circle cx="48" cy="53" r="1.2" fill="#2d2a4a"/><circle cx="52" cy="53" r="1.2" fill="#2d2a4a"/>`; }
    else if (k === "robot") back = `<path d="M50 14 V-2" ${o}/><circle cx="50" cy="-5" r="5" fill="#ff6b9d" ${o}/><rect x="14" y="34" width="10" height="18" rx="3" fill="#8b9ab0" ${o}/><rect x="76" y="34" width="10" height="18" rx="3" fill="#8b9ab0" ${o}/>`;
    else if (k === "alien") back = `<path d="M38 16 Q30 2 26 -4 M62 16 Q70 2 74 -4" fill="none" ${o}/><circle cx="26" cy="-6" r="5" fill="#ff6b9d" ${o}/><circle cx="74" cy="-6" r="5" fill="#ff6b9d" ${o}/>`;
    const head = own && human ? F.head(look, c, h, skin) : k === "robot" ? `<rect x="22" y="13" width="56" height="56" rx="12" fill="${skin}" ${o}/>` : `<ellipse cx="50" cy="42" rx="30" ry="29" fill="${skin}" ${o}/>`;
    const body = k === "ghost" ? `<path d="M26 58 Q22 100 18 122 q8 -8 16 0 q8 8 16 0 q8 -8 16 0 q8 6 16 0 Q78 100 74 58 Z" fill="${skin}" ${o}/>`
      : `<path d="M41 98 V122 M59 98 V122" stroke="#2d2a4a" stroke-width="9" stroke-linecap="round"/><path d="M34 74 Q18 86 20 98 M66 74 Q82 86 80 98" stroke="${human ? wear : skin}" stroke-width="9" stroke-linecap="round" fill="none"/><path d="M34 68 Q50 62 66 68 L72 104 Q50 110 28 104 Z" fill="${wear}" ${o}/><path d="M38 70 q12 8 24 0" fill="none" stroke="#fff" stroke-width="3"/>`;
    if (own && F.tall(c, look, style)) {      // a smaller head on a full-size body; hair behind goes under the shoulders
      const up = s => `<g transform="translate(17 0) scale(.66)">${s}</g>`;
      return up(back) + F.body(h, wear, skin) + up(head + top + F.draw(look, mood, y, act, { skin, human, hair, snout: false, h }));
    }
    return back + body + head + (nose ? nose : "") + top + (own ? F.draw(look, mood, nose ? y - 5 : y, act, { skin, human, hair: human ? hair : "", snout: !!nose, h }) : face(mood, big, nose ? y - 4 : y, act));
  }

  // Backgrounds, 320 x 200. Simple flat shapes so the words on top stay readable.
  const sky = (a, b) => `<rect width="320" height="200" fill="${a}"/><rect y="90" width="320" height="110" fill="${b}"/>`;
  const tree = (x, y, s, c) => `<rect x="${x - 5 * s}" y="${y}" width="${10 * s}" height="${40 * s}" fill="#8a5d3b"/><circle cx="${x}" cy="${y - 8 * s}" r="${26 * s}" fill="${c || "#5bb36b"}"/>`;
  const cloud = (x, y) => `<g fill="#fff" opacity=".9"><ellipse cx="${x}" cy="${y}" rx="24" ry="10"/><ellipse cx="${x + 12}" cy="${y - 7}" rx="14" ry="10"/></g>`;
  const windows = (x, y, w, h, c) => { let s = `<rect x="${x}" y="${y}" width="${w}" height="${200 - y}" fill="${c}"/>`; for (let i = x + 7; i < x + w - 8; i += 15) for (let j = y + 9; j < y + h; j += 20) s += `<rect x="${i}" y="${j}" width="8" height="11" fill="#ffe9a8"/>`; return s; };
  const BG = {
    forest: () => sky("#d4f0df", "#b4e2bd") + tree(40, 110, 1.5) + tree(110, 100, 1.1, "#74c480") + tree(215, 98, 1.2, "#74c480") + tree(285, 112, 1.6) + `<rect y="165" width="320" height="35" fill="#8fd694"/>`,
    garden: () => sky("#cfeaff", "#dff5ff") + cloud(70, 40) + `<path d="M0 130 H320 M0 146 H320" stroke="#fff" stroke-width="6"/>` + Array.from({ length: 11 }, (_, i) => `<rect x="${i * 32}" y="116" width="10" height="46" rx="3" fill="#fff"/>`).join("") + `<rect y="158" width="320" height="42" fill="#8fd694"/>` + Array.from({ length: 9 }, (_, i) => `<circle cx="${18 + i * 36}" cy="${176 + (i % 2) * 10}" r="6" fill="${["#ff6b9d", "#ffd166", "#c39bff"][i % 3]}"/>`).join(""),
    home: () => `<rect width="320" height="200" fill="#ffeeda"/><rect y="160" width="320" height="40" fill="#d9a679"/><rect x="36" y="34" width="76" height="70" fill="#bfe5ff" stroke="#fff" stroke-width="7"/><path d="M74 34 V104 M36 69 H112" stroke="#fff" stroke-width="4"/><rect x="226" y="60" width="62" height="100" rx="4" fill="#b9805a"/><circle cx="236" cy="112" r="4" fill="#ffd166"/><rect x="146" y="44" width="48" height="36" fill="#fff" stroke="#c9a227" stroke-width="4"/>`,
    castle: () => `<rect width="320" height="200" fill="#d9d3ee"/>` + [40, 160, 280].map(x => `<path d="M${x - 26} 150 V70 Q${x} 34 ${x + 26} 70 V150 Z" fill="#a9d4f5" stroke="#8f86b5" stroke-width="7"/>`).join("") + `<rect y="158" width="320" height="42" fill="#a79dca"/><path d="M96 20 H116 V96 L106 86 L96 96 Z M204 20 H224 V96 L214 86 L204 96 Z" fill="#e26d5c"/>`,
    school: () => `<rect width="320" height="200" fill="#fdf3dc"/><rect x="60" y="26" width="200" height="80" fill="#3f7d64" stroke="#b9805a" stroke-width="7"/><path d="M84 52 H160 M84 70 H200 M84 88 H140" stroke="#e4f5ec" stroke-width="3" stroke-linecap="round"/><rect y="156" width="320" height="44" fill="#d9b382"/><rect x="24" y="132" width="70" height="10" fill="#b9805a"/><rect x="226" y="132" width="70" height="10" fill="#b9805a"/>`,
    space: () => `<rect width="320" height="200" fill="#1c1f4a"/>` + Array.from({ length: 34 }, (_, i) => `<circle cx="${(i * 73) % 320}" cy="${(i * 47) % 190}" r="${1 + i % 3 * .6}" fill="#fff"/>`).join("") + `<circle cx="252" cy="52" r="30" fill="#ff9f68"/><ellipse cx="252" cy="52" rx="48" ry="9" fill="none" stroke="#ffd166" stroke-width="5"/><path d="M0 176 Q160 148 320 176 V200 H0 Z" fill="#7b78b8"/>`,
    cave: () => `<rect width="320" height="200" fill="#5d5577"/><path d="M0 0 H320 V46 L292 80 L268 40 L236 92 L206 38 L170 72 L134 36 L98 88 L66 40 L30 76 L0 44 Z" fill="#453e5e"/><ellipse cx="160" cy="130" rx="92" ry="46" fill="#7d74a0"/><path d="M0 172 Q80 154 160 172 T320 170 V200 H0 Z" fill="#453e5e"/>`,
    sea: () => sky("#cdeeff", "#5cc0e8") + cloud(60, 36) + cloud(240, 48) + `<circle cx="160" cy="44" r="18" fill="#ffe08a"/><path d="M0 112 q20 -8 40 0 t40 0 t40 0 t40 0 t40 0 t40 0 t40 0 t40 0" stroke="#fff" stroke-width="4" fill="none"/><path d="M0 176 Q160 150 320 176 V200 H0 Z" fill="#f5deA6"/>`,
    snow: () => sky("#dcebff", "#eef6ff") + `<path d="M0 160 L80 50 L150 140 L220 36 L320 160 Z" fill="#9db7dc"/><path d="M80 50 L58 80 L74 74 L84 86 L104 81 Z M220 36 L190 76 L212 68 L226 82 L250 72 Z" fill="#fff"/><rect y="158" width="320" height="42" fill="#fff"/>` + Array.from({ length: 16 }, (_, i) => `<circle cx="${(i * 61) % 320}" cy="${(i * 37) % 150}" r="3" fill="#fff"/>`).join(""),
    river: () => sky("#d5f0ff", "#c9eccb") + tree(36, 92, .9) + tree(280, 90, 1) + `<path d="M140 96 Q110 130 170 150 Q240 176 190 200 H70 Q110 170 90 146 Q80 116 128 96 Z" fill="#62bfe6"/>`,
    shop: () => `<rect width="320" height="200" fill="#fff0e6"/>` + Array.from({ length: 10 }, (_, i) => `<path d="M${i * 32} 0 h32 v26 a16 12 0 0 1 -32 0 z" fill="${i % 2 ? "#fff" : "#ff8fa8"}"/>`).join("") + `<path d="M30 74 H290 M30 112 H290" stroke="#b9805a" stroke-width="6"/>` + Array.from({ length: 9 }, (_, i) => `<rect x="${40 + i * 28}" y="${i % 2 ? 52 : 56}" width="16" height="${i % 2 ? 20 : 16}" rx="4" fill="${WEAR[i % 8]}"/><rect x="${40 + i * 28}" y="92" width="16" height="18" rx="4" fill="${WEAR[(i + 3) % 8]}"/>`).join("") + `<rect y="152" width="320" height="48" fill="#c98f63"/>`,
    city: () => sky("#d8e8ff", "#e7f0ff") + windows(8, 60, 56, 100, "#8fa5d6") + windows(74, 30, 62, 130, "#a78fc9") + windows(150, 76, 58, 90, "#e59a86") + windows(218, 44, 50, 120, "#7fb8c9") + windows(276, 82, 44, 80, "#a78fc9") + `<rect y="164" width="320" height="36" fill="#77788f"/><path d="M0 182 H320" stroke="#ffe9a8" stroke-width="4" stroke-dasharray="22 16"/>`,
    field: () => sky("#d3ecff", "#d3ecff") + cloud(80, 44) + cloud(236, 34) + `<path d="M0 134 Q90 94 180 130 Q250 154 320 116 V200 H0 Z" fill="#a8dd9c"/><path d="M0 168 Q120 140 320 170 V200 H0 Z" fill="#86c97e"/>`
  };
  const ACTION = Array.from({ length: 40 }, (_, i) => { const a = i / 40 * Math.PI * 2, b = a + .035, r = 78 + (i * 37) % 34; return `<path d="M${160 + Math.cos(a) * r} ${100 + Math.sin(a) * r * .72} L${160 + Math.cos(a - .02) * 330} ${100 + Math.sin(a - .02) * 330} L${160 + Math.cos(b) * 330} ${100 + Math.sin(b) * 330} Z"/>`; }).join("");
  function background(scene, pn, bare, st) {
    const f = BG[scene.place] || BG.field, night = scene.time === "NIGHT" && scene.place !== "space", eve = scene.time === "EVENING";
    const plain = pn.shot === "close" && pn.mood !== "calm";
    const tint = { scared: "#8fa6d6", sad: "#b9c5dc", angry: "#ff9d8a", surprised: "#ffe9a0", happy: "#ffe08a", determined: "#ffc07a" }[pn.mood];
    return `<svg class="cs-bg" viewBox="0 0 320 200" preserveAspectRatio="xMidYMax slice" aria-hidden="true">${LIGHT}${plain ? `<rect width="320" height="200" fill="${tint}"/>` : f()}
      ${!plain && night ? '<rect width="320" height="200" fill="url(#cs-moon)"/>' + (["home", "school", "shop", "castle", "cave"].includes(scene.place) ? "" : '<circle cx="276" cy="32" r="24" fill="#fff4c4" opacity=".14"/><circle cx="276" cy="32" r="12" fill="#fff4c4"/>') : ""}${!plain && eve ? '<rect width="320" height="200" fill="url(#cs-dusk)"/>' : ""}
      ${st === "kids" ? "" : `${plain || night ? "" : '<rect width="320" height="200" fill="url(#cs-lit)"/>'}${!plain && (night || eve) ? "" : '<rect width="320" height="200" fill="url(#cs-dim)"/>'}`}
      ${!bare && (plain || pn.shot === "full") ? `<g fill="${plain ? "#fff" : "#2d2a4a"}" opacity="${plain ? .55 : .3}">${ACTION}</g>` : ""}</svg>`;
  }
  // One light over every scene, so flat shapes sit in the same evening air: bright from the upper left, dark at the feet
  const LIGHT = `<defs><radialGradient id="cs-lit" cx=".28" cy="0" r="1.05"><stop offset="0" stop-color="#fff" stop-opacity=".5"/><stop offset=".45" stop-color="#fff" stop-opacity="0"/></radialGradient><linearGradient id="cs-dim" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#231a4d" stop-opacity=".12"/><stop offset=".55" stop-color="#231a4d" stop-opacity=".16"/><stop offset="1" stop-color="#150f36" stop-opacity=".5"/></linearGradient><linearGradient id="cs-moon" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0d1238" stop-opacity=".82"/><stop offset=".7" stop-color="#26348a" stop-opacity=".42"/><stop offset="1" stop-color="#0d1030" stop-opacity=".7"/></linearGradient><linearGradient id="cs-dusk" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#4b2a6e" stop-opacity=".5"/><stop offset=".55" stop-color="#ff7a48" stop-opacity=".36"/><stop offset="1" stop-color="#2a1440" stop-opacity=".45"/></linearGradient></defs>`;
  const CROP_TALL = { wide: "0 -14 100 144", full: "0 -14 100 144", medium: "12 -12 76 98", two: "12 -12 76 98", over: "12 -12 76 98", low: "12 -12 76 98", close: "20 -8 60 70" };
  const crop = (shot, c, look, st) => (F.tall(c, look, st) ? CROP_TALL : CROP)[shot];
  const CROP = { wide: "0 -22 100 148", full: "0 -22 100 148", medium: "4 -22 92 118", two: "4 -22 92 118", over: "4 -22 92 118", low: "4 -22 92 118", close: "10 -20 80 96" };

  // ============================================================
  // SCREENS
  // ============================================================
  const OPENING = "Opening the book...", plain = t => t.replace(/^[^A-Za-z]+/, "");
  const LAYOUT_COMIC = { 1: [12], 2: [12, 12], 3: [7, 5, 12], 4: [7, 5, 5, 7], 5: [7, 5, 12, 5, 7], 6: [7, 5, 5, 7, 7, 5] };
  const opt = (v, l, cur) => `<option value="${esc(v)}" ${String(cur) === String(v) ? "selected" : ""}>${esc(l)}</option>`;
  function view() { return `<div class="view cs">${ui.open ? projectHtml(ui.open) : formHtml()}</div>`; }

  // A tiny panel drawn in each style, so the choice shows itself.
  function sample(k) {
    const c = { name: k === "motion" ? "Idris" : "Ada", kind: "person", look: "" }, d = { name: "Ember", kind: "dragon", look: "" };
    const mood = { motion: "happy", comic: "determined", anime: "surprised", manga: "angry", webtoon: "sad", kids: "happy" }[k], place = { motion: "castle", comic: "city", anime: "space", manga: "school", webtoon: "forest", kids: "field" }[k];
    const pn = { shot: k === "comic" || k === "manga" ? "full" : "medium", mood: "calm" };
    return `<span class="sample cs-${E.artStyle(k)} ${k === "motion" ? "sample-motion" : ""}" aria-hidden="true"><span class="cs-art">${background({ place, time: SHOW[k][1] }, pn, false, k)}</span><svg viewBox="${crop("medium", k === "kids" ? d : c, F.START[k], k)}">${figure(k === "kids" ? d : c, mood, k, "", F.START[k])}</svg>${k === "motion" ? `<i class="sample-play"><svg viewBox="0 0 24 24"><path d="M8 5v14l11-7z"/></svg></i>` : ""}</span>`;
  }
  const SHOW = { comic: ["city", "NIGHT", "determined"], anime: ["space", "DAY", "surprised"], manga: ["school", "DAY", "angry"], webtoon: ["forest", "EVENING", "calm"], motion: ["castle", "EVENING", "determined"], kids: ["field", "DAY", "happy"] };
  const SAY = { comic: ["Midnight, on the roof of the old exchange.", "It's moving again.", "Then so are we."], anime: ["Cut 1. The signal comes back.", "Did you hear that?", "It knows our names..."], manga: ["The day before the final.", "You had one job!", "And I did it."], webtoon: ["The last evening of summer.", "You came back.", "I said I would."], motion: ["The great hall, at dusk.", "They're at the gate.", "Then we open it."], kids: ["One sunny morning...", "Look what I found!", "Is it a map?"] };
  function showcase(k, faces) {
    const kid = k === "kids", [place, time, mood] = SHOW[k], pn = { shot: "two", mood }, art = E.artStyle(k), say = SAY[k];
    const cast = kid ? [{ name: "Ember", kind: "dragon" }, { name: "Pip", kind: "cat" }] : [{ name: "Ada", kind: "person" }, { name: "Idris", kind: "person" }];
    const figs = cast.map(c => { const look = F.of({ style: k, faces: faces || "match" }, c); return `<div class="cs-fig"><svg viewBox="${crop("two", c, look, k)}">${figure(c, mood, k, "", look)}</svg></div>`; });
    return `<div class="show cs-${art}" aria-hidden="true"><div class="cs-panel cs-sh-two"><div class="cs-art">${background({ place, time }, pn, false, k)}</div><div class="cs-words"><p class="cs-cap">${say[0]}</p><p class="cs-bub cs-b-says">${say[1]}</p><p class="cs-bub cs-b-says cs-b2">${say[2]}</p></div><div class="cs-figs">${figs.join("")}</div></div>${k === "motion" ? `<i class="sample-play"><svg viewBox="0 0 24 24"><path d="M8 5v14l11-7z"/></svg></i>` : ""}</div>`;
  }
  // What kind of faces: the same person drawn each way
  function facesHtml() {
    const cur = ui.faces === "match" ? F.START[ui.style] : ui.faces, who = { name: "Ada", kind: "person" };
    return `<section><h2>Faces</h2><div class="cs-faces">${Object.keys(F.KINDS).map(k => `<button class="cs-face ${cur === k ? "on" : ""}" aria-pressed="${cur === k}" onclick="ComicStudio.pick('faces','${k}')"><svg viewBox="${F.tall(who, k, "comic") ? "20 -8 60 66" : "8 -12 84 92"}" aria-hidden="true">${figure(who, "calm", "comic", "", k)}</svg><b>${F.KINDS[k].label}</b><span>${F.KINDS[k].blurb}</span></button>`).join("")}</div>
    <p class="cs-hint">You can change this later, for the whole comic or for one character.</p></section>`;
  }
  function formHtml() {
    const l = left(), list = load(), ai = ui.src === "idea", own = ui.src === "own";
    const tile = (k, name, text) => `<button class="src src-${k} ${ui.src === k ? "on" : ""}" aria-pressed="${ui.src === k}" onclick="ComicStudio.src('${k}')"><b>${name}</b><span>${text}</span></button>`;
    const what = { comic: "comic", anime: "anime", manga: "manga", webtoon: "webtoon", motion: "motion comic", kids: "kids' comic" }[ui.style], face = F.KINDS[ui.faces === "match" ? F.START[ui.style] : ui.faces].label;
    return `<div class="studio"><div class="ctl"><h1>New comic</h1>
    <p class="lede">${paying() ? (l ? `You have <b>${l} ${l === 1 ? "comic" : "comics"}</b> left.` : `You have used all your comics for this month.`) + ` <a href="#account">See your account</a>` : l ? `You have <b>${l} free ${l === 1 ? "comic" : "comics"}</b> left on this device.` : `You have used your ${SETTINGS.freeComics} free comics. <a href="#plans">See Premium</a>`}</p>
    <section><h2>Story</h2><div class="srcs">
      ${tile("book", "Book", "Pick one of " + PD_BOOKS.length + " classics.")}
      ${tile("idea", "AI generated", "Type or say one sentence and get a whole new story.")}
      ${tile("own", "My own", "Upload, paste or speak a script or story.")}</div></section>
    <section><h2>Type</h2><div class="cs-styles">${Object.keys(E.STYLES).map(k => { const s = E.STYLES[k]; return `<button class="cs-style ${ui.style === k ? "on" : ""}" aria-pressed="${ui.style === k}" onclick="ComicStudio.pick('style','${k}')">${sample(k)}<b>${s.label}</b><span>${s.blurb}</span></button>`; }).join("")}</div></section>
    ${facesHtml()}
    <section><h2>${ai ? "Your idea" : own ? "Your script or story" : "Your book"}</h2>${ai ? ideaForm() : own ? ownForm() : bookForm()}</section>
    <section><h2>Length</h2><div class="tabs">${Object.keys(E.LENGTHS).map(k => `<button class="${ui.length === k ? "active" : ""}" aria-pressed="${ui.length === k}" onclick="ComicStudio.pick('length','${k}')">${E.LENGTHS[k].label}, ${E.LENGTHS[k].scenes} scenes</button>`).join("")}</div>${own ? `<p class="cs-hint">This is for stories. A script keeps all its own scenes.</p>` : ""}</section>
    </div><aside class="pv"><div class="pv-in"><h2>Preview</h2>${showcase(ui.style, ui.faces)}
    <p class="pv-sum"><b>${E.STYLES[ui.style].label}</b> with ${face} faces, ${own && ui.readAs === "script" ? "your own scenes" : E.LENGTHS[ui.length].scenes + " scenes"}</p>
    <div id="cs-msg" role="status">${ui.msg ? `<p class="error-msg">${esc(ui.msg)}</p>` : ""}</div>
    <button class="btn btn-primary cs-go" ${ui.busy ? "disabled" : ""} onclick="ComicStudio.make()">${ui.busy ? "Writing your story..." : `Make my ${what}`}</button>
    ${ai && ui.ai ? `<button class="btn btn-ghost cs-alt" ${ui.busy ? "disabled" : ""} onclick="ComicStudio.make(true)">Use the built-in story builder instead (no AI, nothing is sent)</button>` : ""}
    <p class="cs-hint">${ai && ui.ai ? "AI stories usually take under a minute. The finished comic is saved only on this device." : own ? "Your file and your words are read on this device and are not uploaded. Only the microphone uses an outside service, run by your browser." : "Everything is made on this device. What you type is not sent anywhere."} <a href="privacy.html">Privacy</a></p></div></aside></div>
    ${list.length ? `<section class="mine"><h2>My comics</h2><div class="grid">${list.map((p, i) => `<div class="cs-saved"><h3>${esc(p.title)}</h3><p>${E.STYLES[p.style].label}, ${p.scenes.length} ${p.scenes.length === 1 ? "scene" : "scenes"}, ${esc(p.made || "")}</p><button class="btn btn-ghost" onclick="ComicStudio.reopen(${i})">Open</button></div>`).join("")}</div></section>` : ""}`;
  }
  // ---------- Microphone ----------
  const MICOK = "ll_mic_agreed", micOk = () => { try { return !!localStorage.getItem(MICOK); } catch (e) { return !!ui.micOk; } };
  const MICICON = `<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M12 15a3.5 3.5 0 0 0 3.5-3.5v-6a3.5 3.5 0 0 0-7 0v6A3.5 3.5 0 0 0 12 15zm6.5-3.5a6.5 6.5 0 0 1-13 0M12 18v4" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg>`;
  const micBtn = f => ComicInput.canListen ? `<button class="btn btn-ghost cs-mic" id="cs-mic" aria-pressed="false" onclick="ComicStudio.mic('${f}')">${MICICON}<span>Speak</span></button>` : "";
  const micBox = f => ComicInput.canListen ? `${ui.micAsk === f ? `<div class="cs-note cs-micask"><p><b>Before you use the microphone.</b> Your browser turns your voice into words. To do that, it may send the sound to the company that runs its speech service, such as Google, Apple or Microsoft. Light Loom never receives the sound. Please don't say full names, addresses, schools or phone numbers.</p>
      <button class="btn btn-primary" onclick="ComicStudio.micYes('${f}')">I am 18 or over, turn it on</button> <button class="btn btn-ghost" onclick="ComicStudio.micNo()">Not now</button><p>Under 18? Ask your parent or guardian to do this part.</p></div>` : ""}<p class="cs-heard" id="cs-heard" aria-live="polite">${esc(ui.micMsg || "")}</p>` : `<p class="cs-hint">Want to speak instead? This browser can't listen. Try Chrome, Edge or Safari, or the microphone key on your phone's keyboard.</p>`;

  function ideaForm() {
    return `${ui.ai ? `<div class="cs-note"><p><b>An AI writes this story, not a person.</b> Your idea and the choices below are sent to Anthropic, the company that makes the AI. Please leave out full names, addresses, schools and phone numbers. AI can make mistakes, so read the story before you share it.</p>
      <label class="cs-agree"><input type="checkbox" id="cs-ok" ${agreed() ? "checked" : ""} onchange="ComicStudio.agree(this.checked)"> <span>I am 18 or over, and I agree to send this idea. (Under 18? Ask your parent or guardian to do this part.)</span></label></div>`
      : ui.ai === false || SETTINGS.preview ? `<p class="cs-note"><b>The AI writer is off right now.</b> A built-in story builder on this device will turn your idea into a story instead.</p>` : ""}
    <div class="maker-form">
      <div class="field full"><label for="cs-idea">Your idea, in a sentence or two</label>
        <textarea id="cs-idea" rows="3" maxlength="600" placeholder="A shy dragon who is afraid of fire must save the village bakery." oninput="ComicStudio.type('idea',this.value)">${esc(ui.idea)}</textarea>
        <div class="cs-row">${micBtn("idea")}<button class="btn btn-ghost" onclick="ComicStudio.starter()">Give me an idea</button></div>${micBox("idea")}</div>
      <div class="field"><label for="cs-hero">Hero's name (optional)</label><input id="cs-hero" maxlength="20" value="${esc(ui.hero)}" oninput="ComicStudio.type('hero',this.value)"></div>
      <div class="field"><label for="cs-friend">Friend's name (optional)</label><input id="cs-friend" maxlength="20" value="${esc(ui.friend)}" oninput="ComicStudio.type('friend',this.value)"></div>
      <div class="field"><label for="cs-genre">Kind of story</label><select id="cs-genre" onchange="ComicStudio.type('genre',this.value)">${opt("", "Work it out from my idea", ui.genre)}${Object.keys(E.GENRES).map(k => opt(k, plain(E.GENRES[k].label), ui.genre)).join("")}</select></div>
      <div class="field"><label for="cs-value">What it is about, deep down</label><select id="cs-value" onchange="ComicStudio.type('value',this.value)">${opt("", "Surprise me", ui.value)}${Object.keys(E.VALUES).map(k => opt(k, k[0].toUpperCase() + k.slice(1), ui.value)).join("")}</select></div>
    </div>`;
  }
  function bookForm() {
    return `<div class="maker-form">
      <div class="field"><label for="cs-book">Book</label><select id="cs-book" onchange="ComicStudio.book(this.value)">${opt("", "Pick a book", ui.book)}${PD_BOOKS.map(b => opt("b:" + b.slug, b.t + " (" + b.a + ")", ui.book)).join("")}</select></div>
      <div class="field"><label for="cs-ch">Chapter</label><select id="cs-ch" ${ui.chapters ? "" : "disabled"} onchange="ComicStudio.type('chapter',+this.value)">${ui.chapters ? ui.chapters.map((c, i) => opt(i, (i + 1) + ". " + c, ui.chapter)).join("") : opt("", ui.bookMsg || "Pick a book first", "")}</select></div>
      ${ui.bookMsg && ui.bookMsg !== OPENING ? `<p class="error-msg full">${esc(ui.bookMsg)}</p>` : ""}
      <p class="cs-hint full">The comic keeps the author's own words. These classics are in the US public domain.</p></div>`;
  }
  function ownForm() {
    return `<div class="maker-form">
      <div class="field full cs-drop" ondragover="event.preventDefault();this.classList.add('over')" ondragleave="this.classList.remove('over')" ondrop="ComicStudio.drop(event,this)">
        <label class="btn btn-primary cs-file">${ui.reading ? "Opening your file..." : "Upload a file"}<input type="file" accept="${ComicInput.TYPES}" ${ui.reading ? "disabled" : ""} onchange="ComicStudio.file(this.files[0])"></label>
        <p class="cs-hint">Word (.docx), PDF, Final Draft, Fountain or plain text.</p>
        ${ui.fileMsg ? `<p class="cs-got" role="status">${esc(ui.fileMsg)}</p>` : ""}</div>
      <div class="field full"><label for="cs-ptitle">Title (optional)</label><input id="cs-ptitle" maxlength="80" value="${esc(ui.pasteTitle)}" oninput="ComicStudio.type('pasteTitle',this.value)"></div>
      <div class="field full"><label for="cs-paste">Your script or story</label>
        <textarea id="cs-paste" rows="11" placeholder="Upload a file, or paste, type or speak here.&#10;&#10;SCENE 1: The bakery&#10;Mia opens the door.&#10;MIA: Hello? Is anyone here?" oninput="ComicStudio.type('paste',this.value)">${esc(ui.paste)}</textarea>
        <div class="cs-row">${micBtn("paste")}${ui.paste ? `<button class="btn btn-ghost" onclick="ComicStudio.clearOwn()">Clear</button>` : ""}</div>${micBox("paste")}
        ${ComicInput.canListen ? `<p class="cs-hint">When you speak, a pause ends the sentence. You can also say "new line", "question mark", "open quote" and "close quote".</p>` : ""}</div>
      <div class="field full"><label for="cs-readas">Read it as</label><select id="cs-readas" onchange="ComicStudio.pick('readAs',this.value)">${opt("", "Work it out for me", ui.readAs)}${opt("script", "A script: keep every line", ui.readAs)}${opt("story", "A story: pick the best moments", ui.readAs)}</select>
        <p class="cs-hint">Use your own writing, or something you have permission to adapt.</p></div>
    </div>`;
  }

  // ---------- One finished project ----------
  const TABS = [["pages", "Comic Pages"], ["motion", "Motion Comic"], ["comic", "Comic Script"], ["scene", "Scene & Script"], ["cast", "Characters"]];
  function projectHtml(p) {
    const st = E.STYLES[p.style], unsure = p.scenes.reduce((n, s) => n + s.beats.filter(b => b.t === "line" && b.unsure).length, 0);
    const watching = ui.tab === "motion", canEdit = ui.tab !== "pages" && !watching;
    return `<div class="no-print"><button class="btn btn-ghost btn-sm" onclick="ComicStudio.close()">← Make another</button>
      ${ui.edit ? `<div class="field cs-title"><label for="cs-t">Title</label><input id="cs-t" maxlength="80" value="${esc(p.title)}" oninput="ComicStudio.setTitle(this.value)"></div>` : `<h1 style="margin-top:14px">${esc(p.title)}</h1>`}
      <p class="subtitle">${p.credit ? esc(p.credit) + ". " : ""}${p.from === "ai" ? "Story written by AI from your idea. " : ""}${p.scenes.length} ${p.scenes.length === 1 ? "scene" : "scenes"}, saved on this device.</p>${p.note ? `<p class="cs-note no-print">${esc(p.note)}</p>` : ""}${p.from === "ai" ? `<p class="cs-report no-print">Is something in this story wrong or not suitable? Tell us at <a href="mailto:info@lightloom.studio?subject=A%20problem%20with%20an%20AI%20story">info@lightloom.studio</a>.</p>` : ""}
      <div class="tabs cs-tabs">${TABS.map(([k, l]) => `<button class="${ui.tab === k ? "active" : ""}" aria-pressed="${ui.tab === k}" onclick="ComicStudio.tab('${k}')">${esc(l)}</button>`).join("")}</div>
      <div class="cs-bar cs-tools"><label class="cs-sel">Type <select id="cs-type" onchange="ComicStudio.restyle(this.value)">${Object.keys(E.STYLES).map(k => opt(k, E.STYLES[k].label, p.style)).join("")}</select></label>
        <label class="cs-sel">Faces <select id="cs-faces" onchange="ComicStudio.reface(this.value)">${Object.keys(F.KINDS).map(k => opt(k, F.KINDS[k].label, F.of(p, {}))).join("")}</select></label>
        ${canEdit ? `<button class="btn btn-gold btn-sm" onclick="ComicStudio.edit()">${ui.edit ? "Done editing" : "Edit"}</button>` : `<button class="btn btn-gold btn-sm" onclick="ComicStudio.editWords()">Edit the words</button>
          ${watching ? "" : `<button class="btn btn-gold btn-sm" onclick="ComicStudio.tab('motion')">Watch it move</button>
          <button class="btn btn-ghost btn-sm" onclick="ComicStudio.blank()">${ui.blank ? "Show the pictures" : "Empty panels to draw in"}</button>`}`}
        ${SETTINGS.preview || watching ? "" : `<button class="btn btn-primary btn-sm" onclick="window.print()">Print or save as PDF</button>`}
        ${canEdit ? `${SETTINGS.preview ? "" : `<button class="btn btn-ghost btn-sm" onclick="ComicStudio.download()">Download script</button>`}
          <button class="btn btn-ghost btn-sm" onclick="ComicStudio.copy()">Copy</button>` : ""}
        ${p.from === "idea" ? `<button class="btn btn-ghost btn-sm" onclick="ComicStudio.reroll()">New version</button>` : ""}
        <button class="btn btn-ghost btn-sm cs-del" onclick="ComicStudio.remove()">${ui.sure ? "Tap again to delete for good" : "Delete"}</button>
      </div>
      ${unsure ? `<div class="cs-note"><i class=q>?</i> <b>${unsure} ${unsure === 1 ? "line has" : "lines have"} a guessed speaker.</b> The book doesn't say clearly who is talking. ${ui.edit && canEdit ? `Look for the <i class=q>?</i> and choose the right name.` : `<button class="cs-link" onclick="ComicStudio.editWords()">Check them now</button>`}</div>` : ""}
    </div>
    <div class="print-only print-header"><span class="brand">Light Loom Comics</span><span>${esc(p.title)}</span></div>
    ${{ pages: pagesHtml, motion: ComicMotion.html, comic: comicHtml, scene: sceneHtml, cast: castHtml }[ui.tab](p)}`;
  }

  // Editing works on beats, so the same row of controls serves both scripts.
  const HOW = [["says", "says"], ["shouts", "shouts"], ["whispers", "whispers"], ["thinks", "thinks"]];
  function beatEdit(p, b) {
    const lab = { action: "Action", caption: "Caption", sfx: "Sound", line: "Speech" }[b.t], text = b.t === "sfx" ? E.sfxText(b, p.style) : b.text;
    return `<div class="cs-edit cs-e-${b.t} ${b.unsure ? "cs-unsure" : ""}">
      <div class="cs-erow"><span>${b.unsure ? "<i class=q>?</i> " : ""}${lab}</span>
      ${b.t === "line" ? `<select aria-label="Who says this?" onchange="ComicStudio.set(${b.id},'who',this.value)">${opt("", "Who says this?", b.who)}${p.cast.map(c => opt(c.name, c.name, b.who)).join("")}</select>
        <select aria-label="How do they say it?" onchange="ComicStudio.set(${b.id},'how',this.value)">${HOW.map(h => opt(h[0], h[1], b.how)).join("")}</select>` : ""}
      ${b.unsure ? `<button class="cs-link" onclick="ComicStudio.sure(${b.id})">That's right </button>` : ""}
      <button class="cs-x" aria-label="Delete this ${b.t === "line" ? "speech" : b.t}" onclick="ComicStudio.cut(${b.id})">✕</button></div>
      <textarea rows="${Math.max(1, Math.ceil(text.length / 70))}" aria-label="${lab} words" oninput="ComicStudio.set(${b.id},'text',this.value)">${esc(text)}</textarea></div>`;
  }
  const adders = id => `<div class="cs-add">${[["line", "+ Speech"], ["action", "+ Action"], ["caption", "+ Caption"], ["sfx", "+ Sound"]].map(a => `<button class="cs-pill" onclick="ComicStudio.add(${id},'${a[0]}')">${a[1]}</button>`).join("")}</div>`;
  function sceneEdit(s, i) {
    return `<div class="cs-erow cs-sedit"><label>Place <input maxlength="60" value="${esc(s.label)}" oninput="ComicStudio.setScene(${i},'label',this.value)"></label>
      <label>Background <select onchange="ComicStudio.setScene(${i},'place',this.value)">${Object.keys(BG).map(k => opt(k, k, s.place)).join("")}</select></label>
      <label>Time <select onchange="ComicStudio.setScene(${i},'time',this.value)">${["MORNING", "DAY", "AFTERNOON", "EVENING", "NIGHT"].map(t => opt(t, t.toLowerCase(), s.time)).join("")}</select></label></div>`;
  }

  function sceneHtml(p) {
    const st = p.style, pages = E.buildPages(p, st), say = E.sceneText(p, st);
    const beat = b => ui.edit ? beatEdit(p, b)
      : b.t === "line" ? `<div class="cs-dlg"><b>${esc(b.who || "?")}</b>${E.say(b) ? `<i>${esc(E.say(b))}</i>` : ""}<p>${esc(b.text)}</p></div>`
      : b.t === "sfx" ? `<p class="cs-sfxline">${E.jp(st) ? "SFX:" : "Sound:"} ${esc(E.sfxText(b, st))}</p>`
      : b.t === "caption" ? `<div class="cs-dlg"><b>${st === "kids" ? "Storyteller" : "Narrator (V.O.)"}</b><p>${esc(b.text)}</p></div>` : `<p class="cs-act">${esc(b.text)}</p>`;
    return `<div class="card cs-script">
      <div class="no-print" style="margin-bottom:12px" id="cs-saywrap"><span id="cs-say" data-say="${esc(p.scenes.map((s, i) => "Scene " + (i + 1) + ". " + s.beats.filter(b => b.t !== "sfx").map(b => (b.t === "line" ? (b.who || "Someone") + ": " : "") + b.text).join(" ")).join(" "))}" hidden></span>${listenBtn("cs-say", "Read it to me")}</div>
      <h2>${esc(p.title)}</h2><p class="cs-log">${esc(p.logline)}</p>
      <p class="cs-hint">${st === "kids" ? "Act it out! One person is the storyteller, and everybody else picks a character." : st === "anime" ? E.STYLES.anime.tip : "This is the story as a script, before it is split into panels."}</p>
      ${p.scenes.map((s, i) => { const inf = E.sceneInfo(p, s), mark = st === "anime" ? E.episodeMark(i, p.scenes.length) : "";
        const body = st === "anime" && !ui.edit ? pages.filter(g => g.scene === i).map(g => g.panels.map(pn => `<div class="cs-cut"><div class="cs-cutno"><b>CUT ${pn.cut}</b><span>${esc(pn.camera)}</span><span>${pn.secs}s</span></div><div>${pn.beats.map(beat).join("")}</div></div>`).join("")).join("") : s.beats.map(beat).join("");
        return `<section class="cs-scene">${mark ? `<div class="cs-mark">${esc(mark)}</div>` : ""}<h3>${esc(E.heading(s, i, st))}${s.title ? ` <small>"${esc(s.title)}"</small>` : ""}</h3>
          ${ui.edit ? sceneEdit(s, i) : ""}
          <dl class="cs-info"><dt>What happens</dt><dd>${esc(s.what)}</dd><dt>Who is here</dt><dd>${esc(inf.names.join(", ") || "Nobody yet")}</dd><dt>Mood</dt><dd>${inf.mood}; ${esc(inf.light)}</dd><dt>Music</dt><dd>${esc(inf.music)}</dd></dl>
          ${body}${ui.edit && s.beats.length ? adders(s.beats[s.beats.length - 1].id) : ""}</section>`; }).join("")}
    </div>`;
  }

  function comicHtml(p) {
    const st = p.style;
    return `<div class="card cs-script"><h2>${esc(p.title)}: comic script</h2><p class="cs-hint">${esc(E.STYLES[st].tip)}</p>
      ${E.buildPages(p, st).map((g, gi, all) => { const s = p.scenes[g.scene], first = gi === 0 || all[gi - 1].scene !== g.scene;
        return `<section class="cs-cpage"><h3>${E.STYLES[st].unit} ${g.n} <small>${g.panels.length} ${g.panels.length === 1 ? "panel" : "panels"} · ${esc(E.heading(s, g.scene, st))}</small></h3>${ui.edit && first ? sceneEdit(s, g.scene) : ""}
        ${g.panels.map((pn, i) => `<div class="cs-pn"><div class="cs-pnno"><b>Panel ${i + 1}</b><span>${esc(pn.camera)}</span></div><div>
          ${ui.edit ? pn.beats.map(b => beatEdit(p, b)).join("") + adders(pn.beats[pn.beats.length - 1].id) : `<p class="cs-draw"><b>Draw:</b> ${esc(E.artNote(p, s, pn))}</p>` + pn.beats.map(b =>
            b.t === "line" ? `<p class="cs-l"><b>${b.unsure ? "<i class=q>?</i> " : ""}${esc(b.who || "?")}${{ thinks: " (thought bubble)", shouts: " (spiky bubble)", whispers: " (small bubble)" }[b.how] || ""}:</b> ${esc(b.text)}</p>`
            : b.t === "caption" ? `<p class="cs-l"><b>Caption:</b> ${esc(b.text)}</p>`
            : b.t === "sfx" ? `<p class="cs-l cs-sfxline"><b>Sound:</b> ${esc(E.sfxText(b, st))}${b.key && E.jp(st) ? ` <small>= ${esc(E.SFX[b.key].m)}</small>` : ""}</p>` : "").join("")}</div></div>`).join("")}</section>`; }).join("")}</div>`;
  }

  const LAYOUT = { 1: [12], 2: [12, 12], 3: [12, 7, 5], 4: [12, 6, 6, 12], 5: [12, 7, 5, 5, 7], 6: [12, 7, 5, 12, 5, 7] };
  function pagesHtml(p) {
    const st = p.style, S = E.STYLES[st];
    return `<p class="cs-hint cs-read">${esc(S.tip)}</p>` + E.buildPages(p, st).map(g => {
      const seen = new Set(), s = p.scenes[g.scene];
      return `<article class="cs-page cs-${E.artStyle(st)} ${ui.blank ? "cs-blank" : ""}" ${S.rtl ? 'dir="rtl"' : ""} aria-label="${E.STYLES[st].unit} ${g.n}">
        ${g.n === 1 ? `<h2 class="cs-ptitle" dir="ltr">${esc(p.title)}</h2>` : ""}
        ${g.panels.map((pn, i) => {
          const order = pn.who, act = pn.beats.find(b => b.t === "action");
          const figs = order.map(n => { const c = p.cast.find(x => x.name === n) || { name: n }, tag = !seen.has(n); seen.add(n);
            return `<div class="cs-fig"><svg viewBox="${crop(pn.shot, c, F.of(p, c), st)}" role="img" aria-label="${esc(n)}, ${pn.mood}">${figure(c, pn.mood, st, "", F.of(p, c))}</svg>${tag ? `<span dir="ltr">${esc(n)}</span>` : ""}</div>`; }).join("");
          return `<div class="cs-panel cs-sh-${pn.shot}" style="--w:${st === "webtoon" ? 12 : (E.artStyle(st) === "comic" ? LAYOUT_COMIC : LAYOUT)[g.panels.length][i]}">
            ${ui.blank ? "" : `<div class="cs-art">${background(s, pn, false, st)}</div>`}
            <div class="cs-words">
              ${pn.beats.filter(b => b.t === "caption").map(b => `<p class="cs-cap" dir="ltr">${esc(b.text)}</p>`).join("")}
              ${pn.beats.filter(b => b.t === "line").map((b, k) => `<p class="cs-bub cs-b-${b.how || "says"} ${k % 2 ? "cs-b2" : ""} ${order.indexOf(b.who) < 0 ? "cs-off" : ""}" dir="ltr">${ui.blank ? `<b>${esc(b.who || "?")}</b> ` : ""}${esc(b.text)}</p>`).join("")}
            </div>
            <div class="cs-figs">${ui.blank ? `<p class="cs-drawme" dir="ltr">${esc(E.artNote(p, s, pn))}</p>` : figs}</div>
            ${pn.beats.filter(b => b.t === "sfx").map(b => { const x = b.key && E.SFX[b.key]; return `<p class="cs-sfx" dir="ltr">${x ? (!E.jp(st) ? esc(x.en) : esc(x.ro) + `<small lang="ja">${x.jp}</small>`) : esc(b.text)}</p>`; }).join("")}
            ${act && !ui.blank && !(p.framed && pn.beats.some(b => b.t === "line" || b.t === "caption")) ? `<p class="cs-cap cs-actcap" dir="ltr">${esc(act.text)}</p>` : ""}
          </div>`; }).join("")}
        <span class="cs-no" dir="ltr">${g.n}</span></article>`; }).join("");
  }

  function castHtml(p) {
    return `<div class="grid grid-3 cs-castgrid">${p.cast.map((c, i) => `<div class="cs-char cs-${E.artStyle(p.style)}"><svg viewBox="-6 -24 112 152" role="img" aria-label="${esc(c.name)}">${figure(c, i ? "happy" : "determined", p.style, "", F.of(p, c))}</svg>
      ${ui.edit ? `<div class="field"><label for="cs-n${i}">Name</label><input id="cs-n${i}" maxlength="24" value="${esc(c.name)}" onchange="ComicStudio.rename(${i},this.value)"></div>
        <div class="field"><label for="cs-k${i}">Looks like a</label><select id="cs-k${i}" onchange="ComicStudio.setCast(${i},'kind',this.value,1)">${E.KIND_NAMES.map(k => opt(k, k, c.kind)).join("")}</select></div>
        <div class="field"><label for="cs-f${i}">Face</label><select id="cs-f${i}" onchange="ComicStudio.setCast(${i},'face',this.value,1)">${opt("", "Same as the comic", c.face || "")}${Object.keys(F.KINDS).map(k => opt(k, F.KINDS[k].label, c.face || "")).join("")}</select></div>
        ${["person", "royal", "wizard"].includes(c.kind || "person") && F.of(p, c) !== "classic" ? `<div class="field"><label for="cs-h${i}">Face shape</label><select id="cs-h${i}" onchange="ComicStudio.setCast(${i},'shape',this.value,1)">${opt("", "Surprise me", c.shape || "")}${Object.keys(F.SHAPES).map(k => opt(k, F.SHAPES[k], c.shape || "")).join("")}</select></div>` : ""}
        <div class="field"><label for="cs-l${i}">Design notes</label><textarea id="cs-l${i}" rows="4" oninput="ComicStudio.setCast(${i},'look',this.value)">${esc(c.look)}</textarea></div>`
      : `<h3>${esc(c.name)}</h3><p class="cs-role">${esc(c.role)}</p><p>${esc(c.look)}</p>`}</div>`).join("")}</div>
      ${ui.edit ? `<p class="cs-hint">Tip: if the book uses two names for one character, give them both the same name and they will be joined into one.</p><button class="btn btn-ghost btn-sm" onclick="ComicStudio.addCast()">+ Add a character</button>` : ""}`;
  }

  // ============================================================
  // ACTIONS
  // ============================================================
  function heard(t) { const h = document.getElementById("cs-heard"); if (h) h.textContent = t || ""; }
  const firstTab = p => p.style === "motion" ? "motion" : "pages";
  function fail(msg) { ui.msg = msg; render(); const m = document.getElementById("cs-msg"); if (m) m.scrollIntoView({ block: "center" }); }
  function find(id) { for (const s of ui.open.scenes) { const i = s.beats.findIndex(b => b.id === id); if (i >= 0) return { s, i, b: s.beats[i] }; } return null; }
  const readBook = slug => fetch("books/" + slug + ".json").then(r => { if (!r.ok) throw new Error("HTTP " + r.status); return r.json(); });

  return {
    view, left, sample, showcase, _draw: { figure, background }, showing: () => ui.open && ui.tab === "motion" ? ui.open : null, _ui: ui, _figure: figure, _bg: BG,
    src(k) { ui.src = k; ui.msg = ""; keepDraft(); render(); },
    pick(f, v) { ui[f] = v; ui.msg = ""; keepDraft(); render(); },
    type(f, v) { ui[f] = v; keepDraft(); },
    starter() { let n; do { n = pick(STARTERS); } while (n === ui.idea); ui.idea = n; ui.msg = ""; render(); },
    book(v) {
      ui.book = v; ui.chapter = 0; ui.chapters = null; ui.bookData = null; ui.msg = ""; ui.bookMsg = "";
      if (v[0] !== "b") { render(); return Promise.resolve(); }
      ui.bookMsg = OPENING; render();
      return readBook(v.slice(2)).then(b => { if (ui.book !== v) return; ui.bookData = b; ui.chapters = b.chapters.map(c => c.t); ui.bookMsg = ""; if (!ui.open) render(); })
        .catch(() => { if (ui.book !== v) return; ui.bookMsg = navigator.onLine ? "That book wouldn't open just now. Please try again, or pick another book." : "You are offline. Books need a connection to open."; if (!ui.open) render(); });
    },
    file(f) {
      if (!f || ui.reading) return;
      ui.reading = true; ui.fileMsg = ""; ui.msg = ""; render();
      ComicInput.read(f).then(t => {
        if (t.length > MAX_TEXT) throw Object.assign(new Error("long"), { say: "That file is very long. Please use one chapter or part at a time." });
        ui.paste = t; ui.pasteTitle = ""; ui.fileName = f.name.replace(/\.[a-z0-9]+$/i, "").replace(/[_-]+/g, " ").trim().slice(0, 80); ui.readAs = ""; const n = (t.match(/\S+/g) || []).length;
        ui.fileMsg = "Opened " + f.name + ": " + n.toLocaleString() + " " + (n === 1 ? "word" : "words") + ". It looks like a " + (E.looksLikeScript(t) ? "script, so every line will be kept." : "story, so the comic will use its best moments."); keepDraft();
      }).catch(e => { ui.msg = e && e.say || "That file could not be opened. Try saving it as Word, PDF or plain text."; }).then(() => { ui.reading = false; if (!ui.open) { render(); if (ui.msg) fail(ui.msg); } });
    },
    drop(e, box) { e.preventDefault(); box.classList.remove("over"); const f = e.dataTransfer && e.dataTransfer.files[0]; if (f) ComicStudio.file(f); },
    clearOwn() { ui.paste = ui.pasteTitle = ui.fileName = ui.fileMsg = ui.msg = ""; ui.readAs = ""; keepDraft(); render(); },
    mic(f) {
      if (ComicInput.listening()) { ComicInput.stop(); return; }
      ui.micMsg = "";
      if (!micOk()) { ui.micAsk = f; render(); const b = document.querySelector(".cs-micask"); if (b) b.scrollIntoView({ block: "center" }); return; }
      const box = () => document.getElementById(f === "idea" ? "cs-idea" : "cs-paste"), max = f === "idea" ? 600 : MAX_TEXT;
      ComicInput.listen({
        words(t) {
          ui[f] = ComicInput.join(ui[f], t, f === "paste"); const full = ui[f].length >= max; if (full) ui[f] = ui[f].slice(0, max); keepDraft();
          const b = box(); if (b) { b.value = ui[f]; b.scrollTop = b.scrollHeight; }
          if (full) { ComicInput.stop(); heard("That's as much as fits here."); }
        },
        heard(t) { heard(t || "Listening..."); },
        change(on, msg) { const b = document.getElementById("cs-mic"); if (b) { b.setAttribute("aria-pressed", on); b.classList.toggle("on", on); b.querySelector("span").textContent = on ? "Stop listening" : "Speak"; } heard(on ? "Listening..." : msg); }
      });
    },
    micYes(f) { ui.micOk = true; ui.micAsk = ""; try { localStorage.setItem(MICOK, new Date().toISOString().slice(0, 10)); } catch (e) { /* private browsing */ } render(); ComicStudio.mic(f); },
    micNo() { ui.micAsk = ""; render(); },
    make(plain) {
      if (ui.busy || ui.reading) return;
      ComicInput.stop(true);
      if (left() <= 0) { location.hash = paying() ? "account" : "plans"; return; }
      ui.msg = "";
      let p;
      if (ui.src === "idea") {
        if (!ui.idea.trim()) return fail("Type an idea first, or press Give me an idea.");
        if (ui.ai && !plain) return ComicStudio.askAI();
        p = E.fromIdea({ idea: ui.idea, hero: ui.hero, friend: ui.friend, genre: ui.genre, value: ui.value, style: ui.style, length: ui.length, seed: rand(1e9) });
        p.recipe = { idea: ui.idea, hero: ui.hero, friend: ui.friend, genre: ui.genre, value: ui.value, length: ui.length };
      } else if (ui.src === "book") {
        if (!ui.book) return fail("Choose a book first.");
        {
          if (!ui.bookData) return fail(ui.bookMsg || "The book is still opening. Try again in a moment.");
          const b = ui.bookData, c = b.chapters[ui.chapter];
          p = E.fromProse({ text: c.p, book: b.chapters.map(x => x.p.join(" ")).join(" "), title: b.title, credit: "Adapted from " + b.title + " by " + b.author + (b.chapters.length > 1 ? ", " + c.t.replace(/\.$/, "") : ""), length: ui.length });
        }
      } else {
        if (!ui.paste.trim()) return fail("Upload a file first, or paste, type or speak your script.");
        if (ui.paste.length > MAX_TEXT) return fail("That is very long. Please use one chapter at a time.");
        const text = ui.paste.replace(/\f/g, "\n"), title = ui.pasteTitle.trim(), name = ui.fileName;
        p = (ui.readAs || (E.looksLikeScript(ui.paste) ? "script" : "story")) === "script" ? E.fromScript({ text: ui.paste, title, fallback: name }) : E.fromProse({ text, title: title || name || "My Story", length: ui.length });
      }
      if (p.error || !paying() || load().length >= KEEP) return ComicStudio.keep(p);
      ui.busy = true; render();      // a member's comic uses one credit, wherever it came from
      Account.use().then(no => { ui.busy = false; if (no) { fail(no); render(); } else ComicStudio.keep(p, true); });
    },
    refresh() { if (!ui.open && !ui.busy) render(); },
    keep(p, paid) {
      if (p.error) return fail(p.error);
      if (load().length >= KEEP) return fail("You have " + KEEP + " saved comics, which is the most this device keeps. Delete one you don't need first.");
      p.id = "c" + Date.now().toString(36) + rand(1000); p.style = ui.style; p.faces = ui.faces; p.made = new Date().toLocaleDateString();
      if (!paid) try { localStorage.setItem("ll_made", made() + 1); } catch (e) { /* private browsing */ }
      ui.open = p; ui.tab = firstTab(p); ui.edit = false; ui.blank = false; save();
      render(); window.scrollTo(0, 0);
    },
    agree(v) { ui.agreed = v; try { v ? localStorage.setItem(AGREED, new Date().toISOString().slice(0, 10)) : localStorage.removeItem(AGREED); } catch (e) { /* private browsing */ } },
    askAI() {
      if (!agreed()) return fail("Please ask a grown-up to read the yellow box and tick it first. Or use the built-in story builder, which sends nothing.");
      if (load().length >= KEEP) return fail("You have " + KEEP + " saved comics, which is the most this device keeps. Delete one you don't need first.");
      ui.busy = true; const mine = paying(); render();
      const say = ["Meeting the characters...", "Working out what goes wrong...", "Writing the funny bits...", "Finding the ending...", "Checking the last page..."]; let n = 0;
      const timer = setInterval(() => { const b = document.querySelector(".cs-go"); if (b && ui.busy) b.textContent = say[Math.min(n++, say.length - 1)]; }, 7000);
      const sent = { idea: ui.idea, hero: ui.hero, friend: ui.friend, genre: ui.genre, value: ui.value, style: E.artStyle(ui.style), length: ui.length, agreed: true }, chosen = ui.style;
      fetch("api/story.php", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(sent) })
        .then(x => x.text()).then(x => JSON.parse(x))
        .then(x => x.story ? E.fromAI(x.story, sent) : { error: x.message || "The AI writer could not finish that one. Please try again." })
        .catch(() => ({ error: "The AI writer could not be reached. Check your connection, or use the built-in story builder." }))
        .then(p => { clearInterval(timer); ui.busy = false; if (p.error) { location.hash === "#plans" ? (ui.msg = p.error) : fail(p.error); if (location.hash !== "#plans") render(); } else { ui.style = chosen; ComicStudio.keep(p, mine); } if (mine) Account.refresh(); });
    },
    reroll() {
      const p = ui.open; if (!p || !p.recipe) return;
      if (p.edited && !confirm("This writes a brand-new version and replaces the changes you made. Carry on?")) return;
      const n = E.fromIdea(Object.assign({}, p.recipe, { style: p.style, seed: rand(1e9) }));
      n.id = p.id; n.style = p.style; n.faces = p.faces; n.made = p.made; n.recipe = p.recipe; ui.open = n; ui.edit = false; save(); render();
    },
    reopen(i) { const p = load()[i]; if (!p) return; ui.open = p; ui.tab = firstTab(p); ui.edit = false; ui.blank = false; render(); window.scrollTo(0, 0); },
    close() { ui.open = null; ui.sure = false; ui.edit = false; ui.msg = ""; render(); window.scrollTo(0, 0); },
    remove() { const p = ui.open; if (!p ) return; if (!ui.sure) { ui.sure = true; render(); return; } ui.sure = false; store(load().filter(x => x.id !== p.id)); ComicStudio.close(); },
    reface(k) { const p = ui.open; p.faces = k; p.cast.forEach(c => { delete c.face; }); save(); render(); },
    restyle(k) { ui.open.style = k; if (k === "motion") { ui.tab = "motion"; ui.edit = false; } save(); render(); },
    tab(k) { ui.tab = k; ui.sure = false; if (k === "pages" || k === "motion") ui.edit = false; render(); },
    edit() { ui.edit = !ui.edit; render(); },
    editWords() { if (ui.tab !== "comic" && ui.tab !== "scene") ui.tab = "comic"; ui.edit = true; render(); },
    blank() { ui.blank = !ui.blank; render(); },

    setTitle(v) { ui.open.title = v || "My Comic"; ui.open.edited = true; save(); },
    set(id, f, v) {
      const x = find(id); if (!x) return;
      x.b[f] = v; ui.open.edited = true;
      if (f === "text" && x.b.t === "sfx") delete x.b.key;   // now it is the child's own sound
      if (f === "who") delete x.b.unsure;
      save(); if (f !== "text") render();
    },
    sure(id) { const x = find(id); if (x) { delete x.b.unsure; save(); render(); } },
    cut(id) { const x = find(id); if (!x) return; if (x.s.beats.length === 1) { showToast("A scene needs at least one thing in it."); return; } const [gone] = x.s.beats.splice(x.i, 1); if (gone.np && x.s.beats[x.i]) x.s.beats[x.i].np = true; ui.open.edited = true; save(); render(); },
    add(after, t) {
      const x = find(after); if (!x) return; const p = ui.open;
      const b = { id: p.nextId++, t, text: { line: "New words go here.", action: "Something happens.", caption: "Meanwhile...", sfx: "BANG!" }[t] };
      if (t === "line") { b.who = p.cast[0] ? p.cast[0].name : ""; b.how = "says"; b.note = ""; }
      x.s.beats.splice(x.i + 1, 0, b); p.edited = true; save(); render();
    },
    setScene(i, f, v) { const s = ui.open.scenes[i]; s[f] = v; ui.open.edited = true; save(); if (f !== "label") render(); },
    setCast(i, f, v, again) { ui.open.cast[i][f] = v; ui.open.edited = true; save(); if (again) render(); },
    addCast() { const p = ui.open; let n = 1; while (p.cast.some(c => c.name === "New Friend " + n)) n++; p.cast.push({ name: "New Friend " + n, kind: "person", role: "Supporting", look: "" }); p.edited = true; save(); render(); },
    rename(i, v) {
      const p = ui.open, old = p.cast[i].name, name = v.replace(/\s+/g, " ").trim();
      if (!name || name === old) { render(); return; }
      const twin = p.cast.findIndex((c, k) => k !== i && c.name.toLowerCase() === name.toLowerCase()), final = twin >= 0 ? p.cast[twin].name : name;
      const re = E.wordRe(old, "g"), swap = t => t.replace(re, (m, a) => a + final);
      p.scenes.forEach(s => { s.what = swap(s.what); s.beats.forEach(b => { if (b.who === old) b.who = final; if (b.text) b.text = swap(b.text); }); });
      p.logline = swap(p.logline); if (p.from === "idea") p.title = swap(p.title);
      if (twin >= 0) p.cast.splice(i, 1); else p.cast[i].name = final;
      p.edited = true; save(); render();
    },

    text() { const p = ui.open; return ui.tab === "scene" ? E.sceneText(p, p.style) : E.comicText(p, p.style); },
    download() {
      const p = ui.open, a = document.createElement("a"), url = URL.createObjectURL(new Blob(["\ufeff" + ComicStudio.text()], { type: "text/plain;charset=utf-8" }));
      a.href = url; a.download = (p.title.replace(/[^\w -]+/g, "").trim().replace(/\s+/g, "-").toLowerCase() || "comic") + (ui.tab === "scene" ? "-scene-script" : "-comic-script") + ".txt";
      document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 2000);
    },
    copy() {
      const ok = () => showToast("Copied!"), no = () => showToast("Copying is blocked here. Try Download instead.");
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(ComicStudio.text()).then(ok, no); else no();
    }
  };
})();

addEventListener("hashchange", () => { render(); window.scrollTo(0, 0); });
render();
