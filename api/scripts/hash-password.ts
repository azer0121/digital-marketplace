// usage : npx tsx api/scripts/hash-password.ts "MonMotDePasse"
import { webcrypto } from 'node:crypto';
if (!globalThis.crypto?.subtle) (globalThis as any).crypto = webcrypto;

const password = process.argv[2];
if (!password) { console.error('Usage: tsx hash-password.ts <password>'); process.exit(1); }

const salt = crypto.getRandomValues(new Uint8Array(16));
const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits']);
const hash = await crypto.subtle.deriveBits({ name: 'PBKDF2', salt: salt as BufferSource, iterations: 120_000, hash: 'SHA-256' }, key, 256);
const b64 = (b: ArrayBuffer) => Buffer.from(b).toString('base64url');
console.log(`pbkdf2$120000$${b64(salt.buffer)}$${b64(hash)}`);
