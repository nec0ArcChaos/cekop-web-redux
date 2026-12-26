import { Button } from "@cerita-kopi/ui/button.tsx";
import { FormContext } from "@cerita-kopi/ui/form-context.ts";
import { Form } from "@cerita-kopi/ui/form.tsx";
import { Notice } from "@cerita-kopi/ui/notice.tsx";
import { refuseField } from "@cerita-kopi/ui/refusal.ts";
import { TextField } from "@cerita-kopi/ui/text-field.tsx";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { use, useState } from "react";
import { Section } from "../../components/page.tsx";
import { whatsAppNumber } from "../../lib/whatsapp-number.ts";
import { ExportButtons } from "../files/export-buttons.tsx";
import {
  sendToWhatsApp,
  whatsAppNames,
  whatsAppsOnTablet,
  type WhatsApp,
} from "../files/whatsapp.ts";
import type { PaidOrder } from "../payment/payment.ts";
import { orderSheet } from "./order-sheet.ts";
import { sheetFile } from "./sheet-file.ts";
import styles from "./send-receipt.module.css";

const whatsApps = { queryKey: ["whatsapps"], queryFn: whatsAppsOnTablet };

/** The café prints no receipts, so customers get theirs as a PDF. */
export function SendReceipt({ paid }: { paid: PaidOrder }) {
  const { data: apps = [], isPending } = useQuery(whatsApps);
  if (isPending) return null;
  // Also when the tablet cannot tell: sharing the file works without WhatsApp.
  if (apps.length === 0) {
    return (
      <Section title="Kirim struk">
        <p>
          WhatsApp tidak terpasang di tablet ini. Bagikan struk lewat aplikasi
          lain, atau simpan di tablet.
        </p>
        <ExportButtons label="Kirim struk" file={() => receiptFile(paid)} />
      </Section>
    );
  }
  return (
    <Section
      title="Kirim struk"
      intro="Struk dikirim sebagai PDF ke chat WhatsApp pelanggan."
    >
      <SendForm paid={paid} apps={apps} />
    </Section>
  );
}

type SendFormProps = { paid: PaidOrder; apps: WhatsApp[] };

/** Another number than that of the order stays in this form only. */
function SendForm({ paid, apps }: SendFormProps) {
  const [sendingWith, setSendingWith] = useState(apps[0]);
  const queryClient = useQueryClient();
  const phone = paid.order.customerPhone;

  async function send(values: Record<"whatsapp" | "app", string>) {
    const number = whatsAppNumber(values.whatsapp);
    // The hint has an example.
    if (!number) throw refuseField("whatsapp", "Periksa kembali nomor ini.");
    // Enter in the field presses the first button.
    const app = apps.find((one) => one === values.app) ?? apps[0];
    setSendingWith(app);
    try {
      const file = await receiptFile(paid);
      const text = messageFor(paid);
      const outcome = await sendToWhatsApp(file, { number, text, app });
      return outcome === "opened"
        ? `${whatsAppNames[app]} sudah dibuka dan struk sudah dilampirkan. Tekan kirim di chat itu untuk mengirimnya.`
        : "Struk sudah diunduh dan chat WhatsApp sudah dibuka. Lampirkan struk di chat itu, lalu tekan kirim.";
    } catch (error) {
      // The app may be gone, and then the other ways show instead.
      void queryClient.invalidateQueries({ queryKey: whatsApps.queryKey });
      throw error;
    }
  }

  return (
    <Form onSubmit={send}>
      <TextField
        label="Nomor WhatsApp pelanggan"
        name="whatsapp"
        type="tel"
        hint={
          phone
            ? "Diambil dari pesanan ini."
            : "Misalnya 0812-3456-7890. Nomor ini tidak disimpan."
        }
        defaultValue={phone}
        maxLength={30}
        autoComplete="off"
        required
      />
      <SendButtons apps={apps} sendingWith={sendingWith} />
    </Form>
  );
}

type SendButtonsProps = { apps: WhatsApp[]; sendingWith: WhatsApp };

/** One button for each WhatsApp on the tablet, and what came of pressing it. */
function SendButtons({ apps, sendingWith }: SendButtonsProps) {
  const { busy, answer } = use(FormContext);
  return (
    <>
      {answer && <Notice kind={answer.kind}>{answer.text}</Notice>}
      <div className={styles.buttons}>
        {apps.map((app, at) => (
          <Button
            key={app}
            type="submit"
            name="app"
            value={app}
            look={at === 0 ? "primary" : "secondary"}
            aria-busy={busy && app === sendingWith}
          >
            Kirim lewat {whatsAppNames[app]}
          </Button>
        ))}
      </div>
    </>
  );
}

const receiptFile = (paid: PaidOrder) =>
  sheetFile(
    orderSheet(paid),
    "pdf",
    `struk-cerita-kopi-${paid.day}-pesanan-${paid.number}`,
  );

/** What goes with the file in the chat. */
function messageFor({ number, order }: PaidOrder): string {
  const customer = order.customerName.trim();
  return `Halo${customer && ` ${customer}`}, berikut struk Pesanan ${number} dari Cerita Kopi. Terima kasih atas kunjungan Anda.`;
}
