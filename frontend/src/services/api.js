import axios from 'axios';
import { clearSession, getToken } from '../utils/auth';

const baseURL = import.meta.env.VITE_API_URL || 'http://localhost:3333';
const isRemoteApi = !/localhost|127\.0\.0\.1/.test(baseURL);

const api = axios.create({ baseURL, timeout: 60000 });

let redirectToLogin = () => window.location.assign('/login');
export const setLoginRedirect = (redirect) => { redirectToLogin = redirect; };

let activeRequests = 0;
let wakeTimer = null;

const showWakeBanner = () => {
  if (document.getElementById('wake-banner')) return;
  const banner = document.createElement('div');
  banner.id = 'wake-banner';
  banner.className = 'wake-banner no-print';
  banner.setAttribute('role', 'status');
  banner.textContent = 'Conectando ao servidor. Isso pode levar até 50 segundos.';
  document.body.appendChild(banner);
};

const requestStarted = () => {
  activeRequests++;
  if (activeRequests === 1 && isRemoteApi) wakeTimer = setTimeout(showWakeBanner, 4000);
};

const requestFinished = () => {
  activeRequests--;
  if (activeRequests === 0) {
    clearTimeout(wakeTimer);
    document.getElementById('wake-banner')?.remove();
  }
};

api.interceptors.request.use((config) => {
  requestStarted();
  const token = getToken();
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

api.interceptors.response.use(
  (response) => {
    requestFinished();
    return response;
  },
  (error) => {
    requestFinished();
    // Erro de login fica na tela de login; 401 em outra rota é sessão expirada.
    if (error.response?.status === 401 && !error.config?.url?.includes('/sessions')) {
      clearSession();
      redirectToLogin();
    }
    return Promise.reject(error);
  },
);

export const errorMessage = (error, fallback) => {
  if (error.response?.data?.error) return error.response.data.error;
  if (!error.response) return 'Sem conexão com o servidor. Confira a internet e tente de novo.';
  return fallback;
};

export default api;
