// デモ用ワンタップログインの設定。
// 発表時に聞いている人がパスワードなしで触れるようにするためのもので、
// デモアカウントのメールアドレスとパスワードはコードに書かず、
// 環境変数で渡す。両方設定されている時だけボタンが表示される。
//
// 注意: VITE_ で始まる環境変数は公開バンドル（JavaScript）に埋め込まれ、
// 誰でも読める。ここに入れてよいのは公開デモ専用アカウントの
// パスワードだけ。本番の生徒アカウントのパスワードは絶対に入れないこと。
export const DEMO_STUDENT_EMAIL = import.meta.env.VITE_DEMO_STUDENT_EMAIL || '';
export const DEMO_STUDENT_PASSWORD = import.meta.env.VITE_DEMO_STUDENT_PASSWORD || '';

export const isDemoStudentLoginEnabled =
  DEMO_STUDENT_EMAIL !== '' && DEMO_STUDENT_PASSWORD !== '';
