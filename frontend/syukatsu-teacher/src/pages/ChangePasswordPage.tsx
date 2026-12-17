import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { isAxiosError } from 'axios';
import { changePassword } from '../api/auth';
import { Button, Input } from '../components/ui';

// パスワード変更ページ（/change-password）。ログイン中の教員が使う。
// 成功してもログイン状態は維持される（トークンはそのまま使える）。
function ChangePasswordPage() {
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    if (!currentPassword || !newPassword || !confirmPassword) {
      setError('すべての欄を入力してください。');
      return;
    }
    if (newPassword.length < 8) {
      setError('新しいパスワードは8文字以上にしてください。');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('新しいパスワードと確認用パスワードが一致しません。');
      return;
    }
    if (newPassword === currentPassword) {
      setError('新しいパスワードは現在のパスワードと違うものにしてください。');
      return;
    }
    setLoading(true);
    try {
      const result = await changePassword(currentPassword, newPassword);
      setSuccess(result.message || 'パスワードを変更しました');
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
    } catch (err) {
      if (isAxiosError(err) && !err.response) {
        setError('サーバーに接続できませんでした。バックエンドが起動しているか確認してください。');
      } else if (isAxiosError(err) && err.response?.data?.error) {
        // サーバーのメッセージをそのまま出す（例：現在のパスワードが違います）
        setError(err.response.data.error);
      } else if (!isAxiosError(err) && err instanceof Error && err.message) {
        // Supabaseモードでは Error のメッセージに理由が入っている
        setError(err.message);
      } else {
        setError('パスワードを変更できませんでした。もう一度お試しください。');
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="card mx-auto my-4 w-full sm:my-12" style={{ maxWidth: 420 }}>
      <div className="card-header">
        <h2 className="card-title">パスワード変更</h2>
      </div>
      <div className="card-body">
        <p>現在のパスワードと、新しいパスワード（8文字以上）を入力してください。</p>
        {error && <div className="alert alert-danger">{error}</div>}
        {success && <div className="alert alert-success">{success}</div>}
        <form onSubmit={handleSubmit}>
          <div className="form-group">
            <label className="form-label" htmlFor="change-current-password">現在のパスワード</label>
            <Input
              id="change-current-password"
              type="password"
              className="form-input"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              autoComplete="current-password"
              disabled={loading}
            />
          </div>
          <div className="form-group">
            <label className="form-label" htmlFor="change-new-password">新しいパスワード</label>
            <Input
              id="change-new-password"
              type="password"
              className="form-input"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              autoComplete="new-password"
              disabled={loading}
            />
          </div>
          <div className="form-group">
            <label className="form-label" htmlFor="change-confirm-password">新しいパスワード（確認）</label>
            <Input
              id="change-confirm-password"
              type="password"
              className="form-input"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              autoComplete="new-password"
              disabled={loading}
            />
          </div>
          <Button type="submit" className="btn btn-primary" disabled={loading}>
            {loading ? '変更中…' : 'パスワードを変更する'}
          </Button>
        </form>
        <p style={{ marginTop: 16 }}>
          <Link to="/">
            ダッシュボードへ戻る
          </Link>
        </p>
      </div>
    </div>
  );
}

export default ChangePasswordPage;
