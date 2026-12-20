'use strict';
/* Facet front end: a small hash-routed single-page app with no dependencies. */
const app = document.getElementById('app');
const state = { me: null, unread: 0, meta: null };
let pollTimer = null;
let renderToken = 0;

// ---------- helpers ----------
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const money = (c) => `$${(c / 100).toFixed(2)}`;
const opts = (list, sel, blank) => (blank !== undefined ? `<option value="">${esc(blank)}</option>` : '') +
  list.map((v) => `<option${v === sel ? ' selected' : ''}>${esc(v)}</option>`).join('');
const avatar = (u, cls = '') => `<span class="avatar ${cls}" style="background:${esc(u.color)}" aria-hidden="true">${esc(u.username[0])}</span>`;
const stars = (n) => `<span class="stars" aria-label="${n} out of 5 stars">${'★'.repeat(Math.round(n))}${'☆'.repeat(5 - Math.round(n))}</span>`;
const ratingLine = (u) => u.reviewCount ? `${stars(u.rating)} <span class="muted small">${u.rating.toFixed(1)} (${u.reviewCount} review${u.reviewCount === 1 ? '' : 's'})</span>` : '<span class="muted small">No reviews yet</span>';
const stateTag = (l) => `<span class="tag ${l.state === 'New' ? '' : 'used'}">${esc(l.state)}</span>`;

function ago(iso) {
  const s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  if (s < 86400 * 30) return `${Math.floor(s / 86400)} d ago`;
  return new Date(iso).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
}

async function api(method, url, body) {
  let res;
  try {
    res = await fetch(url, {
      method, credentials: 'same-origin',
      headers: body !== undefined ? { 'Content-Type': 'application/json' } : {},
      body: body !== undefined ? JSON.stringify(body) : undefined
    });
  } catch { throw new Error('Could not reach the server. Check your connection and try again.'); }
  let data = {};
  try { data = await res.json(); } catch { /* non-JSON error page */ }
  if (!res.ok) {
    const err = new Error(data.error || 'Something went wrong. Please try again.');
    err.status = res.status;
    throw err;
  }
  return data;
}

let toastTimer;
function toast(msg) {
  const t = document.getElementById('toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), 3200);
}

function parseHash() {
  const h = location.hash.replace(/^#/, '') || '/';
  const i = h.indexOf('?');
  return { path: i < 0 ? h : h.slice(0, i), query: new URLSearchParams(i < 0 ? '' : h.slice(i + 1)) };
}
const go = (h) => { if (location.hash === h) route(); else location.hash = h; };
function needLogin() {
  if (state.me) return false;
  go(`#/login?next=${encodeURIComponent(location.hash || '#/')}`);
  return true;
}

// A form submit wrapper: disables the button, shows server errors inline.
function onSubmit(form, fn) {
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = form.querySelector('[type=submit]');
    const errBox = form.querySelector('.error');
    if (errBox) errBox.textContent = '';
    if (btn) btn.disabled = true;
    try { await fn(new FormData(form)); }
    catch (err) { if (errBox) errBox.textContent = err.message; else toast(err.message); }
    finally { if (btn) btn.disabled = false; }
  });
}

function dialog(html, onReady) {
  const d = document.createElement('dialog');
  d.innerHTML = html;
  document.body.appendChild(d);
  d.addEventListener('close', () => d.remove());
  d.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', () => d.close()));
  onReady(d);
  d.showModal();
  return d;
}

// ---------- header ----------
function renderNav() {
  const nav = document.getElementById('nav');
  if (!state.me) {
    nav.innerHTML = `<a href="#/login">Log in</a><a class="btn" href="#/register">Sign up</a>`;
    return;
  }
  nav.innerHTML = `<a class="btn" href="#/sell">Sell</a>
    <a href="#/inbox">Inbox${state.unread ? `<span class="badge" aria-label="${state.unread} unread">${state.unread}</span>` : ''}</a>
    <a href="#/favorites">Favorites</a><a href="#/orders">Orders</a>
    <a href="#/user/${state.me.id}" title="My profile">${avatar(state.me, 'sm')}</a>`;
}
async function refreshMe() {
  const d = await api('GET', '/api/me');
  state.me = d.user;
  state.unread = d.unread;
  renderNav();
}
document.getElementById('search').addEventListener('submit', (e) => {
  e.preventDefault();
  const q = new FormData(e.target).get('q').trim();
  go(q ? `#/?q=${encodeURIComponent(q)}` : '#/');
});

// ---------- listing cards ----------
function card(l) {
  return `<article class="item">
    <button class="heart ${l.isFavorite ? 'on' : ''}" data-fav="${l.id}" aria-pressed="${l.isFavorite}" aria-label="${l.isFavorite ? 'Remove from' : 'Add to'} favorites">${l.isFavorite ? '♥' : '♡'}</button>
    <a class="pic" href="#/item/${l.id}"><img src="${esc(l.cover)}" alt="${esc(l.title)}" loading="lazy">
      <span class="tags">${stateTag(l)}${l.status === 'sold' ? '<span class="tag sold">Sold</span>' : ''}</span></a>
    <div class="body"><span class="price">${money(l.price)}</span>
      <a class="title" href="#/item/${l.id}">${esc(l.title)}</a>
      <span class="meta">${esc(l.crystal)} · ${esc(l.condition.split(' – ')[1] || l.condition)}</span>
      <span class="meta">${esc(l.seller.username)}</span></div></article>`;
}
async function toggleFav(btn) {
  if (needLogin()) return;
  const on = btn.classList.contains('on');
  try {
    const r = await api(on ? 'DELETE' : 'PUT', `/api/listings/${btn.dataset.fav}/favorite`);
    btn.classList.toggle('on', r.isFavorite);
    btn.setAttribute('aria-pressed', r.isFavorite);
    btn.setAttribute('aria-label', `${r.isFavorite ? 'Remove from' : 'Add to'} favorites`);
    if (btn.dataset.label) btn.textContent = `${r.isFavorite ? '♥ Saved' : '♡ Save'} (${r.favoriteCount})`;
    else btn.textContent = r.isFavorite ? '♥' : '♡';
  } catch (e) { toast(e.message); }
}
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-fav]');
  if (b) { e.preventDefault(); toggleFav(b); }
});

