# Hồ sơ Kỹ thuật & Cẩm nang Bảo trì — WinteringFlashStudy

> Tài liệu chuẩn hóa cho việc bảo trì, sửa lỗi (fix bug) và nâng cấp tính năng sau này.

---

## 1. Thông tin Hệ thống Production

| Hạng mục | Thông tin |
| :--- | :--- |
| **Tên ứng dụng** | **WinteringFlashStudy** (Quản lý lớp học & Thi trắc nghiệm 10s/câu) |
| **Frontend (Vercel)** | `https://wintering-flash-study.vercel.app` (Root Directory: `client`, Preset: Vite) |
| **Backend API (Vercel)** | `https://wintering-flash-study-api.vercel.app` (Root Directory: `server`, Preset: Express) |
| **Healthcheck API** | `GET https://wintering-flash-study-api.vercel.app/api/health` |
| **GitHub Repository** | `https://github.com/Trung24111/WinteringFlashStudy` (nhánh `main`) |
| **Figma UI System & Screens** | `https://www.figma.com/design/4PzTl2bJzy1185SYWaiZZF` |
| **Database** | Prisma Postgres (PostgreSQL) — kết nối tự động qua `DATABASE_URL` trên Vercel |
| **Tài khoản Admin gốc** | `Crytalight_Wintering2008` (đổi vai trò `ADMIN` ↔ `TEACHER` ↔ `STUDENT` trong Hồ sơ) |

---

## 2. Kiến trúc Tổng thể

```mermaid
flowchart LR
    Browser["Trình duyệt (React + Vite + Tailwind)\nLight / Dark Mode"]
    VercelFE["Vercel Frontend (client/)\nSPA Rewrite via client/vercel.json"]
    VercelBE["Vercel Backend (server/api/index.js)\nExpress + Zod + JWT + Helmet"]
    Engine["submissionEngine.js\nMáy trạng thái 10s/câu & 423 Locked"]
    DB[("Prisma Postgres\n11 bảng Prisma ORM")]
    Storage["storageService.js\n(/tmp trên Vercel hoặc R2/S3)"]

    Browser --> VercelFE
    Browser -- "REST API + Bearer JWT" --> VercelBE
    VercelBE --> Engine
    VercelBE --> DB
    Engine --> DB
    VercelBE --> Storage
```

---

## 3. Bản đồ Tra cứu nhanh: "Muốn sửa gì → Mở file nào?"

