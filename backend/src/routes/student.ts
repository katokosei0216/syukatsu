import { Router, Response } from 'express';
import { getDatabase } from '../config/db.config';
import type { AuthRequest } from '../middleware/auth';

// ============================================================
// 生徒用API（REQ-01 志望企業登録・状況更新 / REQ-02 選考メモ記録）
//
// 認可の原則:
// - role=student のみ（app.ts で authenticateToken + requireStudent）
// - 対象の生徒は JWT の student_id だけで決める。
//   リクエストの student_id は一切信用しない（受け取っても無視する）。
// - 他人の企業・メモは存在しないものとして 404 を返す。
// - 指導メモは閲覧のみ（書き込みルートは作らない）。
// ============================================================

const router = Router();

const STATUSES = [
  '検討中',
  '応募済み',
  '書類選考',
  '一次面接',
  '二次面接',
  '最終面接',
  '内定',
  'お見送り',
] as const;

// JWT の student_id を取り出す。紐づけがなければ null。
function studentIdOf(req: AuthRequest): number | null {
  const id = req.user?.student_id;
  return typeof id === 'number' && Number.isInteger(id) && id > 0 ? id : null;
}

function parseId(value: string): number | null {
  const id = Number(value);
  return Number.isInteger(id) && id > 0 ? id : null;
}

// 企業入力の検証。問題があればエラーメッセージ、なければ整えた値を返す。
function validateCompanyInput(body: unknown):
  | { error: string }
  | { company_name: string; job_type: string; status: string } {
  const input = (body ?? {}) as Record<string, unknown>;
  const companyName =
    typeof input.company_name === 'string' ? input.company_name.trim() : '';
  if (!companyName) {
    return { error: '企業名を入力してください' };
  }
  const jobType =
    typeof input.job_type === 'string' ? input.job_type.trim() : '';
  const status =
    typeof input.status === 'string' && input.status ? input.status : '検討中';
  if (!(STATUSES as readonly string[]).includes(status)) {
    return { error: 'ステータスが正しくありません' };
  }
  return { company_name: companyName, job_type: jobType, status };
}

// 選考メモ入力の検証。メモと次回選考日のどちらか一方は必要（フロントと同じ）。
function validateMemoInput(body: unknown):
  | { error: string }
  | { memo: string; next_selection_date: string | null } {
  const input = (body ?? {}) as Record<string, unknown>;
  const memo = typeof input.memo === 'string' ? input.memo.trim() : '';
  const rawDate =
    typeof input.next_selection_date === 'string'
      ? input.next_selection_date.trim()
      : '';
  if (rawDate && !/^\d{4}-\d{2}-\d{2}$/.test(rawDate)) {
    return { error: '次回選考日の形式が正しくありません' };
  }
  if (!memo && !rawDate) {
    return { error: 'メモか次回選考日のどちらかを入力してください' };
  }
  return { memo, next_selection_date: rawDate || null };
}

// ---- 志望企業（REQ-01） ----

// 自分の志望企業一覧。next_selection_date は最新の選考メモの次回選考日。
router.get('/companies', async (req: AuthRequest, res: Response) => {
  const studentId = studentIdOf(req);
  if (studentId === null) {
    res.status(403).json({
      success: false,
      error: '生徒データと紐づいていないアカウントです',
    });
    return;
  }
  try {
    const db = await getDatabase();
    const companies = await db.all(
      `SELECT c.id, c.student_id, c.company_name, c.job_type, c.status,
              (SELECT sm.next_selection_date FROM selection_memos sm
                WHERE sm.company_id = c.id AND sm.next_selection_date IS NOT NULL
                ORDER BY sm.created_at DESC, sm.id DESC LIMIT 1)
                AS next_selection_date,
              c.created_at
       FROM companies c
       WHERE c.student_id = ?
       ORDER BY c.created_at DESC, c.id DESC`,
      studentId,
    );
    res.json({ success: true, data: companies });
  } catch (error) {
    console.error('Student companies list error:', error);
    res.status(500).json({
      success: false,
      error: '志望企業一覧の取得に失敗しました',
    });
  }
});

