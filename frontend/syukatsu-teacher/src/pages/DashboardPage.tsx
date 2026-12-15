import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { isAxiosError } from 'axios';
import type { StudentDashboardData, DashboardStats, DashboardFilter, SelectionStatus, StalledStudent } from '../types';
import { STALLED_DAYS } from '../types';
import { getDashboardStats, getDashboardStudents, getStalledStudents, getUpcomingSelections, getGuidanceUpcoming, UPCOMING_DAYS } from '../api/dashboardApi';
import type { UpcomingSelection, GuidanceUpcoming } from '../api/dashboardApi';
import { downloadCSV } from '../api/exportApi';
import { importStudentsCsv } from '../api/studentsApi';
import type { ImportStudentsResult } from '../api/studentsApi';

const statusOrder: SelectionStatus[] = [
  '未活動', '検討中', '応募済み', '書類選考', '一次面接', '二次面接', '最終面接', '内定', 'お見送り'
];

// 文字列が SelectionStatus のどれかかを判定する（select の onChange 用）
function isSelectionStatus(value: string): value is SelectionStatus {
  return statusOrder.some((status) => status === value);
}

// グラフの棒の色（ステータス別）
const barColors: Record<string, string> = {
  '未活動': 'bg-slate-400',
  '検討中': 'bg-slate-500',
  '応募済み': 'bg-blue-500',
  '書類選考': 'bg-blue-500',
  '一次面接': 'bg-green-500',
  '二次面接': 'bg-green-500',
  '最終面接': 'bg-green-500',
  '内定': 'bg-emerald-500',
  'お見送り': 'bg-red-500',
};

