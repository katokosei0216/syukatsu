import { Router, Response } from 'express';
import { randomUUID } from 'crypto';
import {
  generateAuthenticationOptions,
  generateRegistrationOptions,
  verifyAuthenticationResponse,
  verifyRegistrationResponse,
} from '@simplewebauthn/server';
import type {
  AuthenticationResponseJSON,
  AuthenticatorTransport,
  RegistrationResponseJSON,
} from '@simplewebauthn/server';
import { getDatabase, type Database } from '../config/db.config';
import type { AuthUser, User } from '../types';
import {
  authenticateToken,
  isAllowedAdminEmail,
  requireAdmin,
  signToken,
  type AuthRequest,
} from '../middleware/auth';

// 管理者パスキー（WebAuthn）。
// - 登録: 管理者としてログイン済みの人だけ（初回は create-admin で作った
//   管理者アカウントでパスワードログインしてから登録する）。
//   誰でも登録できる公開エンドポイントは作らない。
// - ログイン: 登録済みパスキーを持つ管理者だけ。教員・生徒・
//   デモ用「適当なメアド」では管理者になれない。
// - RP ID / origin は環境変数で指定する（本番ドメインに合わせる）:
//     WEBAUTHN_RP_ID=syukatsu-virid.vercel.app
//     WEBAUTHN_ORIGIN=https://syukatsu-virid.vercel.app
//   未設定のときはパスキー機能を無効にして 503 を返す。

const router = Router();

function rpConfig(): { rpID: string; origin: string; rpName: string } | null {
  const rpID = (process.env.WEBAUTHN_RP_ID || '').trim();
  const origin = (process.env.WEBAUTHN_ORIGIN || '').trim().replace(/\/$/, '');
  if (!rpID || !origin) return null;
  return { rpID, origin, rpName: (process.env.WEBAUTHN_RP_NAME || '就活サポートシステム').trim() };
}

function toAuthUser(user: User): AuthUser {
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    role: user.role,
    student_id: user.student_id,
  };
}

interface PasskeyRow {
  id: number;
  user_id: number;
  credential_id: string;
  public_key: string;
  counter: number;
  transports: string;
}

// チャレンジはDBに短時間だけ保存し、検証時に1回だけ使って消す
async function saveChallenge(
  db: Database,
  purpose: 'register' | 'login',
  userId: number | null,
  challenge: string,
): Promise<string> {
  const id = randomUUID();
  await db.run(
    `INSERT INTO public.webauthn_challenges (id, purpose, user_id, challenge, expires_at)
     VALUES (?, ?, ?, ?, now() + interval '5 minutes')`,
    [id, purpose, userId, challenge],
  );
  // 期限切れの掃除（ついでに）
  await db.run('DELETE FROM public.webauthn_challenges WHERE expires_at < now()');
  return id;
}

async function takeChallenge(
  db: Database,
  id: unknown,
  purpose: 'register' | 'login',
  userId: number | null,
): Promise<string | null> {
  if (typeof id !== 'string' || !id) return null;
  const row = await db.get<{ challenge: string; user_id: number | null }>(
    `DELETE FROM public.webauthn_challenges
     WHERE id = ? AND purpose = ? AND expires_at >= now()
     RETURNING challenge, user_id`,
    [id, purpose],
  );
  if (!row) return null;
  // 登録用は発行した管理者本人のチャレンジだけ使える
  if (purpose === 'register' && row.user_id !== userId) return null;
  return row.challenge;
}

function parseTransports(value: string): AuthenticatorTransport[] | undefined {
  try {
    const parsed = JSON.parse(value) as unknown;
    return Array.isArray(parsed) ? (parsed as AuthenticatorTransport[]) : undefined;
  } catch {
    return undefined;
  }
}

