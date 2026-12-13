import { useQuery } from "@tanstack/react-query";
import { Navigate, useLocation } from "react-router";
import { Form, SubmitButton } from "../../components/form.tsx";
import { Logo } from "../../components/logo.tsx";
import { PasswordField } from "../../components/password-field.tsx";
import { TextField } from "../../components/text-field.tsx";
import { usePageTitle } from "../../components/use-page-title.ts";
import { meQuery, useLogin } from "./session.ts";
import styles from "./login-page.module.css";

export function LoginPage() {
  usePageTitle("Masuk");
  const me = useQuery(meQuery);
  const login = useLogin();
  const location = useLocation();

  if (me.data) return <Navigate to={location.state?.from ?? "/"} replace />;

  return (
    <main className={styles.page}>
      <Logo />
      <div className={styles.panel}>
        <h1>Masuk ke back office</h1>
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
      </div>
    </main>
  );
}
