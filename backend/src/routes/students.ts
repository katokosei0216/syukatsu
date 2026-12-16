import { Router, Request, Response } from 'express';
import { getDatabase } from '../config/db.config';

const router = Router();

// Postgres の date 型では空文字を使えないため、未入力は null にする
function normalizeDate(value: unknown): string | null {
  return typeof value === 'string' && value.trim() !== '' ? value : null;
}

// CSVテキストを2次元配列に分解する
// 引用符付きセル（カンマ・改行・"" による引用符のエスケープ）に対応する
function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          cell += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        cell += ch;
      }
    } else if (ch === '"' && cell === '') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(cell);
      cell = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      row.push(cell);
      cell = '';
      rows.push(row);
      row = [];
    } else {
      cell += ch;
    }
  }
  // 最終行（末尾に改行がない場合）
  if (cell !== '' || row.length > 0) {
    row.push(cell);
    rows.push(row);
  }
  return rows;
}

// 学生名簿CSVインポート（教員専用。studentsルーター自体が教員専用保護下）
// リクエスト: { csv: string }（CSVファイルの中身をそのまま送る）
// 形式: 1行目はヘッダー。学生名の列（学生名 / 名前 / name 等）を使う。
//       CSVエクスポート（学生ID,学生名,企業数,...）の形式もそのまま取り込める。
// 空行・空の名前はスキップ。既に同じ名前の学生がいる場合は重複としてスキップする（上書きしない）。
router.post('/import', async (req: Request, res: Response) => {
  try {
    const csvText: unknown = req.body?.csv ?? req.body?.text;
    if (typeof csvText !== 'string' || csvText.trim() === '') {
      return res.status(400).json({
        success: false,
        error: 'CSVデータが空です。CSVファイルを選択してください',
      });
    }

    // BOM付きUTF-8（Excelで保存したCSVなど）に対応する
    const text = csvText.replace(/^\uFEFF/, '');
    const rows = parseCsv(text);
    if (rows.length === 0) {
      return res.status(400).json({
        success: false,
        error: 'CSVデータが空です',
      });
    }

    // ヘッダー行から学生名の列を探す（CSV出力の「学生名」列と整合させる）
    const nameHeaders = ['学生名', '名前', '氏名', 'name', 'student_name', 'student name'];
    const header = rows[0].map((h) => h.trim().toLowerCase());
    const nameIndex = header.findIndex((h) => nameHeaders.includes(h));
    if (nameIndex === -1) {
      return res.status(400).json({
        success: false,
        error: '学生名の列が見つかりません。1行目に「学生名」（または「名前」「name」）の列があるCSVにしてください',
      });
    }

    const db = await getDatabase();
    const existingRows = await db.all('SELECT name FROM students') as { name: string }[];
    const existingNames = new Set(existingRows.map((r) => r.name.trim()));

    let added = 0;
    let skippedDuplicates = 0;
    let skippedEmpty = 0;
    const errors: { row: number; message: string }[] = [];
    const seenInFile = new Set<string>();

    // Postgres の接続プールでは、トランザクションを同じ接続で実行する必要がある
    await db.transaction(async (tx) => {
      for (let i = 1; i < rows.length; i++) {
        const cells = rows[i];
        // 空行はスキップ
        if (cells.every((c) => c.trim() === '')) {
          skippedEmpty++;
          continue;
        }
        const name = (cells[nameIndex] ?? '').trim();
        if (name === '') {
          skippedEmpty++;
          continue;
        }
        if (name.length > 100) {
          errors.push({ row: i + 1, message: '学生名が長すぎます（100文字以内）' });
          continue;
        }
        // 既存の学生・同じCSV内の重複はスキップ（上書きしない）
        if (existingNames.has(name) || seenInFile.has(name)) {
          skippedDuplicates++;
          continue;
        }
        seenInFile.add(name);
        await tx.run('INSERT INTO students (name) VALUES (?)', name);
        added++;
      }
    });

    res.json({
      success: true,
      data: {
        added,
        skippedDuplicates,
        skippedEmpty,
        errors,
        totalRows: rows.length - 1,
      },
      message: `学生名簿を取り込みました（追加 ${added} 件、重複スキップ ${skippedDuplicates} 件）`,
    });
  } catch (error) {
    console.error('Students import error:', error);
    res.status(500).json({
      success: false,
      error: '学生名簿の取り込みに失敗しました',
    });
  }
});

// 学生一覧を取得
router.get('/', async (req: Request, res: Response) => {
  try {
    const db = await getDatabase();
    const students = await db.all('SELECT id, name FROM students ORDER BY id');
    res.json({ success: true, data: students });
  } catch (error) {
    console.error('Students list error:', error);
    res.status(500).json({ 
      success: false, 
      error: '学生一覧の取得に失敗しました' 
    });
  }
});

// 学生詳細を取得
router.get('/:studentId', async (req: Request, res: Response) => {
  try {
    const db = await getDatabase();
    const studentId = parseInt(req.params.studentId);
    
    const student = await db.get(
      'SELECT id, name FROM students WHERE id = ?',
      studentId
    );
    
    if (!student) {
      return res.status(404).json({ 
        success: false, 
        error: '学生が見つかりません' 
      });
    }
    
    res.json({ success: true, data: student });
  } catch (error) {
    console.error('Student detail error:', error);
    res.status(500).json({ 
      success: false, 
      error: '学生情報の取得に失敗しました' 
    });
  }
});

