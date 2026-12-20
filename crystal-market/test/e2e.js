'use strict';
// Browser walk-through with two members: list, browse, favorite, offer, chat, buy, ship, receive, review.
// Needs Playwright available to `require` (it is not a dependency of the app itself).
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { chromium } = require('playwright');
const { createApp } = require('../server');

const shots = process.env.SHOTS_DIR;
(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'facet-e2e-'));
  const server = createApp({ dataDir: dir, rateLimit: false });
  await new Promise((r) => server.listen(0, r));
  const base = `http://127.0.0.1:${server.address().port}`;
  const browser = await chromium.launch();
  const problems = [];
  const open = async (viewport) => {
    const ctx = await browser.newContext({ viewport });
    const page = await ctx.newPage();
    page.on('console', (m) => { // 4xx responses are expected here (the walk-through submits an invalid form on purpose).
      if (m.type() === 'error' && !/status of 4\d\d/.test(m.text())) problems.push(m.text()); });
    page.on('pageerror', (e) => problems.push(String(e)));
    page.on('dialog', (d) => d.accept());
    return page;
  };
  const shot = async (page, name) => { if (shots) await page.screenshot({ path: path.join(shots, `${name}.png`), fullPage: true }); };
  const signup = async (page, name) => {
    await page.goto(`${base}/#/register`);
    await page.fill('#username', name);
    await page.fill('#email', `${name}@test.dev`);
    await page.fill('#password', 'longenough');
    await page.click('#auth button[type=submit]');
    await page.waitForSelector('#nav a[href="#/sell"]');
  };
  try {
    const seller = await open({ width: 1280, height: 900 });
    const buyer = await open({ width: 390, height: 844 });

    // Anonymous browsing, search and the new / pre-used filter.
    await buyer.goto(base);
    await buyer.waitForSelector('.grid .item');
    assert.equal(await buyer.locator('.grid .item').count(), 18);
    await shot(buyer, 'home-mobile');
    await buyer.selectOption('#filters [name=state]', 'Pre-used');
    await buyer.waitForFunction(() => location.hash.includes('state=Pre-used'));
    await buyer.waitForFunction(() => [...document.querySelectorAll('.grid .item .tag')].every((t) => t.textContent !== 'New'));
    const used = await buyer.locator('.grid .item').count();
    assert.ok(used > 0 && used < 18);
    await buyer.fill('#search input', 'moonstone');
    await buyer.press('#search input', 'Enter');
    await buyer.waitForFunction(() => document.querySelectorAll('.grid .item').length === 1);
    // A logged-out heart click sends you to log in.
    await buyer.click('.grid .item .heart');
    await buyer.waitForSelector('#auth');

    // Seller signs up and lists a piece with an uploaded photo.
    await signup(seller, 'sal_seller');
    await seller.goto(`${base}/#/sell`);
    await seller.waitForSelector('#sell');
    await seller.click('#sell button[type=submit]');
    await seller.waitForFunction(() => document.querySelector('#sell .error').textContent.length > 0);
    const png = path.join(dir, 'p.png');
    fs.writeFileSync(png, Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAoAAAAKCAYAAACNMs+9AAAAFUlEQVR42mNkYPhfz0AEYBxVSF+FAP5FDvcfRYWgAAAAAElFTkSuQmCC', 'base64'));
    await seller.setInputFiles('#file', png);
    await seller.waitForSelector('#photos .photo');
    await seller.fill('#title', 'Hand-wrapped garnet pendant');
    await seller.fill('#description', 'Deep red almandine garnet in copper wire. <b>No treatment</b>.');
    await seller.selectOption('#condition', 'Pre-used – like new');
    await seller.selectOption('#category', 'Pendants');
    await seller.selectOption('#crystal', 'Garnet');
    await seller.selectOption('#treatment', 'Untreated');
    await seller.selectOption('#metal', 'Copper');
    await seller.fill('#price', '40');
    await seller.fill('#shipping', '5');
    await seller.check('#sell [name=natural]');
    await seller.click('#sell button[type=submit]');
    await seller.waitForSelector('.detail h1');
    assert.equal(await seller.textContent('.detail h1'), 'Hand-wrapped garnet pendant');
    assert.equal(await seller.locator('.desc b').count(), 0, 'description must be escaped, not rendered as HTML');
    const itemHash = new URL(seller.url()).hash;
    await shot(seller, 'item-seller');

    // Buyer signs up, favorites, makes an offer.
    await signup(buyer, 'bea_buyer');
    await buyer.goto(`${base}/${itemHash}`);
    await buyer.waitForSelector('#offer');
    await buyer.click('.actions [data-fav]');
    await buyer.waitForFunction(() => document.querySelector('.actions [data-fav]').textContent.includes('Saved (1)'));
    await buyer.click('#offer');
    await buyer.fill('#amount', '32');
    await buyer.click('dialog button[type=submit]');
    await buyer.waitForSelector('.msg.offer');
    await buyer.fill('#send input', 'Would you take $32?');
    await buyer.click('#send button');
    await buyer.waitForFunction(() => document.querySelectorAll('.msg').length === 2);

    // Seller sees the unread badge, accepts, replies.
    await seller.goto(`${base}/#/`);
    await seller.reload();
    await seller.waitForSelector('#nav .badge');
    await seller.goto(`${base}/#/inbox`);
    await seller.click('.rowlink.unread');
    await seller.click('[data-offer=accept]');
    await seller.waitForFunction(() => document.querySelector('#log').textContent.includes('accepted'));
    await seller.fill('#send input', 'Deal!');
    await seller.click('#send button');
    await shot(seller, 'chat-seller');

    // Buyer's open chat picks the reply up by polling, then checks out at the offer price.
    await buyer.waitForFunction(() => document.querySelector('#log').textContent.includes('Deal!'), null, { timeout: 15000 });
    await buyer.click('#bar a.btn');
    await buyer.waitForSelector('#pay');
    assert.match(await buyer.textContent('.summary .total'), /\$39\.30/); // 32 + 5 + (1.60 + 0.70)
    await shot(buyer, 'checkout-mobile');
    await buyer.fill('#name', 'Bea Buyer');
    await buyer.fill('#address', '1 Main St');
    await buyer.fill('#city', 'Denver');
    await buyer.fill('#postcode', '80202');
    await buyer.click('#pay button[type=submit]');
    await buyer.waitForSelector('.steps');
    const orderHash = new URL(buyer.url()).hash;

    // Seller ships, buyer confirms, both review.
    await seller.goto(`${base}/${orderHash}`);
    await seller.fill('#tracking', '1Z999AA1');
    await seller.click('#ship button[type=submit]');
    await seller.waitForFunction(() => document.querySelector('.status').textContent === 'Shipped');
    await buyer.reload();
    await buyer.click('#receive');
    await buyer.waitForSelector('#review');
    await buyer.click('[data-star="5"]');
    await buyer.fill('#comment', 'Gorgeous stone, quick shipping.');
    await buyer.click('#review button[type=submit]');
    await buyer.waitForFunction(() => document.body.textContent.includes('Thanks for your review'));
    await shot(buyer, 'order-mobile');

    await seller.goto(`${base}/#/orders?tab=selling`);
    await seller.waitForSelector('.rowlink .status.completed');
    await seller.click('#nav a[title="My profile"]');
    await seller.waitForSelector('.profile-head');
    assert.match(await seller.textContent('.profile-head'), /\$37\.00/);
    assert.match(await seller.textContent('.profile-head'), /5\.0 \(1 review\)/);
    await seller.click('.tabs a:nth-child(2)');
    await seller.waitForSelector('.review');
    await shot(seller, 'profile-seller');

    // The sold piece is gone from the shop; edit + delete work on another listing.
    await seller.goto(`${base}/#/?q=garnet+pendant`);
    await seller.waitForSelector('.empty');
    await seller.goto(`${base}/#/sell`);
    await seller.setInputFiles('#file', png);
    await seller.fill('#title', 'Temporary listing');
    await seller.fill('#description', 'This will be edited then deleted.');
    for (const [id, v] of [['condition', 'New – with tags'], ['category', 'Rings'], ['crystal', 'Jade'], ['treatment', 'Untreated'], ['metal', 'Gold']]) await seller.selectOption(`#${id}`, v);
    await seller.fill('#price', '10');
    await seller.check('#sell [name=natural]');
    await seller.click('#sell button[type=submit]');
    await seller.waitForSelector('.detail h1');
    await seller.click('.actions a[href^="#/edit/"]');
    await seller.waitForSelector('#sell');
    await seller.fill('#title', 'Temporary listing, edited');
    await seller.click('#sell button[type=submit]');
    await seller.waitForFunction(() => document.querySelector('.detail h1')?.textContent === 'Temporary listing, edited');
    await seller.click('#del');
    await seller.waitForSelector('.profile-head');

    // Logout, then a protected page bounces to login and login returns there.
    await seller.click('#logout');
    await seller.waitForSelector('#nav a[href="#/login"]');
    await seller.goto(`${base}/#/orders`);
    await seller.waitForSelector('#auth');
    await seller.fill('#login', 'sal_seller');
    await seller.fill('#password', 'longenough');
    await seller.click('#auth button[type=submit]');
    await seller.waitForSelector('.tabs');
    assert.match(seller.url(), /#\/orders$/);

    await seller.goto(`${base}/#/`);
    await seller.reload();
    await seller.waitForSelector('.grid .item');
    await shot(seller, 'home-desktop');
    assert.deepEqual(problems, [], 'no console errors');
    console.log('E2E PASSED');
  } catch (e) {
    console.error('E2E FAILED:', e.message, '\nconsole problems:', problems);
    process.exitCode = 1;
  } finally {
    await browser.close();
    await new Promise((r) => server.close(r));
    fs.rmSync(dir, { recursive: true, force: true });
  }
})();
