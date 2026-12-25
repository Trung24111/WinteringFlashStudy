import axios from 'axios';
import { getBrowserFingerprint, getOrCreateDeviceId } from '../utils/device';

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || '/api';

export const api = axios.create({
  baseURL: API_BASE_URL,
  timeout: 30000,
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('eduflash_token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  const deviceId = getOrCreateDeviceId();
  if (deviceId) {
    config.headers['X-Device-Id'] = deviceId;
  }
  const fp = getBrowserFingerprint();
  if (fp) {
    config.headers['X-Device-Fp'] = fp;
  }
  return config;
});

api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401) {
      const currentPath = window.location.pathname;
      if (currentPath !== '/login' && currentPath !== '/register') {
        localStorage.removeItem('eduflash_token');
      }
    }
    return Promise.reject(error);
  }
);

export function getErrorMessage(err, fallback = 'Đã xảy ra lỗi, vui lòng thử lại.') {
  return err?.response?.data?.message || err?.message || fallback;
}
