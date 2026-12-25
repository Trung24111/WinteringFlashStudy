import { lazy, Suspense } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, getHomePathForRole, useAuth } from './context/AuthContext';
import { ThemeProvider } from './context/ThemeContext';
import ProtectedRoute from './components/common/ProtectedRoute';

// Layouts & Core auth pages (eager)
import AdminLayout from './layouts/AdminLayout';
import UserLayout from './layouts/UserLayout';
import LoginPage from './pages/shared/LoginPage';
import RegisterPage from './pages/shared/RegisterPage';
import ForbiddenPage from './pages/shared/ForbiddenPage';

// Code-split pages (chỉ tải khi người dùng mở route tương ứng -> tăng tốc tải trang đầu)
const ProfilePage = lazy(() => import('./pages/shared/ProfilePage'));

// Admin pages
const AdminDashboardPage = lazy(() => import('./pages/admin/AdminDashboardPage'));
const AdminUsersPage = lazy(() => import('./pages/admin/AdminUsersPage'));
const AdminBansPage = lazy(() => import('./pages/admin/AdminBansPage'));
const AdminClassesPage = lazy(() => import('./pages/admin/AdminClassesPage'));
const AdminExamsPage = lazy(() => import('./pages/admin/AdminExamsPage'));
const AdminFilesPage = lazy(() => import('./pages/admin/AdminFilesPage'));
const AdminSettingsPage = lazy(() => import('./pages/admin/AdminSettingsPage'));
const AdminAuditLogsPage = lazy(() => import('./pages/admin/AdminAuditLogsPage'));

// Teacher pages
const TeacherDashboardPage = lazy(() => import('./pages/teacher/TeacherDashboardPage'));
const TeacherClassesPage = lazy(() => import('./pages/teacher/TeacherClassesPage'));
const TeacherClassDetailPage = lazy(() => import('./pages/teacher/TeacherClassDetailPage'));
const TeacherExamsPage = lazy(() => import('./pages/teacher/TeacherExamsPage'));
const TeacherExamEditorPage = lazy(() => import('./pages/teacher/TeacherExamEditorPage'));
const TeacherExamSubmissionsPage = lazy(() => import('./pages/teacher/TeacherExamSubmissionsPage'));

// Student pages
const StudentDashboardPage = lazy(() => import('./pages/student/StudentDashboardPage'));
const StudentClassDetailPage = lazy(() => import('./pages/student/StudentClassDetailPage'));
const StudentExamLobbyPage = lazy(() => import('./pages/student/StudentExamLobbyPage'));
const StudentExamRoomPage = lazy(() => import('./pages/student/StudentExamRoomPage'));
const StudentResultPage = lazy(() => import('./pages/student/StudentResultPage'));

function PageLoader() {
  return (
    <div className="min-h-[50vh] flex items-center justify-center">
      <div className="w-8 h-8 border-4 border-blue-600 border-t-transparent rounded-full animate-spin" />
    </div>
  );
}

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
          <Suspense fallback={<PageLoader />}>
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
                <Route path="bans" element={<AdminBansPage />} />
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
          </Suspense>
        </BrowserRouter>
      </AuthProvider>
    </ThemeProvider>
  );
}
