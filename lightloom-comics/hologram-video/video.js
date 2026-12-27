// Light Loom's AI video studio. The page collects an idea, pictures and settings; the server (comics/api/art.php) checks
// them, takes the credits and passes the job to the chosen engine. Finished clips are kept in this browser, not on the site.
(function () {
  "use strict";
  const $ = id => document.getElementById(id), API = "/comics/api/art.php", ACCOUNT = "/comics/index.html#account";
  const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const plural = (n, w) => `${n} ${w}${n === 1 ? "" : "s"}`;
  const icon = d => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;
  const MODES = {
    video: ["Video", "M4 6h11v12H4zM15 10.5l5-3v9l-5-3"],
    effect: ["Effects", "M12 3l1.9 5.6L19.5 10.5l-5.6 1.9L12 18l-1.9-5.6L4.5 10.5l5.6-1.9zM19 16.5v4M17 18.5h4"],
    picture: ["Pictures", "M4 5h16v14H4zM4 16l5-5 4 4 3-3 4 4M15.5 9h.01"]
  };
  const CAMERAS = { still: "Still", push: "Push in", pull: "Pull back", left: "Pan left", right: "Pan right", up: "Tilt up", down: "Tilt down", orbit: "Orbit", crane: "Crane up", follow: "Follow", fly: "Fly through", crash: "Fast zoom" };
  const EFFECTS = {
    balloon: ["Balloon", "Puffs up and floats off"], clay: ["Clay", "Turns into a clay model"], holo: ["Hologram", "Becomes a figure of light"], globe: ["Snow globe", "The scene is inside glass"],
    popup: ["Pop-up book", "Folds into a paper page"], bloom: ["Bloom", "Flowers grow all around"], tiny: ["Tiny", "Shrinks among the grass"], space: ["To space", "The camera flies to orbit"],
    party: ["Party", "Confetti and a little dance"], gold: ["Gold", "Turns into a gold statue"], sea: ["Under the sea", "Water rises, fish swim in"], wings: ["Wings", "Grows wings and lifts off"]
  };
  const IDEAS = [
    { mode: "video", style: "hologram", camera: "orbit", shape: "1:1", what: "A small whale made of light swims in a slow circle through the dark, leaving a trail of sparks behind it." },
    { mode: "video", style: "toon3d", camera: "push", shape: "16:9", what: "A little robot waters a flower on a rooftop at sunrise. The flower opens and lights up the robot's face." },
    { mode: "video", style: "anime", camera: "follow", shape: "16:9", what: "A girl and her fox run along a sea wall while a huge bank of clouds rolls in behind them." },
    { mode: "video", style: "clay", camera: "still", shape: "16:9", seconds: 10, shots: ["A clay baker slides a small loaf into the oven and shuts the door.", "The loaf swells and lifts the roof right off the bakery.", "The baker waves from the top of the giant loaf as birds fly past."] },
    { mode: "video", style: "film", camera: "follow", shape: "9:16", what: "A paper boat races down a rain gutter past autumn leaves and shoots out into a wide river." },
    { mode: "video", style: "paper", camera: "crane", shape: "16:9", what: "A paper moon is pulled up over a paper city on strings, and every window lights up." }
  ];
  const HINT = { video: "A fox in a red scarf leaps between rooftops in the snow, then stops and looks up at the northern lights.", effect: "Optional. For example: it is a windy day and leaves blow past.", picture: "A lighthouse keeper's kitchen at night, a cat asleep on the windowsill, warm lamp light." };

  const S = Object.assign({ mode: "video", from: "words", multi: false, what: {}, shots: ["", ""], engine: "quick", quality: {}, seconds: 5, shape: "16:9", sound: true, camera: "", style: "", effect: "", ok: false }, read());
  const pics = { first: null, last: null, ref: null };      // { blob, url, w, h }
  let cfg = null, me = null, art = false, items = [], open = false, busy = false, msg = "", timer = 0, ideaAt = 0;
  function read() { try { return JSON.parse(localStorage.getItem("ll_video") || "{}") || {}; } catch (e) { return {}; } }
  function keep() { try { localStorage.setItem("ll_video", JSON.stringify(S)); } catch (e) { /* private window: nothing to do */ } }
  let tt; function toast(t) { const e = $("toast"); e.textContent = t; e.classList.add("show"); clearTimeout(tt); tt = setTimeout(() => e.classList.remove("show"), 3200); }

  // ---------- What is kept in this browser: the clips, and the pictures being used ----------
  let dbp; const db = () => dbp || (dbp = new Promise((ok, no) => { const r = indexedDB.open("ll_video", 1); r.onupgradeneeded = () => { r.result.createObjectStore("clips", { keyPath: "id" }); r.result.createObjectStore("desk"); }; r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); }));
  const inDb = (store, mode, f) => db().then(d => new Promise((ok, no) => { const t = d.transaction(store, mode), r = f(t.objectStore(store)); t.oncomplete = () => ok(r && r.result); t.onerror = t.onabort = () => no(t.error); }));
  const save = it => { const k = Object.assign({}, it); delete k.url; delete k.sure; return inDb("clips", "readwrite", s => s.put(k)).catch(() => { if (it.blob) toast("There is no room to keep this here. Download it before you leave."); }); };

  // ---------- Pictures: made small, and with nothing hidden inside them, before they go anywhere ----------
  function load(url) { return new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error("picture")); i.src = url; }); }
  function toJpeg(src, w, h) {
    const k = Math.min(1, 1536 / Math.max(w, h)), c = document.createElement("canvas"); c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(h * k));
    const x = c.getContext("2d"); x.fillStyle = "#fff"; x.fillRect(0, 0, c.width, c.height); x.imageSmoothingQuality = "high"; x.drawImage(src, 0, 0, c.width, c.height);
    return new Promise((ok, no) => c.toBlob(b => b ? ok({ blob: b, w: c.width, h: c.height }) : no(new Error("picture")), "image/jpeg", .9));
  }
  async function addPic(slot, blob) {
    const u = URL.createObjectURL(blob);
    try {
      const i = await load(u); if (Math.min(i.naturalWidth, i.naturalHeight) < 200) { toast("That picture is too small. Use one at least 300 pixels wide."); return false; }
      setPic(slot, await toJpeg(i, i.naturalWidth, i.naturalHeight)); return true;
    } catch (e) { toast("That file could not be opened as a picture."); return false; } finally { URL.revokeObjectURL(u); }
  }
  function setPic(slot, p) {
    if (pics[slot]) URL.revokeObjectURL(pics[slot].url);
    pics[slot] = p ? { blob: p.blob, w: p.w, h: p.h, url: URL.createObjectURL(p.blob) } : null;
    inDb("desk", "readwrite", s => p ? s.put({ blob: p.blob, w: p.w, h: p.h }, slot) : s.delete(slot)).catch(() => {});
  }
  const dataUrl = b => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = () => no(r.error); r.readAsDataURL(b); });

  // ---------- What this one costs ----------
  const eng = () => cfg.engines[S.engine] || Object.values(cfg.engines)[0];
  const qual = () => { const r = eng().rate, q = S.quality[S.engine]; return r[q] ? q : Object.keys(r)[0]; };
  const price = () => S.mode === "picture" ? cfg.cost.picture : Math.ceil(eng().rate[qual()] * S.seconds - .001);
  const have = () => me && me.art ? me.art.month + me.art.extra : 0;
  const withPic = () => S.mode === "effect" || S.mode === "video" && S.from === "picture";
  const shotsNow = () => S.multi && S.mode === "video" ? S.shots.map(s => s.trim()).filter(Boolean) : [];
  const textNow = () => S.multi && S.mode === "video" ? "" : (S.what[S.mode] || "").trim();

  // ---------- The form ----------
  const seg = (name, now, opts) => `<div class="vs-seg" role="group" aria-label="${name}">${opts.map(([v, l, act]) => `<button type="button" data-a="${act}" data-v="${esc(v)}" aria-pressed="${String(v) === String(now)}">${l}</button>`).join("")}</div>`;
  const ratio = s => { const [a, b] = s.split(":").map(Number), k = 15 / Math.max(a, b); return `<i style="width:${Math.max(5, a * k)}px;height:${Math.max(5, b * k)}px"></i>`; };
  function drop(slot, title, sub) {
    const p = pics[slot];
    return `<div class="vs-drop${p ? " has" : ""}" data-slot="${slot}">${p ? `<img src="${p.url}" alt="${title}"><button type="button" class="vs-x" data-a="unpic" data-v="${slot}" aria-label="Remove: ${title}">${icon("M6 6l12 12M18 6L6 18")}</button><span>${title}</span>`
      : `<label><input type="file" accept="image/*" data-file="${slot}">${icon("M12 16V5M7.5 9.5L12 5l4.5 4.5M5 19h14")}<b>${title}</b><small>${sub}</small></label>`}</div>`;
  }
  function pictureBox() {
    if (S.mode === "effect") return `<div class="vs-block"><h2>Picture</h2><div class="vs-drops one">${drop("first", "Your picture", "Choose, drop or paste one")}</div></div>`;
    if (S.mode === "picture") return `<div class="vs-block"><h2>Start from a picture <small>Optional</small></h2><div class="vs-drops one">${drop("ref", "Your picture", "The new one is made from it")}</div></div>`;
    if (S.from !== "picture") return "";
    const end = eng().end;
    return `<div class="vs-block"><div class="vs-drops">${drop("first", "First picture", "Choose, drop or paste one")}${end ? drop("last", "Last picture", "Optional. The clip ends on it") : `<p class="vs-no">${esc(eng().name)} starts from a picture but cannot finish on one. Pick another engine to use a last picture.</p>`}</div>${pics.first && pics.last && end ? `<button type="button" class="vs-text" data-a="swap">Swap them</button>` : ""}</div>`;
  }
  function wordsBox() {
    const m = S.mode;
    if (m === "video" && S.multi) return `<div class="vs-block"><div class="vs-h"><h2>Storyboard</h2><button type="button" class="vs-text" data-a="multi" data-v="">Use one shot</button></div>
      <ol class="vs-shots">${S.shots.map((s, i) => `<li><label for="shot${i}">Shot ${i + 1}</label><textarea id="shot${i}" data-shot="${i}" rows="2" maxlength="600" placeholder="${["What we see first", "Then what happens", "And after that", "How it ends"][i]}">${esc(s)}</textarea>${S.shots.length > 2 ? `<button type="button" class="vs-x" data-a="unshot" data-v="${i}" aria-label="Remove shot ${i + 1}">${icon("M6 6l12 12M18 6L6 18")}</button>` : ""}</li>`).join("")}</ol>
      ${S.shots.length < 4 ? `<button type="button" class="vs-text" data-a="shot">Add a shot</button>` : ""}<p class="vs-hint">The shots share the ${S.seconds} seconds and cut from one to the next.</p></div>`;
    const t = S.what[m] || "", l = m === "effect" ? "Anything to add?" : m === "picture" ? "What is in the picture?" : "What happens?";
    return `<div class="vs-block"><div class="vs-h"><h2><label for="what">${l}</label></h2>${m === "video" ? `<button type="button" class="vs-text" data-a="multi" data-v="1">Use a storyboard</button>` : ""}</div>
      <textarea id="what" rows="${m === "effect" ? 2 : 5}" maxlength="2500" placeholder="${esc(HINT[m])}">${esc(t)}</textarea>${m === "video" ? `<p class="vs-hint">Say who, what they do and where. Put spoken words in quotation marks. <button type="button" class="vs-text" data-a="idea">Give me an idea</button></p>` : ""}</div>`;
  }
  function engineBox() {
    const e = eng();
    return `<div class="vs-block"><h2 id="eng-h">Engine</h2><button type="button" class="vs-eng" data-a="engines" aria-expanded="${open}" aria-controls="engs"><span><b>${esc(e.name)}</b><small>${esc(e.about)}, by ${esc(e.by)}</small></span>${icon(open ? "M6 15l6-6 6 6" : "M6 9l6 6 6-6")}</button>
      <div id="engs" class="vs-engs" ${open ? "" : "hidden"}>${Object.entries(cfg.engines).map(([k, x]) => `<button type="button" data-a="engine" data-v="${k}" aria-pressed="${k === S.engine}"><span><b>${esc(x.name)}</b><small>${esc(x.about)}, by ${esc(x.by)}</small></span><em>${Math.ceil(Object.values(x.rate)[0] * 5 - .001)}<small>credits for 5 s</small></em></button>`).join("")}</div></div>`;
  }
  const tiles = (name, act, now, list) => `<div class="vs-block"><div class="vs-h"><h2>${name}</h2>${now ? `<button type="button" class="vs-text" data-a="${act}" data-v="">Clear</button>` : `<small>Optional</small>`}</div><div class="vs-tiles">${list}</div></div>`;
  function cameraBox() {
    const st = S.style || "film";
    return tiles("Camera", "camera", S.camera, Object.entries(CAMERAS).map(([k, n]) => `<button type="button" class="vs-tile" data-a="camera" data-v="${k}" aria-pressed="${k === S.camera}"><span class="pic cam-${k}"><span class="mv">${Scenes.draw(st === "pixel" ? "toon3d" : st)}</span></span>${n}</button>`).join(""));
  }
  const styleBox = () => tiles("Style", "style", S.style, Object.entries(Scenes.LOOK).map(([k, l]) => `<button type="button" class="vs-tile" data-a="style" data-v="${k}" aria-pressed="${k === S.style}"><span class="pic">${Scenes.draw(k)}</span>${l.n}</button>`).join(""));
  const effectBox = () => `<div class="vs-block"><h2>Effect</h2><div class="vs-fx">${Object.entries(EFFECTS).map(([k, [n, d]]) => `<button type="button" data-a="effect" data-v="${k}" aria-pressed="${k === S.effect}"><b>${n}</b><small>${d}</small></button>`).join("")}</div></div>`;
  function setBox() {
    const e = eng(), pic = withPic() || S.mode === "picture" && false;
    return `<div class="vs-block vs-set">${S.mode === "picture" ? "" : `<div><h2>Length</h2>${seg("Length", S.seconds, cfg.seconds.map(n => [n, n + " s", "seconds"]))}</div>
      <div><h2>Quality</h2>${seg("Quality", qual(), Object.keys(e.rate).map(q => [q, q.toLowerCase(), "quality"]))}</div>`}
      <div class="wide"><h2>Shape</h2>${pic ? `<p class="vs-hint">Follows your picture.</p>` : `<div class="vs-seg vs-shape" role="group" aria-label="Shape">${cfg.shapes.map(s => `<button type="button" data-a="shape" data-v="${s}" aria-pressed="${s === S.shape}">${ratio(s)}${s}</button>`).join("")}</div>`}</div>
      ${S.mode === "picture" ? "" : `<div class="wide">${e.sound === "always" ? `<p class="vs-hint">${esc(e.name)} always adds sound.</p>` : `<label class="tick"><input type="checkbox" data-c="sound" ${S.sound ? "checked" : ""}><span>Add sound to match</span></label>`}</div>`}</div>`;
  }
  function form() {
    const f = document.activeElement, id = f && f.id && $("fields").contains(f) ? f.id : "", key = f && f.dataset && f.dataset.a ? [f.dataset.a, f.dataset.v] : null;
    $("rail").innerHTML = Object.entries(MODES).map(([k, [n, d]]) => `<button type="button" data-a="mode" data-v="${k}" aria-pressed="${k === S.mode}">${icon(d)}${n}</button>`).join("") + `<a href="/hologram/">${icon("M12 3l8 4.5v9L12 21l-8-4.5v-9zM4 7.5l8 4.5 8-4.5M12 12v9")}Hologram</a>`;
    $("title").textContent = { video: "AI video", effect: "Effects", picture: "AI pictures" }[S.mode];
    $("fields").innerHTML = (S.mode === "video" ? seg("Start from", S.from, [["words", "From words", "from"], ["picture", "From a picture", "from"]]) : "") + pictureBox() + (S.mode === "effect" ? effectBox() : "") + wordsBox()
      + (S.mode === "picture" ? styleBox() : engineBox() + (S.mode === "video" ? cameraBox() + styleBox() : "")) + setBox();
    Scenes.pixels($("fields")); go(); keep();
    const again = id ? $(id) : key ? [...document.querySelectorAll(`#form [data-a="${key[0]}"],#rail [data-a="${key[0]}"]`)].find(b => (b.dataset.v || "") === (key[1] || "")) : null; if (again) again.focus({ preventScroll: true });
  }
  /** Why the button cannot be pressed yet, or an empty string. */
  function missing() {
    if (withPic() && !pics.first) return S.mode === "effect" ? "Add a picture first." : "Add a first picture.";
    if (S.mode === "effect") return S.effect ? "" : "Choose an effect.";
    return textNow() || shotsNow().length ? "" : S.mode === "picture" ? "Describe the picture first." : "Describe what happens first.";
  }
  function go() {
    const n = price(), what = S.mode === "picture" ? "Make the picture" : "Make the clip", w = $("who");
    if (me) { w.textContent = art || have() ? plural(have(), "credit") : "Account"; w.href = ACCOUNT; } else if (art) { w.textContent = "Sign in"; w.href = ACCOUNT; } else { w.textContent = "Plans"; w.href = "/comics/index.html#plans"; }
    const free = S.mode === "video" ? `<button type="button" class="btn" data-a="preview">Preview the camera, free</button>` : "";
    let main, note = "";
    if (!art) { main = `<button type="button" class="btn btn-primary" disabled>Opening soon</button>`; note = "AI video is not open yet. Plan your clip now and this page will remember it."; }
    else if (!me) { main = `<a class="btn btn-primary" href="${ACCOUNT}">Sign in to make it</a>`; note = `This one costs ${plural(n, "credit")}.`; }
    else if (have() < n) { main = `<a class="btn btn-primary" href="${ACCOUNT}">Get more credits</a>`; note = `This one costs ${plural(n, "credit")} and you have ${have()}.`; }
    else main = `<button type="submit" class="btn btn-primary" ${busy ? "disabled" : ""}>${busy ? "Checking your idea..." : `${what} · ${plural(n, "credit")}`}</button>`;
    const ask = art && me ? `<label class="tick"><input type="checkbox" data-c="ok" ${S.ok ? "checked" : ""}><span>These words and pictures are mine to use, and no real person is in them. They are sent to Anthropic and fal.ai to make this. <a href="/comics/privacy.html" target="_blank" rel="noopener">Privacy</a></span></label>` : "";
    $("go").innerHTML = (msg ? `<p class="error-msg" role="alert">${esc(msg)}</p>` : "") + ask + (note ? `<p class="vs-hint">${note}</p>` : "") + `<div class="vs-acts">${main}${free}</div>`;
  }

  // ---------- Making one ----------
  async function make() {
    if (busy || !art || !me) return;
    msg = missing(); if (!msg && !S.ok) msg = "Please tick the box to agree first."; if (msg) { go(); return; }
    const video = S.mode !== "picture", list = S.mode === "picture" ? [pics.ref] : withPic() ? [pics.first, S.mode === "video" && eng().end ? pics.last : null] : [], use = list.filter(Boolean);
    const ask = { mode: S.mode, from: S.from, multi: S.multi && S.mode === "video", what: textNow(), shots: shotsNow(), engine: S.engine, quality: qual(), seconds: S.seconds, shape: S.shape, sound: S.sound, camera: S.mode === "video" ? S.camera : "", style: S.mode === "effect" ? "" : S.style, effect: S.mode === "effect" ? S.effect : "" };
    busy = true; go(); let r;
    try {
      const pictures = await Promise.all(use.map(p => dataUrl(p.blob)));
      r = await post({ do: "paint", kind: video ? "video" : "picture", engine: ask.engine, quality: ask.quality, seconds: ask.seconds, shape: ask.shape, sound: ask.sound, what: ask.what, shots: ask.shots, camera: ask.camera, style: ask.style, effect: ask.effect, pictures, cost: price(), agreed: true });
    } catch (e) { r = { message: "That did not get through. Check your connection and try again." }; }
    busy = false; if (typeof r.left === "number" && me) me.art = { of: me.art.of, month: 0, extra: r.left };
    if (!r.id) { msg = r.message || "Something went wrong. Please try again."; if (r.error === "signin") me = null; if (r.error === "price" || r.error === "off") await settings(); go(); return; }
    msg = ""; const it = { id: r.id, t: Date.now(), kind: video ? "video" : "picture", state: "wait", ask, cost: r.cost, words: r.words || "", from: use[0] ? use[0].blob : null, box: use[0] ? [use[0].w, use[0].h] : ask.shape.split(":").map(Number) };
    items.unshift(it); await save(it); go(); feed(); watch(); if (matchMedia("(max-width:1040px)").matches) $("feed").scrollIntoView({ behavior: "smooth" });
  }
  const post = b => fetch(API, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(b) }).then(r => r.json());
  function watch() {
    clearTimeout(timer); const w = items.filter(i => i.state === "wait"); if (!w.length || !me) return;
    timer = setTimeout(async () => { await Promise.all(w.map(look)); watch(); }, Date.now() - w[0].t < 180000 ? 4000 : 12000);
  }
  async function look(it) {
    let r; try { r = await post({ do: "check", id: it.id }); } catch (e) { return; }
    if (typeof r.left === "number" && me) me.art = { of: me.art.of, month: 0, extra: r.left };
    if (r.error === "gone") { it.state = "failed"; it.msg = r.message; }
    else if (r.state === "failed") { it.state = "failed"; it.msg = r.message; }
    else if (r.state === "done") { it.state = "done"; await fetchClip(it); }
    else return;
    if (!items.includes(it)) return; await save(it); go(); feed();
  }
  async function fetchClip(it) {
    it.msg = "";
    try { const r = await fetch(API + "?file=" + it.id); if (!r.ok) throw r; const b = await r.blob(); if (!b.size) throw 0; it.blob = new Blob([b], { type: it.kind === "video" ? "video/mp4" : b.type }); }
    catch (e) { it.msg = "It is finished, but it could not be collected. Try again within two hours of making it."; }
  }

  // ---------- The clips ----------
  const urlOf = it => it.url || (it.url = it.blob ? URL.createObjectURL(it.blob) : "");
  const nameOf = it => it.ask.what || it.ask.shots.join(" ") || (EFFECTS[it.ask.effect] || ["Clip"])[0];
  const file = it => (nameOf(it).toLowerCase().replace(/[^a-z0-9]+/g, "-").split("-").slice(0, 6).join("-").replace(/^-|-$/g, "") || "clip") + (it.kind === "video" ? ".mp4" : (it.blob.type === "image/jpeg" ? ".jpg" : it.blob.type === "image/webp" ? ".webp" : ".png"));
  function facts(it) {
    const a = it.ask, e = cfg && cfg.engines[a.engine]; return [it.kind === "video" ? (e ? e.name : a.engine) : "Picture", it.kind === "video" ? a.seconds + " s" : "", it.kind === "video" ? a.quality.toLowerCase() : "", it.from ? "" : a.shape, a.style && Scenes.LOOK[a.style] ? Scenes.LOOK[a.style].n.replace("&amp;", "and") : "", CAMERAS[a.camera] || "", a.effect ? EFFECTS[a.effect][0] : ""].filter(Boolean).join(", ");
  }
  const act = (a, id, l, more) => `<button type="button" class="btn" data-a="${a}" data-v="${id}" ${more || ""}>${l}</button>`;
  function card(it) {
    const [w, h] = it.box, tall = h > w, shape = `style="aspect-ratio:${w}/${h}"`, u = urlOf(it), sharing = u && navigator.canShare && navigator.canShare({ files: [new File([it.blob], file(it), { type: it.blob.type })] });
    const top = it.state === "wait" ? `<div class="vs-media wait" ${shape}>${it.from ? `<img src="${it.fromUrl || (it.fromUrl = URL.createObjectURL(it.from))}" alt="">` : ""}<p><b>Making it<span data-since="${it.t}"></span></b>${it.kind === "video" ? "A clip can take a few minutes." : "A picture takes a moment."} You can leave and come back on this device within two hours.</p></div>`
      : u ? `<div class="vs-media" ${shape}>${it.kind === "video" ? `<video src="${u}" controls loop playsinline preload="metadata"></video>` : `<img src="${u}" alt="${esc(nameOf(it))}">`}</div>`
      : `<div class="vs-media none"><p>${esc(it.msg || "This one could not be made.")}</p></div>`;
    const more = it.state === "wait" ? "" : (u ? `<a class="btn" href="${u}" download="${esc(file(it))}">Download</a>${sharing ? act("share", it.id, "Share") : ""}${it.kind === "video" ? act("extend", it.id, "Carry on from the end") + act("holo", it.id, "Show as hologram") : act("animate", it.id, "Make it move")}` : it.state === "done" ? act("collect", it.id, "Collect it again") : "")
      + act("again", it.id, u ? "Use these settings" : "Try again") + act("bin", it.id, it.sure ? "Delete for good?" : "Delete");
    return `<article class="vs-card${tall ? " tall" : ""}" id="c-${it.id}">${top}<div class="vs-info"><p class="vs-name">${esc(nameOf(it))}</p><p class="vs-facts">${esc(facts(it))}</p>${it.words ? `<details><summary>What the engine was told</summary><p>${esc(it.words)}</p></details>` : ""}<div class="vs-acts">${more}</div></div></article>`;
  }
  function start() {
    return `<div class="vs-start"><h2>Type it, or bring a picture to life</h2><p>Choose the engine, the camera and the look, and your clip appears here with its sound. Start from one of these, or write your own.</p>
      <div class="vs-ideas">${IDEAS.map((d, i) => `<button type="button" data-a="try" data-v="${i}"><span class="pic cam-${d.camera}"><span class="mv">${Scenes.draw(d.style)}</span></span><b>${Scenes.LOOK[d.style].n}, ${CAMERAS[d.camera].toLowerCase()}</b><span>${esc(d.what || d.shots.map((s, n) => `${n + 1}. ${s}`).join(" "))}</span></button>`).join("")}</div>
      <p class="vs-hint">The drawings show each style and camera move. They are not clips from an engine.</p></div>`;
  }
  let shown = "";
  function feed() {
    const box = $("feed"); if (!items.length) { box.innerHTML = start(); Scenes.pixels(box); shown = ""; return; }
    if (!shown) { box.innerHTML = `<h2>Your clips</h2><p class="vs-hint">Kept in this browser only. Download the ones you want to keep.</p><div id="cards" class="vs-cards"></div>`; shown = "y"; }
    const cards = $("cards"), old = new Map([...cards.children].map(c => [c.id, c]));      // a playing clip is left alone
    items.forEach((it, i) => {
      const html = card(it); let c = old.get("c-" + it.id); old.delete("c-" + it.id);
      if (!c || c.dataset.h !== html) { const t = document.createElement("template"); t.innerHTML = html; const n = t.content.firstElementChild, v = c && c.querySelector("video"), nv = n.querySelector("video"); n.dataset.h = html; if (v && nv && v.src === nv.src) nv.replaceWith(v); if (c) c.replaceWith(n); c = n; }
      if (cards.children[i] !== c) cards.insertBefore(c, cards.children[i] || null);
    });
    old.forEach(c => c.remove()); tick();
  }
  function tick() { document.querySelectorAll("[data-since]").forEach(e => { const s = Math.max(0, Math.round((Date.now() - e.dataset.since) / 1000)); e.textContent = `, ${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`; }); }
  setInterval(tick, 1000);
  async function lastFrame(it) {
    const v = document.createElement("video"); v.muted = true; v.playsInline = true; v.src = urlOf(it);
    await new Promise((ok, no) => { v.onloadeddata = ok; v.onerror = () => no(new Error("clip")); setTimeout(() => no(new Error("slow")), 9000); });
    await new Promise(ok => { v.onseeked = ok; v.currentTime = Math.max(0, v.duration - .06); setTimeout(ok, 4000); }); return toJpeg(v, v.videoWidth, v.videoHeight);
  }
  const toForm = () => { form(); $("form").scrollTo({ top: 0 }); if (matchMedia("(max-width:1040px)").matches) $("form").scrollIntoView({ behavior: "smooth" }); };
  function take(a) {
    S.mode = a.mode; S.from = a.from || "words"; S.multi = !!(a.multi || a.shots && a.shots.length); if (S.multi) S.shots = a.shots.concat(["", ""]).slice(0, Math.max(2, a.shots.length)); else S.what[a.mode] = a.what || "";
    ["engine", "seconds", "shape", "sound"].forEach(k => { if (a[k] !== undefined) S[k] = a[k]; }); ["camera", "style", "effect"].forEach(k => S[k] = a[k] || ""); if (a.quality) S.quality[a.engine] = a.quality; msg = "";
  }

  // ---------- Two ways to look: the free camera preview, and the four-sided view for a hologram pyramid ----------
  const view = $("view"); let raf = 0;
  function show(html, cls) { view.className = "vs-view " + (cls || ""); view.innerHTML = html + `<button type="button" class="btn vs-close" data-a="close">Close</button>`; if (!view.open) view.showModal(); }
  view.addEventListener("close", () => { cancelAnimationFrame(raf); view.innerHTML = ""; if (document.fullscreenElement) document.exitFullscreen().catch(() => {}); });
  function preview() {
    const p = S.from === "picture" ? pics.first : null, l = p && eng().end ? pics.last : null, [w, h] = p ? [p.w, p.h] : S.shape.split(":").map(Number), k = S.camera || "still";
    show(`<div class="vs-pre" style="aspect-ratio:${w}/${h};--w:${w / h}"><div class="cam-${k} play" style="--t:${S.seconds}s"><div class="mv">${p ? `<img src="${p.url}" alt="">` : Scenes.draw(S.style || "film")}</div></div>${l ? `<img class="end" src="${l.url}" alt="" style="--t:${S.seconds}s">` : ""}</div>
      <p><b>${S.camera ? CAMERAS[k] : "No camera move chosen"}, ${S.seconds} seconds.</b> ${p ? "This moves the camera over your picture." : "This moves the camera over a drawing."} The engine adds everything that happens in it.</p><button type="button" class="btn" data-a="preview">Play again</button>`, "pre"); Scenes.pixels(view);
  }
  function pyramid(it) {
    let flip = false; show(`<canvas width="1080" height="1080" aria-label="The clip four times, facing outwards"></canvas><div class="vs-tip"><p>Lay the screen flat, turn the lights down and stand a clear pyramid in the middle, narrow end down.</p><button type="button" class="btn" data-a="full">Full screen</button><button type="button" class="btn" data-a="flip">Narrow end up</button></div>`, "holo");
    const c = view.querySelector("canvas"), x = c.getContext("2d"), v = document.createElement("video"); v.src = urlOf(it); v.loop = true; v.playsInline = true; v.play().catch(() => { v.muted = true; v.play().catch(() => {}); });
    view.onflip = () => { flip = !flip; view.querySelector('[data-a="flip"]').textContent = flip ? "Narrow end down" : "Narrow end up"; };
    const one = document.createElement("canvas"), y = one.getContext("2d");
    (function step() {
      if (!view.open || !c.isConnected) { v.pause(); v.removeAttribute("src"); return; } raf = requestAnimationFrame(step); if (v.readyState < 2) return;
      const N = 1080, gap = N * .11, room = N / 2 - gap, k = Math.min(room / v.videoHeight, room * 1.25 / v.videoWidth), w = v.videoWidth * k, h = v.videoHeight * k;
      if (one.width !== Math.round(w)) { one.width = Math.round(w); one.height = Math.round(h); }
      y.globalCompositeOperation = "source-over"; y.drawImage(v, 0, 0, one.width, one.height); y.globalCompositeOperation = "destination-in"; y.save(); y.translate(one.width / 2, one.height / 2); y.scale(one.width / 2, one.height / 2);
      const g = y.createRadialGradient(0, 0, .55, 0, 0, 1); g.addColorStop(0, "#000"); g.addColorStop(1, "transparent"); y.fillStyle = g; y.fillRect(-1, -1, 2, 2); y.restore();      // no hard edges in the glass
      x.fillStyle = "#000"; x.fillRect(0, 0, N, N);
      for (let i = 0; i < 4; i++) { x.save(); x.translate(N / 2, N / 2); x.rotate(i * Math.PI / 2); x.beginPath(); x.moveTo(0, 0); x.lineTo(-N / 2, -N / 2); x.lineTo(N / 2, -N / 2); x.clip(); x.scale(-1, 1); if (flip) { x.translate(0, -(gap + h / 2)); x.scale(1, -1); x.drawImage(one, -w / 2, -h / 2, w, h); } else x.drawImage(one, -w / 2, -gap - h, w, h); x.restore(); }
    })();
  }

  // ---------- Buttons and typing ----------
  const by = id => items.find(i => i.id === id);
  const DO = {
    mode(v) { S.mode = v; msg = ""; form(); }, from(v) { S.from = v; msg = ""; form(); }, multi(v) { S.multi = !!v; if (v && !S.shots[0] && S.what.video) S.shots[0] = S.what.video.slice(0, 600); form(); const t = $(v ? "shot0" : "what"); if (t) t.focus({ preventScroll: true }); },
    shot() { S.shots.push(""); form(); $("shot" + (S.shots.length - 1)).focus({ preventScroll: true }); }, unshot(v) { S.shots.splice(+v, 1); form(); },
    engines() { open = !open; form(); }, engine(v) { S.engine = v; open = false; form(); document.querySelector('[data-a="engines"]').focus({ preventScroll: true }); },
    camera(v) { S.camera = S.camera === v ? "" : v; form(); }, style(v) { S.style = S.style === v ? "" : v; form(); }, effect(v) { S.effect = v; msg = ""; form(); },
    seconds(v) { S.seconds = +v; form(); }, quality(v) { S.quality[S.engine] = v; form(); }, shape(v) { S.shape = v; form(); },
    unpic(v) { setPic(v, null); form(); }, swap() { const a = pics.first, b = pics.last; setPic("first", b); setPic("last", a); form(); },
    idea() { const L = IDEAS.filter(d => d.what), d = L[ideaAt++ % L.length]; S.what.video = d.what; S.camera = d.camera; S.style = d.style; form(); }, try(v) { take(Object.assign({}, IDEAS[+v])); toForm(); toast("Added to the form. Change anything you like."); },
    preview, close() { view.close(); }, full() { if (document.fullscreenElement) document.exitFullscreen(); else if (view.requestFullscreen) view.requestFullscreen().catch(() => {}); }, flip() { if (view.onflip) view.onflip(); },
    holo(v) { document.querySelectorAll(".vs-card video").forEach(e => e.pause()); pyramid(by(v)); },
    async extend(v) { const it = by(v); try { setPic("first", await lastFrame(it)); } catch (e) { toast("The last picture could not be read from that clip."); return; } setPic("last", null); take(Object.assign({}, it.ask, { mode: "video", from: "picture", what: "", shots: [], multi: false, effect: "" })); toForm(); $("what").focus({ preventScroll: true }); toast("Now say what happens next."); },
    async animate(v) { if (await addPic("first", by(v).blob)) { S.mode = "video"; S.from = "picture"; S.what.video = ""; S.multi = false; toForm(); $("what").focus({ preventScroll: true }); } },
    async again(v) { const it = by(v), a = it.ask; take(a); if (it.from) { await addPic(a.mode === "picture" ? "ref" : "first", it.from); } toForm(); },
    async collect(v) { const it = by(v); await fetchClip(it); await save(it); feed(); },
    async share(v) { const it = by(v); try { await navigator.share({ files: [new File([it.blob], file(it), { type: it.blob.type })] }); } catch (e) { /* closed without sharing */ } },
    bin(v) { const it = by(v); if (!it.sure) { it.sure = true; feed(); setTimeout(() => { it.sure = false; if (items.includes(it)) feed(); }, 4000); return; } items = items.filter(i => i !== it); if (it.url) URL.revokeObjectURL(it.url); inDb("clips", "readwrite", s => s.delete(v)).catch(() => {}); feed(); }
  };
  document.addEventListener("click", e => { const b = e.target.closest("[data-a]"); if (b && DO[b.dataset.a]) { e.preventDefault(); DO[b.dataset.a](b.dataset.v || ""); } });
  document.addEventListener("input", e => { const t = e.target; if (t.id === "what") S.what[S.mode] = t.value; else if (t.dataset.shot) S.shots[+t.dataset.shot] = t.value; else return; if (msg) { msg = ""; go(); } keep(); });
  document.addEventListener("change", async e => { const t = e.target; if (t.dataset.c) { S[t.dataset.c] = t.checked; keep(); if (msg) { msg = ""; go(); } } else if (t.dataset.file && t.files[0]) { if (await addPic(t.dataset.file, t.files[0])) msg = ""; form(); } });
  $("form").addEventListener("submit", e => { e.preventDefault(); make(); });
  document.addEventListener("paste", async e => { const f = [...(e.clipboardData ? e.clipboardData.files : [])].find(f => f.type.startsWith("image/")); if (!f) return; e.preventDefault(); if (S.mode === "video") S.from = "picture"; const slot = S.mode === "picture" ? "ref" : S.mode === "video" && pics.first && !pics.last && eng().end ? "last" : "first"; if (await addPic(slot, f)) form(); });
  const over = (e, on) => { const d = e.target.closest && e.target.closest(".vs-drop"); if (d) d.classList.toggle("over", on); return d; };
  document.addEventListener("dragover", e => { if (e.dataTransfer && [...e.dataTransfer.types].includes("Files")) { e.preventDefault(); over(e, true); } });
  document.addEventListener("dragleave", e => over(e, false));
  document.addEventListener("drop", async e => { const f = e.dataTransfer && e.dataTransfer.files[0]; if (!f) return; e.preventDefault(); const d = over(e, false); if (d && await addPic(d.dataset.slot, f)) form(); });
  addEventListener("pageshow", e => { if (e.persisted) account().then(() => { if (cfg) go(); watch(); }); });

  // ---------- Opening ----------
  const settings = () => fetch(API, { cache: "no-store" }).then(r => r.json()).then(d => { if (d.engines) { cfg = d; art = !!d.ready; } });
  const account = () => fetch("/comics/api/account.php", { cache: "no-store" }).then(r => r.json()).then(d => { me = d.member || null; }).catch(() => {});
  (async function begin() {
    await Promise.all([settings().catch(() => {}), account(), inDb("clips", "readonly", s => s.getAll()).then(l => { items = l.sort((a, b) => b.t - a.t); }).catch(() => {}),
      ...Object.keys(pics).map(k => inDb("desk", "readonly", s => s.get(k)).then(p => { if (p) pics[k] = Object.assign(p, { url: URL.createObjectURL(p.blob) }); }).catch(() => {}))]);
    if (!cfg) { $("fields").innerHTML = `<p class="error-msg">The studio could not reach the server. Check your connection and reload the page.</p>`; feed(); return; }
    if (!cfg.engines[S.engine]) S.engine = Object.keys(cfg.engines)[0]; if (!cfg.seconds.includes(S.seconds)) S.seconds = cfg.seconds[0]; if (!cfg.shapes.includes(S.shape)) S.shape = cfg.shapes[0]; if (!MODES[S.mode]) S.mode = "video";
    const want = new URLSearchParams(location.search).get("make"); if (MODES[want]) S.mode = want;
    form(); feed(); watch();
  })();
})();
