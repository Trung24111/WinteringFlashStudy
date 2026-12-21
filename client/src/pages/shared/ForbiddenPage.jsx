import { Link } from 'react-router-dom';
import { ShieldAlert } from 'lucide-react';
import { getHomePathForRole, useAuth } from '../../context/AuthContext';

export default function ForbiddenPage() {
  const { user } = useAuth();
  const homePath = user ? getHomePathForRole(user.role) : '/login';

  return (
    <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
      <div className="max-w-md w-full bg-white rounded-2xl border border-slate-200 p-8 text-center shadow-sm">
        <div className="w-14 h-14 mx-auto rounded-2xl bg-red-50 text-red-600 flex items-center justify-center mb-4">
          <ShieldAlert className="w-7 h-7" />
        </div>
        <h1 className="text-2xl font-bold text-slate-900">403 — Không có quyền truy cập</h1>
        <p className="text-sm text-slate-600 mt-2">
          Tài khoản hiện tại của bạn không được phân quyền để truy cập trang này.
        </p>
        <Link
          to={homePath}
          className="inline-block mt-6 rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white font-semibold px-5 py-2.5 text-sm"
        >
          Quay về trang chính của bạn
        </Link>
      </div>
    </div>
  );
}
