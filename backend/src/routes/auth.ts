import { Router, Response } from 'express';
import bcrypt from 'bcrypt';
import { getDatabase } from '../config/db.config';
import type { AuthUser, ChangePasswordRequest, LoginRequest, User, UserRole } from '../types';
import { authenticateToken, signToken, isAllowedAdminEmail, type AuthRequest } from '../middleware/auth';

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
// デモ用: DEMO_ANY_EMAIL_LOGIN=true のときだけ、未登録の適当な
// メールアドレス＋適当なパスワードでも入れる（発表で他の人が触る用）。
// 既定（未設定/false）では今まで通り登録済みアカウントだけ。
// 本番ではこの環境変数を付けない／false にすること。
const demoAnyEmailLogin = () => process.env.DEMO_ANY_EMAIL_LOGIN === 'true';

router.post('/login', async (req: AuthRequest, res: Response) => {
  const { email, password, role } = req.body as LoginRequest;

  if (!email || !password) {
    res.status(400).json({ success: false, error: 'メールアドレスとパスワードを入力してください' });
    return;
  }

  try {
    const db = await getDatabase();
    const user = await db.get<User>(
      'SELECT id, email, password_hash, role, name, student_id, created_at FROM app_users WHERE email = ?',
      [email.trim()],
    );

    // ユーザーがいない・パスワードが違うときは同じ文言にする
    // （メールが存在するかどうかを教えないため）
    if (!user) {
      // デモ用（環境変数で有効化したときだけ）: 未登録メアドでも、
      // 入口（教員／生徒）かドメイン（@teacher.com／@student.com）で
      // 役割を決め、既存デモアカウントに紐づけて入れる。
      // 登録済みメアドは対象外（パスワード確認を必ず通す）。
      if (demoAnyEmailLogin()) {
        const entered = email.trim().toLowerCase();
        // 管理者メールでのデモログインは絶対にさせない
        // （適当なメアドで管理者になりすませないため）
        if ((process.env.ADMIN_EMAILS || '').trim() && isAllowedAdminEmail(entered)) {
          res.status(401).json({ success: false, error: 'メールアドレスかパスワードが違います' });
          return;
        }
        const demoRole: UserRole | null =
          role === 'teacher' || role === 'student'
            ? role
            : entered.endsWith('@teacher.com')
              ? 'teacher'
              : entered.endsWith('@student.com')
                ? 'student'
                : null;
        if (demoRole && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(entered)) {
          // 生徒は田中01（student_id=1）に紐づくデモ生徒を優先する
          const demoUser = await db.get<User>(
            `SELECT id, email, password_hash, role, name, student_id, created_at
             FROM app_users
             WHERE role = ? AND role IN ('teacher', 'student') ${demoRole === 'student' ? 'AND student_id IS NOT NULL' : ''}
             ORDER BY ${demoRole === 'student' ? 'CASE WHEN student_id = 1 THEN 0 ELSE 1 END,' : ''}
                      CASE WHEN email LIKE 'demo-%' THEN 0 ELSE 1 END, id
             LIMIT 1`,
            [demoRole],
          );
          if (demoUser) {
            const authUser: AuthUser = {
              id: demoUser.id,
              email: entered,
              name: demoUser.name,
              role: demoUser.role,
              student_id: demoUser.student_id,
            };
            const token = signToken(authUser);
            res.json({ success: true, data: { token, user: authUser } });
            return;
          }
        }
      }
      res.status(401).json({ success: false, error: 'メールアドレスかパスワードが違います' });
      return;
    }

    const ok = await bcrypt.compare(password, user.password_hash);
    // 管理者は ADMIN_EMAILS（設定時）に入っているメールだけ。
    // 違う場合はパスワード違いと同じ文言で弾く
    // ADMIN_PASSKEY_ONLY=true のとき、管理者はパスワードでは入れず
    // パスキーだけになる（パスキー登録後に有効化する想定）
    if (ok && user.role === 'admin' && process.env.ADMIN_PASSKEY_ONLY === 'true') {
      res.status(401).json({ success: false, error: '管理者はパスキーでログインしてください' });
      return;
    }
    if (ok && user.role === 'admin' && !isAllowedAdminEmail(user.email)) {
      res.status(401).json({ success: false, error: 'メールアドレスかパスワードが違います' });
      return;
    }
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

// PUT /api/auth/password（ログイン必須）
// 自分のパスワードを変更する。ユーザーIDはトークンから取り、
// body のIDは使わない（他人のパスワードを変えられないようにするため）。
// 成功：{ success: true, data: { message: 'パスワードを変更しました' } }
// 現在のパスワードが違う：401／新しいパスワードが短い・現在と同じ：400
router.put('/password', authenticateToken, async (req: AuthRequest, res: Response) => {
  if (!req.user) {
    res.status(401).json({ success: false, error: 'ログインが必要です' });
    return;
  }

  const { currentPassword, newPassword } = (req.body ?? {}) as Partial<ChangePasswordRequest>;

  if (typeof currentPassword !== 'string' || !currentPassword
    || typeof newPassword !== 'string' || !newPassword) {
    res.status(400).json({ success: false, error: '現在のパスワードと新しいパスワードを入力してください' });
    return;
  }
  if (newPassword.length < 8) {
    res.status(400).json({ success: false, error: '新しいパスワードは8文字以上にしてください' });
    return;
  }
  if (newPassword === currentPassword) {
    res.status(400).json({ success: false, error: '新しいパスワードは現在のパスワードと違うものにしてください' });
    return;
  }

  try {
    const db = await getDatabase();
    const user = await db.get<User>(
      'SELECT id, email, password_hash, role, name, student_id, created_at FROM app_users WHERE id = ?',
      [req.user.id],
    );
    if (!user) {
      res.status(401).json({ success: false, error: 'ログインが必要です' });
      return;
    }
    // デモ用「適当なメアド」で入った場合は、紐づくデモアカウントの
    // パスワードを変えられないようにする
    if (req.user.email !== user.email) {
      res.status(403).json({ success: false, error: 'デモ用ログインではパスワードを変更できません' });
      return;
    }

    const ok = await bcrypt.compare(currentPassword, user.password_hash);
    if (!ok) {
      res.status(401).json({ success: false, error: '現在のパスワードが違います' });
      return;
    }

    const passwordHash = await bcrypt.hash(newPassword, 10);
    await db.run('UPDATE app_users SET password_hash = ? WHERE id = ?', [passwordHash, user.id]);
    res.json({ success: true, data: { message: 'パスワードを変更しました' } });
  } catch (err) {
    // パスワード自体はログに出さない
    console.error('Change password error:', err);
    res.status(500).json({ success: false, error: 'パスワード変更中にエラーが起きました' });
  }
});

// POST /api/auth/register は作らない。
// 誰でも教員アカウントを作れたら困るため。アカウントは seed（初期データ）で作る。

export default router;
