// BrightSprouts Academy: the Comic & Scene Studio screens.
// Pick a book, paste a story or type an idea, choose anime, manga or kids' comic, and get a scene
// script, a comic script and drawn pages to print. All the writing happens in js/comic-engine.js.
// Nothing here talks to the internet except opening one of the site's own book files.
const ComicStudio = (function () {
  "use strict";
  const E = ComicEngine, KEY = "bs_comics", KEEP = 30, MAX_TEXT = 200000;
  const ui = { src: "idea", style: "manga", length: "medium", idea: "", hero: "", friend: "", genre: "", value: "", paste: "", pasteTitle: "",
    book: "", chapter: 0, chapters: null, bookData: null, bookMsg: "", msg: "", open: null, tab: "pages", edit: false, blank: false };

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

  // ---------- Free and Premium ----------
  function left() {
    const r = RULES[tier()].comics; if (r === "all") return Infinity;
    const u = currentUser(); return Math.max(0, r - (u ? u.comicCount || 0 : 0));
  }

  // ============================================================
  // DRAWING: small hand-built SVG, no image files
  // ============================================================
  const HAIR = ["#3b2a4a", "#8b5a2b", "#e8a33d", "#d9534f", "#4d6fd1", "#2f8f83", "#c77dc9", "#2d2a4a"];
  const WEAR = ["#ff6b9d", "#2ec4b6", "#4d96ff", "#ff9f68", "#7c5cbf", "#6bcb77", "#e26d5c", "#f2b705"];
  const SKIN = ["#ffe0c7", "#f3c9a5", "#d9a27a", "#a9714b", "#7d4f35"];
  const FUR = { cat: "#f0b45c", dog: "#c99462", rabbit: "#f1ece6", bear: "#a9744f", mouse: "#c3bccb", fox: "#ee8646", lion: "#f3c04f", bird: "#ffd84f", dragon: "#6fc7a0", frog: "#8bd069", horse: "#c08f68", pig: "#f8b3c0", robot: "#b9c6d8", ghost: "#f3f1ff", alien: "#a5dd74" };

  function face(mood, big, y) {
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
    return e + m + x;
  }
  // One little full-length figure in a 100 x 130 box. Panels zoom in on it for close-ups.
  function figure(c, mood, style) {
    const h = E.hash(c.name || "?"), o = 'stroke="#2d2a4a" stroke-width="2" stroke-linejoin="round"';
    const hair = HAIR[h % HAIR.length], wear = WEAR[(h >>> 4) % WEAR.length], k = c.kind || "person";
    const human = k === "person" || k === "royal" || k === "wizard", skin = human ? SKIN[(h >>> 8) % SKIN.length] : FUR[k] || "#ddd";
    const big = style !== "kids", y = 44;
    let back = "", top = "", nose = "";
    const ear = (d, inner) => `<path d="${d}" fill="${skin}" ${o}/>` + (inner ? `<path d="${inner}" fill="#ffb3c4"/>` : "");
    if (human) {
      const v = (h >>> 11) % 5;
      if (v === 0 || v === 3) back = `<path d="M22 40 Q18 84 30 88 L70 88 Q82 84 78 40 Z" fill="${hair}" ${o}/>`;
      if (v === 1) back = `<circle cx="18" cy="36" r="11" fill="${hair}" ${o}/><circle cx="82" cy="36" r="11" fill="${hair}" ${o}/>`;
      top = v === 2 ? `<path d="M21 42 L16 26 L28 28 L28 10 L42 20 L52 4 L60 19 L76 10 L74 28 L85 28 L79 42 Q70 26 62 34 Q54 24 46 34 Q36 26 21 42Z" fill="${hair}" ${o}/>`
        : v === 4 ? `<path d="M21 40 Q20 10 50 10 Q80 10 79 40 Q66 34 60 24 Q46 36 21 40Z" fill="${hair}" ${o}/>`
        : `<path d="M20 46 Q16 8 50 9 Q84 8 80 46 Q74 30 66 30 L62 36 L54 28 L46 36 L38 28 L32 34 Q25 32 20 46Z" fill="${hair}" ${o}/>`;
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
    const head = k === "robot" ? `<rect x="22" y="13" width="56" height="56" rx="12" fill="${skin}" ${o}/>` : `<ellipse cx="50" cy="42" rx="30" ry="29" fill="${skin}" ${o}/>`;
    const body = k === "ghost" ? `<path d="M26 58 Q22 100 18 122 q8 -8 16 0 q8 8 16 0 q8 -8 16 0 q8 6 16 0 Q78 100 74 58 Z" fill="${skin}" ${o}/>`
      : `<path d="M41 98 V122 M59 98 V122" stroke="#2d2a4a" stroke-width="9" stroke-linecap="round"/><path d="M34 74 Q18 86 20 98 M66 74 Q82 86 80 98" stroke="${human ? wear : skin}" stroke-width="9" stroke-linecap="round" fill="none"/><path d="M34 68 Q50 62 66 68 L72 104 Q50 110 28 104 Z" fill="${wear}" ${o}/><path d="M38 70 q12 8 24 0" fill="none" stroke="#fff" stroke-width="3"/>`;
    return back + body + head + (nose ? nose : "") + top + face(mood, big, nose ? y - 4 : y);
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
  function background(scene, pn) {
    const f = BG[scene.place] || BG.field, night = scene.time === "NIGHT" && scene.place !== "space", eve = scene.time === "EVENING";
    const plain = pn.shot === "close" && pn.mood !== "calm";
    const tint = { scared: "#8fa6d6", sad: "#b9c5dc", angry: "#ff9d8a", surprised: "#ffe9a0", happy: "#ffe08a", determined: "#ffc07a" }[pn.mood];
    return `<svg class="cs-bg" viewBox="0 0 320 200" preserveAspectRatio="xMidYMax slice" aria-hidden="true">${plain ? `<rect width="320" height="200" fill="${tint}"/>` : f()}
      ${!plain && night ? '<rect width="320" height="200" fill="#1d2560" opacity=".5"/><circle cx="276" cy="32" r="13" fill="#fff4c4"/>' : ""}${!plain && eve ? '<rect width="320" height="200" fill="#ff8a4c" opacity=".2"/>' : ""}
      ${plain || pn.shot === "full" ? `<g fill="${plain ? "#fff" : "#2d2a4a"}" opacity="${plain ? .55 : .3}">${ACTION}</g>` : ""}</svg>`;
  }
  const CROP = { wide: "0 -22 100 148", full: "0 -22 100 148", medium: "4 -22 92 118", two: "4 -22 92 118", over: "4 -22 92 118", low: "4 -22 92 118", close: "10 -20 80 96" };

  // ============================================================
  // SCREENS
  // ============================================================
  const opt = (v, l, cur) => `<option value="${esc(v)}" ${String(cur) === String(v) ? "selected" : ""}>${esc(l)}</option>`;
  function view() { return `<div class="view cs">${ui.open ? projectHtml(ui.open) : formHtml()}</div>`; }

  function formHtml() {
    const l = left(), list = load();
    const src = [["idea", "💡 My own idea"], ["book", "📚 From a book"], ["paste", "📝 Paste a story"]];
    const panel = { idea: ideaForm, book: bookForm, paste: pasteForm }[ui.src]();
    return `<button class="btn btn-ghost btn-sm" onclick="App.go('library')">← Books &amp; Stories</button>
    <h1 style="margin-top:14px">🎬 Comic &amp; Scene Studio</h1>
    <p class="subtitle">Turn a book or an idea into a scene, a script and a comic you can print.
      ${l !== Infinity && currentUser() ? `<br><b>${l}</b> free ${l === 1 ? "comic" : "comics"} remaining; <a style="color:var(--pink);cursor:pointer;font-weight:700" onclick="App.go('pricing')">go Premium for unlimited ⭐</a>` : ""}</p>
    <div class="card">
      <h2 class="cs-step">1. Where does the story come from?</h2>
      <div class="tabs">${src.map(([k, t]) => `<button class="${ui.src === k ? "active" : ""}" aria-pressed="${ui.src === k}" onclick="ComicStudio.src('${k}')">${t}</button>`).join("")}</div>
      ${panel}
      <h2 class="cs-step">2. Pick a style</h2>
      <div class="cs-styles">${Object.keys(E.STYLES).map(k => { const s = E.STYLES[k]; return `<button class="cs-style cs-s-${k} ${ui.style === k ? "on" : ""}" aria-pressed="${ui.style === k}" onclick="ComicStudio.pick('style','${k}')">
        <span class="cs-semoji">${s.emoji}</span><b>${s.label}</b><span>${s.blurb}</span></button>`; }).join("")}</div>
      <h2 class="cs-step">3. How long?</h2>
      <div class="tabs">${Object.keys(E.LENGTHS).map(k => `<button class="${ui.length === k ? "active" : ""}" aria-pressed="${ui.length === k}" onclick="ComicStudio.pick('length','${k}')">${E.LENGTHS[k].label} <small>(${E.LENGTHS[k].scenes} scenes)</small></button>`).join("")}</div>
      <button class="btn btn-primary cs-go" onclick="ComicStudio.make()">🎬 Make it!</button>
      <div id="cs-msg" role="status">${ui.msg ? `<div class="error-msg" style="margin-top:12px">${esc(ui.msg)}</div>` : ""}</div>
      <p class="cs-private">🔒 Everything is made on this device. What you type is never sent anywhere.</p>
    </div>
    ${list.length ? `<h2 style="margin:22px 0 10px">📁 My comics</h2><div class="grid grid-3">${list.map((p, i) => `<div class="cs-saved">
      <h3>${E.STYLES[p.style].emoji} ${esc(p.title)}</h3><p>${E.STYLES[p.style].label} · ${p.scenes.length} ${p.scenes.length === 1 ? "scene" : "scenes"} · ${esc(p.made || "")}</p>
      <button class="btn btn-secondary btn-sm" onclick="ComicStudio.reopen(${i})">Open</button></div>`).join("")}</div>` : ""}`;
  }
  function ideaForm() {
    return `<div class="maker-form">
      <div class="field full"><label for="cs-idea">Tell me your idea in a sentence or two</label>
        <textarea id="cs-idea" rows="3" maxlength="600" placeholder="e.g. A shy dragon who is afraid of fire must save the village bakery." oninput="ComicStudio.type('idea',this.value)">${esc(ui.idea)}</textarea>
        <button class="btn btn-ghost btn-sm" style="margin-top:8px" onclick="ComicStudio.starter()">🎲 Give me an idea</button>
        <p class="cs-hint">Good ideas say <b>who</b> it is about, what they <b>want</b>, and what goes <b>wrong</b>.</p></div>
      <div class="field"><label for="cs-hero">⭐ Hero's name (optional)</label><input id="cs-hero" maxlength="20" value="${esc(ui.hero)}" placeholder="e.g. Ember" oninput="ComicStudio.type('hero',this.value)"></div>
      <div class="field"><label for="cs-friend">🐾 Friend or sidekick (optional)</label><input id="cs-friend" maxlength="20" value="${esc(ui.friend)}" placeholder="e.g. Juno" oninput="ComicStudio.type('friend',this.value)"></div>
      <div class="field"><label for="cs-genre">🎭 Kind of story</label><select id="cs-genre" onchange="ComicStudio.type('genre',this.value)">${opt("", "Work it out from my idea", ui.genre)}${Object.keys(E.GENRES).map(k => opt(k, E.GENRES[k].label, ui.genre)).join("")}</select></div>
      <div class="field"><label for="cs-value">💡 What should it be about, deep down?</label><select id="cs-value" onchange="ComicStudio.type('value',this.value)">${opt("", "Surprise me", ui.value)}${Object.keys(E.VALUES).map(k => opt(k, k[0].toUpperCase() + k.slice(1), ui.value)).join("")}</select></div>
    </div>`;
  }
  function bookForm() {
    const books = PD_BOOKS.map(b => opt("b:" + b.slug, b.t + " (" + b.a + ")", ui.book)).join("");
    const stories = STORIES.filter(s => canStory(s.id)).map(s => opt("s:" + s.id, s.title, ui.book)).join("");
    return `<div class="maker-form">
      <div class="field"><label for="cs-book">Choose a book or story</label><select id="cs-book" onchange="ComicStudio.book(this.value)">${opt("", "Pick one...", ui.book)}
        <optgroup label="Classic books">${books}</optgroup><optgroup label="BrightSprouts stories">${stories}</optgroup></select></div>
      ${ui.chapters ? `<div class="field"><label for="cs-ch">Which chapter?</label><select id="cs-ch" onchange="ComicStudio.type('chapter',+this.value)">${ui.chapters.map((c, i) => opt(i, (i + 1) + ". " + c, ui.chapter)).join("")}</select></div>` : ""}
      <p class="cs-hint full">${ui.bookMsg ? esc(ui.bookMsg) : "The studio reads the chapter, works out who is talking, and keeps the author's own words. These classics are in the public domain, so you are free to adapt them."}</p>
    </div>`;
  }
  function pasteForm() {
    return `<div class="maker-form">
      <div class="field full"><label for="cs-ptitle">Title</label><input id="cs-ptitle" maxlength="80" value="${esc(ui.pasteTitle)}" placeholder="What is the story called?" oninput="ComicStudio.type('pasteTitle',this.value)"></div>
      <div class="field full"><label for="cs-paste">Paste or type the story</label>
        <textarea id="cs-paste" rows="9" placeholder="Paste a chapter, or a story you wrote yourself. Put &quot;speech marks&quot; around what people say." oninput="ComicStudio.type('paste',this.value)">${esc(ui.paste)}</textarea>
        <label class="btn btn-ghost btn-sm cs-file">📄 Open a .txt file<input type="file" accept=".txt,text/plain" onchange="ComicStudio.file(this)"></label>
        <p class="cs-hint">Use your own writing, or a book you have permission to adapt.</p></div>
    </div>`;
  }

  // ---------- One finished project ----------
  const TABS = [["pages", "🖼️ Comic Pages"], ["comic", "💬 Comic Script"], ["scene", "🎬 Scene & Script"], ["cast", "👥 Characters"]];
  function projectHtml(p) {
    const st = E.STYLES[p.style], unsure = p.scenes.reduce((n, s) => n + s.beats.filter(b => b.t === "line" && b.unsure).length, 0);
    const canEdit = ui.tab !== "pages";
    return `<div class="no-print"><button class="btn btn-ghost btn-sm" onclick="ComicStudio.close()">← Make another</button>
      ${ui.edit ? `<div class="field cs-title"><label for="cs-t">Title</label><input id="cs-t" maxlength="80" value="${esc(p.title)}" oninput="ComicStudio.setTitle(this.value)"></div>` : `<h1 style="margin-top:14px">${st.emoji} ${esc(p.title)}</h1>`}
      <p class="subtitle">${p.credit ? esc(p.credit) + " · " : ""}${p.scenes.length} ${p.scenes.length === 1 ? "scene" : "scenes"} · saved on this device</p>
      <div class="cs-bar"><span class="cs-lab">Style:</span>${Object.keys(E.STYLES).map(k => `<button class="cs-pill ${p.style === k ? "on" : ""}" aria-pressed="${p.style === k}" onclick="ComicStudio.restyle('${k}')">${E.STYLES[k].emoji} ${E.STYLES[k].label}</button>`).join("")}</div>
      <div class="tabs cs-tabs">${TABS.map(([k, l]) => `<button class="${ui.tab === k ? "active" : ""}" aria-pressed="${ui.tab === k}" onclick="ComicStudio.tab('${k}')">${esc(l)}</button>`).join("")}</div>
      <div class="cs-bar">
        ${canEdit ? `<button class="btn btn-gold btn-sm" onclick="ComicStudio.edit()">${ui.edit ? "✅ Done editing" : "✏️ Edit"}</button>` : `<button class="btn btn-gold btn-sm" onclick="ComicStudio.editWords()">✏️ Edit the words</button>
          <button class="btn btn-ghost btn-sm" onclick="ComicStudio.blank()">${ui.blank ? "🎨 Show the pictures" : "✍️ Empty panels to draw in"}</button>`}
        <button class="btn btn-primary btn-sm" onclick="window.print()">🖨️ Print or save as PDF</button>
        ${canEdit ? `<button class="btn btn-secondary btn-sm" onclick="ComicStudio.download()">⬇️ Download script</button>
          <button class="btn btn-ghost btn-sm" onclick="ComicStudio.copy()">📋 Copy</button>` : ""}
        ${p.from === "idea" ? `<button class="btn btn-ghost btn-sm" onclick="ComicStudio.reroll()">🎲 New version</button>` : ""}
        <button class="btn btn-ghost btn-sm cs-del" onclick="ComicStudio.remove()">🗑️ Delete</button>
      </div>
      ${unsure ? `<div class="cs-note">❓ <b>${unsure} ${unsure === 1 ? "line has" : "lines have"} a guessed speaker.</b> The book doesn't say clearly who is talking. ${ui.edit && canEdit ? "Look for the ❓ and choose the right name." : `<button class="cs-link" onclick="ComicStudio.editWords()">Check them now</button>`}</div>` : ""}
    </div>
    <div class="print-only print-header"><span class="brand">🌱 BrightSprouts Academy: Comic &amp; Scene Studio</span><span>${esc(p.title)}</span></div>
    ${{ pages: pagesHtml, comic: comicHtml, scene: sceneHtml, cast: castHtml }[ui.tab](p)}`;
  }

  // Editing works on beats, so the same row of controls serves both scripts.
  const HOW = [["says", "says"], ["shouts", "shouts"], ["whispers", "whispers"], ["thinks", "thinks"]];
  function beatEdit(p, b) {
    const lab = { action: "🎬 Action", caption: "📜 Caption", sfx: "💥 Sound", line: "💬 Speech" }[b.t], text = b.t === "sfx" ? E.sfxText(b, p.style) : b.text;
    return `<div class="cs-edit cs-e-${b.t} ${b.unsure ? "cs-unsure" : ""}">
      <div class="cs-erow"><span>${b.unsure ? "❓ " : ""}${lab}</span>
      ${b.t === "line" ? `<select aria-label="Who says this?" onchange="ComicStudio.set(${b.id},'who',this.value)">${opt("", "Who says this?", b.who)}${p.cast.map(c => opt(c.name, c.name, b.who)).join("")}</select>
        <select aria-label="How do they say it?" onchange="ComicStudio.set(${b.id},'how',this.value)">${HOW.map(h => opt(h[0], h[1], b.how)).join("")}</select>` : ""}
      ${b.unsure ? `<button class="cs-link" onclick="ComicStudio.sure(${b.id})">That's right 👍</button>` : ""}
      <button class="cs-x" aria-label="Delete this ${b.t === "line" ? "speech" : b.t}" onclick="ComicStudio.cut(${b.id})">✕</button></div>
      <textarea rows="${Math.max(1, Math.ceil(text.length / 70))}" aria-label="${lab.slice(3)} words" oninput="ComicStudio.set(${b.id},'text',this.value)">${esc(text)}</textarea></div>`;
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
      : b.t === "sfx" ? `<p class="cs-sfxline">${st === "kids" ? "🔊" : "SFX:"} ${esc(E.sfxText(b, st))}</p>`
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
        return `<section class="cs-cpage"><h3>Page ${g.n} <small>${g.panels.length} ${g.panels.length === 1 ? "panel" : "panels"} · ${esc(E.heading(s, g.scene, st))}</small></h3>${ui.edit && first ? sceneEdit(s, g.scene) : ""}
        ${g.panels.map((pn, i) => `<div class="cs-pn"><div class="cs-pnno"><b>Panel ${i + 1}</b><span>${esc(pn.camera)}</span></div><div>
          ${ui.edit ? pn.beats.map(b => beatEdit(p, b)).join("") + adders(pn.beats[pn.beats.length - 1].id) : `<p class="cs-draw"><b>Draw:</b> ${esc(E.artNote(p, s, pn))}</p>` + pn.beats.map(b =>
            b.t === "line" ? `<p class="cs-l"><b>${b.unsure ? "❓ " : ""}${esc(b.who || "?")}${{ thinks: " (thought bubble)", shouts: " (spiky bubble)", whispers: " (small bubble)" }[b.how] || ""}:</b> ${esc(b.text)}</p>`
            : b.t === "caption" ? `<p class="cs-l"><b>Caption:</b> ${esc(b.text)}</p>`
            : b.t === "sfx" ? `<p class="cs-l cs-sfxline"><b>Sound:</b> ${esc(E.sfxText(b, st))}${b.key && st !== "kids" ? ` <small>= ${esc(E.SFX[b.key].m)}</small>` : ""}</p>` : "").join("")}</div></div>`).join("")}</section>`; }).join("")}</div>`;
  }

  const LAYOUT = { 1: [12], 2: [12, 12], 3: [12, 7, 5], 4: [12, 6, 6, 12], 5: [12, 7, 5, 5, 7], 6: [12, 7, 5, 12, 5, 7] };
  function pagesHtml(p) {
    const st = p.style, S = E.STYLES[st];
    return `<p class="cs-hint cs-read">${S.rtl ? "👉 " : ""}${esc(S.tip)}</p>` + E.buildPages(p, st).map(g => {
      const seen = new Set(), s = p.scenes[g.scene];
      return `<article class="cs-page cs-${st} ${ui.blank ? "cs-blank" : ""}" ${S.rtl ? 'dir="rtl"' : ""} aria-label="Page ${g.n}">
        ${g.n === 1 ? `<h2 class="cs-ptitle" dir="ltr">${esc(p.title)}</h2>` : ""}
        ${g.panels.map((pn, i) => {
          const order = pn.who, act = pn.beats.find(b => b.t === "action");
          const figs = order.map(n => { const c = p.cast.find(x => x.name === n) || { name: n }, tag = !seen.has(n); seen.add(n);
            return `<div class="cs-fig"><svg viewBox="${CROP[pn.shot]}" role="img" aria-label="${esc(n)}, ${pn.mood}">${figure(c, pn.mood, st)}</svg>${tag ? `<span dir="ltr">${esc(n)}</span>` : ""}</div>`; }).join("");
          return `<div class="cs-panel cs-sh-${pn.shot}" style="--w:${LAYOUT[g.panels.length][i]}">
            ${ui.blank ? "" : `<div class="cs-art">${background(s, pn)}</div>`}
            <div class="cs-words">
              ${pn.beats.filter(b => b.t === "caption").map(b => `<p class="cs-cap" dir="ltr">${esc(b.text)}</p>`).join("")}
              ${pn.beats.filter(b => b.t === "line").map((b, k) => `<p class="cs-bub cs-b-${b.how || "says"} ${k % 2 ? "cs-b2" : ""} ${order.indexOf(b.who) < 0 ? "cs-off" : ""}" dir="ltr">${ui.blank ? `<b>${esc(b.who || "?")}</b> ` : ""}${esc(b.text)}</p>`).join("")}
            </div>
            <div class="cs-figs">${ui.blank ? `<p class="cs-drawme" dir="ltr">✏️ ${esc(E.artNote(p, s, pn))}</p>` : figs}</div>
            ${pn.beats.filter(b => b.t === "sfx").map(b => { const x = b.key && E.SFX[b.key]; return `<p class="cs-sfx" dir="ltr">${x ? (st === "kids" ? esc(x.en) : esc(x.ro) + `<small lang="ja">${x.jp}</small>`) : esc(b.text)}</p>`; }).join("")}
            ${act && !ui.blank ? `<p class="cs-cap cs-actcap" dir="ltr">${esc(act.text)}</p>` : ""}
          </div>`; }).join("")}
        <span class="cs-no" dir="ltr">${g.n}</span></article>`; }).join("");
  }

  function castHtml(p) {
    return `<div class="grid grid-3 cs-castgrid">${p.cast.map((c, i) => `<div class="cs-char cs-${p.style}"><svg viewBox="-6 -24 112 152" role="img" aria-label="${esc(c.name)}">${figure(c, i ? "happy" : "determined", p.style)}</svg>
      ${ui.edit ? `<div class="field"><label for="cs-n${i}">Name</label><input id="cs-n${i}" maxlength="24" value="${esc(c.name)}" onchange="ComicStudio.rename(${i},this.value)"></div>
        <div class="field"><label for="cs-k${i}">Looks like a</label><select id="cs-k${i}" onchange="ComicStudio.setCast(${i},'kind',this.value,1)">${E.KIND_NAMES.map(k => opt(k, k, c.kind)).join("")}</select></div>
        <div class="field"><label for="cs-l${i}">Design notes</label><textarea id="cs-l${i}" rows="4" oninput="ComicStudio.setCast(${i},'look',this.value)">${esc(c.look)}</textarea></div>`
      : `<h3>${esc(c.name)}</h3><p class="cs-role">${esc(c.role)}</p><p>${esc(c.look)}</p>`}</div>`).join("")}</div>
      ${ui.edit ? `<p class="cs-hint">Tip: if the book uses two names for one character, give them both the same name and they will be joined into one.</p><button class="btn btn-ghost btn-sm" onclick="ComicStudio.addCast()">+ Add a character</button>` : ""}`;
  }

  // ============================================================
  // ACTIONS
  // ============================================================
  function fail(msg) { ui.msg = msg; render(); const m = document.getElementById("cs-msg"); if (m) m.scrollIntoView({ block: "center" }); }
  function find(id) { for (const s of ui.open.scenes) { const i = s.beats.findIndex(b => b.id === id); if (i >= 0) return { s, i, b: s.beats[i] }; } return null; }
  function readBook(slug) {   // on the device first, exactly like the reader, so saved books work offline
    const url = "books/" + slug + ".json";
    const net = () => fetch(url).then(r => { if (!r.ok) throw new Error("HTTP " + r.status); return r.json(); });
    if (!window.caches) return net();
    return caches.open("brightsprouts-books").then(c => c.match(url)).then(hit => hit ? hit.json() : net(), net);
  }

  return {
    view, left, _ui: ui, _figure: figure, _bg: BG,
    src(k) { ui.src = k; ui.msg = ""; render(); },
    pick(f, v) { ui[f] = v; render(); },
    type(f, v) { ui[f] = v; },
    starter() { let n; do { n = pick(STARTERS); } while (n === ui.idea); ui.idea = n; ui.msg = ""; render(); },
    book(v) {
      ui.book = v; ui.chapter = 0; ui.chapters = null; ui.bookData = null; ui.msg = ""; ui.bookMsg = "";
      if (v[0] !== "b") { render(); return Promise.resolve(); }
      ui.bookMsg = "Opening the book..."; render();
      return readBook(v.slice(2)).then(b => { if (ui.book !== v) return; ui.bookData = b; ui.chapters = b.chapters.map(c => c.t); ui.bookMsg = ""; if (state.view === "comic") render(); })
        .catch(() => { if (ui.book !== v) return; ui.bookMsg = navigator.onLine ? "That book wouldn't open just now. Please try again, or pick a BrightSprouts story." : "You are offline and this book is not saved on this device. The BrightSprouts stories below it always work offline."; if (state.view === "comic") render(); });
    },
    file(input) {
      const f = input.files && input.files[0]; if (!f) return;
      if (f.size > MAX_TEXT) { fail("That file is very long. Please use one chapter at a time."); return; }
      const r = new FileReader();
      r.onload = () => { ui.paste = String(r.result); if (!ui.pasteTitle) ui.pasteTitle = f.name.replace(/\.txt$/i, "").slice(0, 80); render(); };
      r.onerror = () => fail("That file could not be opened.");
      r.readAsText(f);
    },

    make() {
      const u = currentUser();
      if (!u) { state.authMode = "signup"; state.authMsg = "Create a free account to make comics: your first " + RULES.free.comics + " are free!"; go("auth"); return; }
      if (left() <= 0) { go("pricing"); return; }
      ui.msg = "";
      let p;
      if (ui.src === "idea") {
        if (!ui.idea.trim()) return fail("Type an idea first, or press the dice for one.");
        p = E.fromIdea({ idea: ui.idea, hero: ui.hero, friend: ui.friend, genre: ui.genre, value: ui.value, style: ui.style, length: ui.length, seed: rand(1e9) });
        p.recipe = { idea: ui.idea, hero: ui.hero, friend: ui.friend, genre: ui.genre, value: ui.value, length: ui.length };
      } else if (ui.src === "book") {
        if (!ui.book) return fail("Choose a book or a story first.");
        if (ui.book[0] === "s") { const s = STORIES.find(x => x.id === +ui.book.slice(2)); p = E.fromProse({ text: s.text, title: s.title, credit: "From the BrightSprouts Story Library", length: ui.length }); }
        else {
          if (!ui.bookData) return fail(ui.bookMsg || "The book is still opening. Try again in a moment.");
          const b = ui.bookData, c = b.chapters[ui.chapter];
          p = E.fromProse({ text: c.p, book: b.chapters.map(x => x.p.join(" ")).join(" "), title: b.title, credit: "Adapted from " + b.title + " by " + b.author + (b.chapters.length > 1 ? ", " + c.t.replace(/\.$/, "") : ""), length: ui.length });
        }
      } else {
        if (!ui.paste.trim()) return fail("Paste or type a story first.");
        if (ui.paste.length > MAX_TEXT) return fail("That is very long. Please use one chapter at a time.");
        p = E.fromProse({ text: ui.paste, title: ui.pasteTitle.trim() || "My Story", length: ui.length });
      }
      if (p.error) return fail(p.error);
      if (load().length >= KEEP) return fail("You have " + KEEP + " saved comics, which is the most this device keeps. Delete one you don't need first.");
      p.id = "c" + Date.now().toString(36) + rand(1000); p.style = ui.style; p.made = new Date().toLocaleDateString();
      u.comicCount = (u.comicCount || 0) + 1; saveCurrentUser(u);
      ui.open = p; ui.tab = "pages"; ui.edit = false; ui.blank = false; save();
      render(); window.scrollTo(0, 0);
      earn(1, "⭐ +1 star for making a comic!"); earnBadge("comicmaker");
    },
    reroll() {
      const p = ui.open; if (!p || !p.recipe) return;
      if (p.edited && !confirm("This writes a brand-new version and replaces the changes you made. Carry on?")) return;
      const n = E.fromIdea(Object.assign({}, p.recipe, { style: p.style, seed: rand(1e9) }));
      n.id = p.id; n.style = p.style; n.made = p.made; n.recipe = p.recipe; ui.open = n; ui.edit = false; save(); render();
    },
    reopen(i) { const p = load()[i]; if (!p) return; ui.open = p; ui.tab = "pages"; ui.edit = false; ui.blank = false; render(); window.scrollTo(0, 0); },
    close() { ui.open = null; ui.edit = false; ui.msg = ""; render(); window.scrollTo(0, 0); },
    remove() { const p = ui.open; if (!p || !confirm("Delete \"" + p.title + "\"? This can't be undone.")) return; store(load().filter(x => x.id !== p.id)); ComicStudio.close(); },
    restyle(k) { ui.open.style = k; save(); render(); },
    tab(k) { ui.tab = k; if (k === "pages") ui.edit = false; render(); },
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
    cut(id) { const x = find(id); if (!x) return; if (x.s.beats.length === 1) { showToast("A scene needs at least one thing in it."); return; } x.s.beats.splice(x.i, 1); ui.open.edited = true; save(); render(); },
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
      const ok = () => showToast("📋 Copied!"), no = () => showToast("Copying is blocked here. Try Download instead.");
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(ComicStudio.text()).then(ok, no); else no();
    }
  };
})();
