import { useState, type FormEvent } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { isAxiosError } from 'axios';
import { useAuth } from '../auth/useAuth';
import { RoleMismatchError } from '../auth/AuthContext';
import type { UserRole } from '../types';

// 教員ログイン（/login/teacher）と生徒ログイン（/login/student）の共通フォーム。
// ログインAPIは共通で、入口とアカウントの role が合わない場合は
// AuthProvider が RoleMismatchError を投げてログイン状態にしない。
function RoleLoginPage({ role }: { role: UserRole }) {
  const { user, login } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const isTeacher = role === 'teacher';
  const title = isTeacher ? '教員ログイン' : '生徒ログイン';
  const otherPath = isTeacher ? '/login/student' : '/login/teacher';
  const otherLabel = isTeacher ? '生徒ログイン' : '教員ログイン';

  // すでにログイン済みなら、それぞれのトップへ
  if (user) {
    return <Navigate to={user.role === 'teacher' ? '/' : '/student'} replace />;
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
      const loggedInUser = await login(email.trim(), password, role);
      navigate(loggedInUser.role === 'teacher' ? '/' : '/student', { replace: true });
    } catch (err) {
      if (err instanceof RoleMismatchError) {
        setError(
          err.actualRole === 'student'
            ? 'このアカウントは生徒用です。生徒ログインから入ってください。'
            : 'このアカウントは教員用です。教員ログインから入ってください。',
        );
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
        <h2 className="card-title">{title}</h2>
      </div>
      <div className="card-body">
        <p>{isTeacher ? '教員用アカウントでログインしてください。' : '生徒用アカウントでログインしてください。'}</p>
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
          <Link to={otherPath}>{otherLabel}はこちら</Link>
          {' ／ '}
          <Link to="/login">ログイン入口に戻る</Link>
        </p>
      </div>
    </div>
  );
}

export function TeacherLoginPage() {
  return <RoleLoginPage role="teacher" />;
}

export function StudentLoginPage() {
  return <RoleLoginPage role="student" />;
}
