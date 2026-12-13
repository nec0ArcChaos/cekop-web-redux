import { useQuery } from "@tanstack/react-query";
import { Navigate, useLocation } from "react-router";
import { Form, SubmitButton } from "../../components/form.tsx";
import { PasswordField } from "../../components/password-field.tsx";
import { TextField } from "../../components/text-field.tsx";
import { EntryPage } from "./entry-page.tsx";
import { meQuery, useLogin } from "./session.ts";

export function LoginPage() {
  const me = useQuery(meQuery);
  const login = useLogin();
  const location = useLocation();

  if (me.data) return <Navigate to={location.state?.from ?? "/"} replace />;

  return (
    <EntryPage title="Masuk ke back office">
      <Form<"username" | "password">
        onSubmit={async ({ username, password }) => {
          await login.mutateAsync({ username, password });
        }}
      >
        <TextField
          label="Username"
          name="username"
          autoComplete="username"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          required
        />
        <PasswordField
          label="Password"
          name="password"
          autoComplete="current-password"
          required
        />
        <SubmitButton>Masuk</SubmitButton>
      </Form>
    </EntryPage>
  );
}
