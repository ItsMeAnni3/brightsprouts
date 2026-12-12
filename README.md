# 🌱 BrightSprouts Academy

A fun, printable learning app for families — **Grades 1–12** lessons in Math, Reading,
Vocabulary, Science & History, **moral-value stories**, and a **custom story maker** —
with a built-in Free/Premium plan structure so you can earn money from subscriptions.

## ▶️ How to run it (right now)

Just **double-click `index.html`** — it opens in your browser. Everything works offline:
accounts, lessons, stories, printing. No installation needed.

## 💡 What's inside

| Feature | Details |
|---|---|
| 📚 Lessons | 84 lessons: Grades 1–12 × 7 subjects (Math, Reading, Vocabulary, Spelling, Writing, Science, History) plus a free Kindergarten section (alphabet, counting to 100, shapes, 100 picture words) — each with a "Let's Learn" section, a fun family activity, and practice questions |
| 🌍 General Knowledge | World geography (7 continents, 195 countries with flags + capitals) and Flora & Fauna (5 plants + 5 animals per country, with photos and scientific names) |
| ⚗️ Additional Material | Colour periodic table (118 elements), the abacus and how to use it, essential formulas for Grades 1–12, printable addition/multiplication tables, **tracing sheets** (A–Z, a–z, 1–100, lightly dashed with handwriting guide lines) and a **colouring book** (36 outline pictures) |
| 🔢 Worksheet generator | **Every subject** generates fresh worksheets — click "New Worksheet" for a reshuffled sheet, endlessly (math problems are fully auto-generated; other subjects draw from expanded question pools) |
| 🖨️ Printing | Every lesson and story has a Print button. Worksheets print with a Name/Date header, answer lines, and an **optional answer key** (parents' checkbox) |
| 📖 Story Library | 50 original stories with morals, in 3 themes: Adventures, Kids Helping Strangers, and Helping at Home — each with discussion questions |
| ✨ Story Maker | Parents enter their child's name, a sidekick, a setting, a theme, and a value — the app writes a personalized story with a moral, ready to print |
| 👤 Accounts | Sign up / log in / account page. Data is stored in the browser (see "Going live" below) |
| ⭐ Monetization | Free plan (Grades 1–2, 10 stories, 2 custom stories) vs Premium **$6.99/month + state sales tax** (everything included). Locked content shows 🔒 and funnels users to sign up or upgrade |

## 💰 How you earn money with this

The app is already structured as a **freemium subscription business**:

1. **Free plan hooks families in** — Grades 1–2 and 10 stories are genuinely useful, so parents sign up.
2. **Locks create the upgrade moment** — the instant a parent taps Grade 3 or story #11, they see the Premium page.
3. **Premium is priced at $6.99/month plus tax**, and includes absolutely everything: every grade, all 15 "Let's Learn" categories, the Code Terminal, the arcade, the Globe and Sprout, for every child in the family.

   `PRICE` near the top of `js/app.js` controls what the page SAYS. What a customer is actually CHARGED lives in Stripe, on the product behind `STRIPE_PAYMENT_LINK`. **Change both together**, or the site advertises one price and the card is billed another. `RULES` controls what is free.

### Turning on REAL payments (the demo checkout → Stripe)

The upgrade button currently simulates a purchase. To collect real money:

1. Create a free account at **stripe.com** → Products → add "Premium Family, $6.99/month subscription".
2. Create a **Payment Link** for it (no coding needed — Stripe generates a checkout URL). Turn on **Stripe Tax** in the settings — it automatically calculates and collects the correct sales tax for each customer's state (this is exactly the "plus tax depending on state" behavior, handled for you).
3. In the Payment Link's settings, set **After payment → redirect customers to**: `https://brightsprouts.academy/#payment-success`
4. In `js/app.js`, paste the link into `STRIPE_PAYMENT_LINK = "..."` near the top. That's the whole switch: the upgrade button now opens real Stripe checkout (with the customer's email pre-filled), and returning customers are auto-upgraded to Premium in that browser.
5. Stripe handles cards, receipts, recurring billing, and state sales tax, and pays out to your bank.

