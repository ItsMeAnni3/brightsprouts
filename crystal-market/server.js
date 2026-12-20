'use strict';
// Facet — a peer-to-peer marketplace for natural crystal jewelry (new or pre-used).
// Zero dependencies: node:http + the SQLite that ships with Node 22.
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { openDb } = require('./lib/db');
const { seedIfEmpty } = require('./lib/seed');
const meta = require('./lib/meta');

const PUBLIC_DIR = path.join(__dirname, 'public');
const SESSION_DAYS = 30;
const PAGE_SIZE = 24;
const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp',
  '.ico': 'image/x-icon', '.json': 'application/json'
};

class HttpError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}
const bad = (msg) => new HttpError(400, msg);
const now = () => new Date().toISOString();

// ---------- passwords ----------
function hashPassword(password) {
  const salt = crypto.randomBytes(16);
  return `${salt.toString('hex')}:${crypto.scryptSync(password, salt, 64).toString('hex')}`;
}
function verifyPassword(password, stored) {
  const [salt, hash] = stored.split(':');
  const want = Buffer.from(hash, 'hex');
  const got = crypto.scryptSync(password, Buffer.from(salt, 'hex'), 64);
  return want.length === got.length && crypto.timingSafeEqual(want, got);
}

// ---------- input helpers ----------
function str(v, name, { min = 0, max = 200, required = true } = {}) {
  if (v === undefined || v === null) v = '';
  if (typeof v !== 'string') throw bad(`${name} must be text.`);
  v = v.trim();
  if (required && v.length < Math.max(min, 1)) throw bad(min > 1 ? `${name} must be at least ${min} characters.` : `${name} is required.`);
  if (v.length > max) throw bad(`${name} must be at most ${max} characters.`);
  return v;
}
function oneOf(v, list, name) {
  if (!list.includes(v)) throw bad(`Choose a valid ${name}.`);
  return v;
}
function cents(v, name, { min = 0, max = 1000000 } = {}) {
  if (!Number.isInteger(v) || v < min || v > max) {
    throw bad(`${name} must be between $${(min / 100).toFixed(2)} and $${(max / 100).toFixed(2)}.`);
  }
  return v;
}
function intParam(v) {
  const n = Number(v);
  if (!Number.isInteger(n) || n < 1) throw new HttpError(404, 'Not found.');
  return n;
}

