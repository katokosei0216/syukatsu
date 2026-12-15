// Supabaseモード（公開デモ）用の変換・集計ロジック。
//
// Supabase のテーブル（students / companies / selection_memos /
// guidance_memos）から読んだ行を、既存画面が期待する形
// （Express API のレスポンスと同じ形）に変換し、統計・アラート・CSV を
// フロント側で計算する。判定ロジック・日数の定義は Express バックエンド
// （backend/src/routes/dashboard.ts 等）と揃えてある。
//
// ここは通信をしない純粋な関数だけを置く（取得は supabaseData.ts）。

import type {
  Company,
  DashboardFilter,
  DashboardStats,
  GuidanceCategory,
  GuidanceMemo,
  SelectionMemoWithCompany,
  SelectionStatus,
  StalledStudent,
  Student,
  StudentDashboardData,
} from '../types';
import { ACTIVE_STATUSES, OFFER_STATUS, REJECTED_STATUS, STALLED_DAYS } from '../types';

// ---- Supabase の行の形（schema.sql の列定義どおり） ----

export interface StudentRow {
  id: number;
  name: string;
  created_at: string;
}

export interface CompanyRow {
  id: number;
  student_id: number;
  company_name: string;
  job_type: string;
  status: string;
  created_at: string;
}

export interface SelectionMemoRow {
  id: number;
  company_id: number;
  // date 型。未設定は null（Express版の空文字 '' ではない）
  next_selection_date: string | null;
  memo: string;
  // timestamptz
  created_at: string;
}

export interface GuidanceMemoRow {
  id: number;
  student_id: number;
  category: string;
  memo: string;
  next_guidance_date: string | null;
  created_at: string;
}

// 直近の選考（ダッシュボード用）。dashboardApi.ts から再公開する。
export interface UpcomingSelection {
  student_id: number;
  student_name: string;
  company_id: number;
  company_name: string;
  status: SelectionStatus;
  next_selection_date: string;
  days_until: number;
}

// 次回指導日アラート（ダッシュボード用）。dashboardApi.ts から再公開する。
export interface GuidanceUpcoming {
  student_id: number;
  student_name: string;
  category: string;
  next_guidance_date: string;
  days_until: number;
}

// 学生名簿CSVインポートの結果（studentsApi.ts から再公開する）
export interface ImportStudentsResult {
  added: number;
  skippedDuplicates: number;
  skippedEmpty: number;
  errors: { row: number; message: string }[];
  totalRows: number;
}

// ---- 日付ユーティリティ ----
// アラート判定の「今日」は Asia/Tokyo 基準（設計資料どおり）。
// 日付同士の差はカレンダー日数で数える。

const tokyoDateFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Tokyo',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

// 時刻を Asia/Tokyo の日付（YYYY-MM-DD）にする
export function dateOnlyInTokyo(instant: Date): string {
  const parts = tokyoDateFormatter.formatToParts(instant);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? '';
  return `${get('year')}-${get('month')}-${get('day')}`;
}

// 今日（Asia/Tokyo、YYYY-MM-DD）
export function todayInTokyo(now: Date = new Date()): string {
  return dateOnlyInTokyo(now);
}

// YYYY-MM-DD を UTC のエポック日数にする（差分計算用）
function dateOnlyToDays(dateOnly: string): number {
  const [y, m, d] = dateOnly.split('-').map(Number);
  return Math.round(Date.UTC(y, m - 1, d) / (1000 * 60 * 60 * 24));
}

// to - from のカレンダー日数（同じ日なら0、to が過去なら負）
export function diffDateOnly(from: string, to: string): number {
  return dateOnlyToDays(to) - dateOnlyToDays(from);
}

// timestamptz 文字列を ISO 形式（...Z）にそろえる。
// 画面側の文字列比較ソート（タイムライン等）が形式の違いで
// ずれないようにするため。読めない値はそのまま返す。
export function normalizeTimestamp(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toISOString();
}

// ---- 行 → 既存画面の形への変換 ----

export function toStudent(row: StudentRow): Student {
  return { id: row.id, name: row.name };
}

