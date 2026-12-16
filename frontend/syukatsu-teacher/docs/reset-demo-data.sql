-- 就活サポートシステム デモデータ リセット関数（Supabase / Postgres）
-- ============================================================
-- 使い方（1回だけ）:
--   Supabase Dashboard > SQL Editor にこのファイル全体を貼って実行する。
--   これで RPC 関数 public.reset_demo_data() が登録され、
--   教員アプリの「デモデータをリセット」ボタンから呼べるようになる。
--
-- やること:
--   デモデータ（students / companies / selection_memos / guidance_memos）
--   を全部消し、seed-demo.sql 相当（学生12名・企業16件・選考メモ15件・
--   指導メモ9件、日付は実行日 Asia/Tokyo 基準）を再投入する。
--   profiles と auth.users（デモ教員・デモ生徒アカウント）は消さない。
--   学生アカウントは新しい「田中01」に付け替える。
--
-- 安全策:
--   教員（profiles.role = 'teacher'）以外が呼ぶと例外で止まる。
--   security definer だが、冒頭で is_teacher() を必ず確認する。
--   anon / 未ログインには実行権限を付けない。
-- ============================================================

create or replace function public.reset_demo_data()
returns void
language plpgsql
security definer
set search_path = public
as $func$
declare
  v_today date := (now() at time zone 'Asia/Tokyo')::date;
  v_student_id bigint;
  v_company_id bigint;
  v_company_id_2 bigint;
  v_tanaka_id bigint;
  v_old_student_ids bigint[];
