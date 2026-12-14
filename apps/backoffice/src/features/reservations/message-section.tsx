import type { Reservation } from "@cerita-kopi/api";
import { ButtonLink } from "../../components/button.tsx";
import { Section } from "../../components/page.tsx";
import { chatLink, messageFor } from "./messages.ts";
import styles from "./message-section.module.css";

/** What the customer should hear now. Someone has to press send themselves. */
export function MessageSection({ reservation }: { reservation: Reservation }) {
  const { name, whatsapp, editable, erased } = reservation;
  const message = messageFor(reservation);
  if (!message || erased) return null;

  return (
    <Section title={`Pesan untuk ${name}`}>
      <p className={styles.message}>{message}</p>
      {whatsapp ? (
        <>
          <p>Pesannya baru terkirim setelah kamu menekan kirim di WhatsApp.</p>
          <div>
            <ButtonLink
              look="secondary"
              to={chatLink(whatsapp, message)}
              target="_blank"
              rel="noreferrer"
            >
              Buka WhatsApp
            </ButtonLink>
          </div>
        </>
      ) : (
        <p>
          Nomor WhatsApp-nya tidak dicatat, jadi sampaikan dengan cara lain
          {editable && " atau tambahkan nomornya lewat Ubah"}.
        </p>
      )}
    </Section>
  );
}
