// Light Loom Comics: the Account page. Signing in uses a code sent by email; cards are only ever typed on
// Stripe's own pages. The server (api/account.php) decides what a member has; this only shows it.
const Account = (function () {
  "use strict";
  const API = "api/account.php";
  const ui = { data: null, step: "email", email: "", adult: false, agreed: false, msg: "", note: "", busy: "", sure: false, plan: "premium" };
  const usd = c => "$" + (c / 100).toFixed(2);
  const day = t => new Date(t * 1000).toLocaleDateString(undefined, { year: "numeric", month: "long", day: "numeric" });
  const me = () => ui.data && ui.data.member;
  const count = k => { const m = me(); return m && m[k] ? m[k].month + m[k].extra : 0; };
  // someone whose plan has comics, or who bought some, uses credits; anybody else still has the free ones
  const member = () => { const m = me(); return !!m && (m.comic.of > 0 || m.comic.extra > 0); };
  const NAMES = { premium: "Premium", animation: "Animation" }, list = a => a.join(", ").replace(/, ([^,]*)$/, " and $1");
  const gives = c => list([c.comic ? `${c.comic} comics` : "", c.hologram ? `${c.hologram} AI holograms` : "", c.art ? `${c.art} video credits` : ""].filter(Boolean));
  const here = () => location.hash === "#account" || location.hash === "#plans";
  function show() {
    const nav = document.getElementById("nav-account");
    if (nav) nav.hidden = !(ui.data && (ui.data.open === "live" || me()));
    if (here()) render();
  }
  function take(d) { if (d && "member" in d) ui.data = d; return d; }
  const load = () => fetch(API, { cache: "no-store" }).then(r => r.json()).then(take).catch(() => null);
  function post(body) {
    return fetch(API, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }).then(r => r.json())
      .catch(() => ({ error: "net", message: "That did not get through. Check your connection and try again." })).then(take);
  }
  function act(name, body, then) {
    if (ui.busy) return;
    ui.busy = name; ui.msg = ui.note = ""; show();
    post(body).then(d => {
      if (d.go) { location.href = d.go; return; }        // Stripe's page; stays busy until it opens
      ui.busy = "";
      if (d.error) ui.msg = d.message; else if (then) then(d);
      show();
      const e = document.querySelector(".error-msg"); if (e) e.scrollIntoView({ block: "center" });
    });
  }
  const btn = (name, label, call, cls) => `<button class="btn ${cls || "btn-ghost"}" ${ui.busy ? "disabled" : ""} onclick="${call}">${ui.busy === name ? "One moment..." : label}</button>`;
  const notes = () => (ui.note ? `<p class="cs-note" role="status">${esc(ui.note)}</p>` : "") + (ui.msg ? `<p class="error-msg" role="alert">${esc(ui.msg)}</p>` : "");

  function signIn() {
    const email = esc(ui.email);
    return `<h1>${ui.step === "code" ? "Check your email" : "Sign in or join"}</h1>
      <p class="lede">${ui.step === "code" ? `We sent a six-digit code to <b>${email}</b>. It can take a minute, and it may be in the spam folder.` : "Plans and credits need an account, so they follow you to any device. There is no password: we email you a code each time."}</p>
      <form class="acct" onsubmit="event.preventDefault();Account.${ui.step === "code" ? "signin" : "code"}()">
      ${ui.step === "code" ? `<div class="field"><label for="ac-code">Code from the email</label><input id="ac-code" inputmode="numeric" autocomplete="one-time-code" maxlength="8"></div>`
        : `<div class="field"><label for="ac-email">Email address</label><input id="ac-email" type="email" autocomplete="email" value="${email}" oninput="Account.set('email',this.value)"></div>
          <label class="tick"><input type="checkbox" id="ac-adult" ${ui.adult ? "checked" : ""} onchange="Account.set('adult',this.checked)"><span>I am 18 or over. Under 18? Ask your parent or guardian to do this part.</span></label>`}
      ${notes()}<p class="row"><button class="btn btn-primary" ${ui.busy ? "disabled" : ""}>${ui.busy ? "One moment..." : ui.step === "code" ? "Sign in" : "Email me a code"}</button>
      ${ui.step === "code" ? btn("back", "Use another email or get a new code", "Account.back()") : ""}</p></form>`;
  }
  function join(d, m) {
    const late = ["past_due", "unpaid", "incomplete", "paused"].includes(m.status), extra = ["comic", "hologram", "art"].filter(k => count(k)).map(left), plans = Object.entries(d.plans), pick = d.plans[ui.plan] ? ui.plan : plans[0][0], cents = d.plans[pick].cents, many = plans.length > 1;
    if (late) return `<section class="plan plan-p"><h2>Your last payment did not go through</h2><p>Your credits come back as soon as it does. Update the card to carry on, or cancel.</p><p class="row">${btn("manage", "Update card or cancel", "Account.manage()", "btn-primary")}</p></section>`;
    return `${extra.length ? `<p class="cs-note">You have ${list(extra)} left from extras you bought.</p>` : ""}
      <div class="plans" ${many ? 'role="radiogroup" aria-label="Choose a plan"' : ""}>${plans.map(([k, x]) => `<label class="plan ac-plan ${k === pick ? "plan-p" : ""}">${many ? `<input type="radio" name="ac-plan" ${k === pick ? "checked" : ""} onchange="Account.pick('${k}')">` : ""}<h2>${NAMES[k] || esc(x.name)}</h2><p class="big">${usd(x.cents)} a month</p><p>${gives(x.credits)} every month, on any device.</p></label>`).join("")}</div>
      <section class="ac-pay">
      <label class="tick"><input type="checkbox" id="ac-agree" ${ui.agreed ? "checked" : ""} onchange="Account.set('agreed',this.checked)"><span>I agree to pay ${usd(cents)} now and again every month until I cancel, and to the <a href="terms.html">terms</a>. I can cancel here at any time.</span></label>
      <p class="row">${btn("subscribe", "Go to payment", "Account.subscribe()", "btn-primary")}</p><p>You pay on Stripe's secure page. Light Loom never sees your card.</p></section>${d.art ? pack(d) : ""}`;
  }
  const pack = d => `<section><h2>Only want AI video?</h2><p>Buy ${d.counts.art} video credits for ${usd(d.extra.art)}, with no plan. A five-second clip uses 5 or more, depending on the engine, and a picture uses 1. They do not run out.</p><p class="row">${btn("buy-art", `Buy ${d.counts.art} video credits, ${usd(d.extra.art)}`, "Account.buy('art')")}</p></section>`;
  const left = k => { const n = count(k); return { comic: `${n} ${n === 1 ? "comic" : "comics"}`, hologram: `${n} AI ${n === 1 ? "hologram" : "holograms"}`, art: `${n} video ${n === 1 ? "credit" : "credits"}` }[k]; };
  function home(d, m) {
    const box = (k, name, cls) => k === "comic" && !m[k].of && !m[k].extra ? "" : `<section class="plan ${cls}"><h2>${name}</h2><p class="big">${count(k)} left</p><p>${m[k].month} of ${m[k].of} this month${m[k].extra ? `, plus ${m[k].extra} extra` : ""}.</p>
      <p class="row">${btn("buy-" + k, `Add ${d.counts[k] > 1 ? d.counts[k] : "more"}, ${usd(d.extra[k])}${d.counts[k] > 1 ? "" : " each"}`, `Account.buy('${k}')`)}</p></section>`;
    return `<div class="plans">${box("comic", "Comics", "")}${box("hologram", "AI holograms", "plan-p")}${d.art ? box("art", "Video credits", "") : ""}</div>
      <p>Making or changing a hologram with the AI uses one credit. Editing a comic or switching its type is free.${d.art ? " Video credits pay for AI video and painted pictures; each button shows the cost before you press it." : ""} Extras are charged only when you buy them, you choose how many on the payment page, and they do not run out at the end of the month.</p>
      <p class="row"><a class="btn btn-primary" href="#make">Make a comic</a><a class="btn btn-primary" href="${/^comics\./.test(location.hostname) ? "https://lightloom.studio/hologram/" : "../hologram/"}">Open Hologram &amp; Animation</a>${d.art ? '<a class="btn btn-primary" href="https://lightloom.studio/hologram/video/">Make an AI video</a>' : ""}</p>
      <section><h2>Your plan</h2><p>${m.ends ? `Your plan is cancelled. You can use it until <b>${day(m.ends)}</b>, and you will not be charged again.` : `${NAMES[m.plan] || "Premium"}, ${usd((d.plans[m.plan] || d.plans.premium).cents)} a month. It renews on <b>${day(m.renews)}</b> until you cancel.`}</p>
      <p class="row">${btn("manage", "Manage or cancel", "Account.manage()")}</p></section>`;
  }
  function view() {
    const d = ui.data;
    if (!d) return `<h1>Your account</h1><p class="lede">${ui.failed ? "Your account could not be opened. Check your connection and reload this page." : "Opening..."}</p>`;
    if (d.open === "no" && !d.member) return `<h1>Premium is opening soon</h1><p class="lede">Until then, everything on the <a href="#plans">free plan</a> is yours to use.</p>`;
    const m = d.member;
    if (!m) return signIn();
    return `<h1>Your account</h1><p class="lede">Signed in as <b>${esc(m.email)}</b>.</p>${d.open === "test" ? `<p class="cs-note"><b>Rehearsal.</b> This is Stripe's test mode, so no real money moves. Pay with card 4242 4242 4242 4242, any future date and any three digits.</p>` : ""}${notes()}
      ${m.active ? home(d, m) : join(d, m)}
      <section><p class="row">${m.billing && !m.active && m.status ? btn("manage", "See past payments", "Account.manage()") : ""}${btn("signout", "Sign out", "Account.signout()")}
      ${ui.sure ? `${btn("delete", "Yes, delete my account for good", "Account.remove()")}${btn("keep", "Keep it", "Account.set('sure',false);render()")}` : btn("ask", "Delete my account", "Account.set('sure',true);render()")}</p>
      ${ui.sure ? "<p>This removes your email address and any credits you have left from Light Loom. It cannot be undone. Comics saved on this device stay here.</p>" : ""}</section>`;
  }
  // back from Stripe: the payment can take a few seconds to show
  function paid() {
    const sum = () => me() ? [me().active, count("comic"), count("hologram"), count("art")].join("/") : "", was = sum();
    history.replaceState(null, "", location.pathname + "#account");
    if (!me()) return;
    ui.note = "Checking your payment..."; let n = 0;
    (function again() {
      post({ do: "sync" }).then(() => {
        const now = sum();
        if (now !== was || (n > 1 && me() && me().active)) ui.note = "Thank you! Your account is up to date.";
        else if (++n < 6) { setTimeout(again, 2500); return; } else ui.note = "Your payment has not shown up yet. Reload this page in a minute. If it is still missing, email info@lightloom.studio.";
        show();
      });
    })();
  }
  // Back from the payment page can bring this page back exactly as it was, still waiting
  addEventListener("pageshow", e => { if (e.persisted && ui.busy) location.reload(); });
  if (document.querySelector("main#app")) addEventListener("DOMContentLoaded", () => load().then(() => {
    ui.failed = !ui.data; show();
    if (/[?&]paid=1/.test(location.search)) { paid(); show(); }
    if (me() && !here()) ComicStudio.refresh();
  }));
  return {
    view, member, count, art: () => !!(ui.data && ui.data.art), open: () => ui.data && ui.data.open, me,
    set(k, v) { ui[k] = v; },
    refresh: () => load().then(() => { show(); }),
    /** Uses one comic credit. Resolves to an error message, or to nothing when it worked. */
    use: () => post({ do: "use" }).then(d => d.error && d.error !== "free" ? d.message : ""),
    code() { act("code", { do: "code", email: ui.email, adult: ui.adult }, () => { ui.step = "code"; setTimeout(() => { const i = document.getElementById("ac-code"); if (i) i.focus(); }, 0); }); },
    signin() { act("signin", { do: "signin", email: ui.email, code: document.getElementById("ac-code").value }, () => { ui.step = "email"; }); },
    back() { ui.step = "email"; ui.msg = ""; render(); },
    subscribe() { const p = ui.data.plans; act("subscribe", { do: "subscribe", plan: p[ui.plan] ? ui.plan : Object.keys(p)[0], agreed: ui.agreed }); },
    pick(k) { ui.plan = k; ui.agreed = false; ui.msg = ""; render(); },
    buy(what) { act("buy-" + what, { do: "buy", what, agreed: true }); },
    manage() { act("manage", { do: "manage" }); },
    signout() { act("signout", { do: "signout" }, () => { ui.agreed = false; }); },
    remove() { ui.sure = false; act("delete", { do: "delete" }, () => { ui.agreed = false; }); }
  };
})();
