/**
 * Optional password protection for backup files, using the browser's Web Crypto
 * API: PBKDF2-SHA-256 key derivation and AES-256-GCM authenticated encryption.
 * The password and key never leave the device and are never stored.
 */

export const PBKDF2_ITERATIONS = 600_000;
export const MIN_PASSWORD_LENGTH = 8;
const AAD = 'GlucoNest-encrypted-backup-v1';

export interface EncryptedBackupFile {
  app: 'GlucoNest';
  encrypted: true;
  encryptionVersion: 1;
  kdf: 'PBKDF2-SHA256';
  iterations: number;
  cipher: 'AES-256-GCM';
  salt: string;
  iv: string;
  ciphertext: string;
}

export function isEncryptedBackupFile(value: unknown): value is EncryptedBackupFile {
  if (typeof value !== 'object' || value === null) return false;
  const v = value as Record<string, unknown>;
  return v.app === 'GlucoNest' && v.encrypted === true;
}

function subtle(): SubtleCrypto {
  const api = globalThis.crypto?.subtle;
  if (!api) throw new Error('Encrypted backups are not supported in this browser (secure context required).');
  return api;
}

function toBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(binary);
}

function fromBase64(text: string): Uint8Array {
  const binary = atob(text);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

async function deriveKey(password: string, salt: Uint8Array, iterations: number): Promise<CryptoKey> {
  const material = await subtle().importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveKey']);
  return subtle().deriveKey(
    { name: 'PBKDF2', salt: salt as BufferSource, iterations, hash: 'SHA-256' },
    material,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

export async function encryptBackup(plaintext: string, password: string): Promise<EncryptedBackupFile> {
  if (password.length < MIN_PASSWORD_LENGTH) {
    throw new Error(`Use a password of at least ${MIN_PASSWORD_LENGTH} characters.`);
  }
  const salt = globalThis.crypto.getRandomValues(new Uint8Array(16));
  const iv = globalThis.crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveKey(password, salt, PBKDF2_ITERATIONS);
  const encrypted = await subtle().encrypt(
    { name: 'AES-GCM', iv: iv as BufferSource, additionalData: new TextEncoder().encode(AAD) },
    key,
    new TextEncoder().encode(plaintext)
  );
  return {
    app: 'GlucoNest',
    encrypted: true,
    encryptionVersion: 1,
    kdf: 'PBKDF2-SHA256',
    iterations: PBKDF2_ITERATIONS,
    cipher: 'AES-256-GCM',
    salt: toBase64(salt),
    iv: toBase64(iv),
    ciphertext: toBase64(new Uint8Array(encrypted)),
  };
}

export async function decryptBackup(file: EncryptedBackupFile, password: string): Promise<string> {
  if (
    file.encryptionVersion !== 1 || file.kdf !== 'PBKDF2-SHA256' || file.cipher !== 'AES-256-GCM' ||
    !Number.isInteger(file.iterations) || file.iterations < 100_000 || file.iterations > 5_000_000
  ) {
    throw new Error('This encrypted backup uses an unsupported format. Update GlucoNest and try again.');
  }
  try {
    const key = await deriveKey(password, fromBase64(file.salt), file.iterations);
    const plain = await subtle().decrypt(
      { name: 'AES-GCM', iv: fromBase64(file.iv) as BufferSource, additionalData: new TextEncoder().encode(AAD) },
      key,
      fromBase64(file.ciphertext) as BufferSource
    );
    return new TextDecoder().decode(plain);
  } catch {
    throw new Error('The backup could not be decrypted. Check the password, or the file may be damaged. No data was imported.');
  }
}
