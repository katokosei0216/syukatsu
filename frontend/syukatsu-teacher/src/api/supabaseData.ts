// Supabaseモード（公開デモ）のデータ取得・更新。
//
// 既存API層（dashboardApi / studentsApi / companiesApi / exportApi）の
// 関数シグネチャはそのままに、内部でここへ分岐する。
// 集計・アラートの計算は supabaseCompute.ts（純粋関数）に任せる。
// データの見える範囲は Supabase 側の RLS が決める
// （教員は全部、学生は自分の分だけ、未ログインは何も見えない）。

import { getSupabase } from '../lib/supabase';
import type {
  Company,
  DashboardFilter,
  DashboardStats,
  GuidanceMemo,
  SelectionMemoWithCompany,
  StalledStudent,
  Student,
  StudentDashboardData,
} from '../types';
import {
  buildCompanies,
  buildExportCsv,
  computeDashboardStats,
  computeDashboardStudents,
  computeGuidanceUpcoming,
  computeStalledStudents,
  computeUpcomingSelections,
  planStudentImport,
  sortGuidanceMemos,
  toGuidanceMemo,
  toSelectionMemoWithCompany,
  toStudent,
  type CompanyRow,
  type GuidanceMemoRow,
  type GuidanceUpcoming,
  type ImportStudentsResult,
  type SelectionMemoRow,
  type StudentRow,
  type UpcomingSelection,
} from './supabaseCompute';

// Supabase の1回の取得上限（既定1000件）に当たらないよう、
// ページングして全件読む。デモ規模では通常1回で終わる。
const PAGE_SIZE = 1000;

async function fetchAllRows<T>(table: string, columns: string): Promise<T[]> {
  const supabase = getSupabase();
  const rows: T[] = [];
  for (let from = 0; ; from += PAGE_SIZE) {
    const { data, error } = await supabase
      .from(table)
      .select(columns)
      .order('id', { ascending: true })
      .range(from, from + PAGE_SIZE - 1);
    if (error) throw new Error(error.message);
    const page = (data ?? []) as T[];
    rows.push(...page);
    if (page.length < PAGE_SIZE) break;
  }
  return rows;
}

function fetchStudents(): Promise<StudentRow[]> {
  return fetchAllRows<StudentRow>('students', 'id, name, created_at');
}

function fetchCompanies(): Promise<CompanyRow[]> {
  return fetchAllRows<CompanyRow>(
    'companies',
    'id, student_id, company_name, job_type, status, created_at',
  );
}

function fetchSelectionMemos(): Promise<SelectionMemoRow[]> {
  return fetchAllRows<SelectionMemoRow>(
    'selection_memos',
    'id, company_id, next_selection_date, memo, created_at',
  );
}

function fetchGuidanceMemos(): Promise<GuidanceMemoRow[]> {
  return fetchAllRows<GuidanceMemoRow>(
    'guidance_memos',
    'id, student_id, category, memo, next_guidance_date, created_at',
  );
}

// ---- ダッシュボード ----

export async function supabaseGetDashboardStats(): Promise<DashboardStats> {
  const [students, companies] = await Promise.all([fetchStudents(), fetchCompanies()]);
  return computeDashboardStats(students, companies);
}

export async function supabaseGetDashboardStudents(
  filter?: DashboardFilter,
): Promise<StudentDashboardData[]> {
  const [students, companies, selectionMemos] = await Promise.all([
    fetchStudents(),
    fetchCompanies(),
    fetchSelectionMemos(),
  ]);
  return computeDashboardStudents(students, companies, selectionMemos, filter);
}

export async function supabaseGetStalledStudents(): Promise<StalledStudent[]> {
  const [students, companies, selectionMemos, guidanceMemos] = await Promise.all([
    fetchStudents(),
    fetchCompanies(),
    fetchSelectionMemos(),
    fetchGuidanceMemos(),
  ]);
  return computeStalledStudents(students, companies, selectionMemos, guidanceMemos);
}

export async function supabaseGetUpcomingSelections(days: number): Promise<UpcomingSelection[]> {
  const [students, companies, selectionMemos] = await Promise.all([
    fetchStudents(),
    fetchCompanies(),
    fetchSelectionMemos(),
  ]);
  return computeUpcomingSelections(students, companies, selectionMemos, days);
}

export async function supabaseGetGuidanceUpcoming(days: number): Promise<GuidanceUpcoming[]> {
  const [students, guidanceMemos] = await Promise.all([
    fetchStudents(),
    fetchGuidanceMemos(),
  ]);
  return computeGuidanceUpcoming(students, guidanceMemos, days);
}

// ---- 企業一覧 ----

export async function supabaseGetCompanies(status?: string): Promise<Company[]> {
  const [companies, selectionMemos, students] = await Promise.all([
    fetchCompanies(),
    fetchSelectionMemos(),
    fetchStudents(),
  ]);
  const studentNameById = new Map(students.map((s) => [s.id, s.name]));
  const all = buildCompanies(companies, selectionMemos, studentNameById);
  return status ? all.filter((c) => c.status === status) : all;
}

// ---- 学生 ----

