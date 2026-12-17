import { Pool, types, type PoolClient, type QueryResultRow } from 'pg';

// ============================================================
// データベース接続（Express → PostgreSQL）
//
// 構成は「フロント → Expressバックエンド → PostgreSQL」。
// ローカル保存（SQLite app.db）は使わない。
// 接続文字列はサーバー側の環境変数 DATABASE_URL だけで受け取り、
// フロントエンド・コード・ログには出さない。
//
// 既存ルートの db.get / db.all / db.run という呼び方と、
// 「?」プレースホルダーを維持するための薄いラッパーを置く。
// 実行時は Postgres 用の $1, $2, ... に変換する。
// ============================================================

// bigint（id / COUNT(*)）はこのアプリの規模では number で安全に扱える。
// pg の既定では文字列で返るため、API の数値型を維持するよう変換する。
types.setTypeParser(20, (value: string) => Number(value));
// date 型は YYYY-MM-DD の文字列のまま返す（既存APIの形を維持する）。
types.setTypeParser(1082, (value: string) => value);

export interface DatabaseRunResult {
  lastID?: number;
  changes: number;
}

export interface Database {
  get<T = Record<string, any>>(
    sql: string,
    ...params: unknown[]
  ): Promise<T | undefined>;
  all<T = Record<string, any>>(
    sql: string,
    ...params: unknown[]
  ): Promise<T[]>;
  run(sql: string, ...params: unknown[]): Promise<DatabaseRunResult>;
  transaction<T>(work: (tx: Database) => Promise<T>): Promise<T>;
}

type Queryable = Pool | PoolClient;

let pool: Pool | null = null;
let database: Database | null = null;

function normalizeParams(params: unknown[]): unknown[] {
  // 既存コードには db.get(sql, [a, b]) と db.get(sql, a, b) の両方がある。
  if (params.length === 1 && Array.isArray(params[0])) {
    return params[0];
  }
  return params;
}

export function toPostgresPlaceholders(sql: string): string {
  let index = 0;
  return sql.replace(/\?/g, () => `$${++index}`);
}

function normalizeRow<T extends QueryResultRow>(row: T): T {
  // timestamptz は Date で返る。既存APIと同じく ISO 文字列にする。
  for (const [key, value] of Object.entries(row)) {
    if (value instanceof Date) {
      (row as Record<string, any>)[key] = value.toISOString();
    }
  }
  return row;
}

function createDatabase(queryable: Queryable, ownerPool?: Pool): Database {
  const query = async <T extends QueryResultRow>(
    sql: string,
    params: unknown[],
  ) => {
    const result = await queryable.query<T>(
      toPostgresPlaceholders(sql),
      normalizeParams(params),
    );
    return {
      rows: result.rows.map((row) => normalizeRow(row)),
      rowCount: result.rowCount ?? 0,
    };
  };

  const databaseClient: Database = {
    async get<T = Record<string, any>>(
      sql: string,
      ...params: unknown[]
    ): Promise<T | undefined> {
      const result = await query<QueryResultRow>(sql, params);
      return result.rows[0] as T | undefined;
    },

    async all<T = Record<string, any>>(
      sql: string,
      ...params: unknown[]
    ): Promise<T[]> {
      const result = await query<QueryResultRow>(sql, params);
      return result.rows as T[];
    },

    async run(sql: string, ...params: unknown[]): Promise<DatabaseRunResult> {
      const result = await query<QueryResultRow & { id?: number }>(sql, params);
      return {
        lastID: result.rows[0]?.id,
        changes: result.rowCount,
      };
    },

    async transaction<T>(work: (tx: Database) => Promise<T>): Promise<T> {
      if (!ownerPool) {
        // 既にトランザクション内なら、そのまま同じ接続で続ける。
        return work(databaseClient);
      }
      const client = await ownerPool.connect();
      try {
        await client.query('BEGIN');
        const result = await work(createDatabase(client));
        await client.query('COMMIT');
        return result;
      } catch (error) {
        await client.query('ROLLBACK');
        throw error;
      } finally {
        client.release();
      }
    },
  };

  return databaseClient;
}

