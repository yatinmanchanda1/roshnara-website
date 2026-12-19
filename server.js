// Runs the Roshnara website on your computer or any Node.js server: `npm start`.
// (On Vercel, api/index.js is used instead.)
"use strict";
const http = require("http");
const handler = require("./app");
const storage = require("./lib/storage");

const PORT = Number(process.env.PORT) || 3000;
http.createServer(handler).listen(PORT, () => {
  console.log(`Roshnara website: http://localhost:${PORT}   admin: http://localhost:${PORT}/admin`);
  console.log(`Data is kept in: ${storage.MODE === "redis" ? "Upstash Redis" : "data/ and uploads/ folders"}`);
  if (!handler.adminSecret()) console.log("No admin password yet. Run: npm run set-password");
});
