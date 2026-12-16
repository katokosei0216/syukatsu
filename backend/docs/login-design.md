# ログイン機能の設計（教員・生徒で分ける）

> 2026-12-16 更新: 構成は フロント → Express → PostgreSQL。
> アカウント表は PostgreSQL の app_users（JWT + bcrypt は維持）。
> Supabase は PostgreSQL の公開・ホスティング先で、Auth/RLS には依存しない。
> 以下、app.db / users テーブルとある箇所は当時の記録です。
> 現在の手順は backend/README.md と docs/postgres-schema.sql を見てください。

決めた日：2026-12-08
対象：就活サポートシステム（katokosei0216/syukatsu）

## 今回の決めごと

- ログイン機能の設計はこの通りで決まった。
- バックエンドの実装は 2026-12-09 に行った（POST /api/auth/login、GET /api/auth/me、トークン確認・教員専用のミドルウェア、教員専用ルートの保護）。
  - users テーブルとテスト用教員アカウントは `backend/docs/seed-users.sql` で作れる（app.db に入れる）。
- フロントの教員側ログインページは 2026-12-09 に実装した（バックエンドのログインAPIができたら、そのまま動く）。
  - users テーブルはバックエンド担当に作ってもらった（app.db に追加済み）。

## 方式

- **JWT + bcrypt + users テーブルに role 列**
- バックエンドは Express のまま。ログインの部分だけ足す。

## users テーブル（app.db に追加する予定）

| 列 | 内容 |
|---|---|
| id | 自動で増える番号 |
| email | ログインID（メール）。重複なし |
| password_hash | bcrypt で暗号化したパスワード。平文では保存しない |
| role | `teacher` か `student` |
| name | 表示名 |
| student_id | 生徒の場合だけ students.id とつなげる。教員は空 |
| created_at | 作った日時 |

- students テーブルにはメールがないので、メールは users テーブルに持つ。

## バックエンド（Express、バックエンド担当の仕事）

- 追加するもの：bcrypt、jsonwebtoken
- 環境変数：JWT_SECRET（.env に入れる。GitHubには上げない）
- 新しいファイル：src/routes/auth.ts、src/middleware/auth.ts
- エンドポイント：
  - POST /api/auth/login（メール＋パスワードでトークンを発行）
  - GET /api/auth/me（今のユーザー情報）
  - POST /api/auth/register は作らない。誰でも教員アカウントを作れたら困るため。アカウントは seed（初期データ）で作る。
- ミドルウェア：
  - トークンを確認するもの。ダメなら 401。OKなら「誰か」「教員か生徒か」を入れる。
  - 教員だけ通すもの。生徒なら 403。
  - 生徒だけ通すもの。自分のデータだけ（student_id が一致するものだけ）。
- 守るルート：
  - 教員専用：/api/dashboard、/api/students、/api/companies、/api/export
  - 公開：/api/health、POST /api/auth/login
- トークンの期限：24時間
- トークンの保存場所：localStorage

### フロントが期待する返り値の形（2026-12-09 追加。教員側ログインページの実装にあわせて）

- POST /api/auth/login（リクエスト：`{ email, password }`）
  - 成功：`{ success: true, data: { token, user } }`（token は JWT。user は `{ id, email, name, role, student_id }`）
  - 失敗（メールかパスワードが違う）：401 で `{ success: false, error: "…" }`
- GET /api/auth/me
  - 成功：`{ success: true, data: { user } }`（user は上と同じ形）
- フロントはトークンを localStorage（キー `syukatsu-token`）に保存し、APIを呼ぶときに `Authorization: Bearer <token>` を付ける。401 が返ってきたらトークンを消して /login に飛ばす。

## フロント（教員側、相棒の仕事）

- LoginPage（/login）を作る。メール＋パスワードのフォーム。
- トークンは localStorage に保存して、APIを呼ぶときに Authorization ヘッダーに付ける（client.ts に追加する）。
- ログインしてないと /login に飛ばす。生徒の role で教員ページを開いたら「教員専用です」と出す。
- ヘッダーにログアウトボタンを付ける。
- 生徒側のログインページは生徒担当の人が作る。

## 分担

| 担当 | やること |
|---|---|
| バックエンド担当（2人） | users テーブル、ログインAPI、トークンの確認、教員・生徒の区別 |
| 教員側（相棒） | 教員のログインページ、教員画面の保護、ログアウト |
| 生徒側（2人） | 生徒のログインページ、生徒の画面 |

## 備考

- 今のバックエンド（Express + TypeScript + SQLite）にはログイン機能がない。users テーブルもない。認証のライブラリも入っていない。
- Python版（PostgreSQL）の users テーブルとは別もの。教員側の Express は SQLite の app.db を使う。
