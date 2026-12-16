import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../auth/useAuth';
import StudentNav from '../components/StudentNav';
import {
  studentApi,
  type StudentCompany,
  type SelectionMemo,
  type GuidanceMemo,
} from '../api/studentApi';

export default function StudentHomePage() {
  const { user } = useAuth();

  const [companies, setCompanies] =
    useState<StudentCompany[]>([]);

  const [memos, setMemos] =
    useState<SelectionMemo[]>([]);

  const [guidanceMemos, setGuidanceMemos] =
    useState<GuidanceMemo[]>([]);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;

    Promise.all([
      studentApi.companies(),
      studentApi.memos(),
      studentApi.guidanceMemos(),
    ])
      .then(([c, m, g]) => {
        if (active) {
          setCompanies(c);
          setMemos(m);
          setGuidanceMemos(g);
        }
      })
      .catch((e) => {
        if (active) {
          setError(
            e?.response?.data?.error ||
            '情報の取得に失敗しました。'
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  const activeStatuses = [
    '応募済み',
    '書類選考',
    '一次面接',
    '二次面接',
    '最終面接',
  ];

  const activeCount = companies.filter(
    (c) => activeStatuses.includes(c.status)
  ).length;

  const offerCount = companies.filter(
    (c) => c.status === '内定'
  ).length;

  const today = new Intl.DateTimeFormat(
    'sv-SE',
    { timeZone: 'Asia/Tokyo' }
  ).format(new Date());

  const upcoming = companies
    .filter(
      (c) =>
        c.next_selection_date &&
        c.next_selection_date >= today &&
        !['内定', 'お見送り'].includes(c.status)
    )
    .sort((a, b) =>
      (a.next_selection_date ?? '').localeCompare(
        b.next_selection_date ?? ''
      )
    );

  return (
    <div className="student-page">
      <StudentNav />

      <h2>就職活動ダッシュボード</h2>

      <p>{user?.name} さん、こんにちは。</p>

      {loading && <p>読み込み中...</p>}

      {error && (
        <p className="student-error" role="alert">
          {error}
        </p>
      )}

      {!loading && !error && (
        <>
          <div className="student-stats">
            <div className="student-card">
              <h3>登録企業</h3>
              <strong>{companies.length} 社</strong>
            </div>

            <div className="student-card">
              <h3>選考中</h3>
              <strong>{activeCount} 社</strong>
            </div>

            <div className="student-card">
              <h3>内定</h3>
              <strong>{offerCount} 社</strong>
            </div>

            <div className="student-card">
              <h3>選考メモ</h3>
              <strong>{memos.length} 件</strong>
            </div>
          </div>

          <section className="student-card">
            <h3>次回選考予定</h3>

            {upcoming.length === 0 ? (
              <p>選考予定はありません。</p>
            ) : (
              upcoming.map((c) => (
                <div
                  className="student-schedule"
                  key={c.id}
                >
                  <div>
                    <strong>{c.company_name}</strong>
                    <p>{c.status}</p>
                  </div>

                  <span>{c.next_selection_date}</span>
                </div>
              ))
            )}
          </section>

          <section className="student-card">
            <h3>先生からの指導メモ{guidanceMemos.some((g) => !g.read_at) &&
              `（未読 ${guidanceMemos.filter((g) => !g.read_at).length} 件）`}</h3>
            {guidanceMemos.some((g) => !g.read_at) && (
              <button type="button" className="student-button" onClick={async () => {
                await studentApi.markAllGuidanceRead();
                setGuidanceMemos(await studentApi.guidanceMemos());
              }}>すべて既読にする</button>
            )}

            {guidanceMemos.length === 0 ? (
              <p>指導メモはまだありません。</p>
            ) : (
              guidanceMemos.map((g) => (
                <div
                  className="student-schedule"
                  key={g.id}
                >
                  <div>
                    <strong>{g.category}{!g.read_at && ' 🔴未読'}</strong>
                    <p>{g.memo}</p>
                    {g.next_guidance_date && (
                      <p>次回指導日: {g.next_guidance_date}</p>
                    )}
                  </div>

                  <span>
                    {g.created_at.slice(0, 10)}
                  </span>
                </div>
              ))
            )}
          </section>
        </>
      )}

      <div className="student-actions">
        <Link
          className="student-button"
          to="/companies"
        >
          志望企業を管理する
        </Link>

        <Link
          className="student-button"
          to="/memos"
        >
          選考メモを管理する
        </Link>
      </div>
    </div>
  );
}