import { apiPost, apiPut } from './client';
import { API } from './endpoints';
import type {
  ChangePasswordRequest,
  ChangePasswordResponse,
  LoginRequest,
  LoginResponse,
} from '../types';
import { clearAuth } from '../auth/tokenStorage';

// ログイン：メール＋パスワードでトークンをもらう
// 呼ぶAPI：POST /api/auth/login（教員・生徒共通）
// 成功時の返り値：{ token, user }
// トークンの保存はここではしない。教員ログイン／生徒ログインの入口と
// user.role が合っているかを AuthProvider が確認してから保存する
// （役割が違うアカウントで入ろうとしたときにログイン状態にしないため）。
export async function login(email: string, password: string): Promise<LoginResponse> {
  const body: LoginRequest = { email, password };
  return apiPost<LoginResponse>(API.AUTH.LOGIN, body);
}

// パスワード変更：現在のパスワードを確認して、新しいパスワードに変える
// 呼ぶAPI：PUT /api/auth/password（トークンは client が自動で付ける）
// 成功してもトークンはそのまま使えるので、ログイン状態は維持される
export async function changePassword(
  currentPassword: string,
  newPassword: string,
): Promise<ChangePasswordResponse> {
  const body: ChangePasswordRequest = { currentPassword, newPassword };
  return apiPut<ChangePasswordResponse>(API.AUTH.CHANGE_PASSWORD, body);
}

// ログアウト：保存したトークンとユーザー情報を消すだけ（サーバーへの連絡はなし）
export function logout(): void {
  clearAuth();
}
