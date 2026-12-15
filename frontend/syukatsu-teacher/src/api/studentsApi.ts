import { apiGet, apiPost, apiPut, apiDelete } from './client';
import type { Student, Company, GuidanceMemo, SelectionMemoWithCompany } from '../types';
import API from './endpoints';
import { isSupabaseMode } from '../lib/supabase';
import {
  supabaseCreateGuidanceMemo,
  supabaseDeleteGuidanceMemo,
  supabaseGetStudent,
  supabaseGetStudentCompanies,
  supabaseGetStudentGuidanceMemos,
  supabaseGetStudentSelectionMemos,
  supabaseGetStudents,
  supabaseImportStudentsCsv,
  supabaseUpdateGuidanceMemo,
} from './supabaseData';
import type { ImportStudentsResult } from './supabaseCompute';

// 学生名簿CSVインポートの結果の型は supabaseCompute.ts で定義し、
// ここから再公開する（画面側の import 先を変えないため）
export type { ImportStudentsResult };

// 学生一覧を取得
export async function getStudents(): Promise<Student[]> {
  if (isSupabaseMode) return supabaseGetStudents();
  return apiGet<Student[]>(API.STUDENTS.LIST);
}

// 学生名簿CSVを取り込む（CSVファイルの中身をそのまま送る）
export async function importStudentsCsv(csv: string): Promise<ImportStudentsResult> {
  if (isSupabaseMode) return supabaseImportStudentsCsv(csv);
  return apiPost<ImportStudentsResult>('/students/import', { csv });
}

// 学生詳細を取得
export async function getStudent(studentId: number): Promise<Student> {
  if (isSupabaseMode) return supabaseGetStudent(studentId);
  return apiGet<Student>(API.STUDENTS.DETAIL(studentId));
}

// 学生の応募企業一覧を取得
export async function getStudentCompanies(studentId: number): Promise<Company[]> {
  if (isSupabaseMode) return supabaseGetStudentCompanies(studentId);
  return apiGet<Company[]>(API.STUDENTS.COMPANIES(studentId));
}

// 学生の選考メモ一覧を取得
export async function getStudentSelectionMemos(studentId: number): Promise<SelectionMemoWithCompany[]> {
  if (isSupabaseMode) return supabaseGetStudentSelectionMemos(studentId);
  return apiGet<SelectionMemoWithCompany[]>(API.STUDENTS.SELECTION_MEMOS(studentId));
}

// 学生の指導メモ一覧を取得
export async function getStudentGuidanceMemos(studentId: number): Promise<GuidanceMemo[]> {
  if (isSupabaseMode) return supabaseGetStudentGuidanceMemos(studentId);
  return apiGet<GuidanceMemo[]>(API.GUIDANCE.LIST(studentId));
}

// 新しい指導メモを作成
export async function createGuidanceMemo(
  studentId: number,
  data: { category: string; memo: string; next_guidance_date: string }
): Promise<GuidanceMemo> {
  if (isSupabaseMode) return supabaseCreateGuidanceMemo(studentId, data);
  return apiPost<GuidanceMemo>(API.GUIDANCE.CREATE(studentId), data);
}

// 指導メモを更新
export async function updateGuidanceMemo(
  memoId: number,
  data: { category: string; memo: string; next_guidance_date: string }
): Promise<GuidanceMemo> {
  if (isSupabaseMode) return supabaseUpdateGuidanceMemo(memoId, data);
  return apiPut<GuidanceMemo>(API.GUIDANCE.UPDATE(memoId), data);
}

// 指導メモを削除
export async function deleteGuidanceMemo(memoId: number): Promise<void> {
  if (isSupabaseMode) return supabaseDeleteGuidanceMemo(memoId);
  return apiDelete<void>(API.GUIDANCE.DELETE(memoId));
}
