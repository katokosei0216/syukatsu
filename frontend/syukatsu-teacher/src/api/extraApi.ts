import { apiGet, apiPost, apiDelete, API_BASE_URL } from './client';
import { getToken } from '../auth/tokenStorage';

export interface SavedSearch { id: number; name: string; search: string; status: string; job_type: string; created_at: string; }
export interface SelectionReport {
  generated_at: string;
  totals: { students: number; companies: number; offer_students: number; inactive_students: number; offer_rate_percent: number };
  by_status: { status: string; count: number; students: number }[];
  by_job_type: { job_type: string; count: number; offers: number }[];
  per_student: { id: number; name: string; companies: number; offers: number; rejected: number }[];
}

export const listSavedSearches = () => apiGet<SavedSearch[]>('/extra/saved-searches');
export const createSavedSearch = (d: { name: string; search: string; status: string; job_type: string }) =>
  apiPost<{ id: number }>('/extra/saved-searches', d);
export const deleteSavedSearch = (id: number) => apiDelete<{ id: number }>(`/extra/saved-searches/${id}`);
export const getSelectionReport = () => apiGet<SelectionReport>('/extra/report');
export const importBackup = (data: unknown) =>
  apiPost<{ students: number; companies: number }>('/extra/backup/import', { ...(data as object), confirm: true });

async function download(path: string, filename: string) {
  const token = getToken();
  const r = await fetch(`${API_BASE_URL}${path}`, { headers: token ? { Authorization: `Bearer ${token}` } : {} });
  if (!r.ok) throw new Error('ダウンロードに失敗しました');
  const url = URL.createObjectURL(await r.blob());
  const a = document.createElement('a');
  a.href = url; a.download = filename;
  document.body.appendChild(a); a.click(); a.remove();
  URL.revokeObjectURL(url);
}
export const downloadReportCsv = () => download('/extra/report.csv', 'selection_report.csv');
export const downloadBackup = () => download('/extra/backup', 'syukatsu_backup.json');
