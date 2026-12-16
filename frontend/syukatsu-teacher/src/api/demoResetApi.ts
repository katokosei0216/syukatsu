import { getSupabase, isSupabaseMode } from '../lib/supabase';

// デモデータのリセット（公開デモ用）。
// Supabaseモードでのみ、RPC reset_demo_data を呼ぶ。
// 関数定義は docs/reset-demo-data.sql にあるので、
// Supabase Dashboard の SQL Editor で一度実行しておく必要がある。
// Expressモードでは使えない（ボタンも表示しない）。

export const canResetDemoData = isSupabaseMode;

export async function resetDemoData(): Promise<void> {
  if (!isSupabaseMode) {
    throw new Error('デモデータのリセットは公開デモ（Supabaseモード）でのみ使えます');
  }
  const { error } = await getSupabase().rpc('reset_demo_data');
  if (error) {
    throw new Error(
      `デモデータのリセットに失敗しました: ${error.message}` +
        '（reset_demo_data 関数が未登録の場合は docs/reset-demo-data.sql を Supabase で実行してください）',
    );
  }
}
