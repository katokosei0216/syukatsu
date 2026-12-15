// 就活サポートシステム デモ用データ投入スクリプト（教員側デモ用）
// git pull しただけでは app.db の中身は変わらないため、デモするPCでこのスクリプトを実行します。
// 実行: cd ~/syukatsu/backend && npm install && node scripts/seed-demo-data.js
//
// 安全のための約束:
// - students テーブルにすでにデータがあるPCでは、何も書き込まずに終了します
//   （本物の学生データや、すでに入っているデモデータを上書きしません）。
// - students / companies / selection_memos / guidance_memos テーブルが
//   まだないPCでは、このスクリプトが作ります（sqlite3コマンドは不要です）。
// - 日付は実行日を基準に作るので、いつ実行しても
//   「要フォロー（14日以上動きなし）」「直近の次回選考日」が表示されます。
// - Pythonは使いません。

const path = require('path');
let sqlite3;
try {
  sqlite3 = require('sqlite3').verbose();
} catch (err) {
  console.error('必要な部品が入っていません。先に backend フォルダで npm install を実行してね。');
  console.error('（' + err.message + '）');
  process.exit(1);
}

const DB_PATH = process.env.SYUKATSU_DB_PATH || path.join(__dirname, '..', '..', 'app.db');

// 実行日から n 日前／n 日後の日付（YYYY-MM-DD）
function dateOffset(days) {
  const d = new Date();
  d.setDate(d.getDate() + days);
  const pad = (v) => String(v).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}
// 実行日から n 日前の日時（YYYY-MM-DD HH:MM:SS）
function datetimeOffset(days) {
  return `${dateOffset(days)} 10:00:00`;
}

// デモ用データ。学生名は「田中01」のような仮名です。
// companies: [企業名, 志望職種, ステータス]
// memos: [companiesの何番目か, 何日前に書いたか, 次回選考日（実行日から何日後か。なければ null）, メモ]
// guidance: [カテゴリ, 何日前に書いたか, 次回指導日（実行日から何日後か。なければ ''）, メモ]
const STUDENTS = [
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

function run(db, sql, params = []) {
  return new Promise((resolve, reject) => {
    db.run(sql, params, function (err) {
      if (err) reject(err);
      else resolve(this);
    });
  });
}

function get(db, sql, params = []) {
  return new Promise((resolve, reject) => {
    db.get(sql, params, (err, row) => {
      if (err) reject(err);
      else resolve(row);
    });
  });
}

async function main() {
  console.log('書き込むDB: ' + DB_PATH);
  const db = new sqlite3.Database(DB_PATH);
  try {
    // テーブルがなければ作る（今の app.db と同じ形）
    await run(db, `CREATE TABLE IF NOT EXISTS students (
      id   INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL
    )`);
    await run(db, `CREATE TABLE IF NOT EXISTS companies (
      id           INTEGER PRIMARY KEY AUTOINCREMENT,
      student_id   INTEGER NOT NULL REFERENCES students(id),
      company_name TEXT    NOT NULL,
      job_type     TEXT    NOT NULL DEFAULT '',
      status       TEXT    NOT NULL DEFAULT '検討中'
    )`);
    await run(db, `CREATE TABLE IF NOT EXISTS selection_memos (
      id                   INTEGER PRIMARY KEY AUTOINCREMENT,
      company_id           INTEGER NOT NULL REFERENCES companies(id),
      next_selection_date  TEXT    NOT NULL DEFAULT '',
      memo                 TEXT    NOT NULL DEFAULT '',
      created_at           TEXT    NOT NULL DEFAULT (datetime('now', 'localtime'))
    )`);
    await run(db, `CREATE TABLE IF NOT EXISTS guidance_memos (
      id                 INTEGER PRIMARY KEY AUTOINCREMENT,
      student_id         INTEGER NOT NULL REFERENCES students(id),
      category           TEXT    NOT NULL DEFAULT 'その他',
      memo               TEXT    NOT NULL,
      next_guidance_date TEXT    NOT NULL DEFAULT '',
      created_at         TEXT    NOT NULL DEFAULT (datetime('now', 'localtime'))
    )`);

    const existing = await get(db, 'SELECT COUNT(*) AS count FROM students');
    if (existing.count > 0) {
      console.log(`すでに学生データが ${existing.count} 件入っているので、何も書き込まずに終了します。`);
      console.log('デモデータを入れ直したい場合は、app.db のバックアップを取ってから、');
      console.log('students / companies / selection_memos / guidance_memos の中身を消して、もう一度実行してね。');
      return;
    }

    let companyCount = 0;
    let memoCount = 0;
    let guidanceCount = 0;

    await run(db, 'BEGIN TRANSACTION');
    try {
      for (const student of STUDENTS) {
        const inserted = await run(db, 'INSERT INTO students (name) VALUES (?)', [student.name]);
        const studentId = inserted.lastID;

        const companyIds = [];
        for (const [companyName, jobType, status] of student.companies) {
          const c = await run(
            db,
            'INSERT INTO companies (student_id, company_name, job_type, status) VALUES (?, ?, ?, ?)',
            [studentId, companyName, jobType, status]
          );
          companyIds.push(c.lastID);
          companyCount += 1;
        }

        for (const [companyIndex, daysAgo, nextInDays, memo] of student.memos) {
          await run(
            db,
            'INSERT INTO selection_memos (company_id, next_selection_date, memo, created_at) VALUES (?, ?, ?, ?)',
            [
              companyIds[companyIndex],
              nextInDays === null ? '' : dateOffset(nextInDays),
              memo,
              datetimeOffset(daysAgo),
            ]
          );
          memoCount += 1;
        }

        for (const [category, daysAgo, nextInDays, memo] of student.guidance) {
          await run(
            db,
            'INSERT INTO guidance_memos (student_id, category, memo, next_guidance_date, created_at) VALUES (?, ?, ?, ?, ?)',
            [
              studentId,
              category,
              memo,
              nextInDays === '' ? '' : dateOffset(nextInDays),
              datetimeOffset(daysAgo),
            ]
          );
          guidanceCount += 1;
        }
      }
      await run(db, 'COMMIT');
    } catch (err) {
      await run(db, 'ROLLBACK');
      throw err;
    }

    console.log(
      `デモデータを入れました: 学生 ${STUDENTS.length} 名 / 企業 ${companyCount} 件 / ` +
        `選考メモ ${memoCount} 件 / 指導メモ ${guidanceCount} 件`
    );
    console.log('内定者・要フォロー（高橋04・小林09）・未活動（山田12）・直近の次回選考日が表示されるはずです。');
    console.log('あとは create-teacher-account.js で教員一郎アカウントを作り、ログインして確認してね。');
  } finally {
    db.close();
  }
}

main().catch((err) => {
  console.error('エラー:', err.message);
  process.exit(1);
});
