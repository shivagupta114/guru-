/**
 * @fileoverview Stateless AES-256-GCM encrypted + authenticated token helper.
 *
 * Replaces process-local `Map` stores for Twin Problem `expectedAnswer` values and
 * Teach Guru deliberate mistake locations so tokens remain confidential to the
 * browser client while surviving multi-instance Cloud Run scaling or restarts.
 */

import crypto from 'crypto';

const FALLBACK_KEY = crypto.randomBytes(32);

function getCipherKey(): Buffer {
  const rawSecret = process.env.GURU_TOKEN_SECRET?.trim();
  if (rawSecret && rawSecret.length >= 16) {
    return crypto.createHash('sha256').update(rawSecret).digest();
  }
  return FALLBACK_KEY;
}

interface Envelope<T> {
  v: 1;
  exp: number;
  data: T;
}

/**
 * Encrypts and authenticates a server-side payload into an opaque URL-safe token.
 */
export function sealTokenPayload<T>(prefix: string, data: T, ttlMs: number): string {
  const key = getCipherKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  cipher.setAAD(Buffer.from(prefix, 'utf8'));

  const envelope: Envelope<T> = {
    v: 1,
    exp: Date.now() + ttlMs,
    data,
  };
  const plaintext = Buffer.from(JSON.stringify(envelope), 'utf8');
  const encrypted = Buffer.concat([cipher.update(plaintext), cipher.final()]);
  const tag = cipher.getAuthTag();

  return `${prefix}.${iv.toString('base64url')}.${tag.toString('base64url')}.${encrypted.toString('base64url')}`;
}

/**
 * Decrypts, authenticates, and validates expiration of a stateless token.
 * Returns `null` if tampered, expired, or malformed.
 */
export function unsealTokenPayload<T>(token: string, expectedPrefix: string): T | null {
  if (!token || typeof token !== 'string') return null;
  const parts = token.trim().split('.');
  if (parts.length !== 4 || parts[0] !== expectedPrefix) return null;

  try {
    const iv = Buffer.from(parts[1], 'base64url');
    const tag = Buffer.from(parts[2], 'base64url');
    const ciphertext = Buffer.from(parts[3], 'base64url');
    if (iv.length !== 12 || tag.length !== 16 || ciphertext.length === 0) return null;

    const key = getCipherKey();
    const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
    decipher.setAAD(Buffer.from(expectedPrefix, 'utf8'));
    decipher.setAuthTag(tag);

    const decrypted = Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString('utf8');
    const parsed = JSON.parse(decrypted) as Envelope<T>;
    if (parsed.v !== 1 || typeof parsed.exp !== 'number' || parsed.exp < Date.now()) {
      return null;
    }
    return parsed.data;
  } catch {
    return null;
  }
}
