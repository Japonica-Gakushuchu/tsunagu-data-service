# Tsunagu Data Service

Private persistence service for Tsunagu family records and post-call transcript analyses.

The Mimamori app and voice gateway use authenticated internal HTTP APIs. This repository owns the Supabase secret and database gateway; it does not contain telephony or OpenAI credentials.

## API

- `GET /api/internal/analysis-history`
- `POST /api/internal/call-analyses`
- `GET|POST|PATCH /rest/v1/:allowed-resource` (private Supabase gateway)

`POST /api/internal/call-analyses` は旧クライアントとの互換性のため
`transcript` フィールドを受理しますが、本文は保存せず、構造化解析から生成した
短い要約だけを永続化します。
- `GET /health`

For `tsunagu-mimamori`, set `SUPABASE_URL` to this service URL and set
`SUPABASE_SECRET_KEY` to the same value as this service's `INTERNAL_API_KEY`.
Browser authentication continues to use the public Supabase URL and publishable key directly.

Supabase schema history lives in `supabase/migrations`. Apply those migrations to the
Supabase project before switching application traffic to this service.

Copy `.env.example` to `.env`, install dependencies, and run `npm run dev`.
