import { useEffect, useState, type ReactNode } from 'react';
import { BrowserRouter, Routes, Route, Navigate, Link } from 'react-router-dom';
import StudentLoginPage from './pages/StudentLoginPage';
import StudentHomePage from './pages/StudentHomePage';
import ChangePasswordPage from './pages/ChangePasswordPage';
import { AuthProvider } from './auth/AuthProvider';
import { useAuth } from './auth/useAuth';
import StudentCompaniesPage from './pages/StudentCompaniesPage';
import StudentMemosPage from './pages/StudentMemosPage';
import { TEACHER_APP_URL } from './appUrls';

type Theme = 'light' | 'dark';

const THEME_STORAGE_KEY = 'syukatsu-theme';

// 生徒専用ページの保護：ログインしてない・生徒でない場合は生徒ログインへ
function RequireStudent({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth();
  // Supabaseモードのセッション復元中は、ログイン画面へ飛ばさず待つ
  if (loading) {
    return <p style={{ textAlign: 'center', marginTop: 48 }}>読み込み中…</p>;
  }
  if (!user || user.role !== 'student') {
    return <Navigate to="/login" replace />;
  }
  return <>{children}</>;
}

// ヘッダーのユーザー表示とログアウトボタン（ログイン中だけ出す）
function UserMenu() {
  const { user, logout } = useAuth();
  if (!user) return null;
  const handleLogout = () => {
    logout();
    // ログアウト後は生徒ログインではなく最初のログイン入口へ戻る
    window.location.href = `${TEACHER_APP_URL}/login`;
  };
  return (
    <>
      <span className="hidden min-w-0 max-w-[8rem] truncate text-white sm:inline sm:text-sm">{user.name}</span>
      <Link
        to="/change-password"
        className="shrink-0 whitespace-nowrap rounded-md border border-white/60 px-1.5 py-2 text-[11px] sm:px-3 sm:py-1 sm:text-sm text-white hover:bg-white/10"
      >
        <span className="sm:hidden">パスワード</span><span className="hidden sm:inline">パスワード変更</span>
      </Link>
      <button
        type="button"
        onClick={handleLogout}
        className="shrink-0 whitespace-nowrap rounded-md border border-white/60 px-1.5 py-2 text-[11px] sm:px-3 sm:py-1 sm:text-sm text-white hover:bg-white/10"
      >
        ログアウト
      </button>
    </>
  );
}

// 初期テーマ：localStorage の保存があればそれを使い、なければ OS の設定を見る
function getInitialTheme(): Theme {
  try {
    const saved = localStorage.getItem(THEME_STORAGE_KEY);
    if (saved === 'light' || saved === 'dark') {
      return saved;
    }
  } catch {
    // localStorage が読めなくても落ちない
  }
  if (typeof window !== 'undefined' && window.matchMedia('(prefers-color-scheme: dark)').matches) {
    return 'dark';
  }
  return 'light';
}

function App() {
  const [theme, setTheme] = useState<Theme>(getInitialTheme);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    try {
      localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // localStorage に書けなくても落ちない
    }
  }, [theme]);

  // テーマ切り替え：真ん中から円が広がって変わる演出（View Transitions API）
  // 対応していないブラウザでは普通に切り替える
  const handleThemeToggle = () => {
    const next: Theme = theme === 'dark' ? 'light' : 'dark';
    const applyTheme = () => setTheme(next);

    const doc = document as Document & {
      startViewTransition?: (update: () => void) => { ready: Promise<void> };
    };
    if (typeof doc.startViewTransition === 'function') {
      const x = window.innerWidth / 2;
      const y = window.innerHeight / 2;
      const endRadius = Math.hypot(x, y);
      const transition = doc.startViewTransition(applyTheme);
      transition.ready.then(() => {
        document.documentElement.animate(
          {
            clipPath: [
              `circle(0px at ${x}px ${y}px)`,
              `circle(${endRadius}px at ${x}px ${y}px)`,
            ],
          },
          {
            duration: 500,
            easing: 'ease-out',
            pseudoElement: '::view-transition-new(root)',
          }
        );
      });
    } else {
      applyTheme();
    }
  };

  return (
    <AuthProvider>
      <BrowserRouter>
        <div className="app">
          <header className="header flex flex-nowrap items-center gap-2 sm:gap-3">
            <h1 className="min-w-0 truncate whitespace-nowrap"><span className="sm:hidden">就活サポート・生徒</span><span className="hidden sm:inline">就活サポートシステム - 生徒側</span></h1>
            <div className="header-nav flex min-w-0 flex-1 flex-nowrap items-center gap-1.5 overflow-x-auto [justify-content:safe_flex-end] sm:gap-2">
              <UserMenu />
              <button
                type="button"
                onClick={handleThemeToggle}
                className="shrink-0 whitespace-nowrap rounded-md border border-white/60 px-1.5 py-2 text-[11px] sm:px-3 sm:py-1 sm:text-sm text-white hover:bg-white/10"
                aria-label={theme === 'dark' ? 'ライトモードにする' : 'ダークモードにする'}
              >
                <span className="sm:hidden">{theme === 'dark' ? 'ライト' : 'ダーク'}</span><span className="hidden sm:inline">{theme === 'dark' ? 'ライトモード' : 'ダークモード'}</span>
              </button>
            </div>
          </header>

          <main className="main-content">
            <Routes>
              {/* 学生ログイン */}
              <Route
                path="/login"
                element={<StudentLoginPage />}
              />

              {/* 学生ホーム */}
              <Route
                path="/"
                element={
                  <RequireStudent>
                    <StudentHomePage />
                  </RequireStudent>
                }
              />

              {/* 志望企業管理 */}
              <Route
                path="/companies"
                element={
                  <RequireStudent>
                    <StudentCompaniesPage />
                  </RequireStudent>
                }
              />

              {/* 選考メモ管理 */}
              <Route
                path="/memos"
                element={
                  <RequireStudent>
                    <StudentMemosPage />
                  </RequireStudent>
                }
              />

              {/* パスワード変更 */}
              <Route
                path="/change-password"
                element={
                  <RequireStudent>
                    <ChangePasswordPage />
                  </RequireStudent>
                }
              />

              {/* 存在しないURLへのアクセス */}
              <Route
                path="*"
                element={<Navigate to="/" replace />}
              />
            </Routes>
          </main>

          <footer className="footer">
            <p>© 2026 就活サポートシステム</p>
          </footer>
        </div>
      </BrowserRouter>
    </AuthProvider>
  );
}

export default App;
