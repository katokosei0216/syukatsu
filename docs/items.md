# 就活サポートシステム Items

## 1. システム概要

専門学校生の就職活動情報を記録し、担任教員が
学生ごとの選考状況や支援内容を把握するためのWebシステム。

### 1.1 対象ユーザー

- 学生（生徒）
  - 志望企業の管理
  - 選考状況の管理
  - 選考メモ・振り返りの記録
  - 次回選考予定の確認

- 教員
  - クラス全体の就職活動状況の確認
  - 学生ごとの進捗管理
  - 指導メモの管理
  - ログインアカウントの管理
  - 学生名簿のCSV取り込み
  - 就職活動情報のCSV出力

### 1.2 開発環境・使用技術

| 項目 | 使用技術 |
|---|---|
| OS | Ubuntu |
| フロントエンド | React + TypeScript |
| フロントエンド開発環境 | Vite |
| CSS | CSS / Tailwind CSS |
| ルーティング | React Router |
| API通信 | Axios |
| バックエンド | Node.js + Express + TypeScript |
| データベース | PostgreSQL |
| DB接続ライブラリ | pg |
| 認証方式 | JWT |
| パスワード管理 | bcrypt |
| 環境変数管理 | dotenv |
| バージョン管理 | Git / GitHub |

### 1.3 システム構成

生徒側フロントエンド（React）
         ↓ HTTP / JSON
Express バックエンド
         ↓ pg
PostgreSQL
         ↑ pg
Express バックエンド
         ↑ HTTP / JSON
教員側フロントエンド（React）

生徒側と教員側は共通のExpressバックエンドおよび
PostgreSQLデータベースを使用する。

フロントエンドからPostgreSQLへ直接接続しない。

Supabaseを使用する場合も、PostgreSQLの
ホスティング先として使用する。

フロントエンドからSupabase AuthやData APIに
直接接続する方式は現行実装では無効化されている。

旧Python/FastAPI版およびSQLite版は、
現在のReact/Express版の開発対象に含めない。

### 1.4 ポート番号

| サービス | ポート番号 | 設定 |
|---|---|---|
| 教員側フロントエンド | 5173 | Viteの既定値 |
| 生徒側フロントエンド | 5174 | vite.config.tsで指定 |
| バックエンドAPI | 3001 | PORT環境変数で変更可能 |
| ローカルPostgreSQL | 5432 | PostgreSQLの既定値 |

APIベースパス：/api

Viteは指定されたポートが使用中の場合、
別のポートで起動することがある。

ポートを厳密に固定するstrictPort設定は
現行のvite.config.tsには存在しない。

実際のアクセス先は起動時のターミナル表示を確認する。


## 2. 機能一覧

| ID | 機能 | 利用者 | 実装状況 |
|---|---|---|---|
| REQ-01 | 志望企業登録・状況更新 | 学生 | 画面実装済み・API接続未完成 |
| REQ-02 | 選考メモ・振り返り記録 | 学生 | 画面実装済み・API接続未完成 |
| REQ-03 | 進捗ダッシュボード | 教員 | 実装あり |
| REQ-04 | 学生詳細・指導記録 | 教員 | 実装あり |
| AUTH-01 | ログイン・ログアウト | 共通 | 実装あり |
| AUTH-02 | パスワード変更 | 共通 | 実装あり |
| AUTH-03 | アカウント管理 | 教員 | 実装あり |
| STU-01 | 生徒用ダッシュボード | 学生 | 画面実装済み・API接続未完成 |
| CSV-01 | CSVエクスポート | 教員 | 実装あり |
| CSV-02 | 学生名簿CSVインポート | 教員 | 実装あり |
| ALT-01 | 停滞学生アラート | 教員 | 実装あり |
| ALT-02 | 直近選考アラート | 教員 | 実装あり |
| ALT-03 | 次回指導日アラート | 教員 | 実装あり |
| UI-01 | ライト・ダークモード切替 | 共通 | 実装あり |

実装状況はGitHub上のソースコードを基準とする。

画面またはAPIの実装が存在することと、
システム全体の動作確認が完了していることは区別する。


## 3. 機能仕様

### 3.1 REQ-01 志望企業登録・状況更新

#### 目的

学生が志望企業や応募状況を記録し、
自身の就職活動の進捗を管理できるようにする。

#### 管理項目

- id：企業情報ID
- student_id：学生ID
- company_name：企業名
- job_type：志望職種
- status：選考ステータス
- created_at：登録日時

#### 操作

- 志望企業の登録
- 登録済み企業の一覧表示
- 企業情報の編集
- 選考ステータスの更新
- 企業名などによる検索
- 選考ステータスによる絞り込み
- 選考メモ画面への遷移

#### 対象ファイル

frontend/syukatsu-student/src/pages/StudentCompaniesPage.tsx

frontend/syukatsu-student/src/api/studentApi.ts

#### フロントエンドが使用するAPI

- GET /api/student/companies
- POST /api/student/companies
- PUT /api/student/companies/:companyId

#### 実装状況

学生側の企業管理画面およびAPI呼び出し処理は
実装されている。

ただし、現行のbackend/src/app.tsには
/api/studentのルーター登録が存在しない。

バックエンド側のAPI実装・認可処理・ルーター登録を
行い、PostgreSQLとの接続を完成させる必要がある。

企業削除機能は現行の学生側仕様に含めない。


### 3.2 REQ-02 選考メモ・振り返り記録

#### 目的

学生が企業ごとの選考内容を記録し、
次回選考に向けた振り返りを行えるようにする。

#### 管理項目

- id：選考メモID
- company_id：企業情報ID
- next_selection_date：次回選考日
- memo：選考内容・振り返り
- created_at：記録日時

#### 操作

