import { apiPost } from './client';
import { API } from './endpoints';
import type { LoginRequest, LoginResponse } from '../types';
import { setToken, setStoredUser, clearAuth } from '../auth/tokenStorage';

// ログイン：メール＋パスワードでトークンをもらう
// 呼ぶAPI：POST /api/auth/login（バックエンド担当の仕事）
// 成功時の返り値：{ token, user }（token は localStorage に保存する）
// ※ バックエンドのログインAPIがまだないため、今はログインできない。
//    バックエンド担当が API を作ったら、このままのコードで動く。
export async function login(email: string, password: string): Promise<LoginResponse> {
  const body: LoginRequest = { email, password };
  const result = await apiPost<LoginResponse>(API.AUTH.LOGIN, body);
  setToken(result.token);
  setStoredUser(result.user);
  return result;
}

// ログアウト：保存したトークンとユーザー情報を消すだけ（サーバーへの連絡はなし）
export function logout(): void {
  clearAuth();
}
