import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { isAxiosError } from 'axios';
import type { StudentDashboardData, DashboardStats, DashboardFilter, SelectionStatus, StalledStudent, GuidanceCategory } from '../types';
import { STALLED_DAYS, GUIDANCE_DEFAULT_CATEGORY } from '../types';
import { getDashboardStats, getDashboardStudents, getStalledStudents, getUpcomingSelections, getGuidanceUpcoming, UPCOMING_DAYS } from '../api/dashboardApi';
import type { UpcomingSelection, GuidanceUpcoming } from '../api/dashboardApi';
import { downloadCSV } from '../api/exportApi';
import { importStudentsCsv, createGuidanceMemo } from '../api/studentsApi';
import type { ImportStudentsResult } from '../api/studentsApi';
import GuidedTour, { type TourStep } from '../components/GuidedTour';
import SelectionCalendar from '../components/SelectionCalendar';
import { canResetDemoData, resetDemoData } from '../api/demoResetApi';
import { listSavedSearches, createSavedSearch, deleteSavedSearch, getSelectionReport, downloadReportCsv, downloadBackup, importBackup, type SavedSearch, type SelectionReport } from '../api/extraApi';
import { Button, ConfirmModal, Input, PromptModal, Select, Textarea } from '../components/ui';

// 発表用ガイドツアーの案内順（data-tour 属性の要素を順にハイライトする）
const TOUR_STEPS: TourStep[] = [
  {
    targetId: 'stats',
    tab: 'overview',
    title: 'クラス全体の状況',
    body: '総学生数・活動中・未活動・内定者・完了率が一目で分かります。',
  },
  {
    targetId: 'chart',
    tab: 'overview',
    title: 'クラス就活統計グラフ',
    body: '選考ステータス別・志望職種別・内定率をグラフで確認できます。円グラフはタブで切り替えられます。',
  },
  {
    targetId: 'alerts',
    tab: 'alerts',
    title: '直近の選考アラート',
    body: '7日以内に選考がある学生と企業が表示されます。学生名を押すと詳細に移動します。',
  },
  {
    targetId: 'calendar',
    tab: 'calendar',
    title: '選考カレンダー',
    body: '次回選考日を月カレンダーで確認できます。前月・次月への切り替えもできます。',
  },
  {
    targetId: 'stalled',
    tab: 'alerts',
    title: '要フォロー学生',
    body: '14日以上活動がない学生が表示されます。チェックして、まとめて指導メモを付けることもできます。',
  },
  {
    targetId: 'students',
    tab: 'students',
    title: '学生一覧',
    body: '検索やステータス絞り込みができます。学生名か「詳細」から、志望企業・選考メモ・指導メモ・タイムラインを見られます。',
  },
];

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

// タブ内のセクションカード
function SectionCard({ title, tourId, bodyClassName, children }: {
  title: string;
  tourId?: string;
  bodyClassName?: string;
  children: ReactNode;
}) {
  return (
    <div className="card" data-tour={tourId}>
      <h3 className="card-title">{title}</h3>
      <div className={bodyClassName ?? 'card-body'}>{children}</div>
    </div>
  );
}

type DashboardTab = 'overview' | 'students' | 'alerts' | 'calendar' | 'admin';