**Honest limitation of this starter setup:** Premium activation happens in the customer's browser via the redirect, not through verified server-side confirmation — and accounts don't sync across devices. This is fine for launch (the content is client-visible anyway), but before scaling up, move to real accounts + Stripe webhooks (Firebase/Supabase) so payment status is verified and follows the user everywhere.

Simpler alternatives: **Gumroad** or **Lemon Squeezy** (even easier than Stripe, they also handle sales tax for you).

### More ways to earn from this same content

- **Sell printable packs** — export lesson worksheets as PDFs and sell bundles on **Teachers Pay Teachers**, **Etsy**, or **Gumroad** ("Grade 3 Complete Pack", "50 Moral Stories eBook").
- **Ads** — once you have traffic, Google AdSense on the free pages.
- **One-time lifetime price** — some parents prefer "$39 forever" to a subscription; you can offer both.

## 🚀 Going live on the internet

1. **Host it free**: drag the `brightsprouts` folder into **netlify.com** (or Vercel / GitHub Pages). You get a real URL in about a minute.
2. **Buy a domain** (~$10/year, e.g. brightsprouts.com) and connect it in Netlify.
3. **Important — real accounts**: this starter stores accounts in each visitor's own browser
   (fine for testing and single-family use, but users can't log in from another device, and the
   premium flag lives on their machine). Before charging real customers, move accounts to a real
   backend — **Firebase Authentication** or **Supabase** are free to start and are the standard
   choice for exactly this kind of app. That's also where you'd verify Stripe subscriptions.

## 🎨 Easy customizations

- **Name & branding**: search-and-replace "BrightSprouts" in `index.html` and `js/app.js`; colors live at the top of `css/styles.css`.
- **Pricing / what's free**: `RULES` and `PRICE` at the top of `js/app.js`.
- **Add lessons**: copy any lesson block in `js/lessons1.js` / `lessons2.js` — the format is self-explanatory.
- **Add stories**: append to `js/stories2.js` following the same pattern (id, title, theme, ages, moral, text).

## ✉️ Contact form — connecting it to your inbox

The Contact page collects name, email, phone (optional), topic and message, with full validation
and a hidden spam trap. **Right now it works with zero setup**: pressing Send opens the visitor's
own email app with the message pre-written to `CONTACT_EMAIL`.

That's fine to launch with, but it has a real drawback: the visitor still has to press send in
their mail app, and people on a phone without a mail account set up may not get one at all —
so you can lose messages. To have messages land straight in your inbox:

1. Go to **web3forms.com** and enter your email in the "Create Access Key" box. No account or
   password — they email you an access key (a long code that looks like a UUID).
2. Paste that key into `CONTACT_ACCESS_KEY = "..."` near the top of `js/app.js`.
3. Done. The form now POSTs to `https://api.web3forms.com/submit` and messages arrive in your inbox
   with the name, email, phone, topic, message and whether they were logged in.

**Why a key and not your email address:** the key stands in for your address, so your real email is
never in the page for spam bots to harvest. (`CONTACT_EMAIL` is still used for the fallback message,
but it's assembled at runtime rather than written out whole, so it doesn't match an address regex.)

If Web3Forms is ever down or rejects a message, the code catches it and tells the visitor to email
you directly, rather than silently swallowing their message.

**Note on the phone field:** it's optional on purpose. Requiring a phone number on a contact form
makes a lot of people abandon it, and you reply by email anyway. To make it required, add
`if (!f.phone) err.phone = "..."` in `sendContact()`.

## 📬 The mailing list — one grade per family

The "Get free printable packs by email" card asks a parent for two things: **their email** and
**which grade** the packs are for. It posts through the same Web3Forms key as the contact form, so
there's nothing extra to set up.