- 選考対象企業の選択
- 選考メモの登録
- 選考メモの一覧表示
- 選考メモの編集
- 選考メモの削除
- 次回選考日の登録
- 企業管理画面からの遷移

#### 対象ファイル

frontend/syukatsu-student/src/pages/StudentMemosPage.tsx

frontend/syukatsu-student/src/api/studentApi.ts

#### フロントエンドが使用するAPI

- GET /api/student/selection-memos
- POST /api/student/companies/:companyId/selection-memos
- PUT /api/student/selection-memos/:memoId
- DELETE /api/student/selection-memos/:memoId

#### 実装状況

学生側の選考メモ管理画面およびAPI呼び出し処理は
実装されている。

バックエンド側の対応APIとルーター登録が必要である。

教員側では既に選考メモの閲覧処理が実装されている。


### 3.3 REQ-03 進捗ダッシュボード

#### 目的

教員がクラス全体の就職活動状況を把握し、
支援が必要な学生を発見できるようにする。

#### 表示項目

- 総学生数
- 活動中の学生数
- 未活動の学生数
- 内定者数
- 内定率
- 選考ステータス別企業数
- 志望職種別企業数
- 学生一覧
- 学生ごとの応募企業数
- 最新ステータス
- 最終活動日
- 停滞学生一覧
- 直近選考予定
- 次回指導日アラート

#### 操作

- 学生名による検索
- 選考ステータスによる絞り込み
- 学生詳細画面への遷移
- CSVエクスポート
- 学生名簿CSVインポート
- 企業別応募状況の確認

#### 判定ルール

活動中：
応募済み、書類選考、一次面接、二次面接、
最終面接のいずれかの企業を持つ学生。

未活動：
登録企業数が0件の学生。

内定者：
いずれかの企業のステータスが内定の学生。

内定率：
内定者数 ÷ 総学生数 × 100

停滞学生：
登録企業が1社以上あり、
内定企業が存在せず、
選考メモと指導メモの最終活動日から
14日以上経過している学生。

活動記録がない学生も、
上記の企業数・内定条件を満たせば停滞に含める。

直近選考予定：
今日から7日後までの次回選考日を対象とする。

内定・お見送りの企業は対象外とする。

同一企業に複数の対象予定がある場合は、
期間内で最も近い予定を表示する。

次回指導日アラート：
次回指導日が近い学生および期限を過ぎた学生を表示する。

#### API

- GET /api/dashboard/stats
- GET /api/dashboard/students
- GET /api/dashboard/stalled
- GET /api/dashboard/upcoming
- GET /api/dashboard/guidance-upcoming
- GET /api/export/csv
- POST /api/students/import
- GET /api/companies
- GET /api/companies/stats

#### 対象ファイル

backend/src/routes/dashboard.ts
backend/src/routes/export.ts
backend/src/routes/companies.ts
backend/src/routes/students.ts

frontend/syukatsu-teacher/src/pages/DashboardPage.tsx
frontend/syukatsu-teacher/src/pages/CompaniesPage.tsx


### 3.4 REQ-04 学生詳細・指導記録

#### 目的

教員が学生ごとの応募・選考状況を確認し、
面談や就職指導の内容を記録できるようにする。

#### 学生詳細の表示項目

- 学生ID
- 学生氏名
- 応募企業一覧
- 選考メモ一覧
- 指導メモ一覧
- 応募企業数
- 選考メモ数
- 指導メモ数
- 次回選考日
- 次回指導日

#### 指導メモの管理項目

- id：指導メモID
- student_id：学生ID
- category：指導カテゴリ
- memo：指導内容
- next_guidance_date：次回指導日
- created_at：記録日時

#### 操作

- 指導メモの登録
- 指導メモの一覧表示
- 指導メモの編集
- 指導メモの削除
- 指導カテゴリによる分類

#### 指導カテゴリ

- 履歴書
- 面接
- ES
- その他

既定値はその他とする。

#### API

- GET /api/students
- GET /api/students/:studentId
- GET /api/students/:studentId/companies
- GET /api/students/:studentId/selection-memos
- GET /api/students/:studentId/guidance-memos
- POST /api/students/:studentId/guidance-memos
- PUT /api/students/guidance-memos/:memoId
- DELETE /api/students/guidance-memos/:memoId

#### 対象ファイル

backend/src/routes/students.ts

frontend/syukatsu-teacher/src/pages/StudentDetailPage.tsx


### 3.5 STU-01 生徒用ダッシュボード

#### 目的

学生が自身の就職活動状況を確認する。

#### 表示項目

- ログイン中の学生名
- 登録企業数
- 選考中の企業数
- 内定企業数
- 選考メモ数
- 次回選考予定

#### 操作

- 志望企業管理画面への遷移
- 選考メモ管理画面への遷移
- パスワード変更
- ログアウト
- テーマ切替

#### 対象ファイル

frontend/syukatsu-student/src/pages/StudentHomePage.tsx

frontend/syukatsu-student/src/pages/ExpressStudentHomePage.tsx

frontend/syukatsu-student/src/components/StudentNav.tsx

#### 実装状況

Expressモードの生徒用ダッシュボードは実装されている。

企業一覧と選考メモ一覧の取得に
/api/student配下のAPIを使用している。

バックエンド側のAPI実装が必要である。

指導メモの生徒側閲覧については、
旧Supabaseモードの処理が残っているが、
現在有効なExpressモードでは未完成とする。


## 4. 認証・アカウント管理仕様

### 4.1 ログイン

学生・教員共通でメールアドレスと
パスワードを使用してログインする。

ログイン情報はPostgreSQLのapp_usersテーブルで管理する。

認証処理の流れ：

1. フロントエンドからメールアドレスとパスワードを送信
2. Expressでメールアドレスに対応するアカウントを取得
3. bcrypt.compareでパスワードを照合
4. 認証成功時にJWTを発行
5. ユーザー情報とJWTをフロントエンドへ返す
6. フロントエンドでログイン状態を保持
7. 権限に対応する画面へ遷移

