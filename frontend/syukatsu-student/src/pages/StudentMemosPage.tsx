import {
  useEffect,
  useState,
  type FormEvent,
} from 'react';

import { useSearchParams } from 'react-router-dom';
import { isAxiosError } from 'axios';
import StudentNav from '../components/StudentNav';

import {
  studentApi,
  type StudentCompany,
  type SelectionMemo,
} from '../api/studentApi';

function errorText(e: unknown) {
  return isAxiosError(e)
    ? e.response?.data?.error || '通信に失敗しました。'
    : '処理に失敗しました。';
}

export default function StudentMemosPage() {
  const [params] = useSearchParams();

  const [companies, setCompanies] =
    useState<StudentCompany[]>([]);

  const [memos, setMemos] =
    useState<SelectionMemo[]>([]);

  const [companyId, setCompanyId] =
    useState(params.get('company') || '');

  const [memo, setMemo] = useState('');
  const [date, setDate] = useState('');

  const [editingId, setEditingId] =
    useState<number | null>(null);

  const [filter, setFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  useEffect(() => {
    let active = true;

    Promise.all([
      studentApi.companies(),
      studentApi.memos(),
    ])
      .then(([c, m]) => {
        if (active) {
          setCompanies(c);
          setMemos(m);
        }
      })
      .catch((e) => {
        if (active) setError(errorText(e));
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  function resetForm() {
    setEditingId(null);
    setCompanyId('');
    setMemo('');
    setDate('');
  }

  async function action(
    fn: () => Promise<unknown>,
    text: string,
    after: () => void
  ) {
    setBusy(true);
    setError('');
    setMessage('');

    try {
      await fn();
      after();
      setMessage(text);

      try {
        setMemos(await studentApi.memos());
      } catch {
        setError('保存済みですが再取得に失敗しました。');
      }
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  function handleSubmit(e: FormEvent) {
    e.preventDefault();

    if (
      !companies.some(
        (c) => String(c.id) === companyId
      ) ||
      (!memo.trim() && !date)
    ) {
      setError(
        '企業を選択し、メモまたは次回選考日を入力してください。'
      );
      return;
    }

    const data = {
      memo: memo.trim(),
      next_selection_date: date,
    };

    void action(
      () =>
        editingId === null
          ? studentApi.createMemo(
              Number(companyId),
              data
            )
          : studentApi.updateMemo(
              editingId,
              data
            ),
      '選考メモを保存しました。',
      resetForm
    );
  }

  function startEdit(item: SelectionMemo) {
    setEditingId(item.id);
    setCompanyId(String(item.company_id));
    setMemo(item.memo);
    setDate(item.next_selection_date || '');

    document
      .getElementById('selection-memo')
      ?.focus();
  }

  function handleDelete(id: number) {
    if (!window.confirm('このメモを削除しますか？')) {
      return;
    }

    void action(
      () => studentApi.deleteMemo(id),
      '選考メモを削除しました。',
      () => {
        if (editingId === id) resetForm();
      }
    );
  }

  const visible = memos.filter(
    (m) =>
      !filter ||
      String(m.company_id) === filter
  );

  return (
    <div className="student-page">
      <StudentNav />

      <h2>選考メモ管理</h2>

      {loading && <p>読み込み中...</p>}

      {error && (
        <p className="student-error" role="alert">
          {error}
        </p>
      )}

      {message && (
        <p className="student-success" role="status">
          {message}
        </p>
      )}

      <section className="student-card">
        <h3>
          {editingId === null
            ? '選考メモ登録'
            : '選考メモ編集'}
        </h3>

        <form onSubmit={handleSubmit}>
          <fieldset disabled={busy || loading}>
            <label htmlFor="memo-company">
              対象企業
            </label>

            <select
              id="memo-company"
              required
              value={companyId}
              disabled={editingId !== null}
              onChange={(e) =>
                setCompanyId(e.target.value)
              }
            >
              <option value="">
                企業を選択してください
              </option>

              {companies.map((company) => (
                <option
                  key={company.id}
                  value={company.id}
                >
                  {company.company_name}
                </option>
              ))}
            </select>

            <label htmlFor="next-date">
              次回選考日（任意）
            </label>

            <input
              id="next-date"
              type="date"
              value={date}
              onChange={(e) =>
                setDate(e.target.value)
              }
            />

            <label htmlFor="selection-memo">
              選考メモ・振り返り
            </label>

            <textarea
              id="selection-memo"
              rows={7}
              maxLength={10000}
              placeholder="面接で聞かれた質問、反省点、次回の対策など"
              value={memo}
              onChange={(e) =>
                setMemo(e.target.value)
              }
            />

            <div className="student-actions">
              <button
                type="submit"
                className="student-button"
                disabled={!companies.length}
              >
                {busy
                  ? '保存中...'
                  : '選考メモを保存する'}
              </button>

              {editingId !== null && (
                <button
                  type="button"
                  className="student-secondary-button"
                  onClick={resetForm}
                >
                  キャンセル
                </button>
              )}
            </div>
          </fieldset>
        </form>
      </section>

      <section className="student-card">
        <h3>選考メモ履歴</h3>

        <select
          aria-label="企業で絞り込み"
          value={filter}
          onChange={(e) =>
            setFilter(e.target.value)
          }
        >
          <option value="">
            すべての企業
          </option>

          {companies.map((company) => (
            <option
              key={company.id}
              value={company.id}
            >
              {company.company_name}
            </option>
          ))}
        </select>

        {!loading && visible.length === 0 && (
          <p>選考メモはありません。</p>
        )}

        {visible.map((item) => (
          <article
            className="student-memo-item"
            key={item.id}
          >
            <h3>{item.company_name}</h3>

            <p>記録日：{item.created_at}</p>

            <p>
              次回選考日：
              {item.next_selection_date || '未定'}
            </p>

            <div className="student-memo-text">
              {item.memo}
            </div>

            <div className="student-actions">
              <button
                className="student-secondary-button"
                disabled={busy}
                onClick={() => startEdit(item)}
              >
                編集
              </button>

              <button
                className="student-danger-button"
                disabled={busy}
                onClick={() =>
                  handleDelete(item.id)
                }
              >
                削除
              </button>
            </div>
          </article>
        ))}
      </section>
    </div>
  );
}