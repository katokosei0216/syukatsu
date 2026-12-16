require('dotenv').config();
require('ts-node/register/transpile-only');

const bcrypt = require('bcrypt');

const {
    connectDatabase,
    closeDatabase
} = require('../src/config/db.config');

const EMAIL = 'seito@test.com';
const PASSWORD = 'test';
const NAME = 'テスト生徒';

async function main() {
    try {
        const url = new URL(process.env.DATABASE_URL);

        // ローカル開発環境以外への誤登録を防止
        if (!['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)) {
            throw new Error(
                'ローカル以外のDBには登録できません。接続先を確認してください。'
            );
        }

        // DB接続・不足テーブルの自動作成
        const db = await connectDatabase();

        // パスワードをハッシュ化
        const passwordHash = await bcrypt.hash(PASSWORD, 10);

        await db.transaction(async (tx) => {

            // 既存アカウントを確認
            const existing = await tx.get(
                `SELECT id, role, student_id
                 FROM app_users
                 WHERE lower(email) = lower(?)`,
                EMAIL
            );

            if (existing && existing.role !== 'student') {
                throw new Error(
                    '同じメールアドレスが教員用に登録されています。'
                );
            }

            let studentId = existing?.student_id;

            // 生徒情報がなければ作成
            if (!studentId) {
                const student = await tx.get(
                    `INSERT INTO students (name)
                     VALUES (?)
                     RETURNING id`,
                    NAME
                );

                studentId = student.id;
            }

            if (existing) {

                // 既存アカウントを更新
                await tx.run(
                    `UPDATE app_users
                     SET password_hash = ?,
                         student_id = ?
                     WHERE id = ?`,
                    passwordHash,
                    studentId,
                    existing.id
                );

            } else {

                // 新しい生徒アカウントを登録
                await tx.run(
                    `INSERT INTO app_users (
                        email,
                        password_hash,
                        role,
                        name,
                        student_id
                     )
                     VALUES (?, ?, ?, ?, ?)`,
                    EMAIL,
                    passwordHash,
                    'student',
                    NAME,
                    studentId
                );
            }

            console.log('==============================');
            console.log('生徒デモアカウント登録成功');
            console.log('メールアドレス: ' + EMAIL);
            console.log('権限: student');
            console.log('生徒ID: ' + studentId);
            console.log('==============================');
        });

    } catch (error) {
        console.error('登録失敗:', error.message);
        process.exitCode = 1;

    } finally {
        await closeDatabase();
    }
}

main();
