import { Router, Request, Response } from 'express';
import { getDatabase } from '../config/db.config';
import { Company, DashboardStats, StudentDashboardData, StalledStudent, SelectionStatus, ACTIVE_STATUSES, OFFER_STATUS, REJECTED_STATUS, STALLED_DAYS } from '../types';

const router = Router();

// 直近選考アラートの日数（今日からこの日数以内に次回選考日がある企業を出す）
// types/index.ts はアカウント管理PRの変更ファイルのため、競合回避でここに定義する
export const UPCOMING_DAYS = 7;

// 直近の選考（ダッシュボード用）
// next_selection_date: その企業の次回選考日のうち、今日から UPCOMING_DAYS 日以内で最も近いもの
// days_until: 次回選考日までの日数（カレンダー日数。今日なら0）
export interface UpcomingSelection {
  student_id: number;
  student_name: string;
  company_id: number;
  company_name: string;
  status: SelectionStatus;
  next_selection_date: string;
  days_until: number;
}

// ダッシュボード統計情報を取得
router.get('/stats', async (req: Request, res: Response) => {
  try {
    const db = await getDatabase();
    
    // 総学生数
    const totalStudentsResult = await db.get('SELECT COUNT(*) as count FROM students');
    const totalStudents = totalStudentsResult?.count || 0;
    
    // 内定者数
    const offerCountResult = await db.get(`
      SELECT COUNT(DISTINCT s.id) as count 
      FROM students s
      JOIN companies c ON s.id = c.student_id
      WHERE c.status = ?
    `, OFFER_STATUS);
    const offerCount = offerCountResult?.count || 0;
    
    // 活動中の学生数（応募済み〜最終面接のいずれかのステータスを持つ学生）
    const activeStatuses = ACTIVE_STATUSES.join("', '");
    const activeStudentsResult = await db.get(`
      SELECT COUNT(DISTINCT s.id) as count 
      FROM students s
      JOIN companies c ON s.id = c.student_id
      WHERE c.status IN ('${activeStatuses}')
    `);
    const activeStudents = activeStudentsResult?.count || 0;
    
    // 未活動の学生数（応募社数0）
    const inactiveStudentsResult = await db.get(`
      SELECT COUNT(*) as count 
      FROM students s
      LEFT JOIN companies c ON s.id = c.student_id
      WHERE c.id IS NULL
    `);
    const inactiveStudents = inactiveStudentsResult?.count || 0;
    
    // ステータス分布
    const statusDistribution: Record<string, number> = {};
    const allStatuses = [...ACTIVE_STATUSES, OFFER_STATUS, '検討中', 'お見送り'];
    
    for (const status of allStatuses) {
      const result = await db.get(`
        SELECT COUNT(*) as count 
        FROM companies 
        WHERE status = ?
      `, status);
      statusDistribution[status] = result?.count || 0;
    }
    
    // 未活動を追加
    statusDistribution['未活動'] = inactiveStudents;

    // 志望職種別の分布（グラフ表示用）
    const jobTypeDistribution: Record<string, number> = {};
    const jobTypeRows = await db.all(`
      SELECT job_type, COUNT(*) as count
      FROM companies
      GROUP BY job_type
      ORDER BY count DESC
    `);
    for (const row of jobTypeRows as { job_type: string; count: number }[]) {
      jobTypeDistribution[row.job_type || '未設定'] = row.count;
    }

    const stats: DashboardStats = {
      totalStudents,
      activeStudents,
      inactiveStudents,
      offerCount,
      statusDistribution,
      jobTypeDistribution,
    };
    
    res.json({ success: true, data: stats });
  } catch (error) {
    console.error('Dashboard stats error:', error);
    res.status(500).json({ 
      success: false, 
      error: '統計情報の取得に失敗しました' 
    });
  }
});

