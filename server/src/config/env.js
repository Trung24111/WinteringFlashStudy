import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const serverRoot = path.resolve(__dirname, '..', '..');

const isVercel = process.env.VERCEL === '1';

const clientUrls = (process.env.CLIENT_URL || 'http://localhost:5173')
  .split(',')
  .map((u) => u.trim())
  .filter(Boolean);

export const env = {
  nodeEnv: process.env.NODE_ENV || 'development',
  port: Number(process.env.PORT) || 5000,
  isVercel,
  clientUrls,
  databaseUrl: process.env.DATABASE_URL || '',
  jwtSecret: process.env.JWT_SECRET || 'dev-secret-change-in-production-32chars',
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
  // Trên Vercel Serverless chỉ /tmp có quyền ghi; khi lên production nên nối storageService sang Vercel Blob/R2
  uploadDir: isVercel
    ? path.join('/tmp', 'wfs-uploads')
    : path.resolve(serverRoot, process.env.UPLOAD_DIR || 'uploads'),
  answerGracePeriodMs: Number(process.env.ANSWER_GRACE_PERIOD_MS) || 400,
  masterAdminLogin: (process.env.ADMIN_USERNAME || 'crytalight_wintering2008').trim().toLowerCase(),
};
