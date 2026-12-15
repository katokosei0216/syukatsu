import { Link, Navigate } from 'react-router-dom';
import { useAuth } from '../auth/useAuth';

// 共通ログイン入口（/login）。
// 「教員ですか？生徒ですか？」と聞いて、教員ログイン（/login/teacher）と
// 生徒ログイン（/login/student）に分かれる。
function LoginPage() {
  const { user } = useAuth();

  // すでにログイン済みなら、それぞれのトップへ
  if (user) {
    return <Navigate to={user.role === 'teacher' ? '/' : '/student'} replace />;
  }

  return (
    <div className="card" style={{ maxWidth: 560, margin: '48px auto' }}>
      <div className="card-header">
        <h2 className="card-title">ログイン</h2>
      </div>
      <div className="card-body">
        <p>教員ですか？生徒ですか？</p>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <Link
            to="/login/teacher"
            className="btn btn-primary"
            style={{ padding: '1rem', fontSize: '1rem' }}
          >
            教員ログイン
          </Link>
          <Link
            to="/login/student"
            className="btn btn-secondary"
            style={{ padding: '1rem', fontSize: '1rem' }}
          >
            生徒ログイン
          </Link>
        </div>
        <p className="mt-4 text-sm">
          教員の方は教員ログイン、生徒の方は生徒ログインから入ってください。
        </p>
      </div>
    </div>
  );
}

export default LoginPage;
