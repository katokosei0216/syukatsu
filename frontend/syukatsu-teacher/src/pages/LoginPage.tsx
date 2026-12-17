import { useEffect, useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { isAxiosError } from 'axios';
import QRCode from 'qrcode';
import { useAuth } from '../auth/useAuth';
import { STUDENT_APP_URL } from '../appUrls';
import {
  DEMO_TEACHER_EMAIL,
  DEMO_TEACHER_PASSWORD,
  isDemoTeacherLoginEnabled,
} from '../demoLogin';
import { Button } from '../components/ui';

// 共通ログイン入口（/login）。
// 「教員ですか？生徒ですか？」と聞いて、教員ログイン（/login/teacher）と
// 生徒アプリの生徒ログインに分かれる。
// 発表用に、この入口自身のURLのQRコード（スマホで読み取って入れる）と、
// 環境変数が設定されている場合だけデモ教員・デモ生徒ワンタップログインを表示する。
// デモ生徒は生徒アプリの /login?demo=1 へ送り、生徒アプリ側で
// デモ生徒アカウント（生徒アプリの環境変数）で自動ログインする。
function LoginPage() {
  const { user, login } = useAuth();
  const navigate = useNavigate();
  const [qrDataUrl, setQrDataUrl] = useState('');
  const [demoError, setDemoError] = useState('');
  const [demoLoading, setDemoLoading] = useState(false);

  const entryUrl = `${window.location.origin}/login`;

  // QRコードは外部APIにURLを送らず、ブラウザ内でローカル生成する
  useEffect(() => {
    let cancelled = false;
    QRCode.toDataURL(entryUrl, { width: 192, margin: 1 })
      .then((url) => {
        if (!cancelled) setQrDataUrl(url);
      })
      .catch(() => {
        // 生成に失敗したらQRコードは表示しない（入口自体は使える）
      });
    return () => {
      cancelled = true;
    };
  }, [entryUrl]);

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

  // デモ教員アカウントでワンタップログインする（通常のログイン処理を使う）
  const handleDemoLogin = async () => {
    setDemoError('');
    setDemoLoading(true);
    try {
      await login(DEMO_TEACHER_EMAIL, DEMO_TEACHER_PASSWORD, 'teacher');
      navigate('/', { replace: true });
    } catch (err) {
      if (isAxiosError(err) && !err.response) {
        setDemoError('サーバーに接続できませんでした。バックエンドが起動しているか確認してください。');
      } else {
        setDemoError('デモログインできませんでした。デモアカウントの設定を確認してください。');
      }
    } finally {
      setDemoLoading(false);
    }
  };

  return (
    <div className="card mx-auto my-4 w-full sm:my-12" style={{ maxWidth: 560 }}>
      <div className="card-header">
        <h2 className="card-title">ログイン</h2>
      </div>
      <div className="card-body">
        <p>教員ですか？生徒ですか？</p>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <Link
            to="/login/teacher"
            className="btn btn-primary btn-lg"
          >
            教員ログイン
          </Link>
          <a
            href={`${STUDENT_APP_URL}/login`}
            className="btn btn-secondary btn-lg"
          >
            生徒ログイン
          </a>
        </div>
        <p className="mt-4 text-sm">
          教員の方は教員ログイン、生徒の方は生徒ログインから入ってください。
        </p>

        {isDemoTeacherLoginEnabled && (
          <div className="mt-6">
            {demoError && <div className="alert alert-danger">{demoError}</div>}
            <div className="grid gap-3 sm:grid-cols-2">
              <Button
                type="button"
                className="btn btn-secondary btn-lg w-full"
                onClick={handleDemoLogin}
                disabled={demoLoading}
              >
                {demoLoading ? 'ログイン中…' : 'デモ教員で入る'}
              </Button>
              <a
                href={`${STUDENT_APP_URL}/login?demo=1`}
                className="btn btn-secondary btn-lg w-full"
                aria-disabled={demoLoading}
              >
                デモ生徒で入る
              </a>
            </div>
            <p className="mt-2 text-sm text-muted">
              発表用デモアカウントでそのまま入れます。
            </p>
          </div>
        )}

        {qrDataUrl && (
          <div className="mt-6 text-center">
            <img
              src={qrDataUrl}
              alt={`このログイン入口（${entryUrl}）のQRコード`}
              width={192}
              height={192}
              style={{ margin: '0 auto', backgroundColor: '#ffffff', padding: 8, borderRadius: 8 }}
            />
            <p className="mt-2 text-sm text-muted">
              スマホで読み取るとこの入口を開けます。
            </p>
            <p className="text-sm text-muted" style={{ wordBreak: 'break-all' }}>
              {entryUrl}
            </p>
          </div>
        )}
      </div>
    </div>
  );
}

export default LoginPage;
