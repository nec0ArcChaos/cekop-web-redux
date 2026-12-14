import type { Reservation } from "@cerita-kopi/api";
import { ButtonLink } from "../../components/button.tsx";
import { Details } from "../../components/details.tsx";
import { Notice } from "../../components/notice.tsx";
import { Page, Section } from "../../components/page.tsx";
import { formatLongDate } from "../../lib/dates.ts";
import { formatRupiah } from "../../lib/money.ts";
import { ConfirmSection } from "./confirm-section.tsx";
import { LoadReservation } from "./load-reservation.tsx";
import { MessageSection } from "./message-section.tsx";
import { chatLink, formatPhone, openChat } from "./messages.ts";
import { useConfirm, useSetStatus } from "./reservations.ts";
import { StatusSection } from "./status-section.tsx";
import { statusLabels } from "./status.ts";
import { pageOn } from "./use-chosen-date.ts";
import styles from "./reservation-page.module.css";

export function ReservationPage() {
  return (
    <LoadReservation>
      {(reservation) => <ShowReservation reservation={reservation} />}
    </LoadReservation>
  );
}

function ShowReservation({ reservation }: { reservation: Reservation }) {
  const { id, version, status, editable, name, date, time } = reservation;
  const confirm = useConfirm(id);
  const setStatus = useSetStatus(id);
  const waiting = status === "waiting";

  // The form shows its own problems, unless someone else was first. Then the
  // form is already gone.
  const problem = setStatus.error ?? (waiting ? null : confirm.error);
  const changed = setStatus.isSuccess || confirm.isSuccess;

  return (
    <Page
      title={name}
      intro={`${formatLongDate(date)}, jam ${time}`}
      parent={{ to: pageOn(date), label: "Reservasi" }}
      actions={
        editable && (
          <ButtonLink look="secondary" to={`/reservasi/${id}/ubah`}>
            Ubah
          </ButtonLink>
        )
      }
    >
      <DetailsSection reservation={reservation} />
      <StorySection reservation={reservation} />
      {problem && <Notice kind="error">{problem.message}</Notice>}
      {changed && (
        <Notice kind="success">Status sekarang: {statusLabels[status]}.</Notice>
      )}
      {waiting && (
        <ConfirmSection
          reservation={reservation}
          onConfirm={async (preparation) => {
            setStatus.reset();
            openChat(await confirm.mutateAsync({ ...preparation, version }));
          }}
        />
      )}
      <MessageSection reservation={reservation} />
      <StatusSection
        reservation={reservation}
        busy={setStatus.isPending}
        onChange={(next) => {
          confirm.reset();
          setStatus.mutate(
            { status: next, version },
            {
              // Going back is no news for the customer.
              onSuccess: (saved) => next !== "confirmed" && openChat(saved),
            },
          );
        }}
      />
    </Page>
  );
}

function DetailsSection({ reservation }: { reservation: Reservation }) {
  const { status, delivery, address, whatsapp } = reservation;
  const { bartender, menu, total, addedBy } = reservation;

  return (
    <Section title="Data reservasi">
      <Details
        items={{
          Status: statusLabels[status],
          Cara: delivery ? "Diantar" : "Datang ke kafe",
          Alamat: address,
          WhatsApp: whatsapp && (
            <a href={chatLink(whatsapp)} target="_blank" rel="noreferrer">
              {formatPhone(whatsapp)}
            </a>
          ),
          Bartender: bartender,
          Menu: menu,
          Total: total > 0 && formatRupiah(total),
          "Dicatat oleh": addedBy,
        }}
      />
    </Section>
  );
}

function StorySection({ reservation }: { reservation: Reservation }) {
  const { story, erased } = reservation;

  return (
    <Section title="Cerita">
      {story ? (
        <p className={styles.story}>{story}</p>
      ) : (
        <p>
          {erased
            ? "Cerita, nomor WhatsApp, dan alamat dihapus 30 hari setelah kunjungan."
            : "Tidak ada cerita yang dicatat."}
        </p>
      )}
    </Section>
  );
}
