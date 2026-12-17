import { Router, Response } from 'express';
import bcrypt from 'bcrypt';
import { getDatabase } from '../config/db.config';
import type { Account, CreateAccountRequest, ResetPasswordRequest, User } from '../types';
import type { AuthRequest } from '../middleware/auth';

// アカウント管理API（管理者専用）。
// app.ts で authenticateToken + requireAdmin を付けて登録される前提。
// 管理者が画面から教員・学生アカウントの作成・一覧・パスワード再設定・削除を行う。
// 管理者アカウント自体はここでは作れない・消せない・再設定できない
// （専用スクリプト create-admin でのみ扱う）。
// password_hash はどの返り値にも含めない。パスワード自体もログに出さない。
const router = Router();

// メールアドレスの簡易チェック（xxx@yyy.zzz の形かどうか）
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// パスワードの最小文字数（パスワード変更APIと合わせる）
const MIN_PASSWORD_LENGTH = 8;

// bcrypt のコスト（既存のパスワード変更APIと合わせる）
const BCRYPT_COST = 10;

// 一覧・作成の返り値に使う列（password_hash は取らない）
const ACCOUNT_COLUMNS = `
  u.id, u.email, u.role, u.name, u.student_id, u.created_at,
  s.name AS student_name
`;

// URLの :id を数値として読む。数値でなければ null（呼び出し側で404にする）
function parseAccountId(raw: string): number | null {
  const id = Number(raw);
  return Number.isInteger(id) && id > 0 ? id : null;
}

// GET /api/accounts
// アカウント一覧（紐づく学生名つき）。password_hash は返さない。
router.get('/', async (_req: AuthRequest, res: Response) => {
  try {
    const db = await getDatabase();
    const accounts = await db.all<Account[]>(`
      SELECT ${ACCOUNT_COLUMNS}
      FROM app_users u
      LEFT JOIN students s ON s.id = u.student_id
      ORDER BY u.id
    `);
    res.json({ success: true, data: accounts });
  } catch (err) {
    console.error('Accounts list error:', err);
    res.status(500).json({ success: false, error: 'アカウント一覧の取得に失敗しました' });
  }
});

// POST /api/accounts
// アカウントを作成する。メール重複は409、入力の不備は400。
// 成功：201 { success: true, data: 作成したアカウント }
router.post('/', async (req: AuthRequest, res: Response) => {
  const { email, name, password, role, student_id } = (req.body ?? {}) as Partial<CreateAccountRequest>;

  if (typeof email !== 'string' || !EMAIL_PATTERN.test(email.trim())) {
    res.status(400).json({ success: false, error: 'メールアドレスの形式が正しくありません' });
    return;
  }
  if (typeof name !== 'string' || !name.trim()) {
    res.status(400).json({ success: false, error: '名前を入力してください' });
    return;
  }
  if (typeof password !== 'string' || password.length < MIN_PASSWORD_LENGTH) {
    res.status(400).json({ success: false, error: `パスワードは${MIN_PASSWORD_LENGTH}文字以上にしてください` });
    return;
  }
  if (role !== 'teacher' && role !== 'student') {
    res.status(400).json({ success: false, error: '役割は教員か学生のどちらかを選んでください（管理者はここでは作れません）' });
    return;
  }
  if (student_id !== undefined && student_id !== null
    && (!Number.isInteger(student_id) || student_id <= 0)) {
    res.status(400).json({ success: false, error: '紐づける学生の指定が正しくありません' });
    return;
  }
  // 学生データへの紐づけは学生アカウント用。教員アカウントには付けない
  // （付けたままにすると、学生側の画面で教員が学生として扱われる恐れがあるため）
  if (role === 'teacher' && student_id != null) {
    res.status(400).json({ success: false, error: '教員アカウントには学生を紐づけられません' });
    return;
  }

  try {
    const db = await getDatabase();

    // メール重複チェック（大文字・小文字の違いだけの重複も防ぐ）
    const existing = await db.get<{ id: number }>(
      'SELECT id FROM app_users WHERE lower(email) = lower(?)',
      [email.trim()],
    );
    if (existing) {
      res.status(409).json({ success: false, error: 'このメールアドレスのアカウントはすでにあります' });
      return;
    }

    if (student_id != null) {
      const student = await db.get<{ id: number }>(
        'SELECT id FROM students WHERE id = ?',
        [student_id],
      );
      if (!student) {
        res.status(400).json({ success: false, error: '紐づける学生が見つかりません' });
        return;
      }
      // 1人の学生データに複数のアカウントを紐づけると、誰のデータか分からなくなるため防ぐ
      const linked = await db.get<{ id: number }>(
        'SELECT id FROM app_users WHERE student_id = ?',
        [student_id],
      );
      if (linked) {
        res.status(409).json({ success: false, error: 'この学生にはすでにアカウントが紐づいています' });
        return;
      }
    }

    const passwordHash = await bcrypt.hash(password, BCRYPT_COST);
    const result = await db.run(
      'INSERT INTO app_users (email, password_hash, role, name, student_id) VALUES (?, ?, ?, ?, ?) RETURNING id',
      [email.trim(), passwordHash, role, name.trim(), student_id ?? null],
    );

    const created = await db.get<Account>(`
      SELECT ${ACCOUNT_COLUMNS}
      FROM app_users u
      LEFT JOIN students s ON s.id = u.student_id
      WHERE u.id = ?
    `, [result.lastID]);
    res.status(201).json({ success: true, data: created });
  } catch (err) {
    // パスワード自体はログに出さない
    console.error('Account create error:', err);
    res.status(500).json({ success: false, error: 'アカウントの作成に失敗しました' });
  }
});