// 企業の変換。Express版と同じく、
//   next_selection_date: その企業の選考メモのうち最新の、
//     空でない次回選考日（なければ null）
//   created_at: その企業の選考メモのうち最新の作成日時（なければ null）
// （companies テーブル自体の created_at ではない点に注意）
export function toCompany(
  row: CompanyRow,
  memosOfCompany: SelectionMemoRow[],
  studentName?: string | null,
): Company {
  const sorted = [...memosOfCompany].sort(
    (a, b) => normalizeTimestamp(b.created_at).localeCompare(normalizeTimestamp(a.created_at))
      || b.id - a.id,
  );
  const latestWithDate = sorted.find((m) => m.next_selection_date);
  return {
    id: row.id,
    student_id: row.student_id,
    company_name: row.company_name,
    job_type: row.job_type ?? '',
    status: row.status as SelectionStatus,
    next_selection_date: latestWithDate?.next_selection_date ?? null,
    created_at: sorted.length > 0 ? normalizeTimestamp(sorted[0].created_at) : null,
    student_name: studentName ?? null,
  };
}

// 企業一覧の変換＋並び順（Express版: 最新の選考メモ作成日時の降順、
// メモなしは後ろ、同順位は id 降順）
export function buildCompanies(
  companyRows: CompanyRow[],
  selectionMemoRows: SelectionMemoRow[],
  studentNameById?: Map<number, string>,
): Company[] {
  const memosByCompany = new Map<number, SelectionMemoRow[]>();
  for (const memo of selectionMemoRows) {
    const list = memosByCompany.get(memo.company_id);
    if (list) list.push(memo);
    else memosByCompany.set(memo.company_id, [memo]);
  }
  return companyRows
    .map((row) => toCompany(row, memosByCompany.get(row.id) ?? [], studentNameById?.get(row.student_id)))
    .sort((a, b) => (b.created_at ?? '').localeCompare(a.created_at ?? '') || b.id - a.id);
}

export function toSelectionMemoWithCompany(
  row: SelectionMemoRow,
  company: CompanyRow,
): SelectionMemoWithCompany {
  return {
    id: row.id,
    company_id: row.company_id,
    // null は空文字にそろえる（既存表示との互換）
    next_selection_date: row.next_selection_date ?? '',
    memo: row.memo,
    created_at: normalizeTimestamp(row.created_at),
    company_name: company.company_name,
    job_type: company.job_type ?? '',
    company_status: company.status as SelectionStatus,
  };
}

export function toGuidanceMemo(row: GuidanceMemoRow): GuidanceMemo {
  return {
    id: row.id,
    student_id: row.student_id,
    category: row.category as GuidanceCategory,
    memo: row.memo,
    next_guidance_date: row.next_guidance_date ?? '',
    created_at: normalizeTimestamp(row.created_at),
  };
}

// 指導メモの並び順（新しい順）
export function sortGuidanceMemos(memos: GuidanceMemo[]): GuidanceMemo[] {
  return [...memos].sort(
    (a, b) => b.created_at.localeCompare(a.created_at) || b.id - a.id,
  );
}

// ---- ダッシュボード統計 ----
// Express版 GET /api/dashboard/stats と同じ定義:
//   活動中 = 応募済み〜最終面接のいずれかを持つ学生
//   未活動 = 企業が1社もない学生
//   内定者 = 内定の企業を持つ学生
//   ステータス分布 = 企業数（未活動だけ学生数）
//   志望職種別 = 企業数（空の職種は「未設定」）
export function computeDashboardStats(
  studentRows: StudentRow[],
  companyRows: CompanyRow[],
): DashboardStats {
  const companiesByStudent = new Map<number, CompanyRow[]>();
  for (const company of companyRows) {
    const list = companiesByStudent.get(company.student_id);
    if (list) list.push(company);
    else companiesByStudent.set(company.student_id, [company]);
  }

  let activeStudents = 0;
  let inactiveStudents = 0;
  let offerCount = 0;
  for (const student of studentRows) {
    const companies = companiesByStudent.get(student.id) ?? [];
    if (companies.length === 0) inactiveStudents++;
    if (companies.some((c) => ACTIVE_STATUSES.includes(c.status as SelectionStatus))) {
      activeStudents++;
    }
    if (companies.some((c) => c.status === OFFER_STATUS)) offerCount++;
  }

  const statusDistribution = {} as Record<SelectionStatus, number>;
  const allStatuses: SelectionStatus[] = [
    ...ACTIVE_STATUSES,
    OFFER_STATUS,
    '検討中',
    'お見送り',
  ];
  for (const status of allStatuses) {
    statusDistribution[status] = companyRows.filter((c) => c.status === status).length;
  }
  statusDistribution['未活動'] = inactiveStudents;

  const jobTypeCounts = new Map<string, number>();
  for (const company of companyRows) {
    const jobType = company.job_type || '未設定';
    jobTypeCounts.set(jobType, (jobTypeCounts.get(jobType) ?? 0) + 1);
  }
  const jobTypeDistribution: Record<string, number> = {};
  for (const [jobType, count] of [...jobTypeCounts.entries()].sort((a, b) => b[1] - a[1])) {
    jobTypeDistribution[jobType] = count;
  }

  return {
    totalStudents: studentRows.length,
    activeStudents,
    inactiveStudents,
    offerCount,
    statusDistribution,
    jobTypeDistribution,
  };
}

