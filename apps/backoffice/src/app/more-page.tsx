import { LinkList, LinkRow } from "@cerita-kopi/ui/link-list.tsx";
import { Page } from "../components/page.tsx";
import { useUser } from "@cerita-kopi/ui/auth/session.ts";
import { navigationOf } from "./navigation.ts";

/** For a phone, which has no room for the whole menu. */
export function MorePage() {
  const { more } = navigationOf(useUser());

  return (
    <Page title="Lainnya">
      <LinkList>
        {more.map(({ to, label }) => (
          <LinkRow key={to} to={to} title={label} />
        ))}
      </LinkList>
    </Page>
  );
}