// ---------- views ----------
const views = {};

views.home = async ({ query }) => {
  const m = state.meta;
  const f = (k) => query.get(k) || '';
  const link = (changes) => {
    const q = new URLSearchParams(query);
    q.delete('page');
    for (const [k, v] of Object.entries(changes)) { if (v) q.set(k, v); else q.delete(k); }
    const s = q.toString();
    return `#/${s ? `?${s}` : ''}`;
  };
  const pageLink = (p) => { const q = new URLSearchParams(query); q.set('page', p); return `#/?${q}`; };
  document.querySelector('#search input').value = f('q');
  const data = await api('GET', `/api/listings?${query.toString()}`);
  const filtered = [...query.keys()].some((k) => k !== 'page');
  return {
    html: `${filtered ? '' : `<section class="hero"><div><h1>Natural crystal jewelry, from one collector to the next</h1>
        <p>Buy and sell new or pre-used pieces set with real stones. Every listing states the crystal, its treatment and where it came from.</p></div>
        <a class="btn" href="#/sell">Sell a piece</a></section>`}
      <nav class="chips" aria-label="Categories"><a class="chip ${f('category') ? '' : 'on'}" href="${link({ category: '' })}">All</a>
        ${m.categories.map((c) => `<a class="chip ${f('category') === c ? 'on' : ''}" href="${link({ category: c })}">${esc(c)}</a>`).join('')}</nav>
      <form class="filters" id="filters" aria-label="Filters">
        <select name="state" aria-label="New or pre-used">${opts(m.states, f('state'), 'New & pre-used')}</select>
        <select name="crystal" aria-label="Crystal">${opts(m.crystals, f('crystal'), 'Any crystal')}</select>
        <select name="metal" aria-label="Metal">${opts(m.metals, f('metal'), 'Any metal')}</select>
        <select name="treatment" aria-label="Treatment">${opts(m.treatments, f('treatment'), 'Any treatment')}</select>
        <input name="min" type="number" min="0" step="1" placeholder="Min $" aria-label="Minimum price" value="${esc(f('min'))}">
        <input name="max" type="number" min="0" step="1" placeholder="Max $" aria-label="Maximum price" value="${esc(f('max'))}">
        <select name="sort" aria-label="Sort"><option value="">Newest first</option>
          <option value="price_asc"${f('sort') === 'price_asc' ? ' selected' : ''}>Price: low to high</option>
          <option value="price_desc"${f('sort') === 'price_desc' ? ' selected' : ''}>Price: high to low</option></select>
      </form>
      <div class="resultbar"><span class="muted">${data.total} item${data.total === 1 ? '' : 's'}${f('q') ? ` for “${esc(f('q'))}”` : ''}</span>
        ${filtered ? '<a href="#/">Clear filters</a>' : ''}</div>
      ${data.listings.length ? `<div class="grid">${data.listings.map(card).join('')}</div>` :
        '<div class="empty"><h2>Nothing matches yet</h2><p>Try removing a filter or searching for another stone.</p></div>'}
      ${data.pages > 1 ? `<div class="pager">${data.page > 1 ? `<a class="btn ghost sm" href="${pageLink(data.page - 1)}">Previous</a>` : ''}
        <span class="muted">Page ${data.page} of ${data.pages}</span>
        ${data.page < data.pages ? `<a class="btn ghost sm" href="${pageLink(data.page + 1)}">Next</a>` : ''}</div>` : ''}`,
    ready() {
      const form = document.getElementById('filters');
      const apply = () => {
        const changes = {};
        for (const [k, v] of new FormData(form)) changes[k] = String(v).trim();
        go(link(changes));
      };
      form.addEventListener('change', apply);
      form.addEventListener('submit', (e) => { e.preventDefault(); apply(); });
    }
  };
};

function authView(mode) {
  return async ({ query }) => {
    const next = query.get('next') || '#/';
    if (state.me) { go(next); return null; }
    const reg = mode === 'register';
    return {
      html: `<div class="narrow card"><h1>${reg ? 'Join Facet' : 'Welcome back'}</h1>
        <form id="auth" novalidate><div class="error" role="alert"></div>
        ${reg ? `<div class="field"><label for="username">Username</label><input id="username" name="username" autocomplete="username" required minlength="3" maxlength="20"></div>
          <div class="field"><label for="email">Email</label><input id="email" name="email" type="email" autocomplete="email" required></div>` :
          `<div class="field"><label for="login">Email or username</label><input id="login" name="login" autocomplete="username" required></div>`}
        <div class="field"><label for="password">Password ${reg ? '<span class="hint">at least 8 characters</span>' : ''}</label>
          <input id="password" name="password" type="password" autocomplete="${reg ? 'new-password' : 'current-password'}" required minlength="8"></div>
        <button class="btn block" type="submit">${reg ? 'Create account' : 'Log in'}</button></form>
        <p class="small" style="margin-top:14px">${reg ? `Already a member? <a href="#/login?next=${encodeURIComponent(next)}">Log in</a>` :
          `New here? <a href="#/register?next=${encodeURIComponent(next)}">Create an account</a>`}</p></div>`,
      ready() {
        onSubmit(document.getElementById('auth'), async (fd) => {
          await api('POST', `/api/auth/${mode}`, Object.fromEntries(fd));
          await refreshMe();
          toast(reg ? 'Welcome to Facet!' : 'Logged in.');
          go(next.startsWith('#/') ? next : '#/');
        });
      }
    };
  };
}
views.login = authView('login');
views.register = authView('register');

