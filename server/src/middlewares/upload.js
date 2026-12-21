import path from 'path';
import multer from 'multer';
import { getSystemSettings } from '../services/settingsService.js';
import { AppError } from './errorHandler.js';

const DOC_ALLOWED_EXTS = new Set(['.docx', '.txt']);
const DOC_ALLOWED_MIMES = new Set([
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'text/plain',
  'application/octet-stream', // Một số trình duyệt gửi octet-stream cho .docx
]);

const PDF_ALLOWED_EXTS = new Set(['.pdf']);
const PDF_ALLOWED_MIMES = new Set(['application/pdf', 'application/octet-stream']);

export async function uploadDocMiddleware(req, res, next) {
  try {
    const settings = await getSystemSettings();
    const maxBytes = (settings.maxDocSizeMb || 5) * 1024 * 1024;

    const upload = multer({
      storage: multer.memoryStorage(),
      limits: { fileSize: maxBytes },
      fileFilter: (_req, file, cb) => {
        const ext = path.extname(file.originalname || '').toLowerCase();
        if (!DOC_ALLOWED_EXTS.has(ext) || !DOC_ALLOWED_MIMES.has(file.mimetype)) {
          return cb(new AppError(400, 'Chỉ chấp nhận tệp định dạng .docx hoặc .txt.'));
        }
        cb(null, true);
      },
    }).single('file');

    upload(req, res, (err) => {
      if (err) return next(err);
      if (!req.file) {
        return next(new AppError(400, 'Vui lòng chọn tệp .docx hoặc .txt để tải lên.'));
      }
      next();
    });
  } catch (err) {
    next(err);
  }
}

export async function uploadPdfMiddleware(req, res, next) {
  try {
    const settings = await getSystemSettings();
    const maxBytes = (settings.maxPdfSizeMb || 15) * 1024 * 1024;

    const upload = multer({
      storage: multer.memoryStorage(),
      limits: { fileSize: maxBytes },
      fileFilter: (_req, file, cb) => {
        const ext = path.extname(file.originalname || '').toLowerCase();
        if (!PDF_ALLOWED_EXTS.has(ext) || !PDF_ALLOWED_MIMES.has(file.mimetype)) {
          return cb(new AppError(400, 'Chỉ chấp nhận tệp định dạng .pdf.'));
        }
        cb(null, true);
      },
    }).single('file');

    upload(req, res, (err) => {
      if (err) return next(err);
      if (!req.file) {
        return next(new AppError(400, 'Vui lòng chọn tệp .pdf để tải lên.'));
      }
      // Kiểm tra PDF magic bytes (%PDF-)
      const header = req.file.buffer.subarray(0, 5).toString('ascii');
      if (!header.startsWith('%PDF-')) {
        return next(new AppError(400, 'Nội dung tệp không phải là định dạng PDF hợp lệ.'));
      }
      next();
    });
  } catch (err) {
    next(err);
  }
}
