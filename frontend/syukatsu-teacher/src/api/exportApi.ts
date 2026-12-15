import API from './endpoints';
import { API_BASE_URL } from './client';
import { getToken } from '../auth/tokenStorage';
import { isSupabaseMode } from '../lib/supabase';
import { supabaseBuildExportCsv } from './supabaseData';

// CSVをダウンロードする。
// Supabaseモード: 読んだデータをフロントでCSV化してダウンロードする。
// Expressモード: GET /api/export/csv を認証トークン付きで取得して
//   ダウンロードする（aタグ直リンクではトークンを付けられないため）。
export async function downloadCSV(filter?: { status?: string; search?: string }) {
  let csvContent: string;
  if (isSupabaseMode) {
    csvContent = await supabaseBuildExportCsv(filter);
  } else {
    const params = new URLSearchParams();
    if (filter?.status) {
      params.append('status', filter.status);
    }
    if (filter?.search) {
      params.append('search', filter.search);
    }
    const token = getToken();
    const response = await fetch(`${API_BASE_URL}${API.EXPORT.CSV}?${params.toString()}`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    if (!response.ok) {
      throw new Error('CSVエクスポートに失敗しました');
    }
    csvContent = await response.text();
  }

  const blob = new Blob([csvContent], { type: 'text/csv; charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = 'students_export.csv';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