// ダッシュボード用学生一覧を取得
router.get('/students', async (req: Request, res: Response) => {
  try {
    const db = await getDatabase();
    const { status, search, job_type } = req.query;
    
    let whereClause = 'WHERE 1=1';
    const params: unknown[] = [];
    
    // ステータスフィルター
    if (status) {
      if (status === '未活動') {
        // 未活動の学生＝企業が1社もない学生
        whereClause += ' AND NOT EXISTS (SELECT 1 FROM companies c WHERE c.student_id = s.id)';
      } else {
        whereClause += ' AND EXISTS (SELECT 1 FROM companies c WHERE c.student_id = s.id AND c.status = ?)';
        params.push(status);
      }
    }
    
    // 検索フィルター（学生名・企業名・職種）
    if (search) {
      whereClause += ` AND (s.name ILIKE ? OR EXISTS (SELECT 1 FROM companies c
        WHERE c.student_id = s.id AND (c.company_name ILIKE ? OR c.job_type ILIKE ?)))`;
      params.push(`%${search}%`, `%${search}%`, `%${search}%`);
    }
    // 職種フィルター
    if (job_type) {
      whereClause += ' AND EXISTS (SELECT 1 FROM companies c WHERE c.student_id = s.id AND c.job_type ILIKE ?)';
      params.push(`%${job_type}%`);
    }
    
    // 学生一覧取得
    const students = await db.all<{ id: number; name: string }>(`
      SELECT s.id, s.name
      FROM students s
      ${whereClause}
      ORDER BY s.id
    `, ...params);
    
    // 各学生の企業情報を取得
    const studentsWithData: StudentDashboardData[] = [];
    
    for (const student of students) {
      const companies = await db.all<Company>(`
        SELECT id, student_id, company_name, job_type, status,
          (SELECT sm.next_selection_date FROM selection_memos sm
            WHERE sm.company_id = companies.id AND sm.next_selection_date IS NOT NULL
            ORDER BY sm.created_at DESC, sm.id DESC LIMIT 1) AS next_selection_date,
          (SELECT MAX(sm.created_at) FROM selection_memos sm
            WHERE sm.company_id = companies.id) AS created_at
        FROM companies
        WHERE student_id = ?
        ORDER BY created_at DESC NULLS LAST, id DESC
      `, student.id);
      
      // 最新の活動日を取得
      const latestCompany = companies[0];
      const lastActivityDate = latestCompany?.created_at ?? undefined;
      
      // 活動中判定
      const companyStatuses = companies.map(c => c.status);
      const isActive = companyStatuses.some(s => ACTIVE_STATUSES.includes(s as any));
      const hasOffer = companyStatuses.includes(OFFER_STATUS);
      
      studentsWithData.push({
        ...student,
        companies,
        lastActivityDate,
        isActive,
        hasOffer,
      });
    }
    
    res.json({ success: true, data: studentsWithData });
  } catch (error) {
    console.error('Dashboard students error:', error);
    res.status(500).json({ 
      success: false, 
      error: '学生一覧の取得に失敗しました' 
    });
  }
});

// 停滞している学生の一覧を取得
// 停滞 = 応募企業が1社以上あり、どの企業も内定ではなく、
// 最後の活動（選考メモと指導メモの作成日時のうち最新）が STALLED_DAYS 日以上前。
// companies 表には created_at がないため、メモが1件もない学生の最終活動日は null になり、
// その学生は活動記録がないものとして停滞に含める。
router.get('/stalled', async (req: Request, res: Response) => {
  try {
    const db = await getDatabase();

    const rows = await db.all(`
      SELECT s.id, s.name,
        (SELECT MAX(d) FROM (
          SELECT sm.created_at AS d FROM selection_memos sm
            JOIN companies c2 ON sm.company_id = c2.id
            WHERE c2.student_id = s.id
          UNION ALL
          SELECT gm.created_at AS d FROM guidance_memos gm
            WHERE gm.student_id = s.id
        ) AS activity) AS "lastActivityDate"
      FROM students s
      WHERE EXISTS (SELECT 1 FROM companies c WHERE c.student_id = s.id)
        AND NOT EXISTS (SELECT 1 FROM companies c WHERE c.student_id = s.id AND c.status = ?)
      GROUP BY s.id, s.name
    `, OFFER_STATUS);

    // 経過日数はカレンダー日数で数える（時刻は切り捨てる）
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const stalled: StalledStudent[] = [];

    for (const row of rows as { id: number; name: string; lastActivityDate: string | null }[]) {
      if (row.lastActivityDate === null) {
        stalled.push({ id: row.id, name: row.name, lastActivityDate: null, daysSinceActivity: null });
        continue;
      }
      const activityDay = new Date(row.lastActivityDate);
      activityDay.setHours(0, 0, 0, 0);
      const days = Math.round((today.getTime() - activityDay.getTime()) / (1000 * 60 * 60 * 24));
      if (days >= STALLED_DAYS) {
        stalled.push({ id: row.id, name: row.name, lastActivityDate: row.lastActivityDate, daysSinceActivity: days });
      }
    }

    // 活動記録なしを先頭に、経過日数の多い順に並べる
    stalled.sort((a, b) => (b.daysSinceActivity ?? Infinity) - (a.daysSinceActivity ?? Infinity));

    res.json({ success: true, data: stalled });
  } catch (error) {
    console.error('Dashboard stalled error:', error);
    res.status(500).json({
      success: false,
      error: '停滞している学生の取得に失敗しました'
    });
  }
});

