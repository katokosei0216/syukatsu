import { Router, Response } from 'express';
import { getDatabase } from '../config/db.config';
import type { AuthRequest } from '../middleware/auth';

// 教員専用（app.ts で authenticateToken + requireTeacher 済み）
// 1. 保存した検索条件 2. 選考結果レポート 3. バックアップ/復元
const router = Router();
const STATUSES = ['検討中','応募済み','書類選考','一次面接','二次面接','最終面接','内定','お見送り'];
const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;

// ---- 保存した検索条件（教員ごと） ----
router.get('/saved-searches', async (req: AuthRequest, res: Response) => {
  try {
    const db = await getDatabase();
    const rows = await db.all(
      `SELECT id, name, search, status, job_type, created_at FROM saved_searches
       WHERE teacher_id = ? ORDER BY created_at DESC, id DESC`, req.user!.id);
    res.json({ success: true, data: rows });
  } catch (e) { console.error(e); res.status(500).json({ success: false, error: '保存した検索の取得に失敗しました' }); }
});
router.post('/saved-searches', async (req: AuthRequest, res: Response) => {
  const { name, search = '', status = '', job_type = '' } = req.body ?? {};
  if (!name || !String(name).trim()) { res.status(400).json({ success: false, error: '名前が必要です' }); return; }
  if (status && !STATUSES.includes(status) && status !== '未活動') { res.status(400).json({ success: false, error: 'ステータスが不正です' }); return; }
  try {
    const db = await getDatabase();
    const r = await db.run(
      `INSERT INTO saved_searches (teacher_id, name, search, status, job_type) VALUES (?, ?, ?, ?, ?) RETURNING id`,
      req.user!.id, String(name).trim(), String(search), String(status), String(job_type));
    res.status(201).json({ success: true, data: { id: r.lastID } });
  } catch (e) { console.error(e); res.status(500).json({ success: false, error: '検索条件の保存に失敗しました' }); }
});
router.delete('/saved-searches/:id', async (req: AuthRequest, res: Response) => {
  try {
    const db = await getDatabase();
    const r = await db.run(`DELETE FROM saved_searches WHERE id = ? AND teacher_id = ?`, Number(req.params.id), req.user!.id);
    if (!r.changes) { res.status(404).json({ success: false, error: '見つかりません' }); return; }
    res.json({ success: true, data: { id: Number(req.params.id) } });
  } catch (e) { console.error(e); res.status(500).json({ success: false, error: '削除に失敗しました' }); }
});

// ---- 選考結果レポート ----
async function buildReport() {
  const db = await getDatabase();
  const byStatus = await db.all(`SELECT status, COUNT(*) AS count, COUNT(DISTINCT student_id) AS students FROM companies GROUP BY status ORDER BY status`);
  const byJob = await db.all(`SELECT COALESCE(NULLIF(job_type,''),'未設定') AS job_type, COUNT(*) AS count, SUM(CASE WHEN status='内定' THEN 1 ELSE 0 END) AS offers FROM companies GROUP BY 1 ORDER BY count DESC`);
  const totals = (await db.get(`SELECT (SELECT COUNT(*) FROM students) AS students, (SELECT COUNT(*) FROM companies) AS companies,
    (SELECT COUNT(DISTINCT student_id) FROM companies WHERE status='内定') AS offer_students,
    (SELECT COUNT(*) FROM students s WHERE NOT EXISTS (SELECT 1 FROM companies c WHERE c.student_id=s.id)) AS inactive_students`))!;
  const perStudent = await db.all(`SELECT s.id, s.name, COUNT(c.id) AS companies,
    SUM(CASE WHEN c.status='内定' THEN 1 ELSE 0 END) AS offers,
    SUM(CASE WHEN c.status='お見送り' THEN 1 ELSE 0 END) AS rejected
    FROM students s LEFT JOIN companies c ON c.student_id=s.id GROUP BY s.id, s.name ORDER BY s.id`);
  const offerRate = totals.students ? Math.round((totals.offer_students / totals.students) * 1000) / 10 : 0;
  return { generated_at: new Date().toISOString(), totals: { ...totals, offer_rate_percent: offerRate }, by_status: byStatus, by_job_type: byJob, per_student: perStudent };
}
router.get('/report', async (_req: AuthRequest, res: Response) => {
  try { res.json({ success: true, data: await buildReport() }); }
  catch (e) { console.error(e); res.status(500).json({ success: false, error: 'レポート作成に失敗しました' }); }
});
router.get('/report.csv', async (_req: AuthRequest, res: Response) => {
  try {
    const r = await buildReport();
    const lines = ['区分,項目,件数,学生数/内定数',
      ...r.by_status.map((x: any) => ['ステータス別', x.status, x.count, x.students].map(esc).join(',')),
      ...r.by_job_type.map((x: any) => ['職種別', x.job_type, x.count, x.offers].map(esc).join(',')),
      '', '学生ID,学生名,企業数,内定数,お見送り数',
      ...r.per_student.map((x: any) => [x.id, x.name, x.companies, x.offers ?? 0, x.rejected ?? 0].map(esc).join(','))];
    res.header('Content-Type', 'text/csv; charset=utf-8');
    res.header('Content-Disposition', 'attachment; filename=selection_report.csv');
    res.send('﻿' + lines.join('\n'));
  } catch (e) { console.error(e); res.status(500).json({ success: false, error: 'レポートCSV作成に失敗しました' }); }
});

