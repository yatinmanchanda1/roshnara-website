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
- **Website text:** the big banner (and an optional banner photo), WhatsApp number, Instagram,
  categories, the story, and the questions and answers.

Nothing changes on the website until you press **Save changes**. **Undo changes** goes back to the last save.

## Where things are kept

- `data/store.json`: all products, offers and text. Created from `data/store.default.json` the
  first time the site starts. Each save keeps the one before as `data/store.backup.json`.
- `data/admin.json`: the admin password, stored only as a scrypt hash.
- `uploads/`: photos uploaded from the admin page.

Back up `data/` and `uploads/` from time to time.

## Security

- Wrong password 5 times from one address: locked for 15 minutes.
- Logins last 12 hours, in a cookie scripts cannot read. Logging out or restarting the server ends them.
- Every save is checked again on the server; only JPG, PNG and WebP photos are accepted.
- To change the password: `npm run set-password`, then restart.

## Putting it online

It needs a host that runs Node.js and keeps files between restarts (a small VPS, or Node hosting
with a persistent disk). Hosts that wipe files on each deploy would lose the products and photos.

Settings for the host:

- `PORT`: the port to listen on (most hosts set this for you).
- `ADMIN_PASSWORD`: sets the admin password on first start, if `data/admin.json` does not exist yet.
- `COOKIE_SECURE=1`: once the site runs on https (it should).
- `TRUST_PROXY=1`: if the host puts a proxy in front, so the lockout sees each visitor's real address.
