// 教員一郎アカウントをバックエンドのDB（app.db）に入れるスクリプト
// git pull しただけでは app.db の中身は変わらないため、各PCでこのスクリプトを実行します。
// 実行: cd ~/syukatsu/backend && npm install && node scripts/create-teacher-account.js
// パスワードは実行したPCの中でだけ入力します。GitHubやチャットには送らないでください。
// すでに同じメールアドレスのアカウントがある場合は、名前・権限・パスワードを更新します。
// usersテーブルがまだないPCでも、このスクリプトだけで作れます（seed-users.sqlは不要です。
// テスト用アカウント teacher@test.com も作られません）。

const path = require('path');
let bcrypt;
let sqlite3;
try {
  bcrypt = require('bcrypt');
  sqlite3 = require('sqlite3').verbose();
} catch (err) {
  console.error('必要な部品が入っていません。先に backend フォルダで npm install を実行してね。');
  console.error('（' + err.message + '）');
  process.exit(1);
}

const EMAIL = 'techaccount@teach.com';
const NAME = '教員 一郎';
const ROLE = 'teacher';
const DB_PATH = process.env.SYUKATSU_DB_PATH || path.join(__dirname, '..', '..', 'app.db');

let stdinLines = null;
async function readStdinLines() {
  if (stdinLines) return stdinLines;
  const chunks = [];
  for await (const chunk of process.stdin) chunks.push(chunk);
  stdinLines = Buffer.concat(chunks).toString('utf8').split(/\r?\n/);
  return stdinLines;
}

async function promptHidden(question) {
  if (!process.stdin.isTTY) {
    process.stdout.write(question);
    const lines = await readStdinLines();
    return lines.shift() || '';
  }
  return new Promise((resolve) => {
    process.stdout.write(question);
    process.stdin.setRawMode(true);
    process.stdin.resume();
    process.stdin.setEncoding('utf8');
    let value = '';
    const onData = (chunk) => {
      for (const ch of chunk) {
        if (ch === '\n' || ch === '\r') {
          process.stdin.setRawMode(false);
          process.stdin.pause();
          process.stdin.removeListener('data', onData);
          process.stdout.write('\n');
          resolve(value);
          return;
        }
        if (ch === '') {
          process.stdout.write('\n中止しました\n');
          process.exit(1);
        }
        if (ch === '' || ch === '\b') {
          value = value.slice(0, -1);
        } else {
          value += ch;
        }
      }
    };
    process.stdin.on('data', onData);
  });
}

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
  const password = await promptHidden('教員一郎のパスワードを入力してね（画面には表示されません）: ');
  if (!password || password.length < 8) {
    console.error('パスワードは8文字以上にしてね。');
    process.exit(1);
  }
  const confirm = await promptHidden('もう一度入力してね: ');
  if (password !== confirm) {
    console.error('パスワードが一致しませんでした。もう一度実行してね。');
    process.exit(1);
  }

  console.log('書き込むDB: ' + DB_PATH);
  const db = new sqlite3.Database(DB_PATH);
  try {
    // usersテーブルがなければ作る（seed-users.sql と同じ形。テスト用アカウントは作らない）
    await run(db, `CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL CHECK (role IN ('teacher', 'student')),
      name TEXT NOT NULL,
      student_id INTEGER,
      created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
    )`);
    const hash = await bcrypt.hash(password, 10);
    const existing = await get(db, 'SELECT id FROM users WHERE email = ?', [EMAIL]);
    if (existing) {
      await run(db, 'UPDATE users SET password_hash = ?, role = ?, name = ? WHERE email = ?', [hash, ROLE, NAME, EMAIL]);
      console.log(`更新しました: ${EMAIL}（${NAME}）`);
    } else {
      await run(
        db,
        'INSERT INTO users (email, password_hash, role, name) VALUES (?, ?, ?, ?)',
        [EMAIL, hash, ROLE, NAME]
      );
      console.log(`作成しました: ${EMAIL}（${NAME}）`);
    }
    const saved = await get(db, 'SELECT email, role, name FROM users WHERE email = ?', [EMAIL]);
    console.log('確認: ' + saved.email + ' / ' + saved.role + ' / ' + saved.name + ' がDBに入っています。');
    console.log('バックエンドとフロントを起動して、ブラウザでログイン画面を開き、このメールアドレスと今入力したパスワードでログインしてみてね。');
  } finally {
    db.close();
  }
}

main().catch((err) => {
  console.error('エラー:', err.message);
  process.exit(1);
});