// 志望企業登録
router.post('/companies', async (req: AuthRequest, res: Response) => {
  const studentId = studentIdOf(req);
  if (studentId === null) {
    res.status(403).json({
      success: false,
      error: '生徒データと紐づいていないアカウントです',
    });
    return;
  }
  const validated = validateCompanyInput(req.body);
  if ('error' in validated) {
    res.status(400).json({ success: false, error: validated.error });
    return;
  }
  try {
    const db = await getDatabase();
    const result = await db.run(
      `INSERT INTO companies (student_id, company_name, job_type, status)
       VALUES (?, ?, ?, ?) RETURNING id`,
      studentId,
      validated.company_name,
      validated.job_type,
      validated.status,
    );
    res.status(201).json({ success: true, data: { id: result.lastID } });
  } catch (error) {
    console.error('Student company create error:', error);
    res.status(500).json({
      success: false,
      error: '志望企業の登録に失敗しました',
    });
  }
});

// 志望企業更新（自分の企業だけ）
router.put('/companies/:id', async (req: AuthRequest, res: Response) => {
  const studentId = studentIdOf(req);
  const companyId = parseId(req.params.id);
  if (studentId === null || companyId === null) {
    res.status(404).json({ success: false, error: '企業が見つかりません' });
    return;
  }
  const validated = validateCompanyInput(req.body);
  if ('error' in validated) {
    res.status(400).json({ success: false, error: validated.error });
    return;
  }
  try {
    const db = await getDatabase();
    const result = await db.run(
      `UPDATE companies
       SET company_name = ?, job_type = ?, status = ?
       WHERE id = ? AND student_id = ?`,
      validated.company_name,
      validated.job_type,
      validated.status,
      companyId,
      studentId,
    );
    if (result.changes === 0) {
      res.status(404).json({ success: false, error: '企業が見つかりません' });
      return;
    }
    res.json({ success: true, data: { id: companyId } });
  } catch (error) {
    console.error('Student company update error:', error);
    res.status(500).json({
      success: false,
      error: '志望企業の更新に失敗しました',
    });
  }
});

// ---- 選考メモ（REQ-02） ----

// 自分の選考メモ一覧（企業名付き）
router.get('/selection-memos', async (req: AuthRequest, res: Response) => {
  const studentId = studentIdOf(req);
  if (studentId === null) {
    res.status(403).json({
      success: false,
      error: '生徒データと紐づいていないアカウントです',
    });
    return;
  }
  try {
    const db = await getDatabase();
    const memos = await db.all(
      `SELECT sm.id, sm.company_id, c.company_name,
              sm.next_selection_date, sm.memo, sm.created_at
       FROM selection_memos sm
       JOIN companies c ON sm.company_id = c.id
       WHERE c.student_id = ?
       ORDER BY sm.created_at DESC, sm.id DESC`,
      studentId,
    );
    res.json({ success: true, data: memos });
  } catch (error) {
    console.error('Student selection memos list error:', error);
    res.status(500).json({
      success: false,
      error: '選考メモ一覧の取得に失敗しました',
    });
  }
});

// 選考メモ登録（自分の企業にだけ付けられる）
router.post(
  '/companies/:companyId/selection-memos',
  async (req: AuthRequest, res: Response) => {
    const studentId = studentIdOf(req);
    const companyId = parseId(req.params.companyId);
    if (studentId === null || companyId === null) {
      res.status(404).json({ success: false, error: '企業が見つかりません' });
      return;
    }
    const validated = validateMemoInput(req.body);
    if ('error' in validated) {
      res.status(400).json({ success: false, error: validated.error });
      return;
    }
    try {
      const db = await getDatabase();
      const company = await db.get(
        'SELECT id FROM companies WHERE id = ? AND student_id = ?',
        companyId,
        studentId,
      );
      if (!company) {
        res
          .status(404)
          .json({ success: false, error: '企業が見つかりません' });
        return;
      }
      const result = await db.run(
        `INSERT INTO selection_memos (company_id, next_selection_date, memo)
         VALUES (?, ?, ?) RETURNING id`,
        companyId,
        validated.next_selection_date,
        validated.memo,
      );
      res.status(201).json({ success: true, data: { id: result.lastID } });
    } catch (error) {
      console.error('Student selection memo create error:', error);
      res.status(500).json({
        success: false,
        error: '選考メモの登録に失敗しました',
      });
    }
  },
);

// 選考メモ更新（自分のメモだけ）
router.put('/selection-memos/:id', async (req: AuthRequest, res: Response) => {
  const studentId = studentIdOf(req);
  const memoId = parseId(req.params.id);
  if (studentId === null || memoId === null) {
    res.status(404).json({ success: false, error: 'メモが見つかりません' });
    return;
  }
  const validated = validateMemoInput(req.body);
  if ('error' in validated) {
    res.status(400).json({ success: false, error: validated.error });
    return;
  }
  try {
    const db = await getDatabase();
    const result = await db.run(
      `UPDATE selection_memos sm
       SET memo = ?, next_selection_date = ?
       FROM companies c
       WHERE sm.company_id = c.id AND sm.id = ? AND c.student_id = ?`,
      validated.memo,
      validated.next_selection_date,
      memoId,
      studentId,
    );
    if (result.changes === 0) {
      res.status(404).json({ success: false, error: 'メモが見つかりません' });
      return;
    }
    res.json({ success: true, data: { id: memoId } });
  } catch (error) {
    console.error('Student selection memo update error:', error);
    res.status(500).json({
      success: false,
      error: '選考メモの更新に失敗しました',
    });
  }
});