| Nếu bạn muốn sửa / nâng cấp... | File Frontend (`client/src/...`) | File Backend (`server/src/...`) |
| :--- | :--- | :--- |
| **Tên web, tiêu đề tab, font, Dark Mode** | `client/index.html`, `index.css`, `context/ThemeContext.jsx`, `components/common/ThemeToggleButton.jsx` | — |
| **Đăng nhập / Đăng ký / Phân quyền 3 vai trò** | `pages/shared/LoginPage.jsx`, `RegisterPage.jsx`, `context/AuthContext.jsx`, `components/common/ProtectedRoute.jsx` | `routes/auth.routes.js`, `middlewares/auth.js` |
| **Đổi vai trò Admin gốc (`ADMIN`/`TEACHER`/`STUDENT`)** | `pages/shared/ProfilePage.jsx`, `context/AuthContext.jsx` | `routes/users.routes.js` (`PATCH /me/role`), `config/env.js` (`masterAdminLogin`) |
| **Layout Admin (`/admin/*`)** | `layouts/AdminLayout.jsx`, `App.jsx` | `routes/admin.routes.js` |
| **Layout Người dùng (`/app/*`) & Banner thông báo** | `layouts/UserLayout.jsx`, `components/common/AnnouncementBanner.jsx` | `routes/auth.routes.js` (`/announcements/active`) |
| **Quản lý User / Khóa / Reset Pass / AuditLog** | `pages/admin/AdminUsersPage.jsx`, `AdminAuditLogsPage.jsx` | `routes/admin.routes.js`, `services/auditService.js` |
| **Cấu hình toàn cục & Chế độ bảo trì** | `pages/admin/AdminSettingsPage.jsx` | `routes/admin.routes.js`, `services/settingsService.js`, `middlewares/auth.js` |
| **Quản lý Lớp học & Mã tham gia (`joinCode`)** | `pages/teacher/TeacherClassesPage.jsx`, `TeacherClassDetailPage.jsx`, `pages/student/StudentDashboardPage.jsx` | `routes/classes.routes.js`, `utils/codes.js` |
| **Tạo đề 3 chế độ (`.docx`/`.txt`, `.pdf`, Thủ công)** | `pages/teacher/TeacherExamEditorPage.jsx`, `components/exam/PdfBlobViewer.jsx` | `routes/exams.routes.js`, `services/docParserService.js`, `middlewares/upload.js` |
| **Lưu / Stream / Dọn file PDF mồ côi** | `pages/admin/AdminFilesPage.jsx`, `components/exam/PdfBlobViewer.jsx` | `services/storageService.js`, `routes/exams.routes.js` (`GET /:id/pdf`) |
| **Bảng điểm & Xuất CSV tiếng Việt (BOM)** | `pages/teacher/TeacherExamSubmissionsPage.jsx` | `routes/exams.routes.js` (`/:id/submissions`, `/:id/export-csv`), `utils/csv.js` |
| **Phòng thi 10s/câu, Đóng băng khi sai, Chống F5** | `pages/student/StudentExamLobbyPage.jsx`, `StudentExamRoomPage.jsx` | `services/submissionEngine.js`, `routes/submissions.routes.js` |
| **Chống gian lận (chuyển tab / mất tiêu điểm)** | `pages/student/StudentExamRoomPage.jsx` (`visibilitychange` & `blur`) | `routes/submissions.routes.js` (`POST /:id/violation`) |
| **Trang Kết quả & Quyền xem đáp án (`showResultMode`)** | `pages/student/StudentResultPage.jsx` | `services/submissionEngine.js` (`buildSubmissionResultPayload`) |
| **Cấu trúc bảng Database & Seed mặc định** | — | `server/prisma/schema.prisma`, `server/prisma/seed.js` |
| **CORS, Biến môi trường, Entrypoint Vercel** | `client/vercel.json`, `client/src/api/axios.js` | `server/vercel.json`, `server/api/index.js`, `server/src/app.js`, `server/src/config/env.js` |

---

## 4. Giải thích Cơ chế Lõi 10 giây / câu (Quan trọng khi bảo trì)

```mermaid
stateDiagram-v2
    [*] --> QUESTION_ACTIVE: Bắt đầu câu (questionExpiresAt = now + 10s)
    QUESTION_ACTIVE --> NEXT_QUESTION: Chọn ĐÚNG (trong hạn + 400ms grace)
    QUESTION_ACTIVE --> FROZEN_LOCKED: Chọn SAI (freezeOnWrong = true)
    FROZEN_LOCKED --> FROZEN_LOCKED: Cố gửi /answer -> trả 423 Locked (không lộ đáp án)
    FROZEN_LOCKED --> NEXT_QUESTION: Đồng hồ về 0s -> gọi /advance
    QUESTION_ACTIVE --> NEXT_QUESTION: Hết 10s không chọn -> ghi isTimedOut = true
    NEXT_QUESTION --> QUESTION_ACTIVE: Còn câu tiếp theo (reset 10s)
    NEXT_QUESTION --> FINISHED: Đã hết câu cuối -> Chấm điểm thang 10
    FINISHED --> [*]
```

### Các điểm nhạy cảm cần lưu ý khi sửa phòng thi
1. **Đồng bộ đồng hồ (`serverOffsetRef`):** Client tính `serverOffset = Date.parse(serverTime) - Date.now()` để đồng hồ trên máy học sinh luôn khớp tuyệt đối với giờ máy chủ.
2. **Chống F5 / tắt tab câu giờ (`syncSubmissionTimer`):** Mọi lời gọi `GET /api/submissions/:id` đều chạy `syncSubmissionTimer()` để tự động chốt hết giờ các câu đã quá mốc `questionExpiresAt` và giữ nguyên trạng thái `isCurrentLocked` nếu đang đóng băng.
3. **Biên độ trễ mạng (`ANSWER_GRACE_PERIOD_MS = 400`):** Chỉ áp dụng cho câu **chưa bị đóng băng**; khi đã đóng băng (`now < lockedUntil`), server trả **`423 Locked`** ngay lập tức.
4. **Bảo mật đáp án:** `buildActiveSubmissionPayload()` tuyệt đối loại bỏ `correctOption` và `explanation` trong suốt trạng thái `IN_PROGRESS`.

