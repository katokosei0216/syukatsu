import { useEffect } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { useAuth } from '../auth/useAuth';
import { STUDENT_APP_URL } from '../appUrls';

// 共通ログイン入口（/login）。
// 「教員ですか？生徒ですか？」と聞いて、教員ログイン（/login/teacher）と
// 生徒アプリの生徒ログインに分かれる。
function LoginPage() {
  const { user } = useAuth();

  // 生徒としてログイン済みの保存が残っていたら生徒アプリへ送る
  useEffect(() => {
    if (user?.role === 'student') {
      window.location.href = `${STUDENT_APP_URL}/login`;
    }
  }, [user]);

  // すでに教員としてログイン済みなら、ダッシュボードへ
  if (user?.role === 'teacher') {
    return <Navigate to="/" replace />;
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
          <a
            href={`${STUDENT_APP_URL}/login`}
            className="btn btn-secondary"
            style={{ padding: '1rem', fontSize: '1rem' }}
          >
            生徒ログイン
          </a>
        </div>
        <p className="mt-4 text-sm">
          教員の方は教員ログイン、生徒の方は生徒ログインから入ってください。
        </p>
      </div>
    </div>
  );
}

export default LoginPage;
