import { Router, Response } from 'express';
import { getDatabase } from '../config/db.config';
import {
    authenticateToken,
    type AuthRequest
} from '../middleware/auth';

const router = Router();

const STATUSES = [
    '検討中',
    '応募済み',
    '書類選考',
    '一次面接',
    '二次面接',
    '最終面接',
    '内定',
    'お見送り'
];

// 生徒専用の認証・認可
router.use(authenticateToken);

router.use((req: AuthRequest, res, next) => {
    if (!req.user || req.user.role !== 'student') {
        return res.status(403).json({
            success: false,
            error: '生徒専用の機能です'
        });
    }

    if (!req.user.student_id) {
        return res.status(403).json({
            success: false,
            error: '生徒情報が紐づいていません'
        });
    }

    next();
});

// 共通エラー処理
function handleError(res: Response, error: unknown) {
    console.error('Student API error:', error);

    return res.status(500).json({
        success: false,
        error: '処理に失敗しました'
    });
}

// IDの検証
function parseId(value: string): number | null {
    const id = Number(value);

    return Number.isSafeInteger(id) && id > 0
        ? id
        : null;
}

// 日付の検証
function isValidDate(value: unknown): boolean {
    if (value === null || value === undefined || value === '') {
        return true;
    }

    if (
        typeof value !== 'string' ||
        !/^\d{4}-\d{2}-\d{2}$/.test(value) ||
        value.startsWith('0000-')
    ) {
        return false;
    }

    const date = new Date(value + 'T00:00:00Z');

    return !Number.isNaN(date.getTime()) &&
        date.toISOString().slice(0, 10) === value;
}

// ==============================
// 志望企業一覧取得
// GET /api/student/companies
// ==============================

router.get('/companies', async (req: AuthRequest, res) => {
    try {
        const db = await getDatabase();

        const companies = await db.all(`
            SELECT
                c.id,
                c.student_id,
                c.company_name,
                c.job_type,
                c.status,
                c.created_at,
                (
                    SELECT sm.next_selection_date
                    FROM selection_memos sm
                    WHERE sm.company_id = c.id
                      AND sm.next_selection_date IS NOT NULL
                    ORDER BY sm.created_at DESC, sm.id DESC
                    LIMIT 1
                ) AS next_selection_date
            FROM companies c
            WHERE c.student_id = ?
            ORDER BY c.id DESC
        `, req.user!.student_id);

        res.json({
            success: true,
            data: companies
        });

    } catch (error) {
        handleError(res, error);
    }
});

// ==============================
// 志望企業登録
// POST /api/student/companies
// ==============================

router.post('/companies', async (req: AuthRequest, res) => {
    try {
        const {
            company_name,
            job_type = '',
            status = '検討中'
        } = req.body ?? {};

        if (
            typeof company_name !== 'string' ||
            !company_name.trim() ||
            typeof job_type !== 'string' ||
            !STATUSES.includes(status)
        ) {
            return res.status(400).json({
                success: false,
                error: '企業情報の入力内容を確認してください'
            });
        }

        const db = await getDatabase();

        const company = await db.get(`
            INSERT INTO companies (
                student_id,
                company_name,
                job_type,
                status
            )
            VALUES (?, ?, ?, ?)
            RETURNING id
        `,
            req.user!.student_id,
            company_name.trim(),
            job_type.trim(),
            status
        );

        res.status(201).json({
            success: true,
            data: company
        });

    } catch (error) {
        handleError(res, error);
    }
});

// ==============================
// 志望企業更新
// PUT /api/student/companies/:companyId
// ==============================

router.put('/companies/:companyId', async (req: AuthRequest, res) => {
    try {
        const companyId = parseId(req.params.companyId);

        const {
            company_name,
            job_type = '',
            status
        } = req.body ?? {};

        if (
            !companyId ||
            typeof company_name !== 'string' ||
            !company_name.trim() ||
            typeof job_type !== 'string' ||
            !STATUSES.includes(status)
        ) {
            return res.status(400).json({
                success: false,
                error: '企業情報の入力内容を確認してください'
            });
        }

        const db = await getDatabase();

        const company = await db.get(`
            UPDATE companies
            SET
                company_name = ?,
                job_type = ?,
                status = ?
            WHERE id = ?
              AND student_id = ?
            RETURNING id
        `,
            company_name.trim(),
            job_type.trim(),
            status,
            companyId,
            req.user!.student_id
        );

        if (!company) {
            return res.status(404).json({
                success: false,
                error: '対象の企業が見つかりません'
            });
        }

        res.json({
            success: true,
            data: company
        });

    } catch (error) {
        handleError(res, error);
    }
});

