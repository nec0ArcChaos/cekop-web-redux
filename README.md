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

## Website

The café's details, WhatsApp number, reservation times and booking window are in `apps/landing/src/config/site.ts`. Each section of the page has its own file in `apps/landing/src/sections`.

The picture shown when the link is shared is `src/app/opengraph-image.png` (1200 × 630). It is a still of the top of the page, so replace it when the headline or illustration changes.

### Before going live

1. In `site.ts`, replace the example `whatsapp` and `url`. The build prints a reminder until both are real.
2. Replace the temporary logo in `apps/landing/src`:
   - `components/cup-icon.tsx`: header and footer
   - `app/icon.svg`: browser tab
   - `app/apple-icon.png` (180 × 180): phone home screen

### Deploying

The website is hosted on Cloudflare Workers as static files. To publish it from this computer:

```sh
pnpm deploy:landing
```

The first time, this opens the browser to sign in to Cloudflare. A new account is also asked for a `workers.dev` name, which becomes part of the public address.

`pnpm preview:landing` serves the same build at http://localhost:8787 without publishing it.

To publish on every push to `main` instead, open the `cerita-kopi` Worker in the Cloudflare dashboard, go to **Settings** > **Builds** > **Connect**, choose this repository and use these settings:

| Setting           | Value                                          |
| ----------------- | ---------------------------------------------- |
| Root directory    | `apps/landing`                                 |
| Build command     | `pnpm install --frozen-lockfile && pnpm build` |
| Deploy command    | `npx wrangler deploy`                          |
| Build variable    | `SKIP_DEPENDENCY_INSTALL` set to `1`           |
| Build watch paths | `apps/landing/*` and `pnpm-lock.yaml`          |

Cloudflare recommends its free `workers.dev` address for testing only. Add the café's own domain under **Settings** > **Domains & Routes** before sharing the website with customers.

## Checks

```sh
pnpm lint
pnpm typecheck
pnpm test
pnpm build
pnpm format:check
```

For the server, from the `server` folder:

```sh
go vet ./...
go test ./...
```