// 学生の応募企業一覧を取得
router.get('/:studentId/companies', async (req: Request, res: Response) => {
  try {
    const db = await getDatabase();
    const studentId = parseInt(req.params.studentId);
    
    const companies = await db.all(`
      SELECT id, student_id, company_name, job_type, status,
        (SELECT sm.next_selection_date FROM selection_memos sm
          WHERE sm.company_id = companies.id AND sm.next_selection_date IS NOT NULL
          ORDER BY sm.created_at DESC, sm.id DESC LIMIT 1) AS next_selection_date,
        (SELECT MAX(sm.created_at) FROM selection_memos sm
          WHERE sm.company_id = companies.id) AS created_at
      FROM companies
      WHERE student_id = ?
      ORDER BY created_at DESC NULLS LAST, id DESC
    `, studentId);
    
    res.json({ success: true, data: companies });
  } catch (error) {
    console.error('Student companies error:', error);
    res.status(500).json({ 
      success: false, 
      error: '応募企業一覧の取得に失敗しました' 
    });
  }
});

// 学生の選考メモ一覧を取得
router.get('/:studentId/selection-memos', async (req: Request, res: Response) => {
  try {
    const db = await getDatabase();
    const studentId = parseInt(req.params.studentId);
    
    const memos = await db.all(`
      SELECT sm.id, sm.company_id, sm.next_selection_date, sm.memo, sm.created_at,
             c.company_name, c.job_type, c.status, c.status AS company_status
      FROM selection_memos sm
      JOIN companies c ON sm.company_id = c.id
      WHERE c.student_id = ?
      ORDER BY sm.created_at DESC
    `, studentId);
    
    res.json({ success: true, data: memos });
  } catch (error) {
    console.error('Selection memos error:', error);
    res.status(500).json({ 
      success: false, 
      error: '選考メモの取得に失敗しました' 
    });
  }
});

// 学生の指導メモ一覧を取得
router.get('/:studentId/guidance-memos', async (req: Request, res: Response) => {
  try {
    const db = await getDatabase();
    const studentId = parseInt(req.params.studentId);
    
    const memos = await db.all(`
      SELECT id, student_id, category, memo, next_guidance_date, created_at
      FROM guidance_memos
      WHERE student_id = ?
      ORDER BY created_at DESC
    `, studentId);
    
    res.json({ success: true, data: memos });
  } catch (error) {
    console.error('Guidance memos error:', error);
    res.status(500).json({ 
      success: false, 
      error: '指導メモの取得に失敗しました' 
    });
  }
});

// 新しい指導メモを作成
router.post('/:studentId/guidance-memos', async (req: Request, res: Response) => {
  try {
    const db = await getDatabase();
    const studentId = parseInt(req.params.studentId);
    const { category, memo, next_guidance_date } = req.body;
    
    // 学生が存在するか確認
    const student = await db.get('SELECT id FROM students WHERE id = ?', studentId);
    if (!student) {
      return res.status(404).json({ 
        success: false, 
        error: '学生が見つかりません' 
      });
    }
    
    const result = await db.run(`
      INSERT INTO guidance_memos (student_id, category, memo, next_guidance_date)
      VALUES (?, ?, ?, ?::date)
      RETURNING id
    `, studentId, category || 'その他', memo, normalizeDate(next_guidance_date));
    
    const newMemo = await db.get(`
      SELECT id, student_id, category, memo, next_guidance_date, created_at
      FROM guidance_memos
      WHERE id = ?
    `, result.lastID);
    
    res.json({ success: true, data: newMemo, message: '指導メモが作成されました' });
  } catch (error) {
    console.error('Create guidance memo error:', error);
    res.status(500).json({ 
      success: false, 
      error: '指導メモの作成に失敗しました' 
    });
  }
});

// 指導メモを更新
router.put('/guidance-memos/:memoId', async (req: Request, res: Response) => {
  try {
    const db = await getDatabase();
    const memoId = parseInt(req.params.memoId);
    const { category, memo, next_guidance_date } = req.body;
    
    // メモが存在するか確認
    const existingMemo = await db.get('SELECT id FROM guidance_memos WHERE id = ?', memoId);
    if (!existingMemo) {
      return res.status(404).json({ 
        success: false, 
        error: 'メモが見つかりません' 
      });
    }
    
    await db.run(`
      UPDATE guidance_memos
      SET category = ?, memo = ?, next_guidance_date = ?::date
      WHERE id = ?
    `, category || 'その他', memo, normalizeDate(next_guidance_date), memoId);
    
    const updatedMemo = await db.get(`
      SELECT id, student_id, category, memo, next_guidance_date, created_at
      FROM guidance_memos
      WHERE id = ?
    `, memoId);
    
    res.json({ success: true, data: updatedMemo, message: '指導メモが更新されました' });
  } catch (error) {
    console.error('Update guidance memo error:', error);
    res.status(500).json({ 
      success: false, 
      error: '指導メモの更新に失敗しました' 
    });
  }
});

// 指導メモを削除
router.delete('/guidance-memos/:memoId', async (req: Request, res: Response) => {
  try {
    const db = await getDatabase();
    const memoId = parseInt(req.params.memoId);
    
    // メモが存在するか確認
    const existingMemo = await db.get('SELECT id FROM guidance_memos WHERE id = ?', memoId);
    if (!existingMemo) {
      return res.status(404).json({ 
        success: false, 
        error: 'メモが見つかりません' 
      });
    }
    
    await db.run('DELETE FROM guidance_memos WHERE id = ?', memoId);
    
    res.json({ success: true, message: '指導メモが削除されました' });
  } catch (error) {
    console.error('Delete guidance memo error:', error);
    res.status(500).json({ 
      success: false, 
      error: '指導メモの削除に失敗しました' 
    });
  }
});

export default router;
