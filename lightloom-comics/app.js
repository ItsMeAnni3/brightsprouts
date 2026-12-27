// Light Loom Comics: settings, small helpers and the page switcher.
// Change the number of free comics here. preview hides Print and Download where a host blocks them.
const SETTINGS = { freeComics: 2, preview: false };

const esc = s => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const rand = n => Math.floor(Math.random() * n);
const pick = list => list[rand(list.length)];
let toastTimer;
function showToast(text) {
  const t = document.getElementById("toast"); t.textContent = text; t.classList.add("show");
  clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove("show"), 2400);
}
function listenBtn(id, label) { return "speechSynthesis" in window ? `<button class="btn btn-ghost btn-sm" onclick="readAloud('${id}',this)">${label}</button>` : ""; }
function readAloud(id, btn) {
  const was = speechSynthesis.speaking; speechSynthesis.cancel(); if (was) { btn.textContent = "Read it to me"; return; }
  const u = new SpeechSynthesisUtterance(document.getElementById(id).dataset.say); u.rate = .95;
  u.onend = u.onerror = () => { btn.textContent = "Read it to me"; }; btn.textContent = "Stop reading"; speechSynthesis.speak(u);
}

function plansHtml() {
  const l = ComicStudio.left(), mine = Account.member(), open = Account.open() === "live";
  return `<h1>Free and Premium</h1>
    <p class="lede">${mine ? 'You are a Premium member. <a href="#account">See your credits</a>' : l ? `You have ${l} free ${l === 1 ? "comic" : "comics"} left.` : `You have used your ${SETTINGS.freeComics} free comics. The ones you made are still yours to open, edit and print.`}</p>
    <div class="plans"><section class="plan"><h2>Free</h2><p class="big">${SETTINGS.freeComics} comics and 1 AI hologram</p><p>No account needed. Every type: comics, anime, manga, webtoons, motion comics and kids. Every art style, the page editor and every book file. Quick hologram sketches are always free.</p></section>
    <section class="plan plan-p"><h2>Premium</h2><p class="big">$19.99 a month</p><p>35 comics and 25 AI holograms every month. After that, $0.99 for each extra comic and $1.29 for each extra hologram.</p><p>Renews each month until you cancel. Needs an account, opened by someone 18 or over.</p><p>${mine ? "" : open ? '<a class="btn btn-primary" href="#account">Get Premium</a>' : "<b>Opening soon.</b>"}</p></section></div>
    <p><a class="btn btn-ghost" href="#make">Back to the comic maker</a>${SETTINGS.preview ? ` <button class="btn btn-ghost" onclick="localStorage.removeItem('ll_made');location.hash='make'">Preview only: reset my free comics</button>` : ""}</p>`;
}
function render() { ComicInput.stop(true); document.getElementById("app").innerHTML = location.hash === "#plans" ? plansHtml() : location.hash === "#account" ? Account.view() : ComicStudio.view(); ComicMotion.mount(/^#(plans|account)$/.test(location.hash) ? null : ComicStudio.showing()); ComicPages.mount(/^#(plans|account)$/.test(location.hash) ? null : ComicStudio._ui.open); }
