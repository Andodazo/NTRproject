<<<<<<< HEAD
# NTRproject
News Trend Ratingプロジェクト
=======
# NTR (News Trend Rating)

`git clone → cp .env.example .env → docker compose up` で **フロント / バック / DB** が起動する
変更したら`docker compose restart`で再起動してください
必ずブランチを作ってから変更をすること！（そうしないと安藤がコード精査できなくなります）

## 仕様書
- TypeScript 5.9 / Node.js 24.x
- React 19 / Tailwind CSS 4.1.10
- MySQL 8.4
- バックエンドは **Nitro**（APIサーバ）
- Gemini API Key は **.env に置いてバックエンドのみで使用**（フロントへは渡さない）

> 仕様書の技術スタック例: TypeScript 5.9 / Node.js 24.x / React 19 / MySQL 8.4 など。  

## 起動方法（開発モード）
```bash
cp .env.example .env
docker compose up --build
```

- Frontend: http://localhost:5173
- Backend: http://localhost:3000/api/health
- MySQL: localhost:3306（ユーザ/DBは .env 参照）
- DB GUI (Adminer): http://localhost:8080

## DB（DDL/初期データ）
`db/init/` に SQL を置くと、**初回起動時のみ** MySQL が自動で取り込みます。

- `db/init/01_schema.sql` : テーブル定義（あなたのテーブル定義書のDDLを貼り付け）
- `db/init/02_seed.sql` : 初期データ（業種マスタなど）

> 既に作成済みの ER 図・テーブル定義書から SQL をここに入れるだけで OK。

## ディレクトリ
- `backend/` Nitro API（dev: ホットリロード）
- `frontend/` React (Vite)（dev: ホットリロード）
- `db/` MySQL 初期化 SQL


>>>>>>> b800584 (初期コミット)
