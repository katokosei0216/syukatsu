// APIエンドポイント定義

// Health check
const HEALTH = '/health';

// Dashboard関連
const DASHBOARD = {
  STATS: '/dashboard/stats',
  STUDENTS: '/dashboard/students',
  STALLED: '/dashboard/stalled',
};

// Student関連
const STUDENTS = {
  LIST: '/students',
  DETAIL: (studentId: number) => `/students/${studentId}`,
  COMPANIES: (studentId: number) => `/students/${studentId}/companies`,
  SELECTION_MEMOS: (studentId: number) => `/students/${studentId}/selection-memos`,
};

// Guidance Memo関連
const GUIDANCE = {
  LIST: (studentId: number) => `/students/${studentId}/guidance-memos`,
  CREATE: (studentId: number) => `/students/${studentId}/guidance-memos`,
  UPDATE: (memoId: number) => `/students/guidance-memos/${memoId}`,
  DELETE: (memoId: number) => `/students/guidance-memos/${memoId}`,
};

// 認証関連
const AUTH = {
  LOGIN: '/auth/login',
  ME: '/auth/me',
  CHANGE_PASSWORD: '/auth/password',
};

// Company関連
const COMPANIES = {
  LIST: '/companies',
  BY_STUDENT: (studentId: number) => `/students/${studentId}/companies`,
  BY_STATUS: (status: string) => `/companies?status=${status}`,
};

// CSVエクスポート
const EXPORT = {
  CSV: '/export/csv',
};

// アカウント管理（教員専用）
const ACCOUNTS = {
  LIST: '/accounts',
  CREATE: '/accounts',
  RESET_PASSWORD: (accountId: number) => `/accounts/${accountId}/password`,
  DELETE: (accountId: number) => `/accounts/${accountId}`,
};

//全てのAPIパス
export const API = {
  HEALTH,
  DASHBOARD,
  STUDENTS,
  GUIDANCE,
  COMPANIES,
  EXPORT,
  AUTH,
  ACCOUNTS,
};

export default API;
