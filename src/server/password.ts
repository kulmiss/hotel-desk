import { randomBytes, scrypt, timingSafeEqual } from "node:crypto";

const COST = { N: 2 ** 16, r: 8, p: 2, maxmem: 128 * 1024 * 1024 };
const derive = (password: string, salt: Buffer) =>
  new Promise<Buffer>((ok, bad) => scrypt(password.normalize("NFKC"), salt, 32, COST, (e, k) => (e ? bad(e) : ok(k))));

export async function hashPassword(password: string) {
  const salt = randomBytes(16);
  return `scrypt$${salt.toString("base64")}$${(await derive(password, salt)).toString("base64")}`;
}

export async function verifyPassword(password: string, stored: string) {
  const [, salt, key] = stored.split("$");
  const expected = Buffer.from(key, "base64");
  return timingSafeEqual(await derive(password, Buffer.from(salt, "base64")), expected);
}

export const MIN_PASSWORD = 8;
export function passwordProblem(p: string) {
  if (p.length < MIN_PASSWORD) return `Password must have at least ${MIN_PASSWORD} characters`;
  if (p.length > 200) return "Password is too long";
  return "";
}
