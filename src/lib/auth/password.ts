import { argon2id, argon2Verify } from "hash-wasm";

// argon2id password hashing (SPEC 03 §2.5, §4). hash-wasm is pure WASM — no native
// binaries — so it deploys to Vercel without any build configuration.

const PARAMS = { parallelism: 1, iterations: 3, memorySize: 65536, hashLength: 32 } as const;

export async function hashPassword(password: string): Promise<string> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  return argon2id({ password, salt, ...PARAMS, outputType: "encoded" });
}

export async function verifyPassword(password: string, hash: string): Promise<boolean> {
  try {
    return await argon2Verify({ password, hash });
  } catch {
    return false;
  }
}

// Unambiguous alphabet (no 0/O/1/l/I) for generated passwords the admin reads aloud.
const PW_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789";

export function generatePassword(length = 20): string {
  const bytes = crypto.getRandomValues(new Uint8Array(length));
  let out = "";
  for (let i = 0; i < length; i++) out += PW_ALPHABET[bytes[i] % PW_ALPHABET.length];
  return out;
}
