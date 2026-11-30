import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { http, tokenStore } from '../api/http.js';

const AuthContext = createContext(null);

export const ROLE_HOME = { organizer: '/organizer', attendee: '/my/tickets', volunteer: '/volunteer' };

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(() => Boolean(tokenStore.get()));

  useEffect(() => {
    const onLogout = () => setUser(null);
    window.addEventListener('ayojon:logout', onLogout);
    let active = true;
    if (tokenStore.get()) {
      http
        .get('/auth/me')
        .then(({ data }) => active && setUser(data.user))
        .catch(() => {})
        .finally(() => active && setLoading(false));
    }
    return () => {
      active = false;
      window.removeEventListener('ayojon:logout', onLogout);
    };
  }, []);

  const login = useCallback(async ({ email, password, remember }) => {
    const { data } = await http.post('/auth/login', { email, password });
    tokenStore.set(data.token, remember);
    setUser(data.user);
    return data.user;
  }, []);

  const signup = useCallback(async (form) => {
    const { data } = await http.post('/auth/register', form);
    tokenStore.set(data.token, true);
    setUser(data.user);
    return data.user;
  }, []);

  const logout = useCallback(() => {
    tokenStore.clear();
    setUser(null);
  }, []);

  const value = useMemo(() => ({ user, loading, login, signup, logout }), [user, loading, login, signup, logout]);
  return <AuthContext value={value}>{children}</AuthContext>;
}

export const useAuth = () => useContext(AuthContext);
