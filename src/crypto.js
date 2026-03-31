const crypto = require('crypto');

const ALGO = 'aes-256-gcm';
const IV_LENGTH = 12;   // LOCAL_API_IV_LENGTH
const TAG_LENGTH = 16;  // LOCAL_API_TAG_LENGTH
const KEY_LENGTH = 32;
const HASH_LENGTH = 16; // LOCAL_API_HASH_LENGTH - truncate SHA-256 to 16 bytes

/**
 * Derive AES key from PIN/code string per PICO reference (Kotlin):
 * 1. SHA-256(pinString UTF-8) -> take first 16 bytes
 * 2. Hex-encode those 16 bytes -> 32-char string
 * 3. UTF-8 bytes of that hex string = 32-byte AES key
 * @param {string} pinCode - PIN or static key or communication_key string
 * @returns {Buffer} 32-byte key for AES/GCM/NoPadding
 */
function deriveKeyFromPin(pinCode) {
  if (!pinCode || typeof pinCode !== 'string') {
    throw new Error('PIN/code must be a non-empty string');
  }
  const hash = crypto.createHash('sha256').update(pinCode.trim(), 'utf8').digest();
  const first16 = hash.subarray(0, HASH_LENGTH);
  const hexStr = first16.toString('hex');
  return Buffer.from(hexStr, 'utf8');
}

/**
 * Decode key from env (base64 or hex) to 32-byte Buffer. Use for raw 32-byte keys if needed.
 * @param {string} keyStr - Base64 or hex string
 * @returns {Buffer}
 */
function decodeKey(keyStr) {
  if (!keyStr || typeof keyStr !== 'string') {
    throw new Error('Key must be a non-empty string');
  }
  const trimmed = keyStr.trim();
  let buf;
  if (/^[0-9a-fA-F]+$/.test(trimmed)) {
    buf = Buffer.from(trimmed, 'hex');
  } else {
    buf = Buffer.from(trimmed, 'base64');
  }
  if (buf.length === KEY_LENGTH) {
    return buf;
  }
  return crypto.createHash('sha256').update(buf).digest();
}

/**
 * Encrypt plaintext with AES-256-GCM. Output: base64(IV || ciphertext || authTag).
 * @param {string} plaintext - UTF-8 string
 * @param {Buffer} keyBuffer - 32-byte key
 * @returns {string} Base64-encoded payload
 */
function encrypt(plaintext, keyBuffer) {
  if (!Buffer.isBuffer(keyBuffer) || keyBuffer.length !== KEY_LENGTH) {
    throw new Error('encrypt: key must be a 32-byte Buffer');
  }
  const iv = crypto.randomBytes(IV_LENGTH);
  const cipher = crypto.createCipheriv(ALGO, keyBuffer, iv, { authTagLength: TAG_LENGTH });
  const encrypted = Buffer.concat([
    cipher.update(plaintext, 'utf8'),
    cipher.final(),
  ]);
  const tag = cipher.getAuthTag();
  return Buffer.concat([iv, encrypted, tag]).toString('base64');
}

/**
 * Decrypt payload from AES-256-GCM. Input: base64(IV || ciphertext || authTag).
 * @param {string} payloadBase64 - Base64-encoded payload
 * @param {Buffer} keyBuffer - 32-byte key
 * @returns {string} UTF-8 plaintext
 */
function decrypt(payloadBase64, keyBuffer) {
  if (!Buffer.isBuffer(keyBuffer) || keyBuffer.length !== KEY_LENGTH) {
    throw new Error('decrypt: key must be a 32-byte Buffer');
  }
  const buf = Buffer.from(payloadBase64, 'base64');
  if (buf.length < IV_LENGTH + TAG_LENGTH) {
    throw new Error('decrypt: payload too short');
  }
  const iv = buf.subarray(0, IV_LENGTH);
  const tag = buf.subarray(buf.length - TAG_LENGTH);
  const encrypted = buf.subarray(IV_LENGTH, buf.length - TAG_LENGTH);
  const decipher = crypto.createDecipheriv(ALGO, keyBuffer, iv, { authTagLength: TAG_LENGTH });
  decipher.setAuthTag(tag);
  return decipher.update(encrypted) + decipher.final('utf8');
}

module.exports = {
  deriveKeyFromPin,
  decodeKey,
  encrypt,
  decrypt,
  KEY_LENGTH,
};