views.item = async ({ id }) => {
  const d = await api('GET', `/api/listings/${id}`);
  const l = d.listing;
  const mine = state.me && state.me.id === l.seller.id;
  const active = l.status === 'active';
  const price = d.quote && d.quote.offerApplied ? d.quote.item : l.price;
  let actions;
  if (mine) {
    actions = active ? `<a class="btn" href="#/edit/${l.id}">Edit listing</a><button class="btn danger" id="del">Delete listing</button>` :
      (d.orderId ? `<a class="btn" href="#/order/${d.orderId}">View order</a>` : '');
  } else if (active) {
    actions = `<a class="btn" id="buy" href="#/checkout/${l.id}">Buy now</a>
      <button class="btn ghost" id="offer">Make an offer</button>
      <button class="btn ghost" id="ask">Message seller</button>`;
  } else {
    actions = d.orderId ? `<a class="btn" href="#/order/${d.orderId}">View your order</a>` : '<p class="muted">This item has been sold.</p>';
  }
  return {
    html: `<div class="detail"><div class="gallery"><div class="main"><img id="mainimg" src="${esc(l.images[0])}" alt="${esc(l.title)}"></div>
      ${l.images.length > 1 ? `<div class="thumbs">${l.images.map((u, i) => `<button class="${i ? '' : 'on'}" data-img="${esc(u)}" aria-label="Photo ${i + 1}"><img src="${esc(u)}" alt=""></button>`).join('')}</div>` : ''}</div>
      <div><p style="margin-bottom:6px">${stateTag(l)} ${active ? '' : '<span class="tag sold">Sold</span>'}</p>
        <h1>${esc(l.title)}</h1>
        <p class="bigprice">${money(price)}</p>
        ${d.quote && d.quote.offerApplied ? `<p class="small muted">Your accepted offer (listed at ${money(l.price)})</p>` : ''}
        <p class="small muted">+ ${l.shipping ? money(l.shipping) : 'free'} shipping${d.quote ? ` · ${money(d.quote.total)} with buyer protection` : ''}</p>
        <div class="actions">${actions}
          <button class="btn ghost ${l.isFavorite ? 'on' : ''}" data-fav="${l.id}" data-label="1" aria-pressed="${l.isFavorite}">${l.isFavorite ? '♥ Saved' : '♡ Save'} (${l.favoriteCount})</button></div>
        ${mine ? '' : '<p class="protect">Buyer protection: your money is only released to the seller after you confirm the piece arrived as described.</p>'}
        <dl class="specs"><dt>Condition</dt><dd>${esc(l.condition)}</dd><dt>Crystal</dt><dd>${esc(l.crystal)} (natural)</dd>
          <dt>Treatment</dt><dd>${esc(l.treatment)}</dd><dt>Category</dt><dd>${esc(l.category)}</dd><dt>Metal</dt><dd>${esc(l.metal)}</dd>
          ${l.origin ? `<dt>Origin</dt><dd>${esc(l.origin)}</dd>` : ''}${l.size ? `<dt>Size</dt><dd>${esc(l.size)}</dd>` : ''}
          <dt>Listed</dt><dd>${ago(l.createdAt)} · ${l.views} view${l.views === 1 ? '' : 's'}</dd></dl>
        <h2>Description</h2><p class="desc">${esc(l.description)}</p>
        <div class="card" style="margin-top:16px"><a class="sellerbox" href="#/user/${l.seller.id}">${avatar(l.seller)}
          <span><strong>${esc(l.seller.username)}</strong><br>${ratingLine(l.seller)}${l.seller.location ? `<br><span class="muted small">${esc(l.seller.location)}</span>` : ''}</span></a></div>
        ${mine ? '' : '<p class="small" style="margin-top:12px"><button class="linkbtn" id="report">Report this listing</button></p>'}</div></div>`,
    ready() {
      app.querySelectorAll('[data-img]').forEach((b) => b.addEventListener('click', () => {
        document.getElementById('mainimg').src = b.dataset.img;
        app.querySelectorAll('[data-img]').forEach((x) => x.classList.toggle('on', x === b));
      }));
      const on = (sel, fn) => { const el = document.getElementById(sel); if (el) el.addEventListener('click', fn); };
      on('del', async () => {
        if (!confirm('Delete this listing? This cannot be undone.')) return;
        try { await api('DELETE', `/api/listings/${l.id}`); toast('Listing deleted.'); go(`#/user/${state.me.id}`); } catch (e) { toast(e.message); }
      });
      on('offer', () => { if (!needLogin()) offerDialog(l, (c) => go(`#/inbox/${c.id}`)); });
      on('ask', () => {
        if (needLogin()) return;
        if (d.conversationId) return go(`#/inbox/${d.conversationId}`);
        dialog(`<h2>Message ${esc(l.seller.username)}</h2><form><div class="error" role="alert"></div>
          <div class="field"><label for="mbody">Your message</label><textarea id="mbody" name="body" maxlength="1000" required placeholder="Ask about the stone, the size, more photos…"></textarea></div>
          <div style="display:flex;gap:8px;justify-content:flex-end"><button type="button" class="btn ghost" data-close>Cancel</button><button class="btn" type="submit">Send</button></div></form>`, (dlg) => {
          onSubmit(dlg.querySelector('form'), async (fd) => {
            const r = await api('POST', '/api/conversations', { listingId: l.id, body: fd.get('body') });
            dlg.close();
            go(`#/inbox/${r.conversation.id}`);
          });
        });
      });
      on('report', () => {
        if (needLogin()) return;
        dialog(`<h2>Report this listing</h2><form><div class="error" role="alert"></div>
          <div class="field"><label for="reason">What is wrong with it?</label><textarea id="reason" name="reason" maxlength="500" required placeholder="For example: the stone looks dyed or synthetic."></textarea></div>
          <div style="display:flex;gap:8px;justify-content:flex-end"><button type="button" class="btn ghost" data-close>Cancel</button><button class="btn" type="submit">Send report</button></div></form>`, (dlg) => {
          onSubmit(dlg.querySelector('form'), async (fd) => {
            await api('POST', `/api/listings/${l.id}/report`, { reason: fd.get('reason') });
            dlg.close();
            toast('Thanks. Our team will take a look.');
          });
        });
      });
    }
  };
};

