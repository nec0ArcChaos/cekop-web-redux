import { useQuery } from "@tanstack/react-query";
import { TriangleAlert } from "lucide-react";
import { Link, useLocation } from "react-router";
import { dayOf, formatDay } from "../../lib/day.ts";
import { backupQuery } from "./backup.ts";
import styles from "./backup.module.css";

/** Under the bar of every page, until someone makes a backup. */
export function BackupReminder() {
  const { data } = useQuery(backupQuery);
  const { pathname } = useLocation();
  if (!data?.due || !data.since || pathname === "/data") return null;

  return (
    <div className={styles.reminder} role="status">
      <p>
        <TriangleAlert size={20} aria-hidden="true" />
        Data kasir belum dicadangkan sejak {formatDay(dayOf(data.since))}.
      </p>
      <Link to="/data">Cadangkan sekarang</Link>
    </div>
  );
}
