# 生徒側アプリケーション

就活サポートシステムの生徒側フロントエンド（React + TypeScript + Vite）。
教員側は `frontend/syukatsu-teacher`、バックエンドはリポジトリ直下の `backend/` にあります。

## 起動方法

```bash
cd backend
npm install
npm run dev
```

```bash
cd frontend/syukatsu-student
npm install
npm run dev
```

- 生徒アプリ: http://localhost:5174
- 教員アプリ: http://localhost:5173
- Backend API: http://localhost:3001/api

## 環境変数

- `VITE_API_URL`: バックエンドAPIのURL（未設定時は `http://localhost:3001/api`）
- `VITE_TEACHER_APP_URL`: 教員アプリのURL（未設定時は `http://localhost:5173`）

見本は `.env.example` にあります（実値は書かないでください）。

## 公開デモ（Supabaseモード）

発表で触ってもらう公開デモ用に、Express を使わずフロントから直接
Supabase につなぐモードがあります。次の2つを**両方**設定すると
Supabaseモードになり、どちらか未設定なら従来の Expressモード
（ローカル開発）になります。判定は `src/lib/supabase.ts` の
`isSupabaseMode` 1か所だけです。

- `VITE_SUPABASE_URL`: Supabase の Project URL
- `VITE_SUPABASE_PUBLISHABLE_KEY`: Supabase の publishable key
  （公開前提のキーで、見えるデータの範囲は RLS が決めます）
- `VITE_TEACHER_APP_URL`: 公開した教員アプリのURL
  （教員ログインへのリンク先。未設定時は `http://localhost:5173`）

公開時は Vercel の Environment Variables に設定してください。
ローカルで試す場合は `.env.local` に書きます（Git には入りません）。

**注意**: `service_role` / secret key や Database password は
絶対に環境変数・コード・GitHub に入れないでください。
フロントに入れてよいのは publishable key と Project URL だけです。

Supabaseモードでの動き:

- ログインは Supabase Auth（メール＋パスワード）。ログイン後に
  `profiles` を読んで役割を確認し、教員アカウントは弾きます。
- 生徒用トップでは、自分の志望企業・選考メモ・指導メモ（閲覧のみ）を
  一覧表示します。RLS により他人のデータは見えません。
- パスワード変更は現在のパスワードを再ログインで確認してから
  `supabase.auth.updateUser` で変更します。
- ログアウトはこのブラウザだけのセッションを破棄します
  （デモ用アカウントを共有しても他の人を巻き込みません）。
