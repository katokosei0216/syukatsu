import { useEffect, useState } from 'react';
import { BrowserRouter, Routes, Route } from 'react-router-dom';
import DashboardPage from './pages/DashboardPage';
import StudentDetailPage from './pages/StudentDetailPage';
import CompaniesPage from './pages/CompaniesPage';

type Theme = 'light' | 'dark';

const THEME_STORAGE_KEY = 'syukatsu-theme';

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

  return (
    <BrowserRouter>
      <div className="app">
        <header className="header flex items-center justify-between gap-4">
          <h1>就活サポートシステム - 教員側</h1>
          <button
            type="button"
            onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
            className="shrink-0 rounded-md border border-white/60 px-3 py-1 text-sm text-white hover:bg-white/10"
            aria-label={theme === 'dark' ? 'ライトモードにする' : 'ダークモードにする'}
          >
            {theme === 'dark' ? 'ライトモード' : 'ダークモード'}
          </button>
        </header>

        <main className="main-content">
          <Routes>
            <Route path="/" element={<DashboardPage />} />
            <Route path="/students/:studentId" element={<StudentDetailPage />} />
            <Route path="/companies" element={<CompaniesPage />} />
          </Routes>
        </main>

        <footer className="footer">
          <p>© 2024 就活サポートシステム</p>
        </footer>
      </div>
    </BrowserRouter>
  );
}

export default App;