JWTの有効期限は24時間とする。

API通信時はAuthorizationヘッダーに
JWTを付与する。

Authorization: Bearer <token>

### 4.2 権限

| role | 権限 |
|---|---|
| student | 生徒 |
| teacher | 教員 |

生徒用画面に教員アカウントでログインできないようにする。

教員用画面に生徒アカウントでログインできないようにする。

教員専用APIはバックエンドでも権限を確認する。

生徒専用APIを追加する場合は、
JWTに含まれるstudent_idを使用し、
他の学生の情報を閲覧・変更できないようにする。

画面上のアクセス制御だけでなく、
バックエンドでも認証・認可を実施する。

### 4.3 認証API

- POST /api/auth/login
- GET /api/auth/me
- PUT /api/auth/password

POST /api/auth/loginは公開APIとする。

GET /api/auth/meおよびPUT /api/auth/passwordは
ログイン必須とする。

一般公開のアカウント登録APIは設けない。

### 4.4 ログアウト

フロントエンドに保存されたJWTと
ユーザー情報を削除する。

ログアウト後はログイン画面へ遷移する。

現行実装ではサーバー側のJWT失効管理は行っていない。

### 4.5 パスワード管理

- パスワードを平文でデータベースに保存しない。
- bcryptでハッシュ化する。
- bcryptのコストは10とする。
- 通常の新規アカウント作成・パスワード変更・
  教員による再設定は8文字以上とする。
- パスワード変更時は現在のパスワードを確認する。
- 現在と同一のパスワードへの変更は許可しない。
- パスワードハッシュをAPIレスポンスに含めない。
- デモ用の短いパスワードはローカル環境に限定する。

### 4.6 アカウント管理

教員専用のアカウント管理画面を使用する。

#### 操作

- アカウント一覧表示
- 教員アカウント作成
- 生徒アカウント作成
- 生徒情報との紐付け
- パスワード再設定
- アカウント削除

#### 制約

- 同一メールアドレスの重複登録は禁止する。
- 大文字・小文字のみが異なるメールも重複とする。
- 1人の学生に複数のアカウントを紐付けない。
- 教員アカウントのstudent_idはNULLとする。
- 生徒機能を利用するアカウントはstudent_idを設定する。
- 自分自身のアカウントは削除できない。
- 最後の教員アカウントは削除できない。
- アカウント削除時に学生情報や企業情報は削除しない。

#### API

- GET /api/accounts
- POST /api/accounts
- PUT /api/accounts/:id/password
- DELETE /api/accounts/:id

#### 対象ファイル

backend/src/routes/auth.ts
backend/src/routes/accounts.ts
backend/src/middleware/auth.ts

frontend/syukatsu-teacher/src/pages/AccountsPage.tsx

frontend/syukatsu-teacher/src/auth/
frontend/syukatsu-student/src/auth/


## 5. 共通データ定義

### 5.1 選考ステータス

以下の8種類に統一する。

1. 検討中
2. 応募済み
3. 書類選考
4. 一次面接
5. 二次面接
6. 最終面接
7. 内定
8. お見送り

未活動は学生の集計上の状態であり、
企業の選考ステータスには含めない。

ステータスの文字列は独自に変更しない。

旧データベースに存在する辞退・不合格などの値を
移行する場合は、チームで対応関係を決定する。

### 5.2 指導カテゴリ

- 履歴書
- 面接
- ES
- その他

### 5.3 日付・日時

日付のみを扱う項目：

- next_selection_date
- next_guidance_date

PostgreSQLではDATE型を使用する。

APIではYYYY-MM-DD形式で扱う。

未設定の場合はNULLを使用する。

記録日時：

- created_at

現行の自動作成スキーマではTIMESTAMPTZ型を使用する。

APIレスポンスではISO形式の日時を使用する。


## 6. データベース仕様

### 6.1 DBMS

PostgreSQL

Expressバックエンドはpgライブラリを使用して接続する。

接続先はDATABASE_URLで管理する。

現行のデータベース定義の基準は以下とする。

backend/src/config/db.config.ts

バックエンド起動時に、不足しているテーブルを
CREATE TABLE IF NOT EXISTSで自動作成する。

既存テーブルの構造を自動変更する機能はない。

### 6.2 現行テーブル一覧

| テーブル | 用途 |
|---|---|
| students | 学生情報 |
| app_users | ログインアカウント |
| companies | 志望企業情報 |
| selection_memos | 選考メモ |
| guidance_memos | 指導メモ |

### 6.3 students

学生情報を管理する。

| カラム | 型 | 制約 |
|---|---|---|
| id | BIGINT | PRIMARY KEY・IDENTITY |
| name | TEXT | NOT NULL・空文字禁止 |
| created_at | TIMESTAMPTZ | NOT NULL・DEFAULT now() |

### 6.4 app_users

ログインアカウントを管理する。

| カラム | 型 | 制約 |
|---|---|---|
| id | BIGINT | PRIMARY KEY・IDENTITY |
| email | TEXT | NOT NULL・重複禁止 |
| password_hash | TEXT | NOT NULL |
| role | TEXT | teacher / student |
| name | TEXT | NOT NULL・空文字禁止 |
| student_id | BIGINT | students.id・NULL許可 |
| created_at | TIMESTAMPTZ | NOT NULL・DEFAULT now() |

外部キー：

student_id → students.id

学生情報削除時はstudent_idをNULLにする。

メールアドレスはlower(email)による
UNIQUE INDEXで重複を防止する。

NULL以外のstudent_idもUNIQUE INDEXで
重複を防止する。

教員アカウントのstudent_idはNULLとする。

### 6.5 companies