// ---- ダッシュボード用学生一覧 ----
// Express版 GET /api/dashboard/students と同じフィルター定義:
//   status='未活動' は企業が1社もない学生、それ以外はそのステータスの
//   企業を持つ学生。search は学生名の部分一致。
export function computeDashboardStudents(
  studentRows: StudentRow[],
  companyRows: CompanyRow[],
  selectionMemoRows: SelectionMemoRow[],
  filter?: DashboardFilter,
): StudentDashboardData[] {
  const companies = buildCompanies(companyRows, selectionMemoRows);
  const companiesByStudent = new Map<number, Company[]>();
  for (const company of companies) {
    const list = companiesByStudent.get(company.student_id);
    if (list) list.push(company);
    else companiesByStudent.set(company.student_id, [company]);
  }

  const status = filter?.status;
  const search = typeof filter?.search === 'string' ? filter.search : undefined;

  return [...studentRows]
    .sort((a, b) => a.id - b.id)
    .filter((student) => {
      const own = companiesByStudent.get(student.id) ?? [];
      if (status) {
        if (status === '未活動') {
          if (own.length > 0) return false;
        } else if (!own.some((c) => c.status === status)) {
          return false;
        }
      }
      if (search && !student.name.includes(search)) return false;
      return true;
    })
    .map((student) => {
      const own = companiesByStudent.get(student.id) ?? [];
      return {
        id: student.id,
        name: student.name,
        companies: own,
        // Express版と同じく、並び順先頭の企業の created_at
        // （＝最新の選考メモ作成日時）。なければ undefined。
        lastActivityDate: own[0]?.created_at ?? undefined,
        isActive: own.some((c) => ACTIVE_STATUSES.includes(c.status)),
        hasOffer: own.some((c) => c.status === OFFER_STATUS),
      };
    });
}

// ---- 要フォロー（停滞）アラート ----
// Express版 GET /api/dashboard/stalled と同じ定義:
//   企業が1社以上あり、内定の企業がなく、最後の活動
//   （選考メモと指導メモの作成日時のうち最新）から STALLED_DAYS 日以上。
//   メモが1件もない学生は活動記録なしとして含める。
//   並び順は活動記録なしが先頭、経過日数の多い順。
export function computeStalledStudents(
  studentRows: StudentRow[],
  companyRows: CompanyRow[],
  selectionMemoRows: SelectionMemoRow[],
  guidanceMemoRows: GuidanceMemoRow[],
  today: string = todayInTokyo(),
): StalledStudent[] {
  const companyOwner = new Map(companyRows.map((c) => [c.id, c.student_id]));
  const lastActivityByStudent = new Map<number, string>();
  const noteActivity = (studentId: number, createdAt: string) => {
    const normalized = normalizeTimestamp(createdAt);
    const current = lastActivityByStudent.get(studentId);
    if (!current || normalized > current) {
      lastActivityByStudent.set(studentId, normalized);
    }
  };
  for (const memo of selectionMemoRows) {
    const studentId = companyOwner.get(memo.company_id);
    if (studentId !== undefined) noteActivity(studentId, memo.created_at);
  }
  for (const memo of guidanceMemoRows) {
    noteActivity(memo.student_id, memo.created_at);
  }

  const stalled: StalledStudent[] = [];
  for (const student of studentRows) {
    const own = companyRows.filter((c) => c.student_id === student.id);
    if (own.length === 0) continue;
    if (own.some((c) => c.status === OFFER_STATUS)) continue;
    const lastActivityDate = lastActivityByStudent.get(student.id) ?? null;
    if (lastActivityDate === null) {
      stalled.push({ id: student.id, name: student.name, lastActivityDate: null, daysSinceActivity: null });
      continue;
    }
    const days = diffDateOnly(dateOnlyInTokyo(new Date(lastActivityDate)), today);
    if (days >= STALLED_DAYS) {
      stalled.push({ id: student.id, name: student.name, lastActivityDate, daysSinceActivity: days });
    }
  }

  stalled.sort((a, b) => (b.daysSinceActivity ?? Infinity) - (a.daysSinceActivity ?? Infinity));
  return stalled;
}