A family gets **one grade at a time**. They can switch whenever their child moves up (or to sign up
for a sibling instead) — switching *replaces* their grade, it never adds a second. Switch signups
arrive with `(grade switch)` in the subject and the old grade named in the body.

**How the rule is actually enforced — please read.** The browser only remembers what *that browser*
did. A second device, a different browser, or a cleared cache all start fresh, and nothing stops
someone signing up twice from two phones. The real enforcement is **at your end: keep one row per
email address.** That's why every signup email carries the grade in its own field, in the subject
line, and in the body, along with a reminder to update the existing row rather than add another.

Practically: filter your inbox on `mailing list signup`, and when you move signups into Buttondown /
ConvertKit / Mailchimp, use the address as the unique key and the grade as a tag or segment. Then
sending "Grade 3 pack" to everyone tagged Grade 3 is one click.

**COPPA:** this form asks a parent for their address and a grade level, and nothing else. It never
asks for a child's name, age, birthday or school — keep it that way. A grade band is not personal
information about a child; a name or birthday is.

## ✅ Content accuracy

Factual data is verified against outside sources rather than trusted from memory:

| Data | Verified against | Result |
|---|---|---|
| 195 countries & capitals | Wikidata SPARQL | all match |
| 1,950 species claims (flora/fauna) | GBIF occurrence records | verified; 20 errors found & fixed |
| 118 chemical elements | Built from PubChem, cross-checked against Wikidata | 0 symbol errors, all grid positions correct |
| 6,240 generated maths answers | Independently recomputed from each question | 2 generator bugs found & fixed |
| 265 spelling words | dictionaryapi.dev + Wiktionary | all real, correctly spelled |
| 55 formulas | Numerically tested (identities, roots plugged back in, known values) | all correct |
| 288 arithmetic table cells | Recomputed | all correct |
| Tracing guide lines | Glyph ink measured via canvas `actualBoundingBox` | 3 off-by-a-hair errors found & fixed |

**Known limitation:** prose facts in the science/history lessons and reading-comprehension answer keys are human-written and not machine-verifiable.

## 🎤 The microphone in Sprout's chat (what to tell families)

Children can tap the microphone in Sprout's chat window and ask a question out loud instead of typing it. **Read this before you write your privacy policy**, because the two halves of the browser's speech feature behave very differently:

