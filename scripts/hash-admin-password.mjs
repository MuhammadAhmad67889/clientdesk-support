// Makes the ADMIN_PASSWORD_HASH value for the admin login.
//
// Run it, type the password you want for /admin, then press Enter
// and Ctrl-D (Ctrl-Z then Enter on Windows). It prints one line to
// paste into the environment settings (Vercel, or a local .env).
// The password is read from the terminal, so it stays out of shell
// history, the repo, and chat. Only the hash is printed.

import { randomBytes, scryptSync } from "node:crypto";

let input = "";
process.stdin.setEncoding("utf8");
process.stdin.on("data", (chunk) => {
  input += chunk;
});
process.stdin.on("end", () => {
  const password = input.replace(/\r?\n$/, "");
  if (password.length < 12) {
    console.error("Use a password of at least 12 characters.");
    process.exit(1);
  }
  const salt = randomBytes(16);
  const hash = scryptSync(password, salt, 64);
  console.log(
    `ADMIN_PASSWORD_HASH=scrypt:${salt.toString("base64")}:${hash.toString("base64")}`,
  );
});