export default function DashboardPage() {
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [students, setStudents] = useState<StudentDashboardData[]>([]);
  const [stalledStudents, setStalledStudents] = useState<StalledStudent[]>([]);
  const [upcomingSelections, setUpcomingSelections] = useState<UpcomingSelection[]>([]);
  const [guidanceUpcoming, setGuidanceUpcoming] = useState<GuidanceUpcoming[]>([]);
  // 学生名簿CSVインポート
  const [importFile, setImportFile] = useState<File | null>(null);
  const [importing, setImporting] = useState(false);
  const [importResult, setImportResult] = useState<ImportStudentsResult | null>(null);
  const [importError, setImportError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<SelectionStatus | ''>('');
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [pieTab, setPieTab] = useState<'status' | 'jobType' | 'offer'>('status');

  // 検索欄の入力から300ms待ってから検索語を更新する（1文字打つたびに通信しないため）
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(search);
    }, 300);
    return () => clearTimeout(timer);
  }, [search]);

  const fetchData = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      
      // 統計情報取得
      const statsData = await getDashboardStats();
      setStats(statsData);
      
      // フィルター適用
      const filterParams: DashboardFilter = {};
      if (filter) filterParams.status = filter;
      if (debouncedSearch) filterParams.search = debouncedSearch;
      
      // 学生一覧取得
      const studentsData = await getDashboardStudents(filterParams);
      setStudents(studentsData);

      // 停滞している学生一覧取得
      const stalledData = await getStalledStudents();
      setStalledStudents(stalledData);

      // 直近の選考一覧取得
      const upcomingData = await getUpcomingSelections();
      setUpcomingSelections(upcomingData);

      // 次回指導日が期限切れ・直近の学生一覧取得
      const guidanceData = await getGuidanceUpcoming();
      setGuidanceUpcoming(guidanceData);
      
    } catch (err) {
      setError('データの取得に失敗しました');
      console.error('Dashboard data fetch error:', err);
    } finally {
      setLoading(false);
    }
  }, [filter, debouncedSearch]);

  // データ取得は useEffect が本来の用途（画面表示時・フィルター変更時に外部からデータを取得する）
  // のため、set-state-in-effect の警告をここだけ無効化する
  useEffect(() => {
    // eslint-disable-next-line react/set-state-in-effect
    fetchData();
  }, [fetchData]);

  // CSVダウンロード
  async function handleDownloadCSV() {
    try {
      await downloadCSV({ status: filter || undefined, search: search || undefined });
    } catch (err) {
      setError('CSVエクスポートに失敗しました');
      console.error('CSV export error:', err);
    }
  }

  // 学生名簿CSVインポート
  async function handleImportCsv() {
    if (!importFile || importing) return;
    try {
      setImporting(true);
      setImportResult(null);
      setImportError(null);
      const csv = await importFile.text();
      const result = await importStudentsCsv(csv);
      setImportResult(result);
      setImportFile(null);
      // 取り込み後に学生一覧・統計を更新する
      await fetchData();
    } catch (err) {
      const serverError = (err as { response?: { data?: { error?: string } } })
        .response?.data?.error;
      // Supabaseモードでは Error のメッセージに理由が入っている
      const localError = !isAxiosError(err) && err instanceof Error ? err.message : undefined;
      setImportError(serverError || localError || 'CSVの取り込みに失敗しました');
      console.error('CSV import error:', err);
    } finally {
      setImporting(false);
    }
  }

  // ステータスフィルターの変更（select の値は文字列なので、型ガードで確認してから入れる）
  function handleFilterChange(value: string) {
    if (value === '' || isSelectionStatus(value)) {
      setFilter(value);
    }
  }

  // 学生の活動ステータスを判定
  function getStudentStatus(student: StudentDashboardData): SelectionStatus {
    if (student.companies.length === 0) {
      return '未活動'; // 企業がない学生は未活動
    }
    
    // 最も進んだステータスを返す
    const statuses = student.companies.map(c => c.status);
    for (const status of statusOrder) {
      if (statuses.includes(status)) {
        return status;
      }
    }
    return '検討中';
  }

  // 次回選考日までの表示（今日・明日は目立たせる）
  function DaysUntilBadge({ daysUntil }: { daysUntil: number }) {
    if (daysUntil === 0) {
      return (
        <span className="inline-block px-2 py-0.5 rounded-full text-xs font-bold bg-red-100 text-red-700 dark:bg-red-950 dark:text-red-300">
          今日
        </span>
      );
    }
    if (daysUntil === 1) {
      return (
        <span className="inline-block px-2 py-0.5 rounded-full text-xs font-bold bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300">
          明日
        </span>
      );
    }
    return <span className="text-sm">あと{daysUntil}日</span>;
  }

  // 次回指導日までの表示（期限切れは赤、今日・明日は目立たせる）
  function GuidanceDaysBadge({ daysUntil }: { daysUntil: number }) {
    if (daysUntil < 0) {
      return (
        <span className="inline-block px-2 py-0.5 rounded-full text-xs font-bold bg-red-100 text-red-700 dark:bg-red-950 dark:text-red-300">
          {-daysUntil}日過ぎています
        </span>
      );
    }
    return <DaysUntilBadge daysUntil={daysUntil} />;
  }

  // YYYY-MM-DD を YYYY/MM/DD 表示にする（タイムゾーンで日付がずれないよう文字列のまま組み立てる）
  function formatSelectionDate(date: string): string {
    const [y, m, d] = date.split('-');
    return `${y}/${Number(m)}/${Number(d)}`;
  }

  // ステータスバッジ
  function StatusBadge({ status }: { status: SelectionStatus }) {
    return (
      <span className={`status-badge ${status}`}>
        {status}
      </span>
    );
  }

  // ローディング表示
  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-500"></div>
        <span className="ml-2">読み込み中...</span>
      </div>
    );
  }

  // エラー表示
  if (error) {
    return (
      <div className="alert alert-danger">
        {error}
        <button type="button" onClick={fetchData} className="btn btn-sm btn-secondary ml-4">
          再試行
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <h2 className="text-xl font-bold shrink-0">進捗ダッシュボード</h2>
        <div className="toolbar">
          <input
            type="text"
            placeholder="学生名を検索..."
            aria-label="学生名を検索"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="form-input"
          />
          <select
            value={filter}
            onChange={(e) => handleFilterChange(e.target.value)}
            aria-label="ステータスでフィルター"
            className="form-select"
          >
            <option value="">すべてのステータス</option>
            {statusOrder.map(status => (
              <option key={status} value={status}>{status}</option>
            ))}
          </select>
          <button type="button" onClick={fetchData} className="btn btn-primary shrink-0 whitespace-nowrap">
            検索
          </button>
          <button type="button" onClick={handleDownloadCSV} className="btn btn-secondary shrink-0 whitespace-nowrap">
            📥 CSVエクスポート
          </button>
        </div>
      </div>

      {/* 統計情報 */}
      {stats && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-4">
          <StatCard
            title="総学生数"
            value={stats.totalStudents}
            color="blue"
          />
          <StatCard
            title="活動中"
            value={stats.activeStudents}
            color="green"
          />
          <StatCard
            title="未活動"
            value={stats.inactiveStudents}
            color="slate"
          />
          <StatCard
            title="内定者"
            value={stats.offerCount}
            color="emerald"
          />
          <StatCard
            title="完了率"
            value={`${stats.totalStudents > 0 ? Math.round((stats.offerCount / stats.totalStudents) * 100) : 0}%`}
            color="purple"
          />
        </div>
      )}

      {/* クラス就活統計グラフ */}
      {stats && (
        <div className="card">
          <div className="card-header">
            <h3 className="card-title">クラス就活統計</h3>
          </div>
          <div className="card-body space-y-6">
            {/* 内定率 */}
            <div>
              <p className="font-medium mb-1">
                内定率：{stats.totalStudents > 0 ? Math.round((stats.offerCount / stats.totalStudents) * 100) : 0}%
                （{stats.offerCount}名 / {stats.totalStudents}名）
              </p>
              <div className="w-full bg-slate-100 dark:bg-slate-700 rounded-full h-4 overflow-hidden">
                <div
                  className="bg-emerald-500 h-4 rounded-full"
                  style={{ width: `${stats.totalStudents > 0 ? Math.round((stats.offerCount / stats.totalStudents) * 100) : 0}%` }}
                />
              </div>
            </div>

            {/* 選考ステータス別の企業数 */}
            <div>
              <h4 className="font-semibold mb-2">選考ステータス別の企業数</h4>
              {(() => {
                const values = statusOrder.map(status => stats.statusDistribution[status] ?? 0);
                const max = Math.max(...values, 0);
                return statusOrder.map((status, i) => (
                  <BarRow
                    key={status}
                    label={status}
                    value={values[i]}
                    max={max}
                    colorClass={barColors[status] || 'bg-blue-500'}
                  />
                ));
              })()}
            </div>

            {/* 志望職種別の企業数 */}
            <div>
              <h4 className="font-semibold mb-2">志望職種別の企業数</h4>
              {Object.keys(stats.jobTypeDistribution).length === 0 ? (
                <p className="text-muted">データがありません</p>
              ) : (
                (() => {
                  const entries = Object.entries(stats.jobTypeDistribution)
                    .sort((a, b) => b[1] - a[1]);
                  const max = Math.max(...entries.map(([, count]) => count), 0);
                  return entries.map(([jobType, count]) => (
                    <BarRow
                      key={jobType}
                      label={jobType}
                      value={count}
                      max={max}
                      colorClass="bg-emerald-500"
                    />
                  ));
                })()
              )}
            </div>

            {/* 円グラフ（タブ切り替え） */}
            <div>
              <h4 className="font-semibold mb-2">円グラフ</h4>
              <div className="flex flex-wrap gap-2 mb-4">
                <button
                  type="button"
                  onClick={() => setPieTab('status')}
                  className={pieTab === 'status' ? 'btn btn-primary btn-sm' : 'btn btn-secondary btn-sm'}
                >
                  選考ステータス別
                </button>
                <button
                  type="button"
                  onClick={() => setPieTab('jobType')}
                  className={pieTab === 'jobType' ? 'btn btn-primary btn-sm' : 'btn btn-secondary btn-sm'}
                >
                  志望職種別
                </button>
                <button
                  type="button"
                  onClick={() => setPieTab('offer')}
                  className={pieTab === 'offer' ? 'btn btn-primary btn-sm' : 'btn btn-secondary btn-sm'}
                >
                  内定率
                </button>
              </div>
              {pieTab === 'status' && (
                <PieChart
                  unit="社"
                  entries={statusOrder.map(status => ({
                    label: status,
                    value: stats.statusDistribution[status] ?? 0,
                    color: pieStatusColors[status] || '#94a3b8',
                  }))}
                />
              )}
              {pieTab === 'jobType' && (
                <PieChart
                  unit="社"
                  entries={Object.entries(stats.jobTypeDistribution)
                    .sort((a, b) => b[1] - a[1])
                    .map(([label, value], i) => ({
                      label,
                      value,
                      color: piePalette[i % piePalette.length],
                    }))}
                />
              )}
              {pieTab === 'offer' && (
                <PieChart
                  unit="名"
                  entries={[
                    { label: '内定', value: stats.offerCount, color: '#10b981' },
                    { label: '未内定', value: Math.max(stats.totalStudents - stats.offerCount, 0), color: '#94a3b8' },
                  ]}
                />
              )}
            </div>
          </div>
        </div>
      )}

      {/* 直近の選考 */}
      <div className="card">
        <div className="card-header">
          <h3 className="card-title">直近の選考（{UPCOMING_DAYS}日以内）({upcomingSelections.length}件)</h3>
        </div>
        <div className="card-body">
          {upcomingSelections.length === 0 ? (
            <p className="text-muted">直近{UPCOMING_DAYS}日以内に選考予定はありません</p>
          ) : (
            <div className="table-container">
              <table className="table">
                <thead>
                  <tr>
                    <th>学生名</th>
                    <th>企業名</th>
                    <th>ステータス</th>
                    <th>次回選考日</th>
                    <th>残り日数</th>
                  </tr>
                </thead>
                <tbody>
                  {upcomingSelections.map(selection => (
                    <tr key={selection.company_id}>
                      <td className="font-medium">
                        <Link
                          to={`/students/${selection.student_id}`}
                          className="text-blue-600 hover:text-blue-800 hover:underline dark:text-blue-400 dark:hover:text-blue-300"
                        >
                          {selection.student_name}
                        </Link>
                      </td>
                      <td>{selection.company_name}</td>
                      <td>
                        <StatusBadge status={selection.status} />
                      </td>
                      <td className="text-sm text-muted">
                        {formatSelectionDate(selection.next_selection_date)}
                      </td>
                      <td>
                        <DaysUntilBadge daysUntil={selection.days_until} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {/* 次回指導日 */}
      <div className="card">
        <div className="card-header">
          <h3 className="card-title">次回指導日（期限切れ・{UPCOMING_DAYS}日以内）({guidanceUpcoming.length}件)</h3>
        </div>
        <div className="card-body">
          {guidanceUpcoming.length === 0 ? (
            <p className="text-muted">期限切れ・直近{UPCOMING_DAYS}日以内に次回指導日はありません</p>
          ) : (
            <div className="table-container">
              <table className="table">
                <thead>
                  <tr>
                    <th>学生名</th>
                    <th>カテゴリ</th>
                    <th>次回指導日</th>
                    <th>残り日数</th>
                  </tr>
                </thead>
                <tbody>
                  {guidanceUpcoming.map(guidance => (
                    <tr key={guidance.student_id}>
                      <td className="font-medium">
                        <Link
                          to={`/students/${guidance.student_id}`}
                          className="text-blue-600 hover:text-blue-800 hover:underline dark:text-blue-400 dark:hover:text-blue-300"
                        >
                          {guidance.student_name}
                        </Link>
                      </td>
                      <td>{guidance.category}</td>
                      <td className="text-sm text-muted">
                        {formatSelectionDate(guidance.next_guidance_date)}
                      </td>
                      <td>
                        <GuidanceDaysBadge daysUntil={guidance.days_until} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {/* 停滞している学生 */}
      <div className="card">
        <div className="card-header">
          <h3 className="card-title">停滞している学生（{STALLED_DAYS}日以上活動なし）({stalledStudents.length}名)</h3>
        </div>
        <div className="card-body">
          {stalledStudents.length === 0 ? (
            <p className="text-muted">停滞している学生はいません</p>
          ) : (
            <div className="table-container">
              <table className="table">
                <thead>
                  <tr>
                    <th>学生名</th>
                    <th>最終活動日</th>
                    <th>経過日数</th>
                  </tr>
                </thead>
                <tbody>
                  {stalledStudents.map(student => (
                    <tr key={student.id}>
                      <td className="font-medium">
                        <Link
                          to={`/students/${student.id}`}
                          className="text-blue-600 hover:text-blue-800 hover:underline dark:text-blue-400 dark:hover:text-blue-300"
                        >
                          {student.name}
                        </Link>
                      </td>
                      <td className="text-sm text-muted">
                        {student.lastActivityDate ? new Date(student.lastActivityDate).toLocaleDateString('ja-JP') : '活動記録なし'}
                      </td>
                      <td>
                        {student.daysSinceActivity !== null ? `${student.daysSinceActivity}日` : '-'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {/* 学生名簿CSVインポート */}
      <div className="card">
        <div className="card-header">
          <h3 className="card-title">学生名簿CSVインポート</h3>
        </div>
        <div className="card-body space-y-4">
          <p className="text-sm text-muted">
            1行目に「学生名」の列があるCSVを取り込みます（CSVエクスポートしたファイルもそのまま使えます）。
            すでに同じ名前の学生がいる場合は重複としてスキップします。
          </p>
          <pre className="text-sm bg-slate-100 dark:bg-slate-800 rounded-lg p-3 overflow-x-auto">{'学生名\n山田 太郎\n佐藤 花子'}</pre>
          {importResult && (
            <div className="alert alert-success">
              取り込みました：追加 {importResult.added} 件、重複スキップ {importResult.skippedDuplicates} 件
              {importResult.errors.length > 0 && (
                <span>、エラー {importResult.errors.length} 件（{importResult.errors.map(e => `${e.row}行目`).join('、')}）</span>
              )}
            </div>
          )}
          {importError && (
            <div className="alert alert-danger">{importError}</div>
          )}
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <input
              type="file"
              accept=".csv,text/csv"
              aria-label="学生名簿CSVファイルを選択"
              onChange={(e) => {
                setImportFile(e.target.files?.[0] ?? null);
                setImportResult(null);
                setImportError(null);
              }}
              className="form-input"
            />
            <button
              type="button"
              onClick={handleImportCsv}
              disabled={!importFile || importing}
              className="btn btn-primary shrink-0 whitespace-nowrap disabled:opacity-50"
            >
              {importing ? '取り込み中...' : '📥 CSVを取り込む'}
            </button>
          </div>
        </div>
      </div>

      {/* 学生一覧 */}
      <div className="card">
        <div className="card-header">
          <h3 className="card-title">学生一覧 ({students.length}名)</h3>
        </div>
        <div className="card-body">
          <div className="table-container">
            <table className="table">
              <thead>
                <tr>
                  <th>学生名</th>
                  <th>応募企業数</th>
                  <th>最新ステータス</th>
                  <th>最終更新日</th>
                  <th>操作</th>
                </tr>
              </thead>
              <tbody>
                {students.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="text-center text-muted py-4">
                      学生データがありません
                    </td>
                  </tr>
                ) : (
                  students.map(student => {
                    const studentStatus = getStudentStatus(student);
                    const latestDate = student.companies
                      .map(c => c.created_at)
                      .filter((d): d is string => d !== null)
                      .reduce<string | undefined>((latest, d) =>
                        latest === undefined || d > latest ? d : latest, undefined);
                    
                    return (
                      <tr key={student.id}>
                        <td className="font-medium">
                          <Link 
                            to={`/students/${student.id}`}
                            className="text-blue-600 hover:text-blue-800 hover:underline dark:text-blue-400 dark:hover:text-blue-300"
                          >
                            {student.name}
                          </Link>
                        </td>
                        <td>{student.companies.length}</td>
                        <td>
                          <StatusBadge status={studentStatus} />
                        </td>
                        <td className="text-sm text-muted">
                          {latestDate ? new Date(latestDate).toLocaleDateString('ja-JP') : '-'}
                        </td>
                        <td>
                          <Link 
                            to={`/students/${student.id}`}
                            className="btn btn-sm btn-secondary"
                          >
                            詳細
                          </Link>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}

// 円グラフの色（ステータス別）
const pieStatusColors: Record<string, string> = {
  '未活動': '#94a3b8',
  '検討中': '#64748b',
  '応募済み': '#3b82f6',
  '書類選考': '#60a5fa',
  '一次面接': '#22c55e',
  '二次面接': '#16a34a',
  '最終面接': '#15803d',
  '内定': '#10b981',
  'お見送り': '#ef4444',
};

// 円グラフの色（志望職種別、順に使う）
const piePalette = ['#10b981', '#3b82f6', '#22c55e', '#a855f7', '#f59e0b', '#ef4444', '#06b6d4', '#ec4899', '#84cc16', '#f97316'];

// 円グラフ（SVG、ライブラリ不使用）
function PieChart({ entries, unit }: { entries: { label: string; value: number; color: string }[]; unit: string }) {
  const total = entries.reduce((sum, e) => sum + e.value, 0);
  const shown = entries.filter(e => e.value > 0);
  if (total === 0 || shown.length === 0) {
    return <p className="text-muted">データがありません</p>;
  }
  const cx = 100;
  const cy = 100;
  const r = 80;
  const slices = shown.map((e, i) => {
    const start = shown
      .slice(0, i)
      .reduce((sum, x) => sum + (x.value / total) * Math.PI * 2, 0);
    const sweep = (e.value / total) * Math.PI * 2;
    return { ...e, start, sweep };
  });

  function slicePath(start: number, sweep: number) {
    const x0 = cx + r * Math.sin(start);
    const y0 = cy - r * Math.cos(start);
    const x1 = cx + r * Math.sin(start + sweep);
    const y1 = cy - r * Math.cos(start + sweep);
    const largeArc = sweep > Math.PI ? 1 : 0;
    return `M ${cx} ${cy} L ${x0.toFixed(2)} ${y0.toFixed(2)} A ${r} ${r} 0 ${largeArc} 1 ${x1.toFixed(2)} ${y1.toFixed(2)} Z`;
  }

  return (
    <div className="flex flex-col items-center gap-4">
      <svg width="280" height="280" viewBox="0 0 200 200" role="img" aria-label="円グラフ">
        {slices.length === 1 ? (
          <>
            <circle cx={cx} cy={cy} r={r} fill={slices[0].color} />
            <text x={cx} y={cy} textAnchor="middle" dominantBaseline="central" fontSize="13" fontWeight="700" fill="#ffffff" style={{ paintOrder: 'stroke', stroke: 'rgba(0,0,0,0.25)', strokeWidth: 3 }}>
              100%
            </text>
          </>
        ) : (
          <>
            {slices.map(s => (
              <path
                key={s.label}
                d={slicePath(s.start, s.sweep)}
                fill={s.color}
                stroke="#ffffff"
                strokeWidth="2"
              />
            ))}
            {slices.map(s => {
              const pct = Math.round((s.value / total) * 100);
              if (pct < 5) return null;
              const mid = s.start + s.sweep / 2;
              const lr = r * 0.62;
              const x = cx + lr * Math.sin(mid);
              const y = cy - lr * Math.cos(mid);
              return (
                <text
                  key={s.label}
                  x={x.toFixed(2)}
                  y={y.toFixed(2)}
                  textAnchor="middle"
                  dominantBaseline="central"
                  fontSize="11"
                  fontWeight="700"
                  fill="#ffffff"
                  style={{ paintOrder: 'stroke', stroke: 'rgba(0,0,0,0.25)', strokeWidth: 3 }}
                >
                  {pct}%
                </text>
              );
            })}
          </>
        )}
      </svg>
      <ul className="flex flex-wrap justify-center gap-x-4 gap-y-1">
        {shown.map(e => (
          <li key={e.label} className="flex items-center gap-2 text-sm">
            <span className="inline-block w-3 h-3 rounded-full shrink-0" style={{ backgroundColor: e.color }} />
            <span>{e.label}</span>
            <span className="font-medium">{e.value}{unit}</span>
            <span className="text-muted">({Math.round((e.value / total) * 100)}%)</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

// 横棒グラフの1行（ラベル・棒・件数）
function BarRow({ label, value, max, colorClass }: { label: string; value: number; max: number; colorClass: string }) {
  const width = max > 0 ? Math.round((value / max) * 100) : 0;
  return (
    <div className="flex items-center gap-2 mb-2">
      <span className="w-24 shrink-0 text-sm">{label}</span>
      <div className="flex-1 bg-slate-100 dark:bg-slate-700 rounded-full h-4 overflow-hidden">
        <div className={`h-4 rounded-full ${colorClass}`} style={{ width: `${width}%` }} />
      </div>
      <span className="w-12 shrink-0 text-sm text-right font-medium">{value}社</span>
    </div>
  );
}

// 統計カードコンポーネント
function StatCard({ title, value, color }: { title: string; value: string | number; color: string }) {
  const colorClasses = {
    blue: 'bg-blue-50 border-blue-200 text-blue-600 dark:bg-blue-950 dark:border-blue-800 dark:text-blue-300',
    green: 'bg-green-50 border-green-200 text-green-600 dark:bg-green-950 dark:border-green-800 dark:text-green-300',
    emerald: 'bg-emerald-50 border-emerald-200 text-emerald-600 dark:bg-emerald-950 dark:border-emerald-800 dark:text-emerald-300',
    purple: 'bg-purple-50 border-purple-200 text-purple-600 dark:bg-purple-950 dark:border-purple-800 dark:text-purple-300',
    slate: 'bg-slate-50 border-slate-200 text-slate-600 dark:bg-slate-800 dark:border-slate-700 dark:text-slate-300',
  };
  
  const colorClass = colorClasses[color as keyof typeof colorClasses] || colorClasses.blue;
  
  return (
    <div className={`card ${colorClass}`}>
      <div className="card-header">
        <h4 className="text-sm font-medium text-muted">{title}</h4>
      </div>
      <div className="card-body">
        <p className="text-3xl font-bold">{value}</p>
      </div>
    </div>
  );
}
