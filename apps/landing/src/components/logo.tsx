import Link from "next/link";
import { site } from "@/config/site";
import { CupIcon } from "./cup-icon";
import styles from "./logo.module.css";

/** Temporary logo. Swap the drawing here once the final one is ready. */
export function Logo() {
  return (
    <Link className={styles.logo} href="/">
      <CupIcon size={36} />
      {site.name}
    </Link>
  );
}
