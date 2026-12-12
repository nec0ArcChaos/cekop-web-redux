# Cerita Kopi

The public website, back office and point of sale for Cerita Kopi. The back office and POS share one Go server and one PostgreSQL database.

| Folder            | What it is                                            | Local address                 |
| ----------------- | ----------------------------------------------------- | ----------------------------- |
| `apps/landing`    | Public website, exported as static files (Next.js)    | http://localhost:3000         |
| `apps/backoffice` | Back office (React, Vite)                             | http://localhost:5173/office/ |
| `apps/pos`        | Point of sale, installed on a tablet (React, Vite)    | http://localhost:5174/pos/    |
| `server`          | API, and the only program that connects to PostgreSQL | http://localhost:8080         |

## Requirements

- Node.js 24 and pnpm 12
- Go 1.27
- Docker Desktop, for PostgreSQL

## First-time setup

1. Install the JavaScript packages:

   ```sh
   pnpm install
   ```

2. Copy `.env.example` to `.env` and set `PGPASSWORD`.

## Running

Start Docker Desktop, then the database:

```sh
pnpm db:start
```

Run each part you need in its own terminal:

```sh
pnpm dev:server
pnpm dev:landing
pnpm dev:backoffice
pnpm dev:pos
```

http://localhost:8080/healthz shows whether the server can reach the database. Stop the database with `pnpm db:stop`. Its data is kept.

`PGPASSWORD` is applied only when the database is first created. Changing it in `.env` later does not change the password of an existing database.

## Checks

```sh
pnpm lint
pnpm typecheck
pnpm build
pnpm format:check
```

For the server, from the `server` folder:

```sh
go vet ./...
go test ./...
```
