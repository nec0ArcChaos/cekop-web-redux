-- +goose Up
-- A bartender now visits customers at home, in sessions that the café hands out
-- in the order that requests come in, see internal/reservations/schedule.go.
-- Each session takes one reservation, so there are no places per day any more.
ALTER TABLE reservation_settings
    -- 0 is Sunday and 6 is Saturday, in order.
    ADD COLUMN weekdays      integer[] NOT NULL DEFAULT '{5,6}'
        CHECK (weekdays <> '{}' AND weekdays <@ '{0,1,2,3,4,5,6}'),
    ADD COLUMN session_hours integer   NOT NULL DEFAULT 3 CHECK (session_hours BETWEEN 1 AND 12),
    -- A request only gets a session that starts at least this long after it.
    ADD COLUMN notice_hours  integer   NOT NULL DEFAULT 24 CHECK (notice_hours BETWEEN 0 AND 336),
    DROP COLUMN places,
    DROP COLUMN offers_delivery,
    DROP COLUMN delivery_message;

ALTER TABLE reservation_settings RENAME COLUMN visit_message TO confirmed_message;

-- From now on, times are when the sessions start, and days_ahead is how far
-- ahead they are handed out, counted from today.
UPDATE reservation_settings SET times = '{19:00,23:00}';

-- Only the starting texts are replaced. What the café wrote itself stays.
UPDATE reservation_settings
SET confirmed_message = 'Halo {nama}, terima kasih sudah daftar sesi curhat di Cerita Kopi. Reservasimu sudah kami konfirmasi:

Nama: {nama}
Nomor WhatsApp: {nomor}
Alamat: {alamat}
Cerita: {cerita}

Jadwal: {tanggal}, jam {jam} WIB. Bartender kami datang ke alamatmu.'
WHERE confirmed_message = 'Halo {nama}, sesi curhatmu di Cerita Kopi sudah dikonfirmasi: {tanggal}, jam {jam} WIB. Kami siapkan {menu} untukmu. Sampai ketemu!';

UPDATE reservation_settings
SET on_the_way_message = 'Halo {nama}, bartender kami sedang menuju alamatmu. Sampai ketemu sebentar lagi!'
WHERE on_the_way_message = 'Halo {nama}, pesananmu dari Cerita Kopi sedang di jalan. Selamat menikmati!';

UPDATE reservation_settings
SET declined_message = 'Halo {nama}, terima kasih sudah daftar sesi curhat di Cerita Kopi. Maaf, untuk sekarang kami belum bisa menerima reservasimu. Semoga lain kali bisa, ya.'
WHERE declined_message = 'Halo {nama}, terima kasih sudah bercerita ke Cerita Kopi. Maaf, kami belum bisa menerima reservasimu untuk {tanggal}, jam {jam} WIB. Semoga lain kali bisa, ya.';

-- Every reservation is now a visit, and its address is where the bartender
-- goes. The ones from before get the length of a session.
ALTER TABLE reservations
    ADD COLUMN ends_at timestamptz,
    DROP COLUMN delivery;

UPDATE reservations SET ends_at = starts_at + interval '3 hours';

ALTER TABLE reservations
    ALTER COLUMN ends_at SET NOT NULL,
    ADD CONSTRAINT reservations_ends_after_start CHECK (ends_at > starts_at);
