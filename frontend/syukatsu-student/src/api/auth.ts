import { apiPost, apiPut } from './client';
import { API } from './endpoints';
import type {
  ChangePasswordRequest,
  ChangePasswordResponse,
  LoginRequest,
  LoginResponse,
  UserRole,
} from '../types';
import { clearAuth } from '../auth/tokenStorage';
import { ProfileNotFoundError } from '../auth/AuthContext';
import {
  fetchOwnProfile,
  getSupabaseClient,
  isSupabaseMode,
  signOutLocal,
  toAuthUser,
} from '../lib/supabase';

// ============================================================
// 認証まわり。モード判定は src/lib/supabase.ts の isSupabaseMode。
// - Supabaseモード（公開デモ）: Supabase Auth + profiles
// - Expressモード（ローカル）: 従来の Express API（JWT）
// 画面側（AuthProvider / 各ページ）はどちらのモードでも同じ
// 関数・同じ返り値の形で使える。
// ============================================================

// ログイン：メール＋パスワードでログインする
// 成功時の返り値：{ token, user }
// トークンの保存はここではしない。教員ログイン／生徒ログインの入口と
// user.role が合っているかを AuthProvider が確認してから保存する
// （役割が違うアカウントで入ろうとしたときにログイン状態にしないため）。
// Supabaseモードではセッション自体は supabase-js が保持するので、
// 役割が合わない場合は AuthProvider が signOut して弾く。
export async function login(email: string, password: string, role?: Exclude<UserRole, 'admin'>): Promise<LoginResponse> {
  if (isSupabaseMode) {
    return loginWithSupabase(email, password);
  }
  const body: LoginRequest = { email, password, role };
  // 呼ぶAPI：POST /api/auth/login（教員・生徒共通）
  return apiPost<LoginResponse>(API.AUTH.LOGIN, body);
}

async function loginWithSupabase(
  email: string,
  password: string,
): Promise<LoginResponse> {
  const client = getSupabaseClient();
  const { data, error } = await client.auth.signInWithPassword({ email, password });
  if (error || !data.user || !data.session) {
    // メール／パスワード違い等の詳細は画面側でまとめて案内する
    throw error ?? new Error('ログインできませんでした。');
  }
  // role / name / student_id は profiles から取る（RLSで自分の行のみ）
  let profile;
  try {
    profile = await fetchOwnProfile(data.user.id);
  } catch (profileError) {
    // profiles が読めないままセッションだけ残すと、再読み込みで
    // 勝手にログイン状態になってしまうため、ここで破棄する
    await signOutLocal();
    throw profileError;
  }
  if (!profile) {
    // profiles が無いアカウントはログイン状態にしない
    await signOutLocal();
    throw new ProfileNotFoundError();
  }
  return {
    token: data.session.access_token,
    user: toAuthUser(data.user.id, data.user.email ?? email, profile),
  };
}

// パスワード変更：現在のパスワードを確認して、新しいパスワードに変える
// 成功してもログイン状態は維持される。
export async function changePassword(
  currentPassword: string,
  newPassword: string,
): Promise<ChangePasswordResponse> {
  if (isSupabaseMode) {
    return changePasswordWithSupabase(currentPassword, newPassword);
  }
  const body: ChangePasswordRequest = { currentPassword, newPassword };
  // 呼ぶAPI：PUT /api/auth/password（トークンは client が自動で付ける）
  return apiPut<ChangePasswordResponse>(API.AUTH.CHANGE_PASSWORD, body);
}

async function changePasswordWithSupabase(
  currentPassword: string,
  newPassword: string,
): Promise<ChangePasswordResponse> {
  const client = getSupabaseClient();
  const { data: userData, error: userError } = await client.auth.getUser();
  const email = userData.user?.email;
  if (userError || !email) {
    throw new Error('ログイン状態を確認できませんでした。再度ログインしてください。');
  }
  // 現在のパスワードの確認は、同じメール＋現在のパスワードで
  // 再ログインできるかで代用する（Express版と同じ確認を保つため）。
  const { error: signInError } = await client.auth.signInWithPassword({
    email,
    password: currentPassword,
  });
  if (signInError) {
    // Express版のエラーメッセージと揃える（画面がそのまま表示する）
    throw new Error('現在のパスワードが違います');
  }
  const { error } = await client.auth.updateUser({ password: newPassword });
  if (error) {
    throw error;
  }
  return { message: 'パスワードを変更しました' };
}

// ログアウト
// Expressモード：保存したトークンとユーザー情報を消すだけ
// Supabaseモード：supabase-js のセッションも破棄する（このブラウザのみ）
export function logout(): void {
  clearAuth();
  if (isSupabaseMode) {
    // 画面側はすぐログイン画面へ遷移するので、完了は待たない。
    // 失敗しても localStorage 上のセッションは消える想定だが、
    // 念のためエラーは握りつぶさずコンソールに残す。
    void signOutLocal().catch((error: unknown) => {
      console.error('Supabase signOut failed:', error);
    });
  }
}