---

## 5. Tóm tắt Database (11 Bảng Prisma)

- **`User`**: Tài khoản (`ADMIN` | `TEACHER` | `STUDENT`), trạng thái `ACTIVE` | `LOCKED`, `passwordHash` (bcrypt).
- **`Class` & `ClassMember`**: Lớp học có `joinCode` duy nhất và danh sách học sinh (`@@unique([classId, studentId])`).
- **`Exam` & `Question`**: Đề thi (`STANDARD` | `PDF`), `perQuestionSeconds` (mặc định `10`), `freezeOnWrong`, `antiCheatEnabled`, `showResultMode`, `status`.
- **`Submission` & `SubmissionAnswer`**: Lượt làm bài, `questionOrderJson` (khóa thứ tự câu & đáp án để F5 không đảo lại), mốc `questionStartedAt`/`questionExpiresAt`/`lockedUntil`, thống kê `correctCount`/`wrongCount`/`unansweredCount`/`score`.
- **`ViolationLog`**: Nhật ký `TAB_HIDDEN` / `WINDOW_BLUR`.
- **`SystemSetting`**: Bản ghi singleton `key = "default"` (cho phép đăng ký, số giây mặc định, giới hạn MB upload, chế độ bảo trì).
- **`Announcement`**: Banner thông báo hiển thị ở `UserLayout`.
- **`AuditLog`**: Nhật ký thao tác nhạy cảm của Admin.

---

## 6. Quy trình Update Web & Deploy lên Vercel

### A. Chỉnh sửa code thông thường (Frontend / Backend)
1. Sửa code tại `client/` hoặc `server/`.
2. Chạy kiểm tra build Frontend: `cd client; npm run build`.
3. Đẩy lên GitHub:
   ```powershell
   git add .
   git commit -m "feat/fix: mô tả thay đổi"
   git push origin main
   ```
4. **Vercel tự động build và deploy** cả 2 project (`wintering-flash-study` và `wintering-flash-study-api`) trong ~30 giây.
   - Riêng Backend có script `vercel-build` tự chạy `prisma generate && prisma db push --skip-generate && node prisma/seed.js` (non-destructive, không xóa dữ liệu cũ).

### B. Khi thêm/sửa cột trong `server/prisma/schema.prisma`
- Thêm trường mới dạng **nullable (`?`)** hoặc có **`@default(...)`** để `prisma db push` không bao giờ làm mất dữ liệu bảng hiện có.

---

## 7. Cẩm nang Fix lỗi thường gặp (Troubleshooting)

| Triệu chứng lỗi | Nguyên nhân phổ biến | Cách xử lý nhanh |
| :--- | :--- | :--- |
| **API trả `500 Internal Server Error`** | Thiếu `DATABASE_URL` hoặc DB chưa tạo bảng | Kiểm tra `Environment Variables` trên `wintering-flash-study-api`, đảm bảo có `DATABASE_URL` và Redeploy. |
| **Trình duyệt báo lỗi CORS** | `CLIENT_URL` trên Backend không khớp domain Frontend | Vào Backend Vercel → `Environment Variables` → đặt `CLIENT_URL=https://wintering-flash-study.vercel.app` → Redeploy. |
| **Bấm F5 trên trang con bị `404 Not Found`** | Thiếu rewrite SPA trên Vercel | Kiểm tra file `client/vercel.json` phải có rewrite `/(.*) -> /index.html`. |
| **Upload file `.pdf` bị mất sau một thời gian** | Vercel Serverless lưu tạm ở `/tmp` | Nâng cấp `server/src/services/storageService.js` sang **Vercel Blob** hoặc **Cloudflare R2**. |
| **Trả lời câu hỏi nhận lỗi `423 Locked`** | Hành vi đúng của hệ thống khi câu đang đóng băng do chọn sai | Chờ đồng hồ về `0s` để `/advance` mở khóa sang câu tiếp theo. |
| **Tài khoản thường bị báo `503 Bảo trì`** | Admin đang bật `maintenanceMode` | Đăng nhập bằng Admin → `/admin/settings` → tắt chế độ bảo trì. |
