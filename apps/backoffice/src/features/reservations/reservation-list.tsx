import type { Reservation } from "@cerita-kopi/api";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { LinkList, LinkRow } from "@cerita-kopi/ui/link-list.tsx";
import { Loaded } from "@cerita-kopi/ui/loaded.tsx";
import { formatRupiah } from "@cerita-kopi/ui/money.ts";
import { formatShortDate } from "../../lib/dates.ts";
import { dateQuery } from "./reservations.ts";
import { formatSession } from "./sessions.ts";
import { statusLabels } from "./status.ts";
import styles from "./reservation-list.module.css";

/** Requests that need an answer, whatever date they are for. */
export function WaitingList({ reservations }: { reservations: Reservation[] }) {
  return (
    <LinkList>
      {reservations.map((reservation) => (
        <LinkRow
          key={reservation.id}
          to={`/reservasi/${reservation.id}`}
          title={reservation.name}
          value={`${formatShortDate(reservation.date)}, ${formatSession(reservation.time, reservation.end)}`}
        >
          <Notes reservation={reservation} />
        </LinkRow>
      ))}
    </LinkList>
  );
}

export function DateList({ date }: { date: string }) {
  const reservations = useQuery({
    ...dateQuery(date),
    // An empty page in between would make the screen jump.
    placeholderData: keepPreviousData,
  });

  return (
    <div className={styles.date} aria-busy={reservations.isPlaceholderData}>
      <Loaded query={reservations}>
        {(all) =>
          all.length === 0 ? (
            <p>Belum ada reservasi.</p>
          ) : (
            <LinkList>
              {all.map((reservation) => (
                <LinkRow
                  key={reservation.id}
                  to={`/reservasi/${reservation.id}`}
                  title={`${formatSession(reservation.time, reservation.end)} ${reservation.name}`}
                  value={<StatusLabel reservation={reservation} />}
                >
                  <Notes reservation={reservation} />
                </LinkRow>
              ))}
            </LinkList>
          )
        }
      </Loaded>
    </div>
  );
}

function StatusLabel({ reservation }: { reservation: Reservation }) {
  const { status, editable } = reservation;
  const look =
    status === "waiting" ? styles.waiting : !editable && styles.closed;
  return <span className={look || undefined}>{statusLabels[status]}</span>;
}

/**
 * Shows where to go, the story until there is a menu for it, and whether the
 * customer still has to pay.
 */
function Notes({ reservation }: { reservation: Reservation }) {
  const { status, address, story, menu, bartender } = reservation;
  const { price, payable, payment } = reservation;
  const prepared = status !== "waiting" && menu;

  return (
    <>
      {address && <p className={styles.address}>{address}</p>}
      {prepared && (
        <p>
          {menu}, bartender {bartender}
        </p>
      )}
      {(payable || payment) && (
        <p>
          {formatRupiah(price)}, {payment ? "sudah dibayar" : "belum dibayar"}
        </p>
      )}
      {!prepared && story && <p className={styles.story}>“{story}”</p>}
    </>
  );
}
