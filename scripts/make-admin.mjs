// Create a super-admin WITHOUT the HTTP bootstrap endpoint.
//
// Computes the argon2id password hash locally (same params as the app) and prints a
// ready-to-paste SQL INSERT for the Supabase SQL editor. Run from the project root:
//
//   node scripts/make-admin.mjs <nickname> [password]
//
// If you omit the password, a strong one is generated and printed. Paste the printed
// SQL into the SQL editor of the SAME Supabase project your app points at, then log in
// with the nickname + password shown.

import { argon2id } from "hash-wasm";
import { randomBytes } from "node:crypto";

const nickname = process.argv[2];
let password = process.argv[3];

if (!nickname) {
  console.error("Usage: node scripts/make-admin.mjs <nickname> [password]");
  process.exit(1);
}
if (!/^[A-Za-z0-9_.-]{3,40}$/.test(nickname)) {
  console.error("Nickname must be 3-40 chars: letters, digits, dot, dash, underscore.");
  process.exit(1);
}

// Unambiguous alphabet (no 0/O/1/l/I) — matches the app's generator.
const PW_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789";
if (!password) {
  const bytes = randomBytes(20);
  password = Array.from(bytes, (b) => PW_ALPHABET[b % PW_ALPHABET.length]).join("");
}

const salt = randomBytes(16);
const hash = await argon2id({
  password,
  salt,
  parallelism: 1,
  iterations: 3,
  memorySize: 65536,
  hashLength: 32,
  outputType: "encoded",
});

const esc = (s) => s.replace(/'/g, "''");

console.log(`
-- ────────────────────────────────────────────────────────────────────────
-- Paste into the Supabase SQL editor of the project your app points at, then run.
-- (Upserts: re-running just resets this nickname's password and ensures super_admin.)
-- ────────────────────────────────────────────────────────────────────────
insert into app_users (nickname, password_hash, role, is_active)
values ('${esc(nickname)}', '${esc(hash)}', 'super_admin', true)
on conflict (nickname) do update
  set password_hash = excluded.password_hash,
      role = 'super_admin',
      is_active = true;

-- ── Log in with: ──
--   nickname: ${nickname}
--   password: ${password}
`);
