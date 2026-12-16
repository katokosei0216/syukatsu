-- 就活サポートシステム PostgreSQL スキーマ
-- 構成: フロント（React + TypeScript）→ Express → PostgreSQL
-- Supabase は PostgreSQL の公開・ホスティング先として使う想定で、
-- Supabase 固有機能（Auth / RLS / Edge Functions）には依存しない。
-- 別の PostgreSQL へ移す場合も、このSQLと DATABASE_URL の変更で移せる。
--
-- 既存の公開DBには students / companies / selection_memos /
-- guidance_memos が既にあるため、IF NOT EXISTS で不足分だけ作る。
-- app_users は Express の JWT + bcrypt 認証用アカウント表で、
-- バックエンド起動時にも自動作成される。

begin;

create table if not exists public.students (
  id bigint generated always as identity primary key,
  name text not null check (btrim(name) <> ''),
  created_at timestamptz not null default now()
);

create table if not exists public.companies (
  id bigint generated always as identity primary key,
  student_id bigint not null references public.students(id) on delete cascade,
  company_name text not null check (btrim(company_name) <> ''),
  job_type text not null default '',
  status text not null default '検討中'
    check (status in ('検討中', '応募済み', '書類選考', '一次面接', '二次面接', '最終面接', '内定', 'お見送り')),
  created_at timestamptz not null default now()
);

create table if not exists public.selection_memos (
  id bigint generated always as identity primary key,
  company_id bigint not null references public.companies(id) on delete cascade,
  next_selection_date date,
  memo text not null default '',
  created_at timestamptz not null default now()
);

create table if not exists public.guidance_memos (
  id bigint generated always as identity primary key,
  student_id bigint not null references public.students(id) on delete cascade,
  category text not null default 'その他',
  memo text not null check (btrim(memo) <> ''),
  next_guidance_date date,
  created_at timestamptz not null default now()
);

-- Express 認証用アカウント。Supabase Auth の auth.users / profiles は使わない。
create table if not exists public.app_users (
  id bigint generated always as identity primary key,
  email text not null,
  password_hash text not null,
  role text not null check (role in ('teacher', 'student')),
  name text not null check (btrim(name) <> ''),
  student_id bigint references public.students(id) on delete set null,
  created_at timestamptz not null default now(),
  check (
    (role = 'teacher' and student_id is null)
    or role = 'student'
  )
);

create unique index if not exists app_users_email_lower_unique
  on public.app_users (lower(email));
create unique index if not exists app_users_student_id_unique
  on public.app_users (student_id)
  where student_id is not null;

create index if not exists companies_student_id_idx
  on public.companies (student_id);
create index if not exists selection_memos_company_id_idx
  on public.selection_memos (company_id);
create index if not exists selection_memos_next_date_idx
  on public.selection_memos (next_selection_date);
create index if not exists guidance_memos_student_id_idx
  on public.guidance_memos (student_id);
create index if not exists guidance_memos_next_date_idx
  on public.guidance_memos (next_guidance_date);

-- 公開先の Data API ロールが存在する場合だけ、パスワードハッシュ表を
-- フロント側APIから読めないようにする（通常の PostgreSQL では何もしない）。
alter table public.app_users enable row level security;
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    revoke all on table public.app_users from anon;
  end if;
  if exists (select 1 from pg_roles where rolname = 'authenticated') then
    revoke all on table public.app_users from authenticated;
  end if;
end
$$;

commit;
