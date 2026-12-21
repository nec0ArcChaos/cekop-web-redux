# Cerita Kopi

The public website, back office and point of sale for Cerita Kopi. The back office and POS share one Go server and one PostgreSQL database.

| Folder            | What it is                                            | Local address                 |
| ----------------- | ----------------------------------------------------- | ----------------------------- |
| `apps/landing`    | Public website, exported as static files (Next.js)    | http://localhost:3000         |
| `apps/backoffice` | Back office (React, Vite)                             | http://localhost:5173/office/ |
| `apps/pos`        | Point of sale, installed on a tablet (React, Vite)    | http://localhost:5174/pos/    |
| `server`          | API, and the only program that connects to PostgreSQL | http://localhost:8080         |
| `packages/api`    | API client for the back office and the POS            |                               |
| `packages/ui`     | Buttons, forms, colors and the login that both use    |                               |
| `packages/excel`  | Excel files that the apps exchange                    |                               |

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

3. Start Docker Desktop and the database, then make the owner's account:

   ```sh
   pnpm db:start
   pnpm owner:create
   ```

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

## Back office and server

| Folder                         | What is in it                                   |
| ------------------------------ | ----------------------------------------------- |
| `apps/backoffice/src/features` | Pages and forms, by feature                     |
| `apps/backoffice/src/app`      | Routes, menu and layout                         |
| `server/internal`              | Rules and API routes, by feature                |
| `server/internal/platform`     | What all features use: settings, database, HTTP |
| `server/db/migrations`         | The database's tables, one file per change      |
| `server/db/queries`            | SQL queries, one file per feature               |

### Accounts

`pnpm owner:create` makes the first account. An owner who can no longer log in can choose a new password with `pnpm owner:password`.

Everyone else is added in the back office, on the page **Karyawan**. It shows a temporary password once, and the employee chooses their own after logging in with it. Someone who leaves is switched off instead of deleted, so their history stays.

What someone may do depends on their role. Owners decide that in **Karyawan** > **Atur peran**, and can add roles there too. Their own role may do everything and cannot be changed. Others who manage employees cannot give someone a role that goes further than their own, or change the account of someone who may do more.

The back office is white, with the menu in the dark blue of the café. **Mode gelap** in the menu makes the whole page dark, on a phone it is on the page **Akun**. Each device remembers its own choice. The colors of both are in `packages/ui/src/global.css`. The change fades with a view transition, see `packages/ui/src/theme.ts`. Browsers that do not have those change right away.

Someone is logged out after 12 hours without using the back office, and after 7 days in any case. A page that is only left open does not count as using it.

### Reservations

A bartender visits the customer for a session of a few hours. Customers do not choose when: each request gets the first free session, in the order that requests arrive. The session starts at least 24 hours later, is on a day that is not closed, and is within the coming 14 days. Customers learn their session when staff confirm the request, which opens WhatsApp with a message that is ready to send.

Requests from the form on the website arrive in the back office, on the page **Reservasi**, through the reservation gateway described below. Until the mini PC is running, the live website sends them as WhatsApp chats instead, and staff write them down on that page. The form there suggests the session that a request would get. Staff may also choose any other free session, including one that starts sooner. Declining or cancelling a reservation frees its session.

Confirming takes a bartender and one or more items from the menu on the page **Produk**. The reservation keeps their names as text, so it still shows what was chosen after the menu changes.

Owners and admins choose the session days and start times, how long a session lasts, those 24 hours and 14 days, the closed days and the WhatsApp messages in **Reservasi** > **Pengaturan**. On a closed day nothing new can be booked or confirmed. Reservations from before stay until staff move or cancel them, and the page lists which dates still have any.

The website describes the sessions with these settings, which it reads from the gateway. When it cannot reach the gateway, it uses the days, start times and session length in `apps/landing/src/config/site.ts`, so keep those the same as the settings.

What customers write about their feelings is sensitive. Their stories, WhatsApp numbers and addresses are erased 30 days after the visit, see `server/internal/reservations/erase.go`. They must not end up in a log or in the change log.

### Reservation gateway

The website sends requests to the server through the gateway, which listens on a port of its own: http://localhost:8081. On the mini PC, only this port is to be reachable from the internet, through a Cloudflare tunnel. Until then, the live website keeps using WhatsApp.

