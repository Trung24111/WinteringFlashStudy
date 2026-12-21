import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { env } from './config/env.js';
import { ensureUploadDir } from './services/storageService.js';
import { errorHandler } from './middlewares/errorHandler.js';
import authRoutes from './routes/auth.routes.js';
import usersRoutes from './routes/users.routes.js';
import dashboardRoutes from './routes/dashboard.routes.js';
import classesRoutes from './routes/classes.routes.js';
import adminRoutes from './routes/admin.routes.js';
import examsRoutes from './routes/exams.routes.js';
import submissionsRoutes from './routes/submissions.routes.js';

const app = express();

// Đảm bảo thư mục upload tồn tại (tự thích ứng /tmp trên Vercel)
ensureUploadDir().catch(() => {});

app.use(
  helmet({
    crossOriginResourcePolicy: { policy: 'cross-origin' },
  })
);

app.use(
  cors({
    origin(origin, callback) {
      // Cho phép server-to-server / Postman / same-origin
      if (!origin) return callback(null, true);
      if (env.clientUrls.includes('*') || env.clientUrls.includes(origin)) {
        return callback(null, true);
      }
      return callback(new Error(`Origin ${origin} không được phép bởi CORS.`));
    },
    credentials: true,
    exposedHeaders: ['Content-Disposition'],
  })
);

app.use(express.json({ limit: '5mb' }));
app.use(express.urlencoded({ extended: true }));

// Health check
app.get('/api/health', (_req, res) => {
  res.json({
    app: 'WinteringFlashStudy API',
    status: 'ok',
    timestamp: new Date().toISOString(),
  });
});

// Mount API routes
app.use('/api', authRoutes);
app.use('/api/users', usersRoutes);
app.use('/api/dashboard', dashboardRoutes);
app.use('/api/classes', classesRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/exams', examsRoutes);
app.use('/api', submissionsRoutes);

// 404 fallback
app.use('/api/*', (_req, res) => {
  res.status(404).json({ message: 'API endpoint không tồn tại.' });
});

app.use(errorHandler);

export default app;
