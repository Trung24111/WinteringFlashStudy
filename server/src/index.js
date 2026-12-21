import app from './app.js';
import { env } from './config/env.js';
import { ensureUploadDir } from './services/storageService.js';

async function bootstrap() {
  await ensureUploadDir();
  app.listen(env.port, () => {
    console.log(`🚀 WinteringFlashStudy API đang chạy tại http://localhost:${env.port}`);
  });
}

bootstrap().catch((err) => {
  console.error('❌ Không thể khởi động server:', err);
  process.exit(1);
});