志望企業情報を管理する。

| カラム | 型 | 制約 |
|---|---|---|
| id | BIGINT | PRIMARY KEY・IDENTITY |
| student_id | BIGINT | NOT NULL・外部キー |
| company_name | TEXT | NOT NULL・空文字禁止 |
| job_type | TEXT | NOT NULL・DEFAULT '' |
| status | TEXT | NOT NULL・DEFAULT 検討中 |
| created_at | TIMESTAMPTZ | NOT NULL・DEFAULT now() |

外部キー：

student_id → students.id

学生情報削除時は関連する企業情報も削除する。

### 6.6 selection_memos

選考メモを管理する。

| カラム | 型 | 制約 |
|---|---|---|
| id | BIGINT | PRIMARY KEY・IDENTITY |
| company_id | BIGINT | NOT NULL・外部キー |
| next_selection_date | DATE | NULL許可 |
| memo | TEXT | NOT NULL・DEFAULT '' |
| created_at | TIMESTAMPTZ | NOT NULL・DEFAULT now() |

外部キー：

company_id → companies.id

企業情報削除時は関連する選考メモも削除する。

### 6.7 guidance_memos

教員による指導メモを管理する。

| カラム | 型 | 制約 |
|---|---|---|
| id | BIGINT | PRIMARY KEY・IDENTITY |
| student_id | BIGINT | NOT NULL・外部キー |
| category | TEXT | NOT NULL・DEFAULT その他 |
| memo | TEXT | NOT NULL・空文字禁止 |
| next_guidance_date | DATE | NULL許可 |
| created_at | TIMESTAMPTZ | NOT NULL・DEFAULT now() |

外部キー：

student_id → students.id

学生情報削除時は関連する指導メモも削除する。

### 6.8 旧データベースとの違い

現在のdb/schema.sqlには以下の旧テーブルが存在する。

- users
- app
- selection_notes
- teacher_notes

これらは現行Express版のテーブル構成と異なる。

現行のログイン処理ではusersではなく、
app_usersを使用する。

usersにemail、password_hash、student_idを追加しても、
現行のログイン処理には反映されない。

現行機能の利用に必要なテーブルは、
backend/src/config/db.config.tsの自動作成処理で準備する。

旧テーブルと現行テーブルは別の構造であり、
データの自動移行は行われない。

既存データを引き継ぐ場合は、
別途マイグレーション処理を作成する。

旧テーブルを無断で削除しない。

### 6.9 DB開発ルール

- DBへのアクセスはExpressから行う。
- SQLはパラメータ化して実行する。
- PostgreSQLの制約を利用してデータの整合性を保つ。
- 関連する複数の更新には必要に応じて
  トランザクションを使用する。
- DB構造変更時はチーム内で共有する。
- テーブル定義と実際のAPI処理を一致させる。
- 本番DBや共有DBを無断で初期化しない。


## 7. 画面一覧

### 7.1 教員側

ディレクトリ：

frontend/syukatsu-teacher/

| URL | 画面 |
|---|---|
| /login | 共通ログイン入口 |
| /login/teacher | 教員ログイン |
| / | 教員ダッシュボード |
| /students/:studentId | 学生詳細 |
| /companies | 企業別応募状況 |
| /accounts | アカウント管理 |
| /change-password | パスワード変更 |

未ログイン状態で保護対象画面へアクセスした場合は、
ログイン画面へ遷移する。

### 7.2 生徒側

ディレクトリ：

frontend/syukatsu-student/

| URL | 画面 |
|---|---|
| /login | 生徒ログイン |
| / | 生徒ダッシュボード |
| /companies | 志望企業管理 |
| /memos | 選考メモ管理 |
| /change-password | パスワード変更 |

未ログイン状態または教員権限で
生徒専用画面へアクセスした場合は、
生徒ログイン画面へ遷移する。


## 8. API共通仕様

### 8.1 基本仕様

APIベースパス：

/api

ローカル開発時の既定URL：

http://localhost:3001/api

通信形式：

HTTP / JSON

正常レスポンス：

```json
{
  "success": true,
  "data": {}
}
```

異常レスポンス：

```json
{
  "success": false,
  "error": "エラーメッセージ"
}
```

CSVエクスポートなどはJSON以外の形式を使用する。

### 8.2 HTTPステータスコード

| コード | 意味 |
|---|---|
| 200 | 正常終了 |
| 201 | 登録成功 |
| 400 | 入力内容に問題がある |
| 401 | 未認証・認証失敗 |
| 403 | アクセス権限がない |
| 404 | 対象データ・APIが存在しない |
| 409 | データ重複などの競合 |
| 500 | サーバー内部エラー |

### 8.3 Health Check

GET /api/health

バックエンドが起動しているかを確認するために使用する。


## 9. ディレクトリ構成

主要なReact/Express版の構成を以下に示す。

syukatsu/
├── backend/
│   ├── scripts/
│   │   ├── create-teacher-account.js
│   │   ├── setup-demo.js
│   │   └── setup-demo-student.js
│   ├── src/
│   │   ├── config/
│   │   │   └── db.config.ts
│   │   ├── middleware/
│   │   │   └── auth.ts
│   │   ├── routes/
│   │   │   ├── accounts.ts
│   │   │   ├── auth.ts
│   │   │   ├── companies.ts
│   │   │   ├── dashboard.ts
│   │   │   ├── export.ts
│   │   │   └── students.ts
│   │   ├── types/
│   │   ├── app.ts
│   │   └── server.ts
│   ├── .env
│   ├── .env.example
│   ├── package.json
│   └── tsconfig.json
│
├── frontend/
│   ├── syukatsu-teacher/
│   │   ├── src/
│   │   │   ├── api/
│   │   │   ├── auth/
│   │   │   ├── pages/
│   │   │   ├── types/
│   │   │   ├── App.tsx
│   │   │   └── main.tsx
│   │   ├── .env.example
│   │   ├── package.json
│   │   └── vite.config.ts
│   │
│   └── syukatsu-student/
│       ├── src/
│       │   ├── api/
│       │   │   ├── client.ts
│       │   │   └── studentApi.ts
│       │   ├── auth/
│       │   ├── components/
│       │   ├── pages/
│       │   ├── types/
│       │   ├── App.tsx
│       │   └── main.tsx
│       ├── .env.example
│       ├── package.json
│       └── vite.config.ts
│
├── db/
│   └── schema.sql
│
├── docs/
│   ├── items.md
│   ├── common-definitions.md
│   ├── tasks.md
│   └── demo-script.md
│
└── README.md