// 直近の選考の一覧を取得
// 今日から UPCOMING_DAYS 日以内（今日を含む）に次回選考日がある企業を、近い順に出す。
// 内定・お見送りの企業は除外する。1つの企業に複数のメモがある場合は、
// 範囲内で最も近い次回選考日1件だけを出す（重複表示しない）。
router.get('/upcoming', async (req: Request, res: Response) => {
  try {
    const db = await getDatabase();

    // 日付はカレンダー日数で判定する（時刻は切り捨てる、ローカル日付）
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const formatDate = (d: Date) =>
      `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    const from = formatDate(today);
    const toDate = new Date(today);
    toDate.setDate(toDate.getDate() + UPCOMING_DAYS);
    const to = formatDate(toDate);

    const rows = await db.all(`
      SELECT s.id AS student_id, s.name AS student_name,
        c.id AS company_id, c.company_name, c.status,
        MIN(sm.next_selection_date) AS next_selection_date
      FROM selection_memos sm
      JOIN companies c ON sm.company_id = c.id
      JOIN students s ON c.student_id = s.id
      WHERE sm.next_selection_date BETWEEN ?::date AND ?::date
        AND c.status NOT IN (?, ?)
      GROUP BY c.id, s.id
      ORDER BY next_selection_date ASC, s.id ASC, c.id ASC
    `, from, to, OFFER_STATUS, REJECTED_STATUS);

    const upcoming: UpcomingSelection[] = [];
    for (const row of rows as Omit<UpcomingSelection, 'days_until'>[]) {
      const [y, m, d] = row.next_selection_date.split('-').map(Number);
      const selectionDay = new Date(y, m - 1, d);
      const daysUntil = Math.round((selectionDay.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
      // 日付として読めない値や範囲外は出さない
      if (!Number.isFinite(daysUntil) || daysUntil < 0 || daysUntil > UPCOMING_DAYS) continue;
      upcoming.push({ ...row, days_until: daysUntil });
    }

    res.json({ success: true, data: upcoming });
  } catch (error) {
    console.error('Dashboard upcoming error:', error);
    res.status(500).json({
      success: false,
      error: '直近の選考の取得に失敗しました'
    });
  }
});

// 次回指導日アラート（ダッシュボード用）
// next_guidance_date: その学生の次回指導日のうち最も近い（期限切れは最も古い）もの
// days_until: 次回指導日までの日数（カレンダー日数。今日なら0、期限切れは負）
export interface GuidanceUpcoming {
  student_id: number;
  student_name: string;
  category: string;
  next_guidance_date: string;
  days_until: number;
}

// 次回指導日が近い学生の一覧を取得
// 期限切れ（昨日以前）または今後 UPCOMING_DAYS 日以内（今日を含む）に
// 次回指導日がある学生を、日付の近い順（期限切れが先）に出す。
// 1人の学生に複数ある場合は最も近い（期限切れは最も古い）1件だけを出す。
router.get('/guidance-upcoming', async (req: Request, res: Response) => {
  try {
    const db = await getDatabase();

    // 日付はカレンダー日数で判定する（時刻は切り捨てる、ローカル日付）
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const formatDate = (d: Date) =>
      `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    const toDate = new Date(today);
    toDate.setDate(toDate.getDate() + UPCOMING_DAYS);
    const to = formatDate(toDate);

    // 期限切れも含めるため下限は付けない。date 型なので形式チェックは不要
    const rows = await db.all(`
      SELECT s.id AS student_id, s.name AS student_name,
        gm.category, gm.next_guidance_date
      FROM guidance_memos gm
      JOIN students s ON gm.student_id = s.id
      WHERE gm.next_guidance_date IS NOT NULL
        AND gm.next_guidance_date <= ?::date
      ORDER BY gm.next_guidance_date ASC, s.id ASC, gm.id ASC
    `, to);

    const upcoming: GuidanceUpcoming[] = [];
    const seenStudents = new Set<number>();
    for (const row of rows as Omit<GuidanceUpcoming, 'days_until'>[]) {
      // 1人の学生につき最も近い1件だけ（並び順の先頭がそれ）
      if (seenStudents.has(row.student_id)) continue;
      const [y, m, d] = row.next_guidance_date.split('-').map(Number);
      const guidanceDay = new Date(y, m - 1, d);
      // 実在しない日付（2月31日など）は出さない
      if (guidanceDay.getFullYear() !== y || guidanceDay.getMonth() !== m - 1 || guidanceDay.getDate() !== d) continue;
      const daysUntil = Math.round((guidanceDay.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
      if (!Number.isFinite(daysUntil) || daysUntil > UPCOMING_DAYS) continue;
      seenStudents.add(row.student_id);
      upcoming.push({ ...row, days_until: daysUntil });
    }

    // 日付の近い順（期限切れが先）
    upcoming.sort((a, b) => a.days_until - b.days_until || a.student_id - b.student_id);

    res.json({ success: true, data: upcoming });
  } catch (error) {
    console.error('Dashboard guidance-upcoming error:', error);
    res.status(500).json({
      success: false,
      error: '次回指導日の取得に失敗しました'
    });
  }
});

export default router;
