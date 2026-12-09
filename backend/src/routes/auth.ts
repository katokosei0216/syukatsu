import { Router, Response } from 'express';
import bcrypt from 'bcrypt';
import { getDatabase } from '../config/db.config';
import type { AuthUser, LoginRequest, User } from '../types';
import { authenticateToken, signToken, type AuthRequest } from '../middleware/auth';

const router = Router();

// password_hash を除いて、フロントに返す形にする
function toAuthUser(user: User): AuthUser {
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    role: user.role,
    student_id: user.student_id,
  };
}

// POST /api/auth/login（公開）
// メール＋パスワードでトークンを発行する。
// 成功：{ success: true, data: { token, user } }
// 失敗（メールかパスワードが違う）：401
router.post('/login', async (req: AuthRequest, res: Response) => {
  const { email, password } = req.body as LoginRequest;

  if (!email || !password) {
    res.status(400).json({ success: false, error: 'メールアドレスとパスワードを入力してください' });
    return;
  }

  try {
    const db = await getDatabase();
    const user = await db.get<User>(
      'SELECT id, email, password_hash, role, name, student_id, created_at FROM users WHERE email = ?',
      [email.trim()],
    );

    // ユーザーがいない・パスワードが違うときは同じ文言にする
    // （メールが存在するかどうかを教えないため）
    if (!user) {
      res.status(401).json({ success: false, error: 'メールアドレスかパスワードが違います' });
      return;
    }

    const ok = await bcrypt.compare(password, user.password_hash);
    if (!ok) {
      res.status(401).json({ success: false, error: 'メールアドレスかパスワードが違います' });
      return;
    }

    const authUser = toAuthUser(user);
    const token = signToken(authUser);
    res.json({ success: true, data: { token, user: authUser } });
  } catch (err) {
    console.error('Login error:', err);
    res.status(500).json({ success: false, error: 'ログイン中にエラーが起きました' });
  }
});

// GET /api/auth/me（ログイン必須）
// 今のユーザー情報を返す。
router.get('/me', authenticateToken, (req: AuthRequest, res: Response) => {
  if (!req.user) {
    res.status(401).json({ success: false, error: 'ログインが必要です' });
    return;
  }
  res.json({
    success: true,
    data: {
      user: {
        id: req.user.id,
        email: req.user.email,
        name: req.user.name,
        role: req.user.role,
        student_id: req.user.student_id,
      } satisfies AuthUser,
    },
  });
});

// POST /api/auth/register は作らない。
// 誰でも教員アカウントを作れたら困るため。アカウントは seed（初期データ）で作る。

export default router;
