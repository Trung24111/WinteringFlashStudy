import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  BookOpen,
  FileText,
  GraduationCap,
  LayoutDashboard,
  LogOut,
  PlusCircle,
  UserCircle,
  Zap,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import AnnouncementBanner from '../components/common/AnnouncementBanner';
import ThemeToggleButton from '../components/common/ThemeToggleButton';
import { roleLabel } from '../utils/format';

export default function UserLayout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const isTeacher = user?.role === 'TEACHER';

  const navItems = isTeacher
    ? [
        { to: '/app/teacher/dashboard', label: 'Tổng quan', icon: LayoutDashboard },
        { to: '/app/teacher/classes', label: 'Lớp học', icon: BookOpen },
        { to: '/app/teacher/exams', label: 'Đề thi', icon: FileText },
        { to: '/app/teacher/exams/new', label: 'Tạo đề mới', icon: PlusCircle },
      ]
    : [
        { to: '/app/student/dashboard', label: 'Trang chủ học tập', icon: GraduationCap },
      ];

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F8FAFC] text-[#1E293B]">
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-6">
            <NavLink
              to={isTeacher ? '/app/teacher/dashboard' : '/app/student/dashboard'}
              className="flex items-center gap-2 font-bold text-slate-900"
            >
              <span className="w-8 h-8 rounded-xl bg-[#2563EB] text-white flex items-center justify-center shadow-xs">
                <Zap className="w-4 h-4" />
              </span>
              <span className="text-base tracking-tight">WinteringFlashStudy</span>
              <span className="hidden sm:inline-block text-[11px] font-semibold px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 border border-blue-200">
                10s/câu
              </span>
            </NavLink>

            <nav className="hidden md:flex items-center gap-1">
              {navItems.map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={item.to === '/app/teacher/exams'}
                    className={({ isActive }) =>
                      `flex items-center gap-1.5 px-3 py-2 rounded-lg text-sm font-medium transition-colors ${
                        isActive
                          ? 'bg-blue-50 text-[#2563EB]'
                          : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                      }`
                    }
                  >
                    <Icon className="w-4 h-4" />
                    <span>{item.label}</span>
                  </NavLink>
                );
              })}
            </nav>
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            <ThemeToggleButton />
            <NavLink
              to="/app/profile"
              className={({ isActive }) =>
                `flex items-center gap-2 px-3 py-1.5 rounded-xl border text-sm transition-colors ${
                  isActive
                    ? 'border-blue-300 bg-blue-50 text-blue-700'
                    : 'border-slate-200 hover:bg-slate-50 text-slate-700'
                }`
              }
            >
              <UserCircle className="w-4 h-4 text-blue-600" />
              <div className="hidden sm:block text-left leading-tight">
                <p className="text-xs font-semibold">{user?.fullName}</p>
                <p className="text-[10px] text-slate-500">{roleLabel(user?.role)}</p>
              </div>
            </NavLink>

            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-sm font-medium text-slate-600 hover:text-red-600 hover:bg-red-50 transition-colors"
              title="Đăng xuất"
            >
              <LogOut className="w-4 h-4" />
              <span className="hidden sm:inline">Thoát</span>
            </button>
          </div>
        </div>

        {/* Mobile nav bar */}
        <div className="md:hidden border-t border-slate-100 px-3 py-2 flex items-center gap-1 overflow-x-auto">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === '/app/teacher/exams'}
                className={({ isActive }) =>
                  `flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap ${
                    isActive ? 'bg-blue-50 text-[#2563EB]' : 'text-slate-600'
                  }`
                }
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{item.label}</span>
              </NavLink>
            );
          })}
        </div>
      </header>

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-6">
        <AnnouncementBanner />
        <Outlet />
      </main>
    </div>
  );
}
