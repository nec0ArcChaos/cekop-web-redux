# Cerita Kopi

The public website, back office and point of sale for Cerita Kopi. The back office uses a Go server and a PostgreSQL database. The POS stands alone on a tablet, and the two exchange Excel files.

| Folder            | What it is                                            | Local address                 |
| ----------------- | ----------------------------------------------------- | ----------------------------- |
| `apps/landing`    | Public website, exported as static files (Next.js)    | http://localhost:3000         |
| `apps/backoffice` | Back office (React, Vite)                             | http://localhost:5173/office/ |
| `apps/pos`        | Point of sale, an Android app (React, Capacitor)      | http://localhost:5174/        |
| `server`          | API, and the only program that connects to PostgreSQL | http://localhost:8080         |
| `packages/api`    | API client for the back office                        |                               |
| `packages/ui`     | Buttons, forms and colors that both apps use          |                               |
| `packages/excel`  | Excel files that the apps exchange                    |                               |

## Requirements

- Node.js 24 and pnpm 12
- Go 1.27
- Docker Desktop, for PostgreSQL
- For the POS app only: a JDK and the Android SDK, see [Building the app](#building-the-app)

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

Confirming takes a bartender and one or more items from the menu on the page **Produk**. The reservation keeps their names and prices as they were then, so it still shows what was chosen after the menu changes. Bartenders do not log in to the back office: their names are a list of their own in **Reservasi** > **Pengaturan**. Someone who leaves is switched off there, and keeps their name on the reservations they had.

The price of a reservation is what the chosen items cost together, plus the reservation fee once. The fee is in the settings, and a new fee counts for reservations that are confirmed after it. The form shows the price while staff choose, and the WhatsApp messages can say it with `{harga}`. Only owners can give a customer another price, on the page of the reservation. That price stays as long as the menu costs the same; another menu makes it automatic again.

When the bartender has the money, or a transfer has come in, staff press **Sudah dibayar** and choose **Tunai** or **Transfer**. After that the menu and the price stay as they are. Only owners can take a payment back, for instance when it was written down by mistake. Price changes and payments are in the change log.

Owners and admins choose the session days and start times, how long a session lasts, those 24 hours and 14 days, the closed days, the bartenders and the WhatsApp messages in **Reservasi** > **Pengaturan**. Only owners change the reservation fee. On a closed day nothing new can be booked or confirmed. Reservations from before stay until staff move or cancel them, and the page lists which dates still have any.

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

Menus, sales and expenses move between the apps as `.xlsx` files. Each kind of file is described once in `packages/excel`, with its columns and the text of its sheet **Petunjuk**. Exporting, the empty template and importing all use that description, so they always match. To add a kind of file, add a description like `packages/excel/src/menu.ts`. A file with more than one sheet of data, like the sales file, is written with `writeBook`.

The files are written and read by our own small code on top of [fflate](https://github.com/101arrowz/fflate), which only zips. Text is always written as text, so a cell that starts with `=` is never a formula. A file is checked completely before anything is saved, and every mistake names its row and column.

On **Produk**, everyone can download the menu for the cashier. Whoever may change products can also import a menu file: the back office shows what would change, and saves it only after **Simpan perubahan**. Products are found by the codes of their variants, or else by name. A row without a code is a new variant. Variants that are not in the file stay as they are, and a price of 0 keeps the price there is. Changing a price still needs **Harga produk**.

### Sales

The page **Penjualan** shows what was sold each day. The sales come from the POS: staff export a day there and import the file on **Impor penjualan** (`apps/backoffice/src/features/sales`). The back office reads the files in the browser and shows what each one would do before anything is saved. Several files can be chosen at once, and a file with a mistake does not stop the others. Importing a day again replaces what is there. The file before stays on the page of that day, as cancelled, and importing the same file twice changes nothing.

Only files signed with a registered cashier key count as coming from the POS (`server/internal/sales/signature.go`):

- An owner registers each POS tablet once on **Penjualan** > **Kunci kasir**, with the key file from **Data** in the POS. Compare the code on both screens before registering it. Only owners can do this, because whoever registers a key can make files that look like they come from the POS.
- The server makes the same text as `signedText` in `packages/excel/src/sales.ts` and checks the signature against the registered key. A file with a changed number, or from a tablet that nobody registered, is refused. Change both functions together, and add a new first line such as `cerita-kopi penjualan 2` when the text changes.
- When a tablet is lost or replaced, remove its key. What was imported with it stays.
- An item whose code the menu does not have keeps the name in the file, and the reports list it without a category.

A file without **Kode kunci** and **Tanda tangan** was filled in by hand, for sales recorded without the POS. Only someone with the permission **Keuangan** can import it, from the empty template on the same page. No role has that permission from the start, so at first only owners can. Every code in it has to be on the menu, and it is marked **Diisi manual** everywhere. Sales that were filled in on the old form before the import existed are marked the same way.

The permission **Penjualan** opens today and yesterday, and imports files of those days. Admins have it from the start. With **Laporan penjualan**, someone also sees and imports the earlier days, sees the income per month, and can cancel any day. Owners and admins have that. Cancelling needs a reason. What was cancelled no longer counts, but it stays on the page of that day.

The reports add up the days in the views `sold_items` and `day_totals`. Their latest version is in `server/db/migrations/00018_sales_from_the_pos.sql`.

### Sales reports

The page **Laporan** is for whoever has **Laporan penjualan**. It shows the income with one bar per day, per week or per month, and the menu items from most to least sold, including the ones nobody bought. Each number is compared with the period before, over as many days, so half a month is compared with the first half of the month before.

**Pembayaran di kasir** shows how much came in as cash and with QRIS, and how much discount was given. Files that were filled in by hand only count when they say so. The income is after discounts. The list of menu items is before them, because a discount is on a whole order.

Days that nobody imported are marked in the graph and listed above it, because they make the numbers smaller than they were. Closed days are not counted as missing.

**Unduh untuk Excel** downloads the menu list as a CSV file. Text that a spreadsheet would read as a formula is saved as plain text.

### Expenses

The page **Pengeluaran** (`apps/backoffice/src/features/expenses`, `server/internal/expenses`) keeps what the café and the reservations spend, such as ingredients, water, electricity and salaries. Each expense has a date, the part of the business that pays it (**Kafe** or **Reservasi**), a category, a description that can be empty, and an amount. There are no recipes or stock: ingredients are an expense like any other. The date can be today at the latest.

- **Catat pengeluaran** adds them one by one. The form keeps the date, the part and the category for the next one.
- **Impor** adds many at once from an Excel file, from the empty template or from **Unduh bulan ini**. The back office shows what the file would add before anything is saved. A row that is exactly the same as an expense that is already there is skipped, so a file can be imported again after rows were added to it. A category that does not exist yet is added.
- **Kategori** starts with Bahan baku, Air, Listrik, Gaji, Sewa and Lainnya. Categories can be added and renamed, and deleted as long as no expense has them.
- An expense is never changed or deleted. A wrong one is cancelled with a reason, and a new one is added. What was cancelled no longer counts, but it stays on the page of its month.

Only owners and whoever has the permission **Keuangan** open the page. Every change is in the change log.

### Finance

The page **Keuangan** (`apps/backoffice/src/features/finance`, `server/internal/finance`) shows what the café and the reservations earned and spent, and the profit of each and of both together. It shows one day, one month with a bar per day, or one year with a bar per month.

- The café earns what was sold on a day, after discounts, from the imported sales. Days that nobody imported are listed, as on **Laporan**, because their income is missing.
- The reservations earn their price on the day they were paid, not the day they took place. A payment that was cancelled does not count.
- Expenses count on their date, for the part they were for. Cancelled ones do not count. **Pengeluaran per kategori** adds them up per category.

The graph shows the profit of each day or month, with a loss below the line in another color. It is the same graph as on **Laporan** (`apps/backoffice/src/components/bar-chart.tsx`), and its numbers are also in a table under it. The page is for owners and whoever has the permission **Keuangan**.

### POS

The POS is an Android app for one tablet in the café, made with [Capacitor](https://capacitorjs.com). It does not use the server or the internet: its accounts, menu, orders and cash counts are only on the tablet, in a SQLite database inside the app (`apps/pos/src/features/storage`). Set the tablet to take the time from the network, because the POS dates orders with its clock.

- Installing a new version over the old one keeps the data. Uninstalling the app, or clearing its storage in the Android settings, removes it, so the POS reminds staff to make a backup.
- Android does not back the app up to Google Drive or copy it to a new phone (`apps/pos/android/app/src/main/AndroidManifest.xml`). Moving to another tablet goes through a backup file of the POS.
- The app has no permission to use the internet. It may only see whether WhatsApp or WhatsApp Business is installed, for sending receipts (`<queries>` in `AndroidManifest.xml`).
- Files such as backups leave the app in two ways (`apps/pos/src/features/files`). **Bagikan** opens the share menu of Android, for WhatsApp, Drive or Quick Share. **Simpan di tablet** opens the save window of Android, for a folder such as Download. Neither needs a storage permission. The file waits in the cache of the app until the next one, and only that folder is open to the app it goes to (`android/app/src/main/res/xml/file_paths.xml`).
- `pnpm dev:pos` shows the same pages in a browser, for working on them. There the database is [sql.js](https://sql.js.org), kept in the browser (`storage/browser-database.ts`), and both buttons for a file download it. Sending a receipt there downloads it too, and opens the chat on wa.me.
- **Data** shows the version, which is `version` in `apps/pos/package.json`.

#### Building the app

Once per computer:

1. Install a JDK, version 21 or later, and set `JAVA_HOME` to it.
2. Install the Android SDK, with [Android Studio](https://developer.android.com/studio) or only its [command-line tools](https://developer.android.com/studio#command-line-tools-only). For the latter, unzip them as `cmdline-tools/latest` in the SDK folder, `%LOCALAPPDATA%\Android\Sdk` on Windows, and add the rest:

   ```sh
   android --no-metrics sdk install platform-tools platforms/android-37.0 build-tools/37.0.0
   ```

   The scripts look for the SDK where Android Studio puts it. For another place, set `ANDROID_HOME`.

3. Make the key that signs the app. Do this on one computer only, and copy the result to another one that builds the app.

   ```sh
   pnpm --filter pos apk:key
   ```

   It writes `kasir-release.jks` and `kasir-release.properties`, with a random password, to the folder `.cerita-kopi` in your home folder, outside this repository. **Keep a copy of that folder in a safe place.** Android only installs a new version over the old one when the same key signed it. Without the key, the app has to be removed first, and its data with it.

To build the app:

```sh
pnpm apk:pos
```

This builds the pages, copies them into the Android project in `apps/pos/android` (`cap sync`), and writes `apps/pos/release/kasir-cerita-kopi-<version>.apk`. Raise `version` in `apps/pos/package.json` for each new version, because Android does not install an older version over a newer one.

To install it, copy the APK to the tablet, for example with a USB cable or Google Drive, and open it there. The first time, Android asks to allow installing apps from that file manager or browser, and Google Play Protect may offer to scan the app. The icon on the home screen is called **Kasir**.

To try a change on a phone, turn on **USB debugging** in its developer options, connect it, and run:

```sh
pnpm --filter pos android
```

That installs **Kasir (dev)**, which sits next to the real app with data of its own. Chrome on the computer shows its pages and console at `chrome://inspect`.

#### Accounts

The first time the POS opens, it asks for an admin account and shows a recovery code once. The accounts of the POS have nothing to do with those of the back office (`apps/pos/src/features/accounts`).

- **Admin** imports the menu, manages all accounts on **Akun**, and restores backups. **Barista** takes orders, and gives discounts when an admin allows it.
- Passwords and the recovery code are kept as PBKDF2 hashes (SHA-256, 600,000 iterations). Five wrong passwords in a row pause the login for 30 seconds.
- An admin who forgot their password logs in again with the recovery code, which then gets replaced. An admin can also make a new code. A barista who forgot gets a new password from an admin.
- An admin cannot change their own role or switch off their own account, so there is always an admin.
- Everyone has their own account on **Akun**, with **Ganti password**, dark mode and **Keluar akun**. Logging out asks first, and says which username and password it takes to log in again. Installing a new version logs nobody out.
- Someone who gets at the files of the app, for example on a rooted tablet, can still read and change the data. The login keeps colleagues apart. It does not protect against that.

#### Menu

The back office decides the menu and the prices. An admin downloads the menu file there (**Produk**, **Unduh menu**) and imports it on **Menu** in the POS, which shows what changes first. Only what is sold comes to the till, and every row needs its code, because the back office counts sales by it. A row that someone added by hand has no code yet, so it has to be imported in the back office first. What was marked as run out stays so, as long as the new menu still has it.

#### Orders

Customers pay when they order or, with an open bill, later. They pay in cash or with the QRIS sticker. The POS cannot see whether a QRIS payment arrived, so staff check that themselves before they tap **Uang sudah masuk**. The café prints no receipts: staff send them to the customer's WhatsApp instead.

- Every order needs the customer's name before it can be paid or kept open. The phone number is up to the customer. Both fields appear with the first item. The number is for sending the receipt. It stays with the order on this tablet and in its backups, and is neither on the receipt nor in the sales file.
- Staff tap the number of an item to type how many, up to 999. Of something that has run out, there can only be fewer.
- A discount is an amount or a percentage off the whole order. A percentage is rounded up to a whole Rp 100.
- Each item keeps its code, name and the price that the customer paid.
- Order numbers start at 1 every day, and open bills take one too. A day ends at 04.00, because sessions can last until after midnight (`apps/pos/src/lib/day.ts`).
- A paid order is saved, and leaves the screen, in one step, so it cannot be paid twice if the app closes halfway.

**Open bill** keeps an order that the customer pays later (`apps/pos/src/features/bills`).

- Staff open a bill on **Pesanan** to add or take off items, and every change is saved right away.
- The items keep the price they had when the customer ordered, also after a new menu. A discount stays when someone else, who may not give any, takes the payment.
- The sale counts for the day that the bill is paid, not the day it was opened. When that is a later day, the order gets the next number of that day. Until then the bill is in no report, and the page of today under **Harian** says how much is still open.
- Cancelling a bill takes a reason. The daily receipt lists it, but it was never a sale, so it is not in the sales file.

**Pesanan** lists the open bills and the orders of today, the latest first, and finds them by the customer's name (`apps/pos/src/features/checker`). Next to the name:

- **Open bill** (green): not paid yet. Paid orders have no such mark.
- **Belum jadi** (yellow) or **Selesai** (blue): whether the order is ready.

On an open bill, staff tick off each item that is ready. When the customer adds something later, only that is still to be made. Paying closes the bill, and does not change what is ready. A paid order has one button for everything on it, **Tandai selesai** or **Tandai belum jadi**. The number in the menu bar says how many orders still have something to be made. Orders from before the POS had this count as ready.

The page of a paid order has its receipt. Anyone can cancel the order there, with a reason, until the day ends. A cancelled order stays on record and keeps its number, but no longer counts. **Tandai habis** marks what has run out until someone takes the mark off.

**Kirim struk**, after paying and on a paid order in **Pesanan**, sends the receipt as a PDF (`apps/pos/src/features/receipt/send-receipt.tsx`):

- Staff type the customer's number as 0812…, +62… or 62…, by the same rules as reservations. WhatsApp opens that chat with the file and a short message, and nothing is sent until they press send there. The number of the order is filled in already. The POS does not keep another number that is typed here.
- With both WhatsApp and WhatsApp Business on the tablet, there is a button for each. Without either, the receipt can still be shared or saved.
- WhatsApp finds the chat through `jid`, an extra that it does not document (`ExportFilePlugin.java`). If that stops working, WhatsApp still opens with the file and asks whom to send it to.
- A cancelled order has no **Kirim struk**.

#### Cash count

On the page **Kas**, staff count the money in the drawer before the first sale of the day and again when the café closes. Once they have saved the second count, the POS shows what should be in the drawer and the difference. That is the first count plus the cash orders until that moment, without the cancelled ones.

- It does not show what should be in the drawer before the count, so that staff really count.
- Money that was taken out, such as for ice, shows up as a difference. The note is for explaining that.
- A count can be done again on the same day. The latest one counts, and the ones before it stay on record.
- When more cash comes in after the last count, the POS asks for another one.

#### Daily receipt and sales file

**Harian** lists the days with sales. The receipt of a day has everything of it: what was sold at which price, the discounts, cash and QRIS, the cancelled orders with their reasons, and the cash counts (`apps/pos/src/features/report`).

**Simpan struk** gives out that receipt as a PDF or a PNG picture, to share or to save. The screen and the file show the same lines (`day-sheet.ts`), and the tablet draws the file itself, as wide as a receipt roll of 80 mm (`apps/pos/src/features/receipt`). The PDF holds the same picture (`apps/pos/src/lib/pdf.ts`). The file stays white in dark mode, and says when it was made, because a day that is not over yet can still change.

**Ekspor penjualan** gives out the sales of that day as an Excel file for the back office, with the sheets **Ringkasan** and **Terjual** (`packages/excel/src/sales.ts`). Exporting today before it ends is allowed, and the file of the full day can be exported again later.

The POS signs every file, so the back office can tell when someone changed a number:

- When the POS first needs it, it makes a cashier key: ECDSA P-256 with SHA-256, in WebCrypto. The private half stays in the database on this tablet, and only signing reads it. It is not in a backup, and Android does not back up the app either.
- **Data** > **Kunci kasir** shows its code, such as `1A2B-3C4D-5E6F-7A8B`, and gives out the public half as `kunci-kasir-….json`, to register once in the back office (see [Sales](#sales)). Another tablet has another key.
- What gets signed is a short text that `signedText` makes from the numbers and the codes of the menu, not the file itself. Opening and saving the file in Excel keeps it valid, while a changed number does not. Names are not signed, because the back office finds menus by code.
- The signature is in the column **Tanda tangan**, in base64: the 32 bytes of r and then of s.

#### Backup

All data is on the tablet only, so **Data** > **Cadangan** gives it out as one JSON file: accounts with their password hashes, the recovery code's hash, the menu, the open bills, the orders and the cash counts. Everyone can make a backup. It counts once the file was shared or saved, not when the share menu or the save window is closed without it. When the last one is more than 3 days old, every page says so.

Restoring replaces everything with the file and logs everyone out. It is on the first screen of a new tablet, and for admins on **Data**. Before anything changes, the POS checks the whole file (`apps/pos/src/lib/check.ts`), shows what is in it, and says how many orders on this tablet are not in it and would be lost.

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
   WHERE code = 'admin';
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

The back office and the POS use `packages/ui/src/logo.svg`. The browser tab of the back office has `apps/backoffice/public/favicon.svg`. The icon of the POS app has the people of the same drawing, on white, in `apps/pos/android/app/src/main/res/drawable/ic_launcher_foreground.xml`. Its splash screen is the dark blue `#14275a`.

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
