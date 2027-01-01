# Roshnara website

The shop website for Roshnara Hand Crafted Candles, plus a password-protected admin page
for adding candles and changing the shop details. Customers press **Buy now** on a candle and
WhatsApp opens with the order typed out.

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

- **Products:** add a candle with its photo, name and price; put it on sale, mark it sold out, hide it,
  mark it a best seller, duplicate, delete, or drag it to a new place. An empty price shows "Price on request".
  A second photo of the same candle before lighting is optional: with it, the candle lights up as people scroll.
- **Shop details:** WhatsApp number, Instagram, city, the first line on the website, the words on the
  moving banner, and the questions and answers.

Nothing changes on the website until you press **Save changes**. **Undo changes** goes back to the last save.

## How the shop works

One page, `public/index.html`, serves the front page, `/shop`, `/help` and each candle (`/p/...`).
New addresses must be added in both `vercel.json` and `app.js`.

- `public/scene.js`: the opening scene, candles on moving water across the whole screen. Two photographs from the
  same spot, unlit (`img/daisies-off.webp`) and lit (`img/daisies-on.webp`), and a film of the lit one
  (`film/daisies.mp4`). Phones get a tall set of the same three (`img/tall-*.webp`, `film/tall.mp4`).
  Each candle uncovers its own part of the lit picture as it catches.
- The logo is a small drawing inside `index.html` and `admin.html` (class `mark`), and `favicon.svg`.
- `public/shop.js`: the candle cards straight after the opening, the gift banner (full screen, its light spreads out from the flames), the candle pages and the WhatsApp message.
- `public/img/glow/`: an unlit and a lit picture for each candle the shop started with, dark and empty at the top.
  They were made with
  Gemini and stand in until a real photo is uploaded in the admin.
- The Diwali banner is put away until the season. Its film, picture and saved words are kept; to show it, add its line back to `FILMS` in `shop.js` and `BANS` in `admin.js`.
- `public/film/`: the opening film and the banner films. They play only while on screen.

Offer codes, the pop-up and the offer messages from the earlier shop are not shown any more. What was
saved in them is kept in the data.

## Where things are kept

On Vercel (or wherever Upstash Redis is set up), everything below lives in the database instead.

- `data/store.json`: all products and text. Created from `data/store.default.json` the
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

Vercel cannot save files, so on Vercel the products and photos are kept in a free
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
