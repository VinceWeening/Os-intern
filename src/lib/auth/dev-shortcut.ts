import "server-only";
import { createHmac } from "node:crypto";

// Development shortcut for `npm run dev` only. Reads DEV_LOGIN, DEV_PASSWORD
// and DEV_TOTP_SECRET from .env.local (never NEXT_PUBLIC_, never in Git).
// A production build (NODE_ENV=production) or the production app environment
// always returns null, so the shortcut cannot exist online.
export type DevShortcut = { login: string | null; password: string | null; totpSecret: string | null };

export function devShortcut(env: Record<string, string | undefined> = process.env): DevShortcut | null {
  if (env.NODE_ENV !== "development" || env.NEXT_PUBLIC_APP_ENV !== "test") return null;
  const login = env.DEV_LOGIN?.trim() || null;
  const password = env.DEV_PASSWORD || null;
  const secret = env.DEV_TOTP_SECRET?.replace(/[\s-]/g, "").toUpperCase() || null;
  const totpSecret = secret && /^[A-Z2-7]+=*$/.test(secret) ? secret : null;
  if (!totpSecret && !(login && password)) return null;
  return { login, password, totpSecret };
}

function base32(secret: string): Buffer {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  let bits = "";
  for (const char of secret.replace(/=+$/, "")) bits += alphabet.indexOf(char).toString(2).padStart(5, "0");
  const bytes: number[] = [];
  for (let i = 0; i + 8 <= bits.length; i += 8) bytes.push(parseInt(bits.slice(i, i + 8), 2));
  return Buffer.from(bytes);
}

// RFC 6238: the 6-digit code an authenticator app shows for this secret.
export function totpCode(secret: string, now = Date.now()): string {
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(Math.floor(now / 30_000)));
  const hash = createHmac("sha1", base32(secret)).update(counter).digest();
  const offset = hash[hash.length - 1] & 0xf;
  const value = (hash.readUInt32BE(offset) & 0x7fffffff) % 1_000_000;
  return String(value).padStart(6, "0");
}