補足：

- .envは各自の環境で作成する。
- setup-demo.jsは教員側担当者から配布されたファイル。
- setup-demo-student.jsは生徒側で別途作成するファイル。
- 上記2つのデモスクリプトは、
  確認時点のmainブランチには存在しない。
- student専用バックエンドルーターは追加実装が必要。


## 10. 開発環境の構築

### 10.1 リポジトリの取得

初回のみ実行する。

```bash
cd ~
git clone https://github.com/katokosei0216/syukatsu.git
cd ~/syukatsu
```

既にリポジトリを取得している場合：

```bash
cd ~/syukatsu
git status
git pull
```

未コミットの変更が存在する場合は、
変更内容を確認してからpullする。

### 10.2 PostgreSQLのインストール

未インストールの場合のみ実行する。

```bash
sudo apt update
sudo apt install postgresql postgresql-contrib
```

### 10.3 PostgreSQLの起動

```bash
sudo systemctl start postgresql
sudo systemctl status postgresql
```

自動起動を有効にする場合：

```bash
sudo systemctl enable postgresql
```

### 10.4 PostgreSQLユーザーの作成

ローカル環境にユーザーが存在しない場合のみ実行する。

```bash
sudo -u postgres psql
```

PostgreSQL上で実行する。

```sql
CREATE USER syukatsu WITH PASSWORD 'password';
```

passwordはローカル開発用の設定例とする。

### 10.5 データベースの作成

PostgreSQL上で実行する。

```sql
CREATE DATABASE syukatsu OWNER syukatsu;
```

PostgreSQLから退出する。

```sql
\q
```

既にユーザーとデータベースが存在する場合は、
再作成する必要はない。

### 10.6 PostgreSQLへの接続

```bash
psql -h localhost -U syukatsu -d syukatsu
```

パスワードを要求されたら、
PostgreSQLユーザー作成時のパスワードを入力する。

テーブル一覧の確認：

```sql
\dt
```

テーブル構造の確認：

```sql
\d app_users
\d students
\d companies
\d selection_memos
\d guidance_memos
```

SQL文はUbuntuのBashではなく、
PostgreSQLのpsql上で実行する。

### 10.7 スキーマの初期化

現行Express版ではバックエンド起動時に
必要なテーブルが自動作成される。

現行機能を利用する目的で
旧db/schema.sqlを適用する必要はない。

旧スキーマを適用するコマンドは以下のとおり。

```bash
cd ~/syukatsu
psql -h localhost -U syukatsu -d syukatsu -f db/schema.sql
```

ただし、現在のdb/schema.sqlは旧構成であるため、
既存データの復元など明確な目的がある場合のみ使用する。

共有DBや既存テーブルがある環境では、
内容を確認せずに実行しない。


## 11. 環境変数の設定

### 11.1 バックエンド

設定ファイル：

backend/.env

ファイルが存在しない場合：

```bash
cd ~/syukatsu/backend
cp .env.example .env
```

編集する。

```bash
nano .env
```

ローカル開発環境での設定例：

```dotenv
PORT=3001
NODE_ENV=development
DATABASE_URL=postgresql://syukatsu:password@localhost:5432/syukatsu
JWT_SECRET=change-me-to-a-long-random-string
```

DATABASE_URLの形式：

postgresql://ユーザー名:パスワード@ホスト:ポート/DB名

パスワードにURLの予約文字が含まれる場合は、
適切にパーセントエンコードする。

JWT_SECRETには各環境で適切な秘密文字列を設定する。

既存のJWT_SECRETは理由なく変更しない。

Supabaseなどの共有PostgreSQLを使用する場合は、
チーム指定のDATABASE_URLを使用する。

共有DBの接続先を無断でローカルDBへ変更しない。

### 11.2 教員側フロントエンド

設定ファイル：

frontend/syukatsu-teacher/.env.local

必要な場合のみ作成する。

```dotenv
VITE_API_URL=http://localhost:3001/api
VITE_STUDENT_APP_URL=http://localhost:5174
```

未設定の場合は、現行コードの既定URLが使用される。

### 11.3 生徒側フロントエンド

設定ファイル：

frontend/syukatsu-student/.env.local

必要な場合のみ作成する。

```dotenv
VITE_API_URL=http://localhost:3001/api
VITE_TEACHER_APP_URL=http://localhost:5173
```

### 11.4 環境変数の管理ルール

- .env.exampleは設定例としてGitで管理する。
- 実際の.envはGitへコミットしない。
- DB接続情報をフロントエンドに設定しない。
- JWT_SECRETを公開しない。
- VITE_で始まる環境変数はブラウザから閲覧可能である。
- 環境変数変更後は対象サーバーを再起動する。


## 12. デモアカウントのセットアップ

### 12.1 共通準備

```bash
cd ~/syukatsu
git pull
```

バックエンドの依存関係をインストールする。

```bash
cd ~/syukatsu/backend
npm install
```

backend/.envに正しいDATABASE_URLが
設定されていることを確認する。

### 12.2 教員側デモアカウント

