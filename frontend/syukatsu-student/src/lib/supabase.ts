import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { AuthUser, UserRole } from '../types';

// ============================================================
// Supabase 接続とモード判定（判定はここ1か所に集約する）
//
// 公開デモ（Supabaseモード）:
//   VITE_SUPABASE_URL と VITE_SUPABASE_PUBLISHABLE_KEY の
//   両方が設定されている場合。フロントから直接 Supabase につなぎ、
//   ログインは Supabase Auth、見えるデータの範囲は RLS が決める。
//
// ローカル開発（Expressモード）:
//   どちらか一方でも未設定（空文字を含む）の場合。従来どおり
//   Express API（JWT）につなぐ。
//
// publishable key は公開前提のキーで、コードに直書きせず
// 環境変数で受け取る。service_role / secret key や
// Database password は絶対にここへ入れないこと。
// ============================================================

const supabaseUrl = (import.meta.env.VITE_SUPABASE_URL ?? '').trim();
const supabasePublishableKey = (
  import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ?? ''
).trim();

export const isSupabaseMode = supabaseUrl !== '' && supabasePublishableKey !== '';

// Expressモードではクライアントを作らない（null）。
// セッションの保存・自動更新は supabase-js の標準動作に任せる。
export const supabase: SupabaseClient | null = isSupabaseMode
  ? createClient(supabaseUrl, supabasePublishableKey)
  : null;

// Supabaseモード前提の処理で使う。未設定なら分かりやすく落とす。
export function getSupabaseClient(): SupabaseClient {
  if (!supabase) {
    throw new Error(
      'Supabaseの環境変数（VITE_SUPABASE_URL / VITE_SUPABASE_PUBLISHABLE_KEY）が設定されていません。',
    );
  }
  return supabase;
}

// profiles テーブルの行（role / name / student_id）。
// メールアドレスは auth.users 側にあるので profiles には無い。
export interface ProfileRow {
  role: UserRole;
  name: string;
  student_id: number | null;
}

// ログイン中のユーザーの profiles 行を読む。
// RLS により自分の行しか読めない。
// 行が無い・形がおかしい場合は null、通信エラー等は例外を投げる
// （呼び出し側で「アカウント不備」と「一時的な失敗」を区別するため）。
export async function fetchOwnProfile(userId: string): Promise<ProfileRow | null> {
  const client = getSupabaseClient();
  const { data, error } = await client
    .from('profiles')
    .select('role, name, student_id')
    .eq('id', userId)
    .maybeSingle();
  if (error) {
    throw error;
  }
  if (!data) {
    return null;
  }
  const profile = data as Partial<ProfileRow>;
  if (profile.role !== 'teacher' && profile.role !== 'student') {
    return null;
  }
  if (typeof profile.name !== 'string' || profile.name === '') {
    return null;
  }
  return {
    role: profile.role,
    name: profile.name,
    student_id: typeof profile.student_id === 'number' ? profile.student_id : null,
  };
}

// Supabase Auth のユーザー + profiles 行から、画面で使う AuthUser を組み立てる。
// id は Supabase の uuid（文字列）。Expressモードでは数値 id になる。
export function toAuthUser(
  authUserId: string,
  email: string,
  profile: ProfileRow,
): AuthUser {
  return {
    id: authUserId,
    email,
    name: profile.name,
    role: profile.role,
    student_id: profile.student_id,
  };
}

// このブラウザだけログアウトする。
// デモ用アカウントは複数人で共有するため、他の人のセッションまで
// 無効化する global サインアウトは使わない（教員アプリ側の
// セッションを巻き込まない意味もある）。
export async function signOutLocal(): Promise<void> {
  if (!supabase) {
    return;
  }
  await supabase.auth.signOut({ scope: 'local' });
}
