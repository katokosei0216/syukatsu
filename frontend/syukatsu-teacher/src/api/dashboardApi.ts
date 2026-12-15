import { apiGet } from './client';
import type { DashboardStats, StudentDashboardData, StalledStudent, DashboardFilter } from '../types';
import API from './endpoints';
import { isSupabaseMode } from '../lib/supabase';
import {
  supabaseGetDashboardStats,
  supabaseGetDashboardStudents,
  supabaseGetGuidanceUpcoming,
  supabaseGetStalledStudents,
  supabaseGetUpcomingSelections,
} from './supabaseData';
import type { GuidanceUpcoming, UpcomingSelection } from './supabaseCompute';

// 直近の選考・次回指導日の型は supabaseCompute.ts で定義し、ここから再公開する
// （画面側の import 先を変えないため）
export type { GuidanceUpcoming, UpcomingSelection };

// ダッシュボード統計情報を取得
export async function getDashboardStats(): Promise<DashboardStats> {
  if (isSupabaseMode) return supabaseGetDashboardStats();
  return apiGet<DashboardStats>(API.DASHBOARD.STATS);
}

// ダッシュボード用学生一覧を取得
export async function getDashboardStudents(filter?: DashboardFilter): Promise<StudentDashboardData[]> {
  if (isSupabaseMode) return supabaseGetDashboardStudents(filter);
  return apiGet<StudentDashboardData[]>(API.DASHBOARD.STUDENTS, filter);
}

// 停滞している学生の一覧を取得
export async function getStalledStudents(): Promise<StalledStudent[]> {
  if (isSupabaseMode) return supabaseGetStalledStudents();
  return apiGet<StalledStudent[]>(API.DASHBOARD.STALLED);
}

// 直近選考アラートの日数（今日からこの日数以内に次回選考日がある企業を出す）
// types/index.ts と endpoints.ts はアカウント管理PRの変更ファイルのため、競合回避でここに定義する
export const UPCOMING_DAYS = 7;

// 直近の選考の一覧を取得
export async function getUpcomingSelections(): Promise<UpcomingSelection[]> {
  if (isSupabaseMode) return supabaseGetUpcomingSelections(UPCOMING_DAYS);
  return apiGet<UpcomingSelection[]>('/dashboard/upcoming');
}

// 次回指導日が期限切れ・直近の学生の一覧を取得
export async function getGuidanceUpcoming(): Promise<GuidanceUpcoming[]> {
  if (isSupabaseMode) return supabaseGetGuidanceUpcoming(UPCOMING_DAYS);
  return apiGet<GuidanceUpcoming[]>('/dashboard/guidance-upcoming');
}
