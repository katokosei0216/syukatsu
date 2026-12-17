import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import type { AuthUser, UserRole } from '../types';
import { login as loginApi, logout as logoutApi } from '../api/auth';
import { clearAuth, getStoredUser, setStoredUser, setToken } from './tokenStorage';
import { AuthContext, RoleMismatchError } from './AuthContext';
import {
  fetchOwnProfile,
  getSupabaseClient,
  isSupabaseMode,
  signOutLocal,
  toAuthUser,
} from '../lib/supabase';

// ログイン状態をアプリ全体で共有するための仕組み
// App.tsx で <AuthProvider> で囲み、各ページでは useAuth()（useAuth.ts）で
// user / loading / login / logout を使う。
//
// Expressモード: localStorage に保存したトークン＋ユーザー情報で復元する。
// Supabaseモード: supabase-js が保持するセッションから復元し、
// profiles を読んで role / name / student_id を知る。
export function AuthProvider({ children }: { children: ReactNode }) {
  // Expressモードは localStorage から同期的に復元する。
  // Supabaseモードは非同期復元のため、最初は null + loading。
  const [user, setUser] = useState<AuthUser | null>(() =>
    isSupabaseMode ? null : getStoredUser(),
  );
  const [loading, setLoading] = useState<boolean>(isSupabaseMode);

  // Supabaseモードのセッション復元（再読み込みしてもログイン状態を保つ）
  useEffect(() => {
    if (!isSupabaseMode) {
      return;
    }
    const client = getSupabaseClient();
    let cancelled = false;

    const restoreSession = async () => {
      try {
        const { data } = await client.auth.getSession();
        const sessionUser = data.session?.user;
        if (!sessionUser) {
          if (!cancelled) {
            setUser(null);
          }
          return;
        }
        const profile = await fetchOwnProfile(sessionUser.id);
        // 生徒アプリなので、profiles が無い・教員アカウントの
        // セッションはここでは使わず破棄する。
        if (!profile || profile.role !== 'student') {
          await signOutLocal();
          if (!cancelled) {
            setUser(null);
          }
          return;
        }
        if (!cancelled) {
          setUser(
            toAuthUser(sessionUser.id, sessionUser.email ?? '', profile),
          );
        }
      } catch (error) {
        // 一時的な通信失敗ではセッションを破棄せず、未ログインとして
        // ログイン画面から入り直してもらう。
        console.error('Supabase session restore failed:', error);
        if (!cancelled) {
          setUser(null);
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    };

    void restoreSession();

    // ログアウト・セッション失効を画面へ反映する。
    // ログイン成功時の user 設定は login() 側で行う。
    const { data: subscription } = client.auth.onAuthStateChange((event) => {
      if (event === 'SIGNED_OUT' && !cancelled) {
        setUser(null);
        setLoading(false);
      }
    });

    return () => {
      cancelled = true;
      subscription.subscription.unsubscribe();
    };
  }, []);

  const login = useCallback(
    async (email: string, password: string, expectedRole: Exclude<UserRole, 'admin'>) => {
      const result = await loginApi(email, password, expectedRole);
      // 教員ログインに生徒アカウント、生徒ログインに教員アカウントで
      // 入ろうとした場合は弾く。保存済みのものも消し、Supabaseモード
      // では作られたセッションも破棄してログイン状態にしない。
      if (result.user.role !== expectedRole) {
        clearAuth();
        if (isSupabaseMode) {
          await signOutLocal();
        }
        setUser(null);
        throw new RoleMismatchError(result.user.role);
      }
      if (isSupabaseMode) {
        // セッションは supabase-js が保持する。Expressモード時代の
        // 保存が残っていたら消しておく（トークンは二重に持たない）。
        clearAuth();
      } else {
        setToken(result.token);
        setStoredUser(result.user);
      }
      setUser(result.user);
      return result.user;
    },
    [],
  );

  const logout = useCallback(() => {
    logoutApi();
    setUser(null);
  }, []);

  const value = useMemo(
    () => ({ user, loading, login, logout }),
    [user, loading, login, logout],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
