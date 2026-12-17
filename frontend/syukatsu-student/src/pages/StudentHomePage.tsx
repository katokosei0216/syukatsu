import { useEffect, useState } from 'react';
import { useAuth } from '../auth/useAuth';
import { isSupabaseMode } from '../lib/supabase';
import { fetchStudentHomeData } from '../api/studentData';
import { formatDateOnly, formatDateTimeTokyo } from '../lib/dateFormat';
import type { StudentHomeData } from '../types';
import { TEACHER_APP_URL } from '../appUrls';

// 生徒用トップ（/）。
// - Supabaseモード（公開デモ）: 自分の志望企業・選考メモ・指導メモを
//   一覧表示する（RLSで自分の分だけ見える。指導メモは閲覧のみ）。
// - Expressモード（ローカル）: 従来どおり準備中表示で、データ取得はしない。
function StudentHomePage() {
  const { user, logout } = useAuth();

  const handleLogout = () => {
    logout();
    // ログアウト後は生徒ログインではなく最初のログイン入口へ戻る
    window.location.href = `${TEACHER_APP_URL}/login`;
  };

  if (!isSupabaseMode) {
    return (
      <div className="card mx-auto my-4 w-full sm:my-12" style={{ maxWidth: 560 }}>
        <div className="card-header">
          <h2 className="card-title">生徒画面</h2>
        </div>
        <div className="card-body">
          <p>{user ? `${user.name} さん、こんにちは。` : 'こんにちは。'}</p>
          <p className="mt-2">生徒画面は準備中です。</p>
          <p className="mt-2 text-sm">
            志望企業の登録や選考メモの記録は、今後ここから使えるようになります。
          </p>
          <button
            type="button"
            className="btn btn-secondary mt-4"
            onClick={handleLogout}
          >
            ログアウト
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="card mx-auto my-4 w-full sm:my-12" style={{ maxWidth: 900 }}>
      <div className="card-header">
        <h2 className="card-title">生徒画面</h2>
      </div>
      <div className="card-body">
        <p>{user ? `${user.name} さん、こんにちは。` : 'こんにちは。'}</p>
        <StudentHomeDataSections studentId={user?.student_id ?? null} />
        <button
          type="button"
          className="btn btn-secondary mt-4"
          onClick={handleLogout}
        >
          ログアウト
        </button>
      </div>
    </div>
  );
}

// Supabaseモードの一覧表示（企業・選考メモ・指導メモ）
function StudentHomeDataSections({ studentId }: { studentId: number | null }) {
  const [data, setData] = useState<StudentHomeData | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  // 「もう一度読み込む」で再取得するためのカウンタ
  const [reloadCount, setReloadCount] = useState(0);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      setLoading(true);
      setError('');
      if (studentId === null) {
        // profiles に student_id が無い生徒アカウント（設定不備）
        if (!cancelled) {
          setError(
            '生徒データと紐づいていないアカウントです。管理者に確認してください。',
          );
          setLoading(false);
        }
        return;
      }
      try {
        const result = await fetchStudentHomeData(studentId);
        if (!cancelled) {
          setData(result);
        }
      } catch (loadError) {
        console.error('Student home data load failed:', loadError);
        if (!cancelled) {
          setError('データを読み込めませんでした。時間をおいて再度お試しください。');
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    };
    void load();
    return () => {
      cancelled = true;
    };
  }, [studentId, reloadCount]);

  if (loading) {
    return <p className="mt-4">読み込み中…</p>;
  }

  if (error) {
    return (
      <div className="mt-4">
        <div className="alert alert-danger">{error}</div>
        <button
          type="button"
          className="btn btn-secondary"
          onClick={() => setReloadCount((count) => count + 1)}
        >
          もう一度読み込む
        </button>
      </div>
    );
  }

  if (!data) {
    return null;
  }

  return (
    <>
      <section className="mt-6">
        <h3>志望企業</h3>
        {data.companies.length === 0 ? (
          <p className="mt-2 text-sm">登録されている企業はまだありません。</p>
        ) : (
          <ul className="mt-2">
            {data.companies.map((company) => (
              <li
                key={company.id}
                className="flex flex-wrap items-center gap-2 border-b py-2"
                style={{ borderColor: 'var(--border-color)' }}
              >
                <span className="font-semibold">{company.company_name}</span>
                <span className="text-sm text-muted">
                  {company.job_type || '職種未設定'}
                </span>
                <span className={`status-badge ${company.status}`}>
                  {company.status}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="mt-6">
        <h3>選考メモ</h3>
        {data.selectionMemos.length === 0 ? (
          <p className="mt-2 text-sm">選考メモはまだありません。</p>
        ) : (
          <ul className="mt-2">
            {data.selectionMemos.map((memo) => (
              <li
                key={memo.id}
                className="border-b py-2"
                style={{ borderColor: 'var(--border-color)' }}
              >
                <p>
                  <span className="font-semibold">{memo.company_name}</span>
                  <span className="ml-2 text-sm text-muted">
                    次回選考日：{formatDateOnly(memo.next_selection_date)}
                  </span>
                </p>
                <p className="mt-1 whitespace-pre-wrap">
                  {memo.memo || '（メモなし）'}
                </p>
                <p className="mt-1 text-sm text-muted">
                  記録日時：{formatDateTimeTokyo(memo.created_at)}
                </p>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="mt-6">
        <h3>指導メモ（閲覧のみ）</h3>
        {data.guidanceMemos.length === 0 ? (
          <p className="mt-2 text-sm">指導メモはまだありません。</p>
        ) : (
          <ul className="mt-2">
            {data.guidanceMemos.map((memo) => (
              <li
                key={memo.id}
                className="border-b py-2"
                style={{ borderColor: 'var(--border-color)' }}
              >
                <p>
                  <span className="font-semibold">{memo.category}</span>
                  <span className="ml-2 text-sm text-muted">
                    次回指導日：{formatDateOnly(memo.next_guidance_date)}
                  </span>
                </p>
                <p className="mt-1 whitespace-pre-wrap">{memo.memo}</p>
                <p className="mt-1 text-sm text-muted">
                  記録日時：{formatDateTimeTokyo(memo.created_at)}
                </p>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}

export default StudentHomePage;
