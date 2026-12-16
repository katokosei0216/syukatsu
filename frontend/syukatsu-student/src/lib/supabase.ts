// 旧・Supabase直接接続モードは無効化済み。
//
// 正しい構成は「フロント（React + TypeScript）→ Expressバックエンド
// → PostgreSQL」。Supabase は PostgreSQL の公開・ホスティング先で、
// フロントから Supabase Auth / RLS / Data API へ直接接続しない。
// ログイン・データ取得はすべて Express API（VITE_API_URL）を使う。
//
// 既存の分岐コードを壊さないため isSupabaseMode は残すが、常に false。
// VITE_SUPABASE_* 環境変数が残っていても無視される。
// 下の profiles 用ヘルパーは到達不能な旧コードとして残している。

import type { SupabaseClient } from '@supabase/supabase-js';
import type { AuthUser, UserRole } from '../types';

export const isSupabaseMode = false;

export const supabase: SupabaseClient | null = null;

// 直接接続は無効化済みのため、呼ばれたらエラーにする。
export function getSupabaseClient(): SupabaseClient {
  throw new Error(
    'フロントから Supabase へ直接接続するモードは無効です。Express API を使ってください。',
  );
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
// id は Supabase の uuid（文字列）。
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
