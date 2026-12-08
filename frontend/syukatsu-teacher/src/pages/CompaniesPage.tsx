import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import type { Company, SelectionStatus } from '../types';
import { apiGet } from '../api/client';
import API from '../api/endpoints';

// フィルターの選択肢（検討中→お見送りの順）
const filterStatuses: SelectionStatus[] = ['検討中', '応募済み', '書類選考', '一次面接', '二次面接', '最終面接', '内定', 'お見送り'];

// 統計表の列の順番（内定→お見送り）
const tableStatuses: SelectionStatus[] = ['内定', '最終面接', '二次面接', '一次面接', '書類選考', '応募済み', '検討中', 'お見送り'];

// 文字列が SelectionStatus のどれかかを判定する（select の onChange 用）
function isSelectionStatus(value: string): value is SelectionStatus {
  return filterStatuses.some((status) => status === value);
}

export default function CompaniesPage() {
  const [companies, setCompanies] = useState<Company[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<SelectionStatus | ''>('');

  const fetchCompanies = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      
      const params: Record<string, unknown> = {};
      if (statusFilter) {
        params.status = statusFilter;
      }
      
      const data = await apiGet<Company[]>(API.COMPANIES.LIST, params);
      setCompanies(data);
      
    } catch (err) {
      setError('企業データの取得に失敗しました');
      console.error('Companies fetch error:', err);
    } finally {
      setLoading(false);
    }
  }, [statusFilter]);

  // ステータスフィルターの変更（select の値は文字列なので、型ガードで確認してから入れる）
  function handleStatusFilterChange(value: string) {
    if (value === '' || isSelectionStatus(value)) {
      setStatusFilter(value);
    }
  }

  // データ取得は useEffect が本来の用途（画面表示時・フィルター変更時に外部からデータを取得する）
  // のため、set-state-in-effect の警告をここだけ無効化する
  useEffect(() => {
    // eslint-disable-next-line react/set-state-in-effect
    fetchCompanies();
  }, [fetchCompanies]);

  // 企業ごとの応募数を集計
  function getCompanyStats() {
    const companyMap = new Map<string, { count: number; statuses: Record<SelectionStatus, number> }>();
    
    companies.forEach(company => {
      const key = `${company.company_name} (${company.job_type})`;
      if (!companyMap.has(key)) {
        companyMap.set(key, { 
          count: 0, 
          statuses: {
            '未活動': 0, '検討中': 0, '応募済み': 0, '書類選考': 0, 
            '一次面接': 0, '二次面接': 0, '最終面接': 0,
            '内定': 0, 'お見送り': 0
          }
        });
      }
      
      const entry = companyMap.get(key)!;
      entry.count++;
      entry.statuses[company.status]++;
    });
    
    return Array.from(companyMap.entries()).map(([key, value]) => ({
      key,
      ...value
    }));
  }

  const companyStats = getCompanyStats();

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-500"></div>
        <span className="ml-2">読み込み中...</span>
      </div>
    );
  }

  if (error) {
    return (
      <div className="alert alert-danger">
        {error}
        <button type="button" onClick={fetchCompanies} className="btn btn-sm btn-secondary ml-4">
          再試行
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap justify-between items-center gap-2">
        <h2 className="text-xl font-bold">企業別応募状況</h2>
        <Link to="/" className="btn btn-secondary shrink-0 whitespace-nowrap">
          ← ダッシュボードに戻る
        </Link>
      </div>

      {/* フィルター */}
      <div className="card">
        <div className="card-body">
          <label className="form-label">ステータスでフィルター</label>
          <div className="max-w-xs">
            <select
              value={statusFilter}
              onChange={(e) => handleStatusFilterChange(e.target.value)}
              className="form-select"
            >
              <option value="">すべてのステータス</option>
              {filterStatuses.map(status => (
                <option key={status} value={status}>{status}</option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* 企業別集計 */}
      <div className="card">
        <div className="card-header">
          <h3 className="card-title">企業別統計 ({companyStats.length}企業)</h3>
        </div>
        <div className="card-body">
          <div className="table-container">
            <table className="table">
              <thead>
                <tr>
                  <th>企業名・職種</th>
                  <th>応募数</th>
                  {tableStatuses.map(status => (
                    <th key={status} className="text-center">{status}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {companyStats.length === 0 ? (
                  <tr>
                    <td colSpan={10} className="text-center text-muted py-4">
                      データがありません
                    </td>
                  </tr>
                ) : (
                  companyStats.map(stat => (
                    <tr key={stat.key}>
                      <td className="font-medium">{stat.key}</td>
                      <td className="text-center font-semibold">{stat.count}</td>
                      {tableStatuses.map(status => (
                        <td key={status} className="text-center">
                          {stat.statuses[status] > 0 && (
                            <span className="px-2 py-1 rounded-full text-xs bg-blue-50 dark:bg-blue-900/60 dark:text-blue-200">{stat.statuses[status]}</span>
                          )}
                        </td>
                      ))}
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* 全応募企業一覧 */}
      <div className="card">
        <div className="card-header">
          <h3 className="card-title">全応募企業一覧 ({companies.length}件)</h3>
        </div>
        <div className="card-body">
          <div className="table-container">
            <table className="table">
              <thead>
                <tr>
                  <th>学生ID</th>
                  <th>学生名</th>
                  <th>企業名</th>
                  <th>職種</th>
                  <th>ステータス</th>
                  <th>次回選考日</th>
                  <th>登録日</th>
                </tr>
              </thead>
              <tbody>
                {companies.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="text-center text-muted py-4">
                      応募企業がありません
                    </td>
                  </tr>
                ) : (
                  companies.map(company => (
                    <tr key={company.id}>
                      <td>{company.student_id}</td>
                      <td>
                        <Link 
                          to={`/students/${company.student_id}`}
                          className="text-blue-600 hover:text-blue-800 dark:text-blue-400 dark:hover:text-blue-300"
                        >
                          学生{company.student_id}
                        </Link>
                      </td>
                      <td className="font-medium">{company.company_name}</td>
                      <td>{company.job_type}</td>
                      <td>
                        <span className={`px-2 py-1 rounded-full text-xs font-medium status-badge ${company.status}`}>
                          {company.status}
                        </span>
                      </td>
                      <td className="text-sm">
                        {company.next_selection_date || '-'}
                      </td>
                      <td className="text-sm text-muted">
                        {company.created_at ? new Date(company.created_at).toLocaleDateString('ja-JP') : '-'}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
