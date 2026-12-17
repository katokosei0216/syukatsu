import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import type { AuthPayload } from '../types';
import { getDatabase } from '../config/db.config';

// ログインの仕組み（JWT）。設計書 backend/docs/login-design.md の通り。
// JWT_SECRET は .env に入れる。設定がなければ開発用の既定値を使う
// （本番では必ず .env に強い秘密の文字列を設定すること）。
export const JWT_SECRET = process.env.JWT_SECRET || 'dev-secret-change-me';
if (!process.env.JWT_SECRET) {
  console.warn('[auth] JWT_SECRET が設定されていません。開発用の既定値を使います。本番では .env に設定してください。');
}

// トークンの期限（24時間）
const TOKEN_EXPIRES_IN = '24h';

// ログイン中のユーザー情報を入れるため、Express の Request を広げる
export interface AuthRequest extends Request {
  user?: AuthPayload;
}

// トークンを作る（ログイン成功時に使う）
export function signToken(user: AuthPayload): string {
  return jwt.sign(
    {
      id: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
      student_id: user.student_id,
    },
    JWT_SECRET,
    { expiresIn: TOKEN_EXPIRES_IN },
  );
}

// トークンを確認するミドルウェア
// Authorization: Bearer <token> がない・無効・期限切れなら 401 を返す。
// OKなら req.user に「誰か」「教員か生徒か」を入れて次へ進む。
export function authenticateToken(req: AuthRequest, res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization;
  const token = authHeader && authHeader.startsWith('Bearer ')
    ? authHeader.slice('Bearer '.length)
    : undefined;

  if (!token) {
    res.status(401).json({ success: false, error: 'ログインが必要です' });
    return;
  }

  try {
    const payload = jwt.verify(token, JWT_SECRET) as AuthPayload;
    if (payload.role !== 'admin' && payload.role !== 'teacher' && payload.role !== 'student') {
      res.status(401).json({ success: false, error: 'ログインの有効期限が切れました。もう一度ログインしてください' });
      return;
    }
    req.user = {
      id: payload.id,
      email: payload.email,
      name: payload.name,
      role: payload.role,
      student_id: payload.student_id,
    };
    next();
  } catch {
    res.status(401).json({ success: false, error: 'ログインの有効期限が切れました。もう一度ログインしてください' });
  }
}

// 教員だけ通すミドルウェア（authenticateToken のあとに使う）
// 管理者は教員画面も使えるので通す。生徒なら 403 を返す。
export function requireTeacher(req: AuthRequest, res: Response, next: NextFunction): void {
  if (!req.user) {
    res.status(401).json({ success: false, error: 'ログインが必要です' });
    return;
  }
  if (req.user.role !== 'teacher' && req.user.role !== 'admin') {
    res.status(403).json({ success: false, error: '教員専用です' });
    return;
  }
  next();
}

// 生徒だけ通すミドルウェア（authenticateToken のあとに使う）
// 教員なら 403 を返す。生徒用APIは JWT の student_id で自分の分だけ返す。
export function requireStudent(req: AuthRequest, res: Response, next: NextFunction): void {
  if (!req.user) {
    res.status(401).json({ success: false, error: 'ログインが必要です' });
    return;
  }
  if (req.user.role !== 'student') {
    res.status(403).json({ success: false, error: '生徒専用です' });
    return;
  }
  next();
}

// 管理者として許可するメールアドレスの一覧（任意の追加制限）。
// 環境変数 ADMIN_EMAILS にカンマ区切りで書くと、そのメールで登録された
// role='admin' のアカウントだけが管理者として扱われる。
// 未設定なら role='admin' のアカウントが管理者。
export function adminEmails(): string[] {
  return (process.env.ADMIN_EMAILS || '')
    .split(',')
    .map((email) => email.trim().toLowerCase())
    .filter(Boolean);
}

export function isAllowedAdminEmail(email: string): boolean {
  const list = adminEmails();
  return list.length === 0 || list.includes(email.trim().toLowerCase());
}

// 管理者だけ通すミドルウェア（アカウント管理API用）。
// トークンの role だけでなく DB の実アカウントと照合する:
// - DB にその id があり role='admin' であること
// - トークンのメールが DB のメールと一致すること
//   （デモ用「適当なメアド」ログインは入力メールと実アカウントの
//    メールが違うため、ここで必ず弾かれる）
// - ADMIN_EMAILS が設定されていれば、その一覧に入っていること
export async function requireAdmin(req: AuthRequest, res: Response, next: NextFunction): Promise<void> {
  if (!req.user) {
    res.status(401).json({ success: false, error: 'ログインが必要です' });
    return;
  }
  if (req.user.role !== 'admin' || !isAllowedAdminEmail(req.user.email)) {
    res.status(403).json({ success: false, error: '管理者専用です' });
    return;
  }
  try {
    const db = await getDatabase();
    const user = await db.get<{ id: number; email: string; role: string }>(
      'SELECT id, email, role FROM app_users WHERE id = ?',
      [req.user.id],
    );
    if (!user || user.role !== 'admin'
      || user.email.trim().toLowerCase() !== req.user.email.trim().toLowerCase()) {
      res.status(403).json({ success: false, error: '管理者専用です' });
      return;
    }
    next();
  } catch (err) {
    console.error('Admin check error:', err);
    res.status(500).json({ success: false, error: '権限の確認に失敗しました' });
  }
}
