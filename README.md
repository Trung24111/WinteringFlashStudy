# WinteringFlashStudy — Quản lý Lớp học & Thi Trắc nghiệm 10s/câu

Ứng dụng web Full-Stack EdTech tách biệt hoàn toàn **Giao diện Quản trị (`/admin/*`)** và **Giao diện Người dùng (`/app/*`)**, hỗ trợ **2 chế độ Sáng / Tối**, **đổi vai trò linh hoạt trong Hồ sơ Admin**, và cơ chế phòng thi tuần tự **10 giây/câu đồng bộ server** (*đúng chuyển câu ngay — sai đóng băng đến hết 10 giây*).

## 1. Kiến trúc & Tech Stack

- **Frontend (`client/`):** React 19 (Vite), Tailwind CSS (Dark Mode `class`), React Router v7, Axios, Lucide Icons, PDF Blob Viewer.
- **Backend (`server/`):** Node.js (ESM), Express.js, Prisma ORM (PostgreSQL), Zod, Multer, Mammoth (`.docx`), bcryptjs, JWT, CORS, Helmet.
- **Sẵn sàng deploy lên Vercel:**
  - `client/vercel.json`: SPA rewrites tránh lỗi 404 khi F5 trên React Router.
  - `server/api/index.js` + `server/vercel.json`: chạy Express API dưới dạng Vercel Serverless Function (hoặc chạy trực tiếp bằng `node src/index.js` trên Render/Railway/VPS).

## 2. Hướng dẫn Deploy lên Vercel (2 Project: Backend & Frontend)

### Bước 1: Tạo Database PostgreSQL miễn phí
- Tạo 1 database PostgreSQL trên **Neon** (https://neon.tech) hoặc **Supabase** / **Vercel Storage (Neon)** và lấy chuỗi `DATABASE_URL`.

### Bước 2: Đẩy mã nguồn lên GitHub
- Đảm bảo `.env` và `server/prisma/dev.db` đã được `.gitignore` loại trừ (tuyệt đối không commit mật khẩu thật lên Git).

### Bước 3: Deploy Backend (`server/`) lên Vercel
1. Vào Vercel → **Add New Project** → chọn repo GitHub của bạn.
2. Đặt **Root Directory** là `server`.
3. Thêm các biến môi trường (**Environment Variables**):
   - `NODE_ENV` = `production`
   - `DATABASE_URL` = *(chuỗi PostgreSQL từ Neon/Supabase)*
   - `JWT_SECRET` = *(chuỗi bí mật ngẫu nhiên dài 32+ ký tự)*
   - `CLIENT_URL` = `https://<ten-project-frontend>.vercel.app`
   - `ADMIN_USERNAME` = `Crytalight_Wintering2008`
   - `ADMIN_PASSWORD` = *(mật khẩu Admin của bạn)*
   - `ADMIN_FULLNAME` = `Crytalight Wintering`
4. Bấm **Deploy** → lấy URL Backend (ví dụ `https://wfs-api.vercel.app`).
5. Khởi tạo bảng & tài khoản Admin lên PostgreSQL (chạy 1 lần từ máy local với `DATABASE_URL`, `ADMIN_USERNAME`, `ADMIN_PASSWORD` trỏ về DB production):
   ```bash
   cd server
   npm run db:push
   npm run db:seed
   ```

### Bước 4: Deploy Frontend (`client/`) lên Vercel
1. Vào Vercel → **Add New Project** → chọn lại cùng repo GitHub.
2. Đặt **Root Directory** là `client` (Framework Preset: **Vite**).
3. Thêm biến môi trường:
   - `VITE_API_BASE_URL` = `https://wfs-api.vercel.app/api` *(URL Backend ở Bước 3 + `/api`)*
4. Bấm **Deploy** → hoàn tất!
5. Quay lại biến `CLIENT_URL` ở Project Backend trên Vercel, cập nhật đúng domain thật của Frontend rồi **Redeploy** Backend 1 lần để khớp CORS.

> **Lưu ý về file PDF trên Vercel Serverless:**
> Vercel Serverless chỉ cho ghi tạm vào `/tmp` (sẽ xóa khi cold-start). Nếu giáo viên cần upload đề `.pdf` lưu vĩnh viễn trên production, hãy kết nối [server/src/services/storageService.js](server/src/services/storageService.js) với **Vercel Blob** hoặc **Cloudflare R2**.

## 3. Tài khoản Admin gốc & Chuyển đổi vai trò

- **Tên đăng nhập:** `Crytalight_Wintering2008` (mật khẩu đặt qua `ADMIN_PASSWORD`).
- Sau khi đăng nhập vào `/admin/dashboard`, mở mục **Hồ sơ & Đổi vai trò** (`/admin/profile`) để chuyển đổi nhanh giữa **Quản trị viên (`ADMIN`)**, **Giáo viên (`TEACHER`)** và **Học sinh (`STUDENT`)** bất cứ lúc nào.