function offerDialog(l, done) {
  const min = Math.ceil(l.price * state.meta.minOfferPercent / 100);
  dialog(`<h2>Make an offer</h2><p class="muted small">Asking price ${money(l.price)}. Offers start at ${money(min)}.</p>
    <form><div class="error" role="alert"></div>
    <div class="field"><label for="amount">Your offer ($)</label><input id="amount" name="amount" type="number" step="0.01" min="${(min / 100).toFixed(2)}" max="${((l.price - 1) / 100).toFixed(2)}" required inputmode="decimal"></div>
    <div style="display:flex;gap:8px;justify-content:flex-end"><button type="button" class="btn ghost" data-close>Cancel</button><button class="btn" type="submit">Send offer</button></div></form>`, (dlg) => {
    onSubmit(dlg.querySelector('form'), async (fd) => {
      const offer = Math.round(parseFloat(fd.get('amount')) * 100);
      if (!Number.isFinite(offer)) throw new Error('Enter an amount.');
      const r = await api('POST', '/api/conversations', { listingId: l.id, offer });
      dlg.close();
      toast('Offer sent.');
      done(r.conversation);
    });
  });
}

// ----- sell / edit -----
function fileToDataUrl(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, 1400 / Math.max(img.width, img.height));
      const c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(img.width * scale));
      c.height = Math.max(1, Math.round(img.height * scale));
      const ctx = c.getContext('2d');
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, c.width, c.height);
      ctx.drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      resolve(c.toDataURL('image/jpeg', 0.85));
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error(`“${file.name}” is not an image we can read.`)); };
    img.src = url;
  });
}

function sellView(editing) {
  return async ({ id }) => {
    if (needLogin()) return null;
    const m = state.meta;
    let l = null;
    if (editing) {
      l = (await api('GET', `/api/listings/${id}`)).listing;
      if (l.seller.id !== state.me.id || l.status !== 'active') { toast('This listing cannot be edited.'); go(`#/item/${id}`); return null; }
    }
    const v = (k) => esc(l ? l[k] : '');
    const photos = l ? [...l.images] : [];
    return {
      html: `<div class="mid"><h1>${editing ? 'Edit listing' : 'Sell a piece'}</h1>
        <form id="sell" class="card" novalidate><div class="error" role="alert"></div>
        <div class="field"><label>Photos <span class="hint">1 to ${m.maxImages}. The first is the cover. Show the stone in natural light.</span></label>
          <div class="photos" id="photos"></div></div>
        <div class="field"><label for="title">Title</label><input id="title" name="title" maxlength="80" required value="${v('title')}" placeholder="e.g. Raw amethyst point necklace"></div>
        <div class="field"><label for="description">Description</label><textarea id="description" name="description" maxlength="2000" required placeholder="Describe the stone, the setting, any wear or inclusions.">${v('description')}</textarea></div>
        <div class="row"><div class="field"><label for="condition">New or pre-used</label><select id="condition" name="condition" required>${opts(m.conditions, l && l.condition, 'Choose…')}</select></div>
          <div class="field"><label for="category">Category</label><select id="category" name="category" required>${opts(m.categories, l && l.category, 'Choose…')}</select></div></div>
        <div class="row"><div class="field"><label for="crystal">Crystal</label><select id="crystal" name="crystal" required>${opts(m.crystals, l && l.crystal, 'Choose…')}</select></div>
          <div class="field"><label for="treatment">Stone treatment</label><select id="treatment" name="treatment" required>${opts(m.treatments, l && l.treatment, 'Choose…')}</select></div></div>
        <div class="row"><div class="field"><label for="metal">Metal / setting</label><select id="metal" name="metal" required>${opts(m.metals, l && l.metal, 'Choose…')}</select></div>
          <div class="field"><label for="origin">Stone origin <span class="hint">optional</span></label><input id="origin" name="origin" maxlength="60" value="${v('origin')}" placeholder="e.g. Brazil"></div></div>
        <div class="row"><div class="field"><label for="size">Size <span class="hint">optional</span></label><input id="size" name="size" maxlength="60" value="${v('size')}" placeholder="e.g. US 7, 18 in chain"></div>
          <div class="row"><div class="field"><label for="price">Price ($)</label><input id="price" name="price" type="number" min="1" max="10000" step="0.01" inputmode="decimal" required value="${l ? (l.price / 100).toFixed(2) : ''}"></div>
            <div class="field"><label for="shipping">Shipping ($)</label><input id="shipping" name="shipping" type="number" min="0" max="100" step="0.01" inputmode="decimal" required value="${l ? (l.shipping / 100).toFixed(2) : '0.00'}"></div></div></div>
        <div class="field"><label class="check"><input type="checkbox" name="natural" ${l ? 'checked' : ''}>
          <span>I confirm the stone in this piece is a <strong>natural crystal</strong>. It is not synthetic, lab-grown, dyed, glass or resin, and I have disclosed any treatment above.</span></label></div>
        <button class="btn" type="submit">${editing ? 'Save changes' : 'List item'}</button>
        <a class="btn ghost" href="${editing ? `#/item/${id}` : '#/'}">Cancel</a></form></div>`,
      ready() {
        const box = document.getElementById('photos');
        const draw = () => {
          box.innerHTML = photos.map((p, i) => `<div class="photo"><img src="${esc(p)}" alt="Photo ${i + 1}"><button type="button" data-rm="${i}" aria-label="Remove photo ${i + 1}">×</button></div>`).join('') +
            (photos.length < m.maxImages ? `<label class="addphoto"><input type="file" id="file" accept="image/jpeg,image/png,image/webp" multiple><span>+ Add photo</span></label>` : '');
        };
        draw();
        box.addEventListener('click', (e) => {
          const b = e.target.closest('[data-rm]');
          if (b) { photos.splice(Number(b.dataset.rm), 1); draw(); }
        });
        box.addEventListener('change', async (e) => {
          if (e.target.id !== 'file') return;
          for (const file of [...e.target.files]) {
            if (photos.length >= m.maxImages) { toast(`You can add up to ${m.maxImages} photos.`); break; }
            try { photos.push(await fileToDataUrl(file)); } catch (err) { toast(err.message); }
          }
          draw();
        });
        onSubmit(document.getElementById('sell'), async (fd) => {
          const dollars = (k) => { const n = Math.round(parseFloat(fd.get(k)) * 100); return Number.isFinite(n) ? n : -1; };
          const body = {
            title: fd.get('title'), description: fd.get('description'), category: fd.get('category'), crystal: fd.get('crystal'),
            metal: fd.get('metal'), condition: fd.get('condition'), treatment: fd.get('treatment'), origin: fd.get('origin'), size: fd.get('size'),
            price: dollars('price'), shipping: dollars('shipping'), naturalConfirmed: fd.get('natural') === 'on', images: photos
          };
          const r = editing ? await api('PATCH', `/api/listings/${id}`, body) : await api('POST', '/api/listings', body);
          toast(editing ? 'Listing updated.' : 'Your piece is live!');
          go(`#/item/${r.listing.id}`);
        });
      }
    };
  };
}
views.sell = sellView(false);
views.edit = sellView(true);

