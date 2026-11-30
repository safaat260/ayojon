import axios from 'axios';

const TOKEN_KEY = 'ayojon_token';

// "Keep me logged in" uses localStorage, otherwise the login ends with the browser tab.
export const tokenStore = {
  get: () => localStorage.getItem(TOKEN_KEY) || sessionStorage.getItem(TOKEN_KEY),
  set(token, remember) {
    this.clear();
    (remember ? localStorage : sessionStorage).setItem(TOKEN_KEY, token);
  },
  clear() {
    localStorage.removeItem(TOKEN_KEY);
    sessionStorage.removeItem(TOKEN_KEY);
  },
};

export const http = axios.create({
  baseURL: import.meta.env.VITE_API_URL || 'http://localhost:5000/api',
});

http.interceptors.request.use((config) => {
  const token = tokenStore.get();
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

http.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.data?.error?.code === 'UNAUTHORIZED') {
      tokenStore.clear();
      window.dispatchEvent(new Event('ayojon:logout'));
    }
    return Promise.reject(error);
  },
);

/** Turns any request error into { code, message, details }. */
export function readError(error) {
  return (
    error.response?.data?.error || {
      code: 'NETWORK_ERROR',
      message: 'Cannot reach the server. Check your connection and try again.',
    }
  );
}
