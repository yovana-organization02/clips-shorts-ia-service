'use strict';

const fs = require('node:fs');
const path = require('node:path');

const ENV_FILE = path.resolve(__dirname, '../../.env');

function loadEnvFile(file = ENV_FILE) {
  if (fs.existsSync(file) && typeof process.loadEnvFile === 'function') {
    process.loadEnvFile(file);
  }
}

function toInt(value, fallback) {
  if (value === undefined || value === '') return fallback;
  const parsed = Number.parseInt(value, 10);
  return Number.isNaN(parsed) ? fallback : parsed;
}

const REQUIRED_KEYS = [
  'AZURE_STORAGE_ACCOUNT_NAME',
  'AZURE_STORAGE_ACCOUNT_KEY',
  'GROQ_API_KEY',
];

/**
 * Construye la configuración a partir de un objeto de entorno.
 * Con `strict: true` falla si faltan variables obligatorias.
 */
function loadConfig(env = process.env, { strict = false } = {}) {
  if (strict) {
    const missing = REQUIRED_KEYS.filter((key) => !env[key]);
    if (missing.length > 0) {
      throw new Error(`Faltan variables de entorno obligatorias: ${missing.join(', ')}`);
    }
  }

  return Object.freeze({
    port: toInt(env.PORT, 3000),
    corsOrigin: env.CORS_ORIGIN || '*',
    azure: Object.freeze({
      accountName: env.AZURE_STORAGE_ACCOUNT_NAME,
      accountKey: env.AZURE_STORAGE_ACCOUNT_KEY,
      blobEndpoint: env.AZURE_STORAGE_BLOB_ENDPOINT || undefined,
      rawContainer: env.AZURE_RAW_CONTAINER || 'raw-videos',
      clipsContainer: env.AZURE_CLIPS_CONTAINER || 'viral-clips',
      uploadSasExpiresMinutes: toInt(env.UPLOAD_SAS_EXPIRES_MINUTES, 15),
    }),
    groq: Object.freeze({
      apiKey: env.GROQ_API_KEY,
      transcriptionModel: env.GROQ_TRANSCRIPTION_MODEL || 'whisper-large-v3-turbo',
      llmModel: env.GROQ_LLM_MODEL || 'llama-3.3-70b-versatile',
    }),
    ffmpeg: Object.freeze({
      ffmpegPath: env.FFMPEG_PATH || 'ffmpeg',
      ffprobePath: env.FFPROBE_PATH || 'ffprobe',
    }),
    databaseUrl: env.DATABASE_URL,
  });
}

module.exports = { loadConfig, loadEnvFile };
