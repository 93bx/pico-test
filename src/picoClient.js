const { PICO_STATIC_KEY, PICO_BASE_URL, PICO_COMMUNICATION_KEY } = require('./config');
const { deriveKeyFromPin, encrypt, decrypt } = require('./crypto');

let communicationKeyBuffer = null;
let sessionTarget = null;
let sessionSource = null;

/** Derive 32-byte AES key from communication_key string (same algorithm as static key: SHA-256 → 16 bytes → hex → UTF-8). */
function getCommunicationKeyBuffer(communicationKeyStr) {
  return deriveKeyFromPin(communicationKeyStr);
}

function getStaticKeyBuffer() {
  return deriveKeyFromPin(PICO_STATIC_KEY);
}

/**
 * Parse base URL to get host (for target.ipAddress) and optional name.
 */
function targetFromBaseUrl(baseUrl) {
  const u = new URL(baseUrl || PICO_BASE_URL);
  const host = u.hostname;
  return {
    ipAddress: host,
    name: 'PICO Payment Terminal',
  };
}

/**
 * Default source object (POS identity).
 */
function defaultSource() {
  return {
    appVersion: '1.0.0',
    id: '3625962740991477',
    ipAddress: '192.168.100.140',
    systemVersion: process.platform,
    name: 'Cashier 1',
  };
}

function initializeSessionFromEnv() {
  if (!PICO_COMMUNICATION_KEY) return;
  communicationKeyBuffer = getCommunicationKeyBuffer(PICO_COMMUNICATION_KEY);
  sessionTarget = targetFromBaseUrl(PICO_BASE_URL);
  sessionSource = defaultSource();
}

/**
 * Ping: establish connection, get communication key. Uses static key for encrypt/decrypt.
 * @param {Object} options - Optional: baseUrl, target, source overrides
 * @returns {Promise<Object>} Decrypted response (data with communication_key, target, source)
 */
async function ping(options = {}) {
  const baseUrl = (options.baseUrl || PICO_BASE_URL);
  const target = options.target || targetFromBaseUrl(baseUrl);
  const source = options.source || defaultSource();
  // console.log('baseUrl', baseUrl);

  const body = { target, source };
  const plaintext = JSON.stringify(body);
  const keyBuffer = getStaticKeyBuffer();
  const payloadBase64 = encrypt(plaintext, keyBuffer);
  // console.log('plaintext', plaintext);
  // console.log('plaintext', plaintext);
  // console.log('keyBuffer', keyBuffer);

  const url = `${baseUrl}/external/ping`;
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ payload_v2: payloadBase64 }),
  });

  if (!res.ok) {
    console.log('res', res);
    throw new Error(res.statusText + ' ' + `HTTP ${res.status}`);
  }
  const resJson = await res.json().catch((error) => {
    console.log('error', error);
    throw new Error(error.message);
  });
  if (!res.ok) {
    throw new Error(resJson.error || res.statusText || `HTTP ${res.status}`);
  }

  const encrypted = resJson.payload_v2;
  if (!encrypted) {
    throw new Error('Ping response missing payload_v2');
  }
  const decrypted = decrypt(encrypted, keyBuffer);
  const parsed = JSON.parse(decrypted);

  const data = parsed.data || parsed;
  const commKey = data.communication_key;
  if (!commKey) {
    throw new Error('Ping response missing communication_key');
  }

  communicationKeyBuffer = getCommunicationKeyBuffer(commKey);
  sessionTarget = data.target || target;
  sessionSource = data.source || source;

  return parsed;
}

function requireSession() {
  if (!communicationKeyBuffer || !sessionTarget || !sessionSource) {
    throw new Error('Run Ping first to get communication key or set PICO_COMMUNICATION_KEY');
  }
}

/**
 * Call a PICO endpoint (other than ping) with encrypted payload.
 * @param {string} endpoint - e.g. 'transaction', 'cancelTransaction', 'reconciliation', 'getTransactionHistory', 'getTransactionByUUID', 'getReconciliationHistory', 'getReconciliationByUUID'
 * @param {Object} requestBody - The 'request' object for the API; target/source are added from session
 * @param {Object} options - Optional: baseUrl, metadata
 */
async function call(endpoint, requestBody, options = {}) {
  requireSession();
  const baseUrl = (options.baseUrl || PICO_BASE_URL).replace(/\/$/, '');
  const metadata = options.metadata || {};

  const body = {
    target: sessionTarget,
    source: sessionSource,
    request: requestBody,
  };
  if (Object.keys(metadata).length) body.metadata = metadata;
  const plaintext = JSON.stringify(body);
  const payloadBase64 = encrypt(plaintext, communicationKeyBuffer);

  const url = `${baseUrl}/external/${endpoint}`;
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ payload_v2: payloadBase64 }),
  });

  const resJson = await res.json().catch(() => ({}));
  if (!res.ok) {
    console.log('res', res);
    throw new Error(resJson.error || res.statusText || `HTTP ${res.status}`);
  }

  const encrypted = resJson.payload_v2;
  if (!encrypted) {
    throw new Error(`Response missing payload_v2: ${JSON.stringify(resJson)}`);
  }
  const decrypted = decrypt(encrypted, communicationKeyBuffer);
  return JSON.parse(decrypted);
}

initializeSessionFromEnv();

module.exports = {
  ping,
  call,
  getSessionTarget: () => sessionTarget,
  getSessionSource: () => sessionSource,
  hasSession: () => !!communicationKeyBuffer,
};