// POST /api/auth/passkey/register/options（管理者ログイン必須）
router.post(
  '/register/options',
  authenticateToken,
  requireAdmin,
  async (req: AuthRequest, res: Response) => {
    const config = rpConfig();
    if (!config) {
      res.status(503).json({ success: false, error: 'パスキーが設定されていません（WEBAUTHN_RP_ID / WEBAUTHN_ORIGIN）' });
      return;
    }
    try {
      const db = await getDatabase();
      const existing = await db.all<PasskeyRow>(
        'SELECT * FROM public.admin_passkeys WHERE user_id = ?',
        [req.user!.id],
      );
      const options = await generateRegistrationOptions({
        rpName: config.rpName,
        rpID: config.rpID,
        userName: req.user!.email,
        userID: new TextEncoder().encode(String(req.user!.id)),
        userDisplayName: req.user!.name,
        attestationType: 'none',
        excludeCredentials: existing.map((cred) => ({
          id: cred.credential_id,
          transports: parseTransports(cred.transports),
        })),
        authenticatorSelection: {
          // スマホのパスキー（discoverable credential）で、
          // メール入力なしでもログインできるようにする
          residentKey: 'required',
          userVerification: 'required',
        },
      });
      const challengeId = await saveChallenge(db, 'register', req.user!.id, options.challenge);
      res.json({ success: true, data: { challengeId, options } });
    } catch (err) {
      console.error('Passkey register options error:', err);
      res.status(500).json({ success: false, error: 'パスキー登録の準備に失敗しました' });
    }
  },
);

// POST /api/auth/passkey/register/verify（管理者ログイン必須）
router.post(
  '/register/verify',
  authenticateToken,
  requireAdmin,
  async (req: AuthRequest, res: Response) => {
    const config = rpConfig();
    if (!config) {
      res.status(503).json({ success: false, error: 'パスキーが設定されていません（WEBAUTHN_RP_ID / WEBAUTHN_ORIGIN）' });
      return;
    }
    const { challengeId, response } = (req.body ?? {}) as {
      challengeId?: unknown;
      response?: RegistrationResponseJSON;
    };
    if (!response) {
      res.status(400).json({ success: false, error: 'パスキーの応答がありません' });
      return;
    }
    try {
      const db = await getDatabase();
      const challenge = await takeChallenge(db, challengeId, 'register', req.user!.id);
      if (!challenge) {
        res.status(400).json({ success: false, error: '有効期限が切れました。もう一度登録してください' });
        return;
      }
      const verification = await verifyRegistrationResponse({
        response,
        expectedChallenge: challenge,
        expectedOrigin: config.origin,
        expectedRPID: config.rpID,
        requireUserVerification: true,
      });
      if (!verification.verified) {
        res.status(400).json({ success: false, error: 'パスキーを確認できませんでした' });
        return;
      }
      const credential = verification.registrationInfo.credential;
      await db.run(
        `INSERT INTO public.admin_passkeys
           (user_id, credential_id, public_key, counter, transports)
         VALUES (?, ?, ?, ?, ?)
         ON CONFLICT (credential_id) DO NOTHING`,
        [
          req.user!.id,
          credential.id,
          Buffer.from(credential.publicKey).toString('base64url'),
          credential.counter,
          JSON.stringify(credential.transports ?? response.response.transports ?? []),
        ],
      );
      res.json({ success: true, data: { message: 'パスキーを登録しました' } });
    } catch (err) {
      console.error('Passkey register verify error:', err);
      res.status(400).json({ success: false, error: 'パスキーを登録できませんでした' });
    }
  },
);