views.favorites = async () => {
  if (needLogin()) return null;
  const d = await api('GET', '/api/favorites');
  return { html: `<h1>Favorites</h1>${d.listings.length ? `<div class="grid">${d.listings.map(card).join('')}</div>` :
    '<div class="empty"><h2>No favorites yet</h2><p>Tap the heart on any piece to save it here.</p><a class="btn" href="#/">Browse listings</a></div>'}` };
};

views.user = async ({ id, query }) => {
  if (state.me && String(state.me.id) === String(id)) await refreshMe(); // balance may have changed since login
  const [p, ls] = await Promise.all([api('GET', `/api/users/${id}`), api('GET', `/api/listings?seller=${id}`)]);
  const u = p.user;
  const me = state.me && state.me.id === u.id;
  const tab = query.get('tab') === 'reviews' ? 'reviews' : 'listings';
  return {
    html: `<div class="profile-head">${avatar(u, 'lg')}<div style="flex:1;min-width:200px"><h1 style="margin:0">${esc(u.username)}</h1>
        <div>${ratingLine(u)}</div>
        <div class="muted small">${u.location ? `${esc(u.location)} · ` : ''}Member since ${new Date(u.createdAt).toLocaleDateString(undefined, { year: 'numeric', month: 'long' })} · ${u.soldCount} sold</div>
        ${u.bio ? `<p style="margin:8px 0 0;max-width:60ch">${esc(u.bio)}</p>` : ''}</div>
      ${me ? `<div style="display:grid;gap:8px"><div class="card" style="padding:10px 14px"><span class="muted small">Balance</span><br><strong>${money(state.me.balance)}</strong></div>
        <a class="btn ghost sm" href="#/settings">Edit profile</a><button class="btn ghost sm" id="logout">Log out</button></div>` : ''}</div>
      <div class="tabs"><a class="${tab === 'listings' ? 'on' : ''}" href="#/user/${u.id}">Listings (${ls.total})</a>
        <a class="${tab === 'reviews' ? 'on' : ''}" href="#/user/${u.id}?tab=reviews">Reviews (${u.reviewCount})</a></div>
      ${tab === 'listings' ? (ls.listings.length ? `<div class="grid">${ls.listings.map(card).join('')}</div>` :
        `<div class="empty"><p>${me ? 'You have not listed anything yet.' : 'No listings yet.'}</p>${me ? '<a class="btn" href="#/sell">Sell a piece</a>' : ''}</div>`) :
        (p.reviews.length ? `<div class="card">${p.reviews.map((r) => `<div class="review"><div>${stars(r.rating)} <a href="#/user/${r.reviewer.id}">${esc(r.reviewer.username)}</a>
          <span class="muted small">· ${ago(r.createdAt)}</span></div>${r.comment ? `<p style="margin:4px 0 0">${esc(r.comment)}</p>` : ''}</div>`).join('')}</div>` :
          '<div class="empty"><p>No reviews yet.</p></div>')}`,
    ready() {
      const lo = document.getElementById('logout');
      if (lo) lo.addEventListener('click', async () => {
        try { await api('POST', '/api/auth/logout', {}); } catch { /* cookie is cleared either way */ }
        await refreshMe();
        toast('Logged out.');
        go('#/');
      });
    }
  };
};

views.settings = async () => {
  if (needLogin()) return null;
  return {
    html: `<div class="narrow card"><h1>Edit profile</h1><form id="set"><div class="error" role="alert"></div>
      <div class="field"><label for="location">Location</label><input id="location" name="location" maxlength="60" value="${esc(state.me.location)}" placeholder="City, state"></div>
      <div class="field"><label for="bio">About you</label><textarea id="bio" name="bio" maxlength="300" placeholder="What do you collect or make?">${esc(state.me.bio)}</textarea></div>
      <button class="btn" type="submit">Save</button> <a class="btn ghost" href="#/user/${state.me.id}">Cancel</a></form></div>`,
    ready() {
      onSubmit(document.getElementById('set'), async (fd) => {
        await api('PATCH', '/api/me', Object.fromEntries(fd));
        await refreshMe();
        toast('Profile saved.');
        go(`#/user/${state.me.id}`);
      });
    }
  };
};