begin
  if not public.is_teacher() then
    raise exception 'デモデータのリセットは教員アカウントだけが実行できます';
  end if;

  -- 学生アカウントが紐づく学生行は、profiles の check 制約
  -- （role='student' は student_id 必須）に当たらないよう削除を免れさせ、
  -- 再投入後に新しい田中01へ付け替えてから旧行を消す。
  v_old_student_ids := array(
    select student_id from public.profiles
     where role = 'student' and student_id is not null
  );

  delete from public.selection_memos;
  delete from public.guidance_memos;
  delete from public.companies;
  delete from public.students
   where id <> all (coalesce(v_old_student_ids, array[]::bigint[]));

  -- ------------------------------------------------------------
  -- 田中01（内定）
  -- ------------------------------------------------------------
  insert into public.students (name) values ('田中01')
    returning id into v_student_id;
  v_tanaka_id := v_student_id;
  insert into public.companies (student_id, company_name, job_type, status)
    values (v_student_id, '日立製作所', 'SE', '内定')
    returning id into v_company_id;
  insert into public.selection_memos (company_id, next_selection_date, memo, created_at)
    values (v_company_id, null, '内定承諾書を提出済み。入社手続きの案内待ち。',
            ((v_today - 5)::timestamp + interval '10 hours') at time zone 'Asia/Tokyo');
  insert into public.guidance_memos (student_id, category, memo, next_guidance_date, created_at)
    values (v_student_id, 'その他', '内定後の手続きについて確認した。', null,
            ((v_today - 4)::timestamp + interval '10 hours') at time zone 'Asia/Tokyo');

  -- ------------------------------------------------------------
  -- 佐藤02（二次面接が3日後、次回指導日が2日後）
  -- ------------------------------------------------------------
  insert into public.students (name) values ('佐藤02')
    returning id into v_student_id;
  insert into public.companies (student_id, company_name, job_type, status)
    values (v_student_id, 'みずほ銀行', '総務', '二次面接')
    returning id into v_company_id;
  insert into public.companies (student_id, company_name, job_type, status)
    values (v_student_id, 'リクルート', 'SE', '応募済み')
    returning id into v_company_id_2;
  insert into public.selection_memos (company_id, next_selection_date, memo, created_at)
    values (v_company_id, v_today + 3, '一次面接を通過。二次面接は志望動機を深掘りされる想定。',
            ((v_today - 2)::timestamp + interval '10 hours') at time zone 'Asia/Tokyo');
  insert into public.selection_memos (company_id, next_selection_date, memo, created_at)
    values (v_company_id_2, null, 'エントリーシート提出済み。結果待ち。',
            ((v_today - 6)::timestamp + interval '10 hours') at time zone 'Asia/Tokyo');
  insert into public.guidance_memos (student_id, category, memo, next_guidance_date, created_at)
    values (v_student_id, '面接', '二次面接の模擬面接を実施。逆質問を2つ用意するよう伝えた。', v_today + 2,
            ((v_today - 1)::timestamp + interval '10 hours') at time zone 'Asia/Tokyo');

  -- ------------------------------------------------------------
  -- 鈴木03（一次面接が5日後）
  -- ------------------------------------------------------------
  insert into public.students (name) values ('鈴木03')
    returning id into v_student_id;
  insert into public.companies (student_id, company_name, job_type, status)
    values (v_student_id, 'DeNA', 'Webエンジニア', '一次面接')
    returning id into v_company_id;
  insert into public.companies (student_id, company_name, job_type, status)
    values (v_student_id, '日立製作所', 'Webエンジニア', '書類選考')
    returning id into v_company_id_2;
  insert into public.selection_memos (company_id, next_selection_date, memo, created_at)
    values (v_company_id, v_today + 5, '書類通過。一次面接の日程が決まった。',
            ((v_today - 3)::timestamp + interval '10 hours') at time zone 'Asia/Tokyo');
  insert into public.selection_memos (company_id, next_selection_date, memo, created_at)
    values (v_company_id_2, null, '書類選考中。',
            ((v_today - 7)::timestamp + interval '10 hours') at time zone 'Asia/Tokyo');
  insert into public.guidance_memos (student_id, category, memo, next_guidance_date, created_at)
    values (v_student_id, '履歴書', '職務経歴の書き方を添削した。', null,
            ((v_today - 8)::timestamp + interval '10 hours') at time zone 'Asia/Tokyo');

  -- ------------------------------------------------------------
  -- 高橋04（要フォロー: 最後の活動が20日前、内定なし）
  -- ------------------------------------------------------------
  insert into public.students (name) values ('高橋04')
    returning id into v_student_id;
  insert into public.companies (student_id, company_name, job_type, status)
    values (v_student_id, 'トヨタ自動車', 'SE', '書類選考')
    returning id into v_company_id;
  insert into public.selection_memos (company_id, next_selection_date, memo, created_at)
    values (v_company_id, null, '書類を提出したきり、結果の連絡がない。',
            ((v_today - 20)::timestamp + interval '10 hours') at time zone 'Asia/Tokyo');
  insert into public.guidance_memos (student_id, category, memo, next_guidance_date, created_at)
    values (v_student_id, 'その他', '応募先を増やすよう声をかけた。', null,
            ((v_today - 21)::timestamp + interval '10 hours') at time zone 'Asia/Tokyo');

  -- ------------------------------------------------------------
  -- 伊藤05（最終面接が2日後、次回指導日が明日）
  -- ------------------------------------------------------------
  insert into public.students (name) values ('伊藤05')
    returning id into v_student_id;
  insert into public.companies (student_id, company_name, job_type, status)
    values (v_student_id, 'NTTデータ', 'SE', '最終面接')
    returning id into v_company_id;
  insert into public.companies (student_id, company_name, job_type, status)
    values (v_student_id, '富士通', 'SE', 'お見送り')
    returning id into v_company_id_2;
  insert into public.selection_memos (company_id, next_selection_date, memo, created_at)
    values (v_company_id, v_today + 2, '二次面接を通過。最終面接は役員面接。',
            ((v_today - 1)::timestamp + interval '10 hours') at time zone 'Asia/Tokyo');
  insert into public.selection_memos (company_id, next_selection_date, memo, created_at)
    values (v_company_id_2, null, '一次面接でお見送り。',
            ((v_today - 12)::timestamp + interval '10 hours') at time zone 'Asia/Tokyo');
  insert into public.guidance_memos (student_id, category, memo, next_guidance_date, created_at)
    values (v_student_id, '面接', '最終面接前に、入社後のキャリア像を整理した。', v_today + 1,
            ((v_today - 1)::timestamp + interval '10 hours') at time zone 'Asia/Tokyo');

  -- ------------------------------------------------------------
  -- 渡辺06（内定）
  -- ------------------------------------------------------------
  insert into public.students (name) values ('渡辺06')
    returning id into v_student_id;
  insert into public.companies (student_id, company_name, job_type, status)
    values (v_student_id, '三菱UFJ銀行', '営業', '内定')
    returning id into v_company_id;
  insert into public.selection_memos (company_id, next_selection_date, memo, created_at)
    values (v_company_id, null, '内定を承諾した。',
            ((v_today - 9)::timestamp + interval '10 hours') at time zone 'Asia/Tokyo');

  -- ------------------------------------------------------------
  -- 山本07（次回指導日が4日後）
  -- ------------------------------------------------------------
  insert into public.students (name) values ('山本07')
    returning id into v_student_id;
  insert into public.companies (student_id, company_name, job_type, status)
    values (v_student_id, 'サイバーエージェント', 'Webエンジニア', '応募済み')
    returning id into v_company_id;
  insert into public.companies (student_id, company_name, job_type, status)
    values (v_student_id, '楽天グループ', '企画', '検討中')
    returning id into v_company_id_2;
  insert into public.selection_memos (company_id, next_selection_date, memo, created_at)
    values (v_company_id, null, 'エントリー完了。適性検査の案内待ち。',
            ((v_today - 4)::timestamp + interval '10 hours') at time zone 'Asia/Tokyo');
  insert into public.guidance_memos (student_id, category, memo, next_guidance_date, created_at)
    values (v_student_id, 'ES', 'ガクチカの構成を一緒に見直した。', v_today + 4,
            ((v_today - 4)::timestamp + interval '10 hours') at time zone 'Asia/Tokyo');

  -- ------------------------------------------------------------
  -- 中村08（二次面接が6日後）
  -- ------------------------------------------------------------
  insert into public.students (name) values ('中村08')
    returning id into v_student_id;
  insert into public.companies (student_id, company_name, job_type, status)
    values (v_student_id, 'ソニー', '企画', '二次面接')
    returning id into v_company_id;
  insert into public.selection_memos (company_id, next_selection_date, memo, created_at)
    values (v_company_id, v_today + 6, '一次面接を通過。二次面接はグループディスカッション。',
            ((v_today - 2)::timestamp + interval '10 hours') at time zone 'Asia/Tokyo');

  -- ------------------------------------------------------------
  -- 小林09（要フォロー: 最後の活動が17日前、内定なし）
  -- ------------------------------------------------------------
  insert into public.students (name) values ('小林09')
    returning id into v_student_id;
  insert into public.companies (student_id, company_name, job_type, status)
    values (v_student_id, 'パナソニック', '総務', '一次面接')
    returning id into v_company_id;
  insert into public.companies (student_id, company_name, job_type, status)
    values (v_student_id, 'シャープ', '総務', 'お見送り')
    returning id into v_company_id_2;
  insert into public.selection_memos (company_id, next_selection_date, memo, created_at)
    values (v_company_id, null, '一次面接を受けたが、その後の連絡がない。',
            ((v_today - 17)::timestamp + interval '10 hours') at time zone 'Asia/Tokyo');
  insert into public.selection_memos (company_id, next_selection_date, memo, created_at)
    values (v_company_id_2, null, '書類でお見送り。',
            ((v_today - 25)::timestamp + interval '10 hours') at time zone 'Asia/Tokyo');
  insert into public.guidance_memos (student_id, category, memo, next_guidance_date, created_at)
    values (v_student_id, 'その他', '面接の手応えを聞き取った。', null,
            ((v_today - 18)::timestamp + interval '10 hours') at time zone 'Asia/Tokyo');

  -- ------------------------------------------------------------
  -- 加藤10（次回指導日が7日後）
  -- ------------------------------------------------------------
  insert into public.students (name) values ('加藤10')
    returning id into v_student_id;
  insert into public.companies (student_id, company_name, job_type, status)
    values (v_student_id, 'アクセンチュア', 'コンサルタント', '書類選考')
    returning id into v_company_id;
  insert into public.selection_memos (company_id, next_selection_date, memo, created_at)
    values (v_company_id, null, '書類選考中。ケース面接の対策を始める。',
            ((v_today - 3)::timestamp + interval '10 hours') at time zone 'Asia/Tokyo');
  insert into public.guidance_memos (student_id, category, memo, next_guidance_date, created_at)
    values (v_student_id, '面接', 'ケース面接の練習方法を伝えた。', v_today + 7,
            ((v_today - 3)::timestamp + interval '10 hours') at time zone 'Asia/Tokyo');

  -- ------------------------------------------------------------
  -- 吉田11（一次面接が4日後）
  -- ------------------------------------------------------------
  insert into public.students (name) values ('吉田11')
    returning id into v_student_id;
  insert into public.companies (student_id, company_name, job_type, status)
    values (v_student_id, '野村総合研究所', 'SE', '一次面接')
    returning id into v_company_id;
  insert into public.selection_memos (company_id, next_selection_date, memo, created_at)
    values (v_company_id, v_today + 4, '適性検査を通過。一次面接の日程調整中だったが確定した。',
            ((v_today - 5)::timestamp + interval '10 hours') at time zone 'Asia/Tokyo');

  -- ------------------------------------------------------------
  -- 山田12（未活動: 応募企業がまだない。次回指導日が3日後）
  -- ------------------------------------------------------------
  insert into public.students (name) values ('山田12')
    returning id into v_student_id;
  insert into public.guidance_memos (student_id, category, memo, next_guidance_date, created_at)
    values (v_student_id, 'その他', '志望業界がまだ絞れていない。次回、業界研究の進め方を相談する。', v_today + 3,
            ((v_today - 10)::timestamp + interval '10 hours') at time zone 'Asia/Tokyo');

  -- 学生アカウント（デモ生徒）を新しい田中01に付け替える。
  update public.profiles set student_id = v_tanaka_id, name = '田中01'
   where role = 'student';

  -- 付け替えが済んだ旧学生行（削除を免れていた行）を消す
  delete from public.students
   where id = any (v_old_student_ids) and id <> v_tanaka_id;

  raise notice 'デモデータをリセットしました: 学生12名 / 企業16件 / 選考メモ15件 / 指導メモ9件';
end;
$func$;

revoke all on function public.reset_demo_data() from public;
revoke all on function public.reset_demo_data() from anon;
grant execute on function public.reset_demo_data() to authenticated;

-- 実行後の確認（関数が登録されているか）
select proname from pg_proc
 where pronamespace = 'public'::regnamespace
   and proname = 'reset_demo_data';
