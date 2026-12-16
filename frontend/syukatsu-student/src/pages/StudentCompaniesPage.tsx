import { useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { isAxiosError } from 'axios';
import StudentNav from '../components/StudentNav';

import {
  studentApi,
  STATUSES,
  type CompanyInput,
  type StudentCompany,
  type Status,
} from '../api/studentApi';

const initialForm: CompanyInput = {
  company_name: '',
  job_type: '',
  status: '検討中',
};

function errorText(e: unknown) {
  return isAxiosError(e)
    ? e.response?.data?.error || '通信に失敗しました。'
    : '処理に失敗しました。';
}

export default function StudentCompaniesPage() {
  const [companies, setCompanies] =
    useState<StudentCompany[]>([]);

  const [form, setForm] =
    useState<CompanyInput>(initialForm);

  const [editingId, setEditingId] =
    useState<number | null>(null);

  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  useEffect(() => {
    let active = true;

    studentApi.companies()
      .then((data) => {
        if (active) setCompanies(data);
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
    setForm(initialForm);
    setEditingId(null);
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();

    setError('');
    setMessage('');

    if (!form.company_name.trim()) {
      setError('企業名を入力してください。');
      return;
    }

    setBusy(true);

    try {
      if (editingId === null) {
        await studentApi.createCompany(form);
      } else {
        await studentApi.updateCompany(
          editingId,
          form
        );
      }

      resetForm();
      setMessage('企業情報を保存しました。');

      try {
        setCompanies(await studentApi.companies());
      } catch {
        setError('保存済みですが再取得に失敗しました。');
      }

    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  function startEdit(company: StudentCompany) {
    setEditingId(company.id);

    setForm({
      company_name: company.company_name,
      job_type: company.job_type || '',
      status: company.status,
    });

    document.getElementById('company-name')?.focus();
  }

  const visible = companies.filter(
    (c) =>
      (!filter || c.status === filter) &&
      (
        c.company_name + ' ' + (c.job_type || '')
      ).toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="student-page">
      <StudentNav />

      <h2>志望企業管理</h2>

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
            ? '志望企業登録'
            : '企業情報編集'}
        </h3>

        <form onSubmit={handleSubmit}>
          <fieldset disabled={busy || loading}>
            <label htmlFor="company-name">
              企業名
            </label>

            <input
              id="company-name"
              required
              maxLength={200}
              value={form.company_name}
              onChange={(e) =>
                setForm({
                  ...form,
                  company_name: e.target.value,
                })
              }
            />

            <label htmlFor="job-type">
              志望職種
            </label>

            <input
              id="job-type"
              maxLength={100}
              value={form.job_type}
              onChange={(e) =>
                setForm({
                  ...form,
                  job_type: e.target.value,
                })
              }
            />

            <label htmlFor="company-status">
              選考ステータス
            </label>

            <select
              id="company-status"
              value={form.status}
              onChange={(e) =>
                setForm({
                  ...form,
                  status: e.target.value as Status,
                })
              }
            >
              {STATUSES.map((status) => (
                <option key={status} value={status}>
                  {status}
                </option>
              ))}
            </select>

            <div className="student-actions">
              <button
                className="student-button"
                type="submit"
              >
                {busy
                  ? '保存中...'
                  : editingId === null
                    ? '企業を登録する'
                    : '変更を保存する'}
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
        <h3>登録済み企業一覧</h3>

        <div className="student-filters">
          <input
            placeholder="企業名・職種で検索"
            aria-label="企業・職種検索"
            value={search}
            onChange={(e) =>
              setSearch(e.target.value)
            }
          />

          <select
            aria-label="選考状況"
            value={filter}
            onChange={(e) =>
              setFilter(e.target.value)
            }
          >
            <option value="">
              すべての選考状況
            </option>

            {STATUSES.map((status) => (
              <option key={status} value={status}>
                {status}
              </option>
            ))}
          </select>
        </div>

        {loading ? (
          <p>読み込み中...</p>
        ) : visible.length === 0 ? (
          <p>該当する企業はありません。</p>
        ) : (
          <div className="student-table-wrapper">
            <table className="student-table">
              <thead>
                <tr>
                  <th>企業名</th>
                  <th>志望職種</th>
                  <th>選考状況</th>
                  <th>次回選考日</th>
                  <th>操作</th>
                </tr>
              </thead>

              <tbody>
                {visible.map((company) => (
                  <tr key={company.id}>
                    <td>{company.company_name}</td>

                    <td>
                      {company.job_type || '未設定'}
                    </td>

                    <td>
                      <span className="student-status">
                        {company.status}
                      </span>
                    </td>

                    <td>
                      {company.next_selection_date ||
                        '未定'}
                    </td>

                    <td>
                      <button
                        className="student-secondary-button"
                        disabled={busy}
                        onClick={() =>
                          startEdit(company)
                        }
                      >
                        編集
                      </button>

                      <Link
                        className="student-secondary-button"
                        to={`/memos?company=${company.id}`}
                      >
                        メモ
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}