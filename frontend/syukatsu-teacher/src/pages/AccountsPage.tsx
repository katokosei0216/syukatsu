import { Fragment, useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { isAxiosError } from 'axios';
import type { Account, Student, UserRole } from '../types';
import {
  createAccount,
  deleteAccount,
  getAccounts,
  resetAccountPassword,
} from '../api/accountsApi';
import { getStudents } from '../api/studentsApi';
import { useAuth } from '../auth/useAuth';
import { isSupabaseMode } from '../lib/supabase';
import { Button, ConfirmModal, Input, Select } from '../components/ui';
import { isPasskeySupported, registerAdminPasskey } from '../api/passkey';

// アカウント管理ページ（/accounts）。教員専用。
// アカウントの一覧・作成・パスワード再設定・削除を行う。
// 学生データ（students以下）はここでは消えない。

// サーバーのエラーメッセージを取り出す（なければ既定の文言）
function errorMessage(err: unknown, fallback: string): string {
  if (isAxiosError(err) && !err.response) {
    return 'サーバーに接続できませんでした。バックエンドが起動しているか確認してください。';
  }
  if (isAxiosError(err) && err.response?.data?.error) {
    return err.response.data.error;
  }
  return fallback;
}

function AccountsPage() {
  const { user } = useAuth();
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [students, setStudents] = useState<Student[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  // 作成フォーム
  const [formName, setFormName] = useState('');
  const [formEmail, setFormEmail] = useState('');
  const [formPassword, setFormPassword] = useState('');
  const [formRole, setFormRole] = useState<Exclude<UserRole, 'admin'>>('student');
  const [formStudentId, setFormStudentId] = useState('');
  const [creating, setCreating] = useState(false);

  // パスワード再設定（開いているアカウントのIDと入力値）
  const [resetTargetId, setResetTargetId] = useState<number | null>(null);
  const [resetPassword, setResetPassword] = useState('');
  const [resetting, setResetting] = useState(false);

  const [deletingId, setDeletingId] = useState<number | null>(null);
  // アカウント削除の確認モーダル（対象アカウント）
  const [deleteTarget, setDeleteTarget] = useState<Account | null>(null);

  const fetchData = useCallback(async () => {
    // Supabaseモード（公開デモ）ではアカウント管理は使えないので取得しない
    if (isSupabaseMode) {
      setLoading(false);
      return;
    }
    try {
      setLoading(true);
      const [accountList, studentList] = await Promise.all([getAccounts(), getStudents()]);
      setAccounts(accountList);
      setStudents(studentList);
    } catch (err) {
      setError(errorMessage(err, 'アカウント一覧の取得に失敗しました。'));
    } finally {
      setLoading(false);
    }
  }, []);

  // データ取得は useEffect が本来の用途（画面表示時に外部からデータを取得する）
  // のため、set-state-in-effect の警告をここだけ無効化する
  useEffect(() => {
    // eslint-disable-next-line react/set-state-in-effect
    fetchData();
  }, [fetchData]);

  // すでにアカウントが紐づいている学生のID（作成フォームで選べないようにする）
  const linkedStudentIds = new Set(
    accounts.map((account) => account.student_id).filter((id) => id !== null),
  );

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    if (!formName.trim() || !formEmail.trim() || !formPassword) {
      setError('名前・メールアドレス・初期パスワードを入力してください。');
      return;
    }
    if (formPassword.length < 8) {
      setError('初期パスワードは8文字以上にしてください。');
      return;
    }
    setCreating(true);
    try {
      const created = await createAccount({
        name: formName.trim(),
        email: formEmail.trim(),
        password: formPassword,
        role: formRole,
        student_id: formRole === 'student' && formStudentId ? Number(formStudentId) : null,
      });
      setSuccess(`アカウント「${created.name}（${created.email}）」を作成しました。`);
      setFormName('');
      setFormEmail('');
      setFormPassword('');
      setFormStudentId('');
      await fetchData();
    } catch (err) {
      setError(errorMessage(err, 'アカウントを作成できませんでした。もう一度お試しください。'));
    } finally {
      setCreating(false);
    }
  };

  const handleResetPassword = async (account: Account) => {
    setError('');
    setSuccess('');
    if (resetPassword.length < 8) {
      setError('新しいパスワードは8文字以上にしてください。');
      return;
    }
    setResetting(true);
    try {
      const result = await resetAccountPassword(account.id, resetPassword);
      setSuccess(`「${account.name}（${account.email}）」の${result.message || 'パスワードを再設定しました'}`);
      setResetTargetId(null);
      setResetPassword('');
    } catch (err) {
      setError(errorMessage(err, 'パスワードを再設定できませんでした。もう一度お試しください。'));
    } finally {
      setResetting(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    const account = deleteTarget;
    setError('');
    setSuccess('');
    setDeletingId(account.id);
    try {
      const result = await deleteAccount(account.id);
      setSuccess(`「${account.name}（${account.email}）」の${result.message || 'アカウントを削除しました'}`);
      if (resetTargetId === account.id) {
        setResetTargetId(null);
        setResetPassword('');
      }
      await fetchData();
    } catch (err) {
      setError(errorMessage(err, 'アカウントを削除できませんでした。もう一度お試しください。'));
    } finally {
      setDeletingId(null);
      setDeleteTarget(null);
    }
  };

  // Supabaseモード（公開デモ）では、アカウントの作成・削除・再設定は
  // できない（デモ用アカウントを守るため）。操作画面は出さない。
  if (isSupabaseMode) {
    return (
      <div className="card">
        <div className="card-header">
          <h2 className="card-title">アカウント管理</h2>
        </div>
        <div className="card-body">
          <p>公開デモではアカウント管理は使えません。</p>
          <p style={{ marginTop: 16 }}>
            <Link to="/">ダッシュボードへ戻る</Link>
          </p>
        </div>
      </div>
    );
  }

  return (
    <div>
      <div className="card">
        <div className="card-header">
          <h2 className="card-title">アカウント管理</h2>
        </div>
        <div className="card-body">
          <p>
            教員・学生のアカウントを作成・削除したり、パスワードを再設定したりできます。
            アカウントを削除しても学生データ自体は消えません。
          </p>
          {error && <div className="alert alert-danger">{error}</div>}
          {success && <div className="alert alert-success">{success}</div>}

          {user?.role === 'admin' && isPasskeySupported() && (
            <div className="mb-4">
              <h3>管理者パスキー</h3>
              <p>
                この端末／スマホのパスキー（顔認証・指紋）を管理者ログイン用に登録します。
                登録後は教員ログイン画面で「教員ログイン」のタイトルを5回タップすると出る
                「管理者はパスキーでログイン」から入れます。
              </p>
              <Button
                type="button"
                className="btn btn-secondary"
                onClick={async () => {
                  setError('');
                  setSuccess('');
                  try {
                    await registerAdminPasskey();
                    setSuccess('パスキーを登録しました。');
                  } catch {
                    setError('パスキーを登録できませんでした。もう一度お試しください。');
                  }
                }}
              >
                🔑 パスキーを登録
              </Button>
            </div>
          )}

          <h3>アカウントを作成</h3>
          <form onSubmit={handleCreate}>
            <div className="form-group">
              <label className="form-label" htmlFor="account-name">名前</label>
              <Input
                id="account-name"
                type="text"
                className="form-input"
                value={formName}
                onChange={(e) => setFormName(e.target.value)}
                disabled={creating}
              />
            </div>
            <div className="form-group">
              <label className="form-label" htmlFor="account-email">メールアドレス</label>
              <Input
                id="account-email"
                type="email"
                className="form-input"
                value={formEmail}
                onChange={(e) => setFormEmail(e.target.value)}
                autoComplete="off"
                disabled={creating}
              />
            </div>
            <div className="form-group">
              <label className="form-label" htmlFor="account-password">初期パスワード（8文字以上）</label>
              <Input
                id="account-password"
                type="password"
                className="form-input"
                value={formPassword}
                onChange={(e) => setFormPassword(e.target.value)}
                autoComplete="new-password"
                disabled={creating}
              />
            </div>
            <div className="form-group">
              <label className="form-label" htmlFor="account-role">役割</label>
              <Select
                id="account-role"
                className="form-select"
                value={formRole}
                onChange={(e) => setFormRole(e.target.value === 'teacher' ? 'teacher' : 'student')}
                disabled={creating}
              >
                <option value="student">学生</option>
                <option value="teacher">教員</option>
              </Select>
            </div>
            {formRole === 'student' && (
              <div className="form-group">
                <label className="form-label" htmlFor="account-student">紐づける学生（任意）</label>
                <Select
                  id="account-student"
                  className="form-select"
                  value={formStudentId}
                  onChange={(e) => setFormStudentId(e.target.value)}
                  disabled={creating}
                >
                  <option value="">紐づけない</option>
                  {students.map((student) => (
                    <option
                      key={student.id}
                      value={student.id}
                      disabled={linkedStudentIds.has(student.id)}
                    >
                      {student.name}
                      {linkedStudentIds.has(student.id) ? '（紐づけ済み）' : ''}
                    </option>
                  ))}
                </Select>
              </div>
            )}
            <Button type="submit" className="btn btn-primary" disabled={creating}>
              {creating ? '作成中…' : 'アカウントを作成する'}
            </Button>
          </form>
        </div>
      </div>

      <div className="card">
        <div className="card-header">
          <h2 className="card-title">アカウント一覧</h2>
        </div>
        <div className="card-body">
          {loading ? (
            <p>読み込み中…</p>
          ) : accounts.length === 0 ? (
            <p>アカウントがありません。</p>
          ) : (
            <div className="table-container">
              <table className="table">
                <thead>
                  <tr>
                    <th>名前</th>
                    <th>メールアドレス</th>
                    <th>役割</th>
                    <th>紐づく学生</th>
                    <th>作成日</th>
                    <th>操作</th>
                  </tr>
                </thead>
                <tbody>
                  {accounts.map((account) => {
                    const isSelf = user !== null && account.id === user.id;
                    return (
                      <Fragment key={account.id}>
                        <tr>
                          <td>
                            {account.name}
                            {isSelf ? '（自分）' : ''}
                          </td>
                          <td>{account.email}</td>
                          <td>{account.role === 'admin' ? '管理者' : account.role === 'teacher' ? '教員' : '学生'}</td>
                          <td>{account.student_name ?? '—'}</td>
                          <td>{account.created_at ? account.created_at.slice(0, 16) : '—'}</td>
                          <td>
                            {account.role === 'admin' ? (
                              <span>管理者はここでは変更できません</span>
                            ) : (<>
                            <Button
                              type="button"
                              className="btn btn-secondary btn-sm"
                              onClick={() => {
                                setResetTargetId(resetTargetId === account.id ? null : account.id);
                                setResetPassword('');
                              }}
                            >
                              パスワード再設定
                            </Button>{' '}
                            <Button
                              type="button"
                              className="btn btn-danger btn-sm"
                              onClick={() => setDeleteTarget(account)}
                              disabled={isSelf || deletingId === account.id}
                              title={isSelf ? '自分自身のアカウントは削除できません' : undefined}
                            >
                              {deletingId === account.id ? '削除中…' : '削除'}
                            </Button>
                            </>)}
                          </td>
                        </tr>
                        {resetTargetId === account.id && (
                          <tr>
                            <td colSpan={6}>
                              <label className="form-label" htmlFor={`reset-password-${account.id}`}>
                                「{account.name}」の新しいパスワード（8文字以上）
                              </label>
                              <Input
                                id={`reset-password-${account.id}`}
                                type="password"
                                className="form-input"
                                value={resetPassword}
                                onChange={(e) => setResetPassword(e.target.value)}
                                autoComplete="new-password"
                                disabled={resetting}
                              />{' '}
                              <Button
                                type="button"
                                className="btn btn-primary btn-sm"
                                onClick={() => handleResetPassword(account)}
                                disabled={resetting}
                              >
                                {resetting ? '再設定中…' : '再設定する'}
                              </Button>{' '}
                              <Button
                                type="button"
                                className="btn btn-secondary btn-sm"
                                onClick={() => {
                                  setResetTargetId(null);
                                  setResetPassword('');
                                }}
                                disabled={resetting}
                              >
                                キャンセル
                              </Button>
                            </td>
                          </tr>
                        )}
                      </Fragment>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
          <p style={{ marginTop: 16 }}>
            <Link to="/">ダッシュボードへ戻る</Link>
          </p>
        </div>
      </div>
      {deleteTarget && (
        <ConfirmModal
          title="アカウントを削除"
          message={`アカウント「${deleteTarget.name}（${deleteTarget.email}）」を削除しますか？\n学生データ自体は消えません。このアカウントではログインできなくなります。`}
          confirmLabel="削除する"
          danger
          busy={deletingId === deleteTarget.id}
          onConfirm={handleDelete}
          onCancel={() => setDeleteTarget(null)}
        />
      )}
    </div>
  );
}

export default AccountsPage;
