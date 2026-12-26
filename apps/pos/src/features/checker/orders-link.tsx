import { NavLink } from "react-router";
import styles from "./orders-link.module.css";
import { useWaiting } from "./use-progress.ts";

/** In the menu bar, so that the till also shows how much there is to make. */
export function OrdersLink() {
  const waiting = useWaiting();
  return (
    <NavLink to="/pesanan">
      <span>
        Pesanan
        {waiting > 0 && (
          <>
            {" "}
            <span className={styles.count}>
              {waiting} <span className="visually-hidden">belum jadi</span>
            </span>
          </>
        )}
      </span>
    </NavLink>
  );
}
