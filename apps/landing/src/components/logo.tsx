import Image from "next/image";
import Link from "next/link";
import { site } from "@/config/site";
import styles from "./logo.module.css";
import logo from "./logo.svg";

export function Logo() {
  return (
    <Link className={styles.logo} href="/">
      <Image
        src={logo}
        alt=""
        width={64}
        height={64}
        loading="eager"
        unoptimized
      />
      {site.name}
    </Link>
  );
}
