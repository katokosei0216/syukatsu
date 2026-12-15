import type {
  Company,
  GuidanceMemo,
  SelectionMemo,
  StudentHomeData,
} from '../types';
import { getSupabaseClient } from '../lib/supabase';

// ============================================================
// 生徒用トップのデータ取得（Supabaseモードのみ）
//
// RLS により、ログイン中の生徒は自分のデータしか読めない:
// - companies: 自分の企業のみ
// - selection_memos: 自分の企業に付いたメモのみ
// - guidance_memos: 自分の指導メモのみ（閲覧のみ・書き込み不可）
// student_id での絞り込みも併せて行うが、本当の防御は RLS 側。
// Expressモードではこのファイルは使わない（トップは準備中表示）。
// ============================================================

// selection_memos の行（企業名は companies 側から付け足す）
interface SelectionMemoRow {
  id: number;
  company_id: number;
  next_selection_date: string | null;
  memo: string;
  created_at: string;
}

export async function fetchStudentHomeData(
  studentId: number,
): Promise<StudentHomeData> {
  const client = getSupabaseClient();

  const [companiesResult, guidanceResult] = await Promise.all([
    client
      .from('companies')
      .select('id, company_name, job_type, status, created_at')
      .eq('student_id', studentId)
      .order('created_at', { ascending: false }),
    client
      .from('guidance_memos')
      .select('id, category, memo, next_guidance_date, created_at')
      .eq('student_id', studentId)
      .order('created_at', { ascending: false }),
  ]);

  if (companiesResult.error) {
    throw companiesResult.error;
  }
  if (guidanceResult.error) {
    throw guidanceResult.error;
  }

  const companies = (companiesResult.data ?? []) as Company[];
  const guidanceMemos = (guidanceResult.data ?? []) as GuidanceMemo[];

  // 選考メモは自分の企業に付いたものだけを取る（RLSでも制限される）。
  // 企業が1件も無ければ問い合わせ自体をしない。
  let selectionMemos: SelectionMemo[] = [];
  if (companies.length > 0) {
    const companyNameById = new Map(
      companies.map((company) => [company.id, company.company_name]),
    );
    const memosResult = await client
      .from('selection_memos')
      .select('id, company_id, next_selection_date, memo, created_at')
      .in(
        'company_id',
        companies.map((company) => company.id),
      )
      .order('created_at', { ascending: false });
    if (memosResult.error) {
      throw memosResult.error;
    }
    selectionMemos = ((memosResult.data ?? []) as SelectionMemoRow[]).map(
      (memo) => ({
        ...memo,
        company_name: companyNameById.get(memo.company_id) ?? '',
      }),
    );
  }

  return { companies, selectionMemos, guidanceMemos };
}
