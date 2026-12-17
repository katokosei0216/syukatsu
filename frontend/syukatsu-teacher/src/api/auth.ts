import { apiPost, apiPut } from './client';
import { API } from './endpoints';
import type {
  AuthUser,
  ChangePasswordRequest,
  ChangePasswordResponse,
  LoginRequest,
  LoginResponse,
  UserRole,
} from '../types';
import { clearAuth } from '../auth/tokenStorage';
import { getSupabase, isSupabaseMode } from '../lib/supabase';

// Supabaseモード: profiles テーブルの自分の行から役割などを取る。
// profiles がないアカウントは、このアプリの利用者として登録されて
// いないのでログインさせない（呼び出し側で signOut する）。
async function fetchProfileUser(authUserId: string, email: string): Promise<AuthUser> {
  const { data, error } = await getSupabase()
    .from('profiles')
    .select('id, role, name, student_id')
    .eq('id', authUserId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) {
    throw new Error('このアカウントは利用者として登録されていません');
  }
  const profile = data as {
    id: string;
    role: UserRole;
    name: string;
    student_id: number | null;
  };
  return {
    id: profile.id,
    email,
    name: profile.name,
    role: profile.role,
    student_id: profile.student_id,
  };
}

// Supabaseモード: 保存されているセッションからログイン中のユーザーを復元する。
// セッションがなければ null。通信エラー等は例外として投げる
// （呼び出し側で「未ログイン」と区別するため）。
export async function restoreSupabaseSessionUser(): Promise<AuthUser | null> {
  const supabase = getSupabase();
  const { data, error } = await supabase.auth.getSession();
  if (error) throw new Error(error.message);
  const sessionUser = data.session?.user;
  if (!sessionUser) return null;
  try {
    return await fetchProfileUser(sessionUser.id, sessionUser.email ?? '');
  } catch {
    // profiles が読めない・ないセッションはログイン状態として扱わない
    await supabase.auth.signOut();
    return null;
  }
}

// ログイン：メール＋パスワードでログインする
// Expressモード: POST /api/auth/login（教員・生徒共通）でトークンをもらう
// Supabaseモード: Supabase Auth の signInWithPassword + profiles 参照。
//   セッションの保存は supabase-js が行う。token にはアクセストークンを
//   入れて返すが、保存はしない（AuthProvider がモードで出し分ける）。
// どちらも、教員ログイン／生徒ログインの入口と user.role が合っているかは
// AuthProvider が確認する（役割が違うアカウントで入ろうとしたときに
// ログイン状態にしないため。Supabaseモードでは signOut もする）。
export async function login(email: string, password: string, role?: Exclude<UserRole, 'admin'>): Promise<LoginResponse> {
  if (isSupabaseMode) {
    const supabase = getSupabase();
    const { data, error } = await supabase.auth.signInWithPassword({ email, password });
    if (error || !data.user || !data.session) {
      throw new Error(error?.message || 'ログインできませんでした');
    }
    try {
      const user = await fetchProfileUser(data.user.id, data.user.email ?? email);
      return { token: data.session.access_token, user };
    } catch (err) {
      // profiles がない等で使えないアカウントは、セッションを残さない
      await supabase.auth.signOut();
      throw err;
    }
  }
  const body: LoginRequest = { email, password, role };
  return apiPost<LoginResponse>(API.AUTH.LOGIN, body);
}

// パスワード変更：現在のパスワードを確認して、新しいパスワードに変える
// Expressモード: PUT /api/auth/password（トークンは client が自動で付ける）
// Supabaseモード: 現在のパスワードで再ログインして確認してから
//   supabase.auth.updateUser で変更する。
// どちらも成功後もログイン状態は維持される。
export async function changePassword(
  currentPassword: string,
  newPassword: string,
): Promise<ChangePasswordResponse> {
  if (isSupabaseMode) {
    const supabase = getSupabase();
    const { data: userData, error: userError } = await supabase.auth.getUser();
    if (userError || !userData.user?.email) {
      throw new Error('ログイン状態を確認できませんでした。再度ログインしてください');
    }
    const { error: signInError } = await supabase.auth.signInWithPassword({
      email: userData.user.email,
      password: currentPassword,
    });
    if (signInError) {
      throw new Error('現在のパスワードが違います');
    }
    const { error: updateError } = await supabase.auth.updateUser({ password: newPassword });
    if (updateError) {
      throw new Error(updateError.message);
    }
    return { message: 'パスワードを変更しました' };
  }
  const body: ChangePasswordRequest = { currentPassword, newPassword };
  return apiPut<ChangePasswordResponse>(API.AUTH.CHANGE_PASSWORD, body);
}

// ログアウト
// Expressモード: 保存したトークンとユーザー情報を消すだけ
// Supabaseモード: Supabase Auth のセッションも終了する（signOut）
export async function logout(): Promise<void> {
  clearAuth();
  if (isSupabaseMode) {
    await getSupabase().auth.signOut();
  }
}
