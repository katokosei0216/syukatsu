import { useCallback, useMemo, useState, type ReactNode } from 'react';
import type { AuthUser } from '../types';
import { login as loginApi, logout as logoutApi } from '../api/auth';
import { getStoredUser } from './tokenStorage';
import { AuthContext } from './AuthContext';

// ログイン状態をアプリ全体で共有するための仕組み
// App.tsx で <AuthProvider> で囲み、各ページでは useAuth()（useAuth.ts）で
// user / login / logout を使う。
export function AuthProvider({ children }: { children: ReactNode }) {
  // 最初は localStorage に保存されたユーザー情報から復元する
  const [user, setUser] = useState<AuthUser | null>(() => getStoredUser());

  const login = useCallback(async (email: string, password: string) => {
    const result = await loginApi(email, password);
    setUser(result.user);
  }, []);

  const logout = useCallback(() => {
    logoutApi();
    setUser(null);
  }, []);

  const value = useMemo(() => ({ user, login, logout }), [user, login, logout]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
