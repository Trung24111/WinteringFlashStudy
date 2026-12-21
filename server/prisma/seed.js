import dotenv from 'dotenv';
import bcrypt from 'bcryptjs';
import { PrismaClient } from '@prisma/client';

dotenv.config();
const prisma = new PrismaClient();

async function main() {
  console.log('🚀 Đang khởi tạo dữ liệu cho WinteringFlashStudy...');

  // Xóa các tài khoản demo cũ nếu còn tồn tại
  await prisma.user.deleteMany({
    where: {
      email: {
        in: ['admin@demo.local', 'teacher@demo.local', 'student1@demo.local', 'student2@demo.local'],
      },
    },
  });

  // 1. Tạo tài khoản Admin duy nhất từ biến môi trường (.env)
  const adminUsername = (process.env.ADMIN_USERNAME || 'Crytalight_Wintering2008').trim();
  const adminLoginKey = adminUsername.toLowerCase();
  const adminPassword = process.env.ADMIN_PASSWORD;
  const adminFullName = (process.env.ADMIN_FULLNAME || 'Crytalight Wintering').trim();

  if (!adminPassword || adminPassword.length < 6) {
    throw new Error(
      'Thiếu biến môi trường ADMIN_PASSWORD (tối thiểu 6 ký tự) trong server/.env trước khi chạy seed.'
    );
  }

  const adminPasswordHash = await bcrypt.hash(adminPassword, 10);

  const admin = await prisma.user.upsert({
    where: { email: adminLoginKey },
    update: {
      fullName: adminFullName,
      passwordHash: adminPasswordHash,
      role: 'ADMIN',
      status: 'ACTIVE',
    },
    create: {
      fullName: adminFullName,
      email: adminLoginKey,
      passwordHash: adminPasswordHash,
      role: 'ADMIN',
      status: 'ACTIVE',
    },
  });

  // 2. Cấu hình hệ thống mặc định (SystemSetting)
  await prisma.systemSetting.upsert({
    where: { key: 'default' },
    update: {},
    create: {
      key: 'default',
      allowRegistration: true,
      defaultPerQuestionSeconds: 10,
      maxPdfSizeMb: 15,
      maxDocSizeMb: 5,
      maintenanceMode: false,
    },
  });

  // 3. Thông báo hệ thống mặc định cho WinteringFlashStudy
  await prisma.announcement.deleteMany({});
  await prisma.announcement.create({
    data: {
      title: 'Chào mừng đến với WinteringFlashStudy — Thi trắc nghiệm 10 giây/câu!',
      content:
        'Mỗi câu hỏi có 10 giây suy nghĩ: trả lời đúng sẽ chuyển ngay sang câu tiếp theo, trả lời sai sẽ bị đóng băng đến hết 10 giây.',
      level: 'INFO',
      isActive: true,
      createdById: admin.id,
    },
  });

  // 4. Lớp học & 2 đề thi mẫu (thuộc về tài khoản Admin để dễ kiểm thử khi chuyển vai trò)
  const sampleClass = await prisma.class.upsert({
    where: { joinCode: 'WFS12A1' },
    update: {},
    create: {
      name: 'WinteringFlashStudy — Luyện đề tốc độ 10s',
      description: 'Lớp luyện đề trắc nghiệm phản xạ nhanh 10 giây/câu.',
      joinCode: 'WFS12A1',
      teacherId: admin.id,
    },
  });

  const exam1Questions = [
    {
      orderIndex: 0,
      content: 'Đạo hàm của hàm số y = x³ - 3x² + 2 là:',
      optionA: "y' = 3x² - 6x",
      optionB: "y' = 3x² - 3x",
      optionC: "y' = x² - 6x",
      optionD: "y' = 3x² - 6x + 2",
      correctOption: 'A',
      explanation: "Áp dụng công thức (xⁿ)' = n·xⁿ⁻¹ và đạo hàm hằng số bằng 0: y' = 3x² - 6x.",
      points: 1,
    },
    {
      orderIndex: 1,
      content: 'Giá trị của log₂(32) bằng bao nhiêu?',
      optionA: '4',
      optionB: '5',
      optionC: '6',
      optionD: '8',
      correctOption: 'B',
      explanation: 'Vì 2⁵ = 32 nên log₂(32) = 5.',
      points: 1,
    },
    {
      orderIndex: 2,
      content: 'Nguyên hàm của hàm số f(x) = cos(x) là:',
      optionA: '-sin(x) + C',
      optionB: 'sin(x) + C',
      optionC: 'tan(x) + C',
      optionD: '-cos(x) + C',
      correctOption: 'B',
      explanation: "Vì (sin(x))' = cos(x) nên ∫cos(x)dx = sin(x) + C.",
      points: 1,
    },
    {
      orderIndex: 3,
      content: 'Số phức z = 3 - 4i có môđun |z| bằng:',
      optionA: '7',
      optionB: '1',
      optionC: '5',
      optionD: '25',
      correctOption: 'C',
      explanation: '|z| = √(3² + (-4)²) = √25 = 5.',
      points: 1,
    },
    {
      orderIndex: 4,
      content: 'Độ phức tạp thời gian trung bình của tìm kiếm nhị phân (Binary Search) là:',
      optionA: 'O(1)',
      optionB: 'O(log n)',
      optionC: 'O(n)',
      optionD: 'O(n log n)',
      correctOption: 'B',
      explanation: 'Mỗi bước giảm một nửa không gian tìm kiếm nên có độ phức tạp O(log n).',
      points: 1,
    },
  ];

  const existingExam1 = await prisma.exam.findUnique({ where: { examCode: 'WFS-TOAN01' } });
  if (!existingExam1) {
    await prisma.exam.create({
      data: {
        title: 'Đề luyện phản xạ nhanh Toán & Tin (10s/câu)',
        description: 'Trả lời đúng qua câu ngay, trả lời sai đóng băng đến hết 10 giây.',
        examCode: 'WFS-TOAN01',
        mode: 'STANDARD',
        teacherId: admin.id,
        classId: sampleClass.id,
        perQuestionSeconds: 10,
        freezeOnWrong: true,
        maxAttempts: 10,
        shuffleQuestions: false,
        shuffleOptions: false,
        antiCheatEnabled: false,
        showResultMode: 'IMMEDIATE',
        status: 'PUBLISHED',
        questions: {
          create: exam1Questions,
        },
      },
    });
  }

  // Ghi nhận AuditLog khởi tạo
  const existingLogs = await prisma.auditLog.count();
  if (existingLogs === 0) {
    await prisma.auditLog.create({
      data: {
        actorId: admin.id,
        action: 'SYSTEM_INITIALIZED',
        targetType: 'System',
        targetId: 'WinteringFlashStudy',
        metadataJson: JSON.stringify({
          adminAccount: adminUsername,
        }),
      },
    });
  }

  console.log('✅ Seed WinteringFlashStudy hoàn tất!');
  console.log(`   - Tài khoản Admin: ${adminUsername} (mật khẩu lấy từ ADMIN_PASSWORD trong .env)`);
  console.log('   - Mã lớp mẫu: WFS12A1 | Mã đề mẫu: WFS-TOAN01');
}

main()
  .catch((err) => {
    console.error('❌ Lỗi khi chạy seed:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
