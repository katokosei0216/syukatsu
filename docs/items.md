就活サポートシステム Items
1. システム概要
専門学校生の就職活動情報を記録し、担任教員が学生ごとの選考状況や支援内容を把握するためのWebシステム。
- 対象ユーザー
  - 学生：志望企業、選考状況、選考メモを管理する。
  - 教員：クラス全体の進捗を確認し、学生ごとの状況や指導内容を管理する。
- 実行環境：Ubuntu
- フロントエンド：React + TypeScript + Vite
- バックエンド：Node.js + Express + TypeScript
- データベース：PostgreSQL
- フロントエンド開発サーバー：5173
- バックエンドAPI：3001
- APIベースパス：/api
この文書は、React/Express版の就活サポートシステムを対象とする。旧Python/FastAPI版の画面・処理は、React/Express版の実装済み機能として扱わない。データベースはPostgreSQLを採用する。既存コードにSQLite接続処理が残っている場合は、本仕様に合わせて移行する。

2. 機能一覧
ID	機能	主な利用者	仕様	React/Express版の状況
REQ-01	志望企業登録・状況更新	学生	志望企業を登録し、選考ステータスを更新する	未実装（登録・更新APIを確認できず）
REQ-02	選考メモ・振り返り記録	学生	企業ごとに選考日や振り返り内容を記録する	一部のみ（教員側のメモ表示はあるが、学生側の登録画面・登録APIは確認できず）
REQ-03	進捗ダッシュボード	教員	学生別・ステータス別の進捗を確認し、検索・集計・CSV出力を行う	実装済みの画面・APIあり
REQ-04	学生詳細・指導記録	教員	学生の応募企業・選考メモを確認し、指導メモを管理する	実装済みの画面・APIあり


3. 機能仕様
REQ-01 志望企業登録・状況更新
目的：
学生が志望企業と応募状況を記録し、就職活動の進捗を管理できるようにする。

管理項目
- 企業名（company_name）
- 志望職種（job_type）
- 選考ステータス（status）
- 学生ID（student_id）
必要な操作
- 志望企業の登録
- 登録済み企業情報の確認
- 選考ステータスの更新
現状
- 教員向け企業一覧取得API（GET /api/companies）とステータス絞り込みは存在する。
- 企業登録・企業更新API、および学生向け登録画面は現行React/Express版で確認できていない。REQ-01の完成には追加実装が必要。
REQ-02 選考メモ・振り返り記録
目的：
学生が選考ごとの内容を残し、次回選考に向けて振り返りを行えるようにする。

データ項目
- company_id：対象企業ID
- next_selection_date：次回選考日（YYYY-MM-DD）
- memo：選考メモ・振り返り内容
- created_at：記録日時
必要な操作
- 選考メモの登録
- 選考メモの一覧表示
- 次回選考日の記録
現状
- 教員側の学生詳細画面に選考メモの一覧表示がある。
- React/Express版で選考メモを新規登録・編集する画面/APIは確認できていない。学生側の記録機能は追加実装が必要。
REQ-03 進捗ダッシュボード
目的：
教員がクラス全体の就職活動状況を把握し、支援が必要な学生を見つけられるようにする。

表示・操作
- 総学生数
- 活動中の学生数
- 未活動の学生数
- 内定者数
- 内定率（画面上の完了率）
- 選考ステータス別企業数
- 志望職種別企業数
- 学生一覧（応募企業数、最新ステータス、最終更新日）
- 学生名による検索
- 選考ステータスによる絞り込み
- 停滞している学生の一覧
- CSVエクスポート
判定ルール
- 活動中：応募済み、書類選考、一次面接、二次面接、最終面接のいずれかのステータスを持つ学生。
- 未活動：応募企業数が0の学生。
- 内定者：いずれかの企業のステータスが「内定」の学生。
- 停滞：応募企業が1社以上あり、内定企業がなく、選考メモと指導メモの最終活動日から14日以上経過した学生。活動記録がない場合も停滞一覧に含める。
API
- GET /api/dashboard/stats
- GET /api/dashboard/students?status={status}&search={keyword}
- GET /api/dashboard/stalled
- GET /api/export/csv?status={status}&search={keyword}
REQ-04 学生詳細・指導記録
目的：
教員が学生ごとの応募・選考状況を確認し、面談や就職指導の内容を記録できるようにする。

