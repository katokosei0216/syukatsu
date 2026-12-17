import express from 'express';
import cors from 'cors';
import path from 'path';
import dotenv from 'dotenv';
import { Request, Response, NextFunction } from 'express';

// .env を読む（JWT_SECRET など。なければ既定値を使う）
dotenv.config();

// Route imports
import dashboardRoutes from './routes/dashboard';
import studentsRoutes from './routes/students';
import companiesRoutes from './routes/companies';
import exportRoutes from './routes/export';
import authRoutes from './routes/auth';
import passkeyRoutes from './routes/passkey';
import accountsRoutes from './routes/accounts';
import studentRoutes from './routes/student';
import demoRoutes from './routes/demo';
import extraRoutes from './routes/extra';
import { authenticateToken, requireTeacher, requireStudent, requireAdmin } from './middleware/auth';

const app = express();

// Middleware
app.use(cors());
app.use(express.json({ limit: '10mb' })); // バックアップ復元JSON用
app.use(express.urlencoded({ extended: true }));

// 静的ファイル（フロントエンドのビルドファイル）
app.use(express.static(path.join(__dirname, '../public')));

// APIルート
// 認証：POST /api/auth/login は公開。GET /api/auth/me は auth.ts の中でトークン必須。
app.use('/api/auth', authRoutes);
// 管理者パスキー（登録は管理者ログイン必須、ログインは署名検証）
app.use('/api/auth/passkey', passkeyRoutes);
// 教員専用：トークン確認＋教員だけ通す
app.use('/api/dashboard', authenticateToken, requireTeacher, dashboardRoutes);
app.use('/api/students', authenticateToken, requireTeacher, studentsRoutes);
app.use('/api/companies', authenticateToken, requireTeacher, companiesRoutes);
app.use('/api/export', authenticateToken, requireTeacher, exportRoutes);
// アカウント管理：管理者だけ（教員・生徒は見れない）
app.use('/api/accounts', authenticateToken, requireAdmin, accountsRoutes);
// 生徒専用：トークン確認＋生徒だけ通す（自分のデータだけ返す）
app.use('/api/student', authenticateToken, requireStudent, studentRoutes);
// デモデータリセット：教員専用
app.use('/api/demo', authenticateToken, requireTeacher, demoRoutes);
// 保存検索・レポート・バックアップ：教員専用
app.use('/api/extra', authenticateToken, requireTeacher, extraRoutes);

// Health check
app.get('/api/health', (req: Request, res: Response) => {
  res.json({ 
    success: true, 
    message: '教員側APIサーバーは動作中',
    timestamp: new Date().toISOString() 
  });
});

// 404ハンドラー
app.use((req: Request, res: Response) => {
  res.status(404).json({
    success: false,
    error: 'Not Found',
    message: `エンドポイント ${req.method} ${req.path} は見つかりません`
  });
});

// エラーハンドラー
app.use((err: Error, req: Request, res: Response, _next: NextFunction) => {
  console.error('Error:', err);
  res.status(500).json({
    success: false,
    error: 'Internal Server Error',
    message: process.env.NODE_ENV === 'development' ? err.message : 'サーバーエラーが発生しました'
  });
});

export default app;
