import { Router, Request, Response } from 'express';
import { getDatabase } from '../config/db.config';

// ============================================================
// デモデータリセット（発表用公開デモ）
// POST /api/demo/reset（教員専用。app.ts で authenticateToken + requireTeacher）
//
// - 学生12名・企業16件・選考メモ15件・指導メモ9件を初期状態に戻す。
// - 日付は実行日（Asia/Tokyo）基準で作り直すため、いつ押しても
//   要フォロー（14日）・直近の選考（7日）が表示される。
// - app_users（デモ教員・デモ生徒）は消さない。生徒アカウントの
//   student_id 紐付けは名前で復元する（田中01 は id=1 に戻る）。
// - 誤操作防止に body { confirm: true } を必須にする。
// ============================================================

const router = Router();

type DemoStudent = {
  name: string;
  companies: [string, string, string][];
  // [companiesの何番目か, 何日前か, 次回選考日（何日後か。なければ null）, メモ]
  memos: [number, number, number | null, string][];
  // [カテゴリ, 何日前か, 次回指導日（何日後か。なければ ''）, メモ]
  guidance: [string, number, number | '', string][];
};

const STUDENTS: DemoStudent[] = [
  {
    name: '田中01',
    companies: [['日立製作所', 'SE', '内定']],
    memos: [[0, -5, null, '内定承諾書を提出済み。入社手続きの案内待ち。']],
    guidance: [['その他', -4, '', '内定後の手続きについて確認した。']],
  },
  {
    name: '佐藤02',
    companies: [
      ['みずほ銀行', '総務', '二次面接'],
      ['リクルート', 'SE', '応募済み'],
    ],
    memos: [
      [0, -2, 3, '一次面接を通過。二次面接は志望動機を深掘りされる想定。'],
      [1, -6, null, 'エントリーシート提出済み。結果待ち。'],
    ],
    guidance: [['面接', -1, 2, '二次面接の模擬面接を実施。逆質問を2つ用意するよう伝えた。']],
  },
  {
    name: '鈴木03',
    companies: [
      ['DeNA', 'Webエンジニア', '一次面接'],
      ['日立製作所', 'Webエンジニア', '書類選考'],
    ],
    memos: [
      [0, -3, 5, '書類通過。一次面接の日程が決まった。'],
      [1, -7, null, '書類選考中。'],
    ],
    guidance: [['履歴書', -8, '', '職務経歴の書き方を添削した。']],
  },
  {
    // 要フォロー: 最後の活動が20日前、内定なし
    name: '高橋04',
    companies: [['トヨタ自動車', 'SE', '書類選考']],
    memos: [[0, -20, null, '書類を提出したきり、結果の連絡がない。']],
    guidance: [['その他', -21, '', '応募先を増やすよう声をかけた。']],
  },
  {
    name: '伊藤05',
    companies: [
      ['NTTデータ', 'SE', '最終面接'],
      ['富士通', 'SE', 'お見送り'],
    ],
    memos: [
      [0, -1, 2, '二次面接を通過。最終面接は役員面接。'],
      [1, -12, null, '一次面接でお見送り。'],
    ],
    guidance: [['面接', -1, 1, '最終面接前に、入社後のキャリア像を整理した。']],
  },
  {
    name: '渡辺06',
    companies: [['三菱UFJ銀行', '営業', '内定']],
    memos: [[0, -9, null, '内定を承諾した。']],
    guidance: [],
  },
  {
    name: '山本07',
    companies: [
      ['サイバーエージェント', 'Webエンジニア', '応募済み'],
      ['楽天グループ', '企画', '検討中'],
    ],
    memos: [[0, -4, null, 'エントリー完了。適性検査の案内待ち。']],
    guidance: [['ES', -4, 4, 'ガクチカの構成を一緒に見直した。']],
  },
  {
    name: '中村08',
    companies: [['ソニー', '企画', '二次面接']],
    memos: [[0, -2, 6, '一次面接を通過。二次面接はグループディスカッション。']],
    guidance: [],
  },
  {
    // 要フォロー: 最後の活動が17日前、内定なし
    name: '小林09',
    companies: [
      ['パナソニック', '総務', '一次面接'],
      ['シャープ', '総務', 'お見送り'],
    ],
    memos: [
      [0, -17, null, '一次面接を受けたが、その後の連絡がない。'],
      [1, -25, null, '書類でお見送り。'],
    ],
    guidance: [['その他', -18, '', '面接の手応えを聞き取った。']],
  },
  {
    name: '加藤10',
    companies: [['アクセンチュア', 'コンサルタント', '書類選考']],
    memos: [[0, -3, null, '書類選考中。ケース面接の対策を始める。']],
    guidance: [['面接', -3, 7, 'ケース面接の練習方法を伝えた。']],
  },
  {
    name: '吉田11',
    companies: [['野村総合研究所', 'SE', '一次面接']],
    memos: [[0, -5, 4, '適性検査を通過。一次面接の日程調整中だったが確定した。']],
    guidance: [],
  },
  {
    // 未活動: 応募企業がまだない
    name: '山田12',
    companies: [],
    memos: [],
    guidance: [['その他', -10, 3, '志望業界がまだ絞れていない。次回、業界研究の進め方を相談する。']],
  },
];