function createApp({ dataDir = process.env.DATA_DIR || path.join(__dirname, 'data'), seed = true, rateLimit = true } = {}) {
  const db = openDb(dataDir);
  const uploadsDir = path.join(dataDir, 'uploads');
  if (seed) seedIfEmpty(db, dataDir, hashPassword);

  // ---------- rate limiting (in memory, per IP) ----------
  const buckets = new Map();
  function limit(req, key, max, windowMs) {
    if (!rateLimit) return;
    const id = `${key}:${req.socket.remoteAddress}`;
    const t = Date.now();
    let b = buckets.get(id);
    if (!b || b.reset < t) { b = { n: 0, reset: t + windowMs }; buckets.set(id, b); }
    if (++b.n > max) throw new HttpError(429, 'Too many attempts. Please wait a few minutes and try again.');
  }

  // ---------- sessions ----------
  const sha = (s) => crypto.createHash('sha256').update(s).digest('hex');
  function cookieOf(req) {
    const m = /(?:^|;\s*)sid=([a-f0-9]{64})/.exec(req.headers.cookie || '');
    return m ? m[1] : null;
  }
  function startSession(res, userId) {
    const token = crypto.randomBytes(32).toString('hex');
    db.run('INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?,?,?)', sha(token), userId, Date.now() + SESSION_DAYS * 864e5);
    setCookie(res, token, SESSION_DAYS * 86400);
  }
  function setCookie(res, value, maxAge) {
    const secure = process.env.COOKIE_SECURE === '1' ? '; Secure' : '';
    res.setHeader('Set-Cookie', `sid=${value}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${maxAge}${secure}`);
  }
  function currentUser(req) {
    const token = cookieOf(req);
    if (!token) return null;
    const row = db.get('SELECT u.* FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = ? AND s.expires_at > ?', sha(token), Date.now());
    return row || null;
  }

  // ---------- serializers ----------
  function ratingOf(userId) {
    const r = db.get('SELECT COUNT(*) AS n, AVG(rating) AS avg FROM reviews WHERE reviewee_id = ?', userId);
    return { reviewCount: r.n, rating: r.n ? Math.round(r.avg * 10) / 10 : null };
  }
  const publicUser = (u) => ({ id: u.id, username: u.username, bio: u.bio, location: u.location, color: u.avatar_color, createdAt: u.created_at, ...ratingOf(u.id) });
  const privateUser = (u) => ({ ...publicUser(u), email: u.email, balance: u.balance_cents });

  const LISTING_SQL = `SELECT l.*, u.username AS seller_username, u.location AS seller_location, u.avatar_color AS seller_color,
    (SELECT COUNT(*) FROM favorites f WHERE f.listing_id = l.id) AS fav_count,
    (SELECT COUNT(*) FROM favorites f WHERE f.listing_id = l.id AND f.user_id = ?) AS is_fav,
    (SELECT url FROM listing_images i WHERE i.listing_id = l.id ORDER BY position LIMIT 1) AS cover
    FROM listings l JOIN users u ON u.id = l.seller_id`;
  function listingJson(r, full) {
    const out = {
      id: r.id, title: r.title, category: r.category, crystal: r.crystal, metal: r.metal, condition: r.condition,
      state: r.condition.startsWith('New') ? 'New' : 'Pre-used',
      price: r.price_cents, shipping: r.shipping_cents, status: r.status, createdAt: r.created_at,
      cover: r.cover, favoriteCount: r.fav_count, isFavorite: !!r.is_fav,
      seller: { id: r.seller_id, username: r.seller_username, location: r.seller_location, color: r.seller_color }
    };
    if (full) {
      Object.assign(out, { description: r.description, treatment: r.treatment, origin: r.origin, size: r.size, views: r.views });
      out.images = db.all('SELECT url FROM listing_images WHERE listing_id = ? ORDER BY position', r.id).map((i) => i.url);
      Object.assign(out.seller, ratingOf(r.seller_id));
    }
    return out;
  }
  function getListing(id, uid) {
    const r = db.get(`${LISTING_SQL} WHERE l.id = ?`, uid || 0, id);
    if (!r || r.status === 'removed') throw new HttpError(404, 'This listing no longer exists.');
    return r;
  }

  // What a given buyer pays: the listing price, or their accepted offer if they have one.
  function quote(listing, buyerId) {
    const offer = db.get(`SELECT amount_cents FROM offers WHERE listing_id = ? AND buyer_id = ? AND status = 'accepted' ORDER BY id DESC LIMIT 1`, listing.id, buyerId);
    const item = offer ? offer.amount_cents : listing.price_cents;
    const fee = Math.round(item * meta.fee.percent / 100) + meta.fee.fixedCents;
    return { item, shipping: listing.shipping_cents, fee, total: item + listing.shipping_cents + fee, offerApplied: !!offer, listPrice: listing.price_cents };
  }

  // ---------- images ----------
  function saveImage(dataUrl) {
    const m = /^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl);
    if (!m) throw bad('Photos must be JPEG, PNG or WebP images.');
    const buf = Buffer.from(m[2], 'base64');
    if (buf.length > 3 * 1024 * 1024) throw bad('Each photo must be under 3 MB.');
    const sig = buf.subarray(0, 12);
    const ok = (m[1] === 'jpeg' && sig[0] === 0xff && sig[1] === 0xd8 && sig[2] === 0xff)
      || (m[1] === 'png' && sig.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])))
      || (m[1] === 'webp' && sig.toString('latin1', 0, 4) === 'RIFF' && sig.toString('latin1', 8, 12) === 'WEBP');
    if (!ok) throw bad('One of the photos is not a valid image file.');
    const name = `${crypto.randomBytes(12).toString('hex')}.${m[1] === 'jpeg' ? 'jpg' : m[1]}`;
    fs.writeFileSync(path.join(uploadsDir, name), buf);
    return `/uploads/${name}`;
  }
  function removeFile(url) {
    fs.rm(path.join(uploadsDir, path.basename(url)), { force: true }, () => {});
  }

  function listingFields(b) {
    const f = {
      title: str(b.title, 'Title', { min: 5, max: 80 }),
      description: str(b.description, 'Description', { min: 10, max: 2000 }),
      category: oneOf(b.category, meta.categories, 'category'),
      crystal: oneOf(b.crystal, meta.crystals, 'crystal'),
      metal: oneOf(b.metal, meta.metals, 'metal'),
      condition: oneOf(b.condition, meta.conditions, 'condition (new or pre-used)'),
      treatment: oneOf(b.treatment, meta.treatments, 'treatment'),
      origin: str(b.origin, 'Origin', { max: 60, required: false }),
      size: str(b.size, 'Size', { max: 60, required: false }),
      price: cents(b.price, 'Price', { min: 100 }),
      shipping: cents(b.shipping, 'Shipping', { max: 10000 })
    };
    if (b.naturalConfirmed !== true) throw bad('Please confirm the stone is natural. Synthetic, lab-grown, dyed and glass stones are not allowed.');
    if (!Array.isArray(b.images) || b.images.length < 1) throw bad('Add at least one photo.');
    if (b.images.length > meta.maxImages) throw bad(`You can add up to ${meta.maxImages} photos.`);
    if (b.images.some((i) => typeof i !== 'string')) throw bad('Invalid photos.');
    return f;
  }

  // ---------- conversations ----------
  function addMessage(convId, senderId, kind, body, offerId = null) {
    const t = now();
    const id = db.run('INSERT INTO messages (conversation_id, sender_id, kind, body, offer_id, created_at) VALUES (?,?,?,?,?,?)', convId, senderId, kind, body, offerId, t).id;
    db.run(`UPDATE conversations SET last_message_id = ?, updated_at = ?,
      buyer_read = CASE WHEN buyer_id = ? THEN ? ELSE buyer_read END,
      seller_read = CASE WHEN seller_id = ? THEN ? ELSE seller_read END WHERE id = ?`, id, t, senderId, id, senderId, id, convId);
    return id;
  }
  function ensureConversation(listing, buyerId) {
    const c = db.get('SELECT * FROM conversations WHERE listing_id = ? AND buyer_id = ?', listing.id, buyerId);
    if (c) return c;
    const t = now();
    const id = db.run('INSERT INTO conversations (listing_id, buyer_id, seller_id, created_at, updated_at) VALUES (?,?,?,?,?)', listing.id, buyerId, listing.seller_id, t, t).id;
    return db.get('SELECT * FROM conversations WHERE id = ?', id);
  }
  function myConversation(id, user) {
    const c = db.get('SELECT * FROM conversations WHERE id = ?', id);
    if (!c || (c.buyer_id !== user.id && c.seller_id !== user.id)) throw new HttpError(404, 'Conversation not found.');
    return c;
  }
  function conversationJson(c, user, withMessages) {
    const role = c.buyer_id === user.id ? 'buyer' : 'seller';
    const other = db.get('SELECT id, username, avatar_color FROM users WHERE id = ?', role === 'buyer' ? c.seller_id : c.buyer_id);
    const l = db.get(`${LISTING_SQL} WHERE l.id = ?`, user.id, c.listing_id);
    const last = db.get('SELECT m.*, o.amount_cents FROM messages m LEFT JOIN offers o ON o.id = m.offer_id WHERE m.id = ?', c.last_message_id);
    const out = {
      id: c.id, role, updatedAt: c.updated_at,
      other: { id: other.id, username: other.username, color: other.avatar_color },
      listing: { id: l.id, title: l.title, cover: l.cover, price: l.price_cents, status: l.status },
      unread: c.last_message_id > (role === 'buyer' ? c.buyer_read : c.seller_read),
      preview: !last ? '' : last.kind === 'offer' ? `Offer: $${(last.amount_cents / 100).toFixed(2)}` : last.body
    };
    if (withMessages) {
      out.messages = db.all(`SELECT m.id, m.sender_id, m.kind, m.body, m.created_at, o.id AS oid, o.amount_cents, o.status AS ostatus
        FROM messages m LEFT JOIN offers o ON o.id = m.offer_id WHERE m.conversation_id = ? ORDER BY m.id`, c.id)
        .map((m) => ({ id: m.id, senderId: m.sender_id, kind: m.kind, body: m.body, createdAt: m.created_at,
          offer: m.oid ? { id: m.oid, amount: m.amount_cents, status: m.ostatus } : null }));
      if (role === 'buyer' && l.status === 'active') out.quote = quote(l, user.id);
    }
    return out;
  }

  // ---------- orders ----------
  function orderJson(o, user) {
    const l = db.get(`${LISTING_SQL} WHERE l.id = ?`, user.id, o.listing_id);
    const names = db.all('SELECT id, username, avatar_color FROM users WHERE id IN (?, ?)', o.buyer_id, o.seller_id);
    const who = (id) => { const u = names.find((n) => n.id === id); return { id: u.id, username: u.username, color: u.avatar_color }; };
    const conv = db.get('SELECT id FROM conversations WHERE listing_id = ? AND buyer_id = ?', o.listing_id, o.buyer_id);
    return {
      id: o.id, status: o.status, role: o.buyer_id === user.id ? 'buyer' : 'seller',
      listing: { id: l.id, title: l.title, cover: l.cover },
      buyer: who(o.buyer_id), seller: who(o.seller_id),
      item: o.item_cents, shipping: o.shipping_cents, fee: o.fee_cents, total: o.total_cents,
      address: { name: o.ship_name, address: o.ship_address, city: o.ship_city, postcode: o.ship_postcode, country: o.ship_country },
      tracking: o.tracking, createdAt: o.created_at, updatedAt: o.updated_at, conversationId: conv ? conv.id : null,
      reviewed: !!db.get('SELECT 1 AS x FROM reviews WHERE order_id = ? AND reviewer_id = ?', o.id, user.id)
    };
  }
  function myOrder(id, user) {
    const o = db.get('SELECT * FROM orders WHERE id = ?', id);
    if (!o || (o.buyer_id !== user.id && o.seller_id !== user.id)) throw new HttpError(404, 'Order not found.');
    return o;
  }
  function orderNote(o, senderId, text) {
    const c = db.get('SELECT id FROM conversations WHERE listing_id = ? AND buyer_id = ?', o.listing_id, o.buyer_id);
    if (c) addMessage(c.id, senderId, 'system', text);
  }

  // ---------- routes ----------
  const routes = [];
  const route = (method, pattern, handler, opts = {}) => {
    const keys = [];
    const re = new RegExp('^' + pattern.replace(/:(\w+)/g, (_, k) => { keys.push(k); return '(\\d+)'; }) + '$');
    routes.push({ method, re, keys, handler, auth: opts.auth !== false, big: !!opts.big });
  };

  route('GET', '/api/meta', () => meta, { auth: false });

  route('POST', '/api/auth/register', ({ req, res, body }) => {
    limit(req, 'register', 30, 3600e3);
    const username = str(body.username, 'Username', { min: 3, max: 20 });
    if (!/^[A-Za-z0-9_]+$/.test(username)) throw bad('Username can only contain letters, numbers and underscores.');
    const email = str(body.email, 'Email', { max: 120 }).toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw bad('Enter a valid email address.');
    if (typeof body.password !== 'string' || body.password.length < 8 || body.password.length > 200) throw bad('Password must be at least 8 characters.');
    if (db.get('SELECT 1 AS x FROM users WHERE email = ?', email)) throw new HttpError(409, 'An account with this email already exists.');
    if (db.get('SELECT 1 AS x FROM users WHERE username = ?', username)) throw new HttpError(409, 'That username is taken.');
    const palette = ['#7a5cc4', '#2a9d8f', '#c9713a', '#c2557a', '#4a78c2', '#6a8f3c', '#a8589e'];
    const id = db.run('INSERT INTO users (email, username, password_hash, avatar_color, created_at) VALUES (?,?,?,?,?)',
      email, username, hashPassword(body.password), palette[crypto.randomInt(palette.length)], now()).id;
    startSession(res, id);
    return { user: privateUser(db.get('SELECT * FROM users WHERE id = ?', id)) };
  }, { auth: false });

  route('POST', '/api/auth/login', ({ req, res, body }) => {
    limit(req, 'login', 30, 600e3);
    const login = str(body.login, 'Email or username', { max: 120 });
    const u = db.get('SELECT * FROM users WHERE email = ? OR username = ?', login, login);
    if (!u || typeof body.password !== 'string' || !verifyPassword(body.password, u.password_hash)) {
      throw new HttpError(401, 'Wrong email, username or password.');
    }
    startSession(res, u.id);
    return { user: privateUser(u) };
  }, { auth: false });

  route('POST', '/api/auth/logout', ({ req, res }) => {
    const token = cookieOf(req);
    if (token) db.run('DELETE FROM sessions WHERE token_hash = ?', sha(token));
    setCookie(res, '', 0);
    return { ok: true };
  }, { auth: false });

  route('GET', '/api/me', ({ user }) => {
    if (!user) return { user: null, unread: 0 };
    const unread = db.get(`SELECT COUNT(*) AS n FROM conversations WHERE (buyer_id = ? AND last_message_id > buyer_read)
      OR (seller_id = ? AND last_message_id > seller_read)`, user.id, user.id).n;
    return { user: privateUser(user), unread };
  }, { auth: false });

  route('PATCH', '/api/me', ({ user, body }) => {
    db.run('UPDATE users SET bio = ?, location = ? WHERE id = ?',
      str(body.bio, 'Bio', { max: 300, required: false }), str(body.location, 'Location', { max: 60, required: false }), user.id);
    return { user: privateUser(db.get('SELECT * FROM users WHERE id = ?', user.id)) };
  });

  route('GET', '/api/users/:id', ({ params }) => {
    const u = db.get('SELECT * FROM users WHERE id = ?', params.id);
    if (!u) throw new HttpError(404, 'Member not found.');
    const reviews = db.all(`SELECT r.rating, r.comment, r.created_at, u.id AS uid, u.username, u.avatar_color FROM reviews r
      JOIN users u ON u.id = r.reviewer_id WHERE r.reviewee_id = ? ORDER BY r.id DESC LIMIT 50`, u.id)
      .map((r) => ({ rating: r.rating, comment: r.comment, createdAt: r.created_at, reviewer: { id: r.uid, username: r.username, color: r.avatar_color } }));
    const sold = db.get(`SELECT COUNT(*) AS n FROM orders WHERE seller_id = ? AND status = 'completed'`, u.id).n;
    return { user: { ...publicUser(u), soldCount: sold }, reviews };
  }, { auth: false });

  route('GET', '/api/listings', ({ query, user }) => {
    const where = [];
    const args = [user ? user.id : 0];
    const seller = query.get('seller');
    if (seller) {
      where.push('l.seller_id = ?', `l.status IN ('active', 'sold')`);
      args.push(Number(seller) || 0);
    } else {
      where.push(`l.status = 'active'`);
    }
    const q = (query.get('q') || '').trim().slice(0, 80);
    if (q) {
      for (const word of q.split(/\s+/).slice(0, 6)) {
        const like = `%${word.replace(/[\\%_]/g, '\\$&')}%`;
        where.push(`(l.title LIKE ? ESCAPE '\\' OR l.description LIKE ? ESCAPE '\\' OR l.crystal LIKE ? ESCAPE '\\' OR l.category LIKE ? ESCAPE '\\')`);
        args.push(like, like, like, like);
      }
    }
    for (const [key, list] of [['category', meta.categories], ['crystal', meta.crystals], ['metal', meta.metals], ['condition', meta.conditions], ['treatment', meta.treatments]]) {
      const v = query.get(key);
      if (v && list.includes(v)) { where.push(`l.${key} = ?`); args.push(v); }
    }
    const state = query.get('state');
    if (state === 'New') where.push(`l.condition LIKE 'New%'`);
    if (state === 'Pre-used') where.push(`l.condition LIKE 'Pre-used%'`);
    const min = Math.round(parseFloat(query.get('min')) * 100);
    const max = Math.round(parseFloat(query.get('max')) * 100);
    if (Number.isFinite(min)) { where.push('l.price_cents >= ?'); args.push(min); }
    if (Number.isFinite(max)) { where.push('l.price_cents <= ?'); args.push(max); }
    const order = { price_asc: 'l.price_cents ASC, l.id DESC', price_desc: 'l.price_cents DESC, l.id DESC' }[query.get('sort')]
      || `CASE l.status WHEN 'active' THEN 0 ELSE 1 END, l.created_at DESC, l.id DESC`;
    const page = Math.max(1, Math.min(500, parseInt(query.get('page'), 10) || 1));
    const cond = where.join(' AND ');
    const total = db.get(`SELECT COUNT(*) AS n FROM listings l WHERE ${cond}`, ...args.slice(1)).n;
    const rows = db.all(`${LISTING_SQL} WHERE ${cond} ORDER BY ${order} LIMIT ? OFFSET ?`, ...args, PAGE_SIZE, (page - 1) * PAGE_SIZE);
    return { listings: rows.map((r) => listingJson(r)), total, page, pages: Math.max(1, Math.ceil(total / PAGE_SIZE)) };
  }, { auth: false });

  route('GET', '/api/listings/:id', ({ params, user }) => {
    const r = getListing(params.id, user && user.id);
    if (!user || user.id !== r.seller_id) db.run('UPDATE listings SET views = views + 1 WHERE id = ?', r.id);
    const out = { listing: listingJson(r, true) };
    if (user && user.id !== r.seller_id) {
      if (r.status === 'active') out.quote = quote(r, user.id);
      const c = db.get('SELECT id FROM conversations WHERE listing_id = ? AND buyer_id = ?', r.id, user.id);
      out.conversationId = c ? c.id : null;
    }
    if (user && r.status === 'sold') {
      const o = db.get(`SELECT id FROM orders WHERE listing_id = ? AND status != 'cancelled' AND (buyer_id = ? OR seller_id = ?)`, r.id, user.id, user.id);
      out.orderId = o ? o.id : null;
    }
    return out;
  }, { auth: false });

  route('POST', '/api/listings', ({ req, user, body }) => {
    limit(req, 'list', 60, 3600e3);
    const f = listingFields(body);
    const urls = body.images.map(saveImage);
    try {
      const id = db.tx(() => {
        const lid = db.run(`INSERT INTO listings (seller_id, title, description, category, crystal, metal, condition, treatment, origin, size, price_cents, shipping_cents, created_at)
          VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`, user.id, f.title, f.description, f.category, f.crystal, f.metal, f.condition, f.treatment, f.origin, f.size, f.price, f.shipping, now()).id;
        urls.forEach((u, i) => db.run('INSERT INTO listing_images (listing_id, url, position) VALUES (?,?,?)', lid, u, i));
        return lid;
      });
      return { listing: listingJson(getListing(id, user.id), true) };
    } catch (e) { urls.forEach(removeFile); throw e; }
  }, { big: true });

  route('PATCH', '/api/listings/:id', ({ params, user, body }) => {
    const r = getListing(params.id, user.id);
    if (r.seller_id !== user.id) throw new HttpError(403, 'You can only edit your own listings.');
    if (r.status !== 'active') throw bad('Sold listings can no longer be edited.');
    const f = listingFields(body);
    const existing = db.all('SELECT url FROM listing_images WHERE listing_id = ?', r.id).map((i) => i.url);
    const kept = new Set();
    const created = [];
    let urls;
    try {
      urls = body.images.map((img) => {
        if (img.startsWith('/uploads/')) {
          if (!existing.includes(img) || kept.has(img)) throw bad('Invalid photos.');
          kept.add(img);
          return img;
        }
        const u = saveImage(img);
        created.push(u);
        return u;
      });
      db.tx(() => {
        db.run(`UPDATE listings SET title=?, description=?, category=?, crystal=?, metal=?, condition=?, treatment=?, origin=?, size=?, price_cents=?, shipping_cents=? WHERE id=?`,
          f.title, f.description, f.category, f.crystal, f.metal, f.condition, f.treatment, f.origin, f.size, f.price, f.shipping, r.id);
        db.run('DELETE FROM listing_images WHERE listing_id = ?', r.id);
        urls.forEach((u, i) => db.run('INSERT INTO listing_images (listing_id, url, position) VALUES (?,?,?)', r.id, u, i));
        // A price change invalidates offers that were agreed against the old price.
        if (f.price !== r.price_cents) db.run(`UPDATE offers SET status = 'cancelled' WHERE listing_id = ? AND status IN ('pending', 'accepted')`, r.id);
      });
    } catch (e) { created.forEach(removeFile); throw e; }
    existing.filter((u) => !kept.has(u)).forEach(removeFile);
    return { listing: listingJson(getListing(r.id, user.id), true) };
  }, { big: true });

  route('DELETE', '/api/listings/:id', ({ params, user }) => {
    const r = getListing(params.id, user.id);
    if (r.seller_id !== user.id) throw new HttpError(403, 'You can only delete your own listings.');
    if (r.status !== 'active') throw bad('Sold listings cannot be deleted.');
    db.tx(() => {
      db.run(`UPDATE listings SET status = 'removed' WHERE id = ?`, r.id);
      db.run(`UPDATE offers SET status = 'cancelled' WHERE listing_id = ? AND status IN ('pending', 'accepted')`, r.id);
      db.run('DELETE FROM favorites WHERE listing_id = ?', r.id);
    });
    return { ok: true };
  });

  route('PUT', '/api/listings/:id/favorite', ({ params, user }) => {
    const r = getListing(params.id, user.id);
    db.run('INSERT OR IGNORE INTO favorites (user_id, listing_id, created_at) VALUES (?,?,?)', user.id, r.id, now());
    return { isFavorite: true, favoriteCount: db.get('SELECT COUNT(*) AS n FROM favorites WHERE listing_id = ?', r.id).n };
  });
  route('DELETE', '/api/listings/:id/favorite', ({ params, user }) => {
    db.run('DELETE FROM favorites WHERE user_id = ? AND listing_id = ?', user.id, params.id);
    return { isFavorite: false, favoriteCount: db.get('SELECT COUNT(*) AS n FROM favorites WHERE listing_id = ?', params.id).n };
  });
  route('GET', '/api/favorites', ({ user }) => {
    const rows = db.all(`${LISTING_SQL} JOIN favorites fv ON fv.listing_id = l.id AND fv.user_id = ? WHERE l.status != 'removed' ORDER BY fv.created_at DESC`, user.id, user.id);
    return { listings: rows.map((r) => listingJson(r)) };
  });

  route('POST', '/api/listings/:id/report', ({ req, params, user, body }) => {
    limit(req, 'report', 20, 3600e3);
    const r = getListing(params.id, user.id);
    db.run('INSERT INTO reports (listing_id, reporter_id, reason, created_at) VALUES (?,?,?,?)', r.id, user.id, str(body.reason, 'Reason', { min: 5, max: 500 }), now());
    return { ok: true };
  });

  // ----- messaging & offers -----
  route('GET', '/api/conversations', ({ user }) => {
    const rows = db.all('SELECT * FROM conversations WHERE (buyer_id = ? OR seller_id = ?) AND last_message_id > 0 ORDER BY updated_at DESC LIMIT 200', user.id, user.id);
    return { conversations: rows.map((c) => conversationJson(c, user)) };
  });

  function buyerListing(listingId, user) {
    const l = getListing(listingId, user.id);
    if (l.seller_id === user.id) throw bad('This is your own listing.');
    return l;
  }
  function validOffer(l, amount) {
    cents(amount, 'Offer', { min: 100 });
    if (amount >= l.price_cents) throw bad('An offer must be lower than the asking price.');
    if (amount < Math.ceil(l.price_cents * meta.minOfferPercent / 100)) throw bad(`Offers must be at least ${meta.minOfferPercent}% of the asking price.`);
  }
  function makeOffer(conv, l, user, amount) {
    db.run(`UPDATE offers SET status = 'cancelled' WHERE listing_id = ? AND buyer_id = ? AND status = 'pending'`, l.id, user.id);
    const oid = db.run('INSERT INTO offers (conversation_id, listing_id, buyer_id, amount_cents, created_at) VALUES (?,?,?,?,?)', conv.id, l.id, user.id, amount, now()).id;
    addMessage(conv.id, user.id, 'offer', '', oid);
  }

  // Start (or continue) a conversation about a listing with a first message and/or an offer.
  route('POST', '/api/conversations', ({ req, user, body }) => {
    limit(req, 'msg', 300, 3600e3);
    const l = buyerListing(intParam(body.listingId), user);
    const text = str(body.body, 'Message', { max: 1000, required: body.offer === undefined });
    if (body.offer !== undefined) {
      if (l.status !== 'active') throw bad('This item has already been sold.');
      validOffer(l, body.offer);
    }
    const conv = db.tx(() => {
      const c = ensureConversation(l, user.id);
      if (text) addMessage(c.id, user.id, 'text', text);
      if (body.offer !== undefined) makeOffer(c, l, user, body.offer);
      return c;
    });
    return { conversation: conversationJson(db.get('SELECT * FROM conversations WHERE id = ?', conv.id), user, true) };
  });

  route('GET', '/api/conversations/:id', ({ params, user }) => {
    const c = myConversation(params.id, user);
    db.run(`UPDATE conversations SET ${c.buyer_id === user.id ? 'buyer_read' : 'seller_read'} = last_message_id WHERE id = ?`, c.id);
    return { conversation: conversationJson(db.get('SELECT * FROM conversations WHERE id = ?', c.id), user, true) };
  });

  route('POST', '/api/conversations/:id/messages', ({ req, params, user, body }) => {
    limit(req, 'msg', 300, 3600e3);
    const c = myConversation(params.id, user);
    addMessage(c.id, user.id, 'text', str(body.body, 'Message', { max: 1000 }));
    return { conversation: conversationJson(db.get('SELECT * FROM conversations WHERE id = ?', c.id), user, true) };
  });

  route('POST', '/api/offers/:id/:action', ({ params, user }) => {
    const action = { 1: 'accept', 2: 'decline', 3: 'cancel' }[params.action];
    const o = db.get('SELECT * FROM offers WHERE id = ?', params.id);
    if (!o || !action) throw new HttpError(404, 'Offer not found.');
    const c = myConversation(o.conversation_id, user);
    if (o.status !== 'pending') throw bad('This offer is no longer open.');
    const amount = `$${(o.amount_cents / 100).toFixed(2)}`;
    db.tx(() => {
      if (action === 'cancel') {
        if (o.buyer_id !== user.id) throw new HttpError(403, 'Only the buyer can withdraw an offer.');
        db.run(`UPDATE offers SET status = 'cancelled' WHERE id = ?`, o.id);
        addMessage(c.id, user.id, 'system', `Offer of ${amount} withdrawn.`);
      } else {
        if (c.seller_id !== user.id) throw new HttpError(403, 'Only the seller can respond to an offer.');
        const l = db.get('SELECT status FROM listings WHERE id = ?', o.listing_id);
        if (action === 'accept' && l.status !== 'active') throw bad('This item is no longer available.');
        db.run('UPDATE offers SET status = ? WHERE id = ?', action === 'accept' ? 'accepted' : 'declined', o.id);
        addMessage(c.id, user.id, 'system', action === 'accept'
          ? `Offer of ${amount} accepted. The buyer can now check out at this price.` : `Offer of ${amount} declined.`);
      }
    });
    return { conversation: conversationJson(db.get('SELECT * FROM conversations WHERE id = ?', c.id), user, true) };
  });

  // ----- orders -----
  route('POST', '/api/orders', ({ req, user, body }) => {
    limit(req, 'order', 60, 3600e3);
    const l = buyerListing(intParam(body.listingId), user);
    const a = body.address || {};
    const addr = [str(a.name, 'Full name', { min: 2, max: 80 }), str(a.address, 'Street address', { min: 3, max: 120 }),
      str(a.city, 'City', { min: 2, max: 60 }), str(a.postcode, 'ZIP / postcode', { min: 3, max: 12 }), str(a.country, 'Country', { min: 2, max: 60 })];
    const id = db.tx(() => {
      const p = quote(l, user.id);
      // The status guard makes a double purchase impossible: only one request can flip active -> sold.
      if (db.run(`UPDATE listings SET status = 'sold' WHERE id = ? AND status = 'active'`, l.id).changes !== 1) {
        throw new HttpError(409, 'Sorry, this item has just been sold.');
      }
      const t = now();
      const oid = db.run(`INSERT INTO orders (listing_id, buyer_id, seller_id, item_cents, shipping_cents, fee_cents, total_cents,
        ship_name, ship_address, ship_city, ship_postcode, ship_country, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
        l.id, user.id, l.seller_id, p.item, p.shipping, p.fee, p.total, ...addr, t, t).id;
      db.run(`UPDATE offers SET status = 'declined' WHERE listing_id = ? AND status = 'pending'`, l.id);
      const c = ensureConversation(l, user.id);
      addMessage(c.id, user.id, 'system', `Order #${oid} placed for $${(p.item / 100).toFixed(2)}. Seller: please ship the item.`);
      return oid;
    });
    return { order: orderJson(db.get('SELECT * FROM orders WHERE id = ?', id), user) };
  });

  route('GET', '/api/orders', ({ user }) => {
    const rows = db.all('SELECT * FROM orders WHERE buyer_id = ? OR seller_id = ? ORDER BY id DESC LIMIT 200', user.id, user.id);
    return { orders: rows.map((o) => orderJson(o, user)) };
  });
  route('GET', '/api/orders/:id', ({ params, user }) => ({ order: orderJson(myOrder(params.id, user), user) }));

  function transition(o, from, to) {
    if (db.run('UPDATE orders SET status = ?, updated_at = ? WHERE id = ? AND status = ?', to, now(), o.id, from).changes !== 1) {
      throw bad('This order has already moved on. Refresh the page to see its current status.');
    }
  }
  route('POST', '/api/orders/:id/ship', ({ params, user, body }) => {
    const o = myOrder(params.id, user);
    if (o.seller_id !== user.id) throw new HttpError(403, 'Only the seller can mark an order as shipped.');
    const tracking = str(body.tracking, 'Tracking number', { max: 60, required: false });
    db.tx(() => {
      transition(o, 'paid', 'shipped');
      db.run('UPDATE orders SET tracking = ? WHERE id = ?', tracking, o.id);
      orderNote(o, user.id, `Order #${o.id} shipped${tracking ? ` (tracking: ${tracking})` : ''}.`);
    });
    return { order: orderJson(myOrder(o.id, user), user) };
  });
  route('POST', '/api/orders/:id/receive', ({ params, user }) => {
    const o = myOrder(params.id, user);
    if (o.buyer_id !== user.id) throw new HttpError(403, 'Only the buyer can confirm delivery.');
    db.tx(() => {
      transition(o, 'shipped', 'completed');
      db.run('UPDATE users SET balance_cents = balance_cents + ? WHERE id = ?', o.item_cents + o.shipping_cents, o.seller_id);
      orderNote(o, user.id, `Order #${o.id} received. Payment released to the seller.`);
    });
    return { order: orderJson(myOrder(o.id, user), user) };
  });
  route('POST', '/api/orders/:id/cancel', ({ params, user }) => {
    const o = myOrder(params.id, user);
    db.tx(() => {
      transition(o, 'paid', 'cancelled');
      db.run(`UPDATE listings SET status = 'active' WHERE id = ? AND status = 'sold'`, o.listing_id);
      orderNote(o, user.id, `Order #${o.id} cancelled and refunded. The item is for sale again.`);
    });
    return { order: orderJson(myOrder(o.id, user), user) };
  });
  route('POST', '/api/orders/:id/review', ({ params, user, body }) => {
    const o = myOrder(params.id, user);
    if (o.status !== 'completed') throw bad('You can leave a review once the order is complete.');
    if (!Number.isInteger(body.rating) || body.rating < 1 || body.rating > 5) throw bad('Choose a rating from 1 to 5 stars.');
    const comment = str(body.comment, 'Comment', { max: 500, required: false });
    if (db.get('SELECT 1 AS x FROM reviews WHERE order_id = ? AND reviewer_id = ?', o.id, user.id)) throw new HttpError(409, 'You have already reviewed this order.');
    db.run('INSERT INTO reviews (order_id, reviewer_id, reviewee_id, rating, comment, created_at) VALUES (?,?,?,?,?,?)',
      o.id, user.id, o.buyer_id === user.id ? o.seller_id : o.buyer_id, body.rating, comment, now());
    return { order: orderJson(myOrder(o.id, user), user) };
  });

  // ---------- http plumbing ----------
  function send(res, status, data) {
    const body = JSON.stringify(data);
    res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Content-Length': Buffer.byteLength(body), 'Cache-Control': 'no-store' });
    res.end(body);
  }
  function readBody(req, maxBytes) {
    return new Promise((resolve, reject) => {
      if (!/^application\/json\b/i.test(req.headers['content-type'] || '')) return reject(new HttpError(415, 'Requests must be JSON.'));
      const chunks = [];
      let size = 0;
      req.on('data', (c) => {
        size += c.length;
        if (size > maxBytes) { reject(new HttpError(413, 'That upload is too large. Try fewer or smaller photos.')); req.destroy(); }
        else chunks.push(c);
      });
      req.on('end', () => {
        try {
          const v = JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}');
          if (!v || typeof v !== 'object' || Array.isArray(v)) throw new Error('not an object');
          resolve(v);
        } catch { reject(bad('Invalid request.')); }
      });
      req.on('error', reject);
    });
  }
  function serveFile(res, baseDir, rel, cache) {
    const file = path.join(baseDir, path.normalize(rel));
    if (!file.startsWith(baseDir + path.sep)) { res.writeHead(404); return res.end('Not found'); }
    fs.stat(file, (err, st) => {
      if (err || !st.isFile()) { res.writeHead(404, { 'Content-Type': 'text/plain' }); return res.end('Not found'); }
      res.writeHead(200, { 'Content-Type': MIME[path.extname(file).toLowerCase()] || 'application/octet-stream', 'Content-Length': st.size, 'Cache-Control': cache });
      fs.createReadStream(file).pipe(res);
    });
  }

  async function handle(req, res) {
    const url = new URL(req.url, 'http://localhost');
    let pathname;
    try { pathname = decodeURIComponent(url.pathname); } catch { pathname = '/\0'; }
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'same-origin');
    res.setHeader('Content-Security-Policy', "default-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; script-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'");

    if (!pathname.startsWith('/api/')) {
      if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405); return res.end(); }
      if (pathname.includes('\0')) { res.writeHead(404); return res.end('Not found'); }
      if (pathname.startsWith('/uploads/')) return serveFile(res, uploadsDir, pathname.slice(9), 'public, max-age=604800, immutable');
      return serveFile(res, PUBLIC_DIR, pathname === '/' ? 'index.html' : pathname.slice(1), 'no-cache');
    }

    try {
      // /api/offers/:id/accept etc: map the verb onto the numeric route parameter.
      const verb = /^\/api\/offers\/\d+\/(accept|decline|cancel)$/.exec(pathname);
      const lookup = verb ? pathname.replace(/[a-z]+$/, String({ accept: 1, decline: 2, cancel: 3 }[verb[1]])) : pathname;
      let match;
      const r = routes.find((x) => x.method === req.method && (match = x.re.exec(lookup)));
      if (!r) throw new HttpError(404, 'Not found.');
      const user = currentUser(req);
      if (r.auth && !user) throw new HttpError(401, 'Please log in to continue.');
      const params = {};
      r.keys.forEach((k, i) => { params[k] = Number(match[i + 1]); });
      const body = ['POST', 'PATCH'].includes(req.method) ? await readBody(req, r.big ? 20 * 1024 * 1024 : 64 * 1024) : {};
      const out = await r.handler({ req, res, params, query: url.searchParams, body, user });
      send(res, 200, out);
    } catch (e) {
      if (res.headersSent) return res.end();
      if (e instanceof HttpError) return send(res, e.status, { error: e.message });
      console.error(e);
      send(res, 500, { error: 'Something went wrong on our side. Please try again.' });
    }
  }

  const server = http.createServer((req, res) => { handle(req, res); });
  server.on('close', () => db.close());
  // Sweep expired sessions and stale rate-limit buckets hourly.
  const sweep = setInterval(() => {
    db.run('DELETE FROM sessions WHERE expires_at < ?', Date.now());
    for (const [k, b] of buckets) if (b.reset < Date.now()) buckets.delete(k);
  }, 3600e3);
  sweep.unref();
  return server;
}

module.exports = { createApp };

if (require.main === module) {
  const port = Number(process.env.PORT) || 3000;
  createApp().listen(port, () => console.log(`Facet is running at http://localhost:${port}`));
}
