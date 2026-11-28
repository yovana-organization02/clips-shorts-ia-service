import fs from 'node:fs';
import path from 'node:path';

const ENV_FILE = path.resolve(process.cwd(), '.env');

const REQUIRED_KEYS = ['AZURE_STORAGE_ACCOUNT_NAME', 'AZURE_STORAGE_ACCOUNT_KEY', 'GROQ_API_KEY'] as const;

export interface AppConfig {
  port: number;
  corsOrigin: string;
  azure: {
    accountName: string;
    accountKey: string;
    blobEndpoint?: string;
    rawContainer: string;
    clipsContainer: string;
    uploadSasExpiresMinutes: number;
  };
  groq: {
    apiKey: string;
    transcriptionModel: string;
    llmModel: string;
  };
  ffmpeg: {
    ffmpegPath: string;
    ffprobePath: string;
  };
  databaseUrl?: string;
}

/** Carga `.env` (si existe) en process.env usando la API nativa de Node. */
export function loadEnvFile(file: string = ENV_FILE): void {
  if (fs.existsSync(file)) process.loadEnvFile(file);
}

function toInt(value: string | undefined, fallback: number): number {
  if (value === undefined || value === '') return fallback;
  const parsed = Number.parseInt(value, 10);
  return Number.isNaN(parsed) ? fallback : parsed;
}

/** Construye y valida la configuración; falla si faltan variables obligatorias. */
export function loadConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  const missing = REQUIRED_KEYS.filter((key) => !env[key]);
  if (missing.length > 0) {
    throw new Error(`Faltan variables de entorno obligatorias: ${missing.join(', ')}`);
  }

  return {
    port: toInt(env.PORT, 3000),
    corsOrigin: env.CORS_ORIGIN || '*',
    azure: {
      accountName: env.AZURE_STORAGE_ACCOUNT_NAME as string,
      accountKey: env.AZURE_STORAGE_ACCOUNT_KEY as string,
      blobEndpoint: env.AZURE_STORAGE_BLOB_ENDPOINT || undefined,
      rawContainer: env.AZURE_RAW_CONTAINER || 'raw-videos',
      clipsContainer: env.AZURE_CLIPS_CONTAINER || 'viral-clips',
      uploadSasExpiresMinutes: toInt(env.UPLOAD_SAS_EXPIRES_MINUTES, 15),
    },
    groq: {
      apiKey: env.GROQ_API_KEY as string,
      transcriptionModel: env.GROQ_TRANSCRIPTION_MODEL || 'whisper-large-v3-turbo',
      llmModel: env.GROQ_LLM_MODEL || 'llama-3.3-70b-versatile',
    },
    ffmpeg: {
      ffmpegPath: env.FFMPEG_PATH || 'ffmpeg',
      ffprobePath: env.FFPROBE_PATH || 'ffprobe',
    },
    databaseUrl: env.DATABASE_URL,
  };
}
