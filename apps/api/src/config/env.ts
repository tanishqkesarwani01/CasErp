import dotenv from 'dotenv';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '../../../..');

dotenv.config({ path: path.join(rootDir, '.env') });

export const env = {
  rootDir,
  port: Number(process.env.PORT || 4000),
  nodeEnv: process.env.NODE_ENV || 'development',
  clientOrigin: process.env.CLIENT_ORIGIN || 'http://localhost:5173',
  mongodbUri: process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/cas_erp',
  mongodbFallbackEmbedded: (process.env.MONGODB_FALLBACK_EMBEDDED ?? 'true') !== 'false',
  embeddedDbPath: path.resolve(rootDir, process.env.EMBEDDED_DB_PATH || './data/db'),
  jwtAccessSecret: process.env.JWT_ACCESS_SECRET || 'dev-cas-erp-access-secret-change-in-env',
  jwtRefreshSecret: process.env.JWT_REFRESH_SECRET || 'dev-cas-erp-refresh-secret-change-in-env',
  qrSigningSecret: process.env.QR_SIGNING_SECRET || 'dev-cas-erp-qr-secret-change-in-env',
  sessionIdleMinutes: Number(process.env.SESSION_IDLE_MINUTES || 15),
  maxFailedLoginAttempts: Number(process.env.MAX_FAILED_LOGIN_ATTEMPTS || 5),
  lockoutMinutes: Number(process.env.LOCKOUT_MINUTES || 15),
  defaultAttendanceThreshold: Number(process.env.DEFAULT_ATTENDANCE_THRESHOLD || 75),
  uploadsDir: path.resolve(rootDir, process.env.UPLOADS_DIR || './data/uploads'),
  backupsDir: path.resolve(rootDir, process.env.BACKUPS_DIR || './backups'),
};
