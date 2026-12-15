import { apiGet } from './client';
import type { Company } from '../types';
import API from './endpoints';
import { isSupabaseMode } from '../lib/supabase';
import { supabaseGetCompanies } from './supabaseData';

// 全企業一覧を取得（ステータスフィルター付き）
export async function getCompanies(status?: string): Promise<Company[]> {
  if (isSupabaseMode) return supabaseGetCompanies(status);
  const params: Record<string, unknown> = {};
  if (status) {
    params.status = status;
  }
  return apiGet<Company[]>(API.COMPANIES.LIST, params);
}
