// Sets (or changes) the admin password. Usage: npm run set-password
// It asks for the password twice and stores only a scrypt hash in data/admin.json.
"use strict";
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const readline = require("readline");

const FILE = path.join(__dirname, "..", "data", "admin.json");

function ask(question) {
  return new Promise((resolve) => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
    rl._writeToOutput = (s) => { if (s.includes(question)) rl.output.write(s); else rl.output.write("*"); };
    rl.question(question, (a) => { rl.close(); process.stdout.write("\n"); resolve(a); });
  });
}

(async () => {
  const a = await ask("New admin password (at least 8 characters): ");
  if (a.length < 8) { console.log("Too short. Nothing changed."); process.exit(1); }
  const b = await ask("Type it again: ");
  if (a !== b) { console.log("The two passwords do not match. Nothing changed."); process.exit(1); }
  const salt = crypto.randomBytes(16).toString("hex");
  const hash = crypto.scryptSync(a, salt, 64).toString("hex");
  fs.writeFileSync(FILE, JSON.stringify({ salt, hash }));
  console.log("Admin password saved. Restart the server if it is running, so old logins end.");
})();
