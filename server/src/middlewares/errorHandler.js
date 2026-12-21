export class AppError extends Error {
  constructor(statusCode, message, extras = {}) {
    super(message);
    this.statusCode = statusCode;
    this.extras = extras;
  }
}

export function asyncHandler(fn) {
  return (req, res, next) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
}

export function errorHandler(err, req, res, _next) {
  // Zod validation error
  if (err?.name === 'ZodError') {
    const errors = err.issues.map((issue) => ({
      field: issue.path.join('.'),
      message: issue.message,
    }));
    return res.status(400).json({
      message: errors[0]?.message || 'Dữ liệu đầu vào không hợp lệ.',
      errors,
    });
  }

  // Multer file upload errors
  if (err?.name === 'MulterError') {
    if (err.code === 'LIMIT_FILE_SIZE') {
      return res.status(413).json({
        message: 'Dung lượng tệp vượt quá giới hạn cho phép của hệ thống.',
      });
    }
    return res.status(400).json({
      message: `Lỗi tải tệp lên: ${err.message}`,
    });
  }

  // Prisma known request errors
  if (err?.code === 'P2002') {
    const target = Array.isArray(err.meta?.target) ? err.meta.target.join(', ') : 'dữ liệu';
    return res.status(409).json({
      message: `Giá trị trùng lặp cho trường: ${target}.`,
    });
  }

  if (err?.code === 'P2025') {
    return res.status(404).json({
      message: 'Không tìm thấy bản ghi yêu cầu.',
    });
  }

  // Custom AppError
  if (err instanceof AppError) {
    return res.status(err.statusCode).json({
      message: err.message,
      ...err.extras,
    });
  }

  // Unexpected error
  console.error('[Server Error]', err);
  return res.status(500).json({
    message: 'Đã xảy ra lỗi hệ thống. Vui lòng thử lại sau.',
  });
}
