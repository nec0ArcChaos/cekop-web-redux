import { useQuery } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { Navigate, useLocation } from "react-router";
import { Waiting } from "../waiting.tsx";
import { ChoosePasswordPage } from "./choose-password-page.tsx";
import { meQuery, UserContext } from "./session.ts";
import { Problem } from "../problem.tsx";

type RequireLoginProps = {
  /** What the app is called, such as "Back office". */
  app: string;
  children: ReactNode;
};

/** Shows the pages to whoever is logged in, and the login page to others. */
export function RequireLogin({ app, children }: RequireLoginProps) {
  const me = useQuery(meQuery);
  const location = useLocation();

  if (me.data) {
    return (
      <UserContext value={me.data}>
        {me.data.passwordTemporary ? <ChoosePasswordPage /> : children}
      </UserContext>
    );
  }
  if (me.data === null) {
    return <Navigate to="/login" replace state={{ from: location }} />;
  }
  if (me.isError) {
    return (
      <Problem
        title={`${app} belum bisa dibuka`}
        message={me.error.message}
        action="Coba lagi"
        onAction={() => me.refetch()}
      />
    );
  }
  return <Waiting />;
}