// ---- 直近選考アラート ----
// Express版 GET /api/dashboard/upcoming と同じ定義:
//   今日から days 日以内（今日を含む）に次回選考日がある企業を近い順に。
//   内定・お見送りの企業は除外。1企業につき範囲内で最も近い1件だけ。
export function computeUpcomingSelections(
  studentRows: StudentRow[],
  companyRows: CompanyRow[],
  selectionMemoRows: SelectionMemoRow[],
  days: number,
  today: string = todayInTokyo(),
): UpcomingSelection[] {
  const studentById = new Map(studentRows.map((s) => [s.id, s]));
  const companyById = new Map(companyRows.map((c) => [c.id, c]));

  const nearestByCompany = new Map<number, string>();
  for (const memo of selectionMemoRows) {
    if (!memo.next_selection_date) continue;
    const daysUntil = diffDateOnly(today, memo.next_selection_date);
    if (daysUntil < 0 || daysUntil > days) continue;
    const company = companyById.get(memo.company_id);
    if (!company) continue;
    if (company.status === OFFER_STATUS || company.status === REJECTED_STATUS) continue;
    const current = nearestByCompany.get(company.id);
    if (!current || memo.next_selection_date < current) {
      nearestByCompany.set(company.id, memo.next_selection_date);
    }
  }

  const upcoming: UpcomingSelection[] = [];
  for (const [companyId, nextDate] of nearestByCompany) {
    const company = companyById.get(companyId);
    const student = company ? studentById.get(company.student_id) : undefined;
    if (!company || !student) continue;
    upcoming.push({
      student_id: student.id,
      student_name: student.name,
      company_id: company.id,
      company_name: company.company_name,
      status: company.status as SelectionStatus,
      next_selection_date: nextDate,
      days_until: diffDateOnly(today, nextDate),
    });
  }

  upcoming.sort(
    (a, b) => a.next_selection_date.localeCompare(b.next_selection_date)
      || a.student_id - b.student_id
      || a.company_id - b.company_id,
  );
  return upcoming;
}

// ---- 次回指導日アラート ----
// Express版 GET /api/dashboard/guidance-upcoming と同じ定義:
//   期限切れ（昨日以前）または今後 days 日以内（今日を含む）に
//   次回指導日がある学生を、日付の近い順（期限切れが先）に。
//   1学生につき最も近い（期限切れは最も古い）1件だけ。
export function computeGuidanceUpcoming(
  studentRows: StudentRow[],
  guidanceMemoRows: GuidanceMemoRow[],
  days: number,
  today: string = todayInTokyo(),
): GuidanceUpcoming[] {
  const studentById = new Map(studentRows.map((s) => [s.id, s]));

  const sorted = guidanceMemoRows
    .filter((m) => m.next_guidance_date)
    .sort(
      (a, b) => (a.next_guidance_date as string).localeCompare(b.next_guidance_date as string)
        || a.student_id - b.student_id
        || a.id - b.id,
    );

  const upcoming: GuidanceUpcoming[] = [];
  const seenStudents = new Set<number>();
  for (const memo of sorted) {
    if (seenStudents.has(memo.student_id)) continue;
    const nextDate = memo.next_guidance_date as string;
    const daysUntil = diffDateOnly(today, nextDate);
    if (daysUntil > days) continue;
    const student = studentById.get(memo.student_id);
    if (!student) continue;
    seenStudents.add(memo.student_id);
    upcoming.push({
      student_id: student.id,
      student_name: student.name,
      category: memo.category,
      next_guidance_date: nextDate,
      days_until: daysUntil,
    });
  }

  upcoming.sort((a, b) => a.days_until - b.days_until || a.student_id - b.student_id);
  return upcoming;
}