// 選考メモ削除（自分のメモだけ）
router.delete(
  '/selection-memos/:id',
  async (req: AuthRequest, res: Response) => {
    const studentId = studentIdOf(req);
    const memoId = parseId(req.params.id);
    if (studentId === null || memoId === null) {
      res.status(404).json({ success: false, error: 'メモが見つかりません' });
      return;
    }
    try {
      const db = await getDatabase();
      const result = await db.run(
        `DELETE FROM selection_memos sm
         USING companies c
         WHERE sm.company_id = c.id AND sm.id = ? AND c.student_id = ?`,
        memoId,
        studentId,
      );
      if (result.changes === 0) {
        res
          .status(404)
          .json({ success: false, error: 'メモが見つかりません' });
        return;
      }
      res.json({ success: true, data: { id: memoId } });
    } catch (error) {
      console.error('Student selection memo delete error:', error);
      res.status(500).json({
        success: false,
        error: '選考メモの削除に失敗しました',
      });
    }
  },
);

// ---- 指導メモ（閲覧のみ） ----

// 自分への指導メモ一覧。生徒側からの書き込みはできない。
router.get('/guidance-memos', async (req: AuthRequest, res: Response) => {
  const studentId = studentIdOf(req);
  if (studentId === null) {
    res.status(403).json({
      success: false,
      error: '生徒データと紐づいていないアカウントです',
    });
    return;
  }
  try {
    const db = await getDatabase();
    const memos = await db.all(
      `SELECT id, category, memo, next_guidance_date, read_at, created_at
       FROM guidance_memos
       WHERE student_id = ?
       ORDER BY created_at DESC, id DESC`,
      studentId,
    );
    res.json({ success: true, data: memos });
  } catch (error) {
    console.error('Student guidance memos list error:', error);
    res.status(500).json({
      success: false,
      error: '指導メモ一覧の取得に失敗しました',
    });
  }
});


// 指導メモを既読にする（自分の分だけ）
router.put('/guidance-memos/read-all', async (req: AuthRequest, res: Response) => {
  const studentId = studentIdOf(req);
  if (studentId === null) { res.status(403).json({ success: false, error: '生徒データと紐づいていないアカウントです' }); return; }
  try {
    const db = await getDatabase();
    const r = await db.run(`UPDATE guidance_memos SET read_at = now() WHERE student_id = ? AND read_at IS NULL`, studentId);
    res.json({ success: true, data: { updated: r.changes } });
  } catch (e) { console.error(e); res.status(500).json({ success: false, error: '既読化に失敗しました' }); }
});
router.put('/guidance-memos/:id/read', async (req: AuthRequest, res: Response) => {
  const studentId = studentIdOf(req);
  if (studentId === null) { res.status(403).json({ success: false, error: '生徒データと紐づいていないアカウントです' }); return; }
  try {
    const db = await getDatabase();
    const r = await db.run(`UPDATE guidance_memos SET read_at = now() WHERE id = ? AND student_id = ?`, Number(req.params.id), studentId);
    if (!r.changes) { res.status(404).json({ success: false, error: '指導メモが見つかりません' }); return; }
    res.json({ success: true, data: { id: Number(req.params.id) } });
  } catch (e) { console.error(e); res.status(500).json({ success: false, error: '既読化に失敗しました' }); }
});
router.get('/guidance-memos/unread-count', async (req: AuthRequest, res: Response) => {
  const studentId = studentIdOf(req);
  if (studentId === null) { res.status(403).json({ success: false, error: '生徒データと紐づいていないアカウントです' }); return; }
  try {
    const db = await getDatabase();
    const row = await db.get(`SELECT COUNT(*) AS count FROM guidance_memos WHERE student_id = ? AND read_at IS NULL`, studentId);
    res.json({ success: true, data: { count: row?.count ?? 0 } });
  } catch (e) { console.error(e); res.status(500).json({ success: false, error: '未読数の取得に失敗しました' }); }
});

export default router;