// ----- inbox -----
views.inbox = async () => {
  if (needLogin()) return null;
  const d = await api('GET', '/api/conversations');
  return { html: `<div class="mid"><h1>Inbox</h1>${d.conversations.length ? `<div class="list">${d.conversations.map((c) => `
    <a class="rowlink ${c.unread ? 'unread' : ''}" href="#/inbox/${c.id}"><img src="${esc(c.listing.cover)}" alt="">
      <span class="grow"><span class="line b">${esc(c.other.username)} <span class="muted small">· ${esc(c.listing.title)}</span></span>
      <span class="line muted small">${esc(c.preview)}</span></span><span class="muted small">${ago(c.updatedAt)}</span></a>`).join('')}</div>` :
    '<div class="empty"><h2>No messages yet</h2><p>When you message a seller or receive an offer, it shows up here.</p></div>'}</div>` };
};

views.chat = async ({ id }) => {
  if (needLogin()) return null;
  let c = (await api('GET', `/api/conversations/${id}`)).conversation;
  const log = () => c.messages.map((m) => {
    const mine = m.senderId === state.me.id;
    if (m.kind === 'system') return `<div class="msg system">${esc(m.body)}</div>`;
    if (m.kind === 'offer') {
      const o = m.offer;
      let extra = `<span class="muted small">${{ pending: 'Waiting for a reply', accepted: 'Accepted', declined: 'Declined', cancelled: 'Withdrawn' }[o.status]}</span>`;
      if (o.status === 'pending') {
        extra += c.role === 'seller' ? `<div class="offer-actions"><button class="btn sm" data-offer="accept" data-id="${o.id}">Accept</button><button class="btn ghost sm" data-offer="decline" data-id="${o.id}">Decline</button></div>` :
          `<div class="offer-actions"><button class="btn ghost sm" data-offer="cancel" data-id="${o.id}">Withdraw offer</button></div>`;
      }
      return `<div class="msg offer ${mine ? 'me' : ''}" style="${mine ? 'background:#fff8ea' : ''}"><strong>Offer: ${money(o.amount)}</strong><br>${extra}<span class="when">${ago(m.createdAt)}</span></div>`;
    }
    return `<div class="msg ${mine ? 'me' : ''}">${esc(m.body)}<span class="when">${ago(m.createdAt)}</span></div>`;
  }).join('');
  const bar = () => {
    if (c.role !== 'buyer' || c.listing.status !== 'active') return c.listing.status === 'sold' ? '<span class="muted small">This item has been sold.</span>' : '';
    return `<a class="btn sm" href="#/checkout/${c.listing.id}">Buy now for ${money(c.quote.item)}</a><button class="btn ghost sm" id="chatoffer">Make an offer</button>`;
  };
  const sig = () => JSON.stringify([c.messages.map((m) => [m.id, m.offer && m.offer.status]), c.listing.status]);
  return {
    html: `<div class="mid"><p><a href="#/inbox">← Inbox</a></p><div class="card chat">
      <div class="chat-head"><a href="#/item/${c.listing.id}"><img src="${esc(c.listing.cover)}" alt=""></a>
        <div style="flex:1;min-width:0"><a href="#/item/${c.listing.id}"><strong>${esc(c.listing.title)}</strong></a><br>
        <span class="muted small">${money(c.listing.price)} · with <a href="#/user/${c.other.id}">${esc(c.other.username)}</a></span></div></div>
      <div class="chat-log" id="log" aria-live="polite"></div><div class="chat-bar" id="bar"></div>
      <form class="chat-form" id="send"><input name="body" maxlength="1000" placeholder="Write a message…" aria-label="Message" autocomplete="off" required>
        <button class="btn" type="submit">Send</button></form></div></div>`,
    ready() {
      const logEl = document.getElementById('log');
      const barEl = document.getElementById('bar');
      let last = '';
      const paint = (force) => {
        const s = sig();
        if (!force && s === last) return;
        last = s;
        logEl.innerHTML = log();
        barEl.innerHTML = bar();
        barEl.hidden = !barEl.innerHTML;
        logEl.scrollTop = logEl.scrollHeight;
      };
      paint(true);
      const update = (r) => { c = r.conversation; paint(); };
      onSubmit(document.getElementById('send'), async (fd) => {
        const text = String(fd.get('body')).trim();
        if (!text) return;
        update(await api('POST', `/api/conversations/${c.id}/messages`, { body: text }));
        document.querySelector('#send input').value = '';
      });
      logEl.addEventListener('click', async (e) => {
        const b = e.target.closest('[data-offer]');
        if (!b) return;
        b.disabled = true;
        try { update(await api('POST', `/api/offers/${b.dataset.id}/${b.dataset.offer}`, {})); }
        catch (err) { toast(err.message); b.disabled = false; }
      });
      barEl.addEventListener('click', (e) => {
        if (e.target.id === 'chatoffer') offerDialog(c.listing, (nc) => { c = nc; paint(); });
      });
      pollTimer = setInterval(async () => {
        if (document.hidden) return;
        try { update(await api('GET', `/api/conversations/${c.id}`)); } catch { /* try again next tick */ }
      }, 4000);
      refreshMe().catch(() => {});
    }
  };
};

