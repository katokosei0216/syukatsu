import { apiGet } from './client';
import type { DashboardStats, StudentDashboardData, StalledStudent, DashboardFilter, SelectionStatus } from '../types';
import API from './endpoints';

// ダッシュボード統計情報を取得
export async function getDashboardStats(): Promise<DashboardStats> {
  return apiGet<DashboardStats>(API.DASHBOARD.STATS);
}

// ダッシュボード用学生一覧を取得
export async function getDashboardStudents(filter?: DashboardFilter): Promise<StudentDashboardData[]> {
  return apiGet<StudentDashboardData[]>(API.DASHBOARD.STUDENTS, filter);
}

// 停滞している学生の一覧を取得
export async function getStalledStudents(): Promise<StalledStudent[]> {
  return apiGet<StalledStudent[]>(API.DASHBOARD.STALLED);
}

// 直近選考アラートの日数（今日からこの日数以内に次回選考日がある企業を出す）
// types/index.ts と endpoints.ts はアカウント管理PRの変更ファイルのため、競合回避でここに定義する
export const UPCOMING_DAYS = 7;

// 直近の選考（ダッシュボード用）
// days_until: 次回選考日までの日数（カレンダー日数。今日なら0）
export interface UpcomingSelection {
  student_id: number;
  student_name: string;
  company_id: number;
  company_name: string;
  status: SelectionStatus;
  next_selection_date: string;
  days_until: number;
}

// 直近の選考の一覧を取得
export async function getUpcomingSelections(): Promise<UpcomingSelection[]> {
  return apiGet<UpcomingSelection[]>('/dashboard/upcoming');
}

// 次回指導日アラート（ダッシュボード用）
// days_until: 次回指導日までの日数（カレンダー日数。今日なら0、期限切れは負）
export interface GuidanceUpcoming {
  student_id: number;
  student_name: string;
  category: string;
  next_guidance_date: string;
  days_until: number;
}

// 次回指導日が期限切れ・直近の学生の一覧を取得
export async function getGuidanceUpcoming(): Promise<GuidanceUpcoming[]> {
  return apiGet<GuidanceUpcoming[]>('/dashboard/guidance-upcoming');
}