function dateOffset(days: number): string {
  const today = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Tokyo' }).format(new Date());
  const base = new Date(today + 'T00:00:00Z');
  base.setUTCDate(base.getUTCDate() + days);
  return base.toISOString().slice(0, 10);
}

router.post('/reset', async (req: Request, res: Response) => {
  if (req.body?.confirm !== true) {
    res.status(400).json({ success: false, error: '確認が必要です' });
    return;
  }
  try {
    const db = await getDatabase();
    const counts = await db.transaction(async (tx) => {
      // 旧Supabase直結時代の profiles が残っている場合、その student_id は
      // ON DELETE SET NULL だが「生徒は student_id 必須」のCHECKがあるため、
      // students を全削除するとCHECK違反で500になる（実際に発生）。
      // そのため学生行は消さず、id=1..12 を名前で上書きして初期状態に戻す。
      // app_users / profiles の紐付け（デモ生徒→田中01 id=1）もそのまま残る。
      const hasProfiles = await tx.get<{ exists: boolean }>(
        `SELECT to_regclass('public.profiles') IS NOT NULL AS exists`,
      );
      // 保存した検索条件（PR #29）も初期状態に戻す。
      // テーブルがまだ無い環境でも落ちないよう存在確認してから消す。
      const hasSavedSearches = await tx.get<{ exists: boolean }>(
        `SELECT to_regclass('public.saved_searches') IS NOT NULL AS exists`,
      );
      if (hasSavedSearches?.exists) {
        await tx.run('DELETE FROM saved_searches');
      }
      await tx.run('DELETE FROM selection_memos');
      await tx.run('DELETE FROM guidance_memos');
      await tx.run('DELETE FROM companies');
      for (const [index, student] of STUDENTS.entries()) {
        await tx.run(
          `INSERT INTO students (id, name) OVERRIDING SYSTEM VALUE VALUES (?, ?)
           ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name`,
          index + 1,
          student.name,
        );
      }
      // デモ12名以外の学生（発表中に増えた分など）を消す。
      // profiles の生徒行が紐付いているとCHECK違反になるため先に消す。
      if (hasProfiles?.exists) {
        await tx.run(
          `DELETE FROM profiles
           WHERE student_id IS NOT NULL
             AND student_id NOT IN (${STUDENTS.map((_, i) => i + 1).join(', ')})`,
        );
      }
      await tx.run(
        `DELETE FROM students
         WHERE id NOT IN (${STUDENTS.map((_, i) => i + 1).join(', ')})`,
      );

      let companyCount = 0;
      let memoCount = 0;
      let guidanceCount = 0;
      for (const [index, student] of STUDENTS.entries()) {
        const companyIds: number[] = [];
        for (const [companyName, jobType, status] of student.companies) {
          const inserted = await tx.run(
            'INSERT INTO companies (student_id, company_name, job_type, status) VALUES (?, ?, ?, ?) RETURNING id',
            index + 1,
            companyName,
            jobType,
            status,
          );
          companyIds.push(inserted.lastID as number);
          companyCount += 1;
        }
        for (const [companyIndex, daysAgo, nextInDays, memo] of student.memos) {
          await tx.run(
            'INSERT INTO selection_memos (company_id, next_selection_date, memo, created_at) VALUES (?, ?, ?, ?::timestamptz)',
            companyIds[companyIndex],
            nextInDays === null ? null : dateOffset(nextInDays),
            memo,
            dateOffset(daysAgo) + 'T10:00:00+09:00',
          );
          memoCount += 1;
        }
        for (const [category, daysAgo, nextInDays, memo] of student.guidance) {
          await tx.run(
            'INSERT INTO guidance_memos (student_id, category, memo, next_guidance_date, created_at) VALUES (?, ?, ?, ?, ?::timestamptz)',
            index + 1,
            category,
            memo,
            nextInDays === '' ? null : dateOffset(nextInDays),
            dateOffset(daysAgo) + 'T10:00:00+09:00',
          );
          guidanceCount += 1;
        }
      }
      // 採番を続きからにする
      for (const table of ['students', 'companies', 'selection_memos', 'guidance_memos']) {
        await tx.run(
          `SELECT setval(pg_get_serial_sequence('public.${table}', 'id'), (SELECT COALESCE(MAX(id), 1) FROM public.${table}))`,
        );
      }
      return { students: STUDENTS.length, companies: companyCount, selection_memos: memoCount, guidance_memos: guidanceCount };
    });
    res.json({ success: true, data: counts });
  } catch (error) {
    console.error('Demo reset error:', error);
    res.status(500).json({ success: false, error: 'デモデータのリセットに失敗しました' });
  }
});

export default router;
