'use strict';
// Demo content so a fresh install is not an empty shop. Runs once, only when there are no users.
const fs = require('node:fs');
const path = require('node:path');

const COLORS = {
  'Amethyst': ['#b79be8', '#6b3fa0'], 'Rose Quartz': ['#f7c9d4', '#d98aa0'], 'Clear Quartz': ['#f4f6fa', '#b9c4d6'],
  'Citrine': ['#f8d77a', '#d4941e'], 'Smoky Quartz': ['#b8a595', '#6a584b'], 'Labradorite': ['#8fb6c9', '#3d5a73'],
  'Moonstone': ['#eef1fb', '#a9b7e0'], 'Turquoise': ['#7fd6cf', '#2a9d99'], 'Lapis Lazuli': ['#5b7bd6', '#1f3a93'],
  "Tiger's Eye": ['#d9a14a', '#7a4a12'], 'Black Tourmaline': ['#5a5a66', '#17171d'], 'Aquamarine': ['#bfe6ef', '#63b3c9'],
  'Garnet': ['#c9485b', '#7a1022'], 'Jade': ['#9fd3a6', '#3f8f55'], 'Malachite': ['#4fb58a', '#0f6b4a'],
  'Opal': ['#f3eefc', '#b9d8e8'], 'Obsidian': ['#4a4a52', '#0d0d12'], 'Fluorite': ['#b5e0c4', '#8a6fc4'],
  'Amber': ['#f2b04a', '#b5651d'], 'Carnelian': ['#f08a4b', '#b23a12'], 'Aventurine': ['#9ed6a0', '#4c9a5a'],
  'Peridot': ['#cfe26a', '#7ea31f'], 'Other': ['#d8d2e6', '#8f86a8']
};
const METALS = { silver: '#b9bcc6', gold: '#cfa349', copper: '#b9714a', cord: '#6b5546' };

function gem(cx, cy, r, id) {
  // A faceted stone: an irregular hexagon cut into light and dark planes.
  const p = [[0, -1.25], [0.85, -0.55], [0.7, 0.6], [0, 1.25], [-0.7, 0.6], [-0.85, -0.55]]
    .map(([x, y]) => [cx + x * r, cy + y * r]);
  const pt = (a) => a.map((v) => v.toFixed(1)).join(',');
  const c = [cx, cy - r * 0.1];
  let out = `<polygon points="${p.map(pt).join(' ')}" fill="url(#${id})" stroke="rgba(255,255,255,.55)" stroke-width="1.5"/>`;
  const shade = ['rgba(255,255,255,.38)', 'rgba(255,255,255,.12)', 'rgba(0,0,0,.14)', 'rgba(0,0,0,.24)', 'rgba(0,0,0,.08)', 'rgba(255,255,255,.22)'];
  for (let i = 0; i < 6; i++) {
    out += `<polygon points="${pt(p[i])} ${pt(p[(i + 1) % 6])} ${pt(c)}" fill="${shade[i]}"/>`;
  }
  return out;
}

