# 教員側アプリケーション

就活サポートシステムの教員側フロントエンド（React + TypeScript + Vite）。

## 構成

```text
教員アプリ（このフォルダ、http://localhost:5173）
  → Expressバックエンド（リポジトリ直下 backend/、http://localhost:3001）
    → PostgreSQL（DATABASE_URL で接続。Supabase は公開・ホスティング先）
```

フロントから Supabase / PostgreSQL へ直接接続しません。
ログインは Express の JWT + bcrypt、データ取得もすべて Express API 経由です。
ローカル保存（SQLite `app.db`）は使いません。

生徒側は別アプリ `frontend/syukatsu-student`（http://localhost:5174）です。

## 起動方法

先にバックエンドを起動します。`backend/.env` に `DATABASE_URL`（PostgreSQL接続文字列）と
`JWT_SECRET` が必要です。見本は `backend/.env.example` を参照してください。
接続文字列は秘密情報なので、フロントや GitHub に入れないでください。

```bash
cd backend
npm install
npm run dev
```

次に教員アプリを起動します。

```bash
cd frontend/syukatsu-teacher
npm install
npm run dev
```

- 教員アプリ: http://localhost:5173
- Backend API: http://localhost:3001/api
- 動作確認: http://localhost:3001/api/health

## 環境変数

見本は `.env.example` です（実値は書かないでください）。

| 環境変数 | 内容 |
|---|---|
| `VITE_API_URL` | Express API のURL。未設定時は `http://localhost:3001/api`。公開時は公開したバックエンドのURL + `/api` |
| `VITE_STUDENT_APP_URL` | 生徒アプリのURL。未設定時は `http://localhost:5174` |
| `VITE_DEMO_TEACHER_EMAIL` / `VITE_DEMO_TEACHER_PASSWORD` | デモ用ワンタップログイン（任意・デモ専用アカウントだけ） |

`VITE_SUPABASE_*` は使いません。設定が残っていても無視されます。
`DATABASE_URL` や secret key をフロントに設定しないでください。

## 機能

- 進捗ダッシュボード（REQ-03）: 統計、グラフ、アラート、選考カレンダー、学生一覧・検索
- 学生詳細（REQ-04）: 応募企業、選考メモ、指導メモ、タイムライン
- 企業一覧、学生名簿CSVインポート／エクスポート
- ログイン（教員・生徒の入口分岐）、パスワード変更、アカウント管理
- ガイドツアー、要フォロー学生への一括指導メモ

デモデータのリセットボタンは旧・直接接続モード用だったため、現在は表示されません。
デモデータの初期化は PostgreSQL 側のSQL／運用手順で行ってください。

## ビルド

```bash
cd frontend/syukatsu-teacher
npm run build
```
