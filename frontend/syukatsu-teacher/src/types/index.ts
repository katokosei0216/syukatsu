// 選考ステータス（共通定義から引用）
// 「未活動」は企業がない学生の状態（ダッシュボードのフィルター・分布用）
export type SelectionStatus = 
  | '未活動'
  | '検討中' 
  | '応募済み' 
  | '書類選考' 
  | '一次面接' 
  | '二次面接' 
  | '最終面接' 
  | '内定' 
  | 'お見送り';

// 活動中ステータス
const ACTIVE_STATUSES: SelectionStatus[] = [
  '応募済み', '書類選考', '一次面接', '二次面接', '最終面接'
];

// 内定判定
const OFFER_STATUS: SelectionStatus = '内定';

// お見送り判定
const REJECTED_STATUS: SelectionStatus = 'お見送り';

// 停滞判定の日数（最後の活動からこの日数以上たった学生を「停滞」とする）
export const STALLED_DAYS = 14;

// 指導メモのカテゴリ
export type GuidanceCategory = '履歴書' | '面接' | 'ES' | 'その他';

// 既定のカテゴリ
export const GUIDANCE_DEFAULT_CATEGORY: GuidanceCategory = 'その他';

// データモデル

export interface Student {
  id: number;
  name: string;
}

export interface Company {
  id: number;
  student_id: number;
  company_name: string;
  job_type: string;
  status: SelectionStatus;
  // companies 表にはない列。バックエンドが selection_memos から取ってくる。
  // next_selection_date: その会社の選考メモのうち最新の、空でない次回選考日（なければ null）
  // created_at: その会社の選考メモのうち最新の作成日時（メモがなければ null）
  next_selection_date: string | null;
  created_at: string | null;
  // student_id で紐づく学生の名前。企業一覧API（Express / Supabase 両モード）だけが付ける
  student_name?: string | null;
}

export interface SelectionMemo {
  id: number;
  company_id: number;
  next_selection_date: string; // YYYY-MM-DD
  memo: string;
  created_at: string; // datetime
}

export interface SelectionMemoWithCompany extends SelectionMemo {
  company_name: string;
  job_type: string;
  company_status: SelectionStatus;
}

export interface GuidanceMemo {
  id: number;
  student_id: number;
  category: GuidanceCategory;
  memo: string;
  next_guidance_date: string; // YYYY-MM-DD
  created_at: string; // datetime
}

// ログイン（認証）関連
// admin（管理者）はアカウント管理が見れる特別な役割。教員入口から入る
export type UserRole = 'admin' | 'teacher' | 'student';

export interface AuthUser {
  // Expressモードでは users.id（数値）、Supabaseモードでは
  // Supabase Auth のユーザーID（uuid 文字列）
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
// バックエンド担当へ：成功時は { success: true, data: { token, user } } を返すこと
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

// アカウント管理（管理者専用API /api/accounts）

// GET /api/accounts の1件（password_hash は含まれない）
// student_name: student_id で紐づく学生の名前（紐づけがなければ null）
export interface Account {
  id: number;
  email: string;
  role: UserRole;
  name: string;
  student_id: number | null;
  student_name: string | null;
  created_at: string;
}

// POST /api/accounts のリクエスト
// student_id は任意（学生アカウントを既存の学生データに紐づけるときに指定）
export interface CreateAccountRequest {
  email: string;
  name: string;
  password: string;
  // 管理者はここでは作れない
  role: Exclude<UserRole, 'admin'>;
  student_id?: number | null;
}

// PUT /api/accounts/:id/password のリクエスト（教員による再設定）
export interface ResetPasswordRequest {
  newPassword: string;
}

// パスワード再設定・削除が返す形（ApiResponse の data の中身）
export interface AccountActionResponse {
  message: string;
}

// APIレスポンス型
export interface ApiResponse<T> {
  success: boolean;
  data?: T;
  error?: string;
  message?: string;
}

export interface DashboardStats {
  totalStudents: number;
  activeStudents: number;
  inactiveStudents: number;
  offerCount: number;
  statusDistribution: Record<SelectionStatus, number>;
  // 志望職種別の企業数（companies.job_type ごと。グラフ表示用）
  jobTypeDistribution: Record<string, number>;
}

export interface StudentDashboardData extends Student {
  companies: Company[];
  lastActivityDate?: string;
  isActive: boolean;
  hasOffer: boolean;
}

// 停滞している学生（ダッシュボード用）
// lastActivityDate: 選考メモと指導メモの作成日時のうち最新（メモが1件もない学生は null）
// daysSinceActivity: 最終活動日からの経過日数（カレンダー日数。メモがない学生は null）
export interface StalledStudent {
  id: number;
  name: string;
  lastActivityDate: string | null;
  daysSinceActivity: number | null;
}

export interface DashboardFilter {
  status?: SelectionStatus;
  search?: string;
  job_type?: string;
  [key: string]: unknown;
}

export {
  ACTIVE_STATUSES,
  OFFER_STATUS,
  REJECTED_STATUS,
};