function shouldUseSsl(connectionString: string): boolean {
  try {
    const url = new URL(connectionString);
    const sslMode = url.searchParams.get('sslmode');
    if (sslMode === 'disable') return false;
    if (sslMode) return true;
    // ホスティング先（現在の公開先を含む）では TLS が必要な場合がある。
    // ローカル PostgreSQL では使わない。
    return url.hostname.endsWith('.supabase.co')
      || url.hostname.endsWith('.pooler.supabase.com');
  } catch {
    return false;
  }
}

async function ensureDatabaseSchema(activePool: Pool): Promise<void> {
  // Express の JWT + bcrypt 認証で使うアカウント表。
  // Supabase 固有の Auth / profiles には依存しないため、
  // Express 用のアカウント表を PostgreSQL 内に持つ。
  // 学生・企業・メモも同じ PostgreSQL の
  // students / companies / selection_memos / guidance_memos を使う。
  // 新しい PostgreSQL へ移した場合でも起動できるよう、不足分だけ作る。
  // 既存テーブルは変更しない（詳細は docs/postgres-schema.sql）。
  await activePool.query(`
    CREATE TABLE IF NOT EXISTS public.students (
      id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
      name text NOT NULL CHECK (btrim(name) <> ''),
      created_at timestamptz NOT NULL DEFAULT now()
    );
    CREATE TABLE IF NOT EXISTS public.companies (
      id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
      student_id bigint NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
      company_name text NOT NULL CHECK (btrim(company_name) <> ''),
      job_type text NOT NULL DEFAULT '',
      status text NOT NULL DEFAULT '検討中'
        CHECK (status IN ('検討中', '応募済み', '書類選考', '一次面接', '二次面接', '最終面接', '内定', 'お見送り')),
      created_at timestamptz NOT NULL DEFAULT now()
    );
    CREATE TABLE IF NOT EXISTS public.selection_memos (
      id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
      company_id bigint NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
      next_selection_date date,
      memo text NOT NULL DEFAULT '',
      created_at timestamptz NOT NULL DEFAULT now()
    );
    CREATE TABLE IF NOT EXISTS public.guidance_memos (
      id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
      student_id bigint NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
      category text NOT NULL DEFAULT 'その他',
      memo text NOT NULL CHECK (btrim(memo) <> ''),
      next_guidance_date date,
      created_at timestamptz NOT NULL DEFAULT now()
    )
  `);
  await activePool.query(`
    CREATE TABLE IF NOT EXISTS public.app_users (
      id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
      email text NOT NULL,
      password_hash text NOT NULL,
      role text NOT NULL CHECK (role IN ('admin', 'teacher', 'student')),
      name text NOT NULL CHECK (btrim(name) <> ''),
      student_id bigint REFERENCES public.students(id) ON DELETE SET NULL,
      created_at timestamptz NOT NULL DEFAULT now(),
      CHECK (
        (role IN ('admin', 'teacher') AND student_id IS NULL)
        OR role = 'student'
      )
    )
  `);
  // 既存DBの role チェックを管理者（admin）対応に更新する。
  // role に触れる古いCHECK制約を外して、名前付きで付け直す（何度実行しても同じ）。
  await activePool.query(`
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
  await activePool.query(`
    CREATE UNIQUE INDEX IF NOT EXISTS app_users_email_lower_unique
      ON public.app_users (lower(email))
  `);
  await activePool.query(`
    CREATE UNIQUE INDEX IF NOT EXISTS app_users_student_id_unique
      ON public.app_users (student_id)
      WHERE student_id IS NOT NULL
  `);
  // Data API（anon / authenticated）からは読めないようにする。
  // Express は DATABASE_URL の接続で直接読むため影響を受けない。
  // 指導メモの既読・保存した検索条件（追加機能）
  await activePool.query(`ALTER TABLE public.guidance_memos ADD COLUMN IF NOT EXISTS read_at timestamptz`);
  await activePool.query(`
    CREATE TABLE IF NOT EXISTS public.saved_searches (
      id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
      teacher_id bigint NOT NULL,
      name text NOT NULL CHECK (btrim(name) <> ''),
      search text NOT NULL DEFAULT '',
      status text NOT NULL DEFAULT '',
      job_type text NOT NULL DEFAULT '',
      created_at timestamptz NOT NULL DEFAULT now()
    )`);
  // 管理者パスキー（WebAuthn）。公開鍵だけを保存する（秘密鍵はスマホ側）。
  await activePool.query(`
    CREATE TABLE IF NOT EXISTS public.admin_passkeys (
      id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
      user_id bigint NOT NULL REFERENCES public.app_users(id) ON DELETE CASCADE,
      credential_id text NOT NULL UNIQUE,
      public_key text NOT NULL,
      counter bigint NOT NULL DEFAULT 0,
      transports text NOT NULL DEFAULT '[]',
      created_at timestamptz NOT NULL DEFAULT now(),
      last_used_at timestamptz
    );
    CREATE TABLE IF NOT EXISTS public.webauthn_challenges (
      id text PRIMARY KEY,
      purpose text NOT NULL CHECK (purpose IN ('register', 'login')),
      user_id bigint REFERENCES public.app_users(id) ON DELETE CASCADE,
      challenge text NOT NULL,
      expires_at timestamptz NOT NULL,
      created_at timestamptz NOT NULL DEFAULT now()
    )`);
  await activePool.query('ALTER TABLE public.admin_passkeys ENABLE ROW LEVEL SECURITY');
  await activePool.query('ALTER TABLE public.webauthn_challenges ENABLE ROW LEVEL SECURITY');
  await activePool.query('ALTER TABLE public.app_users ENABLE ROW LEVEL SECURITY');
  await activePool.query(`
    DO $$
    BEGIN
      IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
        REVOKE ALL ON TABLE public.app_users, public.admin_passkeys, public.webauthn_challenges FROM anon;
      END IF;
      IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
        REVOKE ALL ON TABLE public.app_users, public.admin_passkeys, public.webauthn_challenges FROM authenticated;
      END IF;
    END
    $$
  `);
}

export async function connectDatabase(): Promise<Database> {
  if (database && pool) {
    return database;
  }

  const connectionString = process.env.DATABASE_URL?.trim();
  if (!connectionString) {
    throw new Error(
      'DATABASE_URL が設定されていません。'
      + 'backend/.env に PostgreSQL の接続文字列を設定してください。'
      + '現在の公開先では Supabase Dashboard → プロジェクト → Connect（または Settings → Database）で取得できます。'
      + '接続文字列は秘密情報なので、フロントエンドや GitHub には入れないでください。',
    );
  }

  const nextPool = new Pool({
    connectionString,
    ssl: shouldUseSsl(connectionString)
      ? { rejectUnauthorized: false }
      : undefined,
    max: Number(process.env.DATABASE_POOL_MAX || 10),
  });

  try {
    await nextPool.query('SELECT 1');
    await ensureDatabaseSchema(nextPool);
  } catch (error) {
    await nextPool.end().catch(() => undefined);
    const message = error instanceof Error ? error.message : String(error);
    throw new Error(
      'PostgreSQL に接続できませんでした。'
      + 'DATABASE_URL が正しいか、DBサーバーが停止していないか確認してください。'
      + `（詳細: ${message}）`,
    );
  }

  pool = nextPool;
  database = createDatabase(pool, pool);
  console.log('PostgreSQL database connected');
  return database;
}

export async function getDatabase(): Promise<Database> {
  if (!database) {
    database = await connectDatabase();
  }
  return database;
}

export async function closeDatabase(): Promise<void> {
  if (pool) {
    await pool.end();
    pool = null;
    database = null;
    console.log('Database connection closed');
  }
}
