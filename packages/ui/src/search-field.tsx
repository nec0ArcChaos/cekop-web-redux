import { Search } from "lucide-react";
import type { Ref } from "react";
import styles from "./form.module.css";

type SearchFieldProps = {
  label: string;
  value: string;
  onChange: (value: string) => void;
  ref?: Ref<HTMLInputElement>;
};

export function SearchField({ label, value, onChange, ref }: SearchFieldProps) {
  return (
    <div className={styles.box}>
      <Search className={styles.searchIcon} size={20} aria-hidden="true" />
      <input
        ref={ref}
        className={styles.search}
        type="search"
        aria-label={label}
        placeholder={label}
        autoComplete="off"
        enterKeyHint="search"
        value={value}
        onChange={(event) => onChange(event.target.value)}
      />
    </div>
  );
}
