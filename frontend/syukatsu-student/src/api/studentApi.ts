import {
  apiGet,
  apiPost,
  apiPut,
  apiDelete,
} from './client';

export const STATUSES = [
  '検討中',
  '応募済み',
  '書類選考',
  '一次面接',
  '二次面接',
  '最終面接',
  '内定',
  'お見送り',
] as const;

export type Status = typeof STATUSES[number];

export interface CompanyInput {
  company_name: string;
  job_type: string;
  status: Status;
}

export interface StudentCompany extends CompanyInput {
  id: number;
  student_id: number;
  next_selection_date: string | null;
}

export interface MemoInput {
  memo: string;
  next_selection_date: string;
}

export interface SelectionMemo {
  id: number;
  company_id: number;
  company_name: string;
  next_selection_date: string | null;
  memo: string;
  created_at: string;
}

export interface GuidanceMemo {
  id: number;
  category: string;
  memo: string;
  next_guidance_date: string | null;
  read_at: string | null;
  created_at: string;
}

type Saved = {
  id: number;
};

export const studentApi = {
  // 志望企業一覧取得
  companies: () =>
    apiGet<StudentCompany[]>(
      '/student/companies'
    ),

  // 志望企業登録
  createCompany: (data: CompanyInput) =>
    apiPost<Saved>(
      '/student/companies',
      data
    ),

  // 企業情報更新
  updateCompany: (
    id: number,
    data: CompanyInput
  ) =>
    apiPut<Saved>(
      `/student/companies/${id}`,
      data
    ),

  // 選考メモ一覧取得
  memos: () =>
    apiGet<SelectionMemo[]>(
      '/student/selection-memos'
    ),

  // 選考メモ登録
  createMemo: (
    companyId: number,
    data: MemoInput
  ) =>
    apiPost<Saved>(
      `/student/companies/${companyId}/selection-memos`,
      data
    ),

  // 選考メモ更新
  updateMemo: (
    id: number,
    data: MemoInput
  ) =>
    apiPut<Saved>(
      `/student/selection-memos/${id}`,
      data
    ),

  // 指導メモ一覧取得（閲覧のみ）
  guidanceMemos: () =>
    apiGet<GuidanceMemo[]>(
      '/student/guidance-memos'
    ),

  // 指導メモ既読化
  markGuidanceRead: (id: number) =>
    apiPut<Saved>(`/student/guidance-memos/${id}/read`),
  markAllGuidanceRead: () =>
    apiPut<{ updated: number }>('/student/guidance-memos/read-all'),

  // 選考メモ削除
  deleteMemo: (id: number) =>
    apiDelete<Saved>(
      `/student/selection-memos/${id}`
    ),
};