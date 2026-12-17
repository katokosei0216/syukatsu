import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { isAxiosError } from 'axios';
import { useAuth } from '../auth/useAuth';
import { ProfileNotFoundError, RoleMismatchError } from '../auth/AuthContext';
import { TEACHER_APP_URL } from '../appUrls';
import { isSupabaseMode } from '../lib/supabase';
import {
  DEMO_STUDENT_EMAIL,
  DEMO_STUDENT_PASSWORD,
  isDemoStudentLoginEnabled,
} from '../demoLogin';

// 生徒ログイン（/login）。
// ログインは教員と共通（Express API / Supabase Auth）で、
// 教員アカウントで入ろうとした場合は AuthProvider が
// RoleMismatchError を投げてログイン状態にしない。
function StudentLoginPage() {
  const { user, loading: authLoading, login } = useAuth();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const demoAttemptedRef = useRef(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState(() =>
    searchParams.get('demo') === '1' && !isDemoStudentLoginEnabled
      ? 'デモ生徒ログインは設定されていません。'
      : '',
  );
  const [loading, setLoading] = useState(false);

  const doLogin = async (loginEmail: string, loginPassword: string) => {
    setError('');
    setLoading(true);
    try {
      await login(loginEmail, loginPassword, 'student');
      navigate('/', { replace: true });
    } catch (err) {
      if (err instanceof RoleMismatchError) {
        setError('このアカウントは教員用です。教員ログインから入ってください。');
      } else if (err instanceof ProfileNotFoundError) {
        setError('このアカウントは生徒データと紐づいていません。管理者に確認してください。');
      } else if (isAxiosError(err) && !err.response) {
        setError('サーバーに接続できませんでした。バックエンドが起動しているか確認してください。');
      } else if (
        isSupabaseMode
        && err instanceof Error
        && err.name === 'AuthRetryableFetchError'
      ) {
        setError('サーバーに接続できませんでした。時間をおいて再度お試しください。');
      } else {
        setError('ログインできませんでした。メールアドレスとパスワードを確認してください。');
      }
    } finally {
      setLoading(false);
    }
  };


  // 最初のログイン入口の「デモ生徒で入る」から来た場合（?demo=1）は、
  // デモ生徒アカウントで自動ログインする。ボタン自体は入口にだけ置く。
  useEffect(() => {
    if (authLoading || demoAttemptedRef.current) return;
    if (searchParams.get('demo') !== '1') return;
    demoAttemptedRef.current = true;
    setSearchParams({}, { replace: true });
    if (user?.role === 'student') return;
    if (!isDemoStudentLoginEnabled) return;
    void Promise.resolve().then(() => doLogin(DEMO_STUDENT_EMAIL, DEMO_STUDENT_PASSWORD));
    // doLogin は毎回作り直されるため、依存に入れると再実行される。
    // demoAttemptedRef で1回だけにしている。
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authLoading, searchParams, setSearchParams, user]);

  // Supabaseモードのセッション復元中はフォームを出さず待つ
  // （復元できたら下の判定で生徒用トップへ進む）
  if (authLoading) {
    return (
      <div className="card mx-auto my-4 w-full sm:my-12" style={{ maxWidth: 420 }}>
        <div className="card-header">
          <h2 className="card-title">生徒ログイン</h2>
        </div>
        <div className="card-body">
          <p>読み込み中…</p>
        </div>
      </div>
    );
  }

  // すでに生徒としてログイン済みなら、生徒用トップへ
  if (user?.role === 'student') {
    return <Navigate to="/" replace />;
  }

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!email.trim() || !password) {
      setError('メールアドレスとパスワードを入力してください。');
      return;
    }
    await doLogin(email.trim(), password);
  };

  return (
    <div className="card mx-auto my-4 w-full sm:my-12" style={{ maxWidth: 420 }}>
      <div className="card-header">
        <h2 className="card-title">生徒ログイン</h2>
      </div>
      <div className="card-body">
        <p>生徒用アカウントでログインしてください。</p>
        {error && <div className="alert alert-danger">{error}</div>}
        <form onSubmit={handleSubmit}>
          <div className="form-group">
            <label className="form-label" htmlFor="login-email">メールアドレス</label>
            <input
              id="login-email"
              type="email"
              className="form-input"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              autoComplete="email"
              disabled={loading}
            />
          </div>
          <div className="form-group">
            <label className="form-label" htmlFor="login-password">パスワード</label>
            <input
              id="login-password"
              type="password"
              className="form-input"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="current-password"
              disabled={loading}
            />
          </div>
          <button type="submit" className="btn btn-primary" disabled={loading}>
            {loading ? 'ログイン中…' : 'ログイン'}
          </button>
        </form>
        <p className="mt-4 text-sm">
          <a href={`${TEACHER_APP_URL}/login/teacher`}>教員ログインはこちら</a>
          {' ／ '}
          <a href={`${TEACHER_APP_URL}/login`}>ログイン入口に戻る</a>
        </p>
      </div>
    </div>
  );
}

export default StudentLoginPage;