// ---- バックアップ（JSON）/ 復元 ----
// app_users のパスワードハッシュは含めない。アカウントは参考情報のみで復元対象外。
router.get('/backup', async (_req: AuthRequest, res: Response) => {
  try {
    const db = await getDatabase();
    const data = {
      version: 1, exported_at: new Date().toISOString(),
      students: await db.all(`SELECT id, name, created_at FROM students ORDER BY id`),
      companies: await db.all(`SELECT id, student_id, company_name, job_type, status, created_at FROM companies ORDER BY id`),
      selection_memos: await db.all(`SELECT id, company_id, next_selection_date, memo, created_at FROM selection_memos ORDER BY id`),
      guidance_memos: await db.all(`SELECT id, student_id, category, memo, next_guidance_date, read_at, created_at FROM guidance_memos ORDER BY id`),
      accounts_reference_only: await db.all(`SELECT email, role, name, student_id FROM app_users ORDER BY id`),
    };
    res.header('Content-Disposition', 'attachment; filename=syukatsu_backup.json');
    res.json(data);
  } catch (e) { console.error(e); res.status(500).json({ success: false, error: 'バックアップ作成に失敗しました' }); }
});
router.post('/backup/import', async (req: AuthRequest, res: Response) => {
  const b = req.body ?? {};
  if (b.confirm !== true) { res.status(400).json({ success: false, error: 'confirm:true が必要です' }); return; }
  for (const k of ['students','companies','selection_memos','guidance_memos']) {
    if (!Array.isArray(b[k])) { res.status(400).json({ success: false, error: `${k} が配列ではありません` }); return; }
  }
  if (b.companies.some((c: any) => !STATUSES.includes(c.status))) { res.status(400).json({ success: false, error: '不正なステータスが含まれています' }); return; }
  try {
    const db = await getDatabase();
    await db.transaction(async (tx) => {
      // 学生は上書き（app_users/profiles の紐付けを壊さない）。バックアップに無い学生だけ後で消す。
      for (const s of b.students) {
        await tx.run(`INSERT INTO students (id, name) OVERRIDING SYSTEM VALUE VALUES (?, ?)
          ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name`, s.id, s.name);
      }
      await tx.run(`DELETE FROM selection_memos`);
      await tx.run(`DELETE FROM guidance_memos`);
      await tx.run(`DELETE FROM companies`);
      const keep = b.students.map((s: any) => Number(s.id));
      const extra = await tx.all(`SELECT id FROM students WHERE NOT (id = ANY(?::bigint[]))`, keep.length ? keep : [0]);
      if (extra.length) {
        const ids = extra.map((r: any) => r.id);
        const hasProfiles = await tx.get(`SELECT to_regclass('public.profiles') AS t`);
        if (hasProfiles?.t) await tx.run(`DELETE FROM profiles WHERE student_id = ANY(?::bigint[])`, ids);
        await tx.run(`UPDATE app_users SET student_id = NULL WHERE student_id = ANY(?::bigint[]) AND role = 'teacher'`, ids);
        await tx.run(`DELETE FROM app_users WHERE student_id = ANY(?::bigint[])`, ids);
        await tx.run(`DELETE FROM students WHERE id = ANY(?::bigint[])`, ids);
      }
      for (const c of b.companies) await tx.run(
        `INSERT INTO companies (id, student_id, company_name, job_type, status) OVERRIDING SYSTEM VALUE VALUES (?, ?, ?, ?, ?)`,
        c.id, c.student_id, c.company_name, c.job_type ?? '', c.status);
      for (const m of b.selection_memos) await tx.run(
        `INSERT INTO selection_memos (id, company_id, next_selection_date, memo) OVERRIDING SYSTEM VALUE VALUES (?, ?, ?, ?)`,
        m.id, m.company_id, m.next_selection_date ?? null, m.memo ?? '');
      for (const g of b.guidance_memos) await tx.run(
        `INSERT INTO guidance_memos (id, student_id, category, memo, next_guidance_date, read_at) OVERRIDING SYSTEM VALUE VALUES (?, ?, ?, ?, ?, ?)`,
        g.id, g.student_id, g.category ?? 'その他', g.memo, g.next_guidance_date ?? null, g.read_at ?? null);
      for (const t of ['students','companies','selection_memos','guidance_memos']) {
        await tx.run(`SELECT setval(pg_get_serial_sequence('${t}', 'id'), COALESCE((SELECT MAX(id) FROM ${t}), 1), true)`);
      }
    });
    res.json({ success: true, data: { students: b.students.length, companies: b.companies.length, selection_memos: b.selection_memos.length, guidance_memos: b.guidance_memos.length } });
  } catch (e) { console.error(e); res.status(500).json({ success: false, error: '復元に失敗しました（変更は取り消されました）' }); }
});

export default router;
