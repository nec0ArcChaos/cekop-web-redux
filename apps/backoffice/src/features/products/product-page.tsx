import type { Product, Variant } from "@cerita-kopi/api";
import { ActionButton } from "@cerita-kopi/ui/action-button.tsx";
import { ActionList, ActionRow } from "../../components/action-list.tsx";
import { ButtonLink } from "@cerita-kopi/ui/button.tsx";
import { Notice } from "@cerita-kopi/ui/notice.tsx";
import { Page, Section } from "../../components/page.tsx";
import { useUser } from "@cerita-kopi/ui/auth/session.ts";
import { formatPrice } from "@cerita-kopi/ui/menu/format-price.ts";
import { LoadProduct, type Found } from "./load-product.tsx";
import { useSetProductActive } from "./products.ts";
import { SoldOut } from "@cerita-kopi/ui/menu/sold-out.tsx";
import { useSetSoldOut } from "@cerita-kopi/ui/menu/use-set-sold-out.ts";

export function ProductPage() {
  return <LoadProduct>{(found) => <ShowProduct {...found} />}</LoadProduct>;
}

function ShowProduct({ product, category }: Found) {
  const user = useUser();
  const { id, name, active, variants } = product;
  const manages = user.permissions.includes("products");

  return (
    <Page
      title={name}
      intro={active ? category.name : `${category.name}, tidak dijual lagi`}
      parent={{ to: "/produk", label: "Produk" }}
      actions={
        manages && (
          <ButtonLink look="secondary" to={`/produk/${id}/ubah`}>
            Ubah
          </ButtonLink>
        )
      }
    >
      <Section
        title={variants.length > 1 ? "Varian" : "Harga"}
        intro={
          active
            ? "Kalau ada yang habis, tandai di sini supaya karyawan lain tahu."
            : ""
        }
      >
        <ActionList>
          {variants.map((variant) => (
            <VariantRow key={variant.id} variant={variant} active={active} />
          ))}
        </ActionList>
      </Section>
      {manages && <ActiveSection product={product} />}
    </Page>
  );
}

type VariantRowProps = {
  variant: Variant;
  /** Whether the café still sells the product. */
  active: boolean;
};

function VariantRow({ variant, active }: VariantRowProps) {
  const { id, code, name, price, soldOut } = variant;
  const setSoldOut = useSetSoldOut(id);

  return (
    <ActionRow
      title={name || formatPrice(price)}
      note={
        <>
          {name && `${formatPrice(price)}, `}kode {code}{" "}
          {active && soldOut && <SoldOut />}
        </>
      }
      action={
        active && (
          <ActionButton
            action={setSoldOut}
            onClick={() => setSoldOut.mutate(!soldOut)}
          >
            {soldOut ? "Sudah ada lagi" : "Tandai habis"}{" "}
            <span className="visually-hidden">{name}</span>
          </ActionButton>
        )
      }
    />
  );
}

function ActiveSection({ product }: { product: Product }) {
  const { id, name, active } = product;
  const setActive = useSetProductActive(id);

  return (
    <Section title={active ? "Tidak dijual lagi?" : "Dijual lagi?"}>
      {setActive.isSuccess && (
        <Notice kind="success">
          {name} {active ? "dijual lagi." : "tidak dijual lagi."}
        </Notice>
      )}
      <p>
        {active
          ? "Keluarkan dari menu. Riwayatnya tetap tersimpan."
          : "Masukkan lagi ke menu dengan harga yang terakhir."}
      </p>
      <ActionButton
        action={setActive}
        onClick={() => setActive.mutate(!active)}
      >
        {active ? "Berhenti menjual" : "Jual lagi"}
      </ActionButton>
    </Section>
  );
}