// ----- checkout & orders -----
views.checkout = async ({ id }) => {
  if (needLogin()) return null;
  const d = await api('GET', `/api/listings/${id}`);
  const l = d.listing;
  if (!d.quote) { toast(l.status === 'active' ? 'This is your own listing.' : 'This item has been sold.'); go(`#/item/${id}`); return null; }
  const q = d.quote;
  return {
    html: `<div class="mid"><h1>Checkout</h1><div class="two"><form id="pay" class="card"><div class="error" role="alert"></div>
      <h2>Shipping address</h2>
      <div class="field"><label for="name">Full name</label><input id="name" name="name" autocomplete="name" maxlength="80" required></div>
      <div class="field"><label for="address">Street address</label><input id="address" name="address" autocomplete="street-address" maxlength="120" required></div>
      <div class="row"><div class="field"><label for="city">City</label><input id="city" name="city" autocomplete="address-level2" maxlength="60" required></div>
        <div class="field"><label for="postcode">ZIP / postcode</label><input id="postcode" name="postcode" autocomplete="postal-code" maxlength="12" required></div></div>
      <div class="field"><label for="country">Country</label><input id="country" name="country" autocomplete="country-name" maxlength="60" required value="United States"></div>
      <p class="protect">Demo checkout. No card is needed and no real money moves. Placing the order reserves the piece for you.</p>
      <button class="btn block" type="submit" style="margin-top:12px">Place order · ${money(q.total)}</button></form>
      <div class="card"><div style="display:flex;gap:12px;margin-bottom:14px"><img src="${esc(l.images[0])}" alt="" style="width:72px;height:72px;border-radius:8px;object-fit:cover">
        <div><strong>${esc(l.title)}</strong><br><span class="muted small">${esc(l.condition)} · sold by ${esc(l.seller.username)}</span></div></div>
        <div class="summary"><div><span>Item${q.offerApplied ? ' (your accepted offer)' : ''}</span><span>${money(q.item)}</span></div>
          <div><span>Shipping</span><span>${q.shipping ? money(q.shipping) : 'Free'}</span></div>
          <div><span>Buyer protection</span><span>${money(q.fee)}</span></div>
          <div class="total"><span>Total</span><span>${money(q.total)}</span></div></div></div></div></div>`,
    ready() {
      onSubmit(document.getElementById('pay'), async (fd) => {
        const r = await api('POST', '/api/orders', { listingId: l.id, address: Object.fromEntries(fd) });
        toast('Order placed!');
        go(`#/order/${r.order.id}`);
      });
    }
  };
};

const STATUS = { paid: 'Paid · awaiting shipment', shipped: 'Shipped', completed: 'Completed', cancelled: 'Cancelled' };
views.orders = async ({ query }) => {
  if (needLogin()) return null;
  const d = await api('GET', '/api/orders');
  const tab = query.get('tab') === 'selling' ? 'seller' : 'buyer';
  const rows = d.orders.filter((o) => o.role === tab);
  return { html: `<div class="mid"><h1>Orders</h1><div class="tabs"><a class="${tab === 'buyer' ? 'on' : ''}" href="#/orders">Purchases (${d.orders.filter((o) => o.role === 'buyer').length})</a>
    <a class="${tab === 'seller' ? 'on' : ''}" href="#/orders?tab=selling">Sales (${d.orders.filter((o) => o.role === 'seller').length})</a></div>
    ${rows.length ? `<div class="list">${rows.map((o) => `<a class="rowlink" href="#/order/${o.id}"><img src="${esc(o.listing.cover)}" alt="">
      <span class="grow"><span class="line"><strong>${esc(o.listing.title)}</strong></span>
      <span class="line muted small">Order #${o.id} · ${tab === 'buyer' ? `from ${esc(o.seller.username)}` : `to ${esc(o.buyer.username)}`} · ${ago(o.createdAt)}</span></span>
      <span style="text-align:right"><strong>${money(tab === 'buyer' ? o.total : o.item + o.shipping)}</strong><br><span class="status ${o.status}">${STATUS[o.status]}</span></span></a>`).join('')}</div>` :
      `<div class="empty"><p>${tab === 'buyer' ? 'You have not bought anything yet.' : 'You have not sold anything yet.'}</p></div>`}</div>` };
};

