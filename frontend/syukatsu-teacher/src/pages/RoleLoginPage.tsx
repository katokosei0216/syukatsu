import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { isAxiosError } from 'axios';
import { useAuth } from '../auth/useAuth';
import { RoleMismatchError } from '../auth/AuthContext';
import { STUDENT_APP_URL } from '../appUrls';
import { Button, Input } from '../components/ui';
import { isPasskeySupported } from '../api/passkey';

// 教員ログイン（/login/teacher）。
// ログインAPIは生徒と共通で、生徒アカウントで入ろうとした場合は
// AuthProvider が RoleMismatchError を投げてログイン状態にしない。
// 生徒ログインは別アプリ（frontend/syukatsu-student）にある。
export function TeacherLoginPage() {
  const { user, login, loginWithPasskey } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  // 管理者パスキーボタンは通常隠す。「教員ログイン」のタイトルを
  // 3秒以内に5回タップ（スマホ可）するか、Ctrl/Cmd+Shift+A で表示する。
  const [showAdminPasskey, setShowAdminPasskey] = useState(false);
  const titleTapCountRef = useRef(0);
  const titleTapLastAtRef = useRef(0);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'a') {
        e.preventDefault();
        setShowAdminPasskey(true);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  const handleTitleTap = () => {
    if (showAdminPasskey) return;
    const now = Date.now();
    titleTapCountRef.current =
      now - titleTapLastAtRef.current > 3000 ? 1 : titleTapCountRef.current + 1;
    titleTapLastAtRef.current = now;
    if (titleTapCountRef.current >= 5) {
      titleTapCountRef.current = 0;
      setShowAdminPasskey(true);
    }
  };

  // すでに教員としてログイン済みなら、ダッシュボードへ
  if (user?.role === 'teacher' || user?.role === 'admin') {
    return <Navigate to="/" replace />;
  }

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    if (!email.trim() || !password) {
      setError('メールアドレスとパスワードを入力してください。');
      return;
    }
    setLoading(true);
    try {
      await login(email.trim(), password, 'teacher');
      navigate('/', { replace: true });
    } catch (err) {
      if (err instanceof RoleMismatchError) {
        setError('このアカウントは生徒用です。生徒ログインから入ってください。');
      } else if (isAxiosError(err) && !err.response) {
        setError('サーバーに接続できませんでした。バックエンドが起動しているか確認してください。');
      } else {
        setError('ログインできませんでした。メールアドレスとパスワードを確認してください。');
      }
    } finally {
      setLoading(false);
    }
  };

  const handlePasskey = async () => {
    setError('');
    setLoading(true);
    try {
      await loginWithPasskey(email.trim() || undefined);
      navigate('/', { replace: true });
    } catch {
      setError('パスキーでログインできませんでした。管理者のパスキーが登録されているか確認してください。');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="card mx-auto my-4 w-full sm:my-12" style={{ maxWidth: 420 }}>
      <div className="card-header">
        <h2 className="card-title select-none" onClick={handleTitleTap}>
          教員ログイン
        </h2>
      </div>
      <div className="card-body">
        <p>教員用アカウントでログインしてください。</p>
        {error && <div className="alert alert-danger">{error}</div>}
        <form onSubmit={handleSubmit}>
          <div className="form-group">
            <label className="form-label" htmlFor="login-email">メールアドレス</label>
            <Input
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
            <Input
              id="login-password"
              type="password"
              className="form-input"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="current-password"
              disabled={loading}
            />
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button type="submit" className="btn btn-primary shrink-0" disabled={loading}>
              {loading ? 'ログイン中…' : 'ログイン'}
            </Button>
            {showAdminPasskey && isPasskeySupported() && (
              <Button
                type="button"
                className="btn btn-secondary min-w-[12rem] flex-1"
                disabled={loading}
                onClick={handlePasskey}
              >
                🔑 管理者はパスキーでログイン
              </Button>
            )}
          </div>
        </form>
        {showAdminPasskey && isPasskeySupported() && (
          <p className="mt-2 text-sm">
            スマホのパスキー（顔認証・指紋）で入ります。メールアドレスは空でも大丈夫です。
          </p>
        )}
        <p className="mt-4 text-sm">
          <a href={`${STUDENT_APP_URL}/login`}>生徒ログインはこちら</a>
          {' ／ '}
          <Link to="/login">ログイン入口に戻る</Link>
        </p>
      </div>
    </div>
  );
}
