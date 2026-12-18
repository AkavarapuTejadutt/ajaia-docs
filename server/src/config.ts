import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const SERVER_ROOT = path.resolve(__dirname, '..');
export const REPO_ROOT = path.resolve(SERVER_ROOT, '..');

export const config = {
  port: Number(process.env.PORT ?? 3001),
  nodeEnv: process.env.NODE_ENV ?? 'development',
  sessionSecret: process.env.SESSION_SECRET ?? 'ajaia-docs-dev-secret-change-in-prod',
  dbPath: process.env.DATABASE_PATH ?? path.join(SERVER_ROOT, 'data', 'ajaia-docs.db'),
  clientDistPath: path.join(REPO_ROOT, 'client', 'dist'),
  maxUploadBytes: 5 * 1024 * 1024, // 5 MB
  allowedUploadExtensions: ['.txt', '.md', '.docx'] as const,
};
