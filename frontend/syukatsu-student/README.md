# 生徒側アプリケーション

就活サポートシステムの生徒側フロントエンド（React + TypeScript + Vite）。

## 構成

```text
生徒アプリ（このフォルダ、http://localhost:5174）
  → Expressバックエンド（リポジトリ直下 backend/、http://localhost:3001）
    → PostgreSQL（DATABASE_URL で接続。Supabase は公開・ホスティング先）
```

フロントから Supabase / PostgreSQL へ直接接続しません。
ログインは Express の JWT + bcrypt です。ローカル保存（SQLite `app.db`）は使いません。
教員側は `frontend/syukatsu-teacher`（http://localhost:5173）です。

## 起動方法

先にバックエンドを起動します。`backend/.env` に `DATABASE_URL`（PostgreSQL接続文字列）と
`JWT_SECRET` が必要です。見本は `backend/.env.example` を参照してください。
接続文字列は秘密情報なので、フロントや GitHub に入れないでください。

```bash
cd backend
npm install
npm run dev
```

次に生徒アプリを起動します。

```bash
cd frontend/syukatsu-student
npm install
npm run dev
```

- 生徒アプリ: http://localhost:5174
- 教員アプリ: http://localhost:5173
- Backend API: http://localhost:3001/api

## 環境変数

見本は `.env.example` です（実値は書かないでください）。

| 環境変数 | 内容 |
|---|---|
| `VITE_API_URL` | Express API のURL。未設定時は `http://localhost:3001/api`。公開時は公開したバックエンドのURL + `/api` |
| `VITE_TEACHER_APP_URL` | 教員アプリのURL。未設定時は `http://localhost:5173` |
| `VITE_DEMO_STUDENT_EMAIL` / `VITE_DEMO_STUDENT_PASSWORD` | デモ用ワンタップログイン（任意・デモ専用アカウントだけ） |

`VITE_SUPABASE_*` は使いません。設定が残っていても無視されます。
`DATABASE_URL` や secret key をフロントに設定しないでください。

## 現在の画面

- 生徒ログイン（教員アカウントは弾きます）
- 生徒用トップ（REQ-01/02 の入力画面は担当者側で実装予定）
- パスワード変更

## ビルド

```bash
cd frontend/syukatsu-student
npm run build
```