// POST /api/auth/passkey/login/options（公開）
// メールがあればその管理者のパスキーだけを候補にし、なければ
// discoverable credential（スマホのパスキー一覧）から選ばせる。
// 管理者がいるかどうかは返答からは分からない形にする。
router.post('/login/options', async (req: AuthRequest, res: Response) => {
  const config = rpConfig();
  if (!config) {
    res.status(503).json({ success: false, error: 'パスキーが設定されていません（WEBAUTHN_RP_ID / WEBAUTHN_ORIGIN）' });
    return;
  }
  try {
    const db = await getDatabase();
    const email = typeof req.body?.email === 'string' ? req.body.email.trim() : '';
    let allowCredentials: { id: string; transports?: AuthenticatorTransport[] }[] = [];
    if (email) {
      const rows = await db.all<PasskeyRow>(
        `SELECT p.* FROM public.admin_passkeys p
         JOIN public.app_users u ON u.id = p.user_id
         WHERE lower(u.email) = lower(?) AND u.role = 'admin'`,
        [email],
      );
      allowCredentials = rows.map((cred) => ({
        id: cred.credential_id,
        transports: parseTransports(cred.transports),
      }));
    }
    const options = await generateAuthenticationOptions({
      rpID: config.rpID,
      allowCredentials,
      userVerification: 'required',
    });
    const challengeId = await saveChallenge(db, 'login', null, options.challenge);
    res.json({ success: true, data: { challengeId, options } });
  } catch (err) {
    console.error('Passkey login options error:', err);
    res.status(500).json({ success: false, error: 'パスキーログインの準備に失敗しました' });
  }
});

// POST /api/auth/passkey/login/verify（公開）
// 署名を検証し、管理者アカウントに紐づくパスキーのときだけトークンを発行する。
router.post('/login/verify', async (req: AuthRequest, res: Response) => {
  const config = rpConfig();
  if (!config) {
    res.status(503).json({ success: false, error: 'パスキーが設定されていません（WEBAUTHN_RP_ID / WEBAUTHN_ORIGIN）' });
    return;
  }
  const { challengeId, response } = (req.body ?? {}) as {
    challengeId?: unknown;
    response?: AuthenticationResponseJSON;
  };
  if (!response?.id) {
    res.status(400).json({ success: false, error: 'パスキーの応答がありません' });
    return;
  }
  try {
    const db = await getDatabase();
    const challenge = await takeChallenge(db, challengeId, 'login', null);
    if (!challenge) {
      res.status(400).json({ success: false, error: '有効期限が切れました。もう一度ログインしてください' });
      return;
    }
    const cred = await db.get<PasskeyRow>(
      'SELECT * FROM public.admin_passkeys WHERE credential_id = ?',
      [response.id],
    );
    if (!cred) {
      res.status(401).json({ success: false, error: 'パスキーを確認できませんでした' });
      return;
    }
    const user = await db.get<User>(
      'SELECT id, email, password_hash, role, name, student_id, created_at FROM app_users WHERE id = ?',
      [cred.user_id],
    );
    // 管理者以外・許可リスト外のメールは、署名が合っても通さない
    if (!user || user.role !== 'admin' || !isAllowedAdminEmail(user.email)) {
      res.status(401).json({ success: false, error: 'パスキーを確認できませんでした' });
      return;
    }
    const verification = await verifyAuthenticationResponse({
      response,
      expectedChallenge: challenge,
      expectedOrigin: config.origin,
      expectedRPID: config.rpID,
      requireUserVerification: true,
      credential: {
        id: cred.credential_id,
        publicKey: new Uint8Array(Buffer.from(cred.public_key, 'base64url')),
        counter: Number(cred.counter),
        transports: parseTransports(cred.transports),
      },
    });
    if (!verification.verified) {
      res.status(401).json({ success: false, error: 'パスキーを確認できませんでした' });
      return;
    }
    await db.run(
      'UPDATE public.admin_passkeys SET counter = ?, last_used_at = now() WHERE id = ?',
      [verification.authenticationInfo.newCounter, cred.id],
    );
    const authUser = toAuthUser(user);
    const token = signToken(authUser);
    res.json({ success: true, data: { token, user: authUser } });
  } catch (err) {
    console.error('Passkey login verify error:', err);
    res.status(401).json({ success: false, error: 'パスキーを確認できませんでした' });
  }
});

export default router;
