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
