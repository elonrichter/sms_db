// Brand API token + hashing helpers. Plaintext is shown to the super-admin ONCE;
// only the sha256 hash + a display prefix are stored (SPEC 03 §2.6, §4.2).

const ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";

function randomString(len: number): string {
  const bytes = crypto.getRandomValues(new Uint8Array(len));
  let out = "";
  for (let i = 0; i < len; i++) out += ALPHABET[bytes[i] % ALPHABET.length];
  return out;
}

/** sha256 hex via Web Crypto — works on both the node and edge runtimes. */
export async function sha256Hex(input: string): Promise<string> {
  const data = new TextEncoder().encode(input);
  const digest = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export function generateBrandToken(): string {
  return `tok_live_${randomString(40)}`;
}

/** Leading chars stored for display, e.g. `tok_live_a1b2…`. */
export function tokenPrefix(token: string): string {
  return token.slice(0, 16);
}
