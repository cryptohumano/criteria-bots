/**
 * Carga .env y luego .env.local (override).
 * Los secretos van en .env.local — la UI de Eliza solo reescribe .env al guardar.
 */
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import dotenv from 'dotenv';

const root = process.cwd();

const envPath = resolve(root, '.env');
if (existsSync(envPath)) {
  dotenv.config({ path: envPath });
}

const localPath = resolve(root, '.env.local');
if (existsSync(localPath)) {
  dotenv.config({ path: localPath, override: true });
}

// plugin-knowledge espera GOOGLE_API_KEY; el starter usa GOOGLE_GENERATIVE_AI_API_KEY
if (!process.env.GOOGLE_API_KEY?.trim() && process.env.GOOGLE_GENERATIVE_AI_API_KEY?.trim()) {
  process.env.GOOGLE_API_KEY = process.env.GOOGLE_GENERATIVE_AI_API_KEY;
}

// gemini-embedding-001 → 3072 dims (evita insert en dim_768)
if (
  !process.env.EMBEDDING_DIMENSION?.trim() &&
  (process.env.GOOGLE_EMBEDDING_MODEL?.includes('gemini-embedding') ||
    process.env.TEXT_EMBEDDING_MODEL?.includes('gemini-embedding'))
) {
  process.env.EMBEDDING_DIMENSION = '3072';
}
