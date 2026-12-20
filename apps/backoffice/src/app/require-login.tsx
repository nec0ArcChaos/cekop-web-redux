import { useQuery } from "@tanstack/react-query";
import { Navigate, useLocation } from "react-router";
import { Waiting } from "@cerita-kopi/ui/waiting.tsx";
import { ChoosePasswordPage } from "../features/auth/choose-password-page.tsx";
import { meQuery, UserContext } from "../features/auth/session.ts";
import { Layout } from "./layout.tsx";
import { Problem } from "./problem.tsx";

/** Shows the pages to whoever is logged in, and the login page to others. */
export function RequireLogin() {
  const me = useQuery(meQuery);
  const location = useLocation();

  if (me.data) {
    return (
      <UserContext value={me.data}>
        {me.data.passwordTemporary ? <ChoosePasswordPage /> : <Layout />}
      </UserContext>
    );
  }
  if (me.data === null) {
    return <Navigate to="/login" replace state={{ from: location }} />;
  }
  if (me.isError) {
    return (
      <Problem
        title="Back office belum bisa dibuka"
        message={me.error.message}
        action="Coba lagi"
        onAction={() => me.refetch()}
      />
    );
  }
  return <Waiting />;
}
