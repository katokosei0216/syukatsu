-- ログイン用の users テーブルとテスト用教員アカウントを作る
-- 使い方（リポジトリの直下で実行）： sqlite3 app.db < backend/docs/seed-users.sql
-- 何回実行しても大丈夫（テーブルがあれば作らず、同じメールのアカウントがあれば入れない）

CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('teacher', 'student')),
  name TEXT NOT NULL,
  student_id INTEGER,
  created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
);

-- テスト用教員アカウント
-- メール: teacher@test.com
-- パスワード: teacher123
-- （パスワードは bcrypt で暗号化したもの。平文では保存しない）
-- 本番用のアカウントは、バックエンド担当が別途 seed で作ること。
-- このテスト用アカウントのパスワードは、運用前に必ず変えること。
INSERT OR IGNORE INTO users (email, password_hash, role, name, student_id)
VALUES (
  'teacher@test.com',
  '$2b$10$i0XroWtfa/yk4YCVPpF5cuEb4Apqd67FzP2YINBuGvgmojh6GsJyy',
  'teacher',
  'テスト教員',
  NULL
);
