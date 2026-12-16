import { apiPost } from './client';

// デモデータのリセット（発表用公開デモ）。
// Express の教員専用API POST /api/demo/reset を呼ぶ。
// 学生12名・企業16件・選考メモ15件・指導メモ9件を初期状態に戻し、
// デモ教員・デモ生徒アカウントは消さない。

export const canResetDemoData = true;

export async function resetDemoData(): Promise<void> {
  await apiPost('/demo/reset', { confirm: true });
}