学生詳細の表示
- 学生ID・氏名
- 応募企業数
- 選考メモ数
- 指導メモ数
- 応募企業一覧（企業名、職種、ステータス、次回選考日、登録日）
- 選考メモ一覧（企業名、職種、企業ステータス、メモ、次回選考日、記録日）
- 指導メモ一覧
指導メモの項目
- student_id：学生ID
- category：指導カテゴリ
- memo：指導内容
- next_guidance_date：次回指導日（YYYY-MM-DD、未設定は空）
- created_at：記録日時
指導メモの操作
- 追加
- 編集
- 削除
- 一覧表示
指導メモカテゴリ
- 履歴書
- 面接
- ES
- その他（既定値）
API
- GET /api/students
- GET /api/students/:studentId
- GET /api/students/:studentId/companies
- GET /api/students/:studentId/selection-memos
- GET /api/students/:studentId/guidance-memos
- POST /api/students/:studentId/guidance-memos
- PUT /api/guidance-memos/:memoId
- DELETE /api/guidance-memos/:memoId
4. 共通データ定義
4.1 選考ステータス
以下の文字列を共通値として使用する。表記を変更しないこと。
1. 検討中
2. 応募済み
3. 書類選考
4. 一次面接
5. 二次面接
6. 最終面接
7. 内定
8. お見送り
   - 内定判定は「内定」と完全一致で行う。
   - お見送り判定は「お見送り」と完全一致で行う。
   - 活動中判定は「応募済み」から「最終面接」までの5ステータスを対象とする。
4.2 指導メモカテゴリ
履歴書 / 面接 / ES / その他

既定値は「その他」。
4.3 データベース
DBMS：PostgreSQL

データベースのテーブル構成・制約・リレーションは、リポジトリ内のPostgreSQL用スキーマ定義を基準に管理する。少なくとも、アプリケーションで扱う論理データは以下のとおりとする。
students
- id：学生ID（主キー）
- name：学生氏名
companies
- id：企業情報ID（主キー）
- student_id：学生ID（students.idを参照）
- company_name：企業名
- job_type：志望職種
- status：選考ステータス
selection_memos
- id：選考メモID（主キー）
- company_id：企業情報ID（companies.idを参照）
- next_selection_date：次回選考日
- memo：選考メモ・振り返り
- created_at：記録日時
guidance_memos
- id：指導メモID（主キー）
- student_id：学生ID（students.idを参照）
- category：指導カテゴリ
- memo：指導内容
- next_guidance_date：次回指導日
- created_at：記録日時
DB設計ルール
- 主キー・外部キー・NOT NULL・UNIQUEなどの制約をPostgreSQLのスキーマに定義する。
- 外部キーは、参照先データとの整合性を保つように設定する。
- 日付のみを扱う項目は DATE、記録日時は TIMESTAMP または TIMESTAMPTZ を使用する。どちらを採用するかはプロジェクト内で統一する。
- IDの採番方式、各カラムの長さ・NULL許可・削除時の動作は、実際のPostgreSQLスキーマ定義と合わせる。未確認の型や制約をアプリケーション側で独自に追加しない。
- db/schema.sql と実際のPostgreSQLデータベースの定義を一致させる。
日付・日時の形式
- next_selection_date / next_guidance_date：APIでは YYYY-MM-DD 形式で扱う。
- created_at：PostgreSQLの日時型で保存し、APIレスポンスではタイムゾーンの扱いを統一した形式で返す。
5. 画面一覧（React版）
画面	URL	主な内容
教員ダッシュボード	/	クラス統計、停滞学生、学生一覧、検索・絞り込み、CSV出力
学生詳細	/students/:studentId	学生情報、応募企業、選考メモ、指導メモの管理
企業別応募状況	/companies	企業別応募数・ステータス分布、全応募企業一覧、ステータス絞り込み


