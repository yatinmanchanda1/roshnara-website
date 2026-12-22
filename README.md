# Roshnara website

The shop website for Roshnara Hand Crafted Candles, plus a password-protected admin page
for changing products, prices and offers. Customers order by WhatsApp: their bag turns into
a ready-typed WhatsApp message.

Nothing to install except Node.js (version 18 or newer).

## Run it on your computer

1. Open a terminal in this folder.
2. Set the admin password (asked twice, at least 8 characters):

   ```
   npm run set-password
   ```

3. Start the website:

   ```
   npm start
   ```

4. Open http://localhost:3000 for the shop and http://localhost:3000/admin for the admin page.

## The admin page

- **Products:** change names, prices and sale prices; mark sold out, bestseller or hidden;
  add a label (NEW, BEST SELLER, LIMITED, SALE); upload a photo; add, delete and reorder candles.
  Price 0 shows "Price on request".
- **Offers:** the messages in the red bar at the top, and the welcome pop-up with an offer code.
- **Website text:** the big banner (your candles in a dark room, or a banner photo), WhatsApp number, Instagram,
  categories, the story, and the questions and answers.

**Preview:** beside all three sections is the real shop page with your unsaved changes in it. Click into a field and it goes to
the place on the website where that shows, with a red outline. The buttons above it list every place a candle or offer can appear
(and say why it is not in one), and Phone / Computer changes the size. On a phone or small window, press **Preview** at the bottom.

Nothing changes on the website until you press **Save changes**. **Undo changes** goes back to the last save.

## Offers

In the admin, under Offers:

- **Offer codes**: percent or rupees off, with an optional smallest order and last day (India time). The customer types
  the code in the bag, the discount is worked out there and written in the WhatsApp message. Customers cannot list the codes.
- **Put candles on sale**: cuts the price of all candles, or one category, in one go.
- **Offer bar** and **welcome pop-up**: each code has a button that puts it in either.

## How the shop page works

The candles are real-time 3D models, so the shop looks finished before any photos are uploaded.
An uploaded photo is always shown instead of the model on cards, in quick view and in the bag.

- `public/shop.js`: products, bag, search, WhatsApp message, buttons.
- `public/stage.js`: the 3D scenes: the banner lit with a match, the new candle, the bestseller thali,
  the shaped / coloured / packed story, and the candle inside each card.
- `public/candles.js`: one model per "Candle shape" in the admin, plus flame, wax glow and smoke.
- `public/vendor/three.min.js`: the three.js 0.188 library (MIT), cut down to the parts used here.
- `public/preview.js`, `public/preview.css`: only used when the admin shows the shop as a preview (`/?preview=1`).
  `public/admin-preview.js` is the admin's side of it.
- `public/art.js`: flat drawings, used in the admin and in browsers without 3D, and the wall colour
  behind each candle.

Scenes load only as you scroll near them, are drawn 30 times a second (60 while you move something) and stop when off screen.
Computers that cannot keep up get still pictures of the lit candles. With "reduce motion" switched on,
everything is shown lit and still. The "New" section shows candles labelled NEW and hides when there are none.
The thali holds up to 12 bestsellers.

## Where things are kept

On Vercel (or wherever Upstash Redis is set up), everything below lives in the database instead.

- `data/store.json`: all products, offers and text. Created from `data/store.default.json` the
  first time the site starts. Each save keeps the one before as `data/store.backup.json`.
- `data/admin.json`: the admin password, stored only as a scrypt hash.
- `uploads/`: photos uploaded from the admin page.

Back up `data/` and `uploads/` from time to time.

## Security

- Wrong password 5 times from one address: locked for 15 minutes.
- Logins last 12 hours, in a signed cookie scripts cannot read. Changing the password ends every login.
- Every save is checked again on the server; only JPG, PNG and WebP photos are accepted.
- To change the password: `npm run set-password`, then restart.

## Putting it on Vercel

Vercel cannot save files, so on Vercel the products, offers and photos are kept in a free
Upstash Redis database instead.

1. Import this GitHub repo in Vercel. Leave the framework as "Other"; `vercel.json` sets the rest.
2. In the project: **Settings → Environment Variables**, add `ADMIN_PASSWORD` (at least 8 characters;
   use a long one). Optionally add `SESSION_SECRET` (any long random text).
3. In the project: **Storage → Create Database → Upstash (Redis)**, and connect it to this project.
   This adds `KV_REST_API_URL` and `KV_REST_API_TOKEN` for you.
4. **Deployments → Redeploy**, so the new settings are picked up.

The shop works without step 3, showing the starting products, but the admin page cannot save until
the database is connected. To change the admin password on Vercel, change `ADMIN_PASSWORD` and
redeploy; everyone who was logged in is logged out.

## Putting it on another host

Any host that runs Node.js works with `npm start`. Without Upstash settings, data is kept in the
`data/` and `uploads/` folders, so the host must keep files between restarts (a small VPS, or Node
hosting with a persistent disk). With `KV_REST_API_URL` and `KV_REST_API_TOKEN` set, it uses Redis
instead, like on Vercel.

Settings for the host:

- `PORT`: the port to listen on (most hosts set this for you).
- `ADMIN_PASSWORD`: sets the admin password on first start, if `data/admin.json` does not exist yet.
- `COOKIE_SECURE=1`: once the site runs on https (it should).
- `TRUST_PROXY=1`: if the host puts a proxy in front, so the lockout sees each visitor's real address.
