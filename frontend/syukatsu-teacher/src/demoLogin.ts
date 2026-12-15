// デモ用ワンタップログインの設定。
// 発表時に聞いている人がパスワードなしで触れるようにするためのもので、
// デモアカウントのメールアドレスとパスワードはコードに書かず、
// 環境変数で渡す。両方設定されている時だけボタンが表示される。
//
// 注意: VITE_ で始まる環境変数は公開バンドル（JavaScript）に埋め込まれ、
// 誰でも読める。ここに入れてよいのは公開デモ専用アカウントの
// パスワードだけ。本番の教員アカウントのパスワードは絶対に入れないこと。
export const DEMO_TEACHER_EMAIL = import.meta.env.VITE_DEMO_TEACHER_EMAIL || '';
export const DEMO_TEACHER_PASSWORD = import.meta.env.VITE_DEMO_TEACHER_PASSWORD || '';

export const isDemoTeacherLoginEnabled =
  DEMO_TEACHER_EMAIL !== '' && DEMO_TEACHER_PASSWORD !== '';
