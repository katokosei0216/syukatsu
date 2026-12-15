import { useEffect, useState, type ReactNode } from 'react';
import { BrowserRouter, Routes, Route, Navigate, Link, useNavigate, useLocation } from 'react-router-dom';
import DashboardPage from './pages/DashboardPage';
import StudentDetailPage from './pages/StudentDetailPage';
import CompaniesPage from './pages/CompaniesPage';
import LoginPage from './pages/LoginPage';
import { TeacherLoginPage, StudentLoginPage } from './pages/RoleLoginPage';
import StudentHomePage from './pages/StudentHomePage';
import ChangePasswordPage from './pages/ChangePasswordPage';
import AccountsPage from './pages/AccountsPage';
import { AuthProvider } from './auth/AuthProvider';
import { useAuth } from './auth/useAuth';

type Theme = 'light' | 'dark';

const THEME_STORAGE_KEY = 'syukatsu-theme';

// 教員専用ページの保護：ログインしてないと共通入口 /login へ、
// 生徒の role で開いたら生徒用トップへ誘導する
// （入口で教員／生徒を分けたので、行き止まりの表示より自分のトップへ戻す）
function RequireTeacher({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  if (!user) {
    return <Navigate to="/login" replace />;
  }
  if (user.role !== 'teacher') {
    return <Navigate to="/student" replace />;
  }
  return <>{children}</>;
}

// 生徒専用ページの保護：ログインしてないと共通入口 /login へ、
// 教員の role で開いたら教員ダッシュボードへ誘導する
function RequireStudent({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  if (!user) {
    return <Navigate to="/login" replace />;
  }
  if (user.role !== 'student') {
    return <Navigate to="/" replace />;
  }
  return <>{children}</>;
}

// ログイン済みなら役割を問わず開けるページの保護（パスワード変更用）
function RequireAuth({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  if (!user) {
    return <Navigate to="/login" replace />;
  }
  return <>{children}</>;
}

// ヘッダーのタイトル：ログイン中は役割で「教員側／生徒側」を出す。
// 未ログイン時は、分岐後のログイン画面でのみ「教員側／生徒側」を出し、
// 共通入口（/login）などでは中立に「就活サポートシステム」だけを出す
function HeaderTitle() {
  const { user } = useAuth();
  const { pathname } = useLocation();

  let side: string | null = null;
  if (user) {
    side = user.role === 'student' ? '生徒側' : '教員側';
  } else if (pathname === '/login/teacher') {
    side = '教員側';
  } else if (pathname === '/login/student') {
    side = '生徒側';
  }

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
      <span className="shrink-0 text-sm text-white">{user.name}</span>
      {user.role === 'teacher' && (
        <Link
          to="/accounts"
          className="shrink-0 rounded-md border border-white/60 px-3 py-1 text-sm text-white hover:bg-white/10"
        >
          アカウント管理
        </Link>
      )}
      <Link
        to="/change-password"
        className="shrink-0 rounded-md border border-white/60 px-3 py-1 text-sm text-white hover:bg-white/10"
      >
        パスワード変更
      </Link>
      <button
        type="button"
        onClick={handleLogout}
        className="shrink-0 rounded-md border border-white/60 px-3 py-1 text-sm text-white hover:bg-white/10"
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
          <header className="header flex items-center justify-between gap-4">
            <HeaderTitle />
            <div className="flex items-center gap-2">
              <UserMenu />
              <button
                type="button"
                onClick={handleThemeToggle}
                className="shrink-0 rounded-md border border-white/60 px-3 py-1 text-sm text-white hover:bg-white/10"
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
              <Route path="/login/student" element={<StudentLoginPage />} />
              <Route path="/" element={<RequireTeacher><DashboardPage /></RequireTeacher>} />
              <Route path="/student" element={<RequireStudent><StudentHomePage /></RequireStudent>} />
              <Route path="/students/:studentId" element={<RequireTeacher><StudentDetailPage /></RequireTeacher>} />
              <Route path="/companies" element={<RequireTeacher><CompaniesPage /></RequireTeacher>} />
              <Route path="/change-password" element={<RequireAuth><ChangePasswordPage /></RequireAuth>} />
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
