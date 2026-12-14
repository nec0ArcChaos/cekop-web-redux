-- +goose Up
-- What the café can change about its reservations. There is only one row.
CREATE TABLE reservation_settings (
    id                 integer PRIMARY KEY DEFAULT 1 CHECK (id = 1),
    -- When customers can come, such as '13:00', in WIB and in order.
    times              text[]  NOT NULL CHECK (times <> '{}'),
    places             integer NOT NULL CHECK (places > 0),
    -- What customers get to read, see internal/reservations/messages.go. Nothing
    -- is sent for one that is empty.
    visit_message      text    NOT NULL,
    delivery_message   text    NOT NULL,
    on_the_way_message text    NOT NULL,
    declined_message   text    NOT NULL
);

INSERT INTO reservation_settings (times, places, visit_message, delivery_message, on_the_way_message, declined_message)
VALUES (
    '{10:00,13:00,16:00,19:00}',
    5,
    'Halo {nama}, sesi curhatmu di Cerita Kopi sudah dikonfirmasi: {tanggal}, jam {jam} WIB. Kami siapkan {menu} untukmu. Sampai ketemu!',
    'Halo {nama}, pesananmu di Cerita Kopi sudah dikonfirmasi: {tanggal}, jam {jam} WIB. Kami siapkan {menu} dan antar ke alamatmu. Totalnya {total}. Terima kasih sudah bercerita!',
    'Halo {nama}, pesananmu dari Cerita Kopi sedang di jalan. Selamat menikmati!',
    'Halo {nama}, terima kasih sudah bercerita ke Cerita Kopi. Maaf, kami belum bisa menerima reservasimu untuk {tanggal}, jam {jam} WIB. Semoga lain kali bisa, ya.'
);

-- When the café is closed, such as for a holiday.
CREATE TABLE closings (
    id        bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    first_day date   NOT NULL,
    last_day  date   NOT NULL,
    reason    text   NOT NULL, -- empty if nobody wrote it down
    CHECK (last_day >= first_day)
);

UPDATE roles SET permissions = array_append(permissions, 'reservation_settings')
WHERE code = 'admin';
