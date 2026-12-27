import { randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import jwt from "jsonwebtoken";
import { config } from "./config.js";
import type { User } from "./db.js";

const SCRYPT_KEYLEN = 64;
const SCRYPT_OPTS = { N: 16384, r: 8, p: 1 };

function deriveKey(password: string, salt: string): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scrypt(password, salt, SCRYPT_KEYLEN, SCRYPT_OPTS, (err, key) => {
      if (err) reject(err);
      else resolve(key);
    });
  });
}

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16).toString("hex");
  const derived = await deriveKey(password, salt);
  return `${salt}:${derived.toString("hex")}`;
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const parts = stored.split(":");
  if (parts.length !== 2) return false;
  const [salt, hash] = parts;
  if (!salt || !hash || !/^[0-9a-f]+$/i.test(hash)) return false;
  try {
    const candidate = await deriveKey(password, salt);
    const expected = Buffer.from(hash, "hex");
    return candidate.length === expected.length && timingSafeEqual(candidate, expected);
  } catch {
    return false;
  }
}

let dummyHashPromise: Promise<string> | null = null;
export async function verifyDummyPassword(password: string): Promise<void> {
  if (!dummyHashPromise) {
    dummyHashPromise = hashPassword("wavelength-timing-dummy-value-do-not-use");
  }
  await verifyPassword(password, await dummyHashPromise);
}

export interface TokenPayload {
  sub: string;
  email: string;
  name: string;
  tv?: number;
}

export function signToken(user: User & { token_version?: number }): string {
  const claims: Omit<TokenPayload, "sub"> = {
    email: user.email,
    name: user.name,
    tv: user.token_version ?? 0,
  };
  return jwt.sign(claims, config.jwtSecret, {
    algorithm: "HS256",
    subject: user.id,
    expiresIn: config.jwtExpiresIn as jwt.SignOptions["expiresIn"],
  });
}

export function verifyToken(token: string): TokenPayload | null {
  try {
    const payload = jwt.verify(token, config.jwtSecret, {
      algorithms: ["HS256"],
    }) as TokenPayload;
    if (!payload || typeof payload.sub !== "string" || !payload.sub) return null;
    return payload;
  } catch {
    return null;
  }
}