export async function supabaseGetStudents(): Promise<Student[]> {
  const students = await fetchStudents();
  return students.map(toStudent);
}

export async function supabaseGetStudent(studentId: number): Promise<Student> {
  const { data, error } = await getSupabase()
    .from('students')
    .select('id, name, created_at')
    .eq('id', studentId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) throw new Error('学生が見つかりません');
  return toStudent(data as StudentRow);
}

async function fetchStudentCompanyRows(studentId: number): Promise<CompanyRow[]> {
  const { data, error } = await getSupabase()
    .from('companies')
    .select('id, student_id, company_name, job_type, status, created_at')
    .eq('student_id', studentId)
    .order('id', { ascending: true });
  if (error) throw new Error(error.message);
  return (data ?? []) as CompanyRow[];
}

export async function supabaseGetStudentCompanies(studentId: number): Promise<Company[]> {
  const companyRows = await fetchStudentCompanyRows(studentId);
  if (companyRows.length === 0) return [];
  const { data, error } = await getSupabase()
    .from('selection_memos')
    .select('id, company_id, next_selection_date, memo, created_at')
    .in('company_id', companyRows.map((c) => c.id));
  if (error) throw new Error(error.message);
  return buildCompanies(companyRows, (data ?? []) as SelectionMemoRow[]);
}

export async function supabaseGetStudentSelectionMemos(
  studentId: number,
): Promise<SelectionMemoWithCompany[]> {
  const companyRows = await fetchStudentCompanyRows(studentId);
  if (companyRows.length === 0) return [];
  const { data, error } = await getSupabase()
    .from('selection_memos')
    .select('id, company_id, next_selection_date, memo, created_at')
    .in('company_id', companyRows.map((c) => c.id))
    .order('created_at', { ascending: false })
    .order('id', { ascending: false });
  if (error) throw new Error(error.message);
  const companyById = new Map(companyRows.map((c) => [c.id, c]));
  return ((data ?? []) as SelectionMemoRow[])
    .flatMap((row) => {
      const company = companyById.get(row.company_id);
      return company ? [toSelectionMemoWithCompany(row, company)] : [];
    });
}

// ---- 指導メモ ----

export async function supabaseGetStudentGuidanceMemos(
  studentId: number,
): Promise<GuidanceMemo[]> {
  const { data, error } = await getSupabase()
    .from('guidance_memos')
    .select('id, student_id, category, memo, next_guidance_date, created_at')
    .eq('student_id', studentId)
    .order('created_at', { ascending: false })
    .order('id', { ascending: false });
  if (error) throw new Error(error.message);
  return sortGuidanceMemos(((data ?? []) as GuidanceMemoRow[]).map(toGuidanceMemo));
}

export async function supabaseCreateGuidanceMemo(
  studentId: number,
  data: { category: string; memo: string; next_guidance_date: string },
): Promise<GuidanceMemo> {
  const { data: inserted, error } = await getSupabase()
    .from('guidance_memos')
    .insert({
      student_id: studentId,
      category: data.category,
      memo: data.memo,
      // 空文字は date 型に入れられないので null にする
      next_guidance_date: data.next_guidance_date || null,
    })
    .select('id, student_id, category, memo, next_guidance_date, created_at')
    .single();
  if (error) throw new Error(error.message);
  return toGuidanceMemo(inserted as GuidanceMemoRow);
}

export async function supabaseUpdateGuidanceMemo(
  memoId: number,
  data: { category: string; memo: string; next_guidance_date: string },
): Promise<GuidanceMemo> {
  const { data: updated, error } = await getSupabase()
    .from('guidance_memos')
    .update({
      category: data.category,
      memo: data.memo,
      next_guidance_date: data.next_guidance_date || null,
    })
    .eq('id', memoId)
    .select('id, student_id, category, memo, next_guidance_date, created_at')
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!updated) throw new Error('メモが見つかりません');
  return toGuidanceMemo(updated as GuidanceMemoRow);
}

export async function supabaseDeleteGuidanceMemo(memoId: number): Promise<void> {
  const { data, error } = await getSupabase()
    .from('guidance_memos')
    .delete()
    .eq('id', memoId)
    .select('id');
  if (error) throw new Error(error.message);
  if (!data || data.length === 0) throw new Error('メモが見つかりません');
}

// ---- CSV ----

export async function supabaseImportStudentsCsv(csv: string): Promise<ImportStudentsResult> {
  const students = await fetchStudents();
  const existingNames = new Set(students.map((s) => s.name.trim()));
  const { namesToAdd, result } = planStudentImport(csv, existingNames);
  if (namesToAdd.length > 0) {
    const { error } = await getSupabase()
      .from('students')
      .insert(namesToAdd.map((name) => ({ name })));
    if (error) throw new Error(error.message);
  }
  return result;
}

export async function supabaseBuildExportCsv(filter?: {
  status?: string;
  search?: string;
}): Promise<string> {
  const [students, companies, selectionMemos] = await Promise.all([
    fetchStudents(),
    fetchCompanies(),
    fetchSelectionMemos(),
  ]);
  return buildExportCsv(students, companies, selectionMemos, filter);
}
