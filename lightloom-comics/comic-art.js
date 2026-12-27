// Light Loom Comics: painted panels. The drawn panel is the rough: the server (api/art.php) checks the words and has it
// painted in the chosen style. Every character is painted once on their own first, and that design goes along with
// each panel, so they keep the same face and clothes. Pictures and clips are kept in this browser with the comic.
const ComicArt = (function () {
  "use strict";
  const API = "api/art.php", B = ComicBook, E = ComicEngine;
  let cost = null, run = null, msg = "", agreed = false, asked = false; const urls = new Map();
  try { agreed = localStorage.getItem("ll_art_ok") === "1"; } catch (e) { /* private window */ }
  const el = id => document.getElementById(id), on = () => typeof Account !== "undefined" && Account.art(), plural = (n, w) => `${n} ${w}${n === 1 ? "" : "s"}`;
  const list = a => a.join(", ").replace(/, ([^,]*)$/, " and $1"), sleep = ms => new Promise(r => setTimeout(r, ms));
  const mine = p => p.art || (p.art = { sheets: {}, jobs: {} }), isOpen = p => ComicStudio._ui.open === p;
  const post = b => fetch(API, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(b) }).then(r => r.json(), () => ({ error: "net" })).catch(() => ({ error: "net" }));
  const typing = () => { const a = document.activeElement; return !!a && /^(TEXTAREA|SELECT|INPUT)$/.test(a.tagName) && a.type !== "checkbox" && !!a.closest("#bk-side"); };
  const side = p => { const s = ComicPages._state(); if (s && s.p === p && !typing()) ComicPages._do.side(); };      // never while somebody is typing
  const jpeg = c => new Promise((ok, no) => { const k = Math.min(1, 1400 / Math.max(c.width, c.height)), d = document.createElement("canvas"); d.width = Math.round(c.width * k); d.height = Math.round(c.height * k); const x = d.getContext("2d"); x.fillStyle = "#fff"; x.fillRect(0, 0, d.width, d.height); x.imageSmoothingQuality = "high"; x.drawImage(c, 0, 0, d.width, d.height); try { ok(d.toDataURL("image/jpeg", .86)); } catch (e) { no(e); } });
  const toCanvas = async blob => { const u = URL.createObjectURL(blob); try { const i = new Image(); await new Promise((ok, no) => { i.onload = ok; i.onerror = () => no(new Error("picture")); i.src = u; }); const c = document.createElement("canvas"); c.width = i.naturalWidth; c.height = i.naturalHeight; c.getContext("2d").drawImage(i, 0, 0); return c; } finally { URL.revokeObjectURL(u); } };

  // ---------- What there is to paint ----------
  const person = (p, name) => p.cast.find(c => c.name === name) || { name, kind: "", look: "" };
  const design = (p, name) => { const c = person(p, name); return JSON.stringify([E.artStyle(p.style), p.faces, c.kind, c.face, c.shape, c.look]); };      // change any of these and the character is painted afresh
  const sheet = (p, name) => { const s = mine(p).sheets[name]; return s && s.key === design(p, name) ? s.id : ""; };
  const face = (p, c) => { const k = ComicFaces.of(p, c); return typeof k === "string" ? k : ""; };
  const need = (p, panels) => [...new Set(panels.flatMap(g => g.pn.who))].filter(n => !sheet(p, n));
  const todo = p => { const S = ComicPages._state(); return S ? S.pages.flatMap(pg => pg.panels).filter(g => !B.get(p, "panels", g.id).pic) : []; };
  const doing = pn => { const a = pn.beats.filter(b => b.t === "action").map(b => b.text), l = pn.beats.filter(b => b.t === "line" && b.who); return a.length ? a : l.map(b => `${b.who} ${{ shouts: "shouts", whispers: "whispers", thinks: "is deep in thought" }[b.how] || "is talking"}.`); };
  const notes = (p, g) => ({ what: [...doing(g.pn), ...g.pn.beats.filter(b => b.t === "caption").map(b => b.text)].filter(Boolean).join(" ").slice(0, 700), shot: g.pn.shot, mood: g.pn.mood, place: g.scene.label || g.scene.place || "", time: g.scene.time || "" });

  // ---------- One job: ask, wait, collect ----------
  const stopped = () => Object.assign(new Error("stopped"), { quiet: true });
  async function ask(p, slot, body) {
    if (!isOpen(p)) throw stopped(); const jobs = mine(p).jobs;
    const r = await post(Object.assign({ do: "paint", agreed: true, style: E.artStyle(p.style) }, body));
    if (!r.id) throw new Error(r.message || "That did not get through. Check your connection and try again.");
    jobs[slot] = { id: r.id, t: Date.now(), look: body.look || "clean" }; if (isOpen(p)) ComicStudio.keepNow(); Account.refresh(); return collect(p, slot);
  }
  async function collect(p, slot) {      // a job that was started before the page was closed is picked up here too
    const j = mine(p).jobs[slot]; const end = () => { delete mine(p).jobs[slot]; if (isOpen(p)) ComicStudio.keepNow(); };
    for (;;) {
      if (!isOpen(p)) throw stopped();
      const r = await post({ do: "check", id: j.id });
      if (r.state === "failed" || r.error === "gone") { end(); Account.refresh(); throw new Error(r.message); }
      if (r.error === "signin") throw new Error(r.message);
      if (r.state === "done") {
        for (let i = 0; i < 3; i++) { const f = await fetch(API + "?file=" + j.id).then(x => x.ok ? x.blob() : null, () => null); if (f && f.size) { return { blob: f, look: j.look, end }; } await sleep(1500); }
        throw new Error("It is finished, but it could not be collected. Open this comic again within two hours to try once more.");
      }
      await sleep(Date.now() - j.t < 120000 ? 3000 : 9000);
    }
  }
  async function keep(p, slot, r) {
    const [kind, key] = [slot.slice(0, slot.indexOf(":")), slot.slice(slot.indexOf(":") + 1)], id = `${p.id}:${kind}:${key}:${Date.now().toString(36)}`;
    if (kind === "sheet") { await B.keepBlob(id, r.blob); mine(p).sheets[key] = { id, key: r.key || design(p, key) }; }
    else {
      const S = ComicPages._state(), n = isNaN(key) ? key : +key;
      if (kind === "clip") { await B.keepBlob(id, r.blob); B.put(p, "panels", n, { clip: id }); }
      else { const pic = await B.addPicture(p, key, r.blob); if (S && S.p === p) ComicPages._do.mark(); B.put(p, "panels", n, { pic, painted: r.look, zoom: undefined, dx: undefined, dy: undefined }); if (S && S.p === p) { const i = S.pages.findIndex(pg => pg.panels.some(g => g.id === n)); if (i !== -1) ComicPages._do.relayout(i); } }
    }
    r.end();
  }
  const paintSheet = async (p, name) => { const c = person(p, name), key = design(p, name); const r = await ask(p, "sheet:" + name, { kind: "sheet", cost: cost.picture, faces: face(p, c), pictures: [await jpeg(await B.alone(p, name))], who: [{ name, kind: c.kind, look: c.look }] }); r.key = key; await keep(p, "sheet:" + name, r); };
  async function paintPanel(p, g) {
    const names = g.pn.who.filter(n => sheet(p, n)), designs = await Promise.all(names.map(async n => jpeg(await toCanvas(await B.blobOf(sheet(p, n)))))), order = names.concat(g.pn.who.filter(n => !names.includes(n)));
    await keep(p, "panel:" + g.id, await ask(p, "panel:" + g.id, Object.assign(notes(p, g), { kind: "panel", cost: cost.picture, look: (p.book || {}).look || "clean", faces: face(p, person(p, g.pn.who[0])), shape: g.box.w / g.box.h, pictures: [await jpeg(await B.rough(p, g)), ...designs], who: order.map(n => { const c = person(p, n); return { name: n, kind: c.kind, look: c.look, sheet: names.includes(n) }; }) })));
  }
  async function move(p, g) {
    const own = B.get(p, "panels", g.id), c = own.pic ? await toCanvas(await B.blobOf(own.pic)) : await B.rough(p, g);
    await keep(p, "clip:" + g.id, await ask(p, "clip:" + g.id, Object.assign(notes(p, g), { kind: "clip", cost: cost.clip, look: (p.book || {}).look || "clean", pictures: [await jpeg(c)], who: g.pn.who.map(n => ({ name: n, kind: person(p, n).kind })) })));
  }

  // ---------- Several at once ----------
  async function work(p, what, names, panels, one) {
    if (run) return; msg = ""; const me = run = { p, what, n: 0, of: names.length + panels.length, stop: false }; side(p);
    const each = async (items, f) => { const q = items.slice(); await Promise.all([0, 1, 2].map(async () => { while (q.length && !me.stop) { const x = q.shift(); try { await f(x); me.n++; side(p); } catch (e) { me.stop = true; if (!e.quiet) throw e; } } })); };
    try { await each(names, n => paintSheet(p, n)); await each(panels, g => one(p, g)); } catch (e) { msg = e.message || "Something went wrong. Please try again."; }
    run = null; Account.refresh(); side(p);
  }
  const ready = () => { if (!agreed) { msg = "Please tick the box first."; const s = ComicPages._state(); if (s) side(s.p); return false; } return !!cost && !run; };
  async function prices() { if (cost || asked) return; asked = true; try { const d = await (await fetch(API, { cache: "no-store" })).json(); if (d.ready) cost = d.cost; } catch (e) { asked = false; } const s = ComicPages._state(); if (cost && s) side(s.p); }

  // ---------- The controls ----------
  const tick = () => agreed ? "" : `<label class="tick"><input type="checkbox" onchange="ComicArt.agree(this.checked)"><span>These words and pictures are mine to use, and no real person is in them. They go to Anthropic and fal.ai to be painted. <a href="privacy.html" target="_blank" rel="noopener">Privacy</a></span></label>`;
  const busy = p => run && run.p === p ? `<p class="cs-note" role="status"><b>${run.what}</b> ${run.of > 1 ? `${run.n} of ${run.of} done. ` : ""}This can take a few minutes. <button class="cs-link" onclick="ComicArt.stop()">${run.stop ? "Stopping..." : "Stop"}</button></p>` : "";
  const problem = () => msg ? `<p class="error-msg" role="alert">${esc(msg)}</p>` : "";
  const have = () => Account.count("art");
  const pay = (n, call, label, cls) => have() < n ? `<a class="btn btn-ghost" href="#account">${label}: ${plural(n, "credit")}, you have ${have()}</a>` : `<button class="btn ${cls || "btn-ghost"}" onclick="${call}">${label}, ${plural(n, "credit")}</button>`;
  function gate() { if (!on()) return ""; if (!Account.me()) return `<p class="bk-tip">AI can paint your panels, with the same characters all the way through. <a href="#account">Sign in</a> to use it.</p>`; prices(); return cost ? null : ""; }
  function panelHtml(p, g) {
    const no = gate(); if (no !== null) return no; const own = B.get(p, "panels", g.id), names = need(p, [g]), n = cost.picture * (1 + names.length);
    if (own.clip && !urls.has(own.clip)) { urls.set(own.clip, ""); B.blobOf(own.clip).then(b => { if (b) { urls.set(own.clip, URL.createObjectURL(b)); side(p); } }).catch(() => {}); }
    const u = own.clip && urls.get(own.clip);
    return `<div class="bk-art"><h4>Paint it with AI</h4>${busy(p) || `${tick()}<div class="bk-row">${own.pic && !own.painted ? "" : pay(n, "ComicArt.panel()", own.painted ? "Paint it again" : "Paint this panel", "btn-primary")}${pay(cost.clip, "ComicArt.move()", own.clip ? "Animate it again" : "Bring it to life")}</div>${names.length && !(own.pic && !own.painted) ? `<p class="bk-tip">That includes ${plural(names.length, "credit")} to design ${esc(list(names))}. The design is used in every panel, so they always look the same.</p>` : ""}`}${problem()}
      ${u ? `<video src="${u}" controls loop playsinline></video><p class="bk-row"><a class="btn btn-ghost" href="${u}" download="${esc(B.nameOf(p))}-panel.mp4">Save the clip</a></p>` : ""}</div>`;
  }
  function bookHtml(p) {
    const no = gate(); if (no !== null) return no ? `<div class="bk-art"><h4>Painted pages</h4>${no}</div>` : ""; const t = todo(p), names = need(p, t), n = cost.picture * (t.length + names.length);
    return `<div class="bk-art"><h4>Painted pages</h4>${busy(p) || (t.length ? `<p class="bk-tip">AI paints every panel in the art style you chose below${names.length ? `, after designing ${esc(list(names))} so they stay the same all the way through` : ""}. Your speech bubbles stay editable on top. You have ${plural(have(), "credit")}.</p>${tick()}<div class="bk-row">${pay(n, "ComicArt.all()", `Paint ${t.length === 1 ? "the last panel" : `all ${t.length} panels`}`, "btn-primary")}</div>` : `<p class="bk-tip">Every panel has its picture. Tap one to paint it again or bring it to life.</p>`)}${problem()}</div>`;
  }
  return {
    panelHtml, bookHtml,
    agree(v) { agreed = v; msg = ""; try { localStorage.setItem("ll_art_ok", v ? "1" : "0"); } catch (e) { /* private window */ } },
    panel() { const S = ComicPages._state(), g = ComicPages._do.panel(); if (g && ready()) work(S.p, "Painting this panel.", need(S.p, [g]), [g], paintPanel); },
    move() { const S = ComicPages._state(), g = ComicPages._do.panel(); if (g && ready()) work(S.p, "Bringing this panel to life.", [], [g], move); },
    all() { const S = ComicPages._state(); if (!S || !ready()) return; const t = todo(S.p); work(S.p, "Painting your comic.", need(S.p, t), t, paintPanel); },
    stop() { if (run) { run.stop = true; side(run.p); } },
    /** Anything that was being painted when the page was last closed is collected now. */
    resume(p) { const slots = Object.keys((p.art || {}).jobs || {}); if (!slots.length || run || !on() || !Account.me()) return; const me = run = { p, what: "Collecting what was being painted.", n: 0, of: slots.length, stop: false }; side(p);
      Promise.all(slots.map(async s => { try { await keep(p, s, await collect(p, s)); me.n++; } catch (e) { if (!e.quiet) msg = e.message; } })).then(() => { run = null; side(p); }); }
  };
})();
