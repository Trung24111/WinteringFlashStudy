import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { api } from '../api/axios';

const AuthContext = createContext(null);

export function getHomePathForRole(role) {
  if (role === 'ADMIN') return '/admin/dashboard';
  if (role === 'TEACHER') return '/app/teacher/dashboard';
  if (role === 'STUDENT') return '/app/student/dashboard';
  return '/login';
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [publicConfig, setPublicConfig] = useState({
    allowRegistration: true,
    defaultPerQuestionSeconds: 10,
    maxPdfSizeMb: 15,
    maxDocSizeMb: 5,
    maintenanceMode: false,
  });

  const loadSession = useCallback(async () => {
    try {
      const cfgRes = await api.get('/public/config').catch(() => null);
      if (cfgRes?.data) setPublicConfig(cfgRes.data);

      const token = localStorage.getItem('eduflash_token');
      if (!token) {
        setUser(null);
        return;
      }
      const meRes = await api.get('/auth/me');
      setUser(meRes.data.user);
    } catch {
      localStorage.removeItem('eduflash_token');
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadSession();
  }, [loadSession]);

  const login = async (email, password) => {
    const res = await api.post('/auth/login', { email, password });
    localStorage.setItem('eduflash_token', res.data.token);
    setUser(res.data.user);
    return res.data.user;
  };

  const register = async (payload) => {
    const res = await api.post('/auth/register', payload);
    localStorage.setItem('eduflash_token', res.data.token);
    setUser(res.data.user);
    return res.data.user;
  };

  const logout = () => {
    localStorage.removeItem('eduflash_token');
    setUser(null);
  };

  const refreshUser = async () => {
    const res = await api.get('/auth/me');
    setUser(res.data.user);
    return res.data.user;
  };

  const switchRole = async (role) => {
    const res = await api.patch('/users/me/role', { role });
    if (res.data.token) {
      localStorage.setItem('eduflash_token', res.data.token);
    }
    return res.data.user;
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        setUser,
        loading,
        publicConfig,
        login,
        register,
        logout,
        refreshUser,
        switchRole,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
