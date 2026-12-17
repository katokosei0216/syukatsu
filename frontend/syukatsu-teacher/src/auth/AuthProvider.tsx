import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { AuthUser, UserRole } from '../types';
import {
  login as loginApi,
  logout as logoutApi,
  restoreSupabaseSessionUser,
} from '../api/auth';
import { clearAuth, clearToken, getStoredUser, setStoredUser, setToken } from './tokenStorage';
import { AuthContext, RoleMismatchError } from './AuthContext';
import { getSupabase, isSupabaseMode } from '../lib/supabase';
import { loginWithAdminPasskey } from '../api/passkey';

// ログイン状態をアプリ全体で共有するための仕組み
// App.tsx で <AuthProvider> で囲み、各ページでは useAuth()（useAuth.ts）で
// user / login / logout を使う。
export function AuthProvider({ children }: { children: ReactNode }) {
  // 最初は localStorage に保存されたユーザー情報から復元する
  // （Supabaseモードでは、この後セッションと照合して正す）
  const [user, setUser] = useState<AuthUser | null>(() => getStoredUser());
  // ログイン・ログアウトのたびに増やす。セッション復元の結果が
  // 後から届いて、新しいログイン状態を上書きしないようにするため。
  const authEpochRef = useRef(0);

  // Supabaseモード: supabase-js が保存しているセッションと
  // ログイン状態を合わせる。セッションがなければ未ログインにし、
  // 別タブでのログアウト（SIGNED_OUT）にも追従する。
  useEffect(() => {
    if (!isSupabaseMode) return;
    const epochAtStart = authEpochRef.current;
    let cancelled = false;

    restoreSupabaseSessionUser()
      .then((restored) => {
        if (cancelled || authEpochRef.current !== epochAtStart) return;
        if (restored) {
          setStoredUser(restored);
          setUser(restored);
        } else {
          clearAuth();
          setUser(null);
        }
      })
      .catch((err) => {
        // 通信エラー等で確認できないときは、保存済みの表示を残す
        // （データ取得側でエラー表示・再試行できるため）
        console.error('Supabase session restore error:', err);
      });

    const { data: subscription } = getSupabase().auth.onAuthStateChange((event) => {
      if (event === 'SIGNED_OUT') {
        clearAuth();
        setUser(null);
      }
    });

    return () => {
      cancelled = true;
      subscription.subscription.unsubscribe();
    };
  }, []);

  const login = useCallback(
    async (email: string, password: string, expectedRole: Exclude<UserRole, 'admin'>) => {
      authEpochRef.current++;
      const result = await loginApi(email, password, expectedRole);
      // 教員ログインに生徒アカウント、生徒ログインに教員アカウントで
      // 入ろうとした場合は弾く。トークンは保存せず、保存済みのものも消す。
      // Supabaseモードでは、作られたセッションも signOut で終了する。
      // 管理者は教員入口から入るので、教員入口では admin も通す
      const roleOk = expectedRole === 'teacher'
        ? result.user.role === 'teacher' || result.user.role === 'admin'
        : result.user.role === expectedRole;
      if (!roleOk) {
        await logoutApi();
        clearAuth();
        setUser(null);
        throw new RoleMismatchError(result.user.role);
      }
      if (isSupabaseMode) {
        // セッションの保存は supabase-js が行うので、Express用の
        // トークン保存場所には入れない（古いトークンも消す）
        clearToken();
      } else {
        setToken(result.token);
      }
      setStoredUser(result.user);
      setUser(result.user);
      return result.user;
    },
    [],
  );

  const loginWithPasskey = useCallback(async (email?: string) => {
    authEpochRef.current++;
    const result = await loginWithAdminPasskey(email);
    if (result.user.role !== 'admin') {
      await logoutApi();
      clearAuth();
      setUser(null);
      throw new RoleMismatchError(result.user.role);
    }
    clearToken();
    setToken(result.token);
    setStoredUser(result.user);
    setUser(result.user);
    return result.user;
  }, []);

  const logout = useCallback(() => {
    authEpochRef.current++;
    // Supabaseモードでは signOut の完了を待たずに画面上はログアウトする
    void logoutApi();
    setUser(null);
  }, []);

  const value = useMemo(
    () => ({ user, login, loginWithPasskey, logout }),
    [user, login, loginWithPasskey, logout],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
