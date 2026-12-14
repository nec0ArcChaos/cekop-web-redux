import type { Reservation, ReservationMessages } from "@cerita-kopi/api";
import { ButtonLink } from "../../components/button.tsx";
import { Section } from "../../components/page.tsx";
import { MessageBubble } from "./message-bubble.tsx";
import { chatLink, messageFor } from "./messages.ts";

type MessageSectionProps = {
  reservation: Reservation;
  messages: ReservationMessages;
};

/** What the customer should hear now. Someone has to press send themselves. */
export function MessageSection({ reservation, messages }: MessageSectionProps) {
  const { name, whatsapp, editable, erased } = reservation;
  const message = messageFor(reservation, messages);
  if (!message || erased) return null;

  return (
    <Section title={`Pesan untuk ${name}`}>
      <MessageBubble>{message}</MessageBubble>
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
