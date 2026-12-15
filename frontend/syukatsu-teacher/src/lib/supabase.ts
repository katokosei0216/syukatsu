import { createClient, type SupabaseClient } from '@supabase/supabase-js';

// Supabase接続（公開デモ用）。
//
// モード判定はここ1か所に集約する:
//   環境変数 VITE_SUPABASE_URL と VITE_SUPABASE_PUBLISHABLE_KEY が
//   両方設定されていれば Supabaseモード（公開デモ）、
//   どちらか（または両方）未設定なら従来の Expressモード。
//
// publishable key は公開前提のキーで、データの防御は Supabase 側の
// RLS（Row Level Security）が担う。service_role / secret key のような
// 秘密鍵は、フロントエンドには絶対に入れないこと。
// 実値（URL・キー）はコードに直書きせず、環境変数で渡す
// （.env.example 参照）。

const supabaseUrl = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim();
const supabasePublishableKey = (
  import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined
)?.trim();

export const isSupabaseMode = Boolean(supabaseUrl && supabasePublishableKey);

if (Boolean(supabaseUrl) !== Boolean(supabasePublishableKey)) {
  // 片方だけ設定されているのは設定ミスの可能性が高い。
  // その場合は安全側（従来のExpressモード）で動かす。
  console.warn(
    'VITE_SUPABASE_URL と VITE_SUPABASE_PUBLISHABLE_KEY は両方設定してください。' +
      '片方だけのため、Expressモードで起動します。',
  );
}

let client: SupabaseClient | null = null;

// Supabaseクライアント（シングルトン）。
// Expressモードでは呼ばないこと（呼ぶとエラーになる）。
// セッションの保存・自動更新は supabase-js の標準動作に任せる。
export function getSupabase(): SupabaseClient {
  if (!isSupabaseMode || !supabaseUrl || !supabasePublishableKey) {
    throw new Error(
      'Supabaseモードではありません（VITE_SUPABASE_URL / VITE_SUPABASE_PUBLISHABLE_KEY が未設定）',
    );
  }
  if (!client) {
    client = createClient(supabaseUrl, supabasePublishableKey);
  }
  return client;
}
