'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createApp } = require('../server');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'facet-'));
let base;
let server;
// 1x1 PNG
const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';

function client() {
  let cookie = '';
  return async (method, url, body) => {
    const res = await fetch(base + url, {
      method, headers: { ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}), ...(cookie ? { Cookie: cookie } : {}) },
      body: body !== undefined ? JSON.stringify(body) : undefined
    });
    const set = res.headers.get('set-cookie');
    if (set) cookie = set.split(';')[0];
    return { status: res.status, data: await res.json() };
  };
}
const listing = (over = {}) => ({
  title: 'Raw citrine pendant', description: 'A natural citrine point on a silver bail.', category: 'Pendants', crystal: 'Citrine',
  metal: 'Sterling Silver', condition: 'Pre-used – good', treatment: 'Untreated', origin: 'Zambia', size: '1 in',
  price: 4000, shipping: 500, naturalConfirmed: true, images: [PNG], ...over
});
const address = { name: 'Bea Buyer', address: '1 Main St', city: 'Denver', postcode: '80202', country: 'United States' };

test.before(async () => {
  server = createApp({ dataDir: dir, rateLimit: false });
  await new Promise((r) => server.listen(0, r));
  base = `http://127.0.0.1:${server.address().port}`;
});
test.after(async () => {
  await new Promise((r) => server.close(r));
  fs.rmSync(dir, { recursive: true, force: true });
});

const seller = client();
const buyer = client();
const other = client();
const anon = client();
let itemId;

test('seeded shop is browsable and filterable without an account', async () => {
  const all = await anon('GET', '/api/listings');
  assert.equal(all.status, 200);
  assert.equal(all.data.total, 18);
  assert.ok(all.data.listings.every((l) => ['New', 'Pre-used'].includes(l.state)));
  const fresh = await anon('GET', '/api/listings?state=New');
  const used = await anon('GET', '/api/listings?state=Pre-used');
  assert.ok(fresh.data.total > 0 && used.data.total > 0);
  assert.equal(fresh.data.total + used.data.total, 18);
  assert.ok(fresh.data.listings.every((l) => l.condition.startsWith('New')));
  const q = await anon('GET', '/api/listings?q=amethyst&category=Necklaces');
  assert.equal(q.data.total, 1);
  const cheap = await anon('GET', '/api/listings?max=20&sort=price_asc');
  assert.ok(cheap.data.listings.length && cheap.data.listings.every((l) => l.price <= 2000));
  const img = await fetch(base + all.data.listings[0].cover);
  assert.equal(img.status, 200);
  assert.equal((await anon('GET', '/api/me')).data.user, null);
});

test('registration, validation and login', async () => {
  assert.equal((await seller('POST', '/api/auth/register', { username: 'x', email: 'a@b.co', password: 'longenough' })).status, 400);
  assert.equal((await seller('POST', '/api/auth/register', { username: 'sal', email: 'nope', password: 'longenough' })).status, 400);
  assert.equal((await seller('POST', '/api/auth/register', { username: 'sal', email: 'sal@test.dev', password: 'short' })).status, 400);
  assert.equal((await seller('POST', '/api/auth/register', { username: 'sal', email: 'sal@test.dev', password: 'longenough' })).status, 200);
  assert.equal((await buyer('POST', '/api/auth/register', { username: 'SAL', email: 'bea@test.dev', password: 'longenough' })).status, 409);
  assert.equal((await buyer('POST', '/api/auth/register', { username: 'bea', email: 'bea@test.dev', password: 'longenough' })).status, 200);
  assert.equal((await other('POST', '/api/auth/login', { login: 'moonstone_maya', password: 'wrong-password' })).status, 401);
  assert.equal((await other('POST', '/api/auth/login', { login: 'moonstone_maya', password: 'crystal123' })).status, 200);
  const me = await seller('GET', '/api/me');
  assert.equal(me.data.user.username, 'sal');
  assert.equal(me.data.user.password_hash, undefined);
});

test('listing requires auth, valid fields, a photo and the natural-stone declaration', async () => {
  assert.equal((await anon('POST', '/api/listings', listing())).status, 401);
  assert.equal((await seller('POST', '/api/listings', listing({ naturalConfirmed: false }))).status, 400);
  assert.equal((await seller('POST', '/api/listings', listing({ images: [] }))).status, 400);
  assert.equal((await seller('POST', '/api/listings', listing({ images: ['data:image/png;base64,AAAA'] }))).status, 400);
  assert.equal((await seller('POST', '/api/listings', listing({ condition: 'Used' }))).status, 400);
  assert.equal((await seller('POST', '/api/listings', listing({ treatment: 'Dyed' }))).status, 400);
  assert.equal((await seller('POST', '/api/listings', listing({ price: 12.5 }))).status, 400);
  const ok = await seller('POST', '/api/listings', listing());
  assert.equal(ok.status, 200);
  itemId = ok.data.listing.id;
  assert.equal(ok.data.listing.state, 'Pre-used');
  assert.equal((await fetch(base + ok.data.listing.images[0])).status, 200);
});

