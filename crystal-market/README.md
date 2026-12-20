# Facet — a marketplace for natural crystal jewelry

A peer-to-peer marketplace in the style of Vinted, only for jewelry set with **natural** stones.
Every listing is marked **New** or **Pre-used**.

It is a separate app from BrightSprouts and lives entirely in this folder. It needs a Node server,
so it is excluded from the Hostinger FTP deploy of the static site.

## Run it

Needs Node 22.13 or newer. There is nothing to install.

```bash
cd crystal-market
npm start            # http://localhost:3000
```

The first start creates `data/` (the SQLite database and uploaded photos) and fills the shop with
18 demo listings from three demo sellers. Log in as one of them with `moonstone_maya`,
`river_and_stone` or `quartz_attic`, password `crystal123`, or sign up as a new member.

| Setting | Default | Purpose |
|---|---|---|
| `PORT` | `3000` | Port to listen on |
| `DATA_DIR` | `./data` | Where the database and photos are stored. Back this folder up. |
| `COOKIE_SECURE` | unset | Set to `1` when served over HTTPS |

## What it does

- **Browse** without an account: search, category chips, filters for new / pre-used, crystal, metal,
  treatment and price, sorting, paging.
- **Sell**: up to 5 photos (resized in the browser), crystal, treatment, origin, metal, size, price
  and shipping. Sellers must confirm the stone is natural; dyed, synthetic and glass are not options.
- **Favorites**, **member profiles** with ratings and reviews, **report a listing**.
- **Messages and offers**: buyers message sellers and make offers (at least 50% of the asking
  price); sellers accept or decline; an accepted offer becomes that buyer's checkout price.
- **Orders**: checkout with a shipping address and a buyer-protection fee (5% + $0.70), then
  paid → shipped → received. The seller's balance is credited when the buyer confirms delivery.
  Either side can cancel before shipping, which puts the piece back on sale. Both sides can review.

## What it does not do yet

- **Payments are simulated.** No card is collected and no money moves; balances are numbers in the
  database. Taking real money needs a payment provider that supports marketplaces (for example
  Stripe Connect) and a way to pay sellers out.
- No email (verification, password reset, notifications) and no admin screen: reports are stored in
  the `reports` table but nothing reviews them.
- One server process with a local SQLite file. That is fine for a small community, not for
  running several servers behind a load balancer.

## Tests

```bash
npm test             # API tests: accounts, listings, offers, orders, reviews, hardening
npm run test:e2e     # two-member browser walk-through; needs Playwright installed
```
