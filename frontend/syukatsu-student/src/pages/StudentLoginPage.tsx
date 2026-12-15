import { useState, type FormEvent } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { isAxiosError } from 'axios';
import { useAuth } from '../auth/useAuth';
import { RoleMismatchError } from '../auth/AuthContext';
import { TEACHER_APP_URL } from '../appUrls';

// 生徒ログイン（/login）。
// ログインAPIは教員と共通で、教員アカウントで入ろうとした場合は
// AuthProvider が RoleMismatchError を投げてログイン状態にしない。
function StudentLoginPage() {
  const { user, login } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  // すでに生徒としてログイン済みなら、生徒用トップへ
  if (user?.role === 'student') {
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
      await login(email.trim(), password, 'student');
      navigate('/', { replace: true });
    } catch (err) {
      if (err instanceof RoleMismatchError) {
        setError('このアカウントは教員用です。教員ログインから入ってください。');
      } else if (isAxiosError(err) && !err.response) {
        setError('サーバーに接続できませんでした。バックエンドが起動しているか確認してください。');
      } else {
        setError('ログインできませんでした。メールアドレスとパスワードを確認してください。');
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="card" style={{ maxWidth: 420, margin: '48px auto' }}>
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
