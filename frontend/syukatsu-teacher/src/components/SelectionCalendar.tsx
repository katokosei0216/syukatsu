import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { getCompanies } from '../api/companiesApi';
import type { Company } from '../types';
import { Button } from './ui';

// 選考カレンダー：各企業の次回選考日（selection_memos の最新の日付）を
// 月カレンダー形式で表示する。データは既存の企業一覧APIを使うため、
// Supabaseモード・Expressモードのどちらでも動く。

const WEEKDAYS = ['日', '月', '火', '水', '木', '金', '土'];

// 今日の日付を Asia/Tokyo 基準の YYYY-MM-DD で返す
function todayKey(): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Tokyo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

function dateKey(year: number, month: number, day: number): string {
  return `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

export default function SelectionCalendar({ embedded = false }: { embedded?: boolean }) {
  const [companies, setCompanies] = useState<Company[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const today = todayKey();
  const [viewYear, setViewYear] = useState(() => Number(today.slice(0, 4)));
  const [viewMonth, setViewMonth] = useState(() => Number(today.slice(5, 7)) - 1);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const data = await getCompanies();
        if (!cancelled) setCompanies(data);
      } catch (err) {
        console.error('Selection calendar fetch error:', err);
        if (!cancelled) setError('選考カレンダーの取得に失敗しました');
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  // 日付（YYYY-MM-DD）→ その日の選考一覧
  const byDate = useMemo(() => {
    const map = new Map<string, Company[]>();
    for (const company of companies) {
      if (!company.next_selection_date) continue;
      const key = company.next_selection_date.slice(0, 10);
      const list = map.get(key) ?? [];
      list.push(company);
      map.set(key, list);
    }
    return map;
  }, [companies]);

  function moveMonth(delta: number) {
    const next = new Date(viewYear, viewMonth + delta, 1);
    setViewYear(next.getFullYear());
    setViewMonth(next.getMonth());
  }

  function goToday() {
    setViewYear(Number(today.slice(0, 4)));
    setViewMonth(Number(today.slice(5, 7)) - 1);
  }

  const firstDay = new Date(viewYear, viewMonth, 1);
  const startWeekday = firstDay.getDay();
  const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
  const cells: (number | null)[] = [
    ...Array.from({ length: startWeekday }, () => null),
    ...Array.from({ length: daysInMonth }, (_, i) => i + 1),
  ];
  while (cells.length % 7 !== 0) cells.push(null);

  return (
    <div className={embedded ? undefined : 'card'} data-tour={embedded ? undefined : 'calendar'}>
      <div className={embedded ? 'mb-2' : 'card-header'}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          {!embedded && <h3 className="card-title">選考カレンダー</h3>}
          <div className="flex flex-wrap items-center justify-center gap-2">
            <Button type="button" onClick={() => moveMonth(-1)} className="btn btn-sm btn-secondary" aria-label="前月">
              ← 前月
            </Button>
            <span className="min-w-20 text-center font-bold sm:min-w-24">
              {viewYear}年{viewMonth + 1}月
            </span>
            <Button type="button" onClick={goToday} className="btn btn-sm btn-secondary">
              今月
            </Button>
            <Button type="button" onClick={() => moveMonth(1)} className="btn btn-sm btn-secondary" aria-label="次月">
              次月 →
            </Button>
          </div>
        </div>
      </div>
      <div className={embedded ? undefined : 'card-body'}>
        {loading ? (
          <p className="text-muted">読み込み中...</p>
        ) : error ? (
          <div className="alert alert-danger">{error}</div>
        ) : (
          <div className="overflow-x-auto">
            <div className="grid min-w-[560px] grid-cols-7 gap-1">
              {WEEKDAYS.map((day, i) => (
                <div
                  key={day}
                  className={`py-1 text-center text-xs font-bold ${i === 0 ? 'text-red-500' : i === 6 ? 'text-blue-500' : 'text-muted'}`}
                >
                  {day}
                </div>
              ))}
              {cells.map((day, i) => {
                if (day === null) {
                  return <div key={`empty-${i}`} className="min-h-20 rounded-md bg-slate-50 dark:bg-slate-800/50" />;
                }
                const key = dateKey(viewYear, viewMonth, day);
                const events = byDate.get(key) ?? [];
                const isToday = key === today;
                return (
                  <div
                    key={key}
                    className={`min-h-20 rounded-md border p-1 ${
                      isToday
                        ? 'border-blue-500 bg-blue-50 ring-1 ring-blue-500 dark:bg-blue-950'
                        : 'border-slate-200 dark:border-slate-700'
                    }`}
                  >
                    <div className={`text-xs font-bold ${isToday ? 'text-blue-600 dark:text-blue-300' : ''}`}>
                      {day}
                      {isToday && <span className="ml-1">今日</span>}
                    </div>
                    <ul className="mt-1 space-y-1">
                      {events.map((company) => (
                        <li key={company.id} className="rounded bg-slate-100 px-1 py-0.5 text-[11px] leading-tight dark:bg-slate-700">
                          <Link
                            to={`/students/${company.student_id}`}
                            className="font-medium text-blue-600 hover:underline dark:text-blue-300"
                          >
                            {company.student_name ?? `学生${company.student_id}`}
                          </Link>
                          <span className="block truncate" title={company.company_name}>
                            {company.company_name}
                          </span>
                          <span className={`status-badge ${company.status}`}>{company.status}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
