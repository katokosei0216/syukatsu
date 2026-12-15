// ログイン（認証）関連
export type UserRole = 'teacher' | 'student';

export interface AuthUser {
  id: number;
  email: string;
  name: string;
  role: UserRole;
  student_id: number | null;
}

export interface LoginRequest {
  email: string;
  password: string;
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

// APIレスポンス型
export interface ApiResponse<T> {
  success: boolean;
  data?: T;
  error?: string;
  message?: string;
}
