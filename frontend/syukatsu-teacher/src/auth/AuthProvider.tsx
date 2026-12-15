import { useCallback, useMemo, useState, type ReactNode } from 'react';
import type { AuthUser, UserRole } from '../types';
import { login as loginApi, logout as logoutApi } from '../api/auth';
import { clearAuth, getStoredUser, setStoredUser, setToken } from './tokenStorage';
import { AuthContext, RoleMismatchError } from './AuthContext';

// ログイン状態をアプリ全体で共有するための仕組み
// App.tsx で <AuthProvider> で囲み、各ページでは useAuth()（useAuth.ts）で
// user / login / logout を使う。
export function AuthProvider({ children }: { children: ReactNode }) {
  // 最初は localStorage に保存されたユーザー情報から復元する
  const [user, setUser] = useState<AuthUser | null>(() => getStoredUser());

  const login = useCallback(
    async (email: string, password: string, expectedRole: UserRole) => {
      const result = await loginApi(email, password);
      // 教員ログインに生徒アカウント、生徒ログインに教員アカウントで
      // 入ろうとした場合は弾く。トークンは保存せず、保存済みのものも消す。
      if (result.user.role !== expectedRole) {
        clearAuth();
        setUser(null);
        throw new RoleMismatchError(result.user.role);
      }
      setToken(result.token);
      setStoredUser(result.user);
      setUser(result.user);
      return result.user;
    },
    [],
  );

  const logout = useCallback(() => {
    logoutApi();
    setUser(null);
  }, []);

  const value = useMemo(() => ({ user, login, logout }), [user, login, logout]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
