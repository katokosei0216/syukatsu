// 生徒アプリのURL。生徒ログインは別アプリ（frontend/syukatsu-student）にある。
export const STUDENT_APP_URL = (
  import.meta.env.VITE_STUDENT_APP_URL || 'http://localhost:5174'
).replace(/\/$/, '');
