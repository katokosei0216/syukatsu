import { useEffect, useState, type ReactNode } from 'react';
import { BrowserRouter, Routes, Route, Navigate, Link, useNavigate, useLocation } from 'react-router-dom';
import DashboardPage from './pages/DashboardPage';
import StudentDetailPage from './pages/StudentDetailPage';
import CompaniesPage from './pages/CompaniesPage';
import LoginPage from './pages/LoginPage';
import { TeacherLoginPage } from './pages/RoleLoginPage';
import ChangePasswordPage from './pages/ChangePasswordPage';
import AccountsPage from './pages/AccountsPage';
import { AuthProvider } from './auth/AuthProvider';
import { useAuth } from './auth/useAuth';
import { STUDENT_APP_URL } from './appUrls';

type Theme = 'light' | 'dark';

const THEME_STORAGE_KEY = 'syukatsu-theme';

// 生徒アプリへ送る（生徒のログイン状態が残っていた場合用）
function RedirectToStudentApp() {
  useEffect(() => {
    window.location.href = `${STUDENT_APP_URL}/login`;
  }, []);
  return null;
}

// 教員専用ページの保護：ログインしてないと共通入口 /login へ、
// 生徒の role で開いたら生徒アプリへ誘導する
function RequireTeacher({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  if (!user) {
    return <Navigate to="/login" replace />;
  }
  if (user.role !== 'teacher') {
    return <RedirectToStudentApp />;
  }
  return <>{children}</>;
}

// ヘッダーのタイトル：教員ログイン中と教員ログイン画面では「教員側」を出す。
// 共通入口（/login）などログイン前は中立に「就活サポートシステム」だけを出す
function HeaderTitle() {
  const { user } = useAuth();
  const { pathname } = useLocation();

  const side = user?.role === 'teacher' || pathname === '/login/teacher'
    ? '教員側'
    : null;

  return <h1>就活サポートシステム{side ? ` - ${side}` : ''}</h1>;
}

// ヘッダーのユーザー表示とログアウトボタン（ログイン中だけ出す）
function UserMenu() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  if (!user) return null;
  const handleLogout = () => {
    logout();
    navigate('/login', { replace: true });
  };
  return (
    <>
      <span className="min-w-0 max-w-24 truncate text-xs text-white sm:max-w-none sm:text-sm">{user.name}</span>
      {user.role === 'teacher' && (
        <Link
          to="/accounts"
          className="whitespace-nowrap rounded-md border border-white/60 px-2 py-2 text-xs sm:px-3 sm:py-1 sm:text-sm text-white hover:bg-white/10"
        >
          アカウント管理
        </Link>
      )}
      <Link
        to="/change-password"
        className="whitespace-nowrap rounded-md border border-white/60 px-2 py-2 text-xs sm:px-3 sm:py-1 sm:text-sm text-white hover:bg-white/10"
      >
        パスワード変更
      </Link>
      <button
        type="button"
        onClick={handleLogout}
        className="whitespace-nowrap rounded-md border border-white/60 px-2 py-2 text-xs sm:px-3 sm:py-1 sm:text-sm text-white hover:bg-white/10"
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
          <header className="header flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
            <HeaderTitle />
            <div className="flex min-w-0 flex-wrap items-center justify-end gap-1.5 sm:gap-2">
              <UserMenu />
              <button
                type="button"
                onClick={handleThemeToggle}
                className="whitespace-nowrap rounded-md border border-white/60 px-2 py-2 text-xs sm:px-3 sm:py-1 sm:text-sm text-white hover:bg-white/10"
                aria-label={theme === 'dark' ? 'ライトモードにする' : 'ダークモードにする'}
              >
                {theme === 'dark' ? 'ライトモード' : 'ダークモード'}
              </button>
            </div>
          </header>

          <main className="main-content">
            <Routes>
              <Route path="/login" element={<LoginPage />} />
              <Route path="/login/teacher" element={<TeacherLoginPage />} />
              <Route path="/" element={<RequireTeacher><DashboardPage /></RequireTeacher>} />
              <Route path="/students/:studentId" element={<RequireTeacher><StudentDetailPage /></RequireTeacher>} />
              <Route path="/companies" element={<RequireTeacher><CompaniesPage /></RequireTeacher>} />
              <Route path="/change-password" element={<RequireTeacher><ChangePasswordPage /></RequireTeacher>} />
              <Route path="/accounts" element={<RequireTeacher><AccountsPage /></RequireTeacher>} />
              <Route path="*" element={<Navigate to="/" replace />} />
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