views.order = async ({ id }) => {
  if (needLogin()) return null;
  const o = (await api('GET', `/api/orders/${id}`)).order;
  const buyer = o.role === 'buyer';
  const step = { paid: 1, shipped: 2, completed: 3, cancelled: 0 }[o.status];
  let action = '';
  if (o.status === 'paid' && !buyer) {
    action = `<form id="ship"><div class="error" role="alert"></div><div class="field"><label for="tracking">Tracking number <span class="hint">optional</span></label><input id="tracking" name="tracking" maxlength="60"></div>
      <button class="btn" type="submit">Mark as shipped</button> <button class="btn danger" type="button" id="cancel">Cancel order</button></form>`;
  } else if (o.status === 'paid') {
    action = `<p>Waiting for ${esc(o.seller.username)} to ship your piece.</p><button class="btn danger" id="cancel">Cancel order</button>`;
  } else if (o.status === 'shipped' && buyer) {
    action = `<p>Has it arrived, and is it as described?</p><button class="btn" id="receive">Confirm received</button>`;
  } else if (o.status === 'shipped') {
    action = `<p>Waiting for ${esc(o.buyer.username)} to confirm delivery. Your ${money(o.item + o.shipping)} is released then.</p>`;
  } else if (o.status === 'completed' && !o.reviewed) {
    action = `<form id="review"><div class="error" role="alert"></div><h3>Rate ${esc(buyer ? o.seller.username : o.buyer.username)}</h3>
      <div class="starpick" id="starpick" role="radiogroup" aria-label="Rating">${[1, 2, 3, 4, 5].map((n) => `<button type="button" role="radio" aria-checked="false" aria-label="${n} star${n > 1 ? 's' : ''}" data-star="${n}">★</button>`).join('')}</div>
      <div class="field" style="margin-top:8px"><label for="comment">Comment <span class="hint">optional</span></label><textarea id="comment" name="comment" maxlength="500" style="min-height:70px"></textarea></div>
      <button class="btn" type="submit">Leave review</button></form>`;
  } else if (o.status === 'completed') {
    action = '<p class="muted">Order complete. Thanks for your review!</p>';
  } else {
    action = '<p class="muted">This order was cancelled and refunded. The item was put back up for sale.</p>';
  }
  return {
    html: `<div class="mid"><p><a href="#/orders${buyer ? '' : '?tab=selling'}">← Orders</a></p><h1>Order #${o.id}</h1>
      <div class="two"><div class="card"><span class="status ${o.status}">${STATUS[o.status]}</span>
        ${step ? `<div class="steps"><span class="${step >= 1 ? 'done' : ''}">Paid</span><span class="${step >= 2 ? 'done' : ''}">Shipped</span><span class="${step >= 3 ? 'done' : ''}">Received</span></div>` : ''}
        ${o.tracking ? `<p class="small" style="margin-top:10px">Tracking: <strong>${esc(o.tracking)}</strong></p>` : ''}
        <div style="margin-top:14px">${action}</div>
        <h3 style="margin-top:18px">Ship to</h3><p class="small">${esc(o.address.name)}<br>${esc(o.address.address)}<br>${esc(o.address.city)} ${esc(o.address.postcode)}<br>${esc(o.address.country)}</p>
        ${o.conversationId ? `<a class="btn ghost sm" href="#/inbox/${o.conversationId}">Message ${esc(buyer ? o.seller.username : o.buyer.username)}</a>` : ''}</div>
      <div class="card"><a class="sellerbox" href="#/item/${o.listing.id}" style="margin-bottom:14px"><img src="${esc(o.listing.cover)}" alt="" style="width:64px;height:64px;border-radius:8px;object-fit:cover">
        <strong>${esc(o.listing.title)}</strong></a>
        <div class="summary"><div><span>Item</span><span>${money(o.item)}</span></div><div><span>Shipping</span><span>${o.shipping ? money(o.shipping) : 'Free'}</span></div>
        ${buyer ? `<div><span>Buyer protection</span><span>${money(o.fee)}</span></div><div class="total"><span>Total paid</span><span>${money(o.total)}</span></div>` :
          `<div class="total"><span>You receive</span><span>${money(o.item + o.shipping)}</span></div>`}</div>
        <p class="small muted" style="margin-top:12px">${buyer ? `Sold by <a href="#/user/${o.seller.id}">${esc(o.seller.username)}</a>` : `Bought by <a href="#/user/${o.buyer.id}">${esc(o.buyer.username)}</a>`} · ${ago(o.createdAt)}</p></div></div></div>`,
    ready() {
      const act = (elId, path, msg, ask) => {
        const el = document.getElementById(elId);
        if (el) el.addEventListener('click', async () => {
          if (ask && !confirm(ask)) return;
          el.disabled = true;
          try { await api('POST', `/api/orders/${o.id}/${path}`, {}); toast(msg); await refreshMe(); route(); }
          catch (e) { toast(e.message); el.disabled = false; }
        });
      };
      act('cancel', 'cancel', 'Order cancelled.', 'Cancel this order? The item goes back on sale.');
      act('receive', 'receive', 'Thanks! Payment released to the seller.', 'Confirm the piece arrived as described? This releases payment to the seller.');
      const ship = document.getElementById('ship');
      if (ship) onSubmit(ship, async (fd) => {
        await api('POST', `/api/orders/${o.id}/ship`, { tracking: fd.get('tracking') });
        toast('Marked as shipped.');
        route();
      });
      const review = document.getElementById('review');
      if (review) {
        let rating = 0;
        const pick = document.getElementById('starpick');
        pick.addEventListener('click', (e) => {
          const b = e.target.closest('[data-star]');
          if (!b) return;
          rating = Number(b.dataset.star);
          pick.querySelectorAll('button').forEach((x) => {
            const on = Number(x.dataset.star) <= rating;
            x.classList.toggle('on', on);
            x.setAttribute('aria-checked', Number(x.dataset.star) === rating);
          });
        });
        onSubmit(review, async (fd) => {
          if (!rating) throw new Error('Choose a rating from 1 to 5 stars.');
          await api('POST', `/api/orders/${o.id}/review`, { rating, comment: fd.get('comment') });
          toast('Review posted.');
          route();
        });
      }
    }
  };
};

// ---------- router ----------
const ROUTES = [
  [/^\/$/, 'home'], [/^\/login$/, 'login'], [/^\/register$/, 'register'], [/^\/item\/(\d+)$/, 'item'],
  [/^\/sell$/, 'sell'], [/^\/edit\/(\d+)$/, 'edit'], [/^\/favorites$/, 'favorites'], [/^\/user\/(\d+)$/, 'user'],
  [/^\/settings$/, 'settings'], [/^\/inbox$/, 'inbox'], [/^\/inbox\/(\d+)$/, 'chat'],
  [/^\/checkout\/(\d+)$/, 'checkout'], [/^\/orders$/, 'orders'], [/^\/order\/(\d+)$/, 'order']
];

async function route() {
  const token = ++renderToken;
  clearInterval(pollTimer);
  pollTimer = null;
  document.querySelectorAll('dialog').forEach((d) => d.close());
  const { path, query } = parseHash();
  let name = null;
  let id = null;
  for (const [re, n] of ROUTES) {
    const m = re.exec(path);
    if (m) { name = n; id = m[1]; break; }
  }
  if (name !== 'home') document.querySelector('#search input').value = '';
  try {
    if (!name) throw Object.assign(new Error('That page does not exist.'), { status: 404 });
    const view = await views[name]({ id, query });
    if (token !== renderToken || !view) return; // a newer navigation took over, or the view redirected
    app.innerHTML = view.html;
    if (view.ready) view.ready();
    window.scrollTo(0, 0);
  } catch (e) {
    if (token !== renderToken) return;
    if (e.status === 401) { state.me = null; renderNav(); needLogin(); return; }
    app.innerHTML = `<div class="empty"><h1>${e.status === 404 ? 'Not found' : 'Something went wrong'}</h1><p>${esc(e.message)}</p><a class="btn" href="#/">Back to the shop</a></div>`;
  }
}

(async function start() {
  try {
    [state.meta] = await Promise.all([api('GET', '/api/meta'), refreshMe()]);
  } catch (e) {
    app.innerHTML = `<div class="empty"><h1>Facet is unavailable</h1><p>${esc(e.message)}</p></div>`;
    return;
  }
  window.addEventListener('hashchange', route);
  route();
  // Keep the inbox badge fresh without hammering the server.
  setInterval(() => { if (state.me && !document.hidden) refreshMe().catch(() => {}); }, 30000);
})();
