require('dotenv').config();

const PICO_STATIC_KEY = process.env.PICO_STATIC_KEY;
const PICO_BASE_URL = process.env.PICO_BASE_URL;
const PICO_COMMUNICATION_KEY = process.env.PICO_COMMUNICATION_KEY;

function validateConfig() {
  const missing = [];
  if (!PICO_BASE_URL) missing.push('PICO_BASE_URL');
  if (!PICO_STATIC_KEY && !PICO_COMMUNICATION_KEY) {
    missing.push('PICO_STATIC_KEY or PICO_COMMUNICATION_KEY');
  }
  if (missing.length > 0) {
    throw new Error(`Missing required env: ${missing.join(', ')}`);
  }
}

module.exports = {
  PICO_STATIC_KEY,
  PICO_BASE_URL,
  PICO_COMMUNICATION_KEY,
  validateConfig,
};