The gateway can do two things: say whether a request can still get a session, and take in a request. It cannot read any reservation. A request waits in **Reservasi** like the ones that staff write down, takes its session right away, and is shown as sent by the customer. A WhatsApp number can have one open reservation at a time.

- Browsers can only use the gateway on the website, at the addresses in `GATEWAY_ORIGINS`. Without that setting, these are the website on this computer, with `pnpm dev:landing` and `pnpm preview:landing`.
- Each visitor can send 5 requests in a row, and after that one every 12 minutes. Behind the tunnel, Cloudflare tells the gateway who the visitor is. The limits start over when the server restarts.
- A check against bots comes with the mini PC.

Its routes are in `server/internal/reservations/website_routes.go`. A test fails when one is added, because everyone on the internet can use it.

With the gateway, the form sends the request, and says so before anyone fills it in when every session is taken. When the form has no address for the gateway, or the gateway does not answer, it opens WhatsApp with the request typed in.

`pnpm dev:landing` uses the gateway of `pnpm dev:server` on this computer. A build uses `gateway` in `apps/landing/src/config/site.ts`, which is empty for now, or `NEXT_PUBLIC_GATEWAY_URL` when that is set. To switch the gateway on for the live website:

1. Set its address on the internet as `gateway` in `site.ts`.
2. Add `connect-src 'self'` and the same address to the policy in `apps/landing/public/_headers`. Browsers block the requests otherwise, and a test fails.
3. Add the website's address to `GATEWAY_ORIGINS` on the mini PC.

### Products

The menu is on the page **Produk**. Every product is in one category and has at least one variant, such as Panas and Dingin, with a price of its own. All employees can see the menu and mark a variant that has run out (**Habis**). It stays marked until someone says that it is back.

Changing the menu needs the permission **Produk**, and changing a price also needs **Harga produk**. Owners and admins have both. Someone who only has the first can still add a product, and its price is filled in later.

A product that the café stops selling is switched off instead of deleted, so its history stays and it can come back. A variant that someone removes stays in the database for the same reason.

Every variant has a code, such as `M-0012`. It comes from the variant's id, so it never changes and is never used twice. The menu file and the POS know a variant by it.

### Excel files

Menus, and later sales and expenses, move between the apps as `.xlsx` files. Each kind of file is described once in `packages/excel`, with its columns and the text of its sheet **Petunjuk**. Exporting, the empty template and importing all use that description, so they always match. To add a kind of file, add a description like `packages/excel/src/menu.ts`.

