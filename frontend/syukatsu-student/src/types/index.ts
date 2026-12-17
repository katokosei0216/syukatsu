// ログイン（認証）関連
export type UserRole = 'admin' | 'teacher' | 'student';

export interface AuthUser {
  // Expressモードでは users.id（数値）、
  // Supabaseモードでは auth.users.id の uuid（文字列）
  id: number | string;
  email: string;
  name: string;
  role: UserRole;
  student_id: number | null;
}

export interface LoginRequest {
  email: string;
  password: string;
  // ログイン入口（教員／生徒）。デモ用「適当なメアドでも入れる」判定にだけ使う
  role?: Exclude<UserRole, 'admin'>;
}

// POST /api/auth/login が返す形（ApiResponse の data の中身）
export interface LoginResponse {
  token: string;
  user: AuthUser;
}

// PUT /api/auth/password のリクエスト
export interface ChangePasswordRequest {
  currentPassword: string;
  newPassword: string;
}

// PUT /api/auth/password が返す形（ApiResponse の data の中身）
export interface ChangePasswordResponse {
  message: string;
}

// ============================================================
// 生徒用トップで表示するデータ（Supabaseモードのみ）
// 列名・型は Supabase のスキーマ（schema.sql）に合わせている。
// 日付は date 型で null 可（未定）、created_at は timestamptz。
// ============================================================

// companies.status の値（スキーマの check 制約と同じ）
export type CompanyStatus =
  | '検討中'
  | '応募済み'
  | '書類選考'
  | '一次面接'
  | '二次面接'
  | '最終面接'
  | '内定'
  | 'お見送り';

// 志望企業（companies）
export interface Company {
  id: number;
  company_name: string;
  job_type: string;
  status: CompanyStatus;
  created_at: string;
}

// 選考メモ（selection_memos）。企業名は表示用に付け足す。
export interface SelectionMemo {
  id: number;
  company_id: number;
  company_name: string;
  next_selection_date: string | null;
  memo: string;
  created_at: string;
}

// 指導メモ（guidance_memos）。生徒は閲覧のみ（RLS）。
export interface GuidanceMemo {
  id: number;
  category: string;
  memo: string;
  next_guidance_date: string | null;
  created_at: string;
}

// 生徒用トップの表示データ一式
export interface StudentHomeData {
  companies: Company[];
  selectionMemos: SelectionMemo[];
  guidanceMemos: GuidanceMemo[];
}

// APIレスポンス型
export interface ApiResponse<T> {
  success: boolean;
  data?: T;
  error?: string;
  message?: string;
}