教員側担当者から配布されたsetup-demo.jsを
以下に配置する。

backend/scripts/setup-demo.js

実行する。

```bash
cd ~/syukatsu/backend
node scripts/setup-demo.js
```

パスワードを2回要求された場合は、
使用するパスワードを入力する。

ログイン情報：

- メールアドレス：techaccount@teach.com
- パスワード：セットアップ時に入力したパスワード
- 権限：teacher

setup-demo.jsの詳細な処理は、
配布されたファイルを基準とする。

確認時点ではGitHub上に存在しないため、
別途ファイルを取得する必要がある。

### 12.3 既存の教員アカウント作成スクリプト

GitHub上には以下のスクリプトが存在する。

backend/scripts/create-teacher-account.js

実行方法：

```bash
cd ~/syukatsu/backend
npm run create-teacher
```

入力項目：

- メールアドレス
- 表示名
- パスワード
- パスワード確認

パスワードは8文字以上とする。

既に存在するアカウントを更新する機能があるため、
共有DBでは対象メールアドレスを十分に確認する。

### 12.4 生徒側デモアカウント

生徒側のセットアップ用ファイル：

backend/scripts/setup-demo-student.js

別途作成したファイルを上記ディレクトリへ配置する。

実行方法：

```bash
cd ~/syukatsu/backend
node scripts/setup-demo-student.js
```

セットアップスクリプトの仕様：

1. dotenvでbackend/.envを読み込む。
2. DATABASE_URLの形式と接続先を確認する。
3. ローカルPostgreSQLであることを確認する。
4. db.config.tsのDB接続処理を呼び出す。
5. 不足テーブルを自動作成する。
6. bcryptでパスワードをハッシュ化する。
7. studentsに生徒情報を登録する。
8. app_usersに生徒アカウントを登録する。
9. students.idをapp_users.student_idに紐付ける。
10. 既存の同一生徒アカウントは必要に応じて更新する。
11. 教員アカウントを上書きしない。
12. 処理終了後にDB接続を閉じる。

ローカルデモアカウント：

- メールアドレス：seito@test.com
- パスワード：ローカルデモ用に設定したパスワード
- 表示名：テスト生徒
- 権限：student

開発者個人の動作確認では短いパスワードも使用できるが、
共有環境や本番環境では使用しない。

短い固定パスワードを記載したセットアップスクリプトを
本番用コードとして使用しない。

setup-demo-student.jsは別途作成されたスクリプトであり、
実環境での登録成功を確認してからチームに共有する。

### 12.5 アカウント確認

```bash
psql -h localhost -U syukatsu -d syukatsu
```

```sql
SELECT
    id,
    email,
    role,
    name,
    student_id
FROM app_users;
```

生徒用アカウントの確認：

```sql
SELECT
    id,
    email,
    role,
    name,
    student_id
FROM app_users
WHERE email = 'seito@test.com';
```

student_idがNULLではないことを確認する。

学生情報との紐付け確認：

```sql
SELECT
    u.id,
    u.email,
    u.role,
    u.student_id,
    s.name AS student_name
FROM app_users u
LEFT JOIN students s
    ON u.student_id = s.id
WHERE u.role = 'student';
```

### 12.6 デモ用ワンタップログイン

現行フロントエンドには、
デモアカウントでワンタップログインする機能が存在する。

任意機能であり、通常のログインには不要である。

使用する場合は以下の環境変数を設定する。

教員側：

```dotenv
VITE_DEMO_TEACHER_EMAIL=
VITE_DEMO_TEACHER_PASSWORD=
```

生徒側：

```dotenv
VITE_DEMO_STUDENT_EMAIL=
VITE_DEMO_STUDENT_PASSWORD=
```

VITE_環境変数の内容はブラウザから閲覧可能なため、
専用のデモアカウント以外には使用しない。


## 13. 各サーバーの起動方法

バックエンド、教員側フロントエンド、
生徒側フロントエンドは別々のターミナルで起動する。

PostgreSQLは事前に起動しておく。

### 13.1 バックエンド

ターミナル1：

```bash
cd ~/syukatsu/backend
npm install
npm run dev
```

起動成功時の表示例：

```text
PostgreSQL database connected
教員側APIサーバーがポート 3001 で起動しました
http://localhost:3001/api/health
```

Health Check：

```bash
curl http://localhost:3001/api/health
```

### 13.2 教員側フロントエンド

ターミナル2：

```bash
cd ~/syukatsu/frontend/syukatsu-teacher
npm install
npm run dev
```

通常のアクセス先：

http://localhost:5173/

教員ログイン：

http://localhost:5173/login/teacher

### 13.3 生徒側フロントエンド

ターミナル3：

```bash
cd ~/syukatsu/frontend/syukatsu-student
npm install
npm run dev
```

通常のアクセス先：

http://localhost:5174/

生徒ログイン：

http://localhost:5174/login

### 13.4 起動時の注意事項

npm installは初回、または依存関係変更時に実行する。

リポジトリ直下ではなく、
各package.jsonが存在するディレクトリで実行する。

バックエンドはpackage.json上ではNode.js 18以上が必要。

フロントエンドは使用しているViteなどの
依存ライブラリが要求するNode.jsバージョンを満たすこと。

確認方法：

```bash
node -v
npm -v
```

### 13.5 サーバー停止

各サーバーを起動したターミナルでCtrl+Cを押す。

設定や依存関係を変更した場合は、
停止してから再起動する。

### 13.6 ポート使用状況の確認

```bash
ss -ltnp | grep -E ':(3001|5173|5174|5175)\b'
```

対象プロセスの作業ディレクトリ確認：

```bash
readlink -f /proc/<PID>/cwd
```

同じフロントエンドを複数回起動していないか確認する。

PIDは実際に表示されたプロセスIDへ置き換える。