The files are written and read by our own small code on top of [fflate](https://github.com/101arrowz/fflate), which only zips. Text is always written as text, so a cell that starts with `=` is never a formula. A file is checked completely before anything is saved, and every mistake names its row and column.

On **Produk**, everyone can download the menu for the cashier. Whoever may change products can also import a menu file: the back office shows what would change, and saves it only after **Simpan perubahan**. Products are found by the codes of their variants, or else by name. A row without a code is a new variant. Variants that are not in the file stay as they are, and a price of 0 keeps the price there is. Changing a price still needs **Harga produk**.

### Sales

The page **Penjualan** shows what was sold each day. The orders of the POS arrive there by themselves. The page of a day lists them, with how each was paid.

On a day without the POS, staff fill in how many of each menu item were sold when the café closes. What they type stays in that browser tab until they save it, so leaving the page by accident does not lose it.

When filled in by hand, an item counts for the price it has when it is first filled in for a day. It keeps that price when the day is corrected, and when the product gets another price later. So change prices and remove variants after the day has been filled in, not before.

The permission **Penjualan** opens today and yesterday. Admins, bartenders and cashiers have it from the start. With **Laporan penjualan**, someone also sees the earlier days and the income per month, and can correct or cancel any day. Owners and admins have that. Cancelling needs a reason. What was cancelled no longer counts, but it stays on the page of that day.

When a day has both orders and a count by hand, only the orders count, and the count cannot be changed any more. The database does this in the views `sold_items` and `day_totals`, which the reports use as well. Their latest version is in `server/db/migrations/00014_order_cancellations.sql`.

### Sales reports

The page **Laporan** is for whoever has **Laporan penjualan**. It shows the income with one bar per day, per week or per month, and the menu items from most to least sold, including the ones nobody bought. Each number is compared with the period before, over as many days, so half a month is compared with the first half of the month before.

**Pembayaran di kasir** shows how much came in as cash and with QRIS, and how much discount was given. Only the POS knows this, so days that were filled in by hand are not in it. The income is after discounts. The list of menu items is before them, because a discount is on a whole order.

Days without orders that nobody filled in are marked in the graph and listed above it, because they make the numbers smaller than they were. Closed days are not counted as missing.

**Unduh untuk Excel** downloads the menu list as a CSV file. Text that a spreadsheet would read as a formula is saved as plain text.

### POS

The POS is a website that can be installed as an app, for a tablet in the café. Employees log in with the account they have for the back office, and the same time limits apply. The POS and the server have to be on the same address, because the browser only sends the login there.

After the first visit the pages stay on the tablet, so the app also opens without internet. When there is a new version, it shows **Perbarui**, and nothing changes until someone taps it. `pnpm dev:pos` leaves this out. To try it, run `pnpm --filter pos build` and then `pnpm --filter pos preview`.

The POS also sells without internet. Every paid order is first saved on the tablet and then sent, and the POS keeps trying until the server has it. The top of the screen shows how many did not get through. Tapping that lists them, with the reason if the server refused one. A refused order stays on the tablet until it is sent again with **Kirim sekarang**.

- The order on the screen, the menu, the orders and cash counts of today, and the login are kept as well, so the app opens where it was. Logging in and out, and marking what is sold out, do need internet.
- Cancelling an order and counting the cash work the same way: it is saved on the tablet first, and then sent.
- If the login has ended by the time there is internet again, the orders are sent after the next login. They still count for whoever made them.
- The tablet numbers the orders itself, so two tablets that are offline both use the same numbers.
- Orders that were not sent yet are only on the tablet. Removing the app or clearing its data loses them.

How this works is in `apps/pos/src/features/outbox`.

Once the POS is on the internet over HTTPS, its address can be turned into an Android app (APK). Keep the signing key of the APK in a safe place outside this repository, because an update needs the same key. The pages themselves update without a new APK.

### Orders

Taking orders needs the permission **Kasir (POS)**, which admins, bartenders and cashiers have from the start. Customers pay when they order, in cash or with the QRIS sticker. The POS cannot see whether a QRIS payment arrived, so staff check that themselves before they tap **Uang sudah masuk**. The receipt is only shown on the screen.

A discount is an amount or a percentage off the whole order, and needs the permission **Diskon**. Only owners and admins have it from the start. A percentage is rounded up to a whole Rp 100. Each discount is recorded in the change log.

The POS works out the total and the server checks it, so both do the same sum: `apps/pos/src/features/order/order.ts` and `server/internal/orders/add.go`. The server refuses an order when they differ.

- The POS makes the id of an order, so an order that is sent twice counts once.
- Each item keeps the price that the customer paid. When the menu had another price by then, the order is still accepted, and `order_items` has both.
- Order numbers start at 1 every day. A day ends at 04.00, because sessions can last until after midnight.
- The names of customers are erased after 30 days, see `server/internal/orders/orders.go`.

The orders show up in **Penjualan** and **Laporan** within a minute.

**Riwayat** in the POS lists the orders of today with their receipts. Whoever takes orders can cancel one there, with a reason. The order of an earlier day can only be cancelled in the back office, on the page of that day in **Penjualan**, by someone with **Laporan penjualan**. A cancelled order stays on record and keeps its number, but no longer counts. If a day has no other orders, its count by hand counts again and can be changed.

With **Tandai habis**, the POS marks what has run out. It is the same mark as in **Produk**, so it shows on every device.

### Cash count

On the page **Kas** of the POS, staff count the money in the drawer before the first sale of the day and again when the café closes. Once they have saved the second count, the POS shows what should be in the drawer and the difference. That is the first count plus the cash orders until that moment, without the cancelled ones.

- It does not show what should be in the drawer before the count, so that staff really count.
- Money that was taken out, such as for ice, shows up as a difference. The note is for explaining that.
- A count can be done again on the same day. The latest one counts, and the ones before it stay on record.
- When more cash comes in after the last count, the POS asks for another one.

The page of a day in **Penjualan** shows the same numbers, who counted, and the counts that were replaced. Counting needs the permission **Kasir (POS)**. The server only keeps the counts, and both apps compare them with the orders in `packages/ui/src/cash.ts`, because the POS also has to do that without internet.

### Changing the API or the database

Run `pnpm generate` after changing an API route, a query or a migration, and commit what it writes. It updates `server/internal/dbgen` and `packages/api`, so the type check shows every place that has to change too.

The server applies new migrations when it starts. To change a table, add a migration. Do not edit one that has been applied, because databases that already have it will not apply it again.

Every API route says who may use it in its `Metadata`:

| Rule               | Who may use the route                                |
| ------------------ | ---------------------------------------------------- |
| `auth.Public()`    | Everyone, also without logging in                    |
| `auth.SignedIn()`  | Every employee                                       |
| `auth.Require(…)`  | Employees whose role has (one of) the permissions    |
| `auth.OwnerOnly()` | Owners, for what must not be given to any other role |

The server refuses a route without a rule. A test points it out, and also finds routes that need no permission by mistake.

To add a permission:

1. Add it to `server/internal/auth/permissions.go` and run `pnpm generate`. Owners have it from then on.
2. Describe it in `apps/backoffice/src/features/roles/permissions.ts`, so that owners can give it to a role. The type check fails until you do.
3. If some roles should have it from the start, add a migration such as this one:

   ```sql
   UPDATE roles SET permissions = array_append(permissions, 'reservations')
   WHERE code IN ('admin', 'bartender');
   ```

Changes that someone may ask about later, such as who gave an employee another role, are recorded with `changelog.Add` in the same transaction as the change itself.

## Website

The café's details, WhatsApp number, the address of the reservation gateway and the sessions to describe when it cannot be reached are in `apps/landing/src/config/site.ts`. Each section of the page has its own file in `apps/landing/src/sections`.

The picture shown when the link is shared is `src/app/opengraph-image.png` (1200 × 630). It is a still of the top of the page, so replace it when the headline or illustration changes.

### Headline

The headline is a drawing, `sections/headline.svg`, because the license of its font, TAN Nimbus, does not allow the font file in a public repository. To change the words, draw them again in that font as outlines, and change the `alt` text in `sections/hero.tsx` with them.

### Logo

The logo is drawn as vectors, so it stays sharp at any size. Its blue, `#3673c4`, is also the main color of the website, see `app/globals.css`. These files in `apps/landing/src` hold it:

- `components/logo.svg`: header
- `app/icon.svg`: browser tab
- `app/apple-icon.png` (180 × 180): phone home screen

The back office and the POS use `packages/ui/src/logo.svg`. The browser tab of the back office has `apps/backoffice/public/favicon.svg`.

### Publishing

The website is hosted on Cloudflare Workers as static files. Once this repository is connected, every push to `main` that changes the website is checked, built and published. If a check fails, nothing is published and the commit is marked as failed on GitHub.

To connect it:

1. In the Cloudflare dashboard, open [Workers & Pages](https://dash.cloudflare.com/?to=/:account/workers-and-pages) and choose **Create application** > **GitHub**. Give Cloudflare access to this repository only, then select it.
2. Enter these settings and choose **Save and Deploy**:

   | Setting        | Value                                |
   | -------------- | ------------------------------------ |
   | Project name   | `cerita-kopi`                        |
   | Root directory | `apps/landing`                       |
   | Build command  | `pnpm run ci`                        |
   | Deploy command | `pnpm exec wrangler deploy`          |
   | Build variable | `SKIP_DEPENDENCY_INSTALL` set to `1` |

3. In **Settings** > **Build** > **Build watch paths**, include `apps/landing/*` and `pnpm-lock.yaml`, so that changes to the other apps do not publish the website again.

The project name must match `name` in `apps/landing/wrangler.jsonc`. Cloudflare's own install step is skipped because `pnpm run ci` installs the versions in the lockfile.

To publish from this computer instead, run `pnpm deploy:landing`. `pnpm preview:landing` serves the finished build at http://localhost:8787 without publishing it.

Cloudflare recommends a custom domain over its free `workers.dev` address for production. Before sharing the website with customers, add the café's domain in **Settings** > **Domains & Routes** and set it as `url` in `site.ts`.

## Checks

```sh
pnpm lint
pnpm typecheck
pnpm test
pnpm test:server
pnpm build
pnpm format:check
```

`pnpm test:server` needs the database to be running. Each test makes a temporary database of its own and removes it afterwards. To skip those tests, run `go test -short ./...` in the `server` folder.
