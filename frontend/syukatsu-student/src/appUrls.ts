// 教員アプリのURL。教員ログインへの戻りリンクに使う。
export const TEACHER_APP_URL = (
  import.meta.env.VITE_TEACHER_APP_URL || 'http://localhost:5173'
).replace(/\/$/, '');
