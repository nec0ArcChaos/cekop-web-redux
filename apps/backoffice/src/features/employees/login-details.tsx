import type { TemporaryLogin } from "@cerita-kopi/api";
import { Check, Copy } from "lucide-react";
import { useState } from "react";
import { Button } from "../../components/button.tsx";
import { Details } from "../../components/details.tsx";
import { Notice } from "../../components/notice.tsx";
import styles from "./login-details.module.css";

/** What to pass on to an employee who cannot log in yet. */
export function LoginDetails({ login }: { login: TemporaryLogin }) {
  const { name, username, password } = login;

  return (
    <>
      <Notice kind="success">
        Kasih data ini ke {name} sekarang, karena password-nya hanya tampil
        sekali.
      </Notice>
      <Details
        items={{
          Username: username,
          Password: <code className={styles.password}>{password}</code>,
        }}
      />
      <p>Setelah masuk, {name} memilih password sendiri.</p>
      <CopyButton
        text={[
          `Back office Cerita Kopi: ${location.origin}${import.meta.env.BASE_URL}`,
          `Username: ${username}`,
          `Password sementara: ${password}`,
        ].join("\n")}
      />
    </>
  );
}

/** Browsers only allow copying over HTTPS and on the computer itself. */
function CopyButton({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  if (!window.isSecureContext) return null;

  const Icon = copied ? Check : Copy;
  return (
    <div>
      <Button
        look="secondary"
        onClick={async () => {
          await navigator.clipboard.writeText(text);
          setCopied(true);
        }}
      >
        <Icon size={18} aria-hidden="true" />
        {copied ? "Sudah disalin" : "Salin"}
      </Button>
    </div>
  );
}
