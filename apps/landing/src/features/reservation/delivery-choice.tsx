import { TextField } from "./text-field";
import styles from "./reservation-form.module.css";

type DeliveryChoiceProps = {
  delivery: boolean;
  address: string;
  addressError?: string;
  onDelivery: (delivery: boolean) => void;
  onAddress: (address: string) => void;
};

const choices = [
  { delivery: false, label: "Datang ke kafe" },
  { delivery: true, label: "Diantar" },
];

/** Only shown while the café delivers, which the staff decide in the back office. */
export function DeliveryChoice({
  delivery,
  address,
  addressError,
  onDelivery,
  onAddress,
}: DeliveryChoiceProps) {
  return (
    <>
      <fieldset className={styles.group}>
        <legend className={styles.label}>Datang atau diantar?</legend>
        <div className={styles.choices}>
          {choices.map((choice) => (
            <label key={choice.label} className={styles.option}>
              <input
                type="radio"
                name="delivery"
                value={choice.delivery ? "yes" : "no"}
                checked={delivery === choice.delivery}
                onChange={() => onDelivery(choice.delivery)}
              />
              <span className={styles.choice}>{choice.label}</span>
            </label>
          ))}
        </div>
      </fieldset>

      {delivery && (
        <TextField
          name="address"
          label="Alamat pengantaran"
          hint="Lengkap dengan patokannya, ya. Ongkos kirimnya kami kabari saat konfirmasi."
          rows={3}
          maxLength={300}
          autoComplete="street-address"
          value={address}
          error={addressError}
          onChange={onAddress}
        />
      )}
    </>
  );
}