test('only the seller can edit; edits keep and replace photos', async () => {
  assert.equal((await buyer('PATCH', `/api/listings/${itemId}`, listing())).status, 403);
  const cur = (await seller('GET', `/api/listings/${itemId}`)).data.listing;
  const up = await seller('PATCH', `/api/listings/${itemId}`, listing({ title: 'Raw citrine pendant, silver', images: [cur.images[0], PNG] }));
  assert.equal(up.status, 200);
  assert.equal(up.data.listing.images.length, 2);
  assert.equal(up.data.listing.images[0], cur.images[0]);
  assert.equal((await seller('PATCH', `/api/listings/${itemId}`, listing({ images: ['/uploads/seed-1.svg'] }))).status, 400);
});

test('favorites', async () => {
  assert.equal((await anon('PUT', `/api/listings/${itemId}/favorite`)).status, 401);
  assert.equal((await buyer('PUT', `/api/listings/${itemId}/favorite`)).data.favoriteCount, 1);
  assert.equal((await buyer('PUT', `/api/listings/${itemId}/favorite`)).data.favoriteCount, 1);
  assert.equal((await buyer('GET', '/api/favorites')).data.listings[0].id, itemId);
  assert.equal((await buyer('DELETE', `/api/listings/${itemId}/favorite`)).data.favoriteCount, 0);
});

let convId;
test('messaging, unread counts and privacy', async () => {
  assert.equal((await seller('POST', '/api/conversations', { listingId: itemId, body: 'hi me' })).status, 400);
  const c = await buyer('POST', '/api/conversations', { listingId: itemId, body: 'Is the colour natural?' });
  assert.equal(c.status, 200);
  convId = c.data.conversation.id;
  assert.equal((await seller('GET', '/api/me')).data.unread, 1);
  assert.equal((await buyer('GET', '/api/me')).data.unread, 0);
  assert.equal((await other('GET', `/api/conversations/${convId}`)).status, 404);
  const s = await seller('GET', `/api/conversations/${convId}`);
  assert.equal(s.data.conversation.role, 'seller');
  assert.equal((await seller('GET', '/api/me')).data.unread, 0);
  await seller('POST', `/api/conversations/${convId}/messages`, { body: 'Yes, untreated.' });
  const list = await buyer('GET', '/api/conversations');
  assert.equal(list.data.conversations[0].unread, true);
  assert.equal(list.data.conversations[0].preview, 'Yes, untreated.');
});

test('offers: bounds, accept, and the accepted price is what checkout charges', async () => {
  const offer = (amount) => buyer('POST', '/api/conversations', { listingId: itemId, offer: amount });
  assert.equal((await offer(1000)).status, 400);   // under 50%
  assert.equal((await offer(4000)).status, 400);   // not below asking
  assert.equal((await offer(3000)).status, 200);
  const again = await offer(3200);                 // replaces the pending one
  const offers = again.data.conversation.messages.filter((m) => m.kind === 'offer').map((m) => m.offer);
  assert.deepEqual(offers.map((o) => o.status), ['cancelled', 'pending']);
  const oid = offers[1].id;
  assert.equal((await buyer('POST', `/api/offers/${oid}/accept`, {})).status, 403);
  assert.equal((await other('POST', `/api/offers/${oid}/accept`, {})).status, 404);
  assert.equal((await seller('POST', `/api/offers/${oid}/accept`, {})).status, 200);
  assert.equal((await seller('POST', `/api/offers/${oid}/decline`, {})).status, 400);
  const q = (await buyer('GET', `/api/listings/${itemId}`)).data.quote;
  assert.deepEqual(q, { item: 3200, shipping: 500, fee: 230, total: 3930, offerApplied: true, listPrice: 4000 });
  assert.equal((await other('GET', `/api/listings/${itemId}`)).data.quote.item, 4000);
});