不要なサーバーのみ停止する。

```bash
kill <PID>
```

実行前に対象プロセスが正しいことを確認する。

### 13.7 ポートを固定して起動する場合

必要に応じて実行時オプションを使用する。

教員側：

```bash
npm run dev -- --port 5173 --strictPort
```

生徒側：

```bash
npm run dev -- --port 5174 --strictPort
```

これは任意の起動方法であり、
現行の設定ファイルにstrictPortが
実装されているという意味ではない。


## 14. トラブルシューティング

### 14.1 Invalid URL

エラー例：

```text
登録失敗: Invalid URL
```

原因：

- DATABASE_URLが設定されていない。
- backend/.envが存在しない。
- DATABASE_URLの形式が正しくない。
- 誤ったディレクトリからスクリプトを実行している。
- シェル側の環境変数に不正な接続文字列が残っている。

確認方法：

```bash
cd ~/syukatsu/backend
ls -la .env
```

DATABASE_URLの存在と形式だけを確認する。

```bash
node -e '
require("dotenv").config();
try {
    const value = process.env.DATABASE_URL;
    if (!value) throw new Error("DATABASE_URL未設定");
    const url = new URL(value.trim());
    if (!["postgres:", "postgresql:"].includes(url.protocol)) {
        throw new Error("PostgreSQLのURLではありません");
    }
    console.log("ホスト:", url.hostname);
    console.log("ポート:", url.port || "5432");
    console.log("データベース:", url.pathname.slice(1));
} catch (error) {
    console.error(error.message);
    process.exitCode = 1;
}
'
```

接続文字列やパスワード全体を画面に出さない。

ローカルDBを利用する場合の設定例：

```dotenv
DATABASE_URL=postgresql://syukatsu:password@localhost:5432/syukatsu
```

設定後にセットアップスクリプトを再実行する。

### 14.2 relation "app_users" does not exist

原因：

現在接続しているPostgreSQLに
app_usersテーブルが存在しない。

確認する。

```bash
psql -h localhost -U syukatsu -d syukatsu -c "\dt"
```

以下の4テーブルしか存在しない場合は、
旧スキーマのみが適用されている。

- app
- selection_notes
- teacher_notes
- users

対応：

1. backend/.envのDATABASE_URLを確認する。
2. バックエンドとpsqlの接続先が一致しているか確認する。
3. バックエンドを起動する。
4. 現行の不足テーブルを自動作成する。
5. テーブル一覧を再確認する。
6. デモアカウントを登録する。

usersテーブルへログイン用カラムを追加するだけでは
解決しない。

### 14.3 role "syukatsu" already exists

PostgreSQLユーザーが既に作成されている。

再作成する必要はない。

ユーザー確認：

```bash
sudo -u postgres psql -c "\du"
```

### 14.4 database "syukatsu" already exists

データベースが既に作成されている。

再作成する必要はない。

データベース確認：

```bash
sudo -u postgres psql -c "\l"
```

### 14.5 vite: not found

原因：

- フロントエンドの依存関係が未インストール。
- 実行ディレクトリが正しくない。

対応：

対象のフロントエンドディレクトリで
npm installを実行する。

```bash
cd ~/syukatsu/frontend/syukatsu-student
npm install
npm run dev
```

教員側の場合はsyukatsu-teacherを使用する。

### 14.6 ポート番号が変更される

例：

- 5173の代わりに5174で起動した。
- 5174の代わりに5175で起動した。

原因：

指定されたポートが別のプロセスによって使用されている。

ssコマンドでポート使用状況を確認し、
不要な開発サーバーを停止する。

フロントエンド間のリンク先も実際のポートと合わせる。

### 14.7 ログインできない

確認項目：

- バックエンドが起動しているか。
- PostgreSQLが起動しているか。
- DATABASE_URLが正しいか。
- app_usersにアカウントが存在するか。
- メールアドレスとパスワードが正しいか。
- roleがログイン画面と一致しているか。
- 生徒アカウントにstudent_idが設定されているか。
- VITE_API_URLが正しいか。

デモアカウントを作成したDBと
バックエンドが使用するDBを一致させる。

### 14.8 ログイン画面へ繰り返し遷移する

確認項目：

- JWTが有効か。
- JWT_SECRETが変更されていないか。
- JWTの有効期限が切れていないか。
- 生徒と教員の権限が一致しているか。
- フロントエンドのアクセス先が正しいか。
- APIが401を返していないか。

設定変更などにより古いJWTが無効になった場合は、
ログアウトしてから再ログインする。

必要に応じてブラウザに保存された
当該アプリの認証情報を削除する。

### 14.9 生徒側で情報の取得に失敗する

ログイン成功後に以下のAPIが404を返す場合：

- GET /api/student/companies
- GET /api/student/selection-memos

現行mainブランチでは
/api/studentのバックエンドルーターが登録されていない。

フロントエンドやデータベースの設定だけでは
解決できないため、バックエンド側の追加実装を行う。

### 14.10 npm installの脆弱性警告

確認する。

```bash
npm audit
```

脆弱性の内容と影響範囲を確認してから対応する。

npm audit fix --forceは依存ライブラリの
破壊的な変更が発生する可能性があるため、
チームで確認せずに実行しない。

### 14.11 bcryptのインストール警告

npmの設定によっては、
bcryptのインストールスクリプトに関する警告が出る。

bcryptが動作するか確認する。

```bash
cd ~/syukatsu/backend
node -e "console.log(require('bcrypt').compareSync('test', require('bcrypt').hashSync('test', 10)))"
```

trueが表示されれば、
基本的なハッシュ化と照合処理は動作している。

警告だけを理由に依存関係を変更しない。


## 15. Git・開発ルール

### 15.1 作業前

```bash
cd ~/syukatsu
git status
git pull
```