function artwork(category, crystal, metalKey, variant) {
  const [light, dark] = COLORS[crystal] || COLORS.Other;
  const m = METALS[metalKey] || METALS.silver;
  const bgs = [['#f6f1ea', '#e9dfd2'], ['#efece8', '#dcd6cf'], ['#f3ede4', '#e4d6c3'], ['#eeeaf0', '#dcd4e2']];
  const [b1, b2] = bgs[variant % bgs.length];
  let body = '';
  if (category === 'Necklaces' || category === 'Pendants') {
    body = `<path d="M90 40 Q300 470 510 40" fill="none" stroke="${m}" stroke-width="5" stroke-linecap="round"/>
      <circle cx="300" cy="262" r="11" fill="none" stroke="${m}" stroke-width="5"/>${gem(300, 360, 72, 'g')}`;
  } else if (category === 'Bracelets' || category === 'Anklets') {
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      const x = 300 + Math.cos(a) * 165, y = 310 + Math.sin(a) * 120;
      body += `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="31" fill="url(#g)" stroke="rgba(255,255,255,.5)" stroke-width="1.5"/>
        <circle cx="${(x - 9).toFixed(1)}" cy="${(y - 10).toFixed(1)}" r="8" fill="rgba(255,255,255,.45)"/>`;
    }
  } else if (category === 'Rings') {
    body = `<ellipse cx="300" cy="390" rx="118" ry="128" fill="none" stroke="${m}" stroke-width="22"/>
      <ellipse cx="300" cy="390" rx="118" ry="128" fill="none" stroke="rgba(255,255,255,.35)" stroke-width="5"/>${gem(300, 232, 62, 'g')}`;
  } else if (category === 'Earrings') {
    for (const x of [205, 395]) {
      body += `<path d="M${x} 120 q26 -46 0 -60 q-26 14 0 60 v86" fill="none" stroke="${m}" stroke-width="5" stroke-linecap="round"/>${gem(x, 300, 56, 'g')}`;
    }
  } else if (category === 'Brooches') {
    body = `<line x1="150" y1="430" x2="450" y2="180" stroke="${m}" stroke-width="6" stroke-linecap="round"/>
      <circle cx="300" cy="305" r="118" fill="none" stroke="${m}" stroke-width="12"/>${gem(300, 305, 66, 'g')}`;
  } else {
    body = `<path d="M150 40 Q300 330 450 40" fill="none" stroke="${m}" stroke-width="5" stroke-linecap="round"/>${gem(300, 250, 50, 'g')}
      ${gem(170, 450, 38, 'g')}${gem(430, 450, 38, 'g')}`;
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 600" width="600" height="600">
<defs><linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${b1}"/><stop offset="1" stop-color="${b2}"/></linearGradient>
<linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${light}"/><stop offset="1" stop-color="${dark}"/></linearGradient></defs>
<rect width="600" height="600" fill="url(#bg)"/><ellipse cx="300" cy="540" rx="210" ry="22" fill="rgba(0,0,0,.07)"/>${body}</svg>`;
}

const USERS = [
  { username: 'moonstone_maya', email: 'maya@example.com', location: 'Portland, OR', color: '#7a5cc4',
    bio: 'Silversmith and stone hoarder. Everything I sell is from my own collection or my bench.' },
  { username: 'river_and_stone', email: 'river@example.com', location: 'Asheville, NC', color: '#2a9d8f',
    bio: 'Rockhound for twenty years. I only list pieces I can trace back to a mine or a trusted cutter.' },
  { username: 'quartz_attic', email: 'attic@example.com', location: 'Santa Fe, NM', color: '#c9713a',
    bio: 'Clearing out a lifetime of vintage Southwestern and estate jewelry. Fast shipping.' }
];

// [seller, title, category, crystal, metal, metalKey, condition, treatment, origin, size, price, shipping, description]
const LISTINGS = [
  [0, 'Raw amethyst point necklace', 'Necklaces', 'Amethyst', 'Sterling Silver', 'silver', 'Pre-used – like new', 'Untreated', 'Uruguay', '18 in chain', 4200, 450, 'A deep purple Uruguayan amethyst point, wire-wrapped by hand on an 18 inch sterling chain. Worn a handful of times. Small natural inclusion near the tip, which I think is the best part.'],
  [1, 'Rose quartz beaded bracelet, 8mm', 'Bracelets', 'Rose Quartz', 'Cord / Thread', 'cord', 'New – without tags', 'Untreated', 'Madagascar', 'Fits 6.5–7.5 in wrist', 1800, 400, 'Soft pink Madagascar rose quartz, 8mm rounds on strong elastic. Never worn. Natural colour, not dyed, so the beads vary a little from one to the next.'],
  [2, 'Vintage turquoise ring, size 7', 'Rings', 'Turquoise', 'Sterling Silver', 'silver', 'Pre-used – good', 'Stabilised', 'Arizona, USA', 'US 7', 8500, 500, 'Estate find. Stabilised Kingman turquoise in a hand-stamped sterling bezel. Some patina on the band, stone is secure and unchipped.'],
  [0, 'Rainbow moonstone drop earrings', 'Earrings', 'Moonstone', 'Sterling Silver', 'silver', 'New – with tags', 'Untreated', 'India', '1.2 in drop', 3600, 400, 'Strong blue flash on both stones. Made at my bench last month, sterling ear wires. They come in a little linen pouch.'],
  [1, 'Labradorite pendant, strong blue flash', 'Pendants', 'Labradorite', 'Copper', 'copper', 'Pre-used – like new', 'Untreated', 'Madagascar', '1.5 in tall', 2900, 450, 'Freeform labradorite cabochon in a hammered copper setting. The flash is electric blue with a line of gold when it catches the light. Pendant only, no chain.'],
  [2, 'Lapis lazuli strand necklace', 'Necklaces', 'Lapis Lazuli', 'Gold Filled', 'gold', 'Pre-used – like new', 'Untreated', 'Afghanistan', '20 in', 6400, 500, 'Graduated Afghan lapis with natural pyrite flecks, gold-filled clasp. Restrung last year on silk with knots between the beads.'],
  [0, "Tiger's eye signet ring", 'Rings', "Tiger's Eye", 'Brass', 'gold', 'Pre-used – good', 'Untreated', 'South Africa', 'US 9', 2400, 400, 'Chunky brass signet with an oval golden tiger\'s eye. Brass has warmed with wear and polishes up bright if you prefer.'],
  [1, 'Citrine and gold stud earrings', 'Earrings', 'Citrine', 'Gold', 'gold', 'New – without tags', 'Heat-treated', 'Brazil', '5mm stones', 5800, 400, 'Honey-coloured 5mm citrine in 14k gold four-claw settings. Disclosed: like most citrine on the market these are heat-treated amethyst.'],
  [2, 'Carved jade bangle', 'Bracelets', 'Jade', 'None', 'silver', 'Pre-used – like new', 'Untreated', 'Myanmar', '58mm inner diameter', 12000, 600, 'Solid nephrite bangle in a soft apple green. No cracks; one small natural cloud inside the stone. Comes with the box I bought it in.'],
  [0, 'Black tourmaline protection anklet', 'Anklets', 'Black Tourmaline', 'Cord / Thread', 'cord', 'New – without tags', 'Untreated', 'Brazil', 'Adjustable 8.5–10.5 in', 1500, 350, 'Rough-cut black tourmaline chips knotted on waxed cotton with a sliding knot closure.'],
  [1, 'Baltic amber brooch', 'Brooches', 'Amber', 'Sterling Silver', 'silver', 'Pre-used – good', 'Untreated', 'Lithuania', '1.8 in across', 4700, 450, 'Cognac Baltic amber in a silver leaf frame. Pin and catch work well. A few light surface scratches consistent with age.'],
  [2, 'Garnet cluster ring, size 6', 'Rings', 'Garnet', 'Gold Plated', 'gold', 'Pre-used – fair', 'Untreated', 'Czech Republic', 'US 6', 3300, 400, 'Bohemian garnet cluster. Plating has worn through at the back of the band, so priced to match. All stones present.'],
  [0, 'Aquamarine bar necklace', 'Necklaces', 'Aquamarine', 'Gold Filled', 'gold', 'New – with tags', 'Untreated', 'Pakistan', '16 in + 2 in extender', 5200, 450, 'A row of pale sea-blue aquamarine nuggets on a dainty gold-filled chain.'],
  [1, 'Malachite pendant and earring set', 'Sets', 'Malachite', 'Sterling Silver', 'silver', 'Pre-used – like new', 'Untreated', 'DR Congo', 'Pendant 1.2 in', 7400, 550, 'Matching set with strong banding in all three stones. Sterling settings, hallmarked 925.'],
  [2, 'Smoky quartz cocktail ring', 'Rings', 'Smoky Quartz', 'Sterling Silver', 'silver', 'Pre-used – like new', 'Unknown', 'Unknown', 'US 8', 3900, 450, 'Big emerald-cut smoky quartz from an estate lot. I can\'t confirm whether the colour is natural or irradiated, so I\'ve marked treatment as unknown.'],
  [0, 'Green aventurine stacking bracelet', 'Bracelets', 'Aventurine', 'Cord / Thread', 'cord', 'New – without tags', 'Untreated', 'India', 'Fits 6–7 in wrist', 1400, 350, '6mm green aventurine with a single sterling spacer bead.'],
  [1, 'Fluorite teardrop earrings', 'Earrings', 'Fluorite', 'Sterling Silver', 'silver', 'Pre-used – like new', 'Untreated', 'China', '1 in drop', 2600, 400, 'Banded green and purple fluorite teardrops. Fluorite is soft, so keep them out of the bottom of a bag.'],
  [2, 'Ethiopian opal pendant', 'Pendants', 'Opal', 'Gold', 'gold', 'New – without tags', 'Untreated', 'Ethiopia', '0.6 in', 9800, 500, 'Welo opal with green and orange play of colour in a 14k bezel. Solid opal, not a doublet or triplet.']
];

function seedIfEmpty(db, dataDir, hashPassword) {
  if (db.get('SELECT 1 AS x FROM users LIMIT 1')) return false;
  const hash = hashPassword('crystal123');
  db.tx(() => {
    const ids = USERS.map((u, i) => db.run(
      'INSERT INTO users (email, username, password_hash, bio, location, avatar_color, created_at) VALUES (?,?,?,?,?,?,?)',
      u.email, u.username, hash, u.bio, u.location, u.color, new Date(Date.now() - (90 - i * 9) * 864e5).toISOString()).id);
    LISTINGS.forEach((l, i) => {
      const [seller, title, category, crystal, metal, metalKey, condition, treatment, origin, size, price, shipping, description] = l;
      const created = new Date(Date.now() - (LISTINGS.length - i) * 7.3 * 36e5).toISOString();
      const id = db.run(
        `INSERT INTO listings (seller_id, title, description, category, crystal, metal, condition, treatment, origin, size, price_cents, shipping_cents, created_at)
         VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`,
        ids[seller], title, description, category, crystal, metal, condition, treatment, origin, size, price, shipping, created).id;
      const file = `seed-${i + 1}.svg`;
      fs.writeFileSync(path.join(dataDir, 'uploads', file), artwork(category, crystal, metalKey, i));
      db.run('INSERT INTO listing_images (listing_id, url, position) VALUES (?,?,0)', id, `/uploads/${file}`);
    });
  });
  return true;
}

module.exports = { seedIfEmpty };
