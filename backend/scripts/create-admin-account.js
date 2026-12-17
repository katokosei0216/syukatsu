// 管理者アカウントを PostgreSQL の app_users に作る／更新する。
// アカウント管理が見れるのは管理者だけ。管理者は画面・APIからは作れず、
// このスクリプト（DB接続情報を持つ人だけが実行できる）でのみ作る。
// 使い方: cd backend && npm run create-admin
// 任意の追加制限として、バックエンド環境変数 ADMIN_EMAILS に
// 管理者のメールを設定すると、そのメールだけが管理者として扱われる。
// backend/.env の DATABASE_URL を使う。パスワードは画面・ファイルに残さず、
// bcrypt ハッシュだけを保存する。Supabase 固有機能には依存しない。
const path = require('path');
const readline = require('readline');
const bcrypt = require('bcrypt');
const { Pool } = require('pg');

require('dotenv').config({ path: path.join(__dirname, '..', '.env') });

function ask(question) {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  return new Promise((resolve) => {
    rl.question(question, (answer) => {
      rl.close();
      resolve(answer.trim());
    });
  });
}

function askPassword(question) {
  if (!process.stdin.isTTY) {
    return ask(question);
  }
  return new Promise((resolve) => {
    const stdin = process.stdin;
    let value = '';
    process.stdout.write(question);
    stdin.setRawMode(true);
    stdin.resume();
    stdin.setEncoding('utf8');
    const onData = (chunk) => {
      for (const ch of chunk) {
        if (ch === '\n' || ch === '\r' || ch === '\u0004') {
          stdin.setRawMode(false);
          stdin.pause();
          stdin.removeListener('data', onData);
          process.stdout.write('\n');
          resolve(value);
          return;
        }
        if (ch === '\u0003') {
          stdin.setRawMode(false);
          process.stdout.write('\n');
          process.exit(130);
        }
        if (ch === '\u007f' || ch === '\b') {
          value = value.slice(0, -1);
        } else {
          value += ch;
        }
      }
    };
    stdin.on('data', onData);
  });
}

function shouldUseSsl(connectionString) {
  try {
    const url = new URL(connectionString);
    const sslMode = url.searchParams.get('sslmode');
    if (sslMode === 'disable') return false;
    if (sslMode) return true;
    return url.hostname.endsWith('.supabase.co')
      || url.hostname.endsWith('.pooler.supabase.com');
  } catch {
    return false;
  }
}

async function main() {
  const connectionString = (process.env.DATABASE_URL || '').trim();
  if (!connectionString) {
    console.error('DATABASE_URL が設定されていません。backend/.env に PostgreSQL の接続文字列を設定してください。');
    process.exit(1);
  }

  const email = (await ask('管理者アカウントのメールアドレス: ')).trim();
  const name = (await ask('表示名（例: 管理者）: ')).trim();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    console.error('メールアドレスの形式が正しくありません。');
    process.exit(1);
  }
  if (!name) {
    console.error('表示名を入力してください。');
    process.exit(1);
  }
  const password = await askPassword('パスワード（12文字以上・管理者用に長めに）: ');
  const passwordAgain = await askPassword('パスワード（確認）: ');
  if (password.length < 12) {
    console.error('管理者パスワードは12文字以上にしてください。');
    process.exit(1);
  }
  if (password !== passwordAgain) {
    console.error('パスワードが一致しません。');
    process.exit(1);
  }

  const pool = new Pool({
    connectionString,
    ssl: shouldUseSsl(connectionString) ? { rejectUnauthorized: false } : undefined,
  });
  try {
    await pool.query(`
      CREATE TABLE IF NOT EXISTS public.students (
        id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        name text NOT NULL CHECK (btrim(name) <> ''),
        created_at timestamptz NOT NULL DEFAULT now()
      )
    `);
    await pool.query(`
      CREATE TABLE IF NOT EXISTS public.app_users (
        id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        email text NOT NULL,
        password_hash text NOT NULL,
        role text NOT NULL CHECK (role IN ('admin', 'teacher', 'student')),
        name text NOT NULL CHECK (btrim(name) <> ''),
        student_id bigint REFERENCES public.students(id) ON DELETE SET NULL,
        created_at timestamptz NOT NULL DEFAULT now(),
        CHECK ((role IN ('admin', 'teacher') AND student_id IS NULL) OR role = 'student')
      )
    `);
    await pool.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS app_users_email_lower_unique
        ON public.app_users (lower(email))
    `);
    await pool.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS app_users_student_id_unique
        ON public.app_users (student_id) WHERE student_id IS NOT NULL
    `);
    await pool.query('ALTER TABLE public.app_users ENABLE ROW LEVEL SECURITY');

    // 既存DBの role チェックを管理者対応に更新する（バックエンド起動時と同じ）
    await pool.query(`
      DO $$
      DECLARE c record;
      BEGIN
        FOR c IN
          SELECT conname FROM pg_constraint
          WHERE conrelid = 'public.app_users'::regclass
            AND contype = 'c'
            AND pg_get_constraintdef(oid) LIKE '%role%'
        LOOP
          EXECUTE format('ALTER TABLE public.app_users DROP CONSTRAINT %I', c.conname);
        END LOOP;
        ALTER TABLE public.app_users
          ADD CONSTRAINT app_users_role_check
          CHECK (role IN ('admin', 'teacher', 'student'));
        ALTER TABLE public.app_users
          ADD CONSTRAINT app_users_student_link_check
          CHECK ((role IN ('admin', 'teacher') AND student_id IS NULL) OR role = 'student');
      END
      $$
    `);

    const passwordHash = await bcrypt.hash(password, 10);
    const result = await pool.query(
      `INSERT INTO public.app_users (email, password_hash, role, name, student_id)
       VALUES ($1, $2, 'admin', $3, NULL)
       ON CONFLICT (lower(email)) DO UPDATE
         SET password_hash = EXCLUDED.password_hash,
             role = 'admin',
             name = EXCLUDED.name,
             student_id = NULL
       RETURNING id, email, role, name`,
      [email, passwordHash, name],
    );
    const user = result.rows[0];
    console.log(`管理者アカウントを登録しました: ${user.email} / ${user.role} / ${user.name}`);
  } finally {
    await pool.end();
  }
}

main().catch((error) => {
  console.error('管理者アカウントの登録に失敗しました:', error.message);
  process.exit(1);
});