未コミットの変更がある場合は先に整理する。

### 15.2 変更内容の確認

```bash
git status
git diff
```

### 15.3 ステージング

変更したファイルのみを指定する。

例：

```bash
git add docs/items.md
```

生徒側フロントエンドの変更：

```bash
git add frontend/syukatsu-student/
```

### 15.4 コミット

```bash
git commit -m "現行実装に合わせてItemsを更新"
```

### 15.5 プッシュ

```bash
git push origin main
```

mainへの直接pushはチームの運用ルールに従う。

リモートとローカルが分岐している場合は、
チームで使用しているマージまたはrebaseの
運用方針に従って統合する。

コンフリクトが発生した場合は解決してからpushする。

共有ブランチへのforce pushは原則行わない。

### 15.6 Git管理対象外

以下のようなファイルはコミットしない。

- 実際の.env
- 実際の.env.local
- node_modules/
- dist/
- DB接続パスワード
- JWT_SECRET
- 本番アカウントのパスワード

package-lock.jsonは各Node.jsプロジェクトの
package.jsonに対応するものを管理する。

リポジトリ直下に誤って生成したファイルは、
既存の管理対象ではないことを確認してから削除する。

### 15.7 実装ルール

- フロントエンドはReact + TypeScriptを使用する。
- バックエンドはExpress + TypeScriptを使用する。
- データベースはPostgreSQLを使用する。
- API呼び出し処理はsrc/api/へまとめる。
- 認証処理は共通の仕組みを利用する。
- SQLをフロントエンドに記述しない。
- 選考ステータスの定義を統一する。
- APIのパスとレスポンス形式を統一する。
- 他担当者のコードを無断で大幅変更しない。
- DB構造変更時はチーム全員に共有する。
- コード変更時は関連する仕様書も更新する。


## 16. 動作確認項目

### 16.1 共通

- PostgreSQLへの接続
- 現行5テーブルの作成
- バックエンドの起動
- Health Checkの成功
- 教員側フロントエンドの起動
- 生徒側フロントエンドの起動
- JWTによる認証
- ログイン・ログアウト
- パスワード変更
- 権限によるアクセス制御

### 16.2 教員側

- 教員アカウントによるログイン
- ダッシュボード表示
- 学生一覧の取得
- 学生検索
- 選考ステータスの絞り込み
- 学生詳細の表示
- 企業一覧の表示
- 指導メモの追加・編集・削除
- アカウント作成
- パスワード再設定
- アカウント削除
- CSVインポート
- CSVエクスポート
- 停滞学生アラート
- 直近選考アラート
- 次回指導日アラート

### 16.3 生徒側

- 生徒デモアカウントによるログイン
- 生徒ダッシュボード表示
- 志望企業一覧の取得
- 志望企業登録
- 志望企業編集
- 選考ステータス更新
- 選考メモ登録
- 選考メモ編集
- 選考メモ削除
- 次回選考予定表示
- 他学生のデータへのアクセス拒否

生徒側のデータ管理に関する項目は、
対応するバックエンドAPIの実装後に確認する。

### 16.4 生徒・教員間の連携

1. 生徒側で志望企業を登録する。
2. PostgreSQLに企業情報が保存される。
3. 教員側で対象学生の企業情報を確認する。
4. 生徒側で選考ステータスを更新する。
5. 教員側のダッシュボードへ反映される。
6. 生徒側で選考メモを登録する。
7. 教員側の学生詳細画面で確認する。

上記は完成時の連携確認項目であり、
現行mainでの動作完了を示すものではない。


## 17. 残りの実装・修正項目

### 17.1 生徒側バックエンド

- 生徒専用APIルーターの作成
- backend/src/app.tsへのルーター登録
- 生徒専用認可ミドルウェアの実装
- JWTのstudent_idによるアクセス制御
- 志望企業一覧取得API
- 志望企業登録API
- 志望企業更新API
- 選考メモ一覧取得API
- 選考メモ登録API
- 選考メモ更新API
- 選考メモ削除API
- 生徒側と教員側のデータ連携確認

### 17.2 データベース

- db/schema.sqlを現行5テーブルに合わせて整理する。
- 必要に応じて旧データのマイグレーションを作成する。
- DBスキーマの管理方法をチーム内で統一する。
- 旧スキーマと現行スキーマを混同しない。
- 既存のデータを保護する。

### 17.3 デモ環境

- setup-demo.jsの内容と配置場所をチームで共有する。
- setup-demo-student.jsをローカル環境で動作確認する。
- デモアカウントと学生情報の紐付けを確認する。
- デモ用のセットアップ手順を統一する。
- 共有DBとローカルDBの利用方針を明確にする。
- デモ用の弱いパスワードを本番で使用しない。

### 17.4 セキュリティ・動作確認

- 生徒APIの認可テスト
- アカウント削除後などのJWT失効方針の検討
- 本番環境のJWT_SECRET設定
- CORSの許可元制限
- npm auditで報告される脆弱性の確認
- 生徒側・教員側の結合テスト

### 17.5 ドキュメント

以下のファイルには旧構成の記述が残っている。

- README.md
- docs/common-definitions.md
- docs/demo-script.md
- db/schema.sql

今後はReact、TypeScript、Express、PostgreSQLを
前提とした内容に統一する。

SQLite、app.db、Python、FastAPI、uvicornを使用する
旧版の起動方法を、現行版の起動方法として扱わない。


## 18. 仕様書の管理

本書の保存先：

docs/items.md

本書は現行のReact/Express版の仕様、
共通定義、起動方法、開発ルールをまとめたものである。

新しい機能を追加した場合は、
実際のコードを確認したうえで本書を更新する。

実装済み、未実装、動作確認済みを区別する。

仕様書とコードに差異がある場合は、
チーム内で確認し、必要な修正を行う。