import styles from "./reservation-form.module.css";

type TimePickerProps = {
  label: string;
  times: readonly string[];
  openTimes: readonly string[];
  selected: string;
  error?: string;
  onSelect: (time: string) => void;
};

export function TimePicker({
  label,
  times,
  openTimes,
  selected,
  error,
  onSelect,
}: TimePickerProps) {
  return (
    <fieldset className={styles.group}>
      <legend className={styles.label}>{label}</legend>
      <div className={styles.times}>
        {times.map((time) => (
          <label key={time} className={styles.option}>
            <input
              type="radio"
              name="time"
              value={time}
              checked={time === selected}
              disabled={!openTimes.includes(time)}
              onChange={() => onSelect(time)}
              aria-describedby={error && "time-error"}
            />
            <span className={styles.time}>{time}</span>
          </label>
        ))}
      </div>
      {error && (
        <p className={styles.error} id="time-error">
          {error}
        </p>
      )}
    </fieldset>
  );
}