let orderId;
test('checkout: cannot buy your own item, cannot buy twice', async () => {
  assert.equal((await seller('POST', '/api/orders', { listingId: itemId, address })).status, 400);
  assert.equal((await buyer('POST', '/api/orders', { listingId: itemId, address: { name: 'B' } })).status, 400);
  const [a, b] = await Promise.all([
    buyer('POST', '/api/orders', { listingId: itemId, address }),
    other('POST', '/api/orders', { listingId: itemId, address })
  ]);
  assert.deepEqual([a.status, b.status].sort(), [200, 409]);
  const won = a.status === 200 ? a : b;
  orderId = won.data.order.id;
  // Make the rest of the flow deterministic: if the other account won, cancel and let the buyer purchase.
  if (a.status !== 200) {
    assert.equal((await other('POST', `/api/orders/${orderId}/cancel`, {})).status, 200);
    assert.equal((await anon('GET', `/api/listings/${itemId}`)).data.listing.status, 'active');
    const r = await buyer('POST', '/api/orders', { listingId: itemId, address });
    assert.equal(r.status, 200);
    orderId = r.data.order.id;
  }
  const o = (await buyer('GET', `/api/orders/${orderId}`)).data.order;
  assert.equal(o.total, 3930);
  assert.equal((await anon('GET', `/api/listings/${itemId}`)).data.listing.status, 'sold');
  assert.equal((await anon('GET', '/api/listings?q=citrine+pendant')).data.total, 0);
  assert.equal((await seller('PATCH', `/api/listings/${itemId}`, listing())).status, 400);
  assert.equal((await seller('DELETE', `/api/listings/${itemId}`)).status, 400);
});

test('order lifecycle: ship, receive, payout, reviews', async () => {
  assert.equal((await client()('GET', `/api/orders/${orderId}`)).status, 401);
  assert.equal((await buyer('POST', `/api/orders/${orderId}/ship`, {})).status, 403);
  assert.equal((await buyer('POST', `/api/orders/${orderId}/receive`, {})).status, 400);
  assert.equal((await buyer('POST', `/api/orders/${orderId}/review`, { rating: 5 })).status, 400);
  assert.equal((await seller('POST', `/api/orders/${orderId}/ship`, { tracking: '1Z999' })).data.order.status, 'shipped');
  assert.equal((await seller('POST', `/api/orders/${orderId}/cancel`, {})).status, 400);
  assert.equal((await seller('POST', `/api/orders/${orderId}/receive`, {})).status, 403);
  assert.equal((await buyer('POST', `/api/orders/${orderId}/receive`, {})).data.order.status, 'completed');
  assert.equal((await buyer('POST', `/api/orders/${orderId}/receive`, {})).status, 400);
  assert.equal((await seller('GET', '/api/me')).data.user.balance, 3700);
  assert.equal((await buyer('POST', `/api/orders/${orderId}/review`, { rating: 9 })).status, 400);
  assert.equal((await buyer('POST', `/api/orders/${orderId}/review`, { rating: 5, comment: 'Beautiful stone.' })).status, 200);
  assert.equal((await buyer('POST', `/api/orders/${orderId}/review`, { rating: 1 })).status, 409);
  assert.equal((await seller('POST', `/api/orders/${orderId}/review`, { rating: 4 })).status, 200);
  const sellerId = (await seller('GET', '/api/me')).data.user.id;
  const profile = (await anon('GET', `/api/users/${sellerId}`)).data;
  assert.equal(profile.user.rating, 5);
  assert.equal(profile.user.soldCount, 1);
  assert.equal(profile.user.email, undefined);
  assert.equal(profile.reviews[0].comment, 'Beautiful stone.');
  assert.equal((await anon('GET', `/api/listings?seller=${sellerId}`)).data.listings[0].status, 'sold');
});

test('cancel puts the item back on sale; delete hides it; logout ends the session', async () => {
  const l = (await seller('POST', '/api/listings', listing({ title: 'Jade bead anklet', condition: 'New – with tags' }))).data.listing;
  assert.equal(l.state, 'New');
  const o = (await buyer('POST', '/api/orders', { listingId: l.id, address })).data.order;
  assert.equal((await buyer('POST', `/api/orders/${o.id}/cancel`, {})).data.order.status, 'cancelled');
  assert.equal((await anon('GET', `/api/listings/${l.id}`)).data.listing.status, 'active');
  assert.equal((await seller('DELETE', `/api/listings/${l.id}`)).status, 200);
  assert.equal((await anon('GET', `/api/listings/${l.id}`)).status, 404);
  assert.equal((await seller('POST', '/api/auth/logout', {})).status, 200);
  assert.equal((await seller('GET', '/api/orders')).status, 401);
});

test('hardening: JSON-only writes, no path traversal, unknown routes', async () => {
  const form = await fetch(`${base}/api/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: 'login=a&password=b' });
  assert.equal(form.status, 415);
  assert.equal((await fetch(`${base}/uploads/..%2Fmarket.db`)).status, 404);
  assert.equal((await fetch(`${base}/..%2Fserver.js`)).status, 404);
  assert.equal((await anon('GET', '/api/nope')).status, 404);
  assert.equal((await anon('GET', '/api/listings/999999')).status, 404);
  const home = await fetch(base + '/');
  assert.equal(home.status, 200);
  assert.match(home.headers.get('content-security-policy'), /script-src 'self'/);
});