// ---- CSV ----

// CSVテキストを2次元配列に分解する（Express版バックエンドと同じ実装。
// 引用符付きセル（カンマ・改行・"" による引用符のエスケープ）に対応）
export function parseCsv(text: string): string[][] {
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
  if (cell !== '' || row.length > 0) {
    row.push(cell);
    rows.push(row);
  }
  return rows;
}

// 学生名簿CSVインポートの計画を立てる（Express版 POST /api/students/import
// と同じ判定: ヘッダーから学生名の列を探し、空行・空の名前はスキップ、
// 既存・ファイル内の重複はスキップ、100文字超はエラー）。
// 形式が不正な場合は Express版と同じ文言の Error を投げる。
export function planStudentImport(
  csvText: string,
  existingNames: Set<string>,
): { namesToAdd: string[]; result: ImportStudentsResult } {
  if (csvText.trim() === '') {
    throw new Error('CSVデータが空です。CSVファイルを選択してください');
  }
  // BOM付きUTF-8（Excelで保存したCSVなど）に対応する
  const text = csvText.replace(/^\uFEFF/, '');
  const rows = parseCsv(text);
  if (rows.length === 0) {
    throw new Error('CSVデータが空です');
  }

  const nameHeaders = ['学生名', '名前', '氏名', 'name', 'student_name', 'student name'];
  const header = rows[0].map((h) => h.trim().toLowerCase());
  const nameIndex = header.findIndex((h) => nameHeaders.includes(h));
  if (nameIndex === -1) {
    throw new Error(
      '学生名の列が見つかりません。1行目に「学生名」（または「名前」「name」）の列があるCSVにしてください',
    );
  }

  const namesToAdd: string[] = [];
  let skippedDuplicates = 0;
  let skippedEmpty = 0;
  const errors: { row: number; message: string }[] = [];
  const seenInFile = new Set<string>();

  for (let i = 1; i < rows.length; i++) {
    const cells = rows[i];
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
    if (existingNames.has(name) || seenInFile.has(name)) {
      skippedDuplicates++;
      continue;
    }
    seenInFile.add(name);
    namesToAdd.push(name);
  }

  return {
    namesToAdd,
    result: {
      added: namesToAdd.length,
      skippedDuplicates,
      skippedEmpty,
      errors,
      totalRows: rows.length - 1,
    },
  };
}

// CSVエクスポートの中身を作る（Express版 GET /api/export/csv と同じ形式・
// 同じフィルター定義。status はそのステータスの企業を持つ学生のみで、
// 「未活動」の特別扱いはしない点も Express版どおり）
export function buildExportCsv(
  studentRows: StudentRow[],
  companyRows: CompanyRow[],
  selectionMemoRows: SelectionMemoRow[],
  filter?: { status?: string; search?: string },
): string {
  const companies = buildCompanies(companyRows, selectionMemoRows);
  const companiesByStudent = new Map<number, Company[]>();
  for (const company of companies) {
    const list = companiesByStudent.get(company.student_id);
    if (list) list.push(company);
    else companiesByStudent.set(company.student_id, [company]);
  }

  const headers = ['学生ID', '学生名', '企業数', '最新ステータス', '内定フラグ', '最終更新日'];
  let csvContent = headers.join(',') + '\n';

  const students = [...studentRows]
    .sort((a, b) => a.id - b.id)
    .filter((student) => {
      const own = companiesByStudent.get(student.id) ?? [];
      if (filter?.status && !own.some((c) => c.status === filter.status)) return false;
      if (filter?.search && !student.name.includes(filter.search)) return false;
      return true;
    });

  for (const student of students) {
    const own = companiesByStudent.get(student.id) ?? [];
    const latestStatus = own.length > 0 ? own[0].status : '未活動';
    const hasOffer = own.some((c) => c.status === OFFER_STATUS);
    const latestDate = own.length > 0 ? (own[0].created_at ?? '') : '';
    const row = [
      student.id,
      `"${student.name.replace(/"/g, '""')}"`,
      own.length,
      latestStatus,
      hasOffer ? 'YES' : 'NO',
      latestDate,
    ].join(',');
    csvContent += row + '\n';
  }

  return csvContent;
}
