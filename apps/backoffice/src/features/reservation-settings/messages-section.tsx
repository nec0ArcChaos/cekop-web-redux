import type { ReservationMessages } from "@cerita-kopi/api";
import { useState } from "react";
import { Form, SubmitButton } from "../../components/form.tsx";
import { Section } from "../../components/page.tsx";
import { TextAreaField } from "../../components/text-area-field.tsx";
import { useToday } from "../../lib/use-today.ts";
import { MessageBubble } from "../reservations/message-bubble.tsx";
import { fillIn } from "../reservations/messages.ts";
import { useEditMessages } from "./reservation-settings.ts";
import styles from "./messages-section.module.css";

type MessageName = keyof ReservationMessages;

/** The server only accepts these names between braces. */
const fields: { name: MessageName; label: string; names: string }[] = [
  {
    name: "visit",
    label: "Dikonfirmasi, datang ke kafe",
    names: "{nama}, {tanggal}, {jam}, {menu}",
  },
  {
    name: "delivery",
    label: "Dikonfirmasi, diantar",
    names: "{nama}, {tanggal}, {jam}, {menu}, {total}",
  },
  {
    name: "onTheWay",
    label: "Sedang diantar",
    names: "{nama}, {tanggal}, {jam}, {menu}, {total}",
  },
  {
    name: "declined",
    label: "Ditolak",
    names: "{nama}, {tanggal}, {jam}",
  },
];

export function MessagesSection({
  messages,
}: {
  messages: ReservationMessages;
}) {
  const edit = useEditMessages();

  return (
    <Section
      title="Pesan WhatsApp"
      intro="Yang di dalam kurung kurawal diisi otomatis. Kosongkan pesan yang tidak perlu dikirim."
    >
      <Form<MessageName>
        onSubmit={async (values) => {
          await edit.mutateAsync(values);
          return "Perubahan sudah disimpan.";
        }}
      >
        {fields.map((field) => (
          <MessageField
            key={field.name}
            {...field}
            defaultValue={messages[field.name]}
          />
        ))}
        <SubmitButton>Simpan</SubmitButton>
      </Form>
    </Section>
  );
}

type MessageFieldProps = {
  name: MessageName;
  label: string;
  names: string;
  defaultValue: string;
};

/** Shows below the field what a customer would get to read. */
function MessageField({ name, label, names, defaultValue }: MessageFieldProps) {
  const today = useToday();
  const [text, setText] = useState(defaultValue);
  const example = fillIn(text.trim(), {
    name: "Rina",
    date: today,
    time: "13:00",
    menu: "kopi susu gula aren",
    total: 25_000,
  });

  return (
    <div className={styles.message}>
      <TextAreaField
        label={label}
        name={name}
        hint={`Bisa pakai ${names}.`}
        defaultValue={defaultValue}
        maxLength={1000}
        onChange={(event) => setText(event.currentTarget.value)}
      />
      {example && (
        <div>
          <p className={styles.caption}>Contohnya:</p>
          <MessageBubble>{example}</MessageBubble>
        </div>
      )}
    </div>
  );
}