現行React版のルーティングは上記3画面。学生側の企業登録・選考メモ入力画面は確認できていない。
6. API共通仕様
- APIベースパスは /api。
- JSONリクエストを使用する。
- 正常レスポンスは原則 { success: true, data: ... } の形式。
- エラーレスポンスは { success: false, error: ... } の形式。
- Health Check：GET /api/health
- DBへの接続・SQL実行はExpressバックエンドから行う。ReactフロントエンドからPostgreSQLへ直接接続しない。
- DB接続情報（ホスト、ポート、DB名、ユーザー名、パスワード）は環境変数で管理し、ソースコードやGitリポジトリに認証情報を直書きしない。
7. ディレクトリ構成
syukatsu/
├── backend/
│   └── src/
│       ├── config/       # PostgreSQL接続設定
│       ├── routes/       # Express API
│       ├── types/        # API・データ型
│       ├── app.ts
│       └── server.ts
├── frontend/
│   └── syukatsu-teacher/
│       └── src/
│           ├── api/      # APIクライアント
│           ├── pages/    # React画面
│           ├── types/    # TypeScript型
│           ├── App.tsx
│           └── main.tsx
├── db/
│   └── schema.sql        # PostgreSQLスキーマ定義
├── docs/
│   ├── common-definitions.md
│   ├── tasks.md
│   └── demo-script.md
└── Items.md
リポジトリには旧Python/FastAPI版のファイル・画面も残っている。新規開発や仕様変更は、原則としてReact/Express版を対象とする。
8. 開発・起動方法（Ubuntu）
PostgreSQL
PostgreSQLサーバーを起動し、プロジェクト用データベースとユーザーを用意する。データベース名・ユーザー名などはプロジェクトの環境変数設定に合わせる。

スキーマを初期適用する場合の例：
psql -U "$DB_USER" -d "$DB_NAME" -f db/schema.sql
バックエンド
cd backend
npm install
npm run dev
バックエンドの環境変数にPostgreSQL接続情報を設定する。環境変数名は実装側のDB接続設定と一致させる。
フロントエンド
別のターミナルで実行する。
cd frontend/syukatsu-teacher
npm install
npm run dev
アクセス先
- フロントエンド：http://localhost:5173
- バックエンドHealth Check：http://localhost:3001/api/health
フロントエンドのAPI接続先は VITE_API_URL=http://localhost:3001/api を設定する。
9. 開発時の共通ルール
- フロントエンドはReact + TypeScriptで実装する。
- バックエンドはExpress + TypeScriptで実装する。
- データベースはPostgreSQLを使用する。
- DBアクセスはバックエンドから行い、フロントエンドからPostgreSQLへ直接接続しない。
- DB接続情報は環境変数で管理する。
- 選考ステータスと指導メモカテゴリは本書の共通定義を使用する。
- 日付はAPI上で YYYY-MM-DD 形式に統一する。
- API呼び出し処理はフロントエンドの src/api/ にまとめる。
- DBスキーマを変更する場合は、db/schema.sql と必要なマイグレーションSQLを更新し、チーム内で共有してから変更する。
- SQLite用の app.db やSQLite専用SQL関数を新規実装で使用しない。
10. 追加実装・移行が必要な項目
現行React/Express版のコードを確認した時点で、以下は未実装または不足している。
- REQ-01：学生側の志望企業登録画面、企業登録API、企業情報・ステータス更新API。
- REQ-02：学生側の選考メモ登録画面、選考メモ登録API（必要に応じて編集・削除API）。
- 学生側アプリケーションの画面・ルーティング。
- 学生側ユーザーが自分の情報だけを扱うための認証・認可方式は、現行の確認範囲では仕様・実装を確認できていないため、別途決定が必要。
- 既存バックエンドにSQLite接続処理が残っている場合、PostgreSQL接続ライブラリ・接続設定への変更が必要。
- SQLite固有のSQL（日時関数、プレースホルダー、採番処理など）をPostgreSQLに対応したSQLへ変更する必要がある。
- db/schema.sql をPostgreSQLの正式なスキーマとして整理し、アプリケーションのSQL・型定義・APIレスポンスと整合させる必要がある。
- 既存SQLiteデータを引き継ぐ場合は、PostgreSQLへのデータ移行手順を別途作成する。
11. 仕様確認が必要なリポジトリ内の差異
- 以前確認した docs/common-definitions.md とExpress版のDB処理にはSQLiteを前提とした記述がある一方、db/schema.sql はPostgreSQL形式であり、テーブル名・カラム名・ステータス値にも差異がある。
- 本仕様では、ユーザー指定によりデータベースをPostgreSQLとする。したがって、SQLite前提のドキュメント・接続コード・SQLは移行対象とする。
- README、docs/common-definitions.md、db/schema.sql、ExpressのDB接続処理の内容を確認し、PostgreSQLのテーブル名・カラム名・ステータス値を一つの定義に統一する。
- 選考ステータスは本書の「検討中」「応募済み」「書類選考」「一次面接」「二次面接」「最終面接」「内定」「お見送り」に統一する。既存スキーマに「辞退」「不合格」など別の値がある場合は、どの値へ対応させるかをチームで決定してから変更する。
- 旧Python版の機能・実装とReact/Express版の機能・実装を混同しないこと。