| Feature | Where it runs |
|---|---|
| **Read Aloud** (Sprout's voice, lesson audio, Spelling Bee) | Entirely on the device. The voice ships with the operating system; nothing leaves the computer. |
| **The microphone** (asking Sprout out loud) | **Not local.** Chrome and Edge stream the recorded audio to a cloud speech service to turn it into text. Safari does more of it on-device. |

The app is built to keep that as small as possible: the microphone is never on at page load, it starts only when a child taps the button, it stops as soon as it has one sentence, it stops when the chat window closes, and BrightSprouts itself never records, stores or transmits any audio. But the audio does reach the browser vendor, and on a children's site that is worth saying plainly in your privacy policy.

Browsers without speech recognition (Firefox, some in-app browsers) simply don't show the microphone button — typing still works everywhere. To remove the feature entirely, delete the `sb-mic` button from `js/sprout-bot.js`.

## ✨ The floating hologram

A small "4D hologram" drifts slowly around the screen on every page of the app: a **tesseract**
(the four dimensional cousin of a cube) turning itself inside out around the BrightSprouts seedling,
beamed up from a little projector. The cube inside a cube is not a trick drawing. It is a real
four dimensional shape, rotated in four dimensions and then flattened twice to reach the screen,
the same way a shadow flattens a 3D object. The colour of each edge shows how far along the fourth
direction it currently is.

It sits on a **transparent layer** over the page, and it is built to be lived with on a reading site:

| Behaviour | Why |
|---|---|
| Never takes a click or a tap | The layer is `pointer-events: none`, so every button, link and drawing surface underneath works as if it were not there |
| Steps aside from the mouse | So it is not left sitting on the thing a child is trying to read or press. A word right under the seedling or a thick edge is hidden for the second or two it takes to drift past |
| Paler when it is used by finger | A finger cannot be dodged. From the first touch it is under half strength (0.45): measured on lesson pages and the book reader, phone and tablet, dark body text under it stays above 4 to 1 and the smaller grey text stays close to 3 to 1. A mouse moving brings it back to full strength. A tap on it also fades it right down for about seven seconds |
| Shy of buttons when it is used by finger | The layer never takes a tap, so a child poking at it would press whatever is underneath. So whenever its middle is over something that can be pressed it fades right down by itself, and stays down for a couple of seconds after. On screens that are mostly buttons (the lesson list, the story library) that is most of the time; on reading pages it is not |
| Fades right down while typing, writing or drawing (with a finger, the mouse or the pen), dragging, or watching a lesson video | Those need full attention. It stays quiet for two seconds after the last stroke, so handwriting gets one calm spell instead of a blink per stroke |
| One small round button, bottom left, switches it off | The choice is remembered in that browser (`localStorage` key `bs_holo`). The button is the first Tab stop on the page and lifts itself clear of the "install the app" bar wherever the screen has room for both (on a very short screen it keeps off the purple bar and overlaps a corner of the install bar instead) |
| Off by default for anyone whose device asks for **reduced motion**, **forced colours** or **more contrast** | If they switch it on under reduced motion they get a still picture parked above the button (beside it on a screen too short for that), never an animation. Changing the device setting while the page is open is followed straight away |
| Never flashes | The shimmer stays within a few percent of brightness. `audit_holo.html` measures this frame by frame |
| Paints about 30 times a second when calm and 15 while faded | Battery, and room for the page's own animations. While it materialises, or steps aside from a mouse that is really moving, it paints faster (60 a second on an ordinary screen, never more than about 80) on a device that finds that easy. It does not paint at all when the tab is hidden or a video is full screen |
| Backs off on a slow device or a busy page | It times what each of its frames costs the page. Past two fifths of the page's time it paints half as often, then draws a plainer picture, one step at a time, and it climbs back when there is room. It is not fooled by a screen that refreshes 30, 40 or 144 times a second |
| Shows nothing at all unless its own edition of the styles arrived with it | A browser holding last week's stylesheet gets the page exactly as it was |
| Does not print | Worksheets stay clean |

Everything is in `js/hologram.js` (the art first, then the code that floats it), with its styles in
the "floating hologram" block of `css/styles.css`. It draws on one small canvas, uses no images and
makes no network requests, so it works offline like the rest of the app. `audit_holo.html` checks
the maths, the picture, the flash limits, the fading, the pacing and the wiring in about half a
minute.

Stepping aside from the mouse, and the fades for drawing, holding and tapping, listen for pointer
events, which every browser since 2020 sends. On an older one (Safari 12 and before) it still
drifts, fades for typing and video, and is shy of buttons; it just cannot tell where a pointer is.

**To remove it entirely:** delete the `js/hologram.js` script tag from `index.html` and its line in
`sw.js`. **To have it off until a family asks for it:** in `js/hologram.js`, change the body of
`wantOn` to `return p === "1";`. **To let it show over buttons on touch screens as well:** set
`SHY_ON_TOUCH` to `false` near the top of the second half of `js/hologram.js`.

## 📁 Files

```
brightsprouts/
├── index.html        ← open this!
├── css/styles.css    ← all styling incl. print layout
└── js/
    ├── lessons1.js   ← Grades 1–6 lesson content
    ├── lessons2.js   ← Grades 7–12 lesson content
    ├── stories1.js   ← stories 1–25
    ├── stories2.js   ← stories 26–50
    └── app.js        ← accounts, plans, math generator, story maker
```