export default function DashboardPage() {
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [students, setStudents] = useState<StudentDashboardData[]>([]);
  const [stalledStudents, setStalledStudents] = useState<StalledStudent[]>([]);
  const [upcomingSelections, setUpcomingSelections] = useState<UpcomingSelection[]>([]);
  const [guidanceUpcoming, setGuidanceUpcoming] = useState<GuidanceUpcoming[]>([]);
  // 表示タブ（初期は概要で、統計とグラフがすぐ見える）
  const [activeTab, setActiveTab] = useState<DashboardTab>('overview');
  // 学生名簿CSVインポート
  const [importFile, setImportFile] = useState<File | null>(null);
  const [importing, setImporting] = useState(false);
  const [importResult, setImportResult] = useState<ImportStudentsResult | null>(null);
  const [importError, setImportError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<SelectionStatus | ''>('');
  const [search, setSearch] = useState('');
  const [jobType, setJobType] = useState('');
  const [savedSearches, setSavedSearches] = useState<SavedSearch[]>([]);
  const [report, setReport] = useState<SelectionReport | null>(null);
  const [extraMessage, setExtraMessage] = useState<string | null>(null);
  // 保存検索の名前入力モーダル／バックアップ復元の確認モーダル
  const [saveSearchOpen, setSaveSearchOpen] = useState(false);
  const [savingSearch, setSavingSearch] = useState(false);
  const [pendingRestoreFile, setPendingRestoreFile] = useState<File | null>(null);
  const [restoring, setRestoring] = useState(false);
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [pieTab, setPieTab] = useState<'status' | 'jobType' | 'offer'>('status');
  // 発表用ガイドツアー
  const [tourOpen, setTourOpen] = useState(false);
  // デモデータのリセット（公開デモのみ）
  const [resetConfirming, setResetConfirming] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [resetMessage, setResetMessage] = useState<string | null>(null);
  const [resetError, setResetError] = useState<string | null>(null);
  // 要フォロー学生への一括指導メモ
  const [bulkSelected, setBulkSelected] = useState<Set<number>>(new Set());
  const [bulkCategory, setBulkCategory] = useState<GuidanceCategory>(GUIDANCE_DEFAULT_CATEGORY);
  const [bulkMemo, setBulkMemo] = useState('');
  const [bulkNextDate, setBulkNextDate] = useState('');
  const [bulkConfirming, setBulkConfirming] = useState(false);
  const [bulkSending, setBulkSending] = useState(false);
  const [bulkResult, setBulkResult] = useState<string | null>(null);
  const [bulkError, setBulkError] = useState<string | null>(null);

  // 検索欄の入力から300ms待ってから検索語を更新する（1文字打つたびに通信しないため）
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(search);
    }, 300);
    return () => clearTimeout(timer);
  }, [search]);

  // 初回だけ全画面スピナーにする。再取得で画面ごと差し替えると、
  // 開いている保存検索モーダル等が消えてしまうため。
  const hasLoadedRef = useRef(false);
  const fetchData = useCallback(async () => {
    try {
      if (!hasLoadedRef.current) setLoading(true);
      setError(null);
      
      // 統計情報取得
      const statsData = await getDashboardStats();
      setStats(statsData);
      
      // フィルター適用
      const filterParams: DashboardFilter = {};
      if (filter) filterParams.status = filter;
      if (debouncedSearch) filterParams.search = debouncedSearch;
      if (jobType) filterParams.job_type = jobType;
      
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
      hasLoadedRef.current = true;
      setLoading(false);
    }
  }, [filter, debouncedSearch, jobType]);

  // データ取得は useEffect が本来の用途（画面表示時・フィルター変更時に外部からデータを取得する）
  // のため、set-state-in-effect の警告をここだけ無効化する
  useEffect(() => {
    // eslint-disable-next-line react/set-state-in-effect
    fetchData();
  }, [fetchData]);

  useEffect(() => { listSavedSearches().then(setSavedSearches).catch(() => undefined); }, []);

  async function handleSaveSearch(name: string) {
    if (savingSearch) return;
    setSavingSearch(true);
    try {
      await createSavedSearch({ name, search, status: filter, job_type: jobType });
      setSavedSearches(await listSavedSearches());
      setExtraMessage('検索条件を保存しました');
      setSaveSearchOpen(false);
    } catch { setExtraMessage('検索条件の保存に失敗しました'); setSaveSearchOpen(false); }
    finally { setSavingSearch(false); }
  }
  async function handleImportBackup() {
    if (!pendingRestoreFile || restoring) return;
    const file = pendingRestoreFile;
    setRestoring(true);
    try {
      const data = JSON.parse(await file.text());
      const r = await importBackup(data);
      setExtraMessage(`復元しました（学生${r.students}名・企業${r.companies}件）`);
      await fetchData();
    } catch { setExtraMessage('復元に失敗しました'); }
    finally { setRestoring(false); setPendingRestoreFile(null); }
  }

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

  // デモデータのリセット（公開デモのみ。画面内確認の後に実行する）
  async function handleResetDemoData() {
    if (resetting) return;
    try {
      setResetting(true);
      setResetMessage(null);
      setResetError(null);
      await resetDemoData();
      setResetConfirming(false);
      setResetMessage('デモデータを初期状態に戻しました。');
      // リセットで保存した検索も消えるため、チップ表示をすぐ空にして再取得する
      setSavedSearches([]);
      listSavedSearches().then(setSavedSearches).catch(() => undefined);
      await fetchData();
    } catch (err) {
      setResetError(err instanceof Error ? err.message : 'デモデータのリセットに失敗しました');
      console.error('Demo reset error:', err);
    } finally {
      setResetting(false);
    }
  }

  // 一括指導メモの対象チェック切り替え
  function toggleBulkSelected(studentId: number) {
    setBulkSelected((prev) => {
      const next = new Set(prev);
      if (next.has(studentId)) {
        next.delete(studentId);
      } else {
        next.add(studentId);
      }
      return next;
    });
    setBulkConfirming(false);
    setBulkResult(null);
    setBulkError(null);
  }

  // 要フォロー学生へ同じ指導メモを一括追加（学生ごとに既存APIを呼ぶ）
  async function handleBulkGuidanceMemo() {
    const targets = stalledStudents.filter((s) => bulkSelected.has(s.id));
    if (targets.length === 0 || bulkSending) return;
    if (!bulkMemo.trim()) {
      setBulkError('指導メモの本文を入力してください');
      return;
    }
    try {
      setBulkSending(true);
      setBulkResult(null);
      setBulkError(null);
      const results = await Promise.allSettled(
        targets.map((student) =>
          createGuidanceMemo(student.id, {
            category: bulkCategory,
            memo: bulkMemo.trim(),
            next_guidance_date: bulkNextDate,
          }),
        ),
      );
      const succeeded = results.filter((r) => r.status === 'fulfilled').length;
      const failed = results.length - succeeded;
      setBulkResult(
        failed === 0
          ? `${succeeded}名に指導メモを追加しました。`
          : `${succeeded}名に追加しました（${failed}名は失敗しました）。`,
      );
      setBulkConfirming(false);
      if (failed === 0) {
        setBulkMemo('');
        setBulkNextDate('');
        setBulkSelected(new Set());
      }
      await fetchData();
    } catch (err) {
      setBulkError('一括指導メモの追加に失敗しました');
      console.error('Bulk guidance memo error:', err);
    } finally {
      setBulkSending(false);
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

  // エラー表示（初回取得失敗時のみ全画面。再取得失敗でモーダルを消さない）
  if (error && !stats) {
    return (
      <div className="alert alert-danger">
        {error}
        <Button type="button" onClick={fetchData} className="btn btn-sm btn-secondary ml-4">
          再試行
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <h2 className="text-xl font-bold shrink-0">進捗ダッシュボード</h2>
        <div className="toolbar">
          <Input
            type="text"
            placeholder="学生名・企業名・職種を検索..."
            aria-label="学生名を検索"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="form-input"
          />
          <Select
            value={filter}
            onChange={(e) => handleFilterChange(e.target.value)}
            aria-label="ステータスでフィルター"
            className="form-select"
          >
            <option value="">すべてのステータス</option>
            {statusOrder.map(status => (
              <option key={status} value={status}>{status}</option>
            ))}
          </Select>
          <Input type="text" placeholder="職種で絞り込み" aria-label="職種で絞り込み" value={jobType}
            onChange={(e) => setJobType(e.target.value)} className="form-input" />
          <Button type="button" onClick={() => { setActiveTab('students'); fetchData(); }} className="btn btn-primary shrink-0 whitespace-nowrap">
            検索
          </Button>
          <Button type="button" onClick={() => setSaveSearchOpen(true)} className="btn btn-secondary shrink-0 whitespace-nowrap">
            ⭐ 検索を保存
          </Button>
          <Button type="button" onClick={handleDownloadCSV} className="btn btn-secondary shrink-0 whitespace-nowrap">
            📥 CSVエクスポート
          </Button>
          <Button type="button" onClick={() => setTourOpen(true)} className="btn btn-secondary shrink-0 whitespace-nowrap">
            ❓ 使い方
          </Button>
          {canResetDemoData && (
            <Button
              type="button"
              onClick={() => {
                setResetConfirming(true);
                setResetMessage(null);
                setResetError(null);
              }}
              className="btn btn-secondary shrink-0 whitespace-nowrap"
            >
              🔄 デモデータをリセット
            </Button>
          )}
        </div>
      </div>

      {/* デモデータのリセット確認・結果（公開デモのみ） */}
      {canResetDemoData && resetConfirming && (
        <div className="alert alert-warning">
          <p className="mb-2">
            デモデータを初期状態（学生12名・企業16件・選考メモ15件・指導メモ9件）に戻します。
            今の変更はすべて消えます。よろしいですか？
          </p>
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              onClick={handleResetDemoData}
              disabled={resetting}
              className="btn btn-sm btn-danger disabled:opacity-50"
            >
              {resetting ? 'リセット中...' : 'リセットする'}
            </Button>
            <Button
              type="button"
              onClick={() => setResetConfirming(false)}
              disabled={resetting}
              className="btn btn-sm btn-secondary disabled:opacity-50"
            >
              キャンセル
            </Button>
          </div>
        </div>
      )}
      {resetMessage && <div className="alert alert-success">{resetMessage}</div>}
      {resetError && <div className="alert alert-danger">{resetError}</div>}

      {tourOpen && (
        <GuidedTour steps={TOUR_STEPS} open={tourOpen} onClose={() => setTourOpen(false)}
          onStepChange={(step) => { if (step.tab) setActiveTab(step.tab as DashboardTab); }} />
      )}

      {savedSearches.length > 0 && (
        <div className="flex flex-wrap gap-2 items-center">
          <span className="text-sm">保存した検索:</span>
          {savedSearches.map((sv) => (
            <span key={sv.id} className="inline-flex items-center gap-1">
              <Button type="button" className="btn btn-sm btn-secondary" onClick={() => {
                setActiveTab('students');
                setSearch(sv.search); setJobType(sv.job_type);
                setFilter(isSelectionStatus(sv.status) ? sv.status : '');
              }}>{sv.name}</Button>
              <Button type="button" aria-label={`${sv.name}を削除`} className="btn btn-sm btn-secondary"
                onClick={async () => { await deleteSavedSearch(sv.id); setSavedSearches(await listSavedSearches()); }}>×</Button>
            </span>
          ))}
        </div>
      )}
      {extraMessage && <div className="alert alert-success">{extraMessage}</div>}
      {saveSearchOpen && (
        <PromptModal
          title="検索条件を保存"
          label="保存する検索条件の名前"
          placeholder="例: 内定者だけ"
          busy={savingSearch}
          onSubmit={handleSaveSearch}
          onCancel={() => setSaveSearchOpen(false)}
        />
      )}
      {pendingRestoreFile && (
        <ConfirmModal
          title="バックアップから復元"
          message="バックアップで現在の学生・企業・メモを置き換えます。よろしいですか？"
          confirmLabel="復元する"
          danger
          busy={restoring}
          onConfirm={handleImportBackup}
          onCancel={() => setPendingRestoreFile(null)}
        />
      )}

      {/* タブ切り替え */}
      <div role="tablist" aria-label="ダッシュボードの表示切り替え" className="flex gap-2 overflow-x-auto pb-1">
        {([
          { key: 'overview', label: '概要' },
          { key: 'students', label: `学生 (${students.length}名)` },
          { key: 'alerts', label: `アラート (${upcomingSelections.length + guidanceUpcoming.length + stalledStudents.length}件)` },
          { key: 'calendar', label: 'カレンダー' },
          { key: 'admin', label: '管理' },
        ] as { key: DashboardTab; label: string }[]).map((tab) => (
          <Button
            key={tab.key}
            type="button"
            role="tab"
            aria-selected={activeTab === tab.key}
            onClick={() => setActiveTab(tab.key)}
            className={`btn shrink-0 whitespace-nowrap ${activeTab === tab.key ? 'btn-primary' : 'btn-secondary'}`}
          >
            {tab.label}
          </Button>
        ))}
      </div>

      {activeTab === 'overview' && (
        <div className="space-y-6">
      {/* 統計情報 */}
      {stats && (
        <div className="stats-grid grid grid-cols-2 md:grid-cols-3 xl:grid-cols-5 gap-3 sm:gap-4" data-tour="stats">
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
        <SectionCard title="クラス就活統計" tourId="chart" bodyClassName="card-body space-y-6">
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
                <Button
                  type="button"
                  onClick={() => setPieTab('status')}
                  className={pieTab === 'status' ? 'btn btn-primary btn-sm' : 'btn btn-secondary btn-sm'}
                >
                  選考ステータス別
                </Button>
                <Button
                  type="button"
                  onClick={() => setPieTab('jobType')}
                  className={pieTab === 'jobType' ? 'btn btn-primary btn-sm' : 'btn btn-secondary btn-sm'}
                >
                  志望職種別
                </Button>
                <Button
                  type="button"
                  onClick={() => setPieTab('offer')}
                  className={pieTab === 'offer' ? 'btn btn-primary btn-sm' : 'btn btn-secondary btn-sm'}
                >
                  内定率
                </Button>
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
        </SectionCard>
      )}
        </div>
      )}

      {activeTab === 'students' && (
      <div className="card" data-tour="students">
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
      )}

      {activeTab === 'alerts' && (
        <div className="space-y-6">
      {/* 直近の選考 */}
      <SectionCard title={`直近の選考（${UPCOMING_DAYS}日以内）(${upcomingSelections.length}件)`} tourId="alerts">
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
      </SectionCard>

      {/* 次回指導日 */}
      <SectionCard title={`次回指導日（期限切れ・${UPCOMING_DAYS}日以内）(${guidanceUpcoming.length}件)`}>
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
      </SectionCard>

      {/* 停滞している学生 */}
      <SectionCard title={`停滞している学生（${STALLED_DAYS}日以上活動なし）(${stalledStudents.length}名)`} tourId="stalled">
          {stalledStudents.length === 0 ? (
            <p className="text-muted">停滞している学生はいません</p>
          ) : (
            <div className="table-container">
              <table className="table">
                <thead>
                  <tr>
                    <th>
                      <Input
                        type="checkbox"
                        aria-label="要フォロー学生を全員選択"
                        checked={stalledStudents.length > 0 && stalledStudents.every(s => bulkSelected.has(s.id))}
                        onChange={(e) => {
                          setBulkSelected(e.target.checked ? new Set(stalledStudents.map(s => s.id)) : new Set());
                          setBulkConfirming(false);
                        }}
                      />
                    </th>
                    <th>学生名</th>
                    <th>最終活動日</th>
                    <th>経過日数</th>
                  </tr>
                </thead>
                <tbody>
                  {stalledStudents.map(student => (
                    <tr key={student.id}>
                      <td>
                        <Input
                          type="checkbox"
                          aria-label={`${student.name}を一括指導メモの対象にする`}
                          checked={bulkSelected.has(student.id)}
                          onChange={() => toggleBulkSelected(student.id)}
                        />
                      </td>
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

          {/* 要フォロー学生への一括指導メモ */}
          {stalledStudents.length > 0 && (
            <div className="mt-4 space-y-3 border-t border-slate-200 pt-4 dark:border-slate-700">
              <h4 className="font-semibold">チェックした学生にまとめて指導メモを追加</h4>
              {bulkResult && <div className="alert alert-success">{bulkResult}</div>}
              {bulkError && <div className="alert alert-danger">{bulkError}</div>}
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="form-label" htmlFor="bulk-category">カテゴリ</label>
                  <Select
                    id="bulk-category"
                    value={bulkCategory}
                    onChange={(e) => setBulkCategory(e.target.value as GuidanceCategory)}
                    className="form-select"
                  >
                    {(['履歴書', '面接', 'ES', 'その他'] as GuidanceCategory[]).map(cat => (
                      <option key={cat} value={cat}>{cat}</option>
                    ))}
                  </Select>
                </div>
                <div>
                  <label className="form-label" htmlFor="bulk-next-date">次回指導日（任意）</label>
                  <Input
                    id="bulk-next-date"
                    type="date"
                    value={bulkNextDate}
                    onChange={(e) => setBulkNextDate(e.target.value)}
                    className="form-input"
                  />
                </div>
              </div>
              <div>
                <label className="form-label" htmlFor="bulk-memo">指導メモ本文</label>
                <Textarea
                  id="bulk-memo"
                  value={bulkMemo}
                  onChange={(e) => {
                    setBulkMemo(e.target.value);
                    setBulkConfirming(false);
                  }}
                  rows={3}
                  placeholder="例: 活動状況の確認のため、次回面談日程を連絡すること。"
                  className="form-textarea"
                />
              </div>
              {bulkConfirming ? (
                <div className="alert alert-warning">
                  <p className="mb-2">
                    選択中の{bulkSelected.size}名（
                    {stalledStudents.filter(s => bulkSelected.has(s.id)).map(s => s.name).join('、')}
                    ）に同じ指導メモを追加します。よろしいですか？
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <Button
                      type="button"
                      onClick={handleBulkGuidanceMemo}
                      disabled={bulkSending}
                      className="btn btn-sm btn-primary disabled:opacity-50"
                    >
                      {bulkSending ? '追加中...' : '追加する'}
                    </Button>
                    <Button
                      type="button"
                      onClick={() => setBulkConfirming(false)}
                      disabled={bulkSending}
                      className="btn btn-sm btn-secondary disabled:opacity-50"
                    >
                      キャンセル
                    </Button>
                  </div>
                </div>
              ) : (
                <Button
                  type="button"
                  onClick={() => {
                    if (!bulkMemo.trim()) {
                      setBulkError('指導メモの本文を入力してください');
                      return;
                    }
                    setBulkError(null);
                    setBulkResult(null);
                    setBulkConfirming(true);
                  }}
                  disabled={bulkSelected.size === 0 || bulkSending}
                  className="btn btn-primary disabled:opacity-50"
                >
                  選択中の{bulkSelected.size}名に一括追加
                </Button>
              )}
            </div>
          )}
      </SectionCard>
        </div>
      )}

      {activeTab === 'calendar' && (
      <SectionCard title="選考カレンダー" tourId="calendar">
        <SelectionCalendar embedded />
      </SectionCard>
      )}

      {activeTab === 'admin' && (
        <div className="space-y-6">
      <SectionCard title="選考結果レポート・バックアップ" bodyClassName="card-body space-y-3">
          <div className="flex flex-wrap gap-2">
            <Button type="button" className="btn btn-secondary" onClick={async () => setReport(await getSelectionReport())}>📊 レポートを表示</Button>
            <Button type="button" className="btn btn-secondary" onClick={() => downloadReportCsv().catch(() => setExtraMessage('レポートCSVに失敗しました'))}>レポートCSV</Button>
            <Button type="button" className="btn btn-secondary" onClick={() => downloadBackup().catch(() => setExtraMessage('バックアップに失敗しました'))}>💾 バックアップ(JSON)</Button>
            <label className="btn btn-secondary cursor-pointer">
              復元(JSON)
              <Input type="file" accept="application/json" className="hidden"
                onChange={(e) => { const f = e.target.files?.[0]; if (f) setPendingRestoreFile(f); e.target.value = ''; }} />
            </label>
          </div>
          {report && (
            <div className="text-sm space-y-1 break-words">
              <p>学生{report.totals.students}名・企業{report.totals.companies}件・内定者{report.totals.offer_students}名・内定率{report.totals.offer_rate_percent}%・未活動{report.totals.inactive_students}名</p>
              <p>ステータス別: {report.by_status.map((x) => `${x.status} ${x.count}件`).join(' / ') || 'なし'}</p>
              <p>職種別: {report.by_job_type.map((x) => `${x.job_type} ${x.count}件(内定${x.offers})`).join(' / ') || 'なし'}</p>
            </div>
          )}
      </SectionCard>

      {/* 学生名簿CSVインポート */}
      <SectionCard title="学生名簿CSVインポート" bodyClassName="card-body space-y-4">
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
            <Input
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
            <Button
              type="button"
              onClick={handleImportCsv}
              disabled={!importFile || importing}
              className="btn btn-primary shrink-0 whitespace-nowrap disabled:opacity-50"
            >
              {importing ? '取り込み中...' : '📥 CSVを取り込む'}
            </Button>
          </div>
      </SectionCard>
        </div>
      )}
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
      <svg className="h-auto max-w-full" width="280" height="280" viewBox="0 0 200 200" role="img" aria-label="円グラフ">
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
      <span className="w-20 shrink-0 break-words text-sm sm:w-24">{label}</span>
      <div className="flex-1 bg-slate-100 dark:bg-slate-700 rounded-full h-4 overflow-hidden">
        <div className={`h-4 rounded-full ${colorClass}`} style={{ width: `${width}%` }} />
      </div>
      <span className="w-10 shrink-0 text-sm text-right font-medium sm:w-12">{value}社</span>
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
