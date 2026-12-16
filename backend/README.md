# Expressバックエンド

就活サポートシステムのバックエンド（Express + TypeScript）。

## 構成

```text
フロント（React + TypeScript、教員アプリ／生徒アプリ）
  → Expressバックエンド（このフォルダ）
    → PostgreSQL（DATABASE_URL で接続）
```

Supabase は PostgreSQL の公開・ホスティング先です。
Supabase 固有機能（Auth / RLS / Edge Functions / フロント直接接続）には依存しません。
別の PostgreSQL へ移す場合は、`DATABASE_URL` を差し替えて
`docs/postgres-schema.sql` を実行してください。
ローカル保存（SQLite `app.db`）は使いません。

認証は Express 側の JWT + bcrypt です。アカウントは PostgreSQL の
`app_users` テーブルに保存します（起動時に自動作成）。
学生・企業・選考メモ・指導メモは `students` / `companies` /
`selection_memos` / `guidance_memos` を使います。

## セットアップ

1. PostgreSQL の接続文字列を用意します。
   現在の公開先では Supabase Dashboard → プロジェクト → Connect
   （または Settings → Database）で取得できます。
   Transaction pooler / Session pooler / Direct connection のいずれかを使います。
2. `backend/.env.example` を参考に `backend/.env` を作り、
   `DATABASE_URL` と `JWT_SECRET` を設定します。
   接続文字列はパスワードを含む秘密情報なので、
   フロント・GitHub・チャット・スクリーンショットに出さないでください。
3. 依存関係を入れて起動します。

```bash
cd backend
npm install
npm run dev
```

`DATABASE_URL` が未設定だと、起動時にエラーで止まります。
動作確認は http://localhost:3001/api/health です。

4. 最初の教員アカウントを作ります（既にある場合はパスワード更新）。

```bash
cd backend
npm run create-teacher
```

メール・表示名・パスワードをその場で入力します。
パスワードは bcrypt ハッシュだけが保存されます。

5. フロントを起動します（別ターミナル）。

```bash
cd frontend/syukatsu-teacher
npm install
npm run dev
```

生徒アプリも同様に `frontend/syukatsu-student` で起動します。
公開時はフロント側に `VITE_API_URL`（公開したバックエンドのURL + `/api`）を設定し、
Express バックエンド自体も公開サーバーに置く必要があります。
Vercel のフロントだけではログイン・データ取得はできません。

## ビルド

```bash
cd backend
npm run build
npm start
```