// PUT /api/accounts/:id/password
// 管理者によるパスワード再設定（現在のパスワードは不要）。
// 自分のアカウントも再設定できるが、通常はパスワード変更画面を使う。
// 対象がなければ404、新しいパスワードが短ければ400。
router.put('/:id/password', async (req: AuthRequest, res: Response) => {
  const id = parseAccountId(req.params.id);
  const { newPassword } = (req.body ?? {}) as Partial<ResetPasswordRequest>;

  if (typeof newPassword !== 'string' || newPassword.length < MIN_PASSWORD_LENGTH) {
    res.status(400).json({ success: false, error: `新しいパスワードは${MIN_PASSWORD_LENGTH}文字以上にしてください` });
    return;
  }

  try {
    const db = await getDatabase();
    const user = id === null
      ? undefined
      : await db.get<Pick<User, 'id' | 'role'>>('SELECT id, role FROM app_users WHERE id = ?', [id]);
    if (!user) {
      res.status(404).json({ success: false, error: 'アカウントが見つかりません' });
      return;
    }
    if (user.role === 'admin') {
      res.status(403).json({ success: false, error: '管理者アカウントのパスワードはここでは再設定できません' });
      return;
    }

    const passwordHash = await bcrypt.hash(newPassword, BCRYPT_COST);
    await db.run('UPDATE app_users SET password_hash = ? WHERE id = ?', [passwordHash, user.id]);
    res.json({ success: true, data: { message: 'パスワードを再設定しました' } });
  } catch (err) {
    // パスワード自体はログに出さない
    console.error('Account password reset error:', err);
    res.status(500).json({ success: false, error: 'パスワードの再設定に失敗しました' });
  }
});

// DELETE /api/accounts/:id
// アカウントを削除する。学生データ（students以下）は消さない。
// 自分自身は削除不可（ログインできなくなる事故防止）。
// 管理者アカウントはここでは削除不可（専用スクリプト／DBでのみ）。
// 最後の教員アカウントも削除不可（誰も管理できなくなるため）。
// 対象がなければ404。
router.delete('/:id', async (req: AuthRequest, res: Response) => {
  const id = parseAccountId(req.params.id);

  try {
    const db = await getDatabase();
    const user = id === null
      ? undefined
      : await db.get<Pick<User, 'id' | 'role'>>('SELECT id, role FROM app_users WHERE id = ?', [id]);
    if (!user) {
      res.status(404).json({ success: false, error: 'アカウントが見つかりません' });
      return;
    }
    if (user.role === 'admin') {
      res.status(403).json({ success: false, error: '管理者アカウントはここでは削除できません' });
      return;
    }
    if (req.user && user.id === req.user.id) {
      res.status(400).json({ success: false, error: '自分自身のアカウントは削除できません' });
      return;
    }
    if (user.role === 'teacher') {
      const row = await db.get<{ count: number }>(
        "SELECT COUNT(*) AS count FROM app_users WHERE role = 'teacher'",
      );
      if (row && row.count <= 1) {
        res.status(400).json({ success: false, error: '最後の教員アカウントは削除できません' });
        return;
      }
    }

    await db.run('DELETE FROM app_users WHERE id = ?', [user.id]);
    res.json({ success: true, data: { message: 'アカウントを削除しました' } });
  } catch (err) {
    console.error('Account delete error:', err);
    res.status(500).json({ success: false, error: 'アカウントの削除に失敗しました' });
  }
});

export default router;
