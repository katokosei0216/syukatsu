// 旧・Supabase直接接続モードは無効化済み。
//
// 正しい構成は「フロント（React + TypeScript）→ Expressバックエンド
// → PostgreSQL」。Supabase は PostgreSQL の公開・ホスティング先で、
// フロントから Supabase Auth / RLS / Data API へ直接接続しない。
// ログイン・データ取得はすべて Express API（VITE_API_URL）を使う。
//
// 既存の分岐コードを壊さないため isSupabaseMode は残すが、常に false。
// VITE_SUPABASE_* 環境変数が残っていても無視される。

import type { SupabaseClient } from '@supabase/supabase-js';

export const isSupabaseMode = false;

// 直接接続は無効化済みのため、呼ばれたらエラーにする。
export function getSupabase(): SupabaseClient {
  throw new Error(
    'フロントから Supabase へ直接接続するモードは無効です。Express API を使ってください。',
  );
}
