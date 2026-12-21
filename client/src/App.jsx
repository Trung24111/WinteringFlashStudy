import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, getHomePathForRole, useAuth } from './context/AuthContext';
import { ThemeProvider } from './context/ThemeContext';
import ProtectedRoute from './components/common/ProtectedRoute';

// Layouts
import AdminLayout from './layouts/AdminLayout';
import UserLayout from './layouts/UserLayout';

// Shared pages
import LoginPage from './pages/shared/LoginPage';
import RegisterPage from './pages/shared/RegisterPage';
import ProfilePage from './pages/shared/ProfilePage';
import ForbiddenPage from './pages/shared/ForbiddenPage';

// Admin pages
import AdminDashboardPage from './pages/admin/AdminDashboardPage';
import AdminUsersPage from './pages/admin/AdminUsersPage';
import AdminClassesPage from './pages/admin/AdminClassesPage';
import AdminExamsPage from './pages/admin/AdminExamsPage';
import AdminFilesPage from './pages/admin/AdminFilesPage';
import AdminSettingsPage from './pages/admin/AdminSettingsPage';
import AdminAuditLogsPage from './pages/admin/AdminAuditLogsPage';

// Teacher pages
import TeacherDashboardPage from './pages/teacher/TeacherDashboardPage';
import TeacherClassesPage from './pages/teacher/TeacherClassesPage';
import TeacherClassDetailPage from './pages/teacher/TeacherClassDetailPage';
import TeacherExamsPage from './pages/teacher/TeacherExamsPage';
import TeacherExamEditorPage from './pages/teacher/TeacherExamEditorPage';
import TeacherExamSubmissionsPage from './pages/teacher/TeacherExamSubmissionsPage';

// Student pages
import StudentDashboardPage from './pages/student/StudentDashboardPage';
import StudentClassDetailPage from './pages/student/StudentClassDetailPage';
import StudentExamLobbyPage from './pages/student/StudentExamLobbyPage';
import StudentExamRoomPage from './pages/student/StudentExamRoomPage';
import StudentResultPage from './pages/student/StudentResultPage';

function RootRedirect() {
  const { user, loading } = useAuth();
  if (loading) return null;
  if (!user) return <Navigate to="/login" replace />;
  return <Navigate to={getHomePathForRole(user.role)} replace />;
}

export default function App() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <BrowserRouter>
        <Routes>
          <Route path="/" element={<RootRedirect />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />
          <Route path="/403" element={<ForbiddenPage />} />

          {/* ================= GIAO DIỆN ADMIN (/admin/*) ================= */}
          <Route
            path="/admin"
            element={
              <ProtectedRoute allowedRoles={['ADMIN']}>
                <AdminLayout />
              </ProtectedRoute>
            }
          >
            <Route index element={<Navigate to="dashboard" replace />} />
            <Route path="dashboard" element={<AdminDashboardPage />} />
            <Route path="users" element={<AdminUsersPage />} />
            <Route path="classes" element={<AdminClassesPage />} />
            <Route path="exams" element={<AdminExamsPage />} />
            <Route path="files" element={<AdminFilesPage />} />
            <Route path="settings" element={<AdminSettingsPage />} />
            <Route path="audit-logs" element={<AdminAuditLogsPage />} />
            <Route path="profile" element={<ProfilePage />} />
          </Route>

          {/* ============== GIAO DIỆN NGƯỜI DÙNG (/app/*) ============== */}
          <Route
            path="/app"
            element={
              <ProtectedRoute allowedRoles={['TEACHER', 'STUDENT', 'ADMIN']}>
                <UserLayout />
              </ProtectedRoute>
            }
          >
            <Route path="profile" element={<ProfilePage />} />

            {/* Phân hệ Giáo viên */}
            <Route
              path="teacher/dashboard"
              element={
                <ProtectedRoute allowedRoles={['TEACHER', 'ADMIN']}>
                  <TeacherDashboardPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="teacher/classes"
              element={
                <ProtectedRoute allowedRoles={['TEACHER', 'ADMIN']}>
                  <TeacherClassesPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="teacher/classes/:id"
              element={
                <ProtectedRoute allowedRoles={['TEACHER', 'ADMIN']}>
                  <TeacherClassDetailPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="teacher/exams"
              element={
                <ProtectedRoute allowedRoles={['TEACHER', 'ADMIN']}>
                  <TeacherExamsPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="teacher/exams/new"
              element={
                <ProtectedRoute allowedRoles={['TEACHER', 'ADMIN']}>
                  <TeacherExamEditorPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="teacher/exams/:id/edit"
              element={
                <ProtectedRoute allowedRoles={['TEACHER', 'ADMIN']}>
                  <TeacherExamEditorPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="teacher/exams/:id/submissions"
              element={
                <ProtectedRoute allowedRoles={['TEACHER', 'ADMIN']}>
                  <TeacherExamSubmissionsPage />
                </ProtectedRoute>
              }
            />

            {/* Phân hệ Học sinh */}
            <Route
              path="student/dashboard"
              element={
                <ProtectedRoute allowedRoles={['STUDENT']}>
                  <StudentDashboardPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="student/classes/:id"
              element={
                <ProtectedRoute allowedRoles={['STUDENT']}>
                  <StudentClassDetailPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="exam/:examCode"
              element={
                <ProtectedRoute allowedRoles={['STUDENT']}>
                  <StudentExamLobbyPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="submissions/:id/result"
              element={
                <ProtectedRoute allowedRoles={['STUDENT', 'TEACHER', 'ADMIN']}>
                  <StudentResultPage />
                </ProtectedRoute>
              }
            />
          </Route>

          {/* Phòng thi tập trung toàn màn hình (tách khỏi UserLayout) */}
          <Route
            path="/app/submissions/:id/room"
            element={
              <ProtectedRoute allowedRoles={['STUDENT']}>
                <StudentExamRoomPage />
              </ProtectedRoute>
            }
          />

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
    </ThemeProvider>
  );
}