// ==============================
// 選考メモ一覧取得
// GET /api/student/selection-memos
// ==============================

router.get('/selection-memos', async (req: AuthRequest, res) => {
    try {
        const db = await getDatabase();

        const memos = await db.all(`
            SELECT
                sm.id,
                sm.company_id,
                c.company_name,
                sm.next_selection_date,
                sm.memo,
                sm.created_at
            FROM selection_memos sm
            JOIN companies c
                ON sm.company_id = c.id
            WHERE c.student_id = ?
            ORDER BY sm.created_at DESC, sm.id DESC
        `, req.user!.student_id);

        res.json({
            success: true,
            data: memos
        });

    } catch (error) {
        handleError(res, error);
    }
});

// ==============================
// 選考メモ登録
// POST /api/student/companies/:companyId/selection-memos
// ==============================

router.post(
    '/companies/:companyId/selection-memos',
    async (req: AuthRequest, res) => {
        try {
            const companyId = parseId(req.params.companyId);

            const {
                memo,
                next_selection_date
            } = req.body ?? {};

            if (
                !companyId ||
                typeof memo !== 'string' ||
                !memo.trim() ||
                !isValidDate(next_selection_date)
            ) {
                return res.status(400).json({
                    success: false,
                    error: '選考メモの入力内容を確認してください'
                });
            }

            const db = await getDatabase();

            const result = await db.get(`
                INSERT INTO selection_memos (
                    company_id,
                    memo,
                    next_selection_date
                )
                SELECT
                    c.id,
                    ?,
                    ?::date
                FROM companies c
                WHERE c.id = ?
                  AND c.student_id = ?
                RETURNING id
            `,
                memo.trim(),
                next_selection_date || null,
                companyId,
                req.user!.student_id
            );

            if (!result) {
                return res.status(404).json({
                    success: false,
                    error: '対象の企業が見つかりません'
                });
            }

            res.status(201).json({
                success: true,
                data: result
            });

        } catch (error) {
            handleError(res, error);
        }
    }
);

// ==============================
// 選考メモ更新
// PUT /api/student/selection-memos/:memoId
// ==============================

router.put(
    '/selection-memos/:memoId',
    async (req: AuthRequest, res) => {
        try {
            const memoId = parseId(req.params.memoId);

            const {
                memo,
                next_selection_date
            } = req.body ?? {};

            if (
                !memoId ||
                typeof memo !== 'string' ||
                !memo.trim() ||
                !isValidDate(next_selection_date)
            ) {
                return res.status(400).json({
                    success: false,
                    error: '選考メモの入力内容を確認してください'
                });
            }

            const db = await getDatabase();

            const result = await db.get(`
                UPDATE selection_memos sm
                SET
                    memo = ?,
                    next_selection_date = ?::date
                FROM companies c
                WHERE sm.company_id = c.id
                  AND sm.id = ?
                  AND c.student_id = ?
                RETURNING sm.id
            `,
                memo.trim(),
                next_selection_date || null,
                memoId,
                req.user!.student_id
            );

            if (!result) {
                return res.status(404).json({
                    success: false,
                    error: '選考メモが見つかりません'
                });
            }

            res.json({
                success: true,
                data: result
            });

        } catch (error) {
            handleError(res, error);
        }
    }
);

// ==============================
// 選考メモ削除
// DELETE /api/student/selection-memos/:memoId
// ==============================

router.delete(
    '/selection-memos/:memoId',
    async (req: AuthRequest, res) => {
        try {
            const memoId = parseId(req.params.memoId);

            if (!memoId) {
                return res.status(400).json({
                    success: false,
                    error: '選考メモIDが正しくありません'
                });
            }

            const db = await getDatabase();

            const result = await db.get(`
                DELETE FROM selection_memos sm
                USING companies c
                WHERE sm.company_id = c.id
                  AND sm.id = ?
                  AND c.student_id = ?
                RETURNING sm.id
            `,
                memoId,
                req.user!.student_id
            );

            if (!result) {
                return res.status(404).json({
                    success: false,
                    error: '選考メモが見つかりません'
                });
            }

            res.json({
                success: true,
                data: result
            });

        } catch (error) {
            handleError(res, error);
        }
    }
);

export default router